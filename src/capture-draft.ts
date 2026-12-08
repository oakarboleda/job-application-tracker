import type { CapturedJob } from "./types.js";

export const CAPTURE_DRAFT_KEY = "captureDraft";

export type CaptureDraft = {
  captured: CapturedJob;
  companyOverride: string;
  /** needs_company: waiting on user; picking: page picker active; ready: company filled */
  status: "needs_company" | "picking" | "ready";
};

export async function loadCaptureDraft(): Promise<CaptureDraft | null> {
  const stored = await chrome.storage.session.get(CAPTURE_DRAFT_KEY);
  const value = stored[CAPTURE_DRAFT_KEY];
  if (!value || typeof value !== "object") return null;
  const draft = value as Partial<CaptureDraft>;
  if (!draft.captured || typeof draft.captured !== "object") return null;
  return {
    captured: draft.captured as CapturedJob,
    companyOverride: typeof draft.companyOverride === "string" ? draft.companyOverride : "",
    status:
      draft.status === "picking" || draft.status === "ready" || draft.status === "needs_company"
        ? draft.status
        : "needs_company",
  };
}

export async function saveCaptureDraft(draft: CaptureDraft): Promise<void> {
  await chrome.storage.session.set({ [CAPTURE_DRAFT_KEY]: draft });
}

export async function clearCaptureDraft(): Promise<void> {
  await chrome.storage.session.remove(CAPTURE_DRAFT_KEY);
}

export function companyMissing(captured: CapturedJob): boolean {
  return !captured.company.trim();
}
