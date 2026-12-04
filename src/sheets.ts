import { RESUME_SCOPES, googleFetch } from "./google-auth.js";
import type {
  BulletKeywordRow,
  BulletRow,
  ContentLibrary,
  EmploymentRow,
  JobTitleRow,
  KeywordRow,
  ResumeHistoryRow,
  SkillRow,
  SummaryRow,
} from "./library-types.js";

const sheetsOrigin = "https://sheets.googleapis.com";

const TAB = {
  jobTitles: "Job Titles",
  keywords: "Keyword Bank",
  skills: "Technical Skills",
  employment: "Employment",
  bullets: "Experience Bullets",
  bulletKeywords: "Bullet Keywords",
  summaries: "Summaries",
  resumeHistory: "Resume History",
} as const;

function cell(row: string[], index: number): string {
  return (row[index] ?? "").trim();
}

function headerIndex(headers: string[], ...names: string[]): number {
  const normalized = headers.map((value) => value.trim().toLowerCase());
  for (const name of names) {
    const index = normalized.indexOf(name.toLowerCase());
    if (index >= 0) return index;
  }
  return -1;
}

function requireHeader(headers: string[], ...names: string[]): number {
  const index = headerIndex(headers, ...names);
  if (index < 0) {
    throw new Error(`Content library sheet is missing required column “${names[0]}”.`);
  }
  return index;
}

async function readTab(spreadsheetId: string, tabName: string): Promise<string[][]> {
  const range = encodeURIComponent(`'${tabName}'`);
  const data = await googleFetch<{ values?: string[][] }>(
    RESUME_SCOPES,
    `${sheetsOrigin}/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}`,
  );
  return data.values ?? [];
}

function parseJobTitles(rows: string[][]): JobTitleRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const id = requireHeader(header, "ID", "Id");
  const jobTitle = requireHeader(header, "Job title", "Title");
  const approved = requireHeader(header, "Approved");
  const evidence = headerIndex(header, "Evidence");
  const reviewNotes = headerIndex(header, "Review notes", "Notes");
  return body
    .filter((row) => cell(row, id))
    .map((row) => ({
      id: cell(row, id),
      jobTitle: cell(row, jobTitle),
      approved: cell(row, approved),
      evidence: evidence >= 0 ? cell(row, evidence) : "",
      reviewNotes: reviewNotes >= 0 ? cell(row, reviewNotes) : "",
    }));
}

function parseKeywords(rows: string[][]): KeywordRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const id = requireHeader(header, "ID", "Id");
  const primaryKeyword = requireHeader(header, "Primary keyword", "Keyword");
  const alternateTerminology = headerIndex(header, "Alternate terminology", "Alternates");
  const category = headerIndex(header, "Category");
  const status = requireHeader(header, "Status / usage rule", "Status", "Usage rule");
  const source = headerIndex(header, "Source");
  return body
    .filter((row) => cell(row, id))
    .map((row) => ({
      id: cell(row, id),
      primaryKeyword: cell(row, primaryKeyword),
      alternateTerminology: alternateTerminology >= 0 ? cell(row, alternateTerminology) : "",
      category: category >= 0 ? cell(row, category) : "",
      status: cell(row, status),
      source: source >= 0 ? cell(row, source) : "",
    }));
}

function parseSkills(rows: string[][]): SkillRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const skillId = requireHeader(header, "Skill ID", "ID", "Id");
  const skill = requireHeader(header, "Skill");
  const category = headerIndex(header, "Category");
  const lastUsed = headerIndex(header, "Last used");
  const verified = requireHeader(header, "Verified", "Approved");
  const source = headerIndex(header, "Source");
  const reviewNotes = headerIndex(header, "Review notes", "Notes");
  return body
    .filter((row) => cell(row, skillId))
    .map((row) => ({
      skillId: cell(row, skillId),
      skill: cell(row, skill),
      category: category >= 0 ? cell(row, category) : "",
      lastUsed: lastUsed >= 0 ? cell(row, lastUsed) : "",
      verified: cell(row, verified),
      source: source >= 0 ? cell(row, source) : "",
      reviewNotes: reviewNotes >= 0 ? cell(row, reviewNotes) : "",
    }));
}

