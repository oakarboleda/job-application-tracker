import { GOOGLE_OAUTH_CLIENT_ID } from "./config.js";

const driveOrigin = "https://www.googleapis.com";
const folderMimeType = "application/vnd.google-apps.folder";
const driveScope = "https://www.googleapis.com/auth/drive";
const tokenCacheKey = "googleDriveToken";
const tokenRefreshMarginMs = 60_000;

interface CachedToken {
  accessToken: string;
  expiresAt: number;
}

export interface DriveFolder {
  id: string;
  name: string;
}

// Signs in with Google through chrome.identity.launchWebAuthFlow (implicit grant).
// The token is cached in session storage until shortly before it expires.
async function getAccessToken(): Promise<string> {
  const cached = (await chrome.storage.session.get(tokenCacheKey))[tokenCacheKey] as CachedToken | undefined;
  if (cached && cached.expiresAt - tokenRefreshMarginMs > Date.now()) return cached.accessToken;

  const state = crypto.randomUUID();
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    client_id: GOOGLE_OAUTH_CLIENT_ID,
    redirect_uri: chrome.identity.getRedirectURL(),
    response_type: "token",
    scope: driveScope,
    state,
  }).toString();

  let responseUrl: string | undefined;
  try {
    responseUrl = await chrome.identity.launchWebAuthFlow({ url: authUrl.toString(), interactive: true });
  } catch {
    throw new Error("Could not authorize Google Drive. Check your Google sign-in and the tracker’s OAuth setup, then try again.");
  }
  if (!responseUrl) throw new Error("Google Drive access wasn’t granted.");

  const params = new URLSearchParams(new URL(responseUrl).hash.slice(1));
  const accessToken = params.get("access_token");
  if (params.get("error") || !accessToken || params.get("state") !== state) {
    throw new Error("Google Drive access wasn’t granted.");
  }
  const expiresIn = Number(params.get("expires_in") ?? "3600");
  const entry: CachedToken = { accessToken, expiresAt: Date.now() + expiresIn * 1000 };
  await chrome.storage.session.set({ [tokenCacheKey]: entry });
  return accessToken;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const accessToken = await getAccessToken();
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${driveOrigin}${path}`, { ...init, headers });
  if (response.status === 401) {
    await chrome.storage.session.remove(tokenCacheKey);
    throw new Error("Google Drive authorization expired. Try again.");
  }
  if (!response.ok) throw new Error(`Google Drive could not complete the request (HTTP ${response.status}).`);
  return await response.json() as T;
}

// Lists the subfolders of a folder. Use "root" for My Drive.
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
    const page = await request<{ files: DriveFolder[]; nextPageToken?: string }>(`/drive/v3/files?${query}`);
    folders.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return folders;
}

export function createFolder(name: string, parentId: string): Promise<DriveFolder> {
  return request<DriveFolder>("/drive/v3/files?fields=id,name", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: folderMimeType, parents: [parentId] }),
  });
}

export async function saveCoverLetter(name: string, text: string, folderId: string): Promise<string> {
  const boundary = crypto.randomUUID();
  const metadata = JSON.stringify({ name, mimeType: "text/plain", parents: [folderId] });
  const file = await request<{ id: string }>("/upload/drive/v3/files?uploadType=multipart&fields=id", {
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
