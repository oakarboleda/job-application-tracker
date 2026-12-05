import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assignDistinctReplacements,
  buildFormatPreservingReplacementRequests,
  buildReplacements,
  buildTemplateReplacementRequests,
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

test("buildReplacements fills the five skill categories and does not add keywords separately", () => {
  const library: ContentLibrary = {
    jobTitles: [],
    keywords: [
      {
        id: "k1",
        primaryKeyword: "React",
        alternateTerminology: "",
        category: "Frontend",
        status: "Approved",
        source: "",
      },
      {
        id: "k2",
        primaryKeyword: "TypeScript",
        alternateTerminology: "TS",
        category: "Languages",
        status: "Approved",
        source: "",
      },
    ],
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
  assert.equal(replacements.get("{{KEYWORDS}}")?.[0], "");
  assert.equal(replacements.get("{{MATCHED_KEYWORDS}}")?.[0], "");
});

test("mergeSkillsWithoutDuplicates keeps baseline wording and skips sheet duplicates", async () => {
  const { mergeSkillsWithoutDuplicates } = await import("./library-types.js");
  const merged = mergeSkillsWithoutDuplicates(
    ["TypeScript", "JavaScript (ES6+)", "React"],
    ["TypeScript", "JavaScript", "Vue"],
  );
  assert.deepEqual(merged, ["TypeScript", "JavaScript (ES6+)", "React", "Vue"]);
});

test("fills selected keywords and distinct bullet slots without shifting their original positions", () => {
  const original = "{{JOB_TITLE}}\n{{KEYWORDS}}\n{{EXP_SAN}}\n{{EXP_SAN}}\n";
  const secondTab = "{{EXP_SAN}}\n";
  const makeTab = (tabId: string, content: string) => ({
    tabId,
    content: [{ paragraph: { elements: [{ startIndex: 1, endIndex: 1 + content.length, textRun: { content } }] } }],
  });
  const requests = buildTemplateReplacementRequests(
    [makeTab("main", original), makeTab("other", secondTab)],
    new Map([
      ["{{JOB_TITLE}}", ["Senior Software Engineer"]],
      ["{{KEYWORDS}}", ["TypeScript, React"]],
      ["{{EXP_SAN}}", ["First bullet", "Second bullet", "Third bullet"]],
    ]),
  );

  const textByTab = new Map([["main", original], ["other", secondTab]]);
  for (const request of requests) {
    if (request.insertText) {
      const { location, text } = request.insertText;
      const current = textByTab.get(location.tabId ?? "") ?? "";
      const offset = location.index - 1;
      textByTab.set(location.tabId ?? "", current.slice(0, offset) + text + current.slice(offset));
    }
    if (request.deleteContentRange) {
      const { range } = request.deleteContentRange;
      const current = textByTab.get(range.tabId ?? "") ?? "";
      textByTab.set(range.tabId ?? "", current.slice(0, range.startIndex - 1) + current.slice(range.endIndex - 1));
    }
    if (request.replaceAllText) {
      const { containsText, replaceText } = request.replaceAllText;
      for (const [tab, current] of textByTab) {
        textByTab.set(tab, current.replaceAll(containsText.text, replaceText));
      }
    }
  }
  assert.equal(textByTab.get("main"), "Senior Software Engineer\nTypeScript, React\nFirst bullet\nSecond bullet\n");
  assert.equal(textByTab.get("other"), "Third bullet\n");
});
