import { isApproved } from "./approval.js";
import {
  HistoryLogError,
  buildPreviewText,
  generateResumeDocument,
  retryResumeHistory,
  type ResumeSelection,
} from "./docs.js";
import { ensureResumeAuth } from "./drive.js";
import { openDrivePicker } from "./drive-picker.js";
import { EMPLOYER_PLACEHOLDERS, type ContentLibrary } from "./library-types.js";
import { buildMatch, validateSelection, type MatchResult } from "./match.js";
import { assertResumeSettings, loadResumeSettings } from "./settings.js";
import { existingVersionLabels, loadContentLibrary } from "./sheets.js";
import type { CapturedJob, JobRecord, ResumePrepPayload } from "./types.js";

// #region agent log
async function agentLog(
  hypothesisId: string,
  location: string,
  message: string,
  data: Record<string, unknown>,
): Promise<void> {
  const payload = {
    sessionId: "47d40a",
    runId: "pre-fix",
    hypothesisId,
    location,
    message,
    data,
    timestamp: Date.now(),
  };
  console.log("[debug-47d40a]", payload);
  try {
    await fetch("http://127.0.0.1:7825/ingest/a4c905f4-4001-430c-92e1-41bf3003d7cc", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "47d40a" },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    console.warn("[debug-47d40a] ingest failed", error);
    const existing = document.querySelector<HTMLPreElement>("#debug-47d40a-log");
    const pre =
      existing ??
      (() => {
        const node = document.createElement("pre");
        node.id = "debug-47d40a-log";
        node.hidden = true;
        document.body.append(node);
        return node;
      })();
    pre.textContent = `${pre.textContent ?? ""}${JSON.stringify(payload)}\n`;
  }
}
// #endregion

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

const status = requireElement<HTMLParagraphElement>("#status");
const jobSummary = requireElement<HTMLParagraphElement>("#job-summary");
const requiredInput = requireElement<HTMLTextAreaElement>("#required");
const preferredInput = requireElement<HTMLTextAreaElement>("#preferred");
const customFolder = requireElement<HTMLInputElement>("#custom-folder");
const customFolderLabel = requireElement<HTMLElement>("#custom-folder-label");
const defaultFolderLabel = requireElement<HTMLElement>("#default-folder-label");
const besideSourceLabel = requireElement<HTMLLabelElement>("#beside-source-label");
const besideSourceText = requireElement<HTMLElement>("#beside-source-text");
const selectionSection = requireElement<HTMLElement>("#selection");
const pickerDialog = requireElement<HTMLDialogElement>("#drive-picker");
const pickerHeading = requireElement<HTMLHeadingElement>("#drive-picker-heading");
const pickerPath = requireElement<HTMLParagraphElement>("#drive-picker-path");
const pickerStatus = requireElement<HTMLParagraphElement>("#drive-picker-status");
const pickerList = requireElement<HTMLUListElement>("#drive-picker-list");
const pickerUp = requireElement<HTMLButtonElement>("#drive-picker-up");
const pickerUseFolder = requireElement<HTMLButtonElement>("#drive-picker-use-folder");
const warningsEl = requireElement<HTMLParagraphElement>("#warnings");
const titleSelect = requireElement<HTMLSelectElement>("#title");
const summarySelect = requireElement<HTMLSelectElement>("#summary");
const skillsEl = requireElement<HTMLDivElement>("#skills");
const employersEl = requireElement<HTMLDivElement>("#employers");
const preview = requireElement<HTMLTextAreaElement>("#preview");
const saveButton = requireElement<HTMLButtonElement>("#save");
const retryHistoryButton = requireElement<HTMLButtonElement>("#retry-history");
const result = requireElement<HTMLParagraphElement>("#result");
const driveLink = requireElement<HTMLAnchorElement>("#drive-link");

let payload: ResumePrepPayload | undefined;
let library: ContentLibrary | undefined;
let match: MatchResult | undefined;
let pendingHistory: {
  selection: ResumeSelection;
  generationId: string;
  versionLabel: string;
  documentUrl: string;
} | undefined;

