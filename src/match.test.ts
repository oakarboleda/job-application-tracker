import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildJdTermIndex,
  buildMatch,
  ensureBaselineSkillIds,
  findEmployersForAliases,
  jaccardSimilarity,
  keywordScoreTier,
  keywordsConflict,
  scoreKeywordCandidate,
  scoreSkill,
  selectSkillsByRelevance,
  termMatches,
  validateSelection,
} from "./match.js";
import type { ContentLibrary, SkillRow } from "./library-types.js";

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
  // Prefills 3 approved bullets; top score leads, MMR may reorder near-ties for variety.
  const approvedRanked = san.candidates.filter((row) => row.bullet.status === "Approved");
  const selectedIds = new Set(san.selectedBullets.map((row) => row.bulletId));
  assert.equal(selectedIds.size, 3);
  for (const id of selectedIds) {
    assert.ok(approvedRanked.some((row) => row.bullet.bulletId === id));
  }
  assert.ok(result.jdKeywords.some((keyword) => /react/i.test(keyword)));
  assert.ok(result.matchedApprovedKeywords.some((keyword) => /react/i.test(keyword)));
  assert.ok(!result.matchedApprovedKeywords.some((keyword) => /java/i.test(keyword)));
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
  assert.ok(result.skillScores.s1! > 0);
  assert.ok(result.warnings.some((line) => /Ranked and pre-selected 1 approved skill/.test(line)));
});

test("matchedApprovedKeywords only includes approved bank terms present in the JD", () => {
  const library = sampleLibrary();
  library.keywords.push({
    id: "k3",
    primaryKeyword: "GraphQL",
    alternateTerminology: "",
    category: "backend",
    status: "Review",
    source: "",
  });
  const result = buildMatch(library, {
    requiredText: "React and GraphQL required",
    preferredText: "",
    jobDescription: "Looking for React and GraphQL experience.",
    advertisedTitle: "Senior Software Engineer",
  });
  assert.deepEqual(result.matchedApprovedKeywords, ["React"]);
  assert.ok(result.jdKeywords.some((keyword) => /graphql/i.test(keyword)));
});

test("keywords matching the JD with approved evidence are auto-selected", () => {
  const library = sampleLibrary();
  library.keywords.push({
    id: "k3",
    primaryKeyword: "GraphQL",
    alternateTerminology: "",
    category: "backend",
    status: "Approved",
    source: "",
  });
  const result = buildMatch(library, {
    requiredText: "React and GraphQL required",
    preferredText: "",
    jobDescription: "Looking for React and GraphQL experience.",
    advertisedTitle: "Senior Software Engineer",
  });
  const react = result.keywordCandidates.find((row) => row.label === "React");
  const graphql = result.keywordCandidates.find((row) => row.label === "GraphQL");
  assert.ok(react?.hasEvidence);
  assert.ok(graphql && !graphql.hasEvidence);
  assert.equal(react?.tier, "high");
  assert.ok((react?.score ?? 0) > (graphql?.score ?? 0));
  assert.equal(graphql?.tier, "mid");
  assert.ok(result.selectedKeywordIds.includes("k1"));
  assert.ok(!result.selectedKeywordIds.includes("k3"));
});

test("keyword score gradient weights evidence above JD-only hits", () => {
  assert.equal(scoreKeywordCandidate({ inJd: true, hasEvidence: true, inRequired: true }), 100);
  assert.equal(scoreKeywordCandidate({ inJd: true, hasEvidence: false, inRequired: true }), 50);
  assert.equal(scoreKeywordCandidate({ inJd: true, hasEvidence: false, inRequired: false }), 35);
  assert.equal(keywordScoreTier(100), "high");
  assert.equal(keywordScoreTier(50), "mid");
  assert.equal(keywordScoreTier(35), "low");
});

test("skills whose names appear on the scraped page are pre-selected", () => {
  const library = sampleLibrary();
  library.skills.push({
    skillId: "s3",
    skill: "React",
    category: "frontend",
    lastUsed: "2026",
    verified: "Approved",
    source: "",
    reviewNotes: "",
  });
  library.skills.push({
    skillId: "s4",
    skill: "PostgreSQL",
    category: "data",
    lastUsed: "2025",
    verified: "Yes",
    source: "",
    reviewNotes: "",
  });
  const result = buildMatch(library, {
    requiredText: "",
    preferredText: "",
    jobDescription: "We need React and TypeScript. GraphQL is optional.",
    advertisedTitle: "Senior Software Engineer",
  });
  assert.ok(result.selectedSkillIds.includes("s1")); // TypeScript
  assert.ok(result.selectedSkillIds.includes("s3")); // React
  assert.ok(!result.selectedSkillIds.includes("s4")); // not on page
  assert.ok(!result.selectedSkillIds.includes("s2")); // not approved
  assert.ok(result.skillScores.s3! > result.skillScores.s4!);
});

