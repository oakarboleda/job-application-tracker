import { copyDocToFolder, renameDriveFile } from "./drive.js";
import { RESUME_SCOPES, googleFetch } from "./google-auth.js";
import type { ContentLibrary, SkillPlaceholder } from "./library-types.js";
import {
  AMBIGUOUS_PLACEHOLDERS,
  BASELINE_SKILLS_BY_PLACEHOLDER,
  EMPLOYER_PLACEHOLDERS,
  KEYWORD_PLACEHOLDERS,
  mergeSkillsWithoutDuplicates,
  SKILLS_COMBINED_PLACEHOLDERS,
  SKILL_PLACEHOLDERS,
  skillPlaceholderForCategory,
} from "./library-types.js";
import { appendResumeHistory } from "./sheets.js";
import {
  buildResumeDocumentName,
  chicagoDateParts,
  createGenerationId,
  formatVersionLabel,
  nextVersionSequence,
} from "./versioning.js";

const docsOrigin = "https://docs.googleapis.com";

export interface ResumeSelection {
  company: string;
  targetTitle: string;
  jobPostingUrl: string;
  titleText: string;
  summaryText: string;
  summaryId: string;
  skillIds: string[];
  /** Approved keyword-bank terms matched to the job description. */
  keywordsText: string;
  /** placeholder -> exactly 3 approved bullet texts */
  bulletsByPlaceholder: Record<string, string[]>;
  /** placeholder -> exactly 3 approved bullet IDs */
  bulletIdsByPlaceholder: Record<string, string[]>;
  destinationFolderId: string;
  generationId?: string;
  versionLabel?: string;
  documentId?: string;
  documentUrl?: string;
}

export interface GeneratedResume {
  generationId: string;
  versionLabel: string;
  documentId: string;
  documentUrl: string;
  historyLogged: boolean;
}

export class HistoryLogError extends Error {
  readonly generationId: string;
  readonly versionLabel: string;
  readonly documentId: string;
  readonly documentUrl: string;

  constructor(
    message: string,
    details: {
      generationId: string;
      versionLabel: string;
      documentId: string;
      documentUrl: string;
    },
  ) {
    super(message);
    this.name = "HistoryLogError";
    this.generationId = details.generationId;
    this.versionLabel = details.versionLabel;
    this.documentId = details.documentId;
    this.documentUrl = details.documentUrl;
  }
}

function skillsByPlaceholder(library: ContentLibrary, skillIds: string[]): Record<SkillPlaceholder, string> {
  const selected = library.skills.filter((skill) => skillIds.includes(skill.skillId));
  const buckets: Record<SkillPlaceholder, string[]> = {
    "{{SKILLS_LANGUAGES}}": [],
    "{{SKILLS_FRONTEND}}": [],
    "{{SKILLS_BACKEND}}": [],
    "{{SKILLS_DATA}}": [],
    "{{SKILLS_QUALITY}}": [],
  };

  for (const skill of selected) {
    buckets[skillPlaceholderForCategory(skill.category)].push(skill.skill);
  }

  const result = {} as Record<SkillPlaceholder, string>;
  for (const placeholder of SKILL_PLACEHOLDERS) {
    const baseline = BASELINE_SKILLS_BY_PLACEHOLDER[placeholder] ?? [];
    const merged = mergeSkillsWithoutDuplicates(baseline, buckets[placeholder]);
    result[placeholder] = merged.join(", ");
  }
  return result;
}

function allSelectedSkillsText(library: ContentLibrary, skillIds: string[]): string {
  return library.skills
    .filter((skill) => skillIds.includes(skill.skillId))
    .map((skill) => skill.skill)
    .filter(Boolean)
    .join(", ");
}

export function buildReplacements(library: ContentLibrary, selection: ResumeSelection): Map<string, string[]> {
  const map = new Map<string, string[]>();
  map.set("{{JOB_TITLE}}", [selection.titleText]);
  map.set("{{PROFESSIONAL_SUMMARY}}", [selection.summaryText || ""]);

  const skills = skillsByPlaceholder(library, selection.skillIds);
  for (const placeholder of SKILL_PLACEHOLDERS) {
    map.set(placeholder, [skills[placeholder]]);
  }
  const combinedSkills = allSelectedSkillsText(library, selection.skillIds);
  for (const placeholder of SKILLS_COMBINED_PLACEHOLDERS) {
    map.set(placeholder, [combinedSkills]);
  }
  for (const placeholder of KEYWORD_PLACEHOLDERS) {
    map.set(placeholder, [selection.keywordsText || ""]);
  }

  for (const slot of EMPLOYER_PLACEHOLDERS) {
    const bullets = selection.bulletsByPlaceholder[slot.placeholder] ?? [];
    if (bullets.length !== 3) {
      throw new Error(`${slot.label} must supply exactly 3 distinct bullets for template population.`);
    }
    map.set(slot.placeholder, bullets);
  }

  return map;
}

