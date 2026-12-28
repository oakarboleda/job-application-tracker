import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { fillApplication, type AutofillReport, type AutofillOptions } from "./page.js";

class Input {
  stored = "";
  type = "text";
  name = "";
  id = "";
  placeholder = "";
  autocomplete = "";
  readOnly = false;
  disabled = false;
  hidden = false;
  isConnected = true;
  validity = { valid: true, typeMismatch: false };
  labels: { textContent: string }[] = [];
  attrs: Record<string, string> = {};
  section = "";
  onChange?: () => void;
  get value(): string { return this.stored; }
  set value(value: string) { this.stored = value; }
  matches(selector: string): boolean {
    return selector === ":disabled" ? this.disabled : selector === ":invalid" && !this.validity.valid;
  }
  closest(selector: string): unknown {
    if (selector === "fieldset") return { querySelector: () => ({ textContent: this.section }) };
    return selector.includes("[hidden]") && this.hidden ? this : null;
  }
  getClientRects(): number[] { return this.hidden ? [] : [1]; }
  getAttribute(name: string): string | null { return this.attrs[name] ?? null; }
  hasAttribute(name: string): boolean { return name in this.attrs; }
  dispatchEvent(event: Event): void { if (event.type === "change") this.onChange?.(); }
}
class Select extends Input {
  options: { value: string; text: string; matches: () => boolean }[] = [];
}

async function fill(fields: Input[], hostname = "example.myworkdayjobs.com", reconcile = () => {}, options: AutofillOptions = {}): Promise<AutofillReport> {
  // Execute the serialized function, just as chrome.scripting does, to catch missing closures.
  const result: unknown = await runInNewContext(`(${fillApplication.toString()})(profile, options)`, {
    profile: { firstName: "Ada", lastName: "Lovelace", email: "ada@example.com", city: "London", country: "United Kingdom" },
    options,
    HTMLInputElement: Input,
    HTMLSelectElement: Select,
    location: { hostname, origin: `https://${hostname}` },
    document: { querySelectorAll: () => fields, getElementById: () => null },
    getComputedStyle: () => ({ visibility: "visible" }),
    Event,
    setTimeout: (resolve: () => void) => { reconcile(); resolve(); },
  });
  return JSON.parse(JSON.stringify(result)) as AutofillReport;
}

function labeled(text: string): Input {
  const field = new Input();
  field.labels = [{ textContent: text }];
  return field;
}

test("fills and verifies contact fields without overwriting existing answers", async () => {
  const first = labeled("First Name *");
  const email = labeled("Email");
  email.value = "existing@example.com";
  assert.deepEqual(await fill([first, email]), { filled: 1, unverified: 0, needsReview: 0 });
  assert.equal(first.value, "Ada");
  assert.equal(email.value, "existing@example.com");
});

test("recognizes Workday automation IDs only on Workday hosts", async () => {
  const field = new Input();
  field.attrs["data-automation-id"] = "legalNameSection_firstName";
  assert.equal((await fill([field], "unrelated.example")).filled, 0);
  assert.equal((await fill([field])).filled, 1);
});

test("does not count values reset by a controlled form", async () => {
  const field = labeled("First Name");
  assert.deepEqual(await fill([field], undefined, () => { field.value = ""; }),
    { filled: 0, unverified: 1, needsReview: 0 });
});

test("does not verify detached or invalid fields", async () => {
  const detached = labeled("First Name");
  detached.onChange = () => { detached.isConnected = false; };
  const invalid = labeled("Last Name");
  invalid.onChange = () => { invalid.attrs["aria-invalid"] = "true"; };
  assert.deepEqual(await fill([detached, invalid]), { filled: 0, unverified: 2, needsReview: 0 });
});

test("flags custom dropdowns without typing an unselected answer", async () => {
  const field = labeled("Country");
  field.attrs.role = "combobox";
  assert.deepEqual(await fill([field]), { filled: 0, unverified: 0, needsReview: 1 });
  assert.equal(field.value, "");
});

test("skips references, hidden fields and misleading autocomplete hints", async () => {
  const reference = labeled("First Name");
  reference.section = "Reference contact";
  const hidden = labeled("Last Name");
  hidden.hidden = true;
  const sponsorship = labeled("Will you require sponsorship?");
  sponsorship.autocomplete = "name";
  assert.deepEqual(await fill([reference, hidden, sponsorship]), { filled: 0, unverified: 0, needsReview: 0 });
});

