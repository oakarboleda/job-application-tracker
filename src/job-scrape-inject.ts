import { scrapeJobPage } from "./scrape-page.js";

declare global {
  // eslint-disable-next-line no-var
  var __jatScrapeJobPage: (() => ReturnType<typeof scrapeJobPage>) | undefined;
}

globalThis.__jatScrapeJobPage = scrapeJobPage;