interface TextRunLocation {
  startIndex: number;
  endIndex: number;
  text: string;
}

/** Walk body paragraphs and nested table cells in document order. */
function walkStructuralContent(
  content: unknown[],
  onParagraph: (elements: unknown[]) => void,
): void {
  for (const block of content) {
    if (!block || typeof block !== "object") continue;
    const paragraph = (block as { paragraph?: { elements?: unknown[] } }).paragraph;
    if (paragraph?.elements) onParagraph(paragraph.elements);

    const table = (block as { table?: { tableRows?: unknown[] } }).table;
    for (const row of table?.tableRows ?? []) {
      if (!row || typeof row !== "object") continue;
      for (const cell of (row as { tableCells?: unknown[] }).tableCells ?? []) {
        if (!cell || typeof cell !== "object") continue;
        const cellContent = (cell as { content?: unknown[] }).content;
        if (cellContent) walkStructuralContent(cellContent, onParagraph);
      }
    }
  }
}

function extractText(content: unknown[]): string {
  const parts: string[] = [];
  walkStructuralContent(content, (elements) => {
    for (const element of elements) {
      if (!element || typeof element !== "object") continue;
      const textRun = (element as { textRun?: { content?: string } }).textRun;
      if (textRun?.content) parts.push(textRun.content);
    }
  });
  return parts.join("");
}

function collectTextRuns(content: unknown[]): TextRunLocation[] {
  const runs: TextRunLocation[] = [];
  walkStructuralContent(content, (elements) => {
    for (const element of elements) {
      if (!element || typeof element !== "object") continue;
      const typed = element as {
        startIndex?: number;
        endIndex?: number;
        textRun?: { content?: string };
      };
      if (typed.textRun?.content != null && typed.startIndex != null && typed.endIndex != null) {
        runs.push({
          startIndex: typed.startIndex,
          endIndex: typed.endIndex,
          text: typed.textRun.content,
        });
      }
    }
  });
  return runs;
}

/** Normalize replacement text. Preserve newlines for multi-bullet EXP blocks. */
export function sanitizeReplacementText(value: string, options?: { allowNewlines?: boolean }): string {
  const normalized = value.replace(/\r\n/g, "\n");
  if (options?.allowNewlines) {
    return normalized
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .filter(Boolean)
      .join("\n");
  }
  return normalized.replace(/\n+/g, " ").replace(/[ \t]+/g, " ").trim();
}

type DocsWriteRequest = {
  deleteContentRange?: { range: { startIndex: number; endIndex: number; tabId?: string } };
  insertText?: { location: { index: number; tabId?: string }; text: string };
  replaceAllText?: {
    containsText: { text: string; matchCase: boolean };
    replaceText: string;
  };
};

type DocsTabContent = {
  tabId: string;
  content: unknown[];
};

type DocsDocumentPayload = {
  body?: { content?: unknown[] };
  tabs?: unknown[];
};

/** Flatten top-level and nested Docs tabs in UI order. */
export function flattenDocumentTabs(tabs: unknown[] | undefined): DocsTabContent[] {
  const out: DocsTabContent[] = [];
  const visit = (tab: unknown): void => {
    if (!tab || typeof tab !== "object") return;
    const typed = tab as {
      tabProperties?: { tabId?: string };
      documentTab?: { body?: { content?: unknown[] } };
      childTabs?: unknown[];
    };
    const tabId = typed.tabProperties?.tabId?.trim() ?? "";
    if (tabId) {
      out.push({
        tabId,
        content: typed.documentTab?.body?.content ?? [],
      });
    }
    for (const child of typed.childTabs ?? []) visit(child);
  };
  for (const tab of tabs ?? []) visit(tab);
  return out;
}

