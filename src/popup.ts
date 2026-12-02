import { captureJob, fillApplication } from "./page.js";
import type { ApplicantProfile, JobEntry, JobField, JobRecord } from "./types.js";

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
  "resumeVersion",
];

let jobs: JobRecord[] = [];
let editingId: string | undefined;

function show(text: string): void {
  message.textContent = text;
}

function setFormField(name: string, value: string): void {
  const control = form.elements.namedItem(name);
  if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
    control.value = value;
  }
}

function openJob(job: JobRecord): void {
  editingId = job.id;
  for (const field of fields) {
    setFormField(field, job[field] ?? "");
  }
}

function renderJobs(): void {
  jobList.replaceChildren();
  exportButton.disabled = jobs.length === 0;
  for (const job of jobs) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = [job.role, job.company, job.status].join(" · ");
    button.addEventListener("click", () => {
      openJob(job);
      show("Editing saved job.");
    });
    row.append(button);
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

async function runOnPage<TArgs extends unknown[], TResult>(
  func: (...args: TArgs) => TResult,
  args: TArgs,
): Promise<TResult> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) {
    throw new Error("Open a job or application web page first.");
  }
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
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
    resumeVersion: get("resumeVersion"),
  };
}

async function init(): Promise<void> {
  jobs = await getSavedJobs();
  renderJobs();

  bind("#profile", "click", () => chrome.runtime.openOptionsPage());
  bind("#clear", "click", () => {
    editingId = undefined;
    form.reset();
  });
  bind("#capture", "click", async () => {
    const captured = await runOnPage(captureJob, []);
    const existing = jobs.find((job) => job.url === captured.url);
    if (existing) {
      openJob(existing);
      show("This job is already saved.");
      return;
    }
    editingId = undefined;
    form.reset();
    for (const [key, value] of Object.entries(captured) as [string, string][]) {
      setFormField(key, value);
    }
    show("Review captured details before saving.");
  });
  bind("#fill", "click", async () => {
    const applicant = await getApplicant();
    if (!applicant || !Object.values(applicant).some(Boolean)) {
      await chrome.runtime.openOptionsPage();
      return;
    }
    const count = await runOnPage(fillApplication, [applicant]);
    show(
      count
        ? `Filled ${count} fields. Review the application before submitting.`
        : "No matching empty fields on this page.",
    );
  });
  bind("#job", "submit", async () => {
    const submit = requireElement<HTMLButtonElement>('#job [type="submit"]');
    submit.disabled = true;
    try {
      const entry = readJobForm();
      if (!entry.company || !entry.role) throw new Error("Enter a company and role.");
      entry.url = jobUrl(entry.url);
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
      "Resume version used",
    ];
    const rows = [header, ...jobs.map((job) => fields.map((field) => job[field]))];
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