function parseEmployment(rows: string[][]): EmploymentRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const employerId = requireHeader(header, "Employer ID", "ID", "Id");
  const company = requireHeader(header, "Company");
  const originalTitle = requireHeader(header, "Original title", "Title");
  const start = requireHeader(header, "Start");
  const end = requireHeader(header, "End");
  const location = headerIndex(header, "Location");
  const employmentType = headerIndex(header, "Employment type", "Type");
  const source = headerIndex(header, "Source");
  const status = headerIndex(header, "Status");
  const documentation = headerIndex(header, "Documentation");
  const reviewNotes = headerIndex(header, "Review notes", "Notes");
  return body
    .filter((row) => cell(row, employerId))
    .map((row) => ({
      employerId: cell(row, employerId),
      company: cell(row, company),
      originalTitle: cell(row, originalTitle),
      start: cell(row, start),
      end: cell(row, end),
      location: location >= 0 ? cell(row, location) : "",
      employmentType: employmentType >= 0 ? cell(row, employmentType) : "",
      source: source >= 0 ? cell(row, source) : "",
      status: status >= 0 ? cell(row, status) : "",
      documentation: documentation >= 0 ? cell(row, documentation) : "",
      reviewNotes: reviewNotes >= 0 ? cell(row, reviewNotes) : "",
    }));
}

function parseBullets(rows: string[][]): BulletRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const bulletId = requireHeader(header, "Bullet ID", "ID", "Id");
  const employerId = requireHeader(header, "Employer ID");
  const existingBullet = requireHeader(header, "Existing bullet — exact source wording", "Existing bullet", "Bullet");
  const status = requireHeader(header, "Status");
  const metricsOutcomes = headerIndex(header, "Metrics / outcomes", "Metrics", "Outcomes");
  const source = headerIndex(header, "Source");
  const sourceLocation = headerIndex(header, "Source location");
  const documentation = headerIndex(header, "Documentation");
  const reviewNotes = headerIndex(header, "Review notes", "Notes");
  return body
    .filter((row) => cell(row, bulletId))
    .map((row) => ({
      bulletId: cell(row, bulletId),
      employerId: cell(row, employerId),
      existingBullet: cell(row, existingBullet),
      status: cell(row, status),
      metricsOutcomes: metricsOutcomes >= 0 ? cell(row, metricsOutcomes) : "",
      source: source >= 0 ? cell(row, source) : "",
      sourceLocation: sourceLocation >= 0 ? cell(row, sourceLocation) : "",
      documentation: documentation >= 0 ? cell(row, documentation) : "",
      reviewNotes: reviewNotes >= 0 ? cell(row, reviewNotes) : "",
    }));
}

function parseBulletKeywords(rows: string[][]): BulletKeywordRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const bulletId = requireHeader(header, "Bullet ID");
  const keywordId = requireHeader(header, "Keyword ID");
  const keyword = headerIndex(header, "Keyword");
  const mappingStatus = requireHeader(header, "Mapping status", "Status");
  const source = headerIndex(header, "Source");
  return body
    .filter((row) => cell(row, bulletId) && cell(row, keywordId))
    .map((row) => ({
      bulletId: cell(row, bulletId),
      keywordId: cell(row, keywordId),
      keyword: keyword >= 0 ? cell(row, keyword) : "",
      mappingStatus: cell(row, mappingStatus),
      source: source >= 0 ? cell(row, source) : "",
    }));
}

function parseSummaries(rows: string[][]): SummaryRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const summaryId = requireHeader(header, "Summary ID", "ID", "Id");
  const focus = headerIndex(header, "Focus");
  const summary = requireHeader(header, "Summary");
  const status = requireHeader(header, "Status");
  const source = headerIndex(header, "Source");
  const reviewNotes = headerIndex(header, "Review notes", "Notes");
  return body
    .filter((row) => cell(row, summaryId))
    .map((row) => ({
      summaryId: cell(row, summaryId),
      focus: focus >= 0 ? cell(row, focus) : "",
      summary: cell(row, summary),
      status: cell(row, status),
      source: source >= 0 ? cell(row, source) : "",
      reviewNotes: reviewNotes >= 0 ? cell(row, reviewNotes) : "",
    }));
}

