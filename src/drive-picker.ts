import {
  DRIVE_FOLDER_MIME,
  ensureResumeAuth,
  listDriveChildren,
  type DriveItem,
} from "./drive.js";

export interface DrivePickerOptions {
  title: string;
  /** When set, files of this MIME type can be selected. Folders are always listed for navigation. */
  fileMime?: string;
  /** When true, the current folder can be chosen with “Use this folder”. */
  selectFolders?: boolean;
  dialog: HTMLDialogElement;
  heading: HTMLHeadingElement;
  path: HTMLParagraphElement;
  status: HTMLParagraphElement;
  list: HTMLUListElement;
  upButton: HTMLButtonElement;
  useFolderButton: HTMLButtonElement;
}

/**
 * Opens a modal Drive browser. Resolves with the chosen item, or undefined if cancelled.
 */
export function openDrivePicker(options: DrivePickerOptions): Promise<DriveItem | undefined> {
  const {
    title,
    fileMime,
    selectFolders = false,
    dialog,
    heading,
    path,
    status,
    list,
    upButton,
    useFolderButton,
  } = options;

  return new Promise((resolve) => {
    const folderStack: { id: string; name: string }[] = [{ id: "root", name: "My Drive" }];
    let settled = false;

    function finish(item: DriveItem | undefined): void {
      if (settled) return;
      settled = true;
      cleanup();
      if (dialog.open) dialog.close();
      resolve(item);
    }

    async function loadFolder(): Promise<void> {
      const current = folderStack[folderStack.length - 1];
      if (!current) return;

      path.textContent = folderStack.map((folder) => folder.name).join(" / ");
      upButton.disabled = folderStack.length <= 1;
      useFolderButton.hidden = !selectFolders || current.id === "root";
      status.textContent = "Loading…";
      list.replaceChildren();

      try {
        await ensureResumeAuth();
        const mimeTypes = selectFolders
          ? [DRIVE_FOLDER_MIME]
          : fileMime
            ? [DRIVE_FOLDER_MIME, fileMime]
            : undefined;
        const items = await listDriveChildren(current.id, mimeTypes);
        status.textContent = items.length
          ? selectFolders
            ? "Open a folder, then click Use this folder."
            : "Open folders or select a file."
          : "This folder is empty for the current filter.";

        for (const item of items) {
          const row = document.createElement("li");
          const button = document.createElement("button");
          button.type = "button";
          const isFolder = item.mimeType === DRIVE_FOLDER_MIME;
          button.textContent = `${isFolder ? "Folder" : "File"} · ${item.name}`;
          button.addEventListener("click", () => {
            if (isFolder) {
              folderStack.push({ id: item.id, name: item.name });
              void loadFolder();
              return;
            }
            finish(item);
          });
          row.append(button);
          list.append(row);
        }
      } catch (error) {
        status.textContent = error instanceof Error ? error.message : "Could not list Drive files.";
      }
    }

    function onUp(): void {
      if (folderStack.length <= 1) return;
      folderStack.pop();
      void loadFolder();
    }

    function onUseFolder(): void {
      const current = folderStack[folderStack.length - 1];
      if (!current || current.id === "root" || !selectFolders) return;
      finish({ id: current.id, name: current.name, mimeType: DRIVE_FOLDER_MIME });
    }

    function onClose(): void {
      finish(undefined);
    }

    function cleanup(): void {
      upButton.removeEventListener("click", onUp);
      useFolderButton.removeEventListener("click", onUseFolder);
      dialog.removeEventListener("close", onClose);
    }

    heading.textContent = title;
    upButton.addEventListener("click", onUp);
    useFolderButton.addEventListener("click", onUseFolder);
    dialog.addEventListener("close", onClose);
    dialog.showModal();
    void loadFolder();
  });
}
