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

export interface DriveFolder {
  id: string;
  name: string;
}

export const DRIVE_FOLDER_MIME = folderMimeType;
export const DRIVE_SHEET_MIME = "application/vnd.google-apps.spreadsheet";
export const DRIVE_DOC_MIME = docsMimeType;

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
}

async function driveRequest<T>(path: string, init?: RequestInit, scopes: readonly string[] = [DRIVE_SCOPE]): Promise<T> {
  return googleFetch<T>(scopes, `${driveOrigin}${path}`, init);
}

/** Lists the subfolders of a folder. Use "root" for My Drive. */
export async function listFolders(parentId: string): Promise<DriveFolder[]> {
  const folders: DriveFolder[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `trashed = false and mimeType = '${folderMimeType}' and '${parentId}' in parents`,
      fields: "nextPageToken,files(id,name)",
      orderBy: "name",
      pageSize: "200",
    });
    if (pageToken) query.set("pageToken", pageToken);
    const page = await driveRequest<{ files: DriveFolder[]; nextPageToken?: string }>(`/drive/v3/files?${query}`);
    folders.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return folders;
}

export function createFolder(name: string, parentId: string): Promise<DriveFolder> {
  return driveRequest<DriveFolder>("/drive/v3/files?fields=id,name", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: folderMimeType, parents: [parentId] }),
  });
}

export async function saveCoverLetter(name: string, text: string, folderId: string): Promise<string> {
  const boundary = crypto.randomUUID();
  const metadata = JSON.stringify({ name, mimeType: "text/plain", parents: [folderId] });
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