function parseResumeHistory(rows: string[][]): ResumeHistoryRow[] {
  if (rows.length === 0) return [];
  const [header = [], ...body] = rows;
  const resumeId = requireHeader(header, "Resume ID", "ID", "Id");
  const company = headerIndex(header, "Company");
  const targetTitle = headerIndex(header, "Target title", "Title");
  const date = headerIndex(header, "Date");
  const document = headerIndex(header, "Document");
  const selectedSkillIds = headerIndex(header, "Selected skill IDs", "Skill IDs");
  const selectedBulletIds = headerIndex(header, "Selected bullet IDs", "Bullet IDs");
  const summaryId = headerIndex(header, "Summary ID");
  const jobPostingUrl = headerIndex(header, "Job posting URL", "URL");
  const status = headerIndex(header, "Status");
  const notes = headerIndex(header, "Notes");
  return body
    .filter((row) => cell(row, resumeId))
    .map((row) => ({
      resumeId: cell(row, resumeId),
      company: company >= 0 ? cell(row, company) : "",
      targetTitle: targetTitle >= 0 ? cell(row, targetTitle) : "",
      date: date >= 0 ? cell(row, date) : "",
      document: document >= 0 ? cell(row, document) : "",
      selectedSkillIds: selectedSkillIds >= 0 ? cell(row, selectedSkillIds) : "",
      selectedBulletIds: selectedBulletIds >= 0 ? cell(row, selectedBulletIds) : "",
      summaryId: summaryId >= 0 ? cell(row, summaryId) : "",
      jobPostingUrl: jobPostingUrl >= 0 ? cell(row, jobPostingUrl) : "",
      status: status >= 0 ? cell(row, status) : "",
      notes: notes >= 0 ? cell(row, notes) : "",
    }));
}

export async function loadContentLibrary(spreadsheetId: string): Promise<ContentLibrary> {
  if (!spreadsheetId.trim()) throw new Error("Set the content library spreadsheet ID in Profile settings.");

  const [
    jobTitles,
    keywords,
    skills,
    employment,
    bullets,
    bulletKeywords,
    summaries,
    resumeHistory,
  ] = await Promise.all([
    readTab(spreadsheetId, TAB.jobTitles).then(parseJobTitles),
    readTab(spreadsheetId, TAB.keywords).then(parseKeywords),
    readTab(spreadsheetId, TAB.skills).then(parseSkills),
    readTab(spreadsheetId, TAB.employment).then(parseEmployment),
    readTab(spreadsheetId, TAB.bullets).then(parseBullets),
    readTab(spreadsheetId, TAB.bulletKeywords).then(parseBulletKeywords),
    readTab(spreadsheetId, TAB.summaries).then(parseSummaries),
    readTab(spreadsheetId, TAB.resumeHistory).then(parseResumeHistory),
  ]);

  return { jobTitles, keywords, skills, employment, bullets, bulletKeywords, summaries, resumeHistory };
}

export async function appendResumeHistory(
  spreadsheetId: string,
  row: ResumeHistoryRow,
): Promise<void> {
  const values = [[
    row.resumeId,
    row.company,
    row.targetTitle,
    row.date,
    row.document,
    row.selectedSkillIds,
    row.selectedBulletIds,
    row.summaryId,
    row.jobPostingUrl,
    row.status,
    row.notes,
  ]];
  await googleFetch(
    RESUME_SCOPES,
    `${sheetsOrigin}/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${TAB.resumeHistory}'!A:K`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values }),
    },
  );
}

export function existingVersionLabels(history: ResumeHistoryRow[]): string[] {
  const labels: string[] = [];
  for (const row of history) {
    const match = /\bv\d{4}\.\d{2}\.\d{2}\.\d+\b/.exec(`${row.resumeId} ${row.document} ${row.notes}`);
    if (match?.[0]) labels.push(match[0]);
  }
  return labels;
}
