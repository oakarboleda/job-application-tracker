import type { ResumeLibrarySettings } from "./library-types.js";

export const RESUME_SETTINGS_KEY = "resumeLibrary";

const emptySettings = (): ResumeLibrarySettings => ({
  spreadsheetId: "",
  templateDocId: "",
  defaultOutputFolderId: "",
  sourceFolderId: "",
});

export async function loadResumeSettings(): Promise<ResumeLibrarySettings> {
  const stored: Record<string, unknown> = await chrome.storage.local.get(RESUME_SETTINGS_KEY);
  const value = stored[RESUME_SETTINGS_KEY];
  if (!value || typeof value !== "object") return emptySettings();
  const record = value as Partial<ResumeLibrarySettings>;
  return {
    spreadsheetId: typeof record.spreadsheetId === "string" ? record.spreadsheetId.trim() : "",
    templateDocId: typeof record.templateDocId === "string" ? record.templateDocId.trim() : "",
    defaultOutputFolderId:
      typeof record.defaultOutputFolderId === "string" ? record.defaultOutputFolderId.trim() : "",
    sourceFolderId: typeof record.sourceFolderId === "string" ? record.sourceFolderId.trim() : "",
  };
}

export async function saveResumeSettings(settings: ResumeLibrarySettings): Promise<void> {
  const next: ResumeLibrarySettings = {
    spreadsheetId: settings.spreadsheetId.trim(),
    templateDocId: settings.templateDocId.trim(),
    defaultOutputFolderId: settings.defaultOutputFolderId.trim(),
    sourceFolderId: settings.sourceFolderId.trim(),
  };
  await chrome.storage.local.set({ [RESUME_SETTINGS_KEY]: next });
}

export function assertResumeSettings(settings: ResumeLibrarySettings): void {
  if (!settings.spreadsheetId) {
    throw new Error("Set the content library spreadsheet ID in Profile settings.");
  }
  if (!settings.templateDocId) {
    throw new Error("Set the master Docs template ID in Profile settings.");
  }
  if (!settings.defaultOutputFolderId) {
    throw new Error("Set the default generated-resumes folder ID in Profile settings.");
  }
}