document.querySelector("#close")?.addEventListener("click", () => window.close());
document.querySelector("#open-settings")?.addEventListener("click", () => {
  void chrome.tabs.create({ url: chrome.runtime.getURL("profile.html") });
});

function selectedDestinationFolder(defaultId: string, sourceId: string): string {
  const mode = document.querySelector<HTMLInputElement>('input[name="destination"]:checked')?.value;
  if (mode === "beside-source") {
    if (!sourceId) throw new Error("Save beside source requires a source folder ID in settings.");
    return sourceId;
  }
  if (mode === "custom") {
    const id = customFolder.value.trim();
    if (!id) throw new Error("Choose a custom destination folder from Drive.");
    return id;
  }
  if (!defaultId) throw new Error("Choose the default generated-resumes folder in Profile settings.");
  return defaultId;
}

function currentSelection(): ResumeSelection {
  if (!payload || !library || !match) throw new Error("Load the library before saving.");

  const titleId = titleSelect.value || undefined;
  const summaryId = summarySelect.value || undefined;
  const skillIds = [...skillsEl.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked")].map(
    (input) => input.value,
  );
  const bulletsByPlaceholder: Record<string, string[]> = {};
  const bulletIdsByPlaceholder: Record<string, string[]> = {};

  for (const slot of EMPLOYER_PLACEHOLDERS) {
    const selects = [
      ...employersEl.querySelectorAll<HTMLSelectElement>(`select[data-placeholder="${slot.placeholder}"]`),
    ];
    const ids = selects.map((select) => select.value).filter(Boolean);
    bulletIdsByPlaceholder[slot.placeholder] = ids;
    bulletsByPlaceholder[slot.placeholder] = ids.map((id) => {
      const bullet = library!.bullets.find((row) => row.bulletId === id);
      return bullet?.existingBullet ?? "";
    });
  }

  const title = library.jobTitles.find((row) => row.id === titleId);
  const summary = library.summaries.find((row) => row.summaryId === summaryId);

  return {
    company: payload.company,
    targetTitle: title?.jobTitle || payload.role,
    jobPostingUrl: payload.url,
    titleText: title?.jobTitle || "",
    summaryText: summary?.summary || "",
    summaryId: summaryId || "",
    skillIds,
    bulletsByPlaceholder,
    bulletIdsByPlaceholder,
    destinationFolderId: "",
  };
}

function renderWarnings(lines: string[]): void {
  warningsEl.replaceChildren();
  if (!lines.length) return;
  const list = document.createElement("ul");
  for (const line of lines) {
    const item = document.createElement("li");
    item.textContent = line;
    list.append(item);
  }
  warningsEl.append(list);
}

function fillSelect(
  select: HTMLSelectElement,
  options: { value: string; label: string }[],
  selected?: string,
): void {
  select.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = "Select…";
  select.append(empty);
  for (const option of options) {
    const node = document.createElement("option");
    node.value = option.value;
    node.textContent = option.label;
    select.append(node);
  }
  if (selected) select.value = selected;
}

function approvalTag(value: string | undefined | null): string {
  return isApproved(value) ? "" : "[Not approved] ";
}

