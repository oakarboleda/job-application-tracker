import { createFolder, listFolders, saveCoverLetter, type DriveFolder } from "./drive.js";

interface CoverLetter {
  name: string;
  text: string;
}

interface Crumb {
  id: string;
  name: string;
}

const saveButton = document.querySelector<HTMLButtonElement>("#save")!;
const status = document.querySelector<HTMLParagraphElement>("#status")!;
const driveLink = document.querySelector<HTMLAnchorElement>("#drive-link")!;
const locationText = document.querySelector<HTMLParagraphElement>("#location")!;
const upButton = document.querySelector<HTMLButtonElement>("#up")!;
const refreshButton = document.querySelector<HTMLButtonElement>("#refresh")!;
const folderList = document.querySelector<HTMLUListElement>("#folders")!;
const newFolderForm = document.querySelector<HTMLFormElement>("#new-folder")!;
const newFolderName = document.querySelector<HTMLInputElement>("#new-folder-name")!;

// The first crumb is My Drive. The last crumb is the folder the letter is saved into.
const path: Crumb[] = [{ id: "root", name: "My Drive" }];
let letter: CoverLetter | undefined;
let busy = false;
let saved = false;

function currentFolder(): Crumb {
  // The path never empties: popping stops at My Drive.
  return path.at(-1)!;
}

function pathLabel(): string {
  return path.map((crumb) => crumb.name).join(" / ");
}

function showError(error: unknown): void {
  status.textContent = error instanceof Error ? error.message : "Google Drive could not complete the request.";
}

function setBusy(isBusy: boolean): void {
  busy = isBusy;
  locationText.textContent = `Save to: ${pathLabel()}`;
  saveButton.disabled = isBusy || !letter || saved;
  upButton.disabled = isBusy || path.length === 1;
  refreshButton.disabled = isBusy;
  newFolderName.disabled = isBusy;
  newFolderForm.querySelector("button")!.disabled = isBusy;
  folderList.querySelectorAll<HTMLButtonElement>("button").forEach((button) => {
    button.disabled = isBusy;
  });
}

function renderFolders(folders: DriveFolder[]): void {
  folderList.replaceChildren(...folders.map((folder) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = folder.name;
    button.disabled = busy;
    button.addEventListener("click", () => {
      path.push({ id: folder.id, name: folder.name });
      void browse();
    });
    item.append(button);
    return item;
  }));
}

// Loads the subfolders of the current folder.
async function browse(): Promise<void> {
  setBusy(true);
  status.textContent = "Loading folders…";
  folderList.replaceChildren();
  try {
    const folders = await listFolders(currentFolder().id);
    renderFolders(folders);
    status.textContent = folders.length > 0
      ? "Open a folder, or save here."
      : "No subfolders here. Save here or create a new folder.";
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

async function createAndEnter(name: string): Promise<void> {
  setBusy(true);
  status.textContent = "Creating folder…";
  try {
    const folder = await createFolder(name, currentFolder().id);
    path.push({ id: folder.id, name: folder.name });
    newFolderName.value = "";
  } catch (error) {
    showError(error);
    setBusy(false);
    return;
  }
  await browse();
}

async function save(loaded: CoverLetter): Promise<void> {
  const folder = currentFolder();
  setBusy(true);
  status.textContent = `Saving to ${pathLabel()}…`;
  try {
    const link = await saveCoverLetter(loaded.name, loaded.text, folder.id);
    saved = true;
    status.textContent = `Cover letter saved to ${pathLabel()}.`;
    driveLink.href = link;
    driveLink.hidden = false;
  } catch (error) {
    showError(error);
  } finally {
    setBusy(false);
  }
}

document.querySelector("#close")?.addEventListener("click", () => window.close());

upButton.addEventListener("click", () => {
  if (path.length === 1) return;
  path.pop();
  void browse();
});

refreshButton.addEventListener("click", () => {
  void browse();
});

newFolderForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = newFolderName.value.trim();
  if (!name || busy) return;
  void createAndEnter(name);
});

saveButton.addEventListener("click", () => {
  if (!letter || busy || saved) return;
  void save(letter);
});

async function init(): Promise<void> {
  const key = `cover-letter:${location.hash.slice(1)}`;
  const stored = await chrome.storage.session.get(key);
  const loaded = stored[key] as CoverLetter | undefined;
  if (!loaded) {
    status.textContent = "Open a generated letter in the tracker to save it.";
    return;
  }

  await chrome.storage.session.remove(key);
  history.replaceState(null, "", location.pathname);
  letter = loaded;
  document.querySelector("#file-name")!.textContent = loaded.name;
  await browse();
}

void init().catch(() => {
  status.textContent = "Could not load the cover letter. Reopen it from the tracker.";
});
