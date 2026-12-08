export type CareerSiftConfig = {
  apiBaseUrl: string;
  appBaseUrl: string;
  token: string | null;
};

const STORAGE_KEY = "careersift";

export async function loadCareerSiftConfig(): Promise<CareerSiftConfig> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const value = stored[STORAGE_KEY];
  if (!value || typeof value !== "object") {
    return {
      apiBaseUrl: "http://127.0.0.1:8000/api/v1",
      appBaseUrl: "http://127.0.0.1:8000",
      token: null,
    };
  }
  const record = value as Partial<CareerSiftConfig>;
  return {
    apiBaseUrl: typeof record.apiBaseUrl === "string" ? record.apiBaseUrl : "http://127.0.0.1:8000/api/v1",
    appBaseUrl: typeof record.appBaseUrl === "string" ? record.appBaseUrl : "http://127.0.0.1:8000",
    token: typeof record.token === "string" ? record.token : null,
  };
}

export async function saveCareerSiftConfig(config: CareerSiftConfig): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: config });
}

export async function clearCareerSiftToken(): Promise<void> {
  const config = await loadCareerSiftConfig();
  await saveCareerSiftConfig({ ...config, token: null });
}

export async function careersiftFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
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

export async function signInWithCareerSift(): Promise<void> {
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

  const hash = new URL(responseUrl).hash.replace(/^#/, "");
  const params = new URLSearchParams(hash);
  const token = params.get("access_token");
  if (!token) {
    throw new Error("CareerSift did not return an access token. Paste a token from the connect page if needed.");
  }

  await saveCareerSiftConfig({ ...config, token });
}

export async function revokeCareerSiftSession(): Promise<void> {
  try {
    await careersiftFetch("/auth/token", { method: "DELETE" });
  } catch {
    // Still clear local token if the server revoke fails.
  }
  await clearCareerSiftToken();
}