async function fetchDocumentTabs(documentId: string): Promise<DocsTabContent[]> {
  const doc = await googleFetch<DocsDocumentPayload>(
    RESUME_SCOPES,
    `${docsOrigin}/v1/documents/${encodeURIComponent(documentId)}?includeTabsContent=true`,
  );
  const tabs = flattenDocumentTabs(doc.tabs);
  if (tabs.length) return tabs;
  // Legacy single-body documents (no tabs field).
  return [{ tabId: "", content: doc.body?.content ?? [] }];
}

/**
 * Build Docs batchUpdate requests that preserve placeholder text styles.
 * Inserts the replacement immediately after the placeholder (so style comes from
 * the placeholder’s last character), then deletes the placeholder — never
 * delete-then-insert, which inherits style from the wrong neighbor.
 */
export function buildFormatPreservingReplacementRequests(
  jobs: ReadonlyArray<{ startIndex: number; endIndex: number; value: string; tabId?: string }>,
): DocsWriteRequest[] {
  const requests: DocsWriteRequest[] = [];
  const sorted = [...jobs].sort((a, b) => b.startIndex - a.startIndex || b.endIndex - a.endIndex);
  for (const job of sorted) {
    const text = sanitizeReplacementText(job.value);
    const tabId = job.tabId?.trim() ? job.tabId : undefined;
    if (text) {
      requests.push({
        insertText: {
          location: { index: job.endIndex, ...(tabId ? { tabId } : {}) },
          text,
        },
      });
    }
    requests.push({
      deleteContentRange: {
        range: {
          startIndex: job.startIndex,
          endIndex: job.endIndex,
          ...(tabId ? { tabId } : {}),
        },
      },
    });
  }
  return requests;
}

function findPlaceholderRanges(
  runs: TextRunLocation[],
  placeholder: string,
): { startIndex: number; endIndex: number }[] {
  const full = runs.map((run) => run.text).join("");
  const docIndexAt: number[] = [];
  for (const run of runs) {
    for (let i = 0; i < run.text.length; i += 1) {
      docIndexAt.push(run.startIndex + i);
    }
  }

  const ranges: { startIndex: number; endIndex: number }[] = [];
  let searchFrom = 0;
  while (true) {
    const found = full.indexOf(placeholder, searchFrom);
    if (found < 0) break;
    const start = docIndexAt[found];
    const endChar = docIndexAt[found + placeholder.length - 1];
    if (start == null || endChar == null) {
      throw new Error(`Could not map placeholder ${placeholder} to document indices.`);
    }
    ranges.push({ startIndex: start, endIndex: endChar + 1 });
    searchFrom = found + placeholder.length;
  }
  return ranges;
}

export function validateTemplateText(text: string): void {
  for (const placeholder of AMBIGUOUS_PLACEHOLDERS) {
    if (text.includes(placeholder)) {
      throw new Error(
        `Template uses ambiguous placeholder ${placeholder}. Separate it before generating resumes.`,
      );
    }
  }
}

export function countPlaceholderOccurrences(templateText: string, placeholder: string): number {
  let count = 0;
  let index = 0;
  while (true) {
    const found = templateText.indexOf(placeholder, index);
    if (found < 0) break;
    count += 1;
    index = found + placeholder.length;
  }
  return count;
}

/**
 * Map selected values onto placeholder occurrences.
 * - 1 value → reused for every occurrence
 * - N values + N occurrences → one distinct value each
 * - N values + 1 occurrence → join into one multi-line block (current master template)
 */
export function resolveReplacementValues(
  occurrenceCount: number,
  values: string[],
  placeholder: string,
): string[] {
  if (occurrenceCount <= 0) return [];
  const cleaned = values.map((value) => value.replace(/\r\n/g, "\n").trim()).filter(Boolean);
  if (cleaned.length === 0) return Array.from({ length: occurrenceCount }, () => "");
  if (cleaned.length === 1) {
    return Array.from({ length: occurrenceCount }, () => cleaned[0] ?? "");
  }
  if (occurrenceCount === 1) {
    return [cleaned.join("\n")];
  }
  if (occurrenceCount === cleaned.length) {
    if (new Set(cleaned).size !== cleaned.length) {
      throw new Error(`Replacements for ${placeholder} must be distinct.`);
    }
    return cleaned;
  }
  throw new Error(
    `Placeholder ${placeholder} appears ${occurrenceCount} time(s) but ${cleaned.length} replacement(s) were provided.`,
  );
}

