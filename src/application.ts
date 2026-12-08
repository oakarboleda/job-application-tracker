import type { ApplicationEvent, JobField, JobRecord } from "./types.js";
import {
  EVENT_OUTCOME_OPTIONS,
  EVENT_TYPE_OPTIONS,
  JOB_FIELDS,
  JOB_SOURCE_OPTIONS,
  JOB_STATUS_OPTIONS,
  OUTCOME_OPTIONS,
  REJECTION_STAGE_OPTIONS,
  ROLE_FAMILY_OPTIONS,
  SENIORITY_OPTIONS,
  WORK_MODE_OPTIONS,
  YES_NO_OPTIONS,
  deleteEvent,
  fillSelectOptions,
  listEventsForApplication,
  loadEvents,
  loadJobs,
  normalizeJobRecord,
  saveEvents,
  saveJobs,
  todayIso,
  upsertEvent,
} from "./tracking.js";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

const status = requireElement<HTMLParagraphElement>("#status");
const jobSummary = requireElement<HTMLParagraphElement>("#job-summary");
const form = requireElement<HTMLFormElement>("#application-form");
const eventsPanel = requireElement<HTMLElement>("#events-panel");
const eventsBody = requireElement<HTMLTableSectionElement>("#events-table tbody");
const eventForm = requireElement<HTMLFormElement>("#event-form");
const eventType = requireElement<HTMLSelectElement>("#event-type");
const eventDate = requireElement<HTMLInputElement>("#event-date");
const eventOutcome = requireElement<HTMLSelectElement>("#event-outcome");
const eventNotes = requireElement<HTMLTextAreaElement>("#event-notes");

let job: JobRecord | undefined;
let events: ApplicationEvent[] = [];

document.querySelector("#close")?.addEventListener("click", () => window.close());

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

function readFormField(name: JobField): string {
  const control = form.elements.namedItem(name);
  if (
    control instanceof HTMLInputElement ||
    control instanceof HTMLSelectElement ||
    control instanceof HTMLTextAreaElement
  ) {
    return control.value.trim();
  }
  return "";
}

function syncSummary(): void {
  if (!job) return;
  jobSummary.textContent = [job.role, job.company, job.status].filter(Boolean).join(" · ");
}

function fillApplicationForm(record: JobRecord): void {
  for (const field of JOB_FIELDS) {
    setFormField(field, record[field] ?? "");
  }
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="status"]'), JOB_STATUS_OPTIONS, record.status, "Status…");
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="source"]'), JOB_SOURCE_OPTIONS, record.source);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="referral"]'), YES_NO_OPTIONS, record.referral);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="workMode"]'), WORK_MODE_OPTIONS, record.workMode);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="roleFamily"]'), ROLE_FAMILY_OPTIONS, record.roleFamily);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="seniority"]'), SENIORITY_OPTIONS, record.seniority);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="rejectionStage"]'), REJECTION_STAGE_OPTIONS, record.rejectionStage);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="outcome"]'), OUTCOME_OPTIONS, record.outcome);
  fillSelectOptions(requireElement<HTMLSelectElement>('select[name="coverLetter"]'), YES_NO_OPTIONS, record.coverLetter);
  // Re-apply values after option rebuild for non-select fields already set; selects filled above.
  for (const field of ["interest", "dateApplied", "dateFirstResponse", "salaryRange", "timeSpentMinutes", "notes", "industry", "location", "url", "resumeVersion", "resumeUrl", "company", "role", "requiredQualifications", "preferredQualifications", "jobDescription"] as const) {
    setFormField(field, record[field] ?? "");
  }
}

function renderEvents(): void {
  eventsBody.replaceChildren();
  if (!job) return;
  const rows = listEventsForApplication(events, job.id);
  if (!rows.length) {
    const empty = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.className = "pick-empty";
    cell.textContent = "No events yet. Add Applied when you submit.";
    empty.append(cell);
    eventsBody.append(empty);
    return;
  }
  for (const event of rows) {
    const row = document.createElement("tr");
    const dateCell = document.createElement("td");
    dateCell.textContent = event.eventDate || "—";
    const typeCell = document.createElement("td");
    typeCell.textContent = event.eventType || "—";
    const outcomeCell = document.createElement("td");
    outcomeCell.textContent = event.outcome || "—";
    const notesCell = document.createElement("td");
    notesCell.textContent = event.notes || "—";
    const actionCell = document.createElement("td");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "pick-remove";
    remove.dataset.eventId = event.eventId;
    remove.setAttribute("aria-label", `Delete ${event.eventType} event`);
    remove.textContent = "×";
    actionCell.append(remove);
    row.append(dateCell, typeCell, outcomeCell, notesCell, actionCell);
    eventsBody.append(row);
  }
}

async function init(): Promise<void> {
  const applicationId = location.hash.slice(1);
  if (!applicationId) {
    status.textContent = "Open application details from a saved job in the tracker.";
    return;
  }

  const jobs = await loadJobs();
  // Persist normalized jobs so older records pick up MVP fields.
  await saveJobs(jobs);
  job = jobs.find((row) => row.id === applicationId);
  if (!job) {
    status.textContent = "Saved job not found. Reopen it from the tracker.";
    return;
  }

  events = await loadEvents();
  fillSelectOptions(eventType, EVENT_TYPE_OPTIONS, "Applied", "Type…");
  fillSelectOptions(eventOutcome, EVENT_OUTCOME_OPTIONS, "", "Outcome…");
  eventDate.value = todayIso();

  form.hidden = false;
  eventsPanel.hidden = false;
  fillApplicationForm(job);
  syncSummary();
  renderEvents();
  status.textContent = "Review application fields and log funnel events.";

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      if (!job) return;
      const entry = Object.fromEntries(JOB_FIELDS.map((field) => [field, readFormField(field)])) as Record<
        JobField,
        string
      >;
      if (!entry.company || !entry.role || !entry.url) {
        status.textContent = "Company, role, and job URL are required.";
        return;
      }
      const updated = normalizeJobRecord({
        ...job,
        ...entry,
        resumeSavedToDrive: job.resumeSavedToDrive === true,
      });
      if (!updated) {
        status.textContent = "Could not save the application.";
        return;
      }
      const nextJobs = (await loadJobs()).map((row) => (row.id === updated.id ? updated : row));
      await saveJobs(nextJobs);
      job = updated;
      fillApplicationForm(job);
      syncSummary();
      status.textContent = "Application saved.";
    })();
  });

  eventForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      if (!job) return;
      const type = eventType.value.trim();
      const date = eventDate.value.trim();
      if (!type || !date) {
        status.textContent = "Event type and date are required.";
        return;
      }
      const nextEvent: ApplicationEvent = {
        eventId: crypto.randomUUID(),
        applicationId: job.id,
        eventType: type,
        eventDate: date,
        outcome: eventOutcome.value.trim(),
        notes: eventNotes.value.trim(),
      };
      events = upsertEvent(await loadEvents(), nextEvent);
      await saveEvents(events);
      eventNotes.value = "";
      eventDate.value = todayIso();
      renderEvents();
      status.textContent = `Added ${type} event.`;
    })();
  });

  eventsBody.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest("button.pick-remove");
    if (!(button instanceof HTMLButtonElement)) return;
    const eventId = button.dataset.eventId;
    if (!eventId) return;
    void (async () => {
      events = deleteEvent(await loadEvents(), eventId);
      await saveEvents(events);
      renderEvents();
      status.textContent = "Event deleted.";
    })();
  });
}

void init().catch(() => {
  status.textContent = "Could not open application details.";
});
