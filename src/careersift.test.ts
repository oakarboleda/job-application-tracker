import { loadFieldMappings, saveFieldMapping, forgetFieldMappings } from "./autofill-memory.js";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  careersiftFetch, loadCareerSiftConfig, requireCareerSiftSession, revokeCareerSiftSession,
  saveCareerSiftEndpoints, signInWithCareerSift,
} from "./careersift.js";
import { applyCompanyPick, loadCaptureDraft, saveCaptureDraft } from "./capture-draft.js";
import { claimLegacyImport, commitLocalImport, hasUnassignedImport, loadLocalImport, previewLocalImport } from "./local-import.js";

const redirect = "https://abcdefghijklmnopabcdefghijklmnop.chromiumapp.org/";
const users = {
  "token-1": { id: 1, name: "First account", email: "first@example.test" },
  "token-2": { id: 2, name: "Second account", email: "second@example.test" },
};

function storage() {
  const records: Record<string, unknown> = {};
  return {
    records,
    get(keys: string | string[]) {
      return Promise.resolve(Object.fromEntries((typeof keys === "string" ? [keys] : keys)
        .filter((key) => key in records).map((key) => [key, structuredClone(records[key])])));
    },
    set(values: Record<string, unknown>) { Object.assign(records, structuredClone(values)); return Promise.resolve(); },
    remove(keys: string | string[]) {
      for (const key of typeof keys === "string" ? [keys] : keys) delete records[key];
      return Promise.resolve();
    },
    setAccessLevel() { return Promise.resolve(); },
  };
}

let local: ReturnType<typeof storage>;
let session: ReturnType<typeof storage>;
let callback: () => Promise<string>;
let requests: { url: string; token: string | null; body: BodyInit | null | undefined }[];
let grants: string[];
let lastLock: Promise<unknown>;

beforeEach(() => {
  local = storage();
  session = storage();
  requests = [];
  grants = [];
  lastLock = Promise.resolve();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { locks: { request: <T>(_name: string, task: () => Promise<T>) => {
      const result = lastLock.then(task);
      lastLock = result.catch(() => undefined);
      return result;
    } } },
  });
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      storage: { local, session },
      identity: { getRedirectURL: () => redirect, launchWebAuthFlow: () => callback() },
      permissions: {
        request: ({ origins }: { origins: string[] }) => {
          grants.push(...origins);
          return Promise.resolve(true);
        },
        remove: ({ origins }: { origins: string[] }) => {
          for (const origin of origins) {
            const index = grants.indexOf(origin);
            if (index >= 0) grants.splice(index, 1);
          }
          return Promise.resolve(true);
        },
      },
    },
  });
  globalThis.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const token = new Headers(init?.headers).get("Authorization");
    requests.push({ url, token, body: init?.body });
    if (url.endsWith("/me")) {
      const user = token === "Bearer token-1" ? users["token-1"] : users["token-2"];
      return Promise.resolve(Response.json({ user }));
    }
    return Promise.resolve(Response.json({ summary: { create: 1 } }));
  };
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

async function signIn(id: 1 | 2) {
  callback = () => Promise.resolve(`${redirect}#access_token=token-${id}&user_id=${id}`);
  await signInWithCareerSift();
  return requireCareerSiftSession();
}

test("discards a persistent legacy token and keeps newly verified tokens in session storage", async () => {
  await local.set({ careersift: {
    apiBaseUrl: "http://localhost:8000/api/v1", appBaseUrl: "http://localhost:8000",
    token: "legacy-secret", user: users["token-1"],
  } });
  assert.equal((await loadCareerSiftConfig()).token, null);
  assert.equal(local.records.careersift, undefined);

  await signIn(1);
  assert.match(JSON.stringify(session.records), /token-1/);
  assert.doesNotMatch(JSON.stringify(local.records), /legacy-secret|token-1/);
  await session.remove(Object.keys(session.records));
  assert.equal((await loadCareerSiftConfig()).token, null);
});

test("an account switch cannot see or commit another account's local import", async () => {
  await local.set({ jobs: [{ id: "first-account-job" }], applicant: { firstName: "First" } });
  const first = await signIn(1);
  assert.equal(await loadLocalImport(first), null);
  assert.equal(await hasUnassignedImport(first), true);

  const data = await claimLegacyImport(first);
  assert.ok(data);
  assert.equal(local.records.jobs, undefined);
  await previewLocalImport(first, data);
  const previewBody = requests.at(-1)?.body;
  assert.equal(typeof previewBody, "string");
  assert.match(previewBody as string, /first-account-job/);

  const second = await signIn(2);
  assert.equal(await loadLocalImport(second), null);
  assert.equal(await hasUnassignedImport(second), false);
  assert.equal(await claimLegacyImport(second), null);
  await assert.rejects(commitLocalImport(first, data), /account changed/);
  assert.ok(!requests.some((request) => request.url.endsWith("/import")));

  const returningFirst = await signIn(1);
  assert.deepEqual(await loadLocalImport(returningFirst), data);
});