/** Pure helper for tests: assign values to repeated identical placeholders. */
export function assignDistinctReplacements(
  templateText: string,
  placeholder: string,
  values: string[],
): string[] {
  validateTemplateText(templateText);
  return resolveReplacementValues(
    countPlaceholderOccurrences(templateText, placeholder),
    values,
    placeholder,
  );
}

async function readDocumentText(documentId: string): Promise<string> {
  const tabs = await fetchDocumentTabs(documentId);
  return tabs.map((tab) => extractText(tab.content)).join("\n");
}

async function applyReplacements(documentId: string, replacements: Map<string, string[]>): Promise<void> {
  const tabs = await fetchDocumentTabs(documentId);
  const templateText = tabs.map((tab) => extractText(tab.content)).join("\n");
  validateTemplateText(templateText);

  const uniformRequests: DocsWriteRequest[] = [];
  const jobs: { startIndex: number; endIndex: number; value: string; tabId?: string }[] = [];
  let foundSkillPlaceholder = false;
  let foundKeywordPlaceholder = false;
  // #region agent log
  const braceTokens = Array.from(templateText.matchAll(/\{\{[^}]+\}\}/g)).map((match) => match[0]);
  const skillKeywordWatch = new Set<string>([
    ...SKILL_PLACEHOLDERS,
    ...SKILLS_COMBINED_PLACEHOLDERS,
    ...KEYWORD_PLACEHOLDERS,
  ]);
  const rangeProbe: Record<string, { ranges: number; values: string[]; strategy: string }> = {};
  // #endregion

  for (const [placeholder, values] of Array.from(replacements.entries())) {
    if (!templateText.includes(placeholder)) {
      if (placeholder === "{{JOB_TITLE}}" || placeholder.startsWith("{{EXP_")) {
        throw new Error(
          `Template is missing required placeholder ${placeholder}. Seen tokens: ${Array.from(
            new Set(braceTokens),
          )
            .slice(0, 20)
            .join(", ") || "(none)"}.`,
        );
      }
      continue;
    }
    if (placeholder.startsWith("{{SKILLS") || placeholder === "{{TECHNICAL_SKILLS}}") {
      foundSkillPlaceholder = true;
    }
    if ((KEYWORD_PLACEHOLDERS as readonly string[]).includes(placeholder)) {
      foundKeywordPlaceholder = true;
    }

    const occurrenceCount = countPlaceholderOccurrences(templateText, placeholder);
    const resolved = resolveReplacementValues(occurrenceCount, values, placeholder);
    const allowNewlines = placeholder.startsWith("{{EXP_");
    const finalValues = resolved.map((value) =>
      sanitizeReplacementText(value, { allowNewlines }),
    );
    // One resolved string (title/summary/skills/keywords, or a single EXP bullet block):
    // replaceAllText hits every tab and survives split/styled runs.
    if (finalValues.length <= 1) {
      const replaceText = finalValues[0] ?? "";
      uniformRequests.push({
        replaceAllText: {
          containsText: { text: placeholder, matchCase: true },
          replaceText,
        },
      });
      // #region agent log
      if (skillKeywordWatch.has(placeholder) || allowNewlines) {
        rangeProbe[placeholder] = {
          ranges: occurrenceCount,
          values: [replaceText.slice(0, 120)],
          strategy: "replaceAllText",
        };
      }
      // #endregion
      continue;
    }

    let totalRanges = 0;
    for (const tab of tabs) {
      const runs = collectTextRuns(tab.content);
      const ranges = findPlaceholderRanges(runs, placeholder);
      totalRanges += ranges.length;
      if (ranges.length === 0) continue;
      const tabValues = resolveReplacementValues(ranges.length, values, placeholder).map((value) =>
        sanitizeReplacementText(value, { allowNewlines }),
      );
      ranges.forEach((range, index) => {
        jobs.push({
          ...range,
          value: tabValues[index] ?? "",
          tabId: tab.tabId || undefined,
        });
      });
    }
    // #region agent log
    if (skillKeywordWatch.has(placeholder) || allowNewlines) {
      rangeProbe[placeholder] = {
        ranges: totalRanges,
        values: finalValues.map((value) => value.slice(0, 120)),
        strategy: "indexed",
      };
    }
    // #endregion
    if (totalRanges === 0 && (placeholder === "{{JOB_TITLE}}" || placeholder.startsWith("{{EXP_"))) {
      throw new Error(`Template is missing required placeholder ${placeholder}.`);
    }
  }

  // #region agent log
  fetch("http://127.0.0.1:7825/ingest/a4c905f4-4001-430c-92e1-41bf3003d7cc", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "6eaaf0" },
    body: JSON.stringify({
      sessionId: "6eaaf0",
      runId: "pre-fix",
      hypothesisId: "H1_H4_TABS",
      location: "docs.ts:applyReplacements:probe",
      message: "template tokens vs skill/keyword range matches",
      data: {
        documentId,
        tabCount: tabs.length,
        tabIds: tabs.map((tab) => tab.tabId).slice(0, 8),
        braceTokens: Array.from(new Set(braceTokens)).slice(0, 40),
        braceTokenCount: braceTokens.length,
        hasSkillToken: /\{\{SKILLS(?:_[A-Z]+)?\}\}|\{\{TECHNICAL_SKILLS\}\}/.test(templateText),
        hasKeywordToken: /\{\{KEYWORDS\}\}|\{\{MATCHED_KEYWORDS\}\}/.test(templateText),
        foundSkillPlaceholder,
        foundKeywordPlaceholder,
        rangeProbe,
        uniformRequestCount: uniformRequests.length,
        indexedJobCount: jobs.length,
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion

  const hasSkillToken = /\{\{SKILLS(?:_[A-Z]+)?\}\}|\{\{TECHNICAL_SKILLS\}\}/.test(templateText);
  const hasKeywordToken = /\{\{KEYWORDS\}\}|\{\{MATCHED_KEYWORDS\}\}/.test(templateText);
  if (hasSkillToken && !foundSkillPlaceholder) {
    throw new Error(
      "Template has a skills placeholder, but none matched. Use {{SKILLS}}, {{TECHNICAL_SKILLS}}, or {{SKILLS_LANGUAGES}} / {{SKILLS_FRONTEND}} / {{SKILLS_BACKEND}} / {{SKILLS_DATA}} / {{SKILLS_QUALITY}}.",
    );
  }
  if (hasKeywordToken && !foundKeywordPlaceholder) {
    throw new Error(
      "Template has a keywords placeholder, but none matched. Use {{KEYWORDS}} or {{MATCHED_KEYWORDS}}.",
    );
  }

  const requests = [...uniformRequests, ...buildFormatPreservingReplacementRequests(jobs)];

  if (requests.length === 0) {
    throw new Error(
      `No template placeholders were replaced. Seen tokens: ${Array.from(new Set(braceTokens))
        .slice(0, 20)
        .join(", ") || "(none)"}.`,
    );
  }

  await googleFetch(RESUME_SCOPES, `${docsOrigin}/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requests }),
  });

  const after = await readDocumentText(documentId);
  const leftover = Array.from(after.matchAll(/\{\{[A-Z0-9_]+\}\}/g)).map((match) => match[0]);
  // #region agent log
  fetch("http://127.0.0.1:7825/ingest/a4c905f4-4001-430c-92e1-41bf3003d7cc", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Debug-Session-Id": "6eaaf0" },
    body: JSON.stringify({
      sessionId: "6eaaf0",
      runId: "pre-fix",
      hypothesisId: "H5",
      location: "docs.ts:applyReplacements:after",
      message: "post-batchUpdate leftover placeholders and skill snippet",
      data: {
        leftover: Array.from(new Set(leftover)),
        requestCount: requests.length,
        jobCount: jobs.length,
        afterHasSkillsWord: /\bTypeScript\b|\bReact\b|\bSKILLS\b|\bKEYWORDS\b/i.test(after),
        afterSnippet: after.replace(/\s+/g, " ").slice(0, 500),
      },
      timestamp: Date.now(),
    }),
  }).catch(() => {});
  // #endregion
  const unsupported = leftover.filter(
    (token) =>
      token === "{{JOB_TITLE}}" ||
      token === "{{PROFESSIONAL_SUMMARY}}" ||
      token.startsWith("{{SKILLS") ||
      token === "{{TECHNICAL_SKILLS}}" ||
      token === "{{KEYWORDS}}" ||
      token === "{{MATCHED_KEYWORDS}}" ||
      token.startsWith("{{EXP_"),
  );
  if (unsupported.length) {
    throw new Error(`Unresolved placeholders remain: ${Array.from(new Set(unsupported)).join(", ")}.`);
  }
}

export function buildPreviewText(library: ContentLibrary, selection: ResumeSelection): string {
  const skills = skillsByPlaceholder(library, selection.skillIds);
  const lines = [
    selection.titleText,
    "",
    selection.summaryText || "[No approved summary selected]",
    "",
    "Skills",
    ...SKILL_PLACEHOLDERS.map((placeholder) => `${placeholder}: ${skills[placeholder] || "—"}`),
    "",
  ];
  for (const slot of EMPLOYER_PLACEHOLDERS) {
    lines.push(slot.label);
    const bullets = selection.bulletsByPlaceholder[slot.placeholder] ?? [];
    for (const bullet of bullets) lines.push(`• ${bullet}`);
    if (bullets.length < 3) lines.push(`[Need ${3 - bullets.length} more approved bullet(s)]`);
    lines.push("");
  }
  return lines.join("\n");
}

function historyPayload(
  selection: ResumeSelection,
  generationId: string,
  versionLabel: string,
  documentUrl: string,
  ymd: string,
  retry = false,
) {
  const bulletIds = Object.entries(selection.bulletIdsByPlaceholder)
    .flatMap(([, ids]) => ids)
    .join(", ");
  return {
    resumeId: generationId,
    company: selection.company,
    targetTitle: selection.targetTitle,
    date: ymd,
    document: documentUrl,
    selectedSkillIds: selection.skillIds.join(", "),
    selectedBulletIds: bulletIds,
    summaryId: selection.summaryId,
    jobPostingUrl: selection.jobPostingUrl,
    status: "Generated",
    notes: `version=${versionLabel}; folder=${selection.destinationFolderId}${retry ? "; history-retry=1" : ""}`,
  };
}

export async function generateResumeDocument(options: {
  library: ContentLibrary;
  spreadsheetId: string;
  templateDocId: string;
  selection: ResumeSelection;
  existingLabels: string[];
}): Promise<GeneratedResume> {
  const { library, spreadsheetId, templateDocId, selection, existingLabels } = options;
  if (!templateDocId.trim()) throw new Error("Set the master Docs template ID in Profile settings.");
  if (!selection.destinationFolderId.trim()) {
    throw new Error("Choose an explicit destination folder before saving.");
  }

  const { ymd } = chicagoDateParts();
  const generationId = selection.generationId ?? createGenerationId();
  const versionLabel =
    selection.versionLabel ?? formatVersionLabel(ymd, nextVersionSequence(existingLabels, ymd));
  const documentName = buildResumeDocumentName(selection.company, selection.targetTitle, versionLabel);

  let documentId = selection.documentId;
  let documentUrl = selection.documentUrl;

  if (!documentId || !documentUrl) {
    try {
      const copied = await copyDocToFolder(templateDocId, selection.destinationFolderId, documentName);
      documentId = copied.id;
      documentUrl = copied.url;
    } catch (error) {
      throw new Error(
        error instanceof Error
          ? `Could not copy the resume template: ${error.message}`
          : "Could not copy the resume template.",
      );
    }

    try {
      await applyReplacements(documentId, buildReplacements(library, selection));
    } catch (error) {
      try {
        await renameDriveFile(documentId, `INCOMPLETE — ${documentName}`);
      } catch {
        // Leave the incomplete copy; never alter the source template.
      }
      throw new Error(
        error instanceof Error
          ? `Resume copy ${documentId} is incomplete: ${error.message}`
          : `Resume copy ${documentId} is incomplete.`,
      );
    }
  }

  try {
    await appendResumeHistory(
      spreadsheetId,
      historyPayload(selection, generationId, versionLabel, documentUrl, ymd),
    );
    return { generationId, versionLabel, documentId, documentUrl, historyLogged: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "History logging failed.";
    throw new HistoryLogError(`Resume saved but history logging failed: ${reason}`, {
      generationId,
      versionLabel,
      documentId,
      documentUrl,
    });
  }
}

export async function retryResumeHistory(options: {
  spreadsheetId: string;
  selection: ResumeSelection;
  generationId: string;
  versionLabel: string;
  documentUrl: string;
}): Promise<void> {
  const { ymd } = chicagoDateParts();
  await appendResumeHistory(
    options.spreadsheetId,
    historyPayload(
      options.selection,
      options.generationId,
      options.versionLabel,
      options.documentUrl,
      ymd,
      true,
    ),
  );
}
