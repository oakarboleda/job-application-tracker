import {
  clearCaptureDraft,
  companyMissing,
  loadCaptureDraft,
  saveCaptureDraft,
  type CaptureDraft,
} from "./capture-draft.js";
import { startCompanyPicker } from "./company-pick.js";
import { fillApplication, type LearnableField } from "./page.js";
import { fillTargets, forgetFieldMappings, loadFieldMappings, saveFieldMapping, type FieldMapping, type FillTarget } from "./autofill-memory.js";
import { scrapeActiveJobPage } from "./scrape-active.js";
import type { AutofillPayload, CapturedJob } from "./types.js";
import {
  careersiftFetch,
  assertCurrentSession,
  loadCareerSiftConfig,
  revokeCareerSiftSession,
  requireCareerSiftSession,
  saveCareerSiftEndpoints,
  signInWithCareerSift,
  type CareerSiftSession,
} from "./careersift.js";

import { claimLegacyImport, commitLocalImport, hasUnassignedImport, loadLocalImport, previewLocalImport } from "./local-import.js";

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element ${selector}`);
  return element;
}

function bind(selector: string, event: string, handler: (event: Event) => void | Promise<void>): void {
  requireElement(selector).addEventListener(event, (event) => { void handler(event); });
}

const message = requireElement<HTMLParagraphElement>("#message");
const authStatus = requireElement<HTMLParagraphElement>("#auth-status");
const apiBaseInput = requireElement<HTMLInputElement>("#api-base");
const appBaseInput = requireElement<HTMLInputElement>("#app-base");
const signInButton = requireElement<HTMLButtonElement>("#sign-in");
const signOutButton = requireElement<HTMLButtonElement>("#sign-out");
const profileLink = requireElement<HTMLAnchorElement>("#profile-link");
const companyNeeded = requireElement<HTMLDivElement>("#company-needed");
const companyNeededWarn = requireElement<HTMLParagraphElement>("#company-needed-warn");
const companyOverride = requireElement<HTMLInputElement>("#company-override");

const learningPanel = requireElement<HTMLDivElement>("#autofill-learning");
const learningField = requireElement<HTMLSelectElement>("#autofill-field");
const learningTarget = requireElement<HTMLSelectElement>("#autofill-target");
const employmentSelect = requireElement<HTMLSelectElement>("#autofill-employment");
let learning: { session: CareerSiftSession; tabId: number; documentId: string; origin: string; fields: LearnableField[]; mappings: FieldMapping[] } | null = null;

function closeLearning(): void {
  learning = null;
  learningPanel.hidden = true;
  learningField.replaceChildren();
  employmentSelect.replaceChildren(new Option("Contact details only", ""));
}

function setSignedInUi(signedIn: boolean): void {
  closeLearning();
  signInButton.hidden = signedIn;
  signOutButton.hidden = !signedIn;
  profileLink.hidden = !signedIn;
}

async function refreshAuthStatus(): Promise<void> {
  const config = await loadCareerSiftConfig();
  apiBaseInput.value = config.apiBaseUrl;
  appBaseInput.value = config.appBaseUrl;

  if (!config.token) {
    setSignedInUi(false);
    authStatus.textContent = "Not signed in. Sign in with your Career Sift Laravel account.";
    return;
  }

  if (config.user) {
    setSignedInUi(true);
    profileLink.href = `${config.appBaseUrl}/profile`;
    authStatus.textContent = `Signed in as ${config.user.email} (Career Sift user #${config.user.id}).`;
  }
}

async function saveEndpoints(): Promise<void> {
  await saveCareerSiftEndpoints(appBaseInput.value, apiBaseInput.value);
  await refreshAuthStatus();
  message.textContent = "Career Sift endpoints saved.";
}

function hideCompanyNeeded(): void {
  companyNeeded.hidden = true;
  companyOverride.value = "";
}

function showCompanyNeeded(draft: CaptureDraft, note?: string): void {
  companyNeeded.hidden = false;
  companyOverride.value = draft.companyOverride || draft.captured.company;
  companyNeededWarn.textContent =
    note ??
    "This page did not expose a company name. Type it below, or pick the element on the page that has the right text — capture will not run until company is set.";
  companyOverride.focus();
  companyOverride.select();
}

async function clearCaptureBadge(): Promise<void> {
  try {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Career Sift Companion" });
  } catch {
    // Ignore when action APIs are unavailable.
  }
}

