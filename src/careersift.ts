export type CareerSiftUser = { id: number; name: string; email: string };

type Endpoints = { apiBaseUrl: string; appBaseUrl: string };

export type CareerSiftSession = Endpoints & {
  sessionId: string;
  token: string;
  user: CareerSiftUser;
};

type Connection = Endpoints & { token: string | null; user: CareerSiftUser | null };

const CONNECTION_KEY = "careersift:connection";
const SESSION_KEY = "careersift:session";
const SIGN_IN_KEY = "careersift:sign-in";
const LEGACY_KEY = "careersift";
export const CAPTURE_DRAFT_KEY = "captureDraft";

const defaults: Endpoints = {
  apiBaseUrl: "http://localhost:8000/api/v1",
  appBaseUrl: "http://localhost:8000",
};

function isLoopback(url: URL): boolean {
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

function parseEndpoint(value: string): URL {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback(url)))) {
    throw new Error("Use an HTTPS Career Sift address, or HTTP on localhost.");
  }
  return url;
}

function endpoints(appBaseUrl: string, apiBaseUrl: string): Endpoints {
  const app = parseEndpoint(appBaseUrl);
  const api = parseEndpoint(apiBaseUrl);
  if (app.origin !== api.origin) {
    throw new Error("The Career Sift app and API must use the same origin.");
  }

  return {
    appBaseUrl: app.href.replace(/\/+$/, ""),
    apiBaseUrl: api.href.replace(/\/+$/, ""),
  };
}

function sameEndpoints(left: Endpoints, right: Endpoints): boolean {
  return left.appBaseUrl === right.appBaseUrl && left.apiBaseUrl === right.apiBaseUrl;
}

export async function withAccountStorage<T>(callback: () => Promise<T>): Promise<T> {
  return await navigator.locks.request("careersift-account-storage", callback);
}

async function readEndpoints(): Promise<Endpoints> {
  const stored: Record<string, unknown> = await chrome.storage.local.get([CONNECTION_KEY, LEGACY_KEY]);
  const legacy = stored[LEGACY_KEY];
  const value = stored[CONNECTION_KEY] ?? legacy;
  let connection = defaults;
  try {
    if (value && typeof value === "object" && "appBaseUrl" in value && "apiBaseUrl" in value
        && typeof value.appBaseUrl === "string" && typeof value.apiBaseUrl === "string") {
      connection = endpoints(value.appBaseUrl, value.apiBaseUrl);
    }
  } catch {
    // Previous versions allowed invalid or cross-origin endpoint combinations.
  }

  if (legacy !== undefined) {
    await chrome.storage.local.set({ [CONNECTION_KEY]: connection });
    await chrome.storage.local.remove(LEGACY_KEY);
  }
  return connection;
}

async function readSession(): Promise<CareerSiftSession | null> {
  const stored = await chrome.storage.session.get(SESSION_KEY);
  return (stored[SESSION_KEY] as CareerSiftSession | undefined) ?? null;
}

async function clearSession(): Promise<void> {
  await chrome.storage.session.remove([SESSION_KEY, SIGN_IN_KEY, CAPTURE_DRAFT_KEY]);
}

export async function loadCareerSiftConfig(): Promise<Connection> {
  return withAccountStorage(async () => {
    await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    await chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    const connection = await readEndpoints();
    const session = await readSession();
    if (session && !sameEndpoints(connection, session)) await clearSession();
    return session && sameEndpoints(connection, session) ? session : { ...connection, token: null, user: null };
  });
}

// Call from the popup's click handler so Chrome can request optional host access.
export async function saveCareerSiftEndpoints(appBaseUrl: string, apiBaseUrl: string): Promise<void> {
  const connection = endpoints(appBaseUrl.trim() || defaults.appBaseUrl, apiBaseUrl.trim() || defaults.apiBaseUrl);
  const app = new URL(connection.appBaseUrl);
  if (!(app.protocol === "http:" && isLoopback(app))
      && !await chrome.permissions.request({ origins: [`https://${app.hostname}/*`] })) {
    throw new Error("Career Sift needs permission to connect to that HTTPS host.");
  }

  await withAccountStorage(async () => {
    const previous = await readEndpoints();
    if (sameEndpoints(previous, connection)) return;
    await clearSession();
    await chrome.storage.local.set({ [CONNECTION_KEY]: connection });

    const previousApp = new URL(previous.appBaseUrl);
    if (previousApp.protocol === "https:" && previousApp.hostname !== app.hostname) {
      await chrome.permissions.remove({ origins: [`https://${previousApp.hostname}/*`] }).catch(() => false);
    }
  });
}

