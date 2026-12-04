import {
  DRIVE_SCOPE,
  RESUME_SCOPES,
  clearAccessToken,
  getAccessToken,
  googleFetch,
  peekAccessToken,
} from "./google-auth.js";

const driveOrigin = "https://www.googleapis.com";
const folderMimeType = "application/vnd.google-apps.folder";
const docsMimeType = "application/vnd.google-apps.document";

async function driveRequest<T>(path: string, init?: RequestInit, scopes: readonly string[] = [DRIVE_SCOPE]): Promise<T> {
  return googleFetch<T>(scopes, `${driveOrigin}${path}`, init);
}

async function findFolder(name: string, parent: string): Promise<string | undefined> {
  const query = new URLSearchParams({
    q: `trashed = false and mimeType = '${folderMimeType}' and name = '${name}' and '${parent}' in parents`,
    fields: "nextPageToken,files(id)",
  });
  let match: string | undefined;
  let pageToken: string | undefined;
  do {
    if (pageToken) query.set("pageToken", pageToken);
    const page = await driveRequest<{ files: { id: string }[]; nextPageToken?: string }>(`/drive/v3/files?${query}`);
    for (const folder of page.files) {
      if (match) throw new Error(`Google Drive has multiple folders named “${name}” at this location.`);
      match = folder.id;
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
  return match;
}

export async function saveCoverLetter(name: string, text: string): Promise<string> {
  return navigator.locks.request("cover-letter-drive-save", async () => {
    const resumes = await findFolder("Resumes", "root");
    const year = resumes && (await findFolder("2027", resumes));
    if (!year) throw new Error("Create or locate My Drive / Resumes / 2027, then try again.");

    let folder = await findFolder("Cover Letters", year);
    if (!folder) {
      const created = await driveRequest<{ id: string }>("/drive/v3/files?fields=id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Cover Letters", mimeType: folderMimeType, parents: [year] }),
      });
      folder = created.id;
    }

    const boundary = crypto.randomUUID();
    const metadata = JSON.stringify({ name, mimeType: "text/plain", parents: [folder] });
    const file = await driveRequest<{ id: string }>("/upload/drive/v3/files?uploadType=multipart&fields=id", {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body: [
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
        `${metadata}\r\n`,
        `--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n`,
        `${text}\r\n--${boundary}--\r\n`,
      ].join(""),
    });
    return `https://drive.google.com/open?id=${encodeURIComponent(file.id)}`;
  });
}

export function driveFileUrl(fileId: string): string {
  return `https://drive.google.com/open?id=${encodeURIComponent(fileId)}`;
}

export async function getDriveFileMeta(fileId: string): Promise<{ id: string; name: string; parents?: string[] }> {
  const query = new URLSearchParams({ fields: "id,name,parents" });
  return driveRequest(`/drive/v3/files/${encodeURIComponent(fileId)}?${query}`, undefined, RESUME_SCOPES);
}

/** Copies a Google Doc into a destination folder with a new name. Never alters the source. */
export async function copyDocToFolder(
  sourceDocId: string,
  destinationFolderId: string,
  name: string,
): Promise<{ id: string; url: string }> {
  const copied = await driveRequest<{ id: string }>(
    `/drive/v3/files/${encodeURIComponent(sourceDocId)}/copy?fields=id`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parents: [destinationFolderId], mimeType: docsMimeType }),
    },
    RESUME_SCOPES,
  );
  return { id: copied.id, url: driveFileUrl(copied.id) };
}

export async function renameDriveFile(fileId: string, name: string): Promise<void> {
  await driveRequest(
    `/drive/v3/files/${encodeURIComponent(fileId)}?fields=id`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    },
    RESUME_SCOPES,
  );
}

export const DRIVE_FOLDER_MIME = folderMimeType;
export const DRIVE_SHEET_MIME = "application/vnd.google-apps.spreadsheet";
export const DRIVE_DOC_MIME = docsMimeType;

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
}

export async function listChildFolders(parentId: string): Promise<{ id: string; name: string }[]> {
  const items = await listDriveChildren(parentId, [folderMimeType]);
  return items.map(({ id, name }) => ({ id, name }));
}

/** Lists non-trashed children of a Drive folder (My Drive root when parentId is "root"). */
export async function listDriveChildren(
  parentId: string,
  mimeTypes?: readonly string[],
): Promise<DriveItem[]> {
  const mimeClause =
    mimeTypes && mimeTypes.length > 0
      ? ` and (${mimeTypes.map((type) => `mimeType = '${type}'`).join(" or ")})`
      : "";
  const query = new URLSearchParams({
    q: `trashed = false and '${parentId}' in parents${mimeClause}`,
    fields: "nextPageToken,files(id,name,mimeType)",
    orderBy: "folder,name",
    pageSize: "100",
  });
  const items: DriveItem[] = [];
  let pageToken: string | undefined;
  do {
    if (pageToken) query.set("pageToken", pageToken);
    const page = await driveRequest<{
      files: DriveItem[];
      nextPageToken?: string;
    }>(`/drive/v3/files?${query}`, undefined, RESUME_SCOPES);
    items.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return items;
}

/** Ensures resume OAuth is granted (Drive + Docs + Sheets). */
export async function ensureResumeAuth(): Promise<void> {
  await getAccessToken(RESUME_SCOPES);
}

export async function clearResumeAuth(): Promise<void> {
  await clearAccessToken(RESUME_SCOPES);
}

/** True when a cached resume-scope token is still usable. */
export async function hasResumeAuth(): Promise<boolean> {
  return Boolean(await peekAccessToken(RESUME_SCOPES));
}
