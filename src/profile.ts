import type { ApplicantField, ApplicantProfile } from "./types.js";
import {
  DRIVE_DOC_MIME,
  DRIVE_SHEET_MIME,
  clearResumeAuth,
  ensureResumeAuth,
  hasResumeAuth,
} from "./drive.js";
import { openDrivePicker } from "./drive-picker.js";
import { loadResumeSettings, saveResumeSettings } from "./settings.js";
import type { ResumeLibrarySettings } from "./library-types.js";

const form = document.querySelector<HTMLFormElement>("#profile");
const message = document.querySelector<HTMLParagraphElement>("#message");
const resumeForm = document.querySelector<HTMLFormElement>("#resume-settings");
const resumeMessage = document.querySelector<HTMLParagraphElement>("#resume-settings-message");
const authStatus = document.querySelector<HTMLParagraphElement>("#drive-auth-status");
const pickerDialog = document.querySelector<HTMLDialogElement>("#drive-picker");
const pickerHeading = document.querySelector<HTMLHeadingElement>("#drive-picker-heading");
const pickerPath = document.querySelector<HTMLParagraphElement>("#drive-picker-path");
const pickerStatus = document.querySelector<HTMLParagraphElement>("#drive-picker-status");
const pickerList = document.querySelector<HTMLUListElement>("#drive-picker-list");
const pickerUp = document.querySelector<HTMLButtonElement>("#drive-picker-up");
const pickerUseFolder = document.querySelector<HTMLButtonElement>("#drive-picker-use-folder");

if (
  !form ||
  !message ||
  !resumeForm ||
  !resumeMessage ||
  !authStatus ||
  !pickerDialog ||
  !pickerHeading ||
  !pickerPath ||
  !pickerStatus ||
  !pickerList ||
  !pickerUp ||
  !pickerUseFolder
) {
  throw new Error("Missing profile form elements.");
}

const profileForm = form;
const statusMessage = message;
const libraryForm = resumeForm;
const libraryStatus = resumeMessage;
const driveAuthStatus = authStatus;
const driveDialog = pickerDialog;
const driveHeading = pickerHeading;
const drivePath = pickerPath;
const driveStatus = pickerStatus;
const driveList = pickerList;
const driveUp = pickerUp;
const driveUseFolder = pickerUseFolder;

type PickerKind = "spreadsheet" | "template" | "output-folder" | "source-folder";

interface PickerTarget {
  title: string;
  fileMime?: string;
  selectFolders: boolean;
  idField: keyof ResumeLibrarySettings;
  nameField: keyof ResumeLibrarySettings;
}

const pickerTargets: Record<PickerKind, PickerTarget> = {
  spreadsheet: {
    title: "Choose content library spreadsheet",
    fileMime: DRIVE_SHEET_MIME,
    selectFolders: false,
    idField: "spreadsheetId",
    nameField: "spreadsheetName",
  },
  template: {
    title: "Choose master Docs template",
    fileMime: DRIVE_DOC_MIME,
    selectFolders: false,
    idField: "templateDocId",
    nameField: "templateDocName",
  },
  "output-folder": {
    title: "Choose default generated-resumes folder",
    selectFolders: true,
    idField: "defaultOutputFolderId",
    nameField: "defaultOutputFolderName",
  },
  "source-folder": {
    title: "Choose source folder",
    selectFolders: true,
    idField: "sourceFolderId",
    nameField: "sourceFolderName",
  },
};

let draftSettings: ResumeLibrarySettings = {
  spreadsheetId: "",
  spreadsheetName: "",
  templateDocId: "",
  templateDocName: "",
  defaultOutputFolderId: "",
  defaultOutputFolderName: "",
  sourceFolderId: "",
  sourceFolderName: "",
};

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

function hiddenInput(name: keyof ResumeLibrarySettings): HTMLInputElement {
  return requireElement<HTMLInputElement>(`#resume-settings [name="${name}"]`);
}

function formatSelection(name: string, id: string): string {
  if (!id) return "Not selected";
  return name || id;
}

