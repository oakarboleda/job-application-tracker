import type { ApplicantProfile } from "./types.js";
import type { JobPageExtract } from "./scrape.js";

/**
 * Runs inside the job tab via chrome.scripting.executeScript.
 * Must stay self-contained (no closed-over imports) so Chrome can serialize it.
 */
export function extractJobPage(): JobPageExtract {
  const clean = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

  const jsonLdText: string[] = [];
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    const content = script.textContent;
    if (content?.trim()) jsonLdText.push(content);
  }

  const meta = (name: string): string =>
    clean(document.querySelector<HTMLMetaElement>(`meta[property="${name}"]`)?.content) ||
    clean(document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content);

  const descriptionSelectors = [
    '[data-testid="job-description"]',
    '[data-testid="jobDescription"]',
    ".job-description",
    "#job-description",
    ".jobDescription",
    ".job_description",
    ".description__text",
    ".posting-description",
    ".job-details",
    ".job-details__description",
    "[class*='jobDescription']",
    "[class*='job-description']",
    "[class*='JobDescription']",
    "article",
    "main",
  ];

  const junkSelector =
    "script, style, noscript, svg, nav, header, footer, aside, form, iframe, button, [hidden], [aria-hidden='true']";

  function visibleText(root: Element): string {
    const clone = root.cloneNode(true) as Element;
    for (const node of clone.querySelectorAll(junkSelector)) node.remove();
    return (clone.textContent || "").replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  let descriptionRoot: Element | null = null;
  for (const selector of descriptionSelectors) {
    const candidate = document.querySelector(selector);
    if (!candidate) continue;
    const text = visibleText(candidate);
    if (text.length < 80) continue;
    descriptionRoot = candidate;
    break;
  }
  if (!descriptionRoot) {
    descriptionRoot = document.querySelector("main") || document.body;
  }

  const sectionBlocks: { heading: string; text: string }[] = [];
  if (descriptionRoot) {
    const headingNodes = descriptionRoot.querySelectorAll("h1, h2, h3, h4, strong");
    for (const heading of headingNodes) {
      const title = clean(heading.textContent);
      if (!title || title.length > 100) continue;
      if (
        !/\b(required|requirements|preferred|qualifications|nice to have|must have|minimum|bonus|responsibilities|about the (role|job)|what you)\b/i.test(
          title,
        )
      ) {
        continue;
      }

      const parts: string[] = [];
      let node: Element | null = heading.nextElementSibling;
      while (node && !/^H[1-4]$/.test(node.tagName)) {
        if (/^H[1-4]$/.test(node.tagName)) break;
        if (node.matches(junkSelector)) {
          node = node.nextElementSibling;
          continue;
        }
        const text = visibleText(node);
        if (text) parts.push(text);
        node = node.nextElementSibling;
        if (parts.join("\n").length > 8000) break;
      }
      if (parts.length) sectionBlocks.push({ heading: title, text: parts.join("\n\n") });
    }
  }

  return {
    url: location.href,
    jsonLdText,
    metaOgTitle: meta("og:title"),
    metaDescription: meta("og:description") || meta("description"),
    h1: clean(document.querySelector("main h1, h1")?.textContent),
    descriptionHtml: descriptionRoot ? descriptionRoot.innerHTML.slice(0, 200_000) : "",
    descriptionText: descriptionRoot ? visibleText(descriptionRoot).slice(0, 50_000) : "",
    sectionBlocks,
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