export async function requireCareerSiftSession(): Promise<CareerSiftSession> {
  return withAccountStorage(async () => {
    const session = await readSession();
    if (!session || !sameEndpoints(await readEndpoints(), session)) {
      throw new Error("Sign in to Career Sift first.");
    }
    return session;
  });
}

// Also used inside the storage lock, so do not acquire the lock again here.
export async function assertCurrentSession(session: CareerSiftSession): Promise<void> {
  const current = await readSession();
  if (current?.sessionId !== session.sessionId || !sameEndpoints(await readEndpoints(), session)) {
    throw new Error("The Career Sift account changed. Start this action again.");
  }
}

async function fetchForConnection<T>(connection: Endpoints, token: string, path: string, init: RequestInit = {}): Promise<T> {
  const api = parseEndpoint(connection.apiBaseUrl);
  const url = new URL(`${connection.apiBaseUrl}${path}`);
  if (url.origin !== api.origin || !url.pathname.startsWith(`${api.pathname.replace(/\/$/, "")}/`)) {
    throw new Error("Invalid Career Sift API path.");
  }
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");

  const response = await fetch(url, { ...init, headers, credentials: "omit", redirect: "error", cache: "no-store" });
  const payload: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      typeof payload === "object" && payload && "message" in payload
        ? (typeof payload.message === "string" ? payload.message : `Career Sift request failed (${response.status})`)
        : `Career Sift request failed (${response.status})`,
    );
  }
  return payload as T;
}

export async function careersiftFetch<T>(path: string, init?: RequestInit, active?: CareerSiftSession): Promise<T> {
  const session = active ?? await requireCareerSiftSession();
  await assertCurrentSession(session);
  const result = await fetchForConnection<T>(session, session.token, path, init);
  await assertCurrentSession(session);
  return result;
}

export async function signInWithCareerSift(): Promise<CareerSiftUser> {
  const attempt = crypto.randomUUID();
  const connection = await withAccountStorage(async () => {
    const current = await readEndpoints();
    await clearSession();
    await chrome.storage.session.set({ [SIGN_IN_KEY]: attempt });
    return current;
  });
  try {
    const redirectUri = chrome.identity.getRedirectURL();
    const connectUrl = new URL(`${connection.appBaseUrl}/extension/connect`);
    connectUrl.searchParams.set("redirect_uri", redirectUri);

    const result = await chrome.identity.launchWebAuthFlow({ url: connectUrl.href, interactive: true });
    if (!result) throw new Error("Career Sift sign-in was cancelled.");

    const callback = new URL(result);
    const expected = new URL(redirectUri);
    if (callback.origin !== expected.origin || callback.pathname !== expected.pathname || callback.search) {
      throw new Error("Career Sift returned an unexpected sign-in callback.");
    }
    const params = new URLSearchParams(callback.hash.slice(1));
    const token = params.get("access_token");
    if (!token) throw new Error("Career Sift did not return an access token.");

    const { user } = await fetchForConnection<{ user: CareerSiftUser }>(connection, token, "/me");
    if (!user || !Number.isSafeInteger(user.id) || String(user.id) !== params.get("user_id")) {
      throw new Error("Career Sift could not verify the signed-in account.");
    }

    await withAccountStorage(async () => {
      const stored = await chrome.storage.session.get(SIGN_IN_KEY);
      if (stored[SIGN_IN_KEY] !== attempt || !sameEndpoints(await readEndpoints(), connection)) {
        throw new Error("The Career Sift connection changed during sign-in. Try again.");
      }
      await chrome.storage.session.set({ [SESSION_KEY]: { ...connection, token, user, sessionId: attempt } });
    });
    return user;
  } finally {
    await withAccountStorage(async () => {
      const stored = await chrome.storage.session.get(SIGN_IN_KEY);
      if (stored[SIGN_IN_KEY] === attempt) await chrome.storage.session.remove(SIGN_IN_KEY);
    });
  }
}

export async function revokeCareerSiftSession(): Promise<void> {
  const session = await withAccountStorage(async () => {
    const current = await readSession();
    await clearSession();
    return current;
  });
  if (session) {
    await fetchForConnection(session, session.token, "/auth/token", { method: "DELETE" }).catch(() => {
      // Local sign-out succeeds when the server is unavailable.
    });
  }
}
