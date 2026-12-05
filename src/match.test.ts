import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMatch,
  findEmployersForAliases,
  keywordsConflict,
  termMatches,
  validateSelection,
} from "./match.js";
import type { ContentLibrary } from "./library-types.js";

test("Java does not match JavaScript", () => {
  assert.equal(termMatches("Built JavaScript services", "java"), false);
  assert.equal(termMatches("Built Java services", "java"), true);
  assert.equal(termMatches("Used JavaScript and TypeScript", "javascript"), true);
  assert.equal(keywordsConflict("java", "javascript"), true);
});

test("React does not match React Native alone", () => {
  assert.equal(termMatches("Shipped a React Native app", "react"), false);
  assert.equal(termMatches("Shipped a React Native app", "react native"), true);
  assert.equal(termMatches("Built React dashboards and React Native apps", "react"), true);
  assert.equal(keywordsConflict("react", "react native"), true);
});

function sampleLibrary(): ContentLibrary {
  return {
    jobTitles: [
      { id: "t1", jobTitle: "Senior Software Engineer", approved: "Approved", evidence: "", reviewNotes: "" },
      { id: "t2", jobTitle: "Draft Title", approved: "Draft", evidence: "", reviewNotes: "" },
    ],
    keywords: [
      {
        id: "k1",
        primaryKeyword: "React",
        alternateTerminology: "",
        category: "frontend",
        status: "Approved",
        source: "",
      },
      {
        id: "k2",
        primaryKeyword: "Java",
        alternateTerminology: "",
        category: "languages",
        status: "Approved",
        source: "",
      },
    ],
    skills: [
      {
        skillId: "s1",
        skill: "TypeScript",
        category: "languages",
        lastUsed: "2026",
        verified: "Yes",
        source: "",
        reviewNotes: "",
      },
      {
        skillId: "s2",
        skill: "Draft Skill",
        category: "frontend",
        lastUsed: "",
        verified: "Review",
        source: "",
        reviewNotes: "",
      },
    ],
    employment: [
      {
        employerId: "SAN",
        company: "Straight Arrow News",
        originalTitle: "Software Engineer",
        start: "2025-04",
        end: "2026-11",
        location: "",
        employmentType: "",
        source: "LinkedIn",
        status: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        employerId: "UHG",
        company: "UnitedHealth Group",
        originalTitle: "Engineer",
        start: "2022-04",
        end: "2023-11",
        location: "",
        employmentType: "",
        source: "LinkedIn",
        status: "",
        documentation: "",
        reviewNotes: "",
      },
    ],
    bullets: [
      {
        bulletId: "b1",
        employerId: "SAN",
        existingBullet: "Built React membership features for web.",
        status: "Approved",
        metricsOutcomes: "",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        bulletId: "b2",
        employerId: "SAN",
        existingBullet: "Led paywall launch across platforms.",
        status: "Approved",
        metricsOutcomes: "Increased conversion",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        bulletId: "b3",
        employerId: "SAN",
        existingBullet: "Shipped custom WordPress theme.",
        status: "Approved",
        metricsOutcomes: "",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        bulletId: "b4",
        employerId: "UHG",
        existingBullet: "Modernized React components for patient tooling.",
        status: "Approved",
        metricsOutcomes: "",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        bulletId: "b5",
        employerId: "UHG",
        existingBullet: "Mentored junior engineers on testing.",
        status: "Approved",
        metricsOutcomes: "",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        bulletId: "b6",
        employerId: "UHG",
        existingBullet: "Implemented shared mobile codebase.",
        status: "Approved",
        metricsOutcomes: "",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
      {
        bulletId: "b7",
        employerId: "SAN",
        existingBullet: "Draft only bullet",
        status: "Draft",
        metricsOutcomes: "",
        source: "",
        sourceLocation: "",
        documentation: "",
        reviewNotes: "",
      },
    ],
    bulletKeywords: [
      {
        bulletId: "b1",
        keywordId: "k1",
        keyword: "React",
        mappingStatus: "Approved",
        source: "",
      },
    ],
    summaries: [
      {
        summaryId: "sum1",
        focus: "Full stack",
        summary: "Senior engineer building web products.",
        status: "Approved",
        source: "",
        reviewNotes: "",
      },
    ],
    resumeHistory: [],
  };
}

test("required qualifications outrank preferred when ranking SAN bullets", () => {
  const result = buildMatch(sampleLibrary(), {
    requiredText: "Must have React experience",
    preferredText: "WordPress is a plus",
    jobDescription: "We build membership products with React and WordPress themes.",
    advertisedTitle: "Senior Software Engineer",
  });
  const san = result.employers.find((row) => row.placeholder === "{{EXP_SAN}}");
  assert.ok(san);
  assert.equal(san.selectedBullets.length, 3);
  assert.equal(san.selectedBullets[0]?.bulletId, "b1");
  assert.ok(san.candidates[0]!.score > san.candidates[2]!.score);
  assert.ok(result.jdKeywords.some((keyword) => /react/i.test(keyword)));
  assert.ok(result.canGenerate === false); // other employer slots lack 3 bullets
});

test("description keywords select matching skills and summary focus", () => {
  const result = buildMatch(sampleLibrary(), {
    requiredText: "TypeScript and React required",
    preferredText: "",
    jobDescription: "Full stack engineer building TypeScript services.",
    advertisedTitle: "Senior Software Engineer",
  });
  assert.ok(result.selectedSkillIds.includes("s1"));
  assert.ok(!result.selectedSkillIds.includes("s2"));
  assert.equal(result.selectedSummary?.summaryId, "sum1");
});

test("employer isolation keeps UHG bullets off SAN slots", () => {
  const result = buildMatch(sampleLibrary(), {
    requiredText: "React",
    preferredText: "",
    advertisedTitle: "Senior Software Engineer",
  });
  const san = result.employers.find((row) => row.placeholder === "{{EXP_SAN}}");
  assert.ok(san);
  for (const bullet of san.selectedBullets) {
    assert.equal(bullet.employerId, "SAN");
  }
});

test("validateSelection requires exactly three distinct employer-scoped bullets", () => {
  const library = sampleLibrary();

  const short = validateSelection(library, {
    titleId: "t1",
    summaryId: "sum1",
    skillIds: ["s1"],
    bulletsByPlaceholder: {
      "{{EXP_SAN}}": ["b1", "b2"],
      "{{EXP_SC}}": [],
      "{{EXP_UHG}}": ["b4", "b5", "b6"],
      "{{EXP_SC3}}": [],
      "{{EXP_ST}}": [],
      "{{EXP_IT}}": [],
      "{{EXP_INDEPENDENT_PROJECTS}}": [],
    },
  });
  assert.ok(short.blockers.some((line) => /exactly 3/.test(line)));

  const dup = validateSelection(library, {
    titleId: "t1",
    summaryId: "sum1",
    skillIds: ["s1"],
    bulletsByPlaceholder: {
      "{{EXP_SAN}}": ["b1", "b1", "b2"],
      "{{EXP_SC}}": ["x", "y", "z"],
      "{{EXP_UHG}}": ["b4", "b5", "b6"],
      "{{EXP_SC3}}": ["x", "y", "z"],
      "{{EXP_ST}}": ["x", "y", "z"],
      "{{EXP_IT}}": ["x", "y", "z"],
      "{{EXP_INDEPENDENT_PROJECTS}}": ["x", "y", "z"],
    },
  });
  assert.ok(dup.blockers.some((line) => /duplicate/i.test(line)));

  const crossed = validateSelection(library, {
    titleId: "t1",
    summaryId: "sum1",
    skillIds: ["s1"],
    bulletsByPlaceholder: {
      "{{EXP_SAN}}": ["b4", "b5", "b6"],
      "{{EXP_SC}}": ["x", "y", "z"],
      "{{EXP_UHG}}": ["b4", "b5", "b6"],
      "{{EXP_SC3}}": ["x", "y", "z"],
      "{{EXP_ST}}": ["x", "y", "z"],
      "{{EXP_IT}}": ["x", "y", "z"],
      "{{EXP_INDEPENDENT_PROJECTS}}": ["x", "y", "z"],
    },
  });
  assert.ok(crossed.blockers.some((line) => /does not belong/.test(line)));
});

test("draft skills and titles never pass", () => {
  const library = sampleLibrary();
  const result = buildMatch(library, {
    requiredText: "",
    preferredText: "",
    advertisedTitle: "Draft Title",
  });
  assert.ok(!result.approvedTitles.some((row) => row.id === "t2"));
  assert.ok(!result.approvedSkills.some((row) => row.skillId === "s2"));
});

test("unapproved bullets still appear as ranked candidates", () => {
  const library = sampleLibrary();
  library.bullets.push({
    bulletId: "b-review",
    employerId: "SAN",
    existingBullet: "Draft React rewrite still under review.",
    status: "Review — source statement; not approved",
    metricsOutcomes: "",
    source: "",
    sourceLocation: "",
    documentation: "",
    reviewNotes: "",
  });
  const result = buildMatch(library, {
    requiredText: "React",
    preferredText: "",
    advertisedTitle: "Senior Software Engineer",
  });
  const san = result.employers.find((row) => row.placeholder === "{{EXP_SAN}}");
  assert.ok(san);
  assert.ok(san.candidates.some((row) => row.bullet.bulletId === "b-review"));
  assert.ok(!san.selectedBullets.some((row) => row.bulletId === "b-review"));
});

test("employer aliases match exact IDs only", () => {
  const library = sampleLibrary();
  const st = findEmployersForAliases(library.employment, ["ST"]);
  assert.deepEqual(
    st.map((row) => row.employerId),
    [],
    "ST must not match Straight Arrow via company substring",
  );
  const san = findEmployersForAliases(library.employment, ["SAN"]);
  assert.deepEqual(
    san.map((row) => row.employerId),
    ["SAN"],
  );
  const it = findEmployersForAliases(library.employment, ["IT"]);
  assert.deepEqual(
    it.map((row) => row.employerId),
    [],
    "IT must not match UnitedHealth via company substring",
  );
  const uhg = findEmployersForAliases(library.employment, ["UHG"]);
  assert.deepEqual(
    uhg.map((row) => row.employerId),
    ["UHG"],
  );
});
