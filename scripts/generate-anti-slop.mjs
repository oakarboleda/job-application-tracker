#!/usr/bin/env node
/**
 * Build a résumé-oriented subset of research/anti-slop-rules.json into
 * src/anti-slop-active.json and src/anti-slop-data.ts for runtime linting.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fullPath = join(root, "research", "anti-slop-rules.json");

const ACTIVE_CATS = new Set([
  "resume_cliche",
  "assistant_residue",
  "boilerplate",
  "markdown_bold",
  "markdown_heading",
  "generic_impact_tail",
  "trailing_participle",
  "replacement_character",
  "em_dash",
  "zero_width",
  "chat_markup",
  "placeholder",
  "placeholder_metric",
  "generic_superlative",
  "negative_parallelism",
]);

function hasSpace(pattern) {
  return /\s/.test(pattern);
}

function isFiction(rule) {
  const sources = (rule.sources || []).join(" ");
  if (sources.includes("EQ-Bench") || sources.includes("antislop-sampler")) return true;
  const pat = String(rule.pattern || "").toLowerCase();
  const narrative = [
    "her ",
    "his ",
    "she ",
    "he ",
    "eyes",
    "breath",
    "heart",
    "whisper",
    "ribs",
    "spine",
    "horizon",
    "shadow",
    "creaked",
    "sink in",
  ].some((token) => pat.includes(token));
  return (
    narrative &&
    sources.includes("AIStoryHub") &&
    rule.severity === "low" &&
    rule.category === "vocabulary"
  );
}

function selectActive(rules) {
  const active = [];
  for (const rule of rules) {
    const severity = rule.severity || "low";
    const category = rule.category || "";
    const matchType = rule.matchType || "literal";
    const pattern = rule.pattern || "";
    const sources = (rule.sources || []).join(" ");

    if (isFiction(rule) && severity === "low" && category === "vocabulary") continue;
    if (severity === "medium" || severity === "high") {
      active.push(rule);
      continue;
    }
    if (matchType === "regex") {
      active.push(rule);
      continue;
    }
    if (ACTIVE_CATS.has(category)) {
      active.push(rule);
      continue;
    }
    if (hasSpace(pattern)) {
      active.push(rule);
      continue;
    }
    if (sources.includes("original-resume-writing-rules.json")) {
      active.push(rule);
      continue;
    }
  }
  return active;
}

const raw = JSON.parse(readFileSync(fullPath, "utf8"));
const rules = Array.isArray(raw) ? raw : raw.rules;
if (!Array.isArray(rules)) {
  throw new Error("Expected anti-slop rules array");
}

const allowlist = raw.technicalAllowlist || [
  "React",
  "TypeScript",
  "JavaScript",
  "Laravel",
  "Redis",
  "PostgreSQL",
  "API",
  "REST",
  "GraphQL",
  "Docker",
  "Kubernetes",
  "CI/CD",
  "OAuth",
  "microservices",
  "distributed systems",
  "accessibility",
  "performance optimization",
  "cross-functional collaboration",
  "scalable architecture",
  "robust error handling",
];

const policy = raw.policy || {
  severityMeans: "editorial review priority, not AI probability",
  singleWordMatches:
    "informational unless medium+ severity, phrase, or resume-specific category",
  excludeSections: ["skills", "certifications", "contact", "education"],
  preserveFacts: true,
  inventMetrics: false,
  modelAttribution: false,
  deduplicateOverlappingMatches: true,
  thresholdsCalibrated: false,
};

const activeRules = selectActive(rules).map((rule) => ({
  id: rule.id,
  pattern: rule.pattern,
  matchType: rule.matchType,
  category: rule.category,
  severity: rule.severity,
}));

const corpus = {
  version: Number(raw.version) || 1,
  purpose:
    raw.purpose ||
    "Editorial lint markers for AI-sounding résumé prose. Heuristic/empirical signals only — not authorship proof.",
  policy,
  technicalAllowlist: allowlist,
  sourceRuleCount: rules.length,
  selection:
    "Resume-oriented subset of DR corpus: medium+/high, regex, editorial categories, multi-word phrases, original-resume single words; fiction slop excluded.",
  rules: activeRules,
};

mkdirSync(join(root, "src"), { recursive: true });
writeFileSync(join(root, "src", "anti-slop-active.json"), `${JSON.stringify(corpus, null, 2)}\n`);

const ts = `/* Generated from research/anti-slop-rules.json via scripts/generate-anti-slop.mjs — do not edit by hand. */
export type AntiSlopSeverity = "low" | "medium" | "high";
export type AntiSlopMatchType = "literal" | "regex";
export interface AntiSlopRule {
  id: string;
  pattern: string;
  matchType: AntiSlopMatchType;
  category: string;
  severity: AntiSlopSeverity;
}
export interface AntiSlopCorpus {
  version: number;
  purpose: string;
  policy: Record<string, unknown>;
  technicalAllowlist: string[];
  sourceRuleCount: number;
  selection: string;
  rules: AntiSlopRule[];
}
export const antiSlopCorpus: AntiSlopCorpus = ${JSON.stringify(corpus, null, 2)};
`;
writeFileSync(join(root, "src", "anti-slop-data.ts"), ts);
console.log(`anti-slop: ${rules.length} source → ${activeRules.length} active`);
