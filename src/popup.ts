import { fillApplication } from "./page.js";
import type {
  ApplicantProfile,
  CapturedJob,
  JobEntry,
  JobField,
  JobRecord,
  ResumePrepPayload,
} from "./types.js";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

const form = requireElement<HTMLFormElement>("#job");
const message = requireElement<HTMLParagraphElement>("#message");
const jobList = requireElement<HTMLUListElement>("#jobs");
const exportButton = requireElement<HTMLButtonElement>("#export");

const fields: readonly JobField[] = [
  "company",
  "role",
  "industry",
  "location",
  "status",
  "interest",
  "url",
  "requiredQualifications",
  "preferredQualifications",
  "jobDescription",
  "resumeVersion",
  "resumeUrl",
];

let jobs: JobRecord[] = [];
let editingId: string | undefined;

function show(text: string): void {
  message.textContent = text;
}

function setFormField(name: string, value: string): void {
  const control = form.elements.namedItem(name);
  if (
    control instanceof HTMLInputElement ||
    control instanceof HTMLSelectElement ||
    control instanceof HTMLTextAreaElement
  ) {
    control.value = value;
  }
}

function openJob(job: JobRecord): void {
  editingId = job.id;
  for (const field of fields) {
    setFormField(field, job[field] ?? "");
  }
}

async function deleteJob(jobId: string): Promise<void> {
  const job = jobs.find((row) => row.id === jobId);
  if (!job) return;
  const label = [job.role, job.company].filter(Boolean).join(" at ") || "this job";
  if (!window.confirm(`Delete saved job “${label}”? This cannot be undone.`)) return;

  const next = jobs.filter((row) => row.id !== jobId);
  await chrome.storage.local.set({ jobs: next });
  jobs = next;
  if (editingId === jobId) {
    editingId = undefined;
    form.reset();
  }
  renderJobs();
  show("Job deleted.");
}

function renderJobs(): void {
  jobList.replaceChildren();
  exportButton.disabled = jobs.length === 0;
  for (const job of jobs) {
    const row = document.createElement("li");
    row.className = "job-row";

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "job-open";
    openButton.textContent = [job.role, job.company, job.status].join(" · ");
    openButton.addEventListener("click", () => {
      openJob(job);
      show("Editing saved job.");
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "job-delete";
    deleteButton.setAttribute("aria-label", `Delete ${job.role} at ${job.company}`);
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => {
      void deleteJob(job.id).catch(() => {
        show("Could not delete the saved job.");
      });
    });

    row.append(openButton, deleteButton);
    jobList.append(row);
  }
}

function jobUrl(value: string): string {
  const url = new URL(value);
  if (!["https:", "http:"].includes(url.protocol)) {
    throw new Error("Enter an HTTP or HTTPS job URL.");
  }
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.*|gh_src|lever-source|fbclid|gclid)$/i.test(key)) {
      url.searchParams.delete(key);
    }
  }
  return url.href;
}

async function activeHttpTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) {
    throw new Error("Open a job or application web page first.");
  }
  return tab.id;
}

async function runOnPage<TArgs extends unknown[], TResult>(
  func: (...args: TArgs) => TResult,
  args: TArgs,
): Promise<TResult> {
  const tabId = await activeHttpTabId();
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId },
      func,
      args,
    });
    if (!result || result.result === undefined) {
      throw new Error("No result returned from page.");
    }
    return result.result as TResult;
  } catch {
    throw new Error(
      "Chrome could not access this page. Open the posting or form in its own tab and try again.",
    );
  }
}

/** JSON-LD first, then Mozilla Readability — bundled inject so Readability can load in MV3. */
async function scrapeActiveJobPage(): Promise<CapturedJob> {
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
        // SPA hydration wait (~7s) + Readability; never leave Capture hung.
        setTimeout(() => resolve(timedOut), 12000);
      }),
    ]);
    if (raced === timedOut) {
      throw new Error("Scrape timed out on this page. Paste the description or try a simpler tab.");
    }
    const [result] = raced;
    const captured = result?.result;
    if (!captured) throw new Error("No scrape result returned from the page.");
    return captured;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Open a job")) throw error;
    if (error instanceof Error && error.message.startsWith("Scrape timed out")) throw error;
    throw new Error(
      "Chrome could not scrape this page. Open the posting in its own tab and try again.",
    );
  }
}