test("relevance math ranks required hits above weak description noise", () => {
  assert.ok(jaccardSimilarity(["react", "node"], ["react", "node"]) === 1);
  assert.ok(jaccardSimilarity(["react"], ["vue"]) === 0);

  const library = sampleLibrary();
  const index = buildJdTermIndex(
    "Required: React TypeScript",
    "Nice: GraphQL",
    "Office snacks and culture deck",
    library.keywords,
  );
  const react = scoreSkill(
    {
      skillId: "sx",
      skill: "React",
      category: "frontend",
      lastUsed: "2026",
      verified: "Approved",
      source: "",
      reviewNotes: "",
    },
    index,
    library.keywords,
  );
  const snacks = scoreSkill(
    {
      skillId: "sy",
      skill: "Office snacks",
      category: "other",
      lastUsed: "2018",
      verified: "Approved",
      source: "",
      reviewNotes: "",
    },
    index,
    library.keywords,
  );
  assert.ok(react > snacks);

  const selected = selectSkillsByRelevance([
    {
      skill: {
        skillId: "a",
        skill: "React",
        category: "frontend",
        lastUsed: "2026",
        verified: "Yes",
        source: "",
        reviewNotes: "",
      },
      score: 20,
    },
    {
      skill: {
        skillId: "b",
        skill: "Weak",
        category: "frontend",
        lastUsed: "",
        verified: "Yes",
        source: "",
        reviewNotes: "",
      },
      score: 1,
    },
    {
      skill: {
        skillId: "c",
        skill: "Node",
        category: "backend",
        lastUsed: "2025",
        verified: "Yes",
        source: "",
        reviewNotes: "",
      },
      score: 8,
    },
  ]);
  assert.ok(selected.includes("a"));
  assert.ok(selected.includes("c"));
  assert.ok(!selected.includes("b"));
});

test("ensureBaselineSkillIds keeps approved skills that match the core baseline list", () => {
  const skills: SkillRow[] = [
    {
      skillId: "lang1",
      skill: "TypeScript",
      category: "Core Languages",
      lastUsed: "",
      verified: "Yes",
      source: "",
      reviewNotes: "",
    },
    {
      skillId: "fe1",
      skill: "React",
      category: "Frontend & Design Systems",
      lastUsed: "",
      verified: "Yes",
      source: "",
      reviewNotes: "",
    },
    {
      skillId: "fe-extra",
      skill: "Svelte",
      category: "Frontend",
      lastUsed: "",
      verified: "Yes",
      source: "",
      reviewNotes: "",
    },
    {
      skillId: "be1",
      skill: "Node",
      category: "Backend",
      lastUsed: "",
      verified: "Yes",
      source: "",
      reviewNotes: "",
    },
  ];
  // Only baseline-named Languages/Frontend skills are forced in (not every frontend row).
  assert.deepEqual(ensureBaselineSkillIds([], skills), ["lang1", "fe1"]);
  assert.deepEqual(ensureBaselineSkillIds(["be1"], skills), ["be1", "lang1", "fe1"]);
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

test("SCC{number} matches numbered independent-project employer IDs", () => {
  const employment = [
    {
      employerId: "SCC1",
      company: "Side project",
      originalTitle: "Builder",
      start: "",
      end: "",
      location: "",
      employmentType: "",
      source: "",
      status: "Approved",
      documentation: "",
      reviewNotes: "",
    },
    {
      employerId: "SCC12",
      company: "Another project",
      originalTitle: "Builder",
      start: "",
      end: "",
      location: "",
      employmentType: "",
      source: "",
      status: "Approved",
      documentation: "",
      reviewNotes: "",
    },
    {
      employerId: "SCC",
      company: "Bare SCC",
      originalTitle: "Builder",
      start: "",
      end: "",
      location: "",
      employmentType: "",
      source: "",
      status: "Approved",
      documentation: "",
      reviewNotes: "",
    },
    {
      employerId: "SC23",
      company: "Shared Creatives",
      originalTitle: "Engineer",
      start: "",
      end: "",
      location: "",
      employmentType: "",
      source: "",
      status: "Approved",
      documentation: "",
      reviewNotes: "",
    },
  ];
  const numberedOnly = findEmployersForAliases(employment, ["SCC{number}"]);
  assert.deepEqual(
    numberedOnly.map((row) => row.employerId),
    ["SCC1", "SCC12"],
  );
  const independentSlot = findEmployersForAliases(employment, ["SCC", "SCC{number}"]);
  assert.deepEqual(
    independentSlot.map((row) => row.employerId),
    ["SCC1", "SCC12", "SCC"],
  );
});
