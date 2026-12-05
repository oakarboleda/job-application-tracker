import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assignDistinctReplacements,
  buildFormatPreservingReplacementRequests,
  sanitizeReplacementText,
  validateTemplateText,
} from "./docs.js";

test("rejects ambiguous EXP_SCT placeholder", () => {
  assert.throws(() => validateTemplateText("Experience {{EXP_SCT}} more"), /ambiguous placeholder/);
});

test("assigns distinct replacements for repeated placeholders", () => {
  const template = "{{EXP_SAN}}{{EXP_SAN}}{{EXP_SAN}}";
  const values = assignDistinctReplacements(template, "{{EXP_SAN}}", [
    "Bullet one",
    "Bullet two",
    "Bullet three",
  ]);
  assert.deepEqual(values, ["Bullet one", "Bullet two", "Bullet three"]);
});

test("rejects non-distinct replacements for repeated placeholders", () => {
  assert.throws(
    () =>
      assignDistinctReplacements("{{EXP_SAN}}{{EXP_SAN}}{{EXP_SAN}}", "{{EXP_SAN}}", [
        "Same",
        "Same",
        "Other",
      ]),
    /must be distinct/,
  );
});

test("rejects count mismatch for repeated placeholders", () => {
  assert.throws(
    () => assignDistinctReplacements("{{EXP_SAN}}{{EXP_SAN}}", "{{EXP_SAN}}", ["a", "b", "c"]),
    /appears 2/,
  );
});

test("sanitizeReplacementText collapses newlines that would split list items", () => {
  assert.equal(sanitizeReplacementText("  Built APIs.\nShipped tests.  "), "Built APIs. Shipped tests.");
});

test("format-preserving requests insert after the placeholder then delete it", () => {
  const requests = buildFormatPreservingReplacementRequests([
    { startIndex: 10, endIndex: 20, value: "First" },
    { startIndex: 40, endIndex: 50, value: "Second" },
    { startIndex: 60, endIndex: 70, value: "   " },
  ]);
  assert.deepEqual(requests, [
    { deleteContentRange: { range: { startIndex: 60, endIndex: 70 } } },
    {
      insertText: { location: { index: 50 }, text: "Second" },
    },
    { deleteContentRange: { range: { startIndex: 40, endIndex: 50 } } },
    {
      insertText: { location: { index: 20 }, text: "First" },
    },
    { deleteContentRange: { range: { startIndex: 10, endIndex: 20 } } },
  ]);
});
