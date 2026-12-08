import {
  clearCaptureDraft,
  companyMissing,
  loadCaptureDraft,
  saveCaptureDraft,
  type CaptureDraft,
} from "./capture-draft.js";
import { startCompanyPicker } from "./company-pick.js";
import { fillApplication } from "./page.js";
import { scrapeActiveJobPage } from "./scrape-active.js";
import type { ApplicantProfile, CapturedJob } from "./types.js";
import {
  careersiftFetch,
  fetchCareerSiftUser,
  loadCareerSiftConfig,
  revokeCareerSiftSession,
  saveCareerSiftConfig,
  signInWithCareerSift,
} from "./careersift.js";

function requireElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element ${selector}`);
  return element;
}

function bind(selector: string, event: string, handler: (event: Event) => void): void {
  requireElement(selector).addEventListener(event, handler);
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

function setSignedInUi(signedIn: boolean): void {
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
    authStatus.textContent = "Not signed in. Sign in with your CareerSift Laravel account.";
    return;
  }

  try {
    const user = config.user ?? (await fetchCareerSiftUser());
    if (!config.user) {
      await saveCareerSiftConfig({ ...config, user });
    }
    setSignedInUi(true);
    profileLink.href = `${config.appBaseUrl.replace(/\/$/, "")}/profile`;
    authStatus.textContent = `Signed in as ${user.email} (CareerSift user #${user.id}).`;
  } catch {
    setSignedInUi(false);
    authStatus.textContent = "Saved token is invalid. Sign in again.";
  }
}

async function saveEndpoints(): Promise<void> {
  const config = await loadCareerSiftConfig();
  await saveCareerSiftConfig({
    ...config,
    apiBaseUrl: apiBaseInput.value.trim() || config.apiBaseUrl,
    appBaseUrl: appBaseInput.value.trim() || config.appBaseUrl,
  });
  await refreshAuthStatus();
  message.textContent = "CareerSift endpoints saved.";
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
    await chrome.action.setTitle({ title: "CareerSift Companion" });
  } catch {
    // Ignore when action APIs are unavailable.
  }
}

async function submitCapturedJob(captured: CapturedJob): Promise<void> {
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
  });

  await clearCaptureDraft();
  await clearCaptureBadge();
  hideCompanyNeeded();

  if (result.ambiguous) {
    message.textContent = result.message ?? "Ambiguous match — review in CareerSift.";
    return;
  }

  message.textContent = `Captured ${result.posting?.company ?? company} — ${result.posting?.title ?? captured.role}.`;
}

async function captureJob(): Promise<void> {
  message.textContent = "Capturing active tab…";
  hideCompanyNeeded();
  const captured: CapturedJob = await scrapeActiveJobPage();

  if (companyMissing(captured)) {
    const draft: CaptureDraft = {
      captured,
      companyOverride: "",
      status: "needs_company",
    };
    await saveCaptureDraft(draft);
    showCompanyNeeded(draft);
    message.textContent = "Company missing — enter it or pick it from the page.";
    return;
  }

  await submitCapturedJob(captured);
}

async function resumeCaptureDraft(): Promise<void> {
  const draft = await loadCaptureDraft();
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
  const draft = await loadCaptureDraft();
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
  await submitCapturedJob({ ...draft.captured, company });
}

async function pickCompanyFromPage(): Promise<void> {
  const draft = await loadCaptureDraft();
  if (!draft) {
    message.textContent = "No pending capture. Click Capture this job again.";
    return;
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !/^https?:/i.test(tab.url)) {
    throw new Error("Open the job posting tab, then try Pick from page.");
  }

  await saveCaptureDraft({ ...draft, status: "picking", companyOverride: companyOverride.value.trim() });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: startCompanyPicker,
  });

  message.textContent = "Click the company name on the page, then reopen the extension.";
  window.close();
}

async function cancelCompanyNeeded(): Promise<void> {
  await clearCaptureDraft();
  await clearCaptureBadge();
  hideCompanyNeeded();
  message.textContent = "Capture cancelled.";
}

async function fillActiveApplication(): Promise<void> {
  message.textContent = "Fetching profile…";
  const payload = await careersiftFetch<{ profile: ApplicantProfile }>("/profile/autofill");
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab.");

  const injection = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: fillApplication,
    args: [payload.profile],
  });
  const result = injection[0]?.result;

  message.textContent =
    typeof result === "number"
      ? `Filled ${result} fields. Review the application before submitting.`
      : "Could not fill fields on this page.";
}

async function prepareResume(): Promise<void> {
  const config = await loadCareerSiftConfig();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url;
  if (!url || !/^https?:/i.test(url)) {
    throw new Error("Open a job posting tab first, or open CareerSift tracker.");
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
  });

  const prepUrl =
    capture.application?.resume_prep_url ?? `${config.appBaseUrl.replace(/\/$/, "")}/tracker`;
  await chrome.tabs.create({ url: prepUrl });
}

async function openCareerSift(): Promise<void> {
  const config = await loadCareerSiftConfig();
  await chrome.tabs.create({ url: `${config.appBaseUrl.replace(/\/$/, "")}/tracker` });
}

async function importLocalData(): Promise<void> {
  message.textContent = "Preparing import preview…";
  const stored = await chrome.storage.local.get(["jobs", "applicant", "resumeLibrary"]);
  const preview = await careersiftFetch<{
    summary: Record<string, number>;
    items: unknown[];
  }>("/import/preview", {
    method: "POST",
    body: JSON.stringify({
      jobs: stored.jobs ?? [],
      applicant: stored.applicant ?? undefined,
      resumeLibrary: stored.resumeLibrary ?? undefined,
    }),
  });

  const summary = preview.summary;
  const confirmed = window.confirm(
    `Import preview\ncreate=${summary.create ?? 0}, link=${summary.link ?? 0}, update=${summary.update ?? 0}, needs_review=${summary.needs_review ?? 0}, skip=${summary.skip ?? 0}\n\nCommit import? Local Chrome data will be kept.`,
  );
  if (!confirmed) {
    message.textContent = "Import cancelled.";
    return;
  }

  const result = await careersiftFetch<{ summary: Record<string, number> }>("/import", {
    method: "POST",
    body: JSON.stringify({
      jobs: stored.jobs ?? [],
      applicant: stored.applicant ?? undefined,
      resumeLibrary: stored.resumeLibrary ?? undefined,
    }),
  });

  message.textContent = `Import complete: create=${result.summary.create ?? 0}, update=${result.summary.update ?? 0}, link=${result.summary.link ?? 0}, needs_review=${result.summary.needs_review ?? 0}.`;
}

bind("#sign-in", "click", async () => {
  try {
    await saveEndpoints();
    const user = await signInWithCareerSift();
    await refreshAuthStatus();
    message.textContent = `Signed in as ${user.email}.`;
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Sign-in failed.";
  }
});

bind("#sign-out", "click", async () => {
  try {
    await revokeCareerSiftSession();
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
  void saveEndpoints();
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
    message.textContent = error instanceof Error ? error.message : "Could not open CareerSift.";
  }
});

bind("#import", "click", async () => {
  try {
    await importLocalData();
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Import failed.";
  }
});

void refreshAuthStatus();
void resumeCaptureDraft();
