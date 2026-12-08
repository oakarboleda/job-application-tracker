import type { ApplicationEvent, JobEntry, JobField, JobRecord } from "./types.js";

export const JOBS_STORAGE_KEY = "jobs";
export const EVENTS_STORAGE_KEY = "events";

export const JOB_STATUS_OPTIONS = [
  "Saved",
  "Applied",
  "Screen",
  "Assessment",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
  "Ghosted",
] as const;

export const JOB_SOURCE_OPTIONS = [
  "LinkedIn",
  "Company site",
  "Referral",
  "Recruiter",
  "Job board",
  "Event",
  "Other",
] as const;

export const WORK_MODE_OPTIONS = ["Onsite", "Hybrid", "Remote"] as const;

export const ROLE_FAMILY_OPTIONS = [
  "Software Engineer",
  "Full-Stack",
  "Frontend",
  "Backend",
  "Data Analyst",
  "Product Analyst",
  "BI",
  "Mobile",
  "DevOps",
  "Other",
] as const;

export const SENIORITY_OPTIONS = ["Intern", "Junior", "Mid", "Senior", "Lead"] as const;

export const YES_NO_OPTIONS = ["Yes", "No"] as const;

export const REJECTION_STAGE_OPTIONS = [
  "Resume screen",
  "Recruiter screen",
  "Hiring manager",
  "Onsite",
  "Offer",
  "Unknown",
] as const;

export const OUTCOME_OPTIONS = [
  "Active",
  "Offer",
  "Rejected",
  "Withdrawn",
  "Ghosted",
] as const;

export const EVENT_TYPE_OPTIONS = [
  "Applied",
  "Screen",
  "Assessment",
  "Interview",
  "Offer",
  "Rejection",
  "Withdrawal",
  "Follow-up",
  "Ghosted",
] as const;

export const EVENT_OUTCOME_OPTIONS = ["Passed", "Failed", "Pending", "No-show"] as const;

export const JOB_FIELDS: readonly JobField[] = [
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
  "dateApplied",
  "source",
  "referral",
  "workMode",
  "roleFamily",
  "seniority",
  "salaryRange",
  "dateFirstResponse",
  "rejectionStage",
  "outcome",
  "coverLetter",
  "timeSpentMinutes",
  "notes",
];

const EMPTY_JOB_ENTRY: JobEntry = {
  company: "",
  role: "",
  industry: "",
  location: "",
  status: "Saved",
  interest: "",
  url: "",
  requiredQualifications: "",
  preferredQualifications: "",
  jobDescription: "",
  resumeVersion: "",
  resumeUrl: "",
  dateApplied: "",
  source: "",
  referral: "",
  workMode: "",
  roleFamily: "",
  seniority: "",
  salaryRange: "",
  dateFirstResponse: "",
  rejectionStage: "",
  outcome: "",
  coverLetter: "",
  timeSpentMinutes: "",
  notes: "",
};

/** Chicago-local calendar date as YYYY-MM-DD. */
export function todayIso(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function emptyJobEntry(): JobEntry {
  return { ...EMPTY_JOB_ENTRY };
}

/** Fill missing MVP fields on older saved jobs without inventing dates. */
export function normalizeJobRecord(raw: unknown): JobRecord | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Partial<JobRecord> & { id?: unknown };
  if (typeof row.id !== "string" || !row.id.trim()) return undefined;

  const entry = emptyJobEntry();
  for (const field of JOB_FIELDS) {
    const value = row[field];
    entry[field] = typeof value === "string" ? value : "";
  }
  if (!entry.status.trim()) entry.status = "Saved";

  return {
    ...entry,
    id: row.id,
    resumeSavedToDrive: row.resumeSavedToDrive === true,
  };
}

export function normalizeJobs(raw: unknown): JobRecord[] {
  if (!Array.isArray(raw)) return [];
  const jobs: JobRecord[] = [];
  for (const row of raw) {
    const normalized = normalizeJobRecord(row);
    if (normalized) jobs.push(normalized);
  }
  return jobs;
}

export function normalizeEvent(raw: unknown): ApplicationEvent | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const row = raw as Partial<ApplicationEvent>;
  if (typeof row.eventId !== "string" || !row.eventId.trim()) return undefined;
  if (typeof row.applicationId !== "string" || !row.applicationId.trim()) return undefined;
  return {
    eventId: row.eventId,
    applicationId: row.applicationId,
    eventType: typeof row.eventType === "string" ? row.eventType : "",
    eventDate: typeof row.eventDate === "string" ? row.eventDate : "",
    outcome: typeof row.outcome === "string" ? row.outcome : "",
    notes: typeof row.notes === "string" ? row.notes : "",
  };
}

