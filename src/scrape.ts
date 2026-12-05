import type { CapturedJob } from "./types.js";

const REQUIRED_HEADING =
  /\b(required|requirements|minimum\s+qualifications?|must[\s-]have|what\s+you[’']?ll\s+need|basic\s+qualifications?|qualifications?)\b/i;
const PREFERRED_HEADING =
  /\b(preferred|nice\s+to\s+have|bonus|plus|desired|additional\s+qualifications?|good\s+to\s+have|what\s+would\s+be\s+nice)\b/i;

export function htmlToPlainText(html: string): string {
  const withoutTags = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*p\s*>/gi, "\n\n")
    .replace(/<\s*\/\s*li\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    .replace(/<\s*\/\s*h[1-6]\s*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return normalizeScrapedText(decodeBasicEntities(withoutTags));
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function normalizeScrapedText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function splitJobDescription(text: string): {
  requiredQualifications: string;
  preferredQualifications: string;
  jobDescription: string;
} {
  const jobDescription = normalizeScrapedText(text);
  if (!jobDescription) {
    return { requiredQualifications: "", preferredQualifications: "", jobDescription: "" };
  }

  const lines = jobDescription.split("\n");
  const sections: { heading: string; lines: string[] }[] = [{ heading: "", lines: [] }];

  for (const line of lines) {
    const trimmed = line.trim();
    const isQualHeading =
      trimmed.length > 0 &&
      trimmed.length <= 100 &&
      (REQUIRED_HEADING.test(trimmed) || PREFERRED_HEADING.test(trimmed));

    if (isQualHeading) {
      sections.push({ heading: trimmed.replace(/:$/, ""), lines: [] });
      continue;
    }
    sections[sections.length - 1]?.lines.push(line);
  }

  const requiredParts: string[] = [];
  const preferredParts: string[] = [];
  for (const section of sections) {
    const body = normalizeScrapedText(section.lines.join("\n"));
    if (!body) continue;
    if (PREFERRED_HEADING.test(section.heading)) preferredParts.push(body);
    else if (REQUIRED_HEADING.test(section.heading)) requiredParts.push(body);
  }

  return {
    requiredQualifications: normalizeScrapedText(
      requiredParts.join("\n\n") || (preferredParts.length ? "" : jobDescription),
    ),
    preferredQualifications: normalizeScrapedText(preferredParts.join("\n\n")),
    jobDescription,
  };
}

export function findJobPosting(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    return value.map(findJobPosting).find((item): item is Record<string, unknown> => item !== null) ?? null;
  }
  const record = value as Record<string, unknown>;
  if ([record["@type"]].flat().some((type) => typeof type === "string" && /(^|\/)JobPosting$/.test(type))) {
    return record;
  }
  return findJobPosting(record["@graph"]) ?? findJobPosting(record.mainEntity);
}

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function descriptionFromJsonLd(posting: Record<string, unknown> | null): string {
  const raw = posting?.description;
  if (typeof raw !== "string" || !raw.trim()) return "";
  return /<[^>]+>/.test(raw) ? htmlToPlainText(raw) : normalizeScrapedText(raw);
}

export function buildCapturedJob(input: {
  posting: Record<string, unknown> | null;
  h1: string;
  ogTitle: string;
  url: string;
  /** Prefer JSON-LD description; pass Readability/main text as fallback. */
  descriptionText: string;
  descriptionSource: "json-ld" | "readability" | "none";
}): CapturedJob {
  const { posting } = input;
  const title = clean(posting?.title) || input.h1 || input.ogTitle;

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
        country && typeof country === "object" ? (country as Record<string, unknown>).name : country;
      return [addr.addressLocality, addr.addressRegion, countryValue].map(clean).filter(Boolean).join(", ");
    })
    .filter(Boolean);

  if (posting?.jobLocationType === "TELECOMMUTE") locations.unshift("Remote");

  let url = input.url;
  try {
    const parsed = new URL(input.url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_.*|gh_src|lever-source|fbclid|gclid)$/i.test(key)) parsed.searchParams.delete(key);
    }
    url = parsed.href;
  } catch {
    // Keep original URL.
  }

  const hiringOrg = posting?.hiringOrganization;
  const company = clean(
    hiringOrg && typeof hiringOrg === "object" ? (hiringOrg as Record<string, unknown>).name : "",
  );

  const split = splitJobDescription(input.descriptionText);

  return {
    company,
    role: title,
    industry: [posting?.industry].flat().map(clean).filter(Boolean).join(", "),
    location: [...new Set(locations)].join(" / "),
    url,
    jobDescription: split.jobDescription,
    requiredQualifications: split.requiredQualifications,
    preferredQualifications: split.preferredQualifications,
    descriptionSource: input.descriptionSource,
  };
}
