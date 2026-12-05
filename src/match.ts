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
import { lintWritingFields } from "./writing-lint.js";

/** Tokens that must not be treated as interchangeable. */
const DISTINCT_TECH = [
  ["java", "javascript"],
  ["javascript", "java"],
  ["react", "react native"],
  ["react native", "react"],
] as const;

const STOPWORDS = new Set([
  "with",
  "that",
  "this",
  "from",
  "have",
  "will",
  "your",
  "their",
  "about",
  "into",
  "over",
  "under",
  "than",
  "then",
  "also",
  "such",
  "using",
  "work",
  "team",
  "role",
  "years",
  "year",
  "experience",
  "ability",
  "strong",
  "must",
  "plus",
  "able",
  "including",
  "across",
  "within",
  "other",
  "and",
  "the",
  "for",
  "our",
  "you",
  "are",
  "job",
  "description",
]);

export interface MatchInput {
  requiredText: string;
  preferredText: string;
  /** Full scraped posting text; used when required/preferred are thin and for extra keyword hits. */
  jobDescription?: string;
  advertisedTitle: string;
}

export interface RankedBullet {
  bullet: BulletRow;
  score: number;
  matchedRequired: string[];
  matchedPreferred: string[];
  matchedDescription: string[];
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
  jdKeywords: string[];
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

function significantTokens(text: string): string[] {
  return [...new Set(tokenize(text).filter((token) => token.length >= 3 && !STOPWORDS.has(token)))];
}

function expandKeywordTerms(keyword: KeywordRow): string[] {
  const terms = [keyword.primaryKeyword, ...keyword.alternateTerminology.split(/[,;/|]/)];
  return terms.map(normalize).filter(Boolean);
}

/** Keyword bank is vocabulary for matching; only exclude explicitly rejected rows. */
function keywordUsableForMatching(keyword: KeywordRow): boolean {
  const status = normalize(keyword.status);
  if (!status) return true;
  if (["not approved", "rejected", "do not use", "blocked"].includes(status)) return false;
  return true;
}

/**
 * True when needle appears in haystack as a whole term/phrase,
 * without treating distinct technologies as equivalent.
 */
export function termMatches(haystack: string, needle: string): boolean {
  const h = normalize(haystack);
  const n = normalize(needle);
  if (!n || !h) return false;

  if (n === "java") {
    return /(?:^|[^a-z0-9])java(?:[^a-z0-9]|$)/.test(h);
  }
  if (n === "javascript" || n === "js") {
    return /\bjavascript\b/.test(h) || /(?:^|[^a-z0-9])js(?:[^a-z0-9]|$)/.test(h);
  }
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

function corpusForMatch(input: MatchInput): {
  required: string;
  preferred: string;
  description: string;
  full: string;
} {
  const description = input.jobDescription?.trim() ?? "";
  const required = input.requiredText.trim() || description;
  const preferred = input.preferredText.trim();
  const full = [input.requiredText, input.preferredText, description].filter((part) => part.trim()).join("\n");
  return { required, preferred, description, full };
}

/** Keywords from the bank that appear in the job description corpus. */
export function extractJdKeywords(fullJd: string, keywords: KeywordRow[]): string[] {
  const found: string[] = [];
  for (const keyword of keywords) {
    if (!keywordUsableForMatching(keyword)) continue;
    for (const term of expandKeywordTerms(keyword)) {
      if (!termMatches(fullJd, term)) continue;
      const label = keyword.primaryKeyword || term;
      if (!found.some((item) => normalize(item) === normalize(label))) found.push(label);
      break;
    }
  }
  return found;
}

export function scoreBullet(
  bullet: BulletRow,
  requiredText: string,
  preferredText: string,
  descriptionText: string,
  mappings: BulletKeywordRow[],
  keywords: KeywordRow[],
): RankedBullet {
  const text = bulletKeywordText(bullet, mappings, keywords);
  const matchedRequired: string[] = [];
  const matchedPreferred: string[] = [];
  const matchedDescription: string[] = [];
  let score = 0;

  for (const keyword of keywords) {
    if (!keywordUsableForMatching(keyword)) continue;
    for (const term of expandKeywordTerms(keyword)) {
      if (!termMatches(text, term)) continue;

      if (termMatches(requiredText, term) && !matchedRequired.includes(term)) {
        matchedRequired.push(term);
        score += 10;
        continue;
      }
      if (termMatches(preferredText, term) && !matchedPreferred.includes(term)) {
        matchedPreferred.push(term);
        score += 4;
        continue;
      }
      if (
        descriptionText &&
        termMatches(descriptionText, term) &&
        !matchedRequired.includes(term) &&
        !matchedPreferred.includes(term) &&
        !matchedDescription.includes(term)
      ) {
        matchedDescription.push(term);
        score += 3;
      }
    }
  }

  // Direct overlap with significant JD tokens even when the keyword bank is sparse.
  const jdTokens = [
    ...significantTokens(requiredText).map((token) => ({ token, weight: 2 })),
    ...significantTokens(preferredText).map((token) => ({ token, weight: 1 })),
    ...significantTokens(descriptionText).map((token) => ({ token, weight: 1 })),
  ];
  const seenDirect = new Set<string>([...matchedRequired, ...matchedPreferred, ...matchedDescription].map(normalize));
  let directHits = 0;
  for (const { token, weight } of jdTokens) {
    if (seenDirect.has(token)) continue;
    if (!termMatches(text, token)) continue;
    seenDirect.add(token);
    matchedDescription.push(token);
    score += weight;
    directHits += 1;
    if (directHits >= 8) break;
  }

  if (/\b(led|owned|architected|mentored)\b/i.test(bullet.existingBullet)) score += 3;
  if (/\b(built|implemented|designed|shipped|launched)\b/i.test(bullet.existingBullet)) score += 2;
  if (bullet.metricsOutcomes.trim()) score += 2;

  return { bullet, score, matchedRequired, matchedPreferred, matchedDescription };
}

function coverageTerms(candidate: RankedBullet): string[] {
  return [...candidate.matchedRequired, ...candidate.matchedPreferred, ...candidate.matchedDescription].map(normalize);
}

/**
 * Pick up to `count` bullets: prefer score, then new keyword coverage for variety.
 */
export function selectDistinctBullets(ranked: RankedBullet[], count: number): BulletRow[] {
  const selected: RankedBullet[] = [];
  const seenIds = new Set<string>();
  const seenWording = new Set<string>();
  const covered = new Set<string>();
  const remaining = [...ranked].sort(
    (a, b) => b.score - a.score || a.bullet.bulletId.localeCompare(b.bullet.bulletId),
  );

  while (selected.length < count && remaining.length) {
    let bestIndex = 0;
    let bestGain = -1;
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index]!;
      const id = candidate.bullet.bulletId;
      const wording = normalize(candidate.bullet.existingBullet);
      if (seenIds.has(id) || seenWording.has(wording)) continue;
      const terms = coverageTerms(candidate);
      const novel = terms.filter((term) => !covered.has(term)).length;
      const gain = candidate.score * 10 + novel * 5;
      if (gain > bestGain) {
        bestGain = gain;
        bestIndex = index;
      }
    }

    const chosen = remaining.splice(bestIndex, 1)[0];
    if (!chosen) break;
    const wording = normalize(chosen.bullet.existingBullet);
    if (seenIds.has(chosen.bullet.bulletId) || seenWording.has(wording)) continue;
    seenIds.add(chosen.bullet.bulletId);
    seenWording.add(wording);
    for (const term of coverageTerms(chosen)) covered.add(term);
    selected.push(chosen);
  }

