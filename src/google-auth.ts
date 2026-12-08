/**
 * @deprecated Quarantined for companion auth.
 * CareerSift Companion signs in with a Laravel Sanctum token only.
 * Google Drive/Docs/Sheets OAuth runs on CareerSift for that Laravel user.
 * These helpers remain for legacy unit tests of docs/sheets helpers; do not
 * call them from popup or any companion auth path.
 */
import { GOOGLE_OAUTH_CLIENT_ID } from "./config.js";

const tokenRefreshMarginMs = 60_000;
const tokenCachePrefix = "googleToken:";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
export const DOCS_SCOPE = "https://www.googleapis.com/auth/documents";
export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";

export const RESUME_SCOPES = [DRIVE_SCOPE, DOCS_SCOPE, SHEETS_SCOPE] as const;

interface CachedToken {
  accessToken: string;
  expiresAt: number;
  scopes: string[];
}

function cacheKeyFor(scopes: readonly string[]): string {
  return `${tokenCachePrefix}${[...scopes].sort().join(" ")}`;
}

function scopeParam(scopes: readonly string[]): string {
  return [...scopes].join(" ");
}

/** Clears a cached token for the given scope set (e.g. after HTTP 401). */
export async function clearAccessToken(scopes: readonly string[]): Promise<void> {
  await chrome.storage.session.remove(cacheKeyFor(scopes));
}

/** Returns a still-valid cached token without launching the OAuth UI. */
export async function peekAccessToken(scopes: readonly string[]): Promise<string | undefined> {
  const key = cacheKeyFor(scopes);
  const cached = (await chrome.storage.session.get(key))[key] as CachedToken | undefined;
  if (cached && cached.expiresAt - tokenRefreshMarginMs > Date.now()) {
    return cached.accessToken;
  }
  return undefined;
}

/**
 * Legacy Google implicit-grant helper. Not used for Companion Sign in.
 * Prefer CareerSift server-side Google OAuth bound to the Laravel user.
 */
export async function getAccessToken(scopes: readonly string[]): Promise<string> {
  if (!GOOGLE_OAUTH_CLIENT_ID) {
    throw new Error(
      "Google OAuth is not available in the CareerSift Companion. Sign in to CareerSift and connect Google Drive in résumé settings.",
    );
  }
  if (scopes.length === 0) throw new Error("At least one Google OAuth scope is required.");

  const key = cacheKeyFor(scopes);
  const cached = (await chrome.storage.session.get(key))[key] as CachedToken | undefined;
  if (cached && cached.expiresAt - tokenRefreshMarginMs > Date.now()) {
    return cached.accessToken;
  }

  const state = crypto.randomUUID();
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    client_id: GOOGLE_OAUTH_CLIENT_ID,
    redirect_uri: chrome.identity.getRedirectURL(),
    response_type: "token",
    scope: scopeParam(scopes),
    state,
  }).toString();

  let responseUrl: string | undefined;
  try {
    responseUrl = await chrome.identity.launchWebAuthFlow({ url: authUrl.toString(), interactive: true });
  } catch {
    throw new Error(
      "Could not authorize Google access. Check your Google sign-in and the tracker’s OAuth setup, then try again.",
    );
  }
  if (!responseUrl) throw new Error("Google access wasn’t granted.");

  const params = new URLSearchParams(new URL(responseUrl).hash.slice(1));
  const accessToken = params.get("access_token");
  if (params.get("error") || !accessToken || params.get("state") !== state) {
    throw new Error("Google access wasn’t granted.");
  }
  const expiresIn = Number(params.get("expires_in") ?? "3600");
  const entry: CachedToken = {
    accessToken,
    expiresAt: Date.now() + expiresIn * 1000,
    scopes: [...scopes],
  };
  await chrome.storage.session.set({ [key]: entry });
  return accessToken;
}

export async function googleFetch<T>(
  scopes: readonly string[],
  url: string,
  init?: RequestInit,
): Promise<T> {
  const accessToken = await getAccessToken(scopes);
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(url, { ...init, headers });
  if (response.status === 401) {
    await clearAccessToken(scopes);
    throw new Error("Google authorization expired. Try again.");
  }
  if (!response.ok) {
    const fallback = `Google API request failed (HTTP ${response.status}).`;
    const payload = (await response.json().catch(() => undefined)) as
      | { error?: { message?: unknown } }
      | undefined;
    const message = payload?.error?.message;
    throw new Error(typeof message === "string" && message.trim()
      ? `${fallback} ${message.trim()}`
      : fallback);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
