import assert from "node:assert/strict";
import { test } from "node:test";
import { assignDistinctReplacements, validateTemplateText } from "./docs.js";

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