test("matches native dropdown options and reports unmatched options", async () => {
  const country = new Select();
  country.labels = [{ textContent: "Country" }];
  country.options = [{ value: "GB", text: "United Kingdom", matches: () => false }];
  assert.equal((await fill([country])).filled, 1);
  assert.equal(country.value, "GB");
  country.value = "";
  country.options = [];
  assert.equal((await fill([country])).needsReview, 1);
});

async function mappingFor(field: Input, target: "firstName" | "skip" | "employment.company") {
  const report = await fill([field], undefined, undefined, { mode: "scan" });
  const descriptor = report.fields?.[0];
  assert.ok(descriptor);
  return { fingerprint: descriptor.fingerprint, target };
}

test("scan returns field identities without any entered answers and makes no changes", async () => {
  const field = labeled("Your preferred given name");
  field.value = "Private existing answer";
  const report = await fill([field], undefined, undefined, { mode: "scan" });
  assert.equal(report.fields?.[0]?.unique, true);
  assert.doesNotMatch(JSON.stringify(report), /Private existing answer|ada@example/);
  assert.equal(field.value, "Private existing answer");
});

test("confirmed mapping fills unfamiliar labels while changed forms do not reuse the rule", async () => {
  const field = labeled("What should we call you?");
  const mapping = await mappingFor(field, "firstName");
  assert.equal((await fill([field], undefined, undefined, { mappings: [mapping] })).filled, 1);
  assert.equal(field.value, "Ada");
  field.value = "";
  field.labels = [{ textContent: "What should we call your reference?" }];
  assert.equal((await fill([field], undefined, undefined, { mappings: [mapping] })).filled, 0);
});

test("remembered do-not-fill overrides automatic field recognition", async () => {
  const field = labeled("First Name");
  const mapping = await mappingFor(field, "skip");
  assert.equal((await fill([field], undefined, undefined, { mappings: [mapping] })).filled, 0);
  assert.equal(field.value, "");
});

test("duplicate learned fields are reported rather than filled in multiple entries", async () => {
  const first = labeled("Employer");
  const second = labeled("Employer");
  const mapping = await mappingFor(first, "employment.company");
  const scan = await fill([first, second], undefined, undefined, { mode: "scan" });
  assert.ok(scan.fields?.every((field) => !field.unique));
  const report = await fill([first, second], undefined, undefined, {
    mappings: [mapping], employment: { id: "one", company: "Acme", title: "Engineer", location: "Remote" },
  });
  assert.deepEqual(report, { filled: 0, unverified: 0, needsReview: 2 });
  assert.equal(first.value, "");
  assert.equal(second.value, "");
});

test("employment mappings require an explicit entry and use only that entry", async () => {
  const field = labeled("Employer");
  field.section = "Work experience";
  const mapping = await mappingFor(field, "employment.company");
  assert.equal((await fill([field], undefined, undefined, { mappings: [mapping] })).needsReview, 1);
  assert.equal(field.value, "");
  assert.equal((await fill([field], undefined, undefined, {
    mappings: [mapping], employment: { id: "one", company: "Acme", title: "Engineer", location: "Remote" },
  })).filled, 1);
  assert.equal(field.value, "Acme");
});

test("navigation to another origin stops autofill before exposing profile values", async () => {
  const field = labeled("First Name");
  await assert.rejects(fill([field], "different.example", undefined, { expectedOrigin: "https://example.myworkdayjobs.com" }), /site changed/);
  assert.equal(field.value, "");
});

test("password and one-time-code fields cannot be learned or filled", async () => {
  const password = labeled("Password");
  password.type = "password";
  const code = labeled("Verification code");
  code.autocomplete = "one-time-code";
  const report = await fill([password, code], undefined, undefined, { mode: "scan" });
  assert.deepEqual(report.fields, []);
});


test("explicit labels override misleading field names and custom widgets are not offered for learning", async () => {
  const reference = labeled("Reference first name");
  reference.name = "firstName";
  const custom = labeled("Country");
  custom.attrs.role = "combobox";
  assert.equal((await fill([reference])).filled, 0);
  assert.deepEqual((await fill([custom], undefined, undefined, { mode: "scan" })).fields, []);
});
