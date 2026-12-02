import type { ApplicantField, ApplicantProfile } from "./types.js";

const form = document.querySelector<HTMLFormElement>("form");
const message = document.querySelector<HTMLParagraphElement>("#message");

if (!form || !message) {
  throw new Error("Missing profile form elements.");
}

const profileForm = form;
const statusMessage = message;

async function init(): Promise<void> {
  const stored: Record<string, unknown> = await chrome.storage.local.get("applicant");
  const applicant: ApplicantProfile =
    stored.applicant && typeof stored.applicant === "object" ? stored.applicant : {};

  for (const field of Array.from(profileForm.elements)) {
    if (field instanceof HTMLInputElement && field.name) {
      field.value = applicant[field.name as ApplicantField] ?? "";
    }
  }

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
}

init().catch(() => {
  statusMessage.textContent = "Could not load your profile.";
});