test("an old picker result cannot write into the next account's draft", async () => {
  const captured = {
    url: "https://example.test/jobs/1", company: "", role: "Engineer", industry: "", location: "",
    requiredQualifications: "", preferredQualifications: "", jobDescription: "", descriptionSource: "none" as const,
  };
  const first = await signIn(1);
  await saveCaptureDraft(first, {
    captured, companyOverride: "", status: "picking", picker: { id: "first-picker", tabId: 12 },
  });

  const second = await signIn(2);
  assert.equal(await loadCaptureDraft(second), null);
  await saveCaptureDraft(second, {
    captured, companyOverride: "", status: "picking", picker: { id: "second-picker", tabId: 12 },
  });
  assert.equal(await applyCompanyPick("first-picker", 12, "Private company"), false);
  assert.equal(await applyCompanyPick("second-picker", 19, "Wrong tab"), false);
  assert.equal(await applyCompanyPick("second-picker", 12, "Second company"), true);
  assert.equal((await loadCaptureDraft(second))?.companyOverride, "Second company");
});

test("changing hosts discards the first session and requests only the configured HTTPS host", async () => {
  const first = await signIn(1);
  await assert.rejects(saveCareerSiftEndpoints("https://app.example.test", "https://different.example.test/api/v1"), /same origin/);
  await assert.rejects(saveCareerSiftEndpoints("http://app.example.test", "http://app.example.test/api/v1"), /HTTPS/);
  await saveCareerSiftEndpoints("https://app.example.test", "https://app.example.test/api/v1");
  assert.deepEqual(grants, ["https://app.example.test/*"]);
  assert.equal((await loadCareerSiftConfig()).token, null);
  await assert.rejects(careersiftFetch("/me", {}, first), /account changed/);
  assert.ok(!requests.some((request) => request.url.includes("app.example.test")));
  await saveCareerSiftEndpoints("https://next.example.test", "https://next.example.test/api/v1");
  assert.deepEqual(grants, ["https://next.example.test/*"]);
});

test("a late sign-in callback cannot replace a newer account", async () => {
  const pending = deferred<string>();
  const opened = deferred<void>();
  callback = () => {
    opened.resolve();
    return pending.promise;
  };
  const firstSignIn = signInWithCareerSift();
  await opened.promise;

  const second = await signIn(2);
  pending.resolve(`${redirect}#access_token=token-1&user_id=1`);
  await assert.rejects(firstSignIn, /connection changed/);
  assert.equal((await requireCareerSiftSession()).sessionId, second.sessionId);
});

test("sign-out clears local session state and revokes only the captured bearer token", async () => {
  await signIn(1);
  await revokeCareerSiftSession();
  assert.equal((await loadCareerSiftConfig()).token, null);
  assert.equal(requests.at(-1)?.token, "Bearer token-1");
  assert.match(requests.at(-1)?.url ?? "", /\/auth\/token$/);
});

test("learned mappings stay isolated by account and application site across sign-ins", async () => {
  const origin = "https://acme.myworkdayjobs.com";
  const mapping = { fingerprint: '["text",["given name"],"",""]', target: "firstName" as const };
  const first = await signIn(1);
  await saveFieldMapping(first, origin, mapping);
  assert.deepEqual(await loadFieldMappings(first, origin), [mapping]);
  assert.deepEqual(await loadFieldMappings(first, "https://other.myworkdayjobs.com"), []);
  const second = await signIn(2);
  assert.deepEqual(await loadFieldMappings(second, origin), []);
  await assert.rejects(saveFieldMapping(first, origin, mapping), /account changed/);
  await assert.rejects(forgetFieldMappings(first, origin), /account changed/);
  const returning = await signIn(1);
  assert.deepEqual(await loadFieldMappings(returning, origin), [mapping]);
  await forgetFieldMappings(returning, origin);
  assert.deepEqual(await loadFieldMappings(returning, origin), []);
});

test("learned mappings do not cross Career Sift server boundaries", async () => {
  const first = await signIn(1);
  const origin = "https://acme.myworkdayjobs.com";
  await saveFieldMapping(first, origin, { fingerprint: "field", target: "firstName" });
  await saveCareerSiftEndpoints("https://different.example", "https://different.example/api/v1");
  const second = await signIn(1);
  assert.deepEqual(await loadFieldMappings(second, origin), []);
});

test("saving a correction replaces its prior mapping and stores no extra answer values", async () => {
  const account = await signIn(1);
  const origin = "https://acme.myworkdayjobs.com";
  await saveFieldMapping(account, origin, { fingerprint: "field", target: "firstName" });
  const correction = { fingerprint: "field", target: "skip" as const, value: "Private answer" };
  await saveFieldMapping(account, origin, correction);
  assert.deepEqual(await loadFieldMappings(account, origin), [{ fingerprint: "field", target: "skip" }]);
  assert.doesNotMatch(JSON.stringify(local.records), /Private answer/);
});

test("invalid site scopes cannot save or read learned mappings", async () => {
  const account = await signIn(1);
  await assert.rejects(saveFieldMapping(account, "https://acme.example/path", { fingerprint: "field", target: "firstName" }), /Invalid application site/);
  await assert.rejects(loadFieldMappings(account, "file:///private"), /Invalid application site/);
});