function renderMatch(): void {
  if (!library || !match || !payload) return;
  selectionSection.hidden = false;

  // Show all library rows so dropdowns are never mysteriously empty; save still
  // requires Yes/Approved via validateSelection.
  fillSelect(
    titleSelect,
    library.jobTitles.map((row) => ({
      value: row.id,
      label: `${approvalTag(row.approved)}${row.jobTitle}`,
    })),
    match.selectedTitle?.id,
  );
  fillSelect(
    summarySelect,
    library.summaries.map((row) => ({
      value: row.summaryId,
      label: `${approvalTag(row.status)}${
        row.focus ? `${row.focus}: ${row.summary.slice(0, 80)}` : row.summary.slice(0, 100)
      }`,
    })),
    match.selectedSummary?.summaryId,
  );

  skillsEl.replaceChildren();
  const skillRows = [...library.skills].sort((a, b) => {
    const aOk = isApproved(a.verified) ? 1 : 0;
    const bOk = isApproved(b.verified) ? 1 : 0;
    return bOk - aOk || a.skill.localeCompare(b.skill);
  });
  for (const skill of skillRows) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = skill.skillId;
    input.checked = match.selectedSkillIds.includes(skill.skillId);
    label.append(
      input,
      document.createTextNode(
        ` ${approvalTag(skill.verified)}${skill.skill} (${skill.category || "uncategorized"})`,
      ),
    );
    skillsEl.append(label);
  }

  employersEl.replaceChildren();
  for (const employer of match.employers) {
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = employer.label;
    fieldset.append(legend);
    if (employer.gap) {
      const gap = document.createElement("p");
      gap.className = "warnings";
      gap.textContent = employer.gap;
      fieldset.append(gap);
    }
    if (employer.candidates.length === 0) {
      const empty = document.createElement("p");
      empty.className = "warnings";
      empty.textContent = employer.employerIds.length
        ? `No bullets in the library for employer ID(s) ${employer.employerIds.join(", ")}.`
        : "No employment row matched this template slot.";
      fieldset.append(empty);
    }
    for (let index = 0; index < 3; index += 1) {
      const label = document.createElement("label");
      label.textContent = `Bullet ${index + 1}`;
      const select = document.createElement("select");
      select.dataset.placeholder = employer.placeholder;
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = employer.candidates.length
        ? "Select bullet…"
        : "No bullets available…";
      select.append(empty);
      for (const candidate of employer.candidates) {
        const option = document.createElement("option");
        option.value = candidate.bullet.bulletId;
        const hits = [
          ...candidate.matchedRequired,
          ...candidate.matchedPreferred,
          ...candidate.matchedDescription,
        ].slice(0, 4);
        const reason = hits.length
          ? ` [score ${candidate.score}: ${hits.join(", ")}]`
          : ` [score ${candidate.score}]`;
        option.textContent =
          `${approvalTag(candidate.bullet.status)}${reason} ${candidate.bullet.existingBullet}`.slice(
            0,
            180,
          );
        select.append(option);
      }
      const preselected = employer.selectedBullets[index];
      if (preselected) select.value = preselected.bulletId;
      label.append(select);
      fieldset.append(label);
    }
    employersEl.append(fieldset);
  }

  refreshPreview();
  saveButton.disabled = !match.canGenerate;
}

function refreshPreview(): void {
  if (!library || !payload) return;
  const selection = currentSelection();
  preview.value = buildPreviewText(library, selection);
  const validation = validateSelection(library, {
    titleId: titleSelect.value || undefined,
    summaryId: summarySelect.value || undefined,
    skillIds: selection.skillIds,
    bulletsByPlaceholder: selection.bulletIdsByPlaceholder,
  });
  // Prefer library-gap blockers from matching (e.g. nothing approved yet) over
  // generic empty-select messages from validateSelection.
  const libraryBlockers = (match?.blockers ?? []).map((line) => `Blocked: ${line}`);
  const selectionBlockers = validation.blockers
    .filter((line) => {
      if (libraryBlockers.length === 0) return true;
      if (line === "Select an approved job title headline.") return false;
      if (/must have exactly 3 bullets\.$/.test(line)) return false;
      return true;
    })
    .map((line) => `Blocked: ${line}`);
  renderWarnings([
    ...libraryBlockers,
    ...selectionBlockers,
    ...validation.warnings,
    ...(match?.warnings ?? []),
  ]);
  saveButton.disabled = validation.blockers.length > 0 || Boolean(match && !match.canGenerate);
}

