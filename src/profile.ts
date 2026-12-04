import type { ApplicantField, ApplicantProfile } from "./types.js";
import { loadResumeSettings, saveResumeSettings } from "./settings.js";
import type { ResumeLibrarySettings } from "./library-types.js";

const form = document.querySelector<HTMLFormElement>("#profile");
const message = document.querySelector<HTMLParagraphElement>("#message");
const resumeForm = document.querySelector<HTMLFormElement>("#resume-settings");
const resumeMessage = document.querySelector<HTMLParagraphElement>("#resume-settings-message");

if (!form || !message || !resumeForm || !resumeMessage) {
  throw new Error("Missing profile form elements.");
}

const profileForm = form;
const statusMessage = message;
const libraryForm = resumeForm;
const libraryStatus = resumeMessage;

function setResumeFields(settings: ResumeLibrarySettings): void {
  for (const field of Array.from(libraryForm.elements)) {
    if (field instanceof HTMLInputElement && field.name in settings) {
      field.value = settings[field.name as keyof ResumeLibrarySettings];
    }
  }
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

  setResumeFields(await loadResumeSettings());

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

  libraryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
      try {
        const data = new FormData(libraryForm);
        const read = (key: keyof ResumeLibrarySettings): string => {
          const value = data.get(key);
          return typeof value === "string" ? value.trim() : "";
        };
        const settings: ResumeLibrarySettings = {
          spreadsheetId: read("spreadsheetId"),
          templateDocId: read("templateDocId"),
          defaultOutputFolderId: read("defaultOutputFolderId"),
          sourceFolderId: read("sourceFolderId"),
        };
        await saveResumeSettings(settings);
        libraryStatus.textContent = "Resume library settings saved.";
      } catch {
        libraryStatus.textContent = "Could not save resume library settings.";
      }
    })();
  });
}

init().catch(() => {
  statusMessage.textContent = "Could not load your profile.";
});
