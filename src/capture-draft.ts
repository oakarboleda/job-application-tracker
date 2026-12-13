import type { CapturedJob } from "./types.js";

import {
  assertCurrentSession, CAPTURE_DRAFT_KEY, requireCareerSiftSession, withAccountStorage, type CareerSiftSession,
} from "./careersift.js";

export type CaptureDraft = {
  captured: CapturedJob;
  companyOverride: string;
  /** needs_company: waiting on user; picking: page picker active; ready: company filled */
  status: "needs_company" | "picking" | "ready";
  picker?: { id: string; tabId: number };
};

type StoredDraft = { sessionId: string; draft: CaptureDraft };

async function readDraft(session: CareerSiftSession): Promise<CaptureDraft | null> {
  const stored = await chrome.storage.session.get(CAPTURE_DRAFT_KEY);
  const record = stored[CAPTURE_DRAFT_KEY] as StoredDraft | undefined;
  return record?.sessionId === session.sessionId ? record.draft : null;
}

export async function loadCaptureDraft(session: CareerSiftSession): Promise<CaptureDraft | null> {
  return withAccountStorage(async () => {
    await assertCurrentSession(session);
    return readDraft(session);
  });
}

export async function saveCaptureDraft(session: CareerSiftSession, draft: CaptureDraft): Promise<void> {
  await withAccountStorage(async () => {
    await assertCurrentSession(session);
    await chrome.storage.session.set({ [CAPTURE_DRAFT_KEY]: { sessionId: session.sessionId, draft } });
  });
}

export async function clearCaptureDraft(session: CareerSiftSession): Promise<void> {
  await withAccountStorage(async () => {
    await assertCurrentSession(session);
    await chrome.storage.session.remove(CAPTURE_DRAFT_KEY);
  });
}

export async function applyCompanyPick(id: string, tabId: number, company: string | null): Promise<boolean> {
  const session = await requireCareerSiftSession();
  return withAccountStorage(async () => {
    await assertCurrentSession(session);
    const draft = await readDraft(session);
    if (!draft || draft.status !== "picking" || draft.picker?.id !== id || draft.picker.tabId !== tabId) return false;

    const { captured } = draft;
    await chrome.storage.session.set({
      [CAPTURE_DRAFT_KEY]: {
        sessionId: session.sessionId,
        draft: { captured, companyOverride: company ?? "", status: company ? "ready" : "needs_company" },
      },
    });
    return true;
  });
}

export function companyMissing(captured: CapturedJob): boolean {
  return !captured.company.trim();
}
