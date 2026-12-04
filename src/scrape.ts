import type { CapturedJob } from "./types.js";

/** Raw materials collected inside the job posting tab. */
export interface JobPageExtract {
  url: string;
  jsonLdText: string[];
  metaOgTitle: string;
  metaDescription: string;
  h1: string;
  descriptionHtml: string;
  descriptionText: string;
  sectionBlocks: { heading: string; text: string }[];
}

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
    const looksLikeHeading =
      trimmed.length > 0 &&
      trimmed.length <= 80 &&
      (/^[^•\-\d].*:$/.test(trimmed) ||
        REQUIRED_HEADING.test(trimmed) ||
        PREFERRED_HEADING.test(trimmed) ||
        (/^[A-Z][\w &'/,-]{2,70}$/.test(trimmed) &&
          (REQUIRED_HEADING.test(trimmed) || PREFERRED_HEADING.test(trimmed))));

    if (looksLikeHeading && (REQUIRED_HEADING.test(trimmed) || PREFERRED_HEADING.test(trimmed))) {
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

  // If no headed sections matched, treat the whole description as required input for matching.
  const requiredQualifications =
    requiredParts.join("\n\n") || (preferredParts.length ? "" : jobDescription);
  const preferredQualifications = preferredParts.join("\n\n");

  return {
    requiredQualifications: normalizeScrapedText(requiredQualifications),
    preferredQualifications: normalizeScrapedText(preferredQualifications),
    jobDescription,
  };
}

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

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function capturedJobFromExtract(extract: JobPageExtract): CapturedJob {
  let posting: Record<string, unknown> | null = null;
  for (const raw of extract.jsonLdText) {
    try {
      posting = findPosting(JSON.parse(raw));
      if (posting) break;
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }

  const title = clean(posting?.title) || extract.h1 || extract.metaOgTitle;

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

  let url: string;
  try {
    const parsed = new URL(extract.url);
    for (const key of [...parsed.searchParams.keys()]) {
      if (/^(utm_.*|gh_src|lever-source|fbclid|gclid)$/i.test(key)) parsed.searchParams.delete(key);
    }
    url = parsed.href;
  } catch {
    url = extract.url;
  }

  const hiringOrg = posting?.hiringOrganization;
  const company = clean(
    hiringOrg && typeof hiringOrg === "object" ? (hiringOrg as Record<string, unknown>).name : "",
  );

  const jsonLdDescription = posting?.description;
  const fromJsonLd =
    typeof jsonLdDescription === "string"
      ? /<[^>]+>/.test(jsonLdDescription)
        ? htmlToPlainText(jsonLdDescription)
        : normalizeScrapedText(jsonLdDescription)
      : "";

  const fromSections = normalizeScrapedText(
    extract.sectionBlocks.map((block) => [block.heading, block.text].filter(Boolean).join("\n")).join("\n\n"),
  );
  const description =
    fromJsonLd ||
    normalizeScrapedText(extract.descriptionText) ||
    fromSections ||
    normalizeScrapedText(extract.metaDescription);

  // Prefer section-aware split when the page exposed headed blocks.
  let requiredQualifications = "";
  let preferredQualifications = "";
  if (extract.sectionBlocks.length) {
    for (const block of extract.sectionBlocks) {
      const body = normalizeScrapedText(block.text);
      if (!body) continue;
      if (PREFERRED_HEADING.test(block.heading)) preferredQualifications += `${body}\n\n`;
      else if (REQUIRED_HEADING.test(block.heading)) requiredQualifications += `${body}\n\n`;
    }
  }

  if (!requiredQualifications || !preferredQualifications) {
    const split = splitJobDescription(description);
    if (!requiredQualifications) requiredQualifications = split.requiredQualifications;
    if (!preferredQualifications) preferredQualifications = split.preferredQualifications;
  }

  return {
    company,
    role: title,
    industry: [posting?.industry].flat().map(clean).filter(Boolean).join(", "),
    location: [...new Set(locations)].join(" / "),
    url,
    jobDescription: description,
    requiredQualifications: normalizeScrapedText(requiredQualifications),
    preferredQualifications: normalizeScrapedText(preferredQualifications),
  };
}
