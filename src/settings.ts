import type { ResumeLibrarySettings } from "./library-types.js";

export const RESUME_SETTINGS_KEY = "resumeLibrary";

const emptySettings = (): ResumeLibrarySettings => ({
  spreadsheetId: "",
  spreadsheetName: "",
  templateDocId: "",
  templateDocName: "",
  defaultOutputFolderId: "",
  defaultOutputFolderName: "",
  sourceFolderId: "",
  sourceFolderName: "",
});

function readString(record: Partial<ResumeLibrarySettings>, key: keyof ResumeLibrarySettings): string {
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

export async function loadResumeSettings(): Promise<ResumeLibrarySettings> {
  const stored: Record<string, unknown> = await chrome.storage.local.get(RESUME_SETTINGS_KEY);
  const value = stored[RESUME_SETTINGS_KEY];
  if (!value || typeof value !== "object") return emptySettings();
  const record = value as Partial<ResumeLibrarySettings>;
  return {
    spreadsheetId: readString(record, "spreadsheetId"),
    spreadsheetName: readString(record, "spreadsheetName"),
    templateDocId: readString(record, "templateDocId"),
    templateDocName: readString(record, "templateDocName"),
    defaultOutputFolderId: readString(record, "defaultOutputFolderId"),
    defaultOutputFolderName: readString(record, "defaultOutputFolderName"),
    sourceFolderId: readString(record, "sourceFolderId"),
    sourceFolderName: readString(record, "sourceFolderName"),
  };
}

export async function saveResumeSettings(settings: ResumeLibrarySettings): Promise<void> {
  const next: ResumeLibrarySettings = {
    spreadsheetId: settings.spreadsheetId.trim(),
    spreadsheetName: settings.spreadsheetName.trim(),
    templateDocId: settings.templateDocId.trim(),
    templateDocName: settings.templateDocName.trim(),
    defaultOutputFolderId: settings.defaultOutputFolderId.trim(),
    defaultOutputFolderName: settings.defaultOutputFolderName.trim(),
    sourceFolderId: settings.sourceFolderId.trim(),
    sourceFolderName: settings.sourceFolderName.trim(),
  };
  await chrome.storage.local.set({ [RESUME_SETTINGS_KEY]: next });
}

export function assertResumeSettings(settings: ResumeLibrarySettings): void {
  if (!settings.spreadsheetId) {
    throw new Error("Choose the content library spreadsheet in Profile settings.");
  }
  if (!settings.templateDocId) {
    throw new Error("Choose the master Docs template in Profile settings.");
  }
  if (!settings.defaultOutputFolderId) {
    throw new Error("Choose the default generated-resumes folder in Profile settings.");
  }
}
