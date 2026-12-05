import assert from "node:assert/strict";
import { test } from "node:test";
import { formatWritingWarnings, lintWriting } from "./writing-lint.js";

test("flags résumé clichés and assistant residue", () => {
  const hits = lintWriting(
    "Results-driven professional with a proven track record. Here is your updated resume for review.",
  );
  const ids = new Set(hits.map((hit) => hit.id));
  assert.ok(
    [...ids].some((id) => hits.find((hit) => hit.id === id)?.category === "resume_cliche"),
    "expected resume_cliche hit",
  );
  assert.ok(
    hits.some((hit) => hit.category === "assistant_residue" || /updated resume/i.test(hit.match)),
    "expected assistant residue or updated-resume phrasing",
  );
});

test("does not treat allowlisted technical terms as slop", () => {
  const hits = lintWriting(
    "Built React and TypeScript services with PostgreSQL, Docker, and CI/CD pipelines.",
  );
  assert.equal(
    hits.filter((hit) => /^(react|typescript|postgresql|docker|ci\/cd)$/i.test(hit.match)).length,
    0,
  );
});

test("plain factual bullets stay clean", () => {
  const hits = lintWriting("Built membership checkout flows and fixed payment retries.");
  assert.equal(hits.length, 0);
});

test("formatWritingWarnings labels editorial-only intent", () => {
  const hits = lintWriting("Spearheaded a proven track record initiative.");
  const lines = formatWritingWarnings(hits, "Summary");
  assert.ok(lines.length > 0);
  assert.ok(lines.every((line) => line.includes("Editorial signal only")));
  assert.ok(lines.every((line) => line.startsWith("Summary:")));
});
