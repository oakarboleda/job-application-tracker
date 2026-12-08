import type { CapturedJob } from "./types.js";

async function activeHttpTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/i.test(tab.url)) {
    throw new Error("Open a job posting in its own http(s) tab and try again.");
  }
  return tab.id;
}

/** JSON-LD first, then Mozilla Readability — bundled inject so Readability can load in MV3. */
export async function scrapeActiveJobPage(): Promise<CapturedJob> {
  const tabId = await activeHttpTabId();
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["dist/job-scrape-inject.js"],
    });
    const scrapePromise = chrome.scripting.executeScript({
      target: { tabId },
      func: async () => {
        const scrape = (
          globalThis as unknown as {
            __jatScrapeJobPage?: () => CapturedJob | Promise<CapturedJob>;
          }
        ).__jatScrapeJobPage;
        if (typeof scrape !== "function") return null;
        return await scrape();
      },
    });
    const timedOut = Symbol("scrape-timeout");
    const raced = await Promise.race([
      scrapePromise,
      new Promise<typeof timedOut>((resolve) => {
        setTimeout(() => resolve(timedOut), 12000);
      }),
    ]);
    if (raced === timedOut) {
      throw new Error("Scrape timed out on this page. Try a simpler tab.");
    }
    const [result] = raced;
    const captured = result?.result;
    if (!captured) throw new Error("No scrape result returned from the page.");
    return captured;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("Chrome could not access this page. Open the posting in its own tab.");
  }
}