async function submitCapturedJob(session: CareerSiftSession, captured: CapturedJob): Promise<void> {
  const company = captured.company.trim();
  if (!company) {
    throw new Error("Company is required before capture can run.");
  }

  const result = await careersiftFetch<{
    ambiguous: boolean;
    application?: { id: number; resume_prep_url?: string | null };
    posting?: { id: number; title: string; company: string };
    message?: string;
  }>("/jobs/capture", {
    method: "POST",
    body: JSON.stringify({
      url: captured.url,
      company,
      role: captured.role || "Untitled role",
      industry: captured.industry,
      location: captured.location,
      requiredQualifications: captured.requiredQualifications,
      preferredQualifications: captured.preferredQualifications,
      jobDescription: captured.jobDescription,
      status: "saved",
    }),
  }, session);

  await clearCaptureDraft(session);
  await clearCaptureBadge();
  hideCompanyNeeded();

  if (result.ambiguous) {
    message.textContent = result.message ?? "Ambiguous match — review in Career Sift.";
    return;
  }

  message.textContent = `Captured ${result.posting?.company ?? company} — ${result.posting?.title ?? captured.role}.`;
}

async function captureJob(): Promise<void> {
  const session = await requireCareerSiftSession();
  message.textContent = "Capturing active tab…";
  hideCompanyNeeded();
  const captured: CapturedJob = await scrapeActiveJobPage();

  if (companyMissing(captured)) {
    const draft: CaptureDraft = {
      captured,
      companyOverride: "",
      status: "needs_company",
    };
    await saveCaptureDraft(session, draft);
    showCompanyNeeded(draft);
    message.textContent = "Company missing — enter it or pick it from the page.";
    return;
  }

  await submitCapturedJob(session, captured);
}

async function resumeCaptureDraft(): Promise<void> {
  const session = await requireCareerSiftSession().catch(() => null);
  if (!session) return;
  const draft = await loadCaptureDraft(session);
  if (!draft) return;

  if (draft.status === "picking") {
    showCompanyNeeded(
      draft,
      "Company picker is active on the job tab. Click the company name there, then reopen this popup.",
    );
    message.textContent = "Waiting for a page pick…";
    return;
  }

  if (draft.status === "ready" && draft.companyOverride.trim()) {
    showCompanyNeeded(
      draft,
      `Picked “${draft.companyOverride.trim()}”. Confirm to capture, edit the name, or pick again.`,
    );
    message.textContent = "Company picked from the page — confirm to finish capture.";
    return;
  }

  showCompanyNeeded(draft);
  message.textContent = "Finish company before capture can run.";
}

async function confirmCompanyAndCapture(): Promise<void> {
  const session = await requireCareerSiftSession();
  const draft = await loadCaptureDraft(session);
  if (!draft) {
    message.textContent = "No pending capture. Click Capture this job again.";
    hideCompanyNeeded();
    return;
  }

  const company = companyOverride.value.trim();
  if (!company) {
    message.textContent = "Enter a company name, or pick it from the page.";
    companyOverride.focus();
    return;
  }

  message.textContent = "Capturing with company…";
  await submitCapturedJob(session, { ...draft.captured, company });
}

async function pickCompanyFromPage(): Promise<void> {
  const session = await requireCareerSiftSession();
  const draft = await loadCaptureDraft(session);
  if (!draft) {
    message.textContent = "No pending capture. Click Capture this job again.";
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/i.test(tab.url)) {
    throw new Error("Open the job posting tab, then try Pick from page.");
  }

  const picker = { id: crypto.randomUUID(), tabId: tab.id };
  await saveCaptureDraft(session, { ...draft, picker, status: "picking", companyOverride: companyOverride.value.trim() });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: startCompanyPicker,
    args: [picker.id],
  });

  message.textContent = "Click the company name on the page, then reopen the extension.";
  window.close();
}

async function cancelCompanyNeeded(): Promise<void> {
  const session = await requireCareerSiftSession();
  await clearCaptureDraft(session);
  await clearCaptureBadge();
  hideCompanyNeeded();
  message.textContent = "Capture cancelled.";
}

async function fillActiveApplication(): Promise<void> {
  const session = await requireCareerSiftSession();
  message.textContent = "Fetching profile…";
  const payload = await careersiftFetch<AutofillPayload>("/profile/autofill", {}, session);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) throw new Error("Open an application page first.");

  const origin = new URL(tab.url ?? "").origin;
  const mappings = await loadFieldMappings(session, origin);
  let employment;
  const selected = employmentSelect.value;
  if (selected) {
    if (!learning || learning.session.sessionId !== session.sessionId || learning.tabId !== tab.id || learning.origin !== origin) {
      closeLearning();
      throw new Error("The application or account changed. Choose the work history again.");
    }
    employment = payload.employment?.find((item) => item.id === selected);
    if (!employment) throw new Error("That employment entry is no longer approved. Reopen Teach autofill.");
  }
  await assertCurrentSession(session);
  const injection = await chrome.scripting.executeScript({
    target: selected && learning ? { tabId: tab.id, documentIds: [learning.documentId] } : { tabId: tab.id },
    func: fillApplication,
    args: [payload.profile, { expectedOrigin: origin, mappings, employment }],
  });
  await assertCurrentSession(session);
  // A work-history choice applies to one explicit fill, never a later application.
  employmentSelect.value = "";
  const result = injection[0]?.result;

  message.textContent =
    result && typeof result.filled === "number"
      ? `Filled and checked ${result.filled} fields. ${result.unverified} fills could not be verified. ${result.needsReview} other controls need review. Review the application before submitting.`
      : "Could not fill fields on this page.";
}