async function persistJob(entry: JobEntry): Promise<JobRecord> {
  const saved = await getSavedJobs();
  const sameUrl = saved.find((job) => job.url === entry.url);
  if (editingId && sameUrl && sameUrl.id !== editingId) {
    throw new Error("Another saved job already uses this URL.");
  }
  const id = editingId ?? sameUrl?.id ?? crypto.randomUUID();
  const record: JobRecord = { ...entry, id };
  const next = [record, ...saved.filter((job) => job.id !== id)];
  await chrome.storage.local.set({ jobs: next });
  jobs = next;
  openJob(record);
  renderJobs();
  return record;
}

function bind(selector: string, eventName: string, handler: (event: Event) => unknown): void {
  const element = requireElement<HTMLElement>(selector);
  element.addEventListener(eventName, (event) => {
    event.preventDefault();
    show("");
    void Promise.resolve()
      .then(() => handler(event))
      .catch((error: unknown) => {
        show(error instanceof Error ? error.message : String(error));
      });
  });
}

function csvCell(value: unknown): string {
  const text = typeof value === "string" ? value : "";
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

async function getSavedJobs(): Promise<JobRecord[]> {
  const stored: Record<string, unknown> = await chrome.storage.local.get("jobs");
  return Array.isArray(stored.jobs) ? (stored.jobs as JobRecord[]) : [];
}

async function getApplicant(): Promise<ApplicantProfile | undefined> {
  const stored: Record<string, unknown> = await chrome.storage.local.get("applicant");
  const applicant = stored.applicant;
  return applicant && typeof applicant === "object" ? applicant : undefined;
}

function readJobForm(): JobEntry {
  const data = new FormData(form);
  const get = (field: JobField): string => {
    const value = data.get(field);
    return typeof value === "string" ? value.trim() : "";
  };
  return {
    company: get("company"),
    role: get("role"),
    industry: get("industry"),
    location: get("location"),
    status: get("status"),
    interest: get("interest"),
    url: get("url"),
    requiredQualifications: get("requiredQualifications"),
    preferredQualifications: get("preferredQualifications"),
    jobDescription: get("jobDescription"),
    resumeVersion: get("resumeVersion"),
    resumeUrl: get("resumeUrl"),
  };
}

async function init(): Promise<void> {
  jobs = await getSavedJobs();
  renderJobs();

  bind("#profile", "click", async () => {
    await chrome.tabs.create({ url: chrome.runtime.getURL("profile.html") });
  });
  bind("#clear", "click", () => {
    editingId = undefined;
    form.reset();
  });
  bind("#capture", "click", async () => {
    const captured = await scrapeActiveJobPage();
    const formFields: JobField[] = [
      "company",
      "role",
      "industry",
      "location",
      "url",
      "requiredQualifications",
      "preferredQualifications",
      "jobDescription",
    ];
    const existing = jobs.find((job) => job.url === captured.url);
    if (existing) {
      openJob(existing);
      for (const field of formFields) {
        const value = captured[field as keyof CapturedJob];
        if (typeof value === "string" && value) setFormField(field, value);
      }
      show(
        captured.descriptionSource === "json-ld"
          ? "Updated from JSON-LD job posting data. Review and save."
          : captured.descriptionSource === "readability"
            ? "Updated via Readability (no JSON-LD description). Review and save."
            : "Job already saved; little description text was found. Review and save.",
      );
      return;
    }
    editingId = undefined;
    form.reset();
    for (const field of formFields) {
      const value = captured[field as keyof CapturedJob];
      if (typeof value === "string") setFormField(field, value);
    }
    show(
      captured.descriptionSource === "json-ld"
        ? "Captured from JSON-LD. Review before saving."
        : captured.descriptionSource === "readability"
          ? "Captured with Readability fallback. Review before saving."
          : "Captured metadata, but little description text was found. Review before saving.",
    );
  });
  bind("#fill", "click", async () => {
    const applicant = await getApplicant();
    if (!applicant || !Object.values(applicant).some(Boolean)) {
      await chrome.tabs.create({ url: chrome.runtime.getURL("profile.html") });
      return;
    }
    const count = await runOnPage(fillApplication, [applicant]);
    show(
      count
        ? `Filled ${count} fields. Review the application before submitting.`
        : "No matching empty fields on this page.",
    );
  });
  const coverLetterDialog = requireElement<HTMLDialogElement>("#cover-letter-dialog");
  const coverLetterPreview = requireElement<HTMLTextAreaElement>("#cover-letter-preview");
  const coverLetterStatus = requireElement<HTMLParagraphElement>("#cover-letter-status");

  const saveCoverLetterButton = requireElement<HTMLButtonElement>("#save-cover-letter");
  let coverLetterName = "";

  bind("#prepare-resume", "click", async () => {
    const button = requireElement<HTMLButtonElement>("#prepare-resume");
    button.disabled = true;
    try {
      // Immediate feedback: bind() clears the status before this handler runs.
      // Do not re-scrape here — inject hangs on some boards and used to make
      // Prepare look dead (empty status, no tab). Use Scrape on the prep page.
      show("Opening resume prep…");
      const entry = readJobForm();
      if (!entry.company || !entry.role || !entry.url) {
        throw new Error("Enter company, role, and job URL first (or Capture a posting).");
      }
      entry.url = jobUrl(entry.url);
      // Auto-save so Capture → Prepare works for new postings without a
      // separate Save click (existing jobs already matched after Capture).
      const record = await persistJob(entry);
      const id = crypto.randomUUID();
      const key = `resume-prep:${id}`;
      const payload: ResumePrepPayload = {
        jobId: record.id,
        company: entry.company,
        role: entry.role,
        url: entry.url,
        requiredQualifications: entry.requiredQualifications,
        preferredQualifications: entry.preferredQualifications,
        jobDescription: entry.jobDescription,
      };
      await chrome.storage.session.set({ [key]: payload });
      await chrome.tabs.create({ url: chrome.runtime.getURL(`resume.html#${id}`) });
    } finally {
      button.disabled = false;
    }
  });
  bind("#cover-letter", "click", async () => {
    const { company, role } = readJobForm();
    if (!company || !role) throw new Error("Enter or capture a company and role first.");
    const applicant = await getApplicant();
    const name = [applicant?.firstName, applicant?.lastName].filter(Boolean).join(" ");
    const signature = [name || "[Your Name]", applicant?.email, applicant?.website, applicant?.linkedin]
      .filter(Boolean)
      .join("\n");
    coverLetterPreview.value = `Dear Hiring Team,

I’m applying for the ${role} role at ${company}. I’m a senior full-stack software engineer with over 10 years of experience building web and mobile products across media, healthcare, and e-commerce. I enjoy working through a feature end to end, from figuring out what users need to building, testing, and shipping it.

At Straight Arrow News, I built membership and paywall features for web and mobile and helped launch a custom WordPress theme. At UnitedHealth Group and Optum, I modernized React and React Native components, set up a shared mobile codebase for a new production app, and mentored junior engineers on automated testing. Those roles taught me how to move work forward in a large codebase while keeping design, product, and engineering aligned.

I’d welcome the chance to talk about what your team is building and where my experience could help. Thank you for considering my application.

Best,
${signature}`;
    coverLetterName = `Cover Letter - ${company} - ${role}.txt`;
    coverLetterStatus.textContent = "";
    coverLetterDialog.showModal();
  });
  bind("#copy-cover-letter", "click", async () => {
    try {
      await navigator.clipboard.writeText(coverLetterPreview.value);
      coverLetterStatus.textContent = "Cover letter copied.";
    } catch {
      coverLetterPreview.focus();
      coverLetterPreview.select();
      coverLetterStatus.textContent = "Copy the selected text.";
    }
  });
  bind("#save-cover-letter", "click", async () => {
    saveCoverLetterButton.disabled = true;
    const id = crypto.randomUUID();
    const key = `cover-letter:${id}`;
    try {
      await chrome.storage.session.set({
        [key]: { name: coverLetterName, text: coverLetterPreview.value },
      });
      await chrome.tabs.create({ url: chrome.runtime.getURL(`save-letter.html#${id}`) });
    } catch {
      coverLetterStatus.textContent = "Could not open the Google Drive save page. Try again.";
      await chrome.storage.session.remove(key);
    } finally {
      saveCoverLetterButton.disabled = false;
    }
  });
  bind("#job", "submit", async () => {
    const submit = requireElement<HTMLButtonElement>('#job [type="submit"]');
    submit.disabled = true;
    try {
      const entry = readJobForm();
      if (!entry.company || !entry.role) throw new Error("Enter a company and role.");
      entry.url = jobUrl(entry.url);
      await persistJob(entry);
      show("Job saved.");
    } finally {
      submit.disabled = false;
    }
  });
  bind("#export", "click", () => {
    const header = [
      "Company",
      "Role",
      "Industry",
      "Location",
      "Status",
      "Interest",
      "Job URL",
      "Required qualifications",
      "Preferred qualifications",
      "Job description",
      "Resume version used",
      "Resume Drive URL",
    ];
    const rows = [header, ...jobs.map((job) => fields.map((field) => job[field] ?? ""))];
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "job-applications.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

init().catch(() => {
  show("Could not load saved jobs.");
});
