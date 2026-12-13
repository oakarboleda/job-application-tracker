import { assertCurrentSession, careersiftFetch, withAccountStorage, type CareerSiftSession } from "./careersift.js";

const LEGACY_FIELDS = ["jobs", "applicant", "resumeLibrary"];
const CLAIM_KEY = "careersift:legacy-import-owner";

type ImportData = { jobs: unknown[]; applicant?: unknown; resumeLibrary?: unknown };
type ImportSummary = { summary: Record<string, number> };

function accountKey(session: CareerSiftSession): string {
  return `careersift:import:${encodeURIComponent(session.appBaseUrl)}:${session.user.id}`;
}

export async function loadLocalImport(session: CareerSiftSession): Promise<ImportData | null> {
  return withAccountStorage(async () => {
    await assertCurrentSession(session);
    const key = accountKey(session);
    const stored = await chrome.storage.local.get(key);
    return (stored[key] as ImportData | undefined) ?? null;
  });
}

export async function hasUnassignedImport(session: CareerSiftSession): Promise<boolean> {
  return withAccountStorage(async () => {
    await assertCurrentSession(session);
    const stored = await chrome.storage.local.get([CLAIM_KEY, ...LEGACY_FIELDS]);
    return !stored[CLAIM_KEY] && LEGACY_FIELDS.some((field) => stored[field] != null);
  });
}

/** Call only after the user confirms the unassigned records belong to this account. */
export async function claimLegacyImport(session: CareerSiftSession): Promise<ImportData | null> {
  return withAccountStorage(async () => {
    await assertCurrentSession(session);
    const key = accountKey(session);
    const stored: Record<string, unknown> = await chrome.storage.local.get([key, CLAIM_KEY, ...LEGACY_FIELDS]);
    if (stored[key]) return stored[key] as ImportData;
    if (stored[CLAIM_KEY] || !LEGACY_FIELDS.some((field) => stored[field] != null)) return null;

    const data = {
      jobs: Array.isArray(stored.jobs) ? stored.jobs : [],
      ...(stored.applicant != null ? { applicant: stored.applicant } : {}),
      ...(stored.resumeLibrary != null ? { resumeLibrary: stored.resumeLibrary } : {}),
    };
    // Write the owner and the records together. If cleanup is interrupted, a
    // second account still cannot claim the remaining legacy keys.
    await chrome.storage.local.set({ [key]: data, [CLAIM_KEY]: key });
    await chrome.storage.local.remove(LEGACY_FIELDS);
    return data;
  });
}

export function previewLocalImport(session: CareerSiftSession, data: ImportData): Promise<ImportSummary> {
  return careersiftFetch("/import/preview", { method: "POST", body: JSON.stringify(data) }, session);
}

export function commitLocalImport(session: CareerSiftSession, data: ImportData): Promise<ImportSummary> {
  return careersiftFetch("/import", { method: "POST", body: JSON.stringify(data) }, session);
}
