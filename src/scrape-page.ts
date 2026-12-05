import { Readability } from "@mozilla/readability";
import {
  buildCapturedJob,
  descriptionFromJsonLd,
  findJobPosting,
  normalizeScrapedText,
} from "./scrape.js";
import type { CapturedJob } from "./types.js";

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function meta(name: string): string {
  return (
    clean(document.querySelector<HTMLMetaElement>(`meta[property="${name}"]`)?.content) ||
    clean(document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content)
  );
}

function readJobPostingFromDom(): Record<string, unknown> | null {
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const content = script.textContent;
      if (!content) continue;
      const posting = findJobPosting(JSON.parse(content) as unknown);
      if (posting) return posting;
    } catch {
      // Ignore malformed JSON-LD.
    }
  }
  return null;
}

function hasUsablePageText(): boolean {
  return (document.body?.innerText?.length ?? 0) >= 400;
}

/** Workable and similar SPAs inject JobPosting JSON-LD after first paint. */
async function waitForJobContent(timeoutMs = 7000): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const posting = readJobPostingFromDom();
    if (posting && descriptionFromJsonLd(posting)) return;
    if (posting && clean(posting.title)) return;
    if (hasUsablePageText()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/**
 * Runs in the job tab (bundled inject script).
 * Priority: JSON-LD JobPosting description → Mozilla Readability main content.
 */
export async function scrapeJobPage(): Promise<CapturedJob> {
  await waitForJobContent();

  const posting = readJobPostingFromDom();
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