  return selected.map((row) => row.bullet);
}

/** Match template slots to employment rows by exact employer ID only.
 * Short codes like ST/IT must not substring-match company names ("Straight", "United"). */
export function findEmployersForAliases(
  employment: EmploymentRow[],
  aliases: readonly string[],
): EmploymentRow[] {
  const aliasSet = new Set(aliases.map(normalize));
  return employment.filter((row) => aliasSet.has(normalize(row.employerId)));
}

function scoreTextAgainstJd(text: string, required: string, preferred: string, full: string, keywords: KeywordRow[]): number {
  let score = 0;
  for (const keyword of keywords) {
    if (!keywordUsableForMatching(keyword)) continue;
    for (const term of expandKeywordTerms(keyword)) {
      if (!termMatches(text, term)) continue;
      if (termMatches(required, term)) score += 10;
      else if (termMatches(preferred, term)) score += 4;
      else if (termMatches(full, term)) score += 3;
    }
  }
  for (const token of significantTokens(full).slice(0, 40)) {
    if (termMatches(text, token)) score += 1;
  }
  return score;
}

export function findKeywordsWithoutEvidence(
  requiredText: string,
  preferredText: string,
  descriptionText: string,
  library: ContentLibrary,
): { withoutEvidence: string[]; unrecognized: string[] } {
  const jd = `${requiredText}\n${preferredText}\n${descriptionText}`;
  const withoutEvidence: string[] = [];
  const bankTerms = new Set<string>();

  for (const keyword of library.keywords) {
    if (!keywordUsableForMatching(keyword)) continue;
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
  for (const token of significantTokens(jd)) {
    if (token.length < 4) continue;
    let found = false;
    for (const term of bankTerms) {
      if (termMatches(term, token) || termMatches(token, term)) {
        found = true;
        break;
      }
    }
    if (!found && !unrecognized.includes(token)) unrecognized.push(token);
  }

  return { withoutEvidence: [...new Set(withoutEvidence)], unrecognized };
}

export function buildMatch(library: ContentLibrary, input: MatchInput): MatchResult {
  const warnings: string[] = [];
  const blockers: string[] = [];
  const { required, preferred, description, full } = corpusForMatch(input);
  const jdKeywords = extractJdKeywords(full || required, library.keywords);

  if (!full.trim()) {
    warnings.push("No job description or qualifications text provided. Matching cannot rank bullets by keywords.");
  } else if (jdKeywords.length) {
    warnings.push(`Job-description keywords considered: ${jdKeywords.slice(0, 15).join(", ")}${jdKeywords.length > 15 ? "…" : ""}.`);
  }

  const approvedTitles = library.jobTitles.filter((row) => isApproved(row.approved));
  const scoredTitles = approvedTitles
    .map((title) => ({
      title,
      score:
        (normalize(title.jobTitle) === normalize(input.advertisedTitle) ? 100 : 0) +
        scoreTextAgainstJd(title.jobTitle, required, preferred, full, library.keywords),
    }))
    .sort((a, b) => b.score - a.score || a.title.id.localeCompare(b.title.id));
  const selectedTitle = scoredTitles[0]?.title;
  if (selectedTitle && normalize(selectedTitle.jobTitle) !== normalize(input.advertisedTitle) && input.advertisedTitle.trim()) {
    warnings.push(
      `Suggested headline “${selectedTitle.jobTitle}” from keyword fit (advertised title was “${input.advertisedTitle}”).`,
    );
  }
  if (approvedTitles.length === 0) {
    blockers.push(
      `No approved job titles are available (${library.jobTitles.length} in library). Set Approved to Yes or Approved, then reload.`,
    );
  }

  const approvedSummaries = library.summaries.filter((row) => isApproved(row.status));
  const scoredSummaries = approvedSummaries
    .map((summary) => ({
      summary,
      score: scoreTextAgainstJd(
        `${summary.focus} ${summary.summary}`,
        required,
        preferred,
        full,
        library.keywords,
      ),
    }))
    .sort((a, b) => b.score - a.score || a.summary.summaryId.localeCompare(b.summary.summaryId));
  const selectedSummary = scoredSummaries[0]?.summary;
  if (!selectedSummary) {
    warnings.push("No approved professional summary is available. Leave the summary unresolved until wording is approved.");
  } else if ((scoredSummaries[0]?.score ?? 0) === 0) {
    warnings.push("No summary strongly matched the job keywords; using the first approved summary.");
  }

  const approvedSkills = library.skills.filter((row) => isApproved(row.verified));
  const scoredSkills = approvedSkills
    .map((skill) => ({
      skill,
      score: scoreTextAgainstJd(skill.skill, required, preferred, full, library.keywords),
    }))
    .sort((a, b) => b.score - a.score || a.skill.skillId.localeCompare(b.skill.skillId));
  const matchedSkills = scoredSkills.filter((row) => row.score > 0).map((row) => row.skill.skillId);
  const selectedSkillIds = matchedSkills.length ? matchedSkills : [];
  if (approvedSkills.length && !selectedSkillIds.length) {
    warnings.push("No approved skills matched job-description keywords; select skills manually.");
  }

  const { withoutEvidence, unrecognized } = findKeywordsWithoutEvidence(
    required,
    preferred,
    description,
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

  const approvedBulletTotal = library.bullets.filter((bullet) => isApproved(bullet.status)).length;
  if (library.bullets.length > 0 && approvedBulletTotal === 0) {
    warnings.push(
      `0 of ${library.bullets.length} bullets are approved. Source-supported / Review rows stay blocked until Status is Yes or Approved.`,
    );
  }

  const employers: EmployerSelection[] = EMPLOYER_PLACEHOLDERS.map((slot) => {
    const employersForSlot = findEmployersForAliases(library.employment, slot.employerAliases);
    const employerIds = employersForSlot.map((row) => row.employerId);
    const idSet = new Set(employerIds.map(normalize));
    const slotBulletTotal = library.bullets.filter((bullet) => idSet.has(normalize(bullet.employerId))).length;
    // Rank every slot bullet for the dropdown; only auto-select approved ones.
    const ranked = library.bullets
      .filter((bullet) => idSet.has(normalize(bullet.employerId)))
      .map((bullet) =>
        scoreBullet(
          bullet,
          required,
          preferred,
          description || full,
          library.bulletKeywords,
          library.keywords,
        ),
      )
      .sort((a, b) => {
        const aOk = isApproved(a.bullet.status) ? 1 : 0;
        const bOk = isApproved(b.bullet.status) ? 1 : 0;
        return bOk - aOk || b.score - a.score || a.bullet.bulletId.localeCompare(b.bullet.bulletId);
      });
    const selectedBullets = selectDistinctBullets(
      ranked.filter((row) => isApproved(row.bullet.status)),
      3,
    );
    let gap: string | undefined;
    if (employersForSlot.length === 0) {
      gap = `No employment rows matched aliases for ${slot.label}.`;
      warnings.push(gap);
      blockers.push(`${slot.label} needs 3 distinct approved bullets; found 0.`);
    } else if (selectedBullets.length < 3) {
      gap = `${slot.label} needs 3 distinct approved bullets; found ${selectedBullets.length} approved of ${slotBulletTotal} total. Set Status to Yes or Approved.`;
      blockers.push(gap);
    } else if (ranked[0] && ranked[0].score === 0) {
      warnings.push(
        `${slot.label}: no keyword overlap with the job description; bullets were chosen without JD signal.`,
      );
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

  const proseFields: { label: string; text: string }[] = [];
  if (selectedSummary?.summary) {
    proseFields.push({ label: "Summary", text: selectedSummary.summary });
  }
  for (const employer of employers) {
    employer.selectedBullets.forEach((bullet, index) => {
      proseFields.push({
        label: `${employer.label} bullet ${index + 1}`,
        text: bullet.existingBullet,
      });
    });
  }
  warnings.push(...lintWritingFields(proseFields));

  return {
    approvedTitles,
    selectedTitle,
    approvedSummaries,
    selectedSummary,
    approvedSkills,
    selectedSkillIds,
    employers,
    jdKeywords,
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

  const proseFields: { label: string; text: string }[] = [];
  if (selection.summaryId) {
    const summary = library.summaries.find((row) => row.summaryId === selection.summaryId);
    if (summary?.summary) proseFields.push({ label: "Summary", text: summary.summary });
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
    ids.forEach((id, index) => {
      const bullet = library.bullets.find((row) => row.bulletId === id);
      if (!bullet || !isApproved(bullet.status)) {
        blockers.push(`Bullet ${id} is not approved.`);
        return;
      }
      if (allowedIds.size > 0 && !allowedIds.has(normalize(bullet.employerId))) {
        blockers.push(`Bullet ${id} does not belong to ${slot.label}.`);
        return;
      }
      const wording = normalize(bullet.existingBullet);
      if (wordings.has(wording)) blockers.push(`${slot.label} repeats the same accomplishment wording.`);
      wordings.add(wording);
      proseFields.push({
        label: `${slot.label} bullet ${index + 1}`,
        text: bullet.existingBullet,
      });
    });
  }

  warnings.push(...lintWritingFields(proseFields));

  return { blockers, warnings };
}
