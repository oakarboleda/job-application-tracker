import { isApproved } from "./approval.js";
import { ensureResumeAuth } from "./drive.js";
import { buildMatch, type MatchResult } from "./match.js";
import { assertResumeSettings, loadResumeSettings } from "./settings.js";
import { loadContentLibrary } from "./sheets.js";
import type {
  CapturedJob,
  JobRecord,
  ResumePrepPayload,
  ResumeSelectionsPayload,
} from "./types.js";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

const status = requireElement<HTMLParagraphElement>("#status");
const jobSummary = requireElement<HTMLParagraphElement>("#job-summary");
const requiredInput = requireElement<HTMLTextAreaElement>("#required");
const preferredInput = requireElement<HTMLTextAreaElement>("#preferred");
const matchSummary = requireElement<HTMLElement>("#match-summary");
const matchOverview = requireElement<HTMLParagraphElement>("#match-overview");
const matchWarnings = requireElement<HTMLParagraphElement>("#match-warnings");
const openSelectionsButton = requireElement<HTMLButtonElement>("#open-selections");

let payload: ResumePrepPayload | undefined;
let lastMatch: MatchResult | undefined;

document.querySelector("#close")?.addEventListener("click", () => window.close());
document.querySelector("#open-settings")?.addEventListener("click", () => {
  void chrome.tabs.create({ url: chrome.runtime.getURL("profile.html") });
});

function renderMatchSummary(match: MatchResult): void {
  matchSummary.hidden = false;
  const skillCount = match.selectedSkillIds.length;
  const keywordCount = match.selectedKeywordIds.length;
  const employerCount = match.employers.length;
  matchOverview.textContent =
    `Matched ${skillCount} skill${skillCount === 1 ? "" : "s"}, ` +
    `${keywordCount} keyword${keywordCount === 1 ? "" : "s"}, ` +
    `and ${employerCount} employer slot${employerCount === 1 ? "" : "s"}` +
    (match.canGenerate ? " — ready to review." : " — review gaps before saving.");

  matchWarnings.replaceChildren();
  const lines = [...match.blockers.map((line) => `Blocked: ${line}`), ...match.warnings];
  if (!lines.length) return;
  const list = document.createElement("ul");
  for (const line of lines.slice(0, 8)) {
    const item = document.createElement("li");
    item.textContent = line;
    list.append(item);
  }
  if (lines.length > 8) {
    const more = document.createElement("li");
    more.textContent = `…and ${lines.length - 8} more on the selections page.`;
    list.append(more);
  }
  matchWarnings.append(list);
}

