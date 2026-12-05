import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chicagoDateParts,
  formatVersionLabel,
  nextVersionSequence,
} from "./versioning.js";

test("formatVersionLabel builds vYYYY.MM.DD.N", () => {
  assert.equal(formatVersionLabel("2026-12-04", 1), "v2026.12.04.1");
  assert.equal(formatVersionLabel("2026-12-04", 3), "v2026.12.04.3");
});

test("nextVersionSequence increments same-day labels", () => {
  assert.equal(nextVersionSequence([], "2026-12-04"), 1);
  assert.equal(nextVersionSequence(["v2026.12.04.1", "v2026.12.03.9"], "2026-12-04"), 2);
  assert.equal(nextVersionSequence(["v2026.12.04.2", "v2026.12.04.5"], "2026-12-04"), 6);
});

test("chicagoDateParts returns YYYY-MM-DD shape", () => {
  const parts = chicagoDateParts(new Date("2026-12-04T18:00:00Z"));
  assert.match(parts.ymd, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(parts.ymd, `${parts.year}-${parts.month}-${parts.day}`);
});
