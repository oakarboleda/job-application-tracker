import { Readability } from "@mozilla/readability";
import {
  buildCapturedJob,
  descriptionFromJsonLd,
  findJobPosting,
  normalizeScrapedText,
} from "./scrape.js";
import type { CapturedJob } from "./types.js";

/**
 * Runs in the job tab (bundled inject script).
 * Priority: JSON-LD JobPosting description → Mozilla Readability main content.
 */
export function scrapeJobPage(): CapturedJob {
  const clean = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

  let posting: Record<string, unknown> | null = null;
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const content = script.textContent;
      if (!content) continue;
      posting = findJobPosting(JSON.parse(content) as unknown);
      if (posting) break;
    } catch {
      // Ignore malformed JSON-LD.
    }
  }

  const meta = (name: string): string =>
    clean(document.querySelector<HTMLMetaElement>(`meta[property="${name}"]`)?.content) ||
    clean(document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content);

  const jsonLdDescription = descriptionFromJsonLd(posting);
  let descriptionText = jsonLdDescription;
  let descriptionSource: "json-ld" | "readability" | "none" = jsonLdDescription ? "json-ld" : "none";

  if (!descriptionText) {
    try {
      const clone = document.cloneNode(true) as Document;
      const article = new Readability(clone).parse();
      const text = normalizeScrapedText(article?.textContent || "");
      if (text.length >= 80) {
        descriptionText = text;
        descriptionSource = "readability";
      }
    } catch {
      // Readability can fail on unusual DOMs; leave description empty.
    }
  }

  return buildCapturedJob({
    posting,
    h1: clean(document.querySelector("main h1, h1")?.textContent),
    ogTitle: meta("og:title"),
    url: location.href,
    descriptionText,
    descriptionSource,
  });
}
