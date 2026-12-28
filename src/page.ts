import type { ApplicantProfile, AutofillEmployment } from "./types.js";

import type { FieldMapping, FillTarget } from "./autofill-memory.js";

export type LearnableField = { fingerprint: string; label: string; unique: boolean };
export type AutofillOptions = {
  mode?: "scan" | "fill";
  expectedOrigin?: string;
  mappings?: FieldMapping[];
  employment?: AutofillEmployment;
};

export interface AutofillReport {
  filled: number;
  unverified: number;
  needsReview: number;
  fields?: LearnableField[];
  origin?: string;
}

// Keep all runtime helpers inside this function: Chrome serializes it for injection.
export async function fillApplication(profile: ApplicantProfile, options: AutofillOptions = {}): Promise<AutofillReport> {
  if (options.expectedOrigin && location.origin !== options.expectedOrigin) {
    throw new Error("The application site changed. Open autofill again.");
  }
  type FillKey = keyof ApplicantProfile | "fullName";

  const patterns: Record<FillKey, RegExp> = {
    firstName: /^(first|given) name$/,
    lastName: /^(last|family) name$|^surname$/,
    fullName: /^(full|legal|candidate|applicant) name$|^name$/,
    email: /^e ?mail( address)?$/,
    phone: /^(mobile |cell |telephone |home )?phone( number)?$|^telephone$/,
    city: /^city$|^town$/,
    state: /^state( or province| province)?$|^province$/,
    postalCode: /^(zip( code)?|postal code|postcode)$/,
    country: /^country( of residence)?$/,
    linkedin: /^linkedin( (profile|url|link)){0,2}$/,
    github: /^github( (profile|url|link)){0,2}$/,
    website: /^(personal )?(website|portfolio)( (url|link))?$/,
  };

  const hints: Record<string, FillKey> = {
    "given-name": "firstName",
    "family-name": "lastName",
    name: "fullName",
    email: "email",
    tel: "phone",
    "address-level2": "city",
    "address-level1": "state",
    "postal-code": "postalCode",
    "country-name": "country",
    country: "country",
    url: "website",
  };

  const normalize = (value: string | null | undefined): string =>
    (value || "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();

  const values: Partial<Record<FillTarget, string | null>> = { ...profile };
  if (profile.firstName && profile.lastName) {
    values.fullName = `${profile.firstName} ${profile.lastName}`;
  }

  if (options.employment) {
    values["employment.company"] = options.employment.company;
    values["employment.title"] = options.employment.title;
    values["employment.location"] = options.employment.location;
  }

  const patternKeys = Object.keys(patterns) as FillKey[];
  const inputValueDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  const isWorkday = /(^|\.)myworkdayjobs\.com$/i.test(location.hostname);
  const workdayKeys: Record<string, FillKey> = {
    legalNameSection_firstName: "firstName",
    legalNameSection_lastName: "lastName",
    email: "email",
    phone: "phone",
    addressSection_city: "city",
    addressSection_postalCode: "postalCode",
  };
  const visible = (field: Element): boolean =>
    !!field.getClientRects().length &&
    !field.closest('[hidden], [inert], [aria-hidden="true"]') &&
    getComputedStyle(field).visibility === "visible";
  const attempts: { field: HTMLInputElement | HTMLSelectElement; value: string }[] = [];
  const review = new Set<Element>();
  const fields = Array.from(document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select"));
  const describe = (field: HTMLInputElement | HTMLSelectElement) => {
    const labels = [
      ...Array.from(field.labels ?? [], (label) => label.textContent),
      field.getAttribute("aria-label"),
      ...(field.getAttribute("aria-labelledby") ?? "").split(/\s+/)
        .map((id) => id ? document.getElementById(id)?.textContent : null),
    ].map(normalize).filter(Boolean);
    const section = normalize(field.closest("fieldset")?.querySelector("legend")?.textContent);
    const automationId = field.getAttribute("data-automation-id") ?? "";
    const identity = labels.length ? labels : [normalize(field.name), normalize(field.id)].filter(Boolean);
    const fingerprint = JSON.stringify([field instanceof HTMLSelectElement ? "select" : field.type, identity, section, automationId]);
    const custom = field.getAttribute("role") === "combobox" || field.hasAttribute("aria-autocomplete");
    return { custom, labels, section, automationId, fingerprint, label: [...new Set([section, ...identity])].filter(Boolean).join(" / ") || automationId };
  };
  const eligible = fields.filter((field) => {
    const autocomplete = field.autocomplete.split(/\s+/).at(-1) ?? "";
    return visible(field) && !field.matches(":disabled") &&
      !(field instanceof HTMLInputElement && (field.readOnly || !["text", "email", "tel", "url"].includes(field.type))) &&
      !autocomplete.startsWith("cc-") && !/password|one-time-code|username/.test(autocomplete);
  });
  const descriptions = new Map(eligible.map((field) => [field, describe(field)]));
  const occurrences = new Map<string, number>();
  for (const { fingerprint } of descriptions.values()) occurrences.set(fingerprint, (occurrences.get(fingerprint) ?? 0) + 1);
  if (options.mode === "scan") {
    return { filled: 0, unverified: 0, needsReview: 0, origin: location.origin,
      fields: [...descriptions.values()].filter((item) => !item.custom && item.label && item.fingerprint.length <= 2000).map((item) => ({
        fingerprint: item.fingerprint, label: item.label, unique: occurrences.get(item.fingerprint) === 1,
      })),
    };
  }
  for (const field of eligible) {
    const isInput = field instanceof HTMLInputElement;
    if (field.value.trim()) continue;
    const { labels, section, automationId, fingerprint } = descriptions.get(field)!;
    const learned = options.mappings?.find((mapping) => mapping.fingerprint === fingerprint);
    if (learned?.target === "skip") continue;
    if (learned && occurrences.get(fingerprint) !== 1) {
      review.add(field);
      continue;
    }
    // Automatic personal values never populate references or work/education history.
    if (!learned && (/reference|emergency|employment|work experience|education/.test(section) ||
      (isWorkday && field.closest('[data-automation-id="workExperienceSection"], [data-automation-id="educationSection"]')))) continue;

    const descriptors = [
      ...labels,
      normalize(field.name),
      normalize(field.id),
      normalize(isInput ? field.placeholder : ""),
    ];

    const autocomplete = field.autocomplete.split(/\s+/).at(-1) ?? "";
    if (autocomplete.startsWith("cc-") || /password|one-time-code|username/.test(autocomplete)) {
      continue;
    }

    const match = (labels.length ? labels : descriptors)
      .map((label) => patternKeys.find((key) => patterns[key].test(label)))
      .find((key): key is FillKey => key !== undefined);
    const key: FillTarget | undefined = learned?.target ?? match ??
      (isWorkday ? workdayKeys[automationId] : undefined) ??
      (labels.length === 0 ? hints[autocomplete] : undefined);
    const value = key ? values[key] : undefined;
    if (!value) {
      if (learned) review.add(field);
      continue;
    }
    // Search inputs for custom widgets require an actual option selection.
    if (field.getAttribute("role") === "combobox" || field.hasAttribute("aria-autocomplete")) {
      review.add(field);
      continue;
    }

    if (field instanceof HTMLSelectElement) {
      const option = Array.from(field.options).find(
        (item) =>
          item.value &&
          !item.matches(":disabled") &&
          [item.value, item.text].some((text) => normalize(text) === normalize(value)),
      );
      if (!option) {
        review.add(field);
        continue;
      }
      field.value = option.value;
    } else {
      if (!inputValueDescriptor?.set) continue;
      inputValueDescriptor.set.call(field, value);
      if (!field.value || field.validity.typeMismatch) {
        inputValueDescriptor.set.call(field, "");
        continue;
      }
    }

    const expected = field.value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    attempts.push({ field, value: expected });
  }

  // Allow controlled inputs to reconcile before reporting success.
  await new Promise<void>((resolve) => setTimeout(resolve, 350));
  let filled = 0;
  for (const { field, value } of attempts) {
    if (field.isConnected && visible(field) && field.value === value &&
      field.validity.valid && field.getAttribute("aria-invalid") !== "true") {
      filled++;
    }
  }
  const attempted = new Set(attempts.map(({ field }) => field));
  for (const field of document.querySelectorAll<HTMLElement>(
    'input, select, textarea, [role="combobox"], button[aria-haspopup="listbox"]',
  )) {
    if (!visible(field) || field.matches(":disabled") || attempted.has(field as HTMLInputElement)) continue;
    if (field.getAttribute("aria-invalid") === "true" ||
      field.matches(":invalid") ||
      field.getAttribute("role") === "combobox" ||
      field.matches('button[aria-haspopup="listbox"]') ||
      (field.getAttribute("aria-required") === "true" &&
        (!("value" in field) || !String(field.value).trim()))) {
      review.add(field);
    }
  }
  return { filled, unverified: attempts.length - filled, needsReview: review.size };
}