export function normalizeEvents(raw: unknown): ApplicationEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: ApplicationEvent[] = [];
  for (const row of raw) {
    const normalized = normalizeEvent(row);
    if (normalized) events.push(normalized);
  }
  return events;
}

export async function loadJobs(): Promise<JobRecord[]> {
  const stored = await chrome.storage.local.get(JOBS_STORAGE_KEY);
  return normalizeJobs(stored[JOBS_STORAGE_KEY]);
}

export async function saveJobs(jobs: JobRecord[]): Promise<void> {
  await chrome.storage.local.set({ [JOBS_STORAGE_KEY]: jobs.map((job) => normalizeJobRecord(job)!).filter(Boolean) });
}

export async function loadEvents(): Promise<ApplicationEvent[]> {
  const stored = await chrome.storage.local.get(EVENTS_STORAGE_KEY);
  return normalizeEvents(stored[EVENTS_STORAGE_KEY]);
}

export async function saveEvents(events: ApplicationEvent[]): Promise<void> {
  await chrome.storage.local.set({ [EVENTS_STORAGE_KEY]: normalizeEvents(events) });
}

export function listEventsForApplication(
  events: readonly ApplicationEvent[],
  applicationId: string,
): ApplicationEvent[] {
  return events
    .filter((event) => event.applicationId === applicationId)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate) || a.eventType.localeCompare(b.eventType));
}

export function upsertEvent(
  events: readonly ApplicationEvent[],
  event: ApplicationEvent,
): ApplicationEvent[] {
  const next = events.filter((row) => row.eventId !== event.eventId);
  next.push(normalizeEvent(event)!);
  return next;
}

export function deleteEvent(
  events: readonly ApplicationEvent[],
  eventId: string,
): ApplicationEvent[] {
  return events.filter((row) => row.eventId !== eventId);
}

export function deleteEventsForApplication(
  events: readonly ApplicationEvent[],
  applicationId: string,
): ApplicationEvent[] {
  return events.filter((row) => row.applicationId !== applicationId);
}

export function hasAppliedEvent(
  events: readonly ApplicationEvent[],
  applicationId: string,
): boolean {
  return events.some(
    (event) =>
      event.applicationId === applicationId &&
      event.eventType.trim().toLowerCase() === "applied",
  );
}

/** Set Applied status/date and seed one Applied event when missing. */
export async function markApplicationApplied(applicationId: string): Promise<{
  job: JobRecord;
  events: ApplicationEvent[];
}> {
  const jobs = await loadJobs();
  const events = await loadEvents();
  const current = jobs.find((job) => job.id === applicationId);
  if (!current) throw new Error("Saved job not found.");

  const appliedDate = current.dateApplied.trim() || todayIso();
  const updatedJob: JobRecord = {
    ...current,
    status: "Applied",
    dateApplied: appliedDate,
    resumeSavedToDrive: true,
  };
  const nextJobs = jobs.map((job) => (job.id === applicationId ? updatedJob : job));
  await saveJobs(nextJobs);

  let nextEvents = events;
  if (!hasAppliedEvent(events, applicationId)) {
    nextEvents = upsertEvent(events, {
      eventId: crypto.randomUUID(),
      applicationId,
      eventType: "Applied",
      eventDate: appliedDate,
      outcome: "Pending",
      notes: "",
    });
    await saveEvents(nextEvents);
  }

  return { job: updatedJob, events: nextEvents };
}

export function fillSelectOptions(
  select: HTMLSelectElement,
  options: readonly string[],
  selected: string,
  emptyLabel = "Select…",
): void {
  select.replaceChildren();
  const empty = document.createElement("option");
  empty.value = "";
  empty.textContent = emptyLabel;
  select.append(empty);
  for (const option of options) {
    const node = document.createElement("option");
    node.value = option;
    node.textContent = option;
    select.append(node);
  }
  if (selected && options.includes(selected)) select.value = selected;
  else if (selected) {
    const custom = document.createElement("option");
    custom.value = selected;
    custom.textContent = selected;
    select.append(custom);
    select.value = selected;
  }
}
