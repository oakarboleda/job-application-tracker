import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assignDistinctReplacements,
  buildFormatPreservingReplacementRequests,
  buildReplacements,
  flattenDocumentTabs,
  sanitizeReplacementText,
  validateTemplateText,
} from "./docs.js";
import type { ContentLibrary } from "./library-types.js";

test("flattenDocumentTabs walks nested child tabs", () => {
  const tabs = flattenDocumentTabs([
    {
      tabProperties: { tabId: "t0" },
      documentTab: { body: { content: [{ paragraph: { elements: [] } }] } },
      childTabs: [
        {
          tabProperties: { tabId: "t0.1" },
          documentTab: { body: { content: [] } },
          childTabs: [],
        },
      ],
    },
    {
      tabProperties: { tabId: "t1" },
      documentTab: { body: { content: [] } },
    },
  ]);
  assert.deepEqual(
    tabs.map((tab) => tab.tabId),
    ["t0", "t0.1", "t1"],
  );
});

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

test("joins multiple bullets into one placeholder when the template has a single EXP token", () => {
  const values = assignDistinctReplacements("Lead\n{{EXP_SAN}}\nMore", "{{EXP_SAN}}", [
    "Bullet one",
    "Bullet two",
    "Bullet three",
  ]);
  assert.deepEqual(values, ["Bullet one\nBullet two\nBullet three"]);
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

test("buildReplacements fills skills and keyword placeholders from the library selection", () => {
  const library: ContentLibrary = {
    jobTitles: [],
    keywords: [],
    skills: [
      {
        skillId: "s1",
        skill: "TypeScript",
        category: "Languages",
        lastUsed: "",
        verified: "Yes",
        source: "",
        reviewNotes: "",
      },
      {
        skillId: "s2",
        skill: "React",
        category: "Front End",
        lastUsed: "",
        verified: "Yes",
        source: "",
        reviewNotes: "",
      },
    ],
    employment: [],
    bullets: [],
    bulletKeywords: [],
    summaries: [],
    resumeHistory: [],
  };
  const replacements = buildReplacements(library, {
    company: "Acme",
    targetTitle: "Engineer",
    jobPostingUrl: "https://example.com",
    titleText: "Engineer",
    summaryText: "",
    summaryId: "",
    skillIds: ["s1", "s2"],
    keywordsText: "React, TypeScript",
    bulletsByPlaceholder: {
      "{{EXP_SAN}}": ["a", "b", "c"],
      "{{EXP_SC}}": ["a", "b", "c"],
      "{{EXP_UHG}}": ["a", "b", "c"],
      "{{EXP_SC3}}": ["a", "b", "c"],
      "{{EXP_ST}}": ["a", "b", "c"],
      "{{EXP_IT}}": ["a", "b", "c"],
      "{{EXP_INDEPENDENT_PROJECTS}}": ["a", "b", "c"],
    },
    bulletIdsByPlaceholder: {},
    destinationFolderId: "folder",
  });
  const languages = replacements.get("{{SKILLS_LANGUAGES}}")?.[0] ?? "";
  const frontend = replacements.get("{{SKILLS_FRONTEND}}")?.[0] ?? "";
  assert.match(languages, /^TypeScript,/);
  assert.match(languages, /JavaScript \(ES6\+\)/);
  assert.doesNotMatch(languages, /TypeScript, TypeScript/);
  assert.match(frontend, /^React,/);
  assert.match(frontend, /React Native/);
  assert.doesNotMatch(frontend, /React, React,/);
  assert.equal(replacements.get("{{SKILLS}}")?.[0], "TypeScript, React");
  assert.equal(replacements.get("{{KEYWORDS}}")?.[0], "React, TypeScript");
  assert.equal(replacements.get("{{MATCHED_KEYWORDS}}")?.[0], "React, TypeScript");
});

test("mergeSkillsWithoutDuplicates keeps baseline wording and skips sheet duplicates", async () => {
  const { mergeSkillsWithoutDuplicates } = await import("./library-types.js");
  const merged = mergeSkillsWithoutDuplicates(
    ["TypeScript", "JavaScript (ES6+)", "React"],
    ["TypeScript", "JavaScript", "Vue"],
  );
  assert.deepEqual(merged, ["TypeScript", "JavaScript (ES6+)", "React", "Vue"]);
});
