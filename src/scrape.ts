import type { CapturedJob } from "./types.js";

/** Section titles that map into Required qualifications in the popup. */
const REQUIRED_HEADING =
  /^(?:what\s+we(?:['’]re|\s+are)\s+looking\s+for|who\s+we(?:['’]re|\s+are)\s+looking\s+for|what\s+you(?:['’]ll|\s+will)?\s+(?:need|bring|have)|what\s+you\s+bring|you(?:['’]ll|\s+will)?\s+(?:need|bring|have)|about\s+you|the\s+ideal\s+candidate|minimum\s+(?:qualifications?|requirements?)|basic\s+(?:qualifications?|requirements?)|required\s+(?:qualifications?|requirements?|skills?|experience)|key\s+(?:qualifications?|requirements?)|role\s+requirements?|job\s+requirements?|technical\s+(?:qualifications?|requirements?|skills?)|skills\s+(?:and|&)\s+(?:experience|qualifications?)|experience\s+(?:and|&)\s+(?:skills|qualifications?)|education\s+(?:and|&)\s+experience|must[\s-]haves?|requirements?|qualifications?)$/i;

/** Section titles that map into Preferred qualifications in the popup. */
const PREFERRED_HEADING =
  /^(?:preferred(?:\s+(?:qualifications?|requirements?|skills?))?|nice\s+to\s+haves?|bonus(?:\s+(?:qualifications?|points?|skills?))?|pluses?|desired(?:\s+(?:qualifications?|skills?))?|additional\s+(?:qualifications?|requirements?)|good\s+to\s+haves?|what\s+would\s+be\s+nice|even\s+better|extras?)$/i;

export function htmlToPlainText(html: string): string {
  const withoutTags = html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*p\s*>/gi, "\n\n")
    .replace(/<\s*\/\s*li\s*>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "• ")
    // Keep headings on their own lines so splitJobDescription can find them.
    .replace(/<\s*h[1-6][^>]*>/gi, "\n")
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

function normalizeHeading(line: string): string {
  return line
    .trim()
    .replace(/^[•\-*]+\s*/, "")
    .replace(/[:.\s]+$/g, "")
    .replace(/\s+/g, " ");
}

function isQualificationHeading(line: string): "required" | "preferred" | null {
  const heading = normalizeHeading(line);
  if (!heading || heading.length > 80) return null;
  // Skip bullets / sentences that merely mention qualifications.
  if (/^[•\-*]/.test(line.trim())) return null;
  if (/\.\s+\S/.test(heading)) return null;
  if (PREFERRED_HEADING.test(heading)) return "preferred";
  if (REQUIRED_HEADING.test(heading)) return "required";
  return null;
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
  const sections: { kind: "required" | "preferred" | null; lines: string[] }[] = [
    { kind: null, lines: [] },
  ];

  for (const line of lines) {
    const kind = isQualificationHeading(line);
    if (kind) {
      sections.push({ kind, lines: [] });
      continue;
    }
    sections[sections.length - 1]?.lines.push(line);
  }

  const requiredParts: string[] = [];
  const preferredParts: string[] = [];
  for (const section of sections) {
    const body = normalizeScrapedText(section.lines.join("\n"));
    if (!body) continue;
    if (section.kind === "preferred") preferredParts.push(body);
    else if (section.kind === "required") requiredParts.push(body);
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

/** Job-board brands that look like companies in og:site_name but are not employers. */
const BOARD_SITE_NAMES =
  /^(linkedin|indeed|glassdoor|ziprecruiter|monster|simplyhired|wellfound|angelList|levels\.?fyi|builtin|dice|careerbuilder|reed|totaljobs|otys|greenhouse|lever|workday|ashby|icims|smartrecruiters|jobvite|bamboohr|workable|teamtailor|recruitee|personio|rippling|greenhouse software)$/i;

export function companyFromHiringOrganization(hiringOrg: unknown): string {
  if (typeof hiringOrg === "string") return clean(hiringOrg);
  if (!hiringOrg || typeof hiringOrg !== "object") return "";
  const org = hiringOrg as Record<string, unknown>;
  return clean(org.name) || clean(org.legalName);
}

export function usableCompanyHint(hint: string): string {
  const value = clean(hint);
  if (!value) return "";
  if (BOARD_SITE_NAMES.test(value)) return "";
  return value;
}

export function buildCapturedJob(input: {
  posting: Record<string, unknown> | null;
  h1: string;
  ogTitle: string;
  url: string;
  /** Prefer JSON-LD description; pass Readability/main text as fallback. */
  descriptionText: string;
  descriptionSource: "json-ld" | "readability" | "none";
  /** Soft fallbacks (e.g. og:site_name) when JSON-LD hiringOrganization is missing. */
  companyHints?: string[];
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

  const company =
    companyFromHiringOrganization(posting?.hiringOrganization) ||
    (input.companyHints ?? []).map(usableCompanyHint).find(Boolean) ||
    "";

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