function updateLearningTarget(): void {
  const field = learning?.fields[Number(learningField.value)];
  learningTarget.value = learning?.mappings.find((mapping) => mapping.fingerprint === field?.fingerprint)?.target ?? "";
}

async function teachAutofill(): Promise<void> {
  closeLearning();
  const session = await requireCareerSiftSession();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/.test(tab.url)) throw new Error("Open an application page first.");
  const origin = new URL(tab.url).origin;
  const payload = await careersiftFetch<AutofillPayload>("/profile/autofill", {}, session);
  const mappings = await loadFieldMappings(session, origin);
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, func: fillApplication,
    args: [{}, { mode: "scan", expectedOrigin: origin }],
  });
  await assertCurrentSession(session);
  const result = results[0];
  if (!result?.documentId || result.result?.origin !== origin) throw new Error("Could not inspect this application.");
  const fields = result.result.fields ?? [];
  learning = { session, tabId: tab.id, documentId: result.documentId, origin, fields, mappings };
  learningField.replaceChildren();
  fields.forEach((field, index) => {
    const option = new Option(`${field.label}${field.unique ? "" : " (ambiguous; skipped)"}`, String(index));
    option.disabled = !field.unique;
    learningField.add(option);
  });
  learningField.value = String(fields.findIndex((field) => field.unique));
  learningTarget.replaceChildren(new Option("Choose a profile field…", ""));
  for (const [key, label] of Object.entries(fillTargets)) learningTarget.add(new Option(label, key));
  for (const job of payload.employment ?? []) employmentSelect.add(new Option(`${job.company} — ${job.title} — ${job.location}`, job.id));
  requireElement("#autofill-site").textContent = `Remember mappings for ${origin}`;
  requireElement("#autofill-history-note").textContent = payload.employment?.length
    ? "Choose one approved employment entry, map its company, job title or location, then click Fill this application. This choice resets after filling. Dates and other questions need manual review."
    : payload.employment ? "No approved work history is available. Open your Career Sift profile to review and approve employment entries."
      : "Work-history autofill is not available from your connected app yet. Contact mappings still work.";
  learningPanel.hidden = false;
  updateLearningTarget();
  message.textContent = fields.some((field) => field.unique)
    ? "Choose a field and confirm its mapping below. No answers have been changed."
    : "No distinguishable text fields or native dropdowns were found on this step.";
}

async function rememberAutofill(): Promise<void> {
  const state = learning;
  const field = state?.fields[Number(learningField.value)];
  const target = learningTarget.value;
  if (!state || !field?.unique || !Object.hasOwn(fillTargets, target)) throw new Error("Choose a distinguishable page field and a profile field.");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== state.tabId) throw new Error("Return to the application you inspected.");
  await assertCurrentSession(state.session);
  const [scan] = await chrome.scripting.executeScript({
    target: { tabId: state.tabId, documentIds: [state.documentId] }, func: fillApplication,
    args: [{}, { mode: "scan", expectedOrigin: state.origin }],
  });
  if (!scan?.result?.fields?.some((item) => item.fingerprint === field.fingerprint && item.unique)) {
    throw new Error("The form changed. Reopen Teach autofill and select the field again.");
  }
  const mapping = { fingerprint: field.fingerprint, target: target as FillTarget };
  await saveFieldMapping(state.session, state.origin, mapping);
  state.mappings = [...state.mappings.filter((item) => item.fingerprint !== field.fingerprint), mapping];
  message.textContent = `Remembered: ${field.label} → ${fillTargets[mapping.target]}. Click Fill this application to use it.`;
}

async function prepareResume(): Promise<void> {
  const config = await requireCareerSiftSession();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url;
  if (!url || !/^https?:/i.test(url)) {
    throw new Error("Open a job posting tab first, or open Career Sift tracker.");
  }

  const capture = await careersiftFetch<{
    application?: { id: number; resume_prep_url?: string | null };
  }>("/jobs/capture", {
    method: "POST",
    body: JSON.stringify({
      url,
      company: tab.title ?? "Company",
      role: tab.title ?? "Role",
      status: "saved",
    }),
  }, config);

  const prepUrl =
    capture.application?.resume_prep_url ?? `${config.appBaseUrl.replace(/\/$/, "")}/tracker`;
  await chrome.tabs.create({ url: prepUrl });
}

