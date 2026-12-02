import type { ApplicantProfile, CapturedJob } from "./types.js";

// Chrome serializes these functions, so each one is self-contained.
export function captureJob(): CapturedJob {
  const clean = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

  function findPosting(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== "object") return null;
    if (Array.isArray(value)) {
      return value.map(findPosting).find((item): item is Record<string, unknown> => item !== null) ?? null;
    }
    const record = value as Record<string, unknown>;
    if ([record["@type"]].flat().some((type) => typeof type === "string" && /(^|\/)JobPosting$/.test(type))) {
      return record;
    }
    return findPosting(record["@graph"]) ?? findPosting(record.mainEntity);
  }

  let posting: Record<string, unknown> | null = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const content = script.textContent;
      if (!content) continue;
      posting = findPosting(JSON.parse(content));
      if (posting) break;
    } catch {
      // Individual pages sometimes contain malformed structured data.
    }
  }

  const meta = (name: string): string =>
    clean(document.querySelector<HTMLMetaElement>('meta[property="' + name + '"]')?.content);
  const title =
    clean(posting?.title) ||
    clean(document.querySelector("main h1, h1")?.textContent) ||
    meta("og:title");

  const locations = [posting?.jobLocation]
    .flat()
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => {
      const address = item.address;
      if (typeof address === "string") return clean(address);
      if (!address || typeof address !== "object") return "";
      const addr = address as Record<string, unknown>;
      const country = addr.addressCountry;
      const countryValue =
        country && typeof country === "object"
          ? (country as Record<string, unknown>).name
          : country;
      return [addr.addressLocality, addr.addressRegion, countryValue]
        .map(clean)
        .filter(Boolean)
        .join(", ");
    })
    .filter(Boolean);

  if (posting?.jobLocationType === "TELECOMMUTE") locations.unshift("Remote");

  const url = new URL(location.href);
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.*|gh_src|lever-source|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
  }

  const hiringOrg = posting?.hiringOrganization;
  const company = clean(
    hiringOrg && typeof hiringOrg === "object"
      ? (hiringOrg as Record<string, unknown>).name
      : "",
  );

  return {
    company,
    role: title,
    industry: [posting?.industry].flat().map(clean).filter(Boolean).join(", "),
    location: [...new Set(locations)].join(" / "),
    url: url.href,
  };
}

export function fillApplication(profile: ApplicantProfile): number {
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

  const values: Partial<Record<FillKey, string>> = { ...profile };
  if (profile.firstName && profile.lastName) {
    values.fullName = `${profile.firstName} ${profile.lastName}`;
  }

  const patternKeys = Object.keys(patterns) as FillKey[];
  const inputValueDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

  let filled = 0;
  for (const field of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")) {
    const isInput = field instanceof HTMLInputElement;
    if (
      field.matches(":disabled") ||
      (isInput && field.readOnly) ||
      field.value.trim() ||
      !field.getClientRects().length ||
      field.closest('[hidden], [inert], [aria-hidden="true"]') ||
      getComputedStyle(field).visibility !== "visible"
    ) {
      continue;
    }
    if (isInput && !["text", "email", "tel", "url"].includes(field.type)) continue;

    const labels = [
      ...Array.from(field.labels ?? [], (label) => label.textContent),
      field.getAttribute("aria-label"),
      ...(field.getAttribute("aria-labelledby") ?? "")
        .split(/\s+/)
        .map((id) => (id ? document.getElementById(id)?.textContent : null)),
    ]
      .map(normalize)
      .filter(Boolean);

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

    const match = descriptors
      .map((label) => patternKeys.find((key) => patterns[key].test(label)))
      .find((key): key is FillKey => key !== undefined);
    const key: FillKey | undefined = match ?? hints[autocomplete];
    const value = key ? values[key] : undefined;
    if (!value) continue;

    if (field instanceof HTMLSelectElement) {
      const option = Array.from(field.options).find(
        (item) =>
          item.value &&
          !item.matches(":disabled") &&
          [item.value, item.text].some((text) => normalize(text) === normalize(value)),
      );
      if (!option) continue;
      field.value = option.value;
    } else {
      if (!inputValueDescriptor?.set) continue;
      inputValueDescriptor.set.call(field, value);
      if (!field.value || field.validity.typeMismatch) {
        inputValueDescriptor.set.call(field, "");
        continue;
      }
    }

    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    filled++;
  }

  return filled;
}
