import { saveCoverLetter } from "./drive.js";

interface CoverLetter {
  name: string;
  text: string;
}

const saveButton = document.querySelector<HTMLButtonElement>("#save")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const driveLink = document.querySelector<HTMLAnchorElement>("#drive-link")!;

document.querySelector("#close")?.addEventListener("click", () => window.close());

async function init(): Promise<void> {
  const key = `cover-letter:${location.hash.slice(1)}`;
  const stored = await chrome.storage.session.get(key);
  const letter = stored[key] as CoverLetter | undefined;
  if (!letter) {
    status.textContent = "Open a generated letter in the tracker to save it.";
    return;
  }

  await chrome.storage.session.remove(key);
  history.replaceState(null, "", location.pathname);
  document.querySelector("#file-name")!.textContent = letter.name;
  saveButton.disabled = false;

  saveButton.addEventListener("click", () => {
    saveButton.disabled = true;
    status.textContent = "Connecting to Google Drive…";
    void (async () => {
      try {
        const link = await saveCoverLetter(letter.name, letter.text);
        status.textContent = "Cover letter saved to Google Drive.";
        driveLink.href = link;
        driveLink.hidden = false;
      } catch (error: unknown) {
        status.textContent = error instanceof Error ? error.message : "Could not save to Google Drive.";
        saveButton.disabled = false;
      }
    })();
  });
}

void init().catch(() => {
  status.textContent = "Could not load the cover letter. Reopen it from the tracker.";
});