async function attachToJob(versionLabel: string, url: string): Promise<void> {
  if (!payload) return;
  const stored = await chrome.storage.local.get("jobs");
  const jobs = Array.isArray(stored.jobs) ? (stored.jobs as JobRecord[]) : [];
  const next = jobs.map((job) =>
    job.id === payload!.jobId
      ? { ...job, resumeVersion: versionLabel, resumeUrl: url }
      : job,
  );
  await chrome.storage.local.set({ jobs: next });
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
    ? "Scraped qualifications loaded. Review them, then load the library — or scrape the job tab again."
    : "No scraped description yet. Open the job posting and click Scrape job page.";

  const settings = await loadResumeSettings();
  if (settings.defaultOutputFolderName) {
    defaultFolderLabel.textContent = `Default folder: ${settings.defaultOutputFolderName}`;
  }
  if (settings.sourceFolderId) {
    besideSourceLabel.hidden = false;
    besideSourceText.textContent = settings.sourceFolderName
      ? `Save beside source (${settings.sourceFolderName})`
      : "Save beside source";
  }

  requireElement<HTMLButtonElement>("#scrape-page").addEventListener("click", () => {
    void (async () => {
      const scrapeButton = requireElement<HTMLButtonElement>("#scrape-page");
      scrapeButton.disabled = true;
      try {
        status.textContent = "Scraping the active job tab…";
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        // Prefer a tab whose URL matches the saved job; otherwise use the active http(s) tab.
        const tabs = await chrome.tabs.query({ currentWindow: true });
        const matched =
          tabs.find((item) => item.id && item.url && payload && item.url.startsWith(payload.url.split("?")[0] || "")) ||
          tabs.find((item) => item.active && item.id && /^https?:/.test(item.url ?? "")) ||
          tab;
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
        const timedOut = Symbol("scrape-timeout");
        const raced = await Promise.race([
          scrapePromise,
          new Promise<typeof timedOut>((resolve) => {
            // Allow SPA hydration wait inside scrapeJobPage (~7s) plus overhead.
            setTimeout(() => resolve(timedOut), 12000);
          }),
        ]);
        if (raced === timedOut) {
          throw new Error("Scrape timed out. Paste qualifications manually, or try again on a simpler tab.");
        }
        const [result] = raced;
        const captured = result?.result;
        if (!captured) throw new Error("No content returned from the job page.");
        requiredInput.value = captured.requiredQualifications || captured.jobDescription;
        preferredInput.value = captured.preferredQualifications;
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

        const stored = await chrome.storage.local.get("jobs");
        const jobs = Array.isArray(stored.jobs) ? (stored.jobs as JobRecord[]) : [];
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
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : "Could not scrape the job page.";
      } finally {
        scrapeButton.disabled = false;
      }
    })();
  });

  requireElement<HTMLButtonElement>("#pick-custom-folder").addEventListener("click", () => {
    void (async () => {
      const item = await openDrivePicker({
        title: "Choose destination folder",
        selectFolders: true,
        dialog: pickerDialog,
        heading: pickerHeading,
        path: pickerPath,
        status: pickerStatus,
        list: pickerList,
        upButton: pickerUp,
        useFolderButton: pickerUseFolder,
      });
      if (!item) return;
      customFolder.value = item.id;
      customFolderLabel.textContent = item.name;
      const customRadio = document.querySelector<HTMLInputElement>('input[name="destination"][value="custom"]');
      if (customRadio) customRadio.checked = true;
      status.textContent = `Custom destination set to “${item.name}”.`;
    })();
  });

  requireElement<HTMLButtonElement>("#load-library").addEventListener("click", () => {
    void (async () => {
      try {
        status.textContent = "Authorizing Google and loading the content library…";
        saveButton.disabled = true;
        await ensureResumeAuth();
        const resumeSettings = await loadResumeSettings();
        assertResumeSettings(resumeSettings);
        library = await loadContentLibrary(resumeSettings.spreadsheetId);
        // #region agent log
        const statusSamples = (
          rows: { status?: string; approved?: string; verified?: string }[],
          key: "status" | "approved" | "verified",
        ) => {
          const counts: Record<string, number> = {};
          for (const row of rows) {
            const raw = (row[key] ?? "").trim() || "(empty)";
            counts[raw] = (counts[raw] ?? 0) + 1;
          }
          return counts;
        };
        await agentLog("H1-H5", "resume.ts:load-library", "Library loaded raw counts and approval status samples", {
          titles: library.jobTitles.length,
          titleApprovedStatuses: statusSamples(library.jobTitles, "approved"),
          summaries: library.summaries.length,
          summaryStatuses: statusSamples(library.summaries, "status"),
          bullets: library.bullets.length,
          bulletStatuses: statusSamples(library.bullets, "status"),
          skills: library.skills.length,
          skillVerified: statusSamples(library.skills, "verified"),
          employmentIds: library.employment.map((row) => row.employerId),
          bulletEmployerIds: [...new Set(library.bullets.map((row) => row.employerId))],
          sampleTitle: library.jobTitles[0]
            ? {
                id: library.jobTitles[0].id,
                approved: library.jobTitles[0].approved,
                title: library.jobTitles[0].jobTitle.slice(0, 60),
              }
            : null,
          sampleBullet: library.bullets[0]
            ? {
                id: library.bullets[0].bulletId,
                employerId: library.bullets[0].employerId,
                status: library.bullets[0].status,
                text: library.bullets[0].existingBullet.slice(0, 80),
              }
            : null,
        });
        // #endregion
        match = buildMatch(library, {
          requiredText: requiredInput.value,
          preferredText: preferredInput.value,
          jobDescription: payload!.jobDescription,
          advertisedTitle: payload!.role,
        });
        // #region agent log
        await agentLog("H1-H2-H4", "resume.ts:after-buildMatch", "buildMatch selection and gap summary", {
          approvedTitles: match.approvedTitles.length,
          selectedTitleId: match.selectedTitle?.id ?? null,
          approvedSummaries: match.approvedSummaries.length,
          selectedSummaryId: match.selectedSummary?.summaryId ?? null,
          approvedSkills: match.approvedSkills.length,
          selectedSkillCount: match.selectedSkillIds.length,
          blockers: match.blockers,
          canGenerate: match.canGenerate,
          employers: match.employers.map((slot) => ({
            label: slot.label,
            employerIds: slot.employerIds,
            candidateCount: slot.candidates.length,
            selectedCount: slot.selectedBullets.length,
            topScores: slot.candidates.slice(0, 3).map((row) => ({
              id: row.bullet.bulletId,
              employerId: row.bullet.employerId,
              status: row.bullet.status,
              score: row.score,
            })),
            gap: slot.gap ?? null,
          })),
        });
        // #endregion
        renderMatch();
        // #region agent log
        const afterSelection = currentSelection();
        await agentLog("H3", "resume.ts:after-renderMatch", "DOM selection after renderMatch/refreshPreview", {
          titleSelectValue: titleSelect.value,
          titleOptionCount: titleSelect.options.length,
          summarySelectValue: summarySelect.value,
          summaryOptionCount: summarySelect.options.length,
          bulletIdsByPlaceholder: afterSelection.bulletIdsByPlaceholder,
          bulletCounts: Object.fromEntries(
            Object.entries(afterSelection.bulletIdsByPlaceholder).map(([key, ids]) => [key, ids.length]),
          ),
        });
        // #endregion
        const approvedTitles = match.approvedTitles.length;
        const approvedSummaries = match.approvedSummaries.length;
        const approvedSkills = match.approvedSkills.length;
        const approvedBullets = library.bullets.filter((row) => isApproved(row.status)).length;
        const keywordNote = match.jdKeywords.length
          ? ` Ranked from keywords: ${match.jdKeywords.slice(0, 8).join(", ")}.`
          : " Little keyword overlap found — review selections carefully.";
        if (match.canGenerate) {
          status.textContent = `Review keyword-ranked selections, then save.${keywordNote}`;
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
        // #region agent log
        await agentLog("H5", "resume.ts:load-library-error", "Load library / match failed", {
          error: error instanceof Error ? error.message : String(error),
        });
        // #endregion
        status.textContent = error instanceof Error ? error.message : "Could not load the content library.";
      }
    })();
  });

  requireElement<HTMLButtonElement>("#refresh-preview").addEventListener("click", () => {
    try {
      refreshPreview();
      result.textContent = "Preview refreshed.";
    } catch (error) {
      result.textContent = error instanceof Error ? error.message : "Could not refresh preview.";
    }
  });

  selectionSection.addEventListener("change", () => {
    try {
      refreshPreview();
    } catch {
      // Ignore until library is loaded.
    }
  });

  saveButton.addEventListener("click", () => {
    void (async () => {
      if (!library || !payload) return;
      saveButton.disabled = true;
      retryHistoryButton.hidden = true;
      pendingHistory = undefined;
      driveLink.hidden = true;
      result.textContent = "Saving resume…";
      try {
        const resumeSettings = await loadResumeSettings();
        assertResumeSettings(resumeSettings);
        // Re-read library immediately before generation.
        library = await loadContentLibrary(resumeSettings.spreadsheetId);
        const selection = currentSelection();
        selection.destinationFolderId = selectedDestinationFolder(
          resumeSettings.defaultOutputFolderId,
          resumeSettings.sourceFolderId,
        );
        const validation = validateSelection(library, {
          titleId: titleSelect.value || undefined,
          summaryId: summarySelect.value || undefined,
          skillIds: selection.skillIds,
          bulletsByPlaceholder: selection.bulletIdsByPlaceholder,
        });
        if (validation.blockers.length) {
          throw new Error(validation.blockers.join(" "));
        }

        const generated = await generateResumeDocument({
          library,
          spreadsheetId: resumeSettings.spreadsheetId,
          templateDocId: resumeSettings.templateDocId,
          selection,
          existingLabels: existingVersionLabels(library.resumeHistory),
        });

        await attachToJob(generated.versionLabel, generated.documentUrl);
        result.textContent = `Saved ${generated.versionLabel}. History logged. Application status was not changed.`;
        driveLink.href = generated.documentUrl;
        driveLink.hidden = false;
      } catch (error) {
        if (error instanceof HistoryLogError) {
          pendingHistory = {
            selection: {
              ...currentSelection(),
              destinationFolderId: selectedDestinationFolder(
                (await loadResumeSettings()).defaultOutputFolderId,
                (await loadResumeSettings()).sourceFolderId,
              ),
              documentId: error.documentId,
              documentUrl: error.documentUrl,
              generationId: error.generationId,
              versionLabel: error.versionLabel,
            },
            generationId: error.generationId,
            versionLabel: error.versionLabel,
            documentUrl: error.documentUrl,
          };
          await attachToJob(error.versionLabel, error.documentUrl);
          result.textContent = error.message;
          driveLink.href = error.documentUrl;
          driveLink.hidden = false;
          retryHistoryButton.hidden = false;
        } else {
          result.textContent = error instanceof Error ? error.message : "Could not save the resume.";
        }
        saveButton.disabled = false;
      }
    })();
  });

  retryHistoryButton.addEventListener("click", () => {
    void (async () => {
      if (!pendingHistory) return;
      retryHistoryButton.disabled = true;
      try {
        const resumeSettings = await loadResumeSettings();
        await retryResumeHistory({
          spreadsheetId: resumeSettings.spreadsheetId,
          selection: pendingHistory.selection,
          generationId: pendingHistory.generationId,
          versionLabel: pendingHistory.versionLabel,
          documentUrl: pendingHistory.documentUrl,
        });
        result.textContent = "History entry repaired. No additional resume was created.";
        retryHistoryButton.hidden = true;
        pendingHistory = undefined;
      } catch (error) {
        result.textContent = error instanceof Error ? error.message : "Could not repair history logging.";
      } finally {
        retryHistoryButton.disabled = false;
      }
    })();
  });
}

void init().catch(() => {
  status.textContent = "Could not open resume preparation. Reopen it from the tracker.";
});
