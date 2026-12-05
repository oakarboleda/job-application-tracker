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
const matchedKeywordsEl = requireElement<HTMLDivElement>("#matched-keywords");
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
  const skillIds = Array.from(
    skillsEl.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked"),
  ).map((input) => input.value);
  const bulletsByPlaceholder: Record<string, string[]> = {};
  const bulletIdsByPlaceholder: Record<string, string[]> = {};

  for (const slot of EMPLOYER_PLACEHOLDERS) {
    const selects = slotBulletSelects(slot.placeholder);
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
    keywordsText: Array.from(
      matchedKeywordsEl.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked"),
    )
      .map((input) => input.dataset.label || input.value)
      .filter(Boolean)
      .join(", "),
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

/** Collect the three bullet selects for a template placeholder without CSS attribute quoting issues. */
function slotBulletSelects(placeholder: string): HTMLSelectElement[] {
  return Array.from(employersEl.querySelectorAll<HTMLSelectElement>("select")).filter(
    (select) => select.dataset.placeholder === placeholder,
  );
}

/** Disable options already chosen in sibling bullet dropdowns for the same employer. */
function syncBulletSelectOptions(fieldset: HTMLFieldSetElement): void {
  const selects = Array.from(fieldset.querySelectorAll<HTMLSelectElement>("select"));
  const selected = new Set(selects.map((select) => select.value).filter(Boolean));
  for (const select of selects) {
    const current = select.value;
    for (const option of Array.from(select.options)) {
      if (!option.value) {
        option.disabled = false;
        continue;
      }
      option.disabled = selected.has(option.value) && option.value !== current;
    }
  }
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
  const currentMatch = match;
  const skillScores = currentMatch.skillScores ?? {};
  const selectedSkillSet = new Set(currentMatch.selectedSkillIds);
  const skillRows = [...library.skills].sort((a, b) => {
    const aSelected = selectedSkillSet.has(a.skillId) ? 1 : 0;
    const bSelected = selectedSkillSet.has(b.skillId) ? 1 : 0;
    const aScore = skillScores[a.skillId] ?? 0;
    const bScore = skillScores[b.skillId] ?? 0;
    const aOk = isApproved(a.verified) ? 1 : 0;
    const bOk = isApproved(b.verified) ? 1 : 0;
    return bSelected - aSelected || bScore - aScore || bOk - aOk || a.skill.localeCompare(b.skill);
  });
  for (const skill of skillRows) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = skill.skillId;
    const matched = selectedSkillSet.has(skill.skillId);
    input.checked = matched;
    const score = skillScores[skill.skillId];
    const scoreNote =
      typeof score === "number" && score > 0 ? ` · score ${score.toFixed(1)}` : "";
    const matchedNote = matched ? " · auto-selected" : "";
    label.append(
      input,
      document.createTextNode(
        ` ${approvalTag(skill.verified)}${skill.skill} (${skill.category || "uncategorized"})${scoreNote}${matchedNote}`,
      ),
    );
    skillsEl.append(label);
  }

  matchedKeywordsEl.replaceChildren();
  delete matchedKeywordsEl.dataset.empty;
  const keywordCandidates = currentMatch.keywordCandidates ?? [];
  const selectedKeywordSet = new Set(currentMatch.selectedKeywordIds ?? []);
  if (keywordCandidates.length === 0) {
    matchedKeywordsEl.dataset.empty = "true";
    matchedKeywordsEl.textContent =
      "No keyword-bank terms matched the job description. Add bank terms or paste more of the posting.";
  } else {
    for (const candidate of keywordCandidates) {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = candidate.keywordId;
      input.dataset.label = candidate.label;
      const auto = selectedKeywordSet.has(candidate.keywordId);
      input.checked = auto;
      const evidenceNote = candidate.hasEvidence ? " · evidenced" : " · no approved evidence yet";
      const autoNote = auto ? " · auto-selected" : "";
      label.append(
        input,
        document.createTextNode(` ${candidate.label}${evidenceNote}${autoNote}`),
      );
      matchedKeywordsEl.append(label);
    }
  }

  employersEl.replaceChildren();
  for (const employer of currentMatch.employers) {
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
    // One option per bullet ID (sheet duplicates collapse to the highest-scoring row).
    const candidatesById = new Map<string, (typeof employer.candidates)[number]>();
    for (const candidate of employer.candidates) {
      const id = candidate.bullet.bulletId.trim();
      if (!id) continue;
      const previous = candidatesById.get(id);
      if (!previous || candidate.score > previous.score) candidatesById.set(id, candidate);
    }
    const uniqueCandidates = Array.from(candidatesById.values());
    const usedIds = new Set<string>();
    for (let index = 0; index < 3; index += 1) {
      const label = document.createElement("label");
      label.textContent = `Bullet ${index + 1}`;
      const select = document.createElement("select");
      select.dataset.placeholder = employer.placeholder;
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = uniqueCandidates.length
        ? "Select bullet…"
        : "No bullets available…";
      select.append(empty);
      for (const candidate of uniqueCandidates) {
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
      const preselected = employer.selectedBullets.find(
        (bullet) => bullet.bulletId && !usedIds.has(bullet.bulletId),
      );
      if (preselected && candidatesById.has(preselected.bulletId.trim())) {
        select.value = preselected.bulletId;
        usedIds.add(preselected.bulletId);
      }
      label.append(select);
      fieldset.append(label);
    }
    syncBulletSelectOptions(fieldset);
    employersEl.append(fieldset);
  }

  refreshPreview();
}

function selectionValidation(): ReturnType<typeof validateSelection> {
  if (!library) return { blockers: ["Load the library before saving."], warnings: [] };
  const selection = currentSelection();
  return validateSelection(library, {
    titleId: titleSelect.value || undefined,
    summaryId: summarySelect.value || undefined,
    skillIds: selection.skillIds,
    bulletsByPlaceholder: selection.bulletIdsByPlaceholder,
  });
}

function refreshPreview(): void {
  if (!library || !payload) return;
  const selection = currentSelection();
  preview.value = buildPreviewText(library, selection);
  const validation = selectionValidation();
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
  // Keep Save clickable after the library loads so a click can explain blockers
  // instead of appearing dead when match.canGenerate is sticky-false.
  saveButton.disabled = false;
  saveButton.title = validation.blockers.length
    ? validation.blockers[0] ?? "Fix blockers before saving."
    : "Save resume to Google Drive";
}

function reportSaveMessage(message: string): void {
  result.textContent = message;
  status.textContent = message;
  result.scrollIntoView({ block: "nearest", behavior: "smooth" });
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
        match = buildMatch(library, {
          requiredText: requiredInput.value,
          preferredText: preferredInput.value,
          jobDescription: payload!.jobDescription,
          advertisedTitle: payload!.role,
        });
        // #region agent log
        {
          const keywordStatusCounts: Record<string, number> = {};
          for (const row of library.keywords) {
            const key = (row.status || "(empty)").trim().toLowerCase() || "(empty)";
            keywordStatusCounts[key] = (keywordStatusCounts[key] ?? 0) + 1;
          }
          const skillVerifiedCounts: Record<string, number> = {};
          for (const row of library.skills) {
            const key = (row.verified || "(empty)").trim().toLowerCase() || "(empty)";
            skillVerifiedCounts[key] = (skillVerifiedCounts[key] ?? 0) + 1;
          }
          fetch("http://127.0.0.1:7825/ingest/a4c905f4-4001-430c-92e1-41bf3003d7cc", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "6eaaf0" },
            body: JSON.stringify({
              sessionId: "6eaaf0",
              runId: "pre-fix",
              hypothesisId: "H6_H7_H9",
              location: "resume.ts:load-library",
              message: "match + sheet approval distributions",
              data: {
                approvedSkills: match.approvedSkills.length,
                selectedSkillIds: match.selectedSkillIds,
                jdKeywordCount: match.jdKeywords.length,
                jdKeywordsSample: match.jdKeywords.slice(0, 12),
                matchedApprovedKeywordCount: match.matchedApprovedKeywords.length,
                matchedApprovedKeywordsSample: match.matchedApprovedKeywords.slice(0, 12),
                keywordCandidateCount: match.keywordCandidates.length,
                selectedKeywordIds: match.selectedKeywordIds,
                evidencedKeywordCount: match.keywordCandidates.filter((row) => row.hasEvidence).length,
                keywordStatusCounts,
                skillVerifiedCounts,
                keywordPrimarySample: library.keywords.slice(0, 15).map((row) => row.primaryKeyword),
                requiredPreview: requiredInput.value.slice(0, 240),
                requiredLen: requiredInput.value.length,
                preferredLen: preferredInput.value.length,
                jobDescriptionLen: payload?.jobDescription?.length ?? 0,
              },
              timestamp: Date.now(),
            }),
          }).catch(() => {});
        }
        // #endregion
        renderMatch();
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

  selectionSection.addEventListener("change", (event) => {
    try {
      const target = event.target;
      if (target instanceof HTMLSelectElement && target.dataset.placeholder) {
        const fieldset = target.closest("fieldset");
        if (fieldset) {
          // If this select just duplicated a sibling, clear the sibling copy.
          const siblings = Array.from(fieldset.querySelectorAll<HTMLSelectElement>("select")).filter(
            (select) => select !== target,
          );
          for (const sibling of siblings) {
            if (target.value && sibling.value === target.value) sibling.value = "";
          }
          syncBulletSelectOptions(fieldset);
        }
      }
      refreshPreview();
    } catch {
      // Ignore until library is loaded.
    }
  });

  saveButton.addEventListener("click", () => {
    void (async () => {
      if (!library || !payload) {
        reportSaveMessage("Load the library before saving.");
        return;
      }
      saveButton.disabled = true;
      retryHistoryButton.hidden = true;
      pendingHistory = undefined;
      driveLink.hidden = true;
      reportSaveMessage("Saving resume…");
      try {
        const validation = selectionValidation();
        if (validation.blockers.length) {
          refreshPreview();
          throw new Error(validation.blockers.join(" "));
        }

        await ensureResumeAuth();
        const resumeSettings = await loadResumeSettings();
        assertResumeSettings(resumeSettings);
        // Re-read library immediately before generation.
        library = await loadContentLibrary(resumeSettings.spreadsheetId);
        const selection = currentSelection();
        selection.destinationFolderId = selectedDestinationFolder(
          resumeSettings.defaultOutputFolderId,
          resumeSettings.sourceFolderId,
        );
        // #region agent log
        {
          const domChecked = Array.from(
            skillsEl.querySelectorAll<HTMLInputElement>("input[type=checkbox]:checked"),
          ).map((input) => input.value);
          const domTotal = skillsEl.querySelectorAll("input[type=checkbox]").length;
          fetch("http://127.0.0.1:7825/ingest/a4c905f4-4001-430c-92e1-41bf3003d7cc", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "6eaaf0" },
            body: JSON.stringify({
              sessionId: "6eaaf0",
              runId: "pre-fix",
              hypothesisId: "H2_H3_H8",
              location: "resume.ts:save",
              message: "selection skills/keywords before generate",
              data: {
                skillIds: selection.skillIds,
                skillCount: selection.skillIds.length,
                domChecked,
                domCheckedCount: domChecked.length,
                domTotalCheckboxes: domTotal,
                keywordsText: selection.keywordsText,
                keywordsEmpty: !selection.keywordsText,
                templateDocId: resumeSettings.templateDocId,
                librarySkillCount: library.skills.length,
                matchSelectedSkillIds: match?.selectedSkillIds ?? [],
                matchedApprovedKeywordCount: match?.matchedApprovedKeywords?.length ?? 0,
                selectedKeywordIds: match?.selectedKeywordIds ?? [],
                keywordsTextLen: selection.keywordsText.length,
                jdKeywordCount: match?.jdKeywords?.length ?? 0,
              },
              timestamp: Date.now(),
            }),
          }).catch(() => {});
        }
        // #endregion
        const revalidation = validateSelection(library, {
          titleId: titleSelect.value || undefined,
          summaryId: summarySelect.value || undefined,
          skillIds: selection.skillIds,
          bulletsByPlaceholder: selection.bulletIdsByPlaceholder,
        });
        if (revalidation.blockers.length) {
          throw new Error(revalidation.blockers.join(" "));
        }

        const generated = await generateResumeDocument({
          library,
          spreadsheetId: resumeSettings.spreadsheetId,
          templateDocId: resumeSettings.templateDocId,
          selection,
          existingLabels: existingVersionLabels(library.resumeHistory),
        });

        await attachToJob(generated.versionLabel, generated.documentUrl);
        reportSaveMessage(
          `Saved ${generated.versionLabel}. History logged. Application status was not changed.`,
        );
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
          reportSaveMessage(error.message);
          driveLink.href = error.documentUrl;
          driveLink.hidden = false;
          retryHistoryButton.hidden = false;
        } else {
          reportSaveMessage(error instanceof Error ? error.message : "Could not save the resume.");
        }
      } finally {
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
