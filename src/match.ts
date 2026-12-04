import { isApproved } from "./approval.js";
import type {
  BulletKeywordRow,
  BulletRow,
  ContentLibrary,
  EmploymentRow,
  JobTitleRow,
  KeywordRow,
  SkillRow,
  SummaryRow,
} from "./library-types.js";
import { EMPLOYER_PLACEHOLDERS } from "./library-types.js";

/** Tokens that must not be treated as interchangeable. */
const DISTINCT_TECH = [
  ["java", "javascript"],
  ["javascript", "java"],
  ["react", "react native"],
  ["react native", "react"],
] as const;

export interface MatchInput {
  requiredText: string;
  preferredText: string;
  advertisedTitle: string;
}

export interface RankedBullet {
  bullet: BulletRow;
  score: number;
  matchedRequired: string[];
  matchedPreferred: string[];
}

export interface EmployerSelection {
  placeholder: string;
  label: string;
  employerIds: string[];
  employers: EmploymentRow[];
  selectedBullets: BulletRow[];
  candidates: RankedBullet[];
  gap: string | undefined;
}

export interface MatchResult {
  approvedTitles: JobTitleRow[];
  selectedTitle: JobTitleRow | undefined;
  approvedSummaries: SummaryRow[];
  selectedSummary: SummaryRow | undefined;
  approvedSkills: SkillRow[];
  selectedSkillIds: string[];
  employers: EmployerSelection[];
  keywordsWithoutEvidence: string[];
  unrecognizedTerms: string[];
  warnings: string[];
  blockers: string[];
  canGenerate: boolean;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function tokenize(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9+#./-]+/)
    .filter((token) => token.length > 1);
}

function expandKeywordTerms(keyword: KeywordRow): string[] {
  const terms = [keyword.primaryKeyword, ...keyword.alternateTerminology.split(/[,;/|]/)];
  return terms.map(normalize).filter(Boolean);
}

/**
 * True when needle appears in haystack as a whole term/phrase,
 * without treating distinct technologies as equivalent.
 */
export function termMatches(haystack: string, needle: string): boolean {
  const h = normalize(haystack);
  const n = normalize(needle);
  if (!n || !h) return false;

  // Java must not match inside JavaScript.
  if (n === "java") {
    return /(?:^|[^a-z0-9])java(?:[^a-z0-9]|$)/.test(h);
  }
  if (n === "javascript" || n === "js") {
    return /\bjavascript\b/.test(h) || /(?:^|[^a-z0-9])js(?:[^a-z0-9]|$)/.test(h);
  }
  // React must not match solely because React Native is present.
  if (n === "react native") {
    return h.includes("react native");
  }
  if (n === "react") {
    const withoutNative = h.replaceAll("react native", " ");
    return /(?:^|[^a-z0-9])react(?:[^a-z0-9]|$)/.test(withoutNative);
  }

  if (n.includes(" ")) {
    return h.includes(n);
  }
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(n)}(?:[^a-z0-9]|$)`);
  return pattern.test(h);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Java must not match JavaScript and vice versa. */
export function keywordsConflict(a: string, b: string): boolean {
  const left = normalize(a);
  const right = normalize(b);
  for (const [from, to] of DISTINCT_TECH) {
    if ((left === from && right === to) || (left === to && right === from)) return true;
  }
  return false;
}

function bulletKeywordText(
  bullet: BulletRow,
  mappings: BulletKeywordRow[],
  keywords: KeywordRow[],
): string {
  const mapped = mappings
    .filter((row) => row.bulletId === bullet.bulletId && isApproved(row.mappingStatus))
    .flatMap((row) => {
      const keyword = keywords.find((item) => item.id === row.keywordId);
      return [row.keyword, keyword?.primaryKeyword, keyword?.alternateTerminology].filter(Boolean);
    });
  return [bullet.existingBullet, bullet.metricsOutcomes, ...mapped].join(" ");
}

function scoreBullet(
  bullet: BulletRow,
  requiredText: string,
  preferredText: string,
  mappings: BulletKeywordRow[],
  keywords: KeywordRow[],
): RankedBullet {
  const text = bulletKeywordText(bullet, mappings, keywords);
  const matchedRequired: string[] = [];
  const matchedPreferred: string[] = [];
  let score = 0;

  for (const keyword of keywords) {
    if (!isApproved(keyword.status) && keyword.status.trim() !== "") {
      // usage rules that are not approved still inform vocabulary when Status allows matching
    }
    for (const term of expandKeywordTerms(keyword)) {
      if (!termMatches(requiredText, term)) continue;
      if (!termMatches(text, term)) continue;
      if (!matchedRequired.includes(term)) {
        matchedRequired.push(term);
        score += 10;
      }
    }
    for (const term of expandKeywordTerms(keyword)) {
      if (!termMatches(preferredText, term)) continue;
      if (!termMatches(text, term)) continue;
      if (!matchedPreferred.includes(term)) {
        matchedPreferred.push(term);
        score += 4;
      }
    }
  }

  // Personal contribution / scope / seniority heuristics from wording
  if (/\b(led|owned|architected|mentored|spearheaded)\b/i.test(bullet.existingBullet)) score += 3;
  if (/\b(built|implemented|designed|shipped|launched)\b/i.test(bullet.existingBullet)) score += 2;
  if (bullet.metricsOutcomes.trim()) score += 2;

  return { bullet, score, matchedRequired, matchedPreferred };
}

function selectDistinctBullets(ranked: RankedBullet[], count: number): BulletRow[] {
  const selected: BulletRow[] = [];
  const seenIds = new Set<string>();
  const seenWording = new Set<string>();

  for (const candidate of ranked) {
    const id = candidate.bullet.bulletId;
    const wording = normalize(candidate.bullet.existingBullet);
    if (seenIds.has(id) || seenWording.has(wording)) continue;
    seenIds.add(id);
    seenWording.add(wording);
    selected.push(candidate.bullet);
    if (selected.length === count) break;
  }
  return selected;
}

function findEmployersForAliases(employment: EmploymentRow[], aliases: readonly string[]): EmploymentRow[] {
  const aliasSet = new Set(aliases.map(normalize));
  return employment.filter((row) => {
    const id = normalize(row.employerId);
    const company = normalize(row.company);
    return aliasSet.has(id) || [...aliasSet].some((alias) => company.includes(alias) || id.includes(alias));
  });
}

export function findKeywordsWithoutEvidence(
  requiredText: string,
  preferredText: string,
  library: ContentLibrary,
): { withoutEvidence: string[]; unrecognized: string[] } {
  const jd = `${requiredText}\n${preferredText}`;
  const withoutEvidence: string[] = [];
  const bankTerms = new Set<string>();

  for (const keyword of library.keywords) {
    for (const term of expandKeywordTerms(keyword)) {
      bankTerms.add(term);
      if (!termMatches(jd, term)) continue;
      const hasApprovedBullet = library.bullets.some((bullet) => {
        if (!isApproved(bullet.status)) return false;
        return termMatches(bulletKeywordText(bullet, library.bulletKeywords, library.keywords), term);
      });
      const hasApprovedSkill = library.skills.some(
        (skill) => isApproved(skill.verified) && termMatches(skill.skill, term),
      );
      if (!hasApprovedBullet && !hasApprovedSkill) {
        withoutEvidence.push(keyword.primaryKeyword || term);
      }
    }
  }

  const unrecognized: string[] = [];
  for (const token of tokenize(`${requiredText} ${preferredText}`)) {
    if (token.length < 4) continue;
    let found = false;
    for (const term of bankTerms) {
      if (termMatches(term, token) || termMatches(token, term)) {
        found = true;
        break;
      }
    }
    // Skip common English filler
    if (
      /^(with|that|this|from|have|will|your|their|about|into|over|under|than|then|also|such|using|work|team|role|years?|experience|ability|strong)$/.test(
        token,
      )
    ) {
      continue;
    }
    if (!found && !unrecognized.includes(token)) unrecognized.push(token);
  }

  return { withoutEvidence: [...new Set(withoutEvidence)], unrecognized };
}

export function buildMatch(library: ContentLibrary, input: MatchInput): MatchResult {
  const warnings: string[] = [];
  const blockers: string[] = [];

  const approvedTitles = library.jobTitles.filter((row) => isApproved(row.approved));
  const titleMatch = approvedTitles.find((row) => normalize(row.jobTitle) === normalize(input.advertisedTitle));
  const selectedTitle = titleMatch ?? approvedTitles[0];
  if (!titleMatch && input.advertisedTitle.trim()) {
    warnings.push(
      `Advertised title “${input.advertisedTitle}” is not an approved headline. Choose an approved title before saving.`,
    );
  }
  if (approvedTitles.length === 0) {
    blockers.push("No approved job titles are available.");
  }

  const approvedSummaries = library.summaries.filter((row) => isApproved(row.status));
  const selectedSummary = approvedSummaries[0];
  if (!selectedSummary) {
    warnings.push("No approved professional summary is available. Leave the summary unresolved until wording is approved.");
  }

  const approvedSkills = library.skills.filter((row) => isApproved(row.verified));
  const selectedSkillIds = approvedSkills.map((skill) => skill.skillId);

  const { withoutEvidence, unrecognized } = findKeywordsWithoutEvidence(
    input.requiredText,
    input.preferredText,
    library,
  );
  if (withoutEvidence.length) {
    warnings.push(`Keywords recognized without approved evidence: ${withoutEvidence.join(", ")}.`);
  }
  if (unrecognized.length) {
    warnings.push(
      `Qualifications absent from the keyword bank need human review: ${unrecognized.slice(0, 20).join(", ")}${unrecognized.length > 20 ? "…" : ""}.`,
    );
  }

  for (const row of library.employment) {
    if (!row.start.trim() || !row.end.trim()) {
      warnings.push(`Employment “${row.company}” (${row.employerId}) has unresolved dates.`);
    }
  }

  const employers: EmployerSelection[] = EMPLOYER_PLACEHOLDERS.map((slot) => {
    const employersForSlot = findEmployersForAliases(library.employment, slot.employerAliases);
    const employerIds = employersForSlot.map((row) => row.employerId);
    const idSet = new Set(employerIds.map(normalize));
    const approvedBullets = library.bullets.filter(
      (bullet) => isApproved(bullet.status) && idSet.has(normalize(bullet.employerId)),
    );
    const ranked = approvedBullets
      .map((bullet) =>
        scoreBullet(bullet, input.requiredText, input.preferredText, library.bulletKeywords, library.keywords),
      )
      .sort((a, b) => b.score - a.score || a.bullet.bulletId.localeCompare(b.bullet.bulletId));
    const selectedBullets = selectDistinctBullets(ranked, 3);
    let gap: string | undefined;
    if (employersForSlot.length === 0) {
      gap = `No employment rows matched aliases for ${slot.label}.`;
      warnings.push(gap);
      blockers.push(`${slot.label} needs 3 distinct approved bullets; found 0.`);
    } else if (selectedBullets.length < 3) {
      gap = `${slot.label} needs 3 distinct approved bullets; found ${selectedBullets.length}.`;
      blockers.push(gap);
    }
    return {
      placeholder: slot.placeholder,
      label: slot.label,
      employerIds,
      employers: employersForSlot,
      selectedBullets,
      candidates: ranked,
      gap,
    };
  });

  const canGenerate = blockers.length === 0 && Boolean(selectedTitle);

  return {
    approvedTitles,
    selectedTitle,
    approvedSummaries,
    selectedSummary,
    approvedSkills,
    selectedSkillIds,
    employers,
    keywordsWithoutEvidence: withoutEvidence,
    unrecognizedTerms: unrecognized,
    warnings,
    blockers,
    canGenerate,
  };
}

/** Re-validate a user-adjusted selection before save. */
export function validateSelection(
  library: ContentLibrary,
  selection: {
    titleId: string | undefined;
    summaryId: string | undefined;
    skillIds: string[];
    bulletsByPlaceholder: Record<string, string[]>;
  },
): { blockers: string[]; warnings: string[] } {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const title = library.jobTitles.find((row) => row.id === selection.titleId);
  if (!title || !isApproved(title.approved)) {
    blockers.push("Select an approved job title headline.");
  }

  if (selection.summaryId) {
    const summary = library.summaries.find((row) => row.summaryId === selection.summaryId);
    if (!summary || !isApproved(summary.status)) {
      blockers.push("Selected summary is not approved.");
    }
  } else {
    warnings.push("No professional summary selected.");
  }

  for (const skillId of selection.skillIds) {
    const skill = library.skills.find((row) => row.skillId === skillId);
    if (!skill || !isApproved(skill.verified)) {
      blockers.push(`Skill ${skillId} is not approved.`);
    }
  }

  for (const slot of EMPLOYER_PLACEHOLDERS) {
    const ids = selection.bulletsByPlaceholder[slot.placeholder] ?? [];
    if (ids.length !== 3) {
      blockers.push(`${slot.label} must have exactly 3 bullets.`);
      continue;
    }
    if (new Set(ids).size !== 3) {
      blockers.push(`${slot.label} has duplicate bullet IDs.`);
      continue;
    }
    const allowedEmployers = findEmployersForAliases(library.employment, slot.employerAliases);
    const allowedIds = new Set(allowedEmployers.map((row) => normalize(row.employerId)));
    const wordings = new Set<string>();
    for (const id of ids) {
      const bullet = library.bullets.find((row) => row.bulletId === id);
      if (!bullet || !isApproved(bullet.status)) {
        blockers.push(`Bullet ${id} is not approved.`);
        continue;
      }
      if (allowedIds.size > 0 && !allowedIds.has(normalize(bullet.employerId))) {
        blockers.push(`Bullet ${id} does not belong to ${slot.label}.`);
        continue;
      }
      const wording = normalize(bullet.existingBullet);
      if (wordings.has(wording)) blockers.push(`${slot.label} repeats the same accomplishment wording.`);
      wordings.add(wording);
    }
  }

  return { blockers, warnings };
}