function syncSettingsUi(): void {
  hiddenInput("spreadsheetId").value = draftSettings.spreadsheetId;
  hiddenInput("spreadsheetName").value = draftSettings.spreadsheetName;
  hiddenInput("templateDocId").value = draftSettings.templateDocId;
  hiddenInput("templateDocName").value = draftSettings.templateDocName;
  hiddenInput("defaultOutputFolderId").value = draftSettings.defaultOutputFolderId;
  hiddenInput("defaultOutputFolderName").value = draftSettings.defaultOutputFolderName;
  hiddenInput("sourceFolderId").value = draftSettings.sourceFolderId;
  hiddenInput("sourceFolderName").value = draftSettings.sourceFolderName;

  requireElement<HTMLParagraphElement>("#spreadsheet-label").textContent = formatSelection(
    draftSettings.spreadsheetName,
    draftSettings.spreadsheetId,
  );
  requireElement<HTMLParagraphElement>("#template-label").textContent = formatSelection(
    draftSettings.templateDocName,
    draftSettings.templateDocId,
  );
  requireElement<HTMLParagraphElement>("#output-folder-label").textContent = formatSelection(
    draftSettings.defaultOutputFolderName,
    draftSettings.defaultOutputFolderId,
  );
  requireElement<HTMLParagraphElement>("#source-folder-label").textContent = formatSelection(
    draftSettings.sourceFolderName,
    draftSettings.sourceFolderId,
  );
}

async function refreshAuthStatus(): Promise<void> {
  driveAuthStatus.textContent = (await hasResumeAuth())
    ? "Google Drive connected for this browser session."
    : "Not connected. Click Connect Google Drive to sign in.";
}

async function pick(kind: PickerKind): Promise<void> {
  const target = pickerTargets[kind];
  const item = await openDrivePicker({
    title: target.title,
    fileMime: target.fileMime,
    selectFolders: target.selectFolders,
    dialog: driveDialog,
    heading: driveHeading,
    path: drivePath,
    status: driveStatus,
    list: driveList,
    upButton: driveUp,
    useFolderButton: driveUseFolder,
  });
  if (!item) return;
  draftSettings = {
    ...draftSettings,
    [target.idField]: item.id,
    [target.nameField]: item.name,
  };
  syncSettingsUi();
  libraryStatus.textContent = `Selected “${item.name}”. Click Save resume settings to keep it.`;
}

async function init(): Promise<void> {
  const stored: Record<string, unknown> = await chrome.storage.local.get("applicant");
  const applicant: ApplicantProfile =
    stored.applicant && typeof stored.applicant === "object" ? stored.applicant : {};

  for (const field of Array.from(profileForm.elements)) {
    if (field instanceof HTMLInputElement && field.name) {
      field.value = applicant[field.name as ApplicantField] ?? "";
    }
  }

  draftSettings = await loadResumeSettings();
  syncSettingsUi();
  await refreshAuthStatus();

  profileForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      try {
        const nextApplicant: ApplicantProfile = {};
        for (const [key, value] of new FormData(profileForm)) {
          if (typeof value === "string") {
            nextApplicant[key as ApplicantField] = value.trim();
          }
        }
        await chrome.storage.local.set({ applicant: nextApplicant });
        statusMessage.textContent = "Profile saved.";
      } catch {
        statusMessage.textContent = "Could not save your profile.";
      }
    })();
  });

  requireElement<HTMLButtonElement>("#connect-drive").addEventListener("click", () => {
    void (async () => {
      try {
        driveAuthStatus.textContent = "Connecting to Google…";
        await ensureResumeAuth();
        await refreshAuthStatus();
        libraryStatus.textContent = "Google Drive connected. Choose library files from Drive.";
      } catch (error) {
        driveAuthStatus.textContent =
          error instanceof Error ? error.message : "Could not connect Google Drive.";
      }
    })();
  });

  requireElement<HTMLButtonElement>("#disconnect-drive").addEventListener("click", () => {
    void (async () => {
      await clearResumeAuth();
      await refreshAuthStatus();
      libraryStatus.textContent = "Signed out of Google for this browser session.";
    })();
  });

  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-pick]")) {
    button.addEventListener("click", () => {
      const kind = button.dataset.pick as PickerKind | undefined;
      if (!kind || !(kind in pickerTargets)) return;
      void pick(kind);
    });
  }

  requireElement<HTMLButtonElement>("#clear-source-folder").addEventListener("click", () => {
    draftSettings = { ...draftSettings, sourceFolderId: "", sourceFolderName: "" };
    syncSettingsUi();
    libraryStatus.textContent = "Cleared optional source folder.";
  });

  libraryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      try {
        await saveResumeSettings(draftSettings);
        libraryStatus.textContent = "Resume library settings saved.";
      } catch {
        libraryStatus.textContent = "Could not save resume library settings.";
      }
    })();
  });
}

requireElement<HTMLButtonElement>("#back").addEventListener("click", () => {
  void (async () => {
    try {
      const tab = await chrome.tabs.getCurrent();
      if (tab?.id != null) {
        await chrome.tabs.remove(tab.id);
        return;
      }
    } catch {
      // Fall through to window.close().
    }
    window.close();
  })();
});

init().catch(() => {
  statusMessage.textContent = "Could not load your profile.";
});