async function openCareerSift(): Promise<void> {
  const config = await loadCareerSiftConfig();
  await chrome.tabs.create({ url: `${config.appBaseUrl.replace(/\/$/, "")}/tracker` });
}

async function importLocalData(): Promise<void> {
  const session = await requireCareerSiftSession();
  let data = await loadLocalImport(session);
  if (!data && await hasUnassignedImport(session)) {
    if (!window.confirm(`These older local records have no account assigned. Only continue if they belong to ${session.user.email}. Assign them to this account?`)) {
      message.textContent = "Import cancelled.";
      return;
    }
    data = await claimLegacyImport(session);
  }
  if (!data) {
    message.textContent = "No local import data for this Career Sift account.";
    return;
  }

  message.textContent = "Preparing import preview…";
  const { summary } = await previewLocalImport(session, data);
  const confirmed = window.confirm(
    `Import preview for ${session.user.email}\ncreate=${summary.create ?? 0}, link=${summary.link ?? 0}, update=${summary.update ?? 0}, needs_review=${summary.needs_review ?? 0}, skip=${summary.skip ?? 0}\n\nCommit import? Local Chrome data will be kept.`,
  );
  if (!confirmed) {
    message.textContent = "Import cancelled.";
    return;
  }

  const result = await commitLocalImport(session, data);
  message.textContent = `Import complete: create=${result.summary.create ?? 0}, update=${result.summary.update ?? 0}, link=${result.summary.link ?? 0}, needs_review=${result.summary.needs_review ?? 0}.`;
}

bind("#sign-in", "click", async () => {
  try {
    await saveEndpoints();
    const user = await signInWithCareerSift();
    hideCompanyNeeded();
    await clearCaptureBadge();
    await refreshAuthStatus();
    message.textContent = `Signed in as ${user.email}.`;
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Sign-in failed.";
  }
});

bind("#sign-out", "click", async () => {
  try {
    await revokeCareerSiftSession();
    hideCompanyNeeded();
    await clearCaptureBadge();
    await refreshAuthStatus();
    message.textContent = "Signed out.";
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Sign-out failed.";
  }
});

bind("#profile-link", "click", async (event) => {
  event.preventDefault();
  try {
    const config = await loadCareerSiftConfig();
    await chrome.tabs.create({ url: `${config.appBaseUrl.replace(/\/$/, "")}/profile` });
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Could not open profile.";
  }
});

bind("#save-connection", "click", () => {
  void saveEndpoints().catch((error) => {
    message.textContent = error instanceof Error ? error.message : "Could not save endpoints.";
  });
});

bind("#capture", "click", async () => {
  try {
    await captureJob();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Capture failed.";
  }
});

bind("#confirm-company", "click", async () => {
  try {
    await confirmCompanyAndCapture();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Capture failed.";
  }
});

bind("#pick-company", "click", async () => {
  try {
    await pickCompanyFromPage();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Could not start page picker.";
  }
});

bind("#cancel-company", "click", () => {
  void cancelCompanyNeeded();
});

companyOverride.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    void confirmCompanyAndCapture().catch((error) => {
      message.textContent = error instanceof Error ? error.message : "Capture failed.";
    });
  }
});

bind("#fill", "click", async () => {
  try {
    await fillActiveApplication();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Fill failed.";
  }
});

bind("#prepare-resume", "click", async () => {
  try {
    await prepareResume();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Could not open résumé prep.";
  }
});

bind("#open-careersift", "click", async () => {
  try {
    await openCareerSift();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Could not open Career Sift.";
  }
});

bind("#import", "click", async () => {
  try {
    await importLocalData();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Import failed.";
  }
});

void refreshAuthStatus().then(resumeCaptureDraft).catch((error) => {
  message.textContent = error instanceof Error ? error.message : "Could not load the Career Sift connection.";
});

bind("#teach-autofill", "click", () => teachAutofill().catch((error: unknown) => {
  message.textContent = error instanceof Error ? error.message : "Could not inspect the application.";
}));
bind("#autofill-field", "change", updateLearningTarget);
bind("#remember-autofill", "click", () => rememberAutofill().catch((error: unknown) => {
  message.textContent = error instanceof Error ? error.message : "Could not remember the mapping.";
}));
bind("#close-autofill", "click", closeLearning);
bind("#forget-autofill", "click", async () => {
  try {
    if (!learning) return;
    await forgetFieldMappings(learning.session, learning.origin);
    learning.mappings = [];
    updateLearningTarget();
    message.textContent = "Forgot your remembered mappings for this site.";
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Could not forget mappings.";
  }
});