async function init(): Promise<void> {
  const key = `resume-prep:${location.hash.slice(1)}`;
  const stored = await chrome.storage.session.get(key);
  payload = stored[key] as ResumePrepPayload | undefined;
  if (!payload) {
    status.textContent = "Open Prepare resume from a saved job in the tracker.";
    return;
  }
  await chrome.storage.session.remove(key);
  history.replaceState(null, "", location.pathname);

  jobSummary.textContent = `${payload.role} · ${payload.company}`;
  requiredInput.value = payload.requiredQualifications || payload.jobDescription;
  preferredInput.value = payload.preferredQualifications;
  status.textContent = payload.jobDescription
    ? "Review the scraped qualifications, then load the library."
    : "Little description text yet — scrape the job page or paste qualifications, then load the library.";

  requireElement<HTMLButtonElement>("#scrape-page").addEventListener("click", () => {
    void (async () => {
      const scrapeButton = requireElement<HTMLButtonElement>("#scrape-page");
      scrapeButton.disabled = true;
      try {
        status.textContent = "Scraping the active job tab…";
        const jobUrl = payload?.url ?? "";
        const jobPath = (() => {
          try {
            return new URL(jobUrl).pathname.replace(/\/$/, "");
          } catch {
            return jobUrl.split("?")[0] || "";
          }
        })();
        const tabs = await chrome.tabs.query({});
        const httpTabs = tabs.filter((item) => item.id && /^https?:/.test(item.url ?? ""));
        const matched =
          httpTabs.find((item) => {
            const url = item.url ?? "";
            if (jobUrl && url.startsWith(jobUrl.split("?")[0] || "")) return true;
            if (jobPath.length > 8 && url.includes(jobPath)) return true;
            return false;
          }) ||
          httpTabs.find((item) => item.active) ||
          httpTabs[0];
        if (!matched?.id || !/^https?:/.test(matched.url ?? "")) {
          throw new Error("Open the job posting in a browser tab, then scrape again.");
        }
        await chrome.scripting.executeScript({
          target: { tabId: matched.id },
          files: ["dist/job-scrape-inject.js"],
        });
        const scrapePromise = chrome.scripting.executeScript({
          target: { tabId: matched.id },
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
        const timedOut = Symbol("timeout");
        const raced = await Promise.race([
          scrapePromise,
          new Promise<typeof timedOut>((resolve) => {
            window.setTimeout(() => resolve(timedOut), 12_000);
          }),
        ]);
        if (raced === timedOut) {
          throw new Error("Scrape timed out on this page. Paste the description or try a simpler tab.");
        }
        const [result] = raced;
        const captured = result?.result as CapturedJob | undefined;
        if (!captured) throw new Error("No scrape result returned from the page.");

        payload = {
          ...payload!,
          requiredQualifications: captured.requiredQualifications,
          preferredQualifications: captured.preferredQualifications,
          jobDescription: captured.jobDescription,
          role: captured.role || payload!.role,
          company: captured.company || payload!.company,
          url: captured.url || payload!.url,
        };
        jobSummary.textContent = `${payload.role} · ${payload.company}`;
        requiredInput.value = payload.requiredQualifications || payload.jobDescription;
        preferredInput.value = payload.preferredQualifications;

        const jobsStored = await chrome.storage.local.get("jobs");
        const jobs = Array.isArray(jobsStored.jobs) ? (jobsStored.jobs as JobRecord[]) : [];
        const next = jobs.map((job) =>
          job.id === payload!.jobId
            ? {
                ...job,
                requiredQualifications: payload!.requiredQualifications,
                preferredQualifications: payload!.preferredQualifications,
                jobDescription: payload!.jobDescription,
              }
            : job,
        );
        await chrome.storage.local.set({ jobs: next });

        status.textContent = captured.jobDescription
          ? "Scraped job description from the page. Review required/preferred text, then load the library."
          : "Scrape finished, but little description text was found. Paste qualifications manually if needed.";
        matchSummary.hidden = true;
        lastMatch = undefined;
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : "Could not scrape the job page.";
      } finally {
        scrapeButton.disabled = false;
      }
    })();
  });

  requireElement<HTMLButtonElement>("#load-library").addEventListener("click", () => {
    void (async () => {
      try {
        status.textContent = "Authorizing Google and loading the content library…";
        openSelectionsButton.disabled = true;
        await ensureResumeAuth();
        const resumeSettings = await loadResumeSettings();
        assertResumeSettings(resumeSettings);
        const library = await loadContentLibrary(resumeSettings.spreadsheetId);
        const match = buildMatch(library, {
          requiredText: requiredInput.value,
          preferredText: preferredInput.value,
          jobDescription: payload!.jobDescription,
          advertisedTitle: payload!.role,
        });
        lastMatch = match;
        renderMatchSummary(match);
        openSelectionsButton.disabled = false;

        const approvedTitles = match.approvedTitles.length;
        const approvedSummaries = match.approvedSummaries.length;
        const approvedSkills = match.approvedSkills.length;
        const approvedBullets = library.bullets.filter((row) => isApproved(row.status)).length;
        const keywordNote = match.jdKeywords.length
          ? ` Ranked from keywords: ${match.jdKeywords.slice(0, 8).join(", ")}.`
          : " Little keyword overlap found — review selections carefully.";
        if (match.canGenerate) {
          status.textContent = `Match complete.${keywordNote}`;
        } else if (approvedTitles === 0 || approvedBullets === 0) {
          status.textContent =
            `Cannot generate yet — library approvals are empty ` +
            `(titles ${approvedTitles}/${library.jobTitles.length}, ` +
            `summaries ${approvedSummaries}/${library.summaries.length}, ` +
            `skills ${approvedSkills}/${library.skills.length}, ` +
            `bullets ${approvedBullets}/${library.bullets.length}). ` +
            `In the content library spreadsheet, set Approved/Status/Verified to Yes or Approved, then Load library again.`;
        } else {
          status.textContent = `Matching found gaps.${keywordNote}`;
        }
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : "Could not load the content library.";
        matchSummary.hidden = true;
        lastMatch = undefined;
      }
    })();
  });

  openSelectionsButton.addEventListener("click", () => {
    void (async () => {
      if (!payload || !lastMatch) {
        status.textContent = "Load the library and match first.";
        return;
      }
      openSelectionsButton.disabled = true;
      try {
        // Keep local job description in sync with edited textareas.
        payload = {
          ...payload,
          requiredQualifications: requiredInput.value,
          preferredQualifications: preferredInput.value,
          jobDescription: payload.jobDescription || requiredInput.value,
        };
        const id = crypto.randomUUID();
        const key = `resume-selections:${id}`;
        const handoff: ResumeSelectionsPayload = {
          job: payload,
          requiredText: requiredInput.value,
          preferredText: preferredInput.value,
        };
        await chrome.storage.session.set({ [key]: handoff });
        await chrome.tabs.create({ url: chrome.runtime.getURL(`selections.html#${id}`) });
      } catch (error) {
        status.textContent =
          error instanceof Error ? error.message : "Could not open approved selections.";
      } finally {
        openSelectionsButton.disabled = false;
      }
    })();
  });
}

void init().catch(() => {
  status.textContent = "Could not open resume preparation. Reopen it from the tracker.";
});
