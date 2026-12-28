import { assertCurrentSession, withAccountStorage, type CareerSiftSession } from "./careersift.js";
import type { ApplicantField } from "./types.js";

export type FillTarget = ApplicantField | "fullName" | "employment.company" | "employment.title" | "employment.location" | "skip";
export type FieldMapping = { fingerprint: string; target: FillTarget };
export const fillTargets: Record<FillTarget, string> = {
  firstName: "First name", lastName: "Last name", fullName: "Full name", email: "Email",
  phone: "Phone", city: "City", state: "State / province", postalCode: "Postal code",
  country: "Country", linkedin: "LinkedIn", github: "GitHub", website: "Website",
  "employment.company": "Selected employment: company",
  "employment.title": "Selected employment: job title",
  "employment.location": "Selected employment: location",
  skip: "Do not fill this field",
};

function storageKey(session: CareerSiftSession, origin: string): string {
  const url = new URL(origin);
  if (!["https:", "http:"].includes(url.protocol) || url.origin !== origin) throw new Error("Invalid application site.");
  return `careersift:autofill:v1:${encodeURIComponent(session.apiBaseUrl)}:${session.user.id}:${encodeURIComponent(origin)}`;
}

export function validMapping(value: unknown): value is FieldMapping {
  if (!value || typeof value !== "object" || !("fingerprint" in value) || !("target" in value)) return false;
  return typeof value.fingerprint === "string" && value.fingerprint.length > 0 && value.fingerprint.length <= 2000 &&
    typeof value.target === "string" && Object.hasOwn(fillTargets, value.target);
}

async function readMappings(key: string): Promise<FieldMapping[]> {
  const stored = (await chrome.storage.local.get(key))[key] as unknown;
  return Array.isArray(stored) ? stored.filter(validMapping).slice(0, 200) : [];
}

export async function loadFieldMappings(session: CareerSiftSession, origin: string): Promise<FieldMapping[]> {
  return withAccountStorage(async () => {
    await assertCurrentSession(session);
    return readMappings(storageKey(session, origin));
  });
}

export async function saveFieldMapping(session: CareerSiftSession, origin: string, mapping: FieldMapping): Promise<void> {
  if (!validMapping(mapping)) throw new Error("Choose a supported profile field.");
  await withAccountStorage(async () => {
    await assertCurrentSession(session);
    const key = storageKey(session, origin);
    const previous = await readMappings(key);
    const records = previous.filter((item) => item.fingerprint !== mapping.fingerprint).slice(-199);
    // Store only field identity and the chosen profile key, never field values or profiles.
    records.push({ fingerprint: mapping.fingerprint, target: mapping.target });
    await chrome.storage.local.set({ [key]: records });
  });
}

export async function forgetFieldMappings(session: CareerSiftSession, origin: string): Promise<void> {
  await withAccountStorage(async () => {
    await assertCurrentSession(session);
    await chrome.storage.local.remove(storageKey(session, origin));
  });
}
