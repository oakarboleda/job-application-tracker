export type CareerSiftUser = {
  id: number;
  name: string;
  email: string;
};

export type CareerSiftConfig = {
  apiBaseUrl: string;
  appBaseUrl: string;
  token: string | null;
  user: CareerSiftUser | null;
};

const STORAGE_KEY = "careersift";

const defaults = (): CareerSiftConfig => ({
  // Docker Compose publishes CareerSift on localhost:8000 (IPv6/IPv4).
  // Prefer localhost so Sign in hits the same app as the browser.
  apiBaseUrl: "http://localhost:8000/api/v1",
  appBaseUrl: "http://localhost:8000",
  token: null,
  user: null,
});

export async function loadCareerSiftConfig(): Promise<CareerSiftConfig> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const value = stored[STORAGE_KEY];
  if (!value || typeof value !== "object") {
    return defaults();
  }
  const record = value as Partial<CareerSiftConfig>;
  const user =
    record.user &&
    typeof record.user === "object" &&
    typeof (record.user as CareerSiftUser).id === "number" &&
    typeof (record.user as CareerSiftUser).email === "string"
      ? (record.user as CareerSiftUser)
      : null;

  return {
    apiBaseUrl: typeof record.apiBaseUrl === "string" ? record.apiBaseUrl : defaults().apiBaseUrl,
    appBaseUrl: typeof record.appBaseUrl === "string" ? record.appBaseUrl : defaults().appBaseUrl,
    token: typeof record.token === "string" ? record.token : null,
    user,
  };
}

export async function saveCareerSiftConfig(config: CareerSiftConfig): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: config });
}

export async function clearCareerSiftSessionLocal(): Promise<void> {
  const config = await loadCareerSiftConfig();
  await saveCareerSiftConfig({ ...config, token: null, user: null });
}

export async function careersiftFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const config = await loadCareerSiftConfig();
  if (!config.token) {
    throw new Error("Sign in to CareerSift first.");
  }

  const headers = new Headers(init.headers ?? {});
  headers.set("Accept", "application/json");
  headers.set("Authorization", `Bearer ${config.token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${config.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload && "message" in payload
        ? String((payload as { message: unknown }).message)
        : `CareerSift request failed (${response.status})`;
    throw new Error(message);
  }

  return payload as T;
}

export async function fetchCareerSiftUser(): Promise<CareerSiftUser> {
  const payload = await careersiftFetch<{ user: CareerSiftUser }>("/me");
  return payload.user;
}

/**
 * Sign in as a CareerSift Laravel user. Opens CareerSift login/authorize in a web auth flow
 * and stores the Sanctum PAT issued for that user. Google OAuth is never used here.
 */
export async function signInWithCareerSift(): Promise<CareerSiftUser> {
  const config = await loadCareerSiftConfig();
  const redirectUri = chrome.identity.getRedirectURL();
  const connectUrl = new URL(`${config.appBaseUrl.replace(/\/$/, "")}/extension/connect`);
  connectUrl.searchParams.set("redirect_uri", redirectUri);

  const responseUrl = await chrome.identity.launchWebAuthFlow({
    url: connectUrl.toString(),
    interactive: true,
  });

  if (!responseUrl) {
    throw new Error("CareerSift sign-in was cancelled.");
  }

  const parsed = new URL(responseUrl);
  const hash = parsed.hash.replace(/^#/, "");
  const params = new URLSearchParams(hash || parsed.search.replace(/^\?/, ""));
  const token = params.get("access_token");
  if (!token) {
    throw new Error("CareerSift did not return an access token for this Laravel user.");
  }

  await saveCareerSiftConfig({ ...config, token, user: null });
  const user = await fetchCareerSiftUser();
  await saveCareerSiftConfig({ ...config, token, user });
  return user;
}

export async function revokeCareerSiftSession(): Promise<void> {
  try {
    await careersiftFetch("/auth/token", { method: "DELETE" });
  } catch {
    // Still clear local token if the server revoke fails.
  }
  await clearCareerSiftSessionLocal();
}
