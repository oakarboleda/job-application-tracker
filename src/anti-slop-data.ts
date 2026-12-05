/* Generated from research/anti-slop-rules.json via scripts/generate-anti-slop.mjs — do not edit by hand. */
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
export const antiSlopCorpus: AntiSlopCorpus = {
  "version": 1,
  "purpose": "Editorial lint markers for AI-sounding résumé prose. Heuristic/empirical signals only — not authorship proof.",
  "policy": {
    "severityMeans": "editorial review priority, not AI probability",
    "singleWordMatches": "informational unless medium+ severity, phrase, or resume-specific category",
    "excludeSections": [
      "skills",
      "certifications",
      "contact",
      "education"
    ],
    "preserveFacts": true,
    "inventMetrics": false,
    "modelAttribution": false,
    "deduplicateOverlappingMatches": true,
    "thresholdsCalibrated": false
  },
  "technicalAllowlist": [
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
    "robust error handling"
  ],
  "sourceRuleCount": 1001,
  "selection": "Resume-oriented subset of DR corpus: medium+/high, regex, editorial categories, multi-word phrases, original-resume single words; fiction slop excluded.",
  "rules": [
    {
      "id": "DR-002d361490cadaf2",
      "pattern": "driven by innovation",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0077d51b19713237",
      "pattern": "happy [verb]-ing!",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-01162c0d602ab82f",
      "pattern": "feel free to reach out",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-02df7343d9c40b5e",
      "pattern": "streamlined",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-030dd8f1d8e30982",
      "pattern": "hidden gem",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-033160379a43b113",
      "pattern": "imagine a world where",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-03550eefe46c7131",
      "pattern": "impactful",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-05785e9f11fedc38",
      "pattern": "in an ever-evolving world",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-05bc4984a025f994",
      "pattern": "it's no secret that",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-06404fbe98f7af19",
      "pattern": "it is worth noting that",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-06c2a63baff4f22c",
      "pattern": "it is important to understand",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0714633b84d8bffb",
      "pattern": "serves as a testament",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-072a454e0db85189",
      "pattern": "it is worth mentioning",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-088d4ffca71bd250",
      "pattern": "plot twist:",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-0a54807e010c3f4c",
      "pattern": "spearheaded",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0a5c1601432f2bea",
      "pattern": "drive innovation",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0a736df7afe2ac93",
      "pattern": "championed",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0b435418315a2a3f",
      "pattern": "leveraged",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0cd6db9b66f9da73",
      "pattern": "remains to be seen",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-0d55acb42702063a",
      "pattern": "committed to excellence",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-0d81ec670e1e9ba6",
      "pattern": "the change caused the improvement",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-0ddc10f82516f177",
      "pattern": "to sum up",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1019649d323a06f3",
      "pattern": "bridge the gap",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-108cfe758a47fd4c",
      "pattern": "it's important to remember that",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-142a0922ef9e3e87",
      "pattern": "deliver exceptional results",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-146323c9da73d383",
      "pattern": "said gently",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-154472187cd16e88",
      "pattern": "let's face it",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1547c846b3d4f8fe",
      "pattern": "this proves",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-167af7993d3a484f",
      "pattern": "designed to enhance",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-16f61611e361ce8d",
      "pattern": "in many cases",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-17109d7eb7d6682a",
      "pattern": "circle back",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1878fc75ce9606c6",
      "pattern": "rest assured",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-18bd259bf75af34d",
      "pattern": "in an ever-changing landscape",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1987ebf61a03a91e",
      "pattern": "holistic approach",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1b0628594232a715",
      "pattern": "you raise a valid concern.",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1b67ef57f8ef9598",
      "pattern": "vibrant culture",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1c2d94172a84abb9",
      "pattern": "take a deep dive into",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1c556420bcba5202",
      "pattern": "let that sink in",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-1c9885d9c20ced1d",
      "pattern": "is a testament to",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1d6ce4984e164812",
      "pattern": "steadfast dedication",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-1f561cea59a00d57",
      "pattern": "fostered",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-206a11e93fcbf00d",
      "pattern": "unlocked",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-207ee1580bcb8e36",
      "pattern": "transformative",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-21f0adff2c7c7f6c",
      "pattern": "strategic initiatives",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-22194bc80470bed6",
      "pattern": "the result? a game changer",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-237a67ce371f4988",
      "pattern": "meticulous",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-239f5e8ea2bdece3",
      "pattern": "incredibly exciting",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-25b23603da1440c0",
      "pattern": "\\*\\*[^*\\n]+\\*\\*",
      "matchType": "regex",
      "category": "markdown_bold",
      "severity": "low"
    },
    {
      "id": "DR-2641ce3432b2c899",
      "pattern": "as technology continues to evolve",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-266f1c1cf3ac0505",
      "pattern": "\\b(?:to|while)\\s+(?:drive|driving|deliver|delivering|ensure|ensuring)\\s+(?:business value|operational excellence|organizational success|exceptional results)\\b",
      "matchType": "regex",
      "category": "generic_impact_tail",
      "severity": "medium"
    },
    {
      "id": "DR-2684ef13674830f7",
      "pattern": "moving forward",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-2696b13bef2930e2",
      "pattern": "at your earliest convenience",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-26b2ca28a84558f4",
      "pattern": "proven track record",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-27d12a96e7afc398",
      "pattern": "tapestry",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-28cd94bb45a107ae",
      "pattern": "hot take:",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-2949bfe7181f4dc9",
      "pattern": "state-of-the-art technology",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-2a90147a6577cc92",
      "pattern": "only time will tell",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-2ac679d8c20577b9",
      "pattern": "stands as a testament to",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-2ad0be483081dcf4",
      "pattern": "orchestrated",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-2ae065b28025a53e",
      "pattern": "i have seen this firsthand",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-2b0e57bece35ae7a",
      "pattern": "self-starter",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-2b342441e008a466",
      "pattern": "and honestly? that's okay.",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-2ed37f47475dbeae",
      "pattern": "in today's digital age",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-2f645ef9b5cd09b3",
      "pattern": "a growing body of research",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-2f6d2522a1e9536b",
      "pattern": "drive organizational success",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-2f950a7b52bc2c6a",
      "pattern": "here is your updated resume",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-3104e602f0ae33e4",
      "pattern": "it's worth mentioning",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-31403ab3776f4651",
      "pattern": "a focus on delivering",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-3229b660343c8a8f",
      "pattern": "touch base",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-32836f8db7cbdb27",
      "pattern": "that's a really interesting point.",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-3462da77852eabb3",
      "pattern": "to put it simply",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-34dae8d221a409c5",
      "pattern": "in light of",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-351208c81d56d6ae",
      "pattern": "culture of innovation",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-359dc998bf924f3f",
      "pattern": "exceed expectations",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-35a8b4d599a0192d",
      "pattern": "elevated",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-3631b29f827c1ac0",
      "pattern": "built for tomorrow",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-36e0d22012fc7a40",
      "pattern": "think outside the box",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-3779c249f6749fa3",
      "pattern": "in my experience",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-38ec5cef15236962",
      "pattern": "the transformative power of",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-3a0046f341cb6656",
      "pattern": "the result?",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-3cad3ea5b3821580",
      "pattern": "you're absolutely right!",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-3cd448a3fc38d0cc",
      "pattern": "in today's fast-paced world",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-3cfbb60d3da8c880",
      "pattern": "empowered",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-3cfc3ac5d70070df",
      "pattern": "wear many hats",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-3dbe71b0b2d906b5",
      "pattern": "people i talk to",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-3e3ac814c19ddc11",
      "pattern": "underscores its importance",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-3e6165fc3e5e59bd",
      "pattern": "as a result of these efforts",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-3e8317b4705c0258",
      "pattern": "i hope you're doing well",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-3fa1e816c71547c3",
      "pattern": "highly motivated individual",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-4062c32f7510d419",
      "pattern": "double down on",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-4097f33a99d45688",
      "pattern": "let's dive in 🧵",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-4190db28068b8f19",
      "pattern": "synergistic",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-41d40e0afd0ebee4",
      "pattern": "a wealth of experience",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-43c10ba2e20184b7",
      "pattern": "i cannot verify",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-43dc6889287e4c7d",
      "pattern": "excellent communication skills",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-456256de111e3216",
      "pattern": "^\\s*#{1,6}\\s+",
      "matchType": "regex",
      "category": "markdown_heading",
      "severity": "low"
    },
    {
      "id": "DR-45b791178ca36129",
      "pattern": "go above and beyond",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-4665e2ba9e8b6631",
      "pattern": "adept",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-47149345613d48e5",
      "pattern": "complex challenges",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-471947fff5396c6e",
      "pattern": "that being said",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-475fdb0e389da7ff",
      "pattern": "cements its status",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-48227cfcd742ec85",
      "pattern": "this is everything",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-482ec42caa8365cb",
      "pattern": "stakeholder alignment",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-48d972823a901423",
      "pattern": "knuckles whitened",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-49eeeca3b5de0481",
      "pattern": "plays a vital role",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-4a53804b94ca2eaa",
      "pattern": "i cannot provide",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-4acef23f4007c8e9",
      "pattern": "it is important to note that",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-4ae733ac31df29e8",
      "pattern": "a comprehensive understanding of",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-4bd6075bd859ce50",
      "pattern": "seamless integration",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-4c9bbfc8a32d5d5c",
      "pattern": "in essence",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-4d96293b851ab26e",
      "pattern": "when you zoom out",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-4e0bdc361bcfa3fd",
      "pattern": "navigate the complexities",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-4e8e3c96b153ddc2",
      "pattern": "unpopular opinion:",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-4e91e8e5506956d3",
      "pattern": "more importantly",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-4ee73d9a531d5ae3",
      "pattern": "first and foremost",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-4f698455f1aad2ee",
      "pattern": "maximize business impact",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-4f86698160a85d39",
      "pattern": "in a nutshell",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-507536d8f019b2ae",
      "pattern": "best of both worlds",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-509a53275bcd2ff6",
      "pattern": "sheds light on",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-50bf29995a775e19",
      "pattern": "rich cultural heritage",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-51cd7c277a78bfff",
      "pattern": "make a meaningful impact",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-51db230a4d47cc37",
      "pattern": "based on the information provided",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-51e6fbd9d4eba1d0",
      "pattern": "strong problem-solving skills",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-5244d8f040144887",
      "pattern": "always consult a professional",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-53d7983191e57b4d",
      "pattern": "pivotal",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-552a72b210260f5a",
      "pattern": "innovative",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-564aabc0d4d1293b",
      "pattern": "i feel like",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-56803beacb57a471",
      "pattern": "insert company name",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-5735146a86aee491",
      "pattern": "the best of both worlds",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-58ed342a45d5e299",
      "pattern": "value-added solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-59495ad246de210c",
      "pattern": "bring to the table",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-599a1d3b200ad391",
      "pattern": "while simultaneously",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-5abce41ccdfe6d69",
      "pattern": "accelerated",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5b5b3afee3991ab8",
      "pattern": "a key takeaway is",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5b5f6501294c5d1b",
      "pattern": "continues to captivate",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5d085329f9bfb389",
      "pattern": "picture this:",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5db6f80cc483d097",
      "pattern": ",\\s*(?:ensuring|enabling|fostering|driving|delivering|enhancing|resulting in)\\b",
      "matchType": "regex",
      "category": "trailing_participle",
      "severity": "low"
    },
    {
      "id": "DR-5dc51e1c6f1146a2",
      "pattern": "serves as a reminder",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5e9d61edf549b07c",
      "pattern": "in today's rapidly evolving landscape",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5e9de4114df31dc3",
      "pattern": "customer-centric approach",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-5ee26aa000dca607",
      "pattern": "open new avenues",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-5f5798579e87f805",
      "pattern": "continuous improvement mindset",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-5f7acd62128520c7",
      "pattern": "in order to ensure",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-5fef2a68fc881828",
      "pattern": "\\uFFFD",
      "matchType": "regex",
      "category": "replacement_character",
      "severity": "medium"
    },
    {
      "id": "DR-601e9c50cd5a2f40",
      "pattern": "as we move forward",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-60978d76fd610c21",
      "pattern": "generally speaking",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-60af681ddca67f94",
      "pattern": "thrilled to announce",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-625be9a8c270b9a0",
      "pattern": "operational excellence",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-62704b95bb9908cf",
      "pattern": "results-driven professional",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-6312955b66388de6",
      "pattern": "a rich tapestry",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-63a45d11b288c94c",
      "pattern": "i'm reaching out because",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-650900a4905131dc",
      "pattern": "low-hanging fruit",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-656415f640b2fde3",
      "pattern": "reflects a broader",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-6696738449f1ae40",
      "pattern": "best-in-class solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-68898a7d24100032",
      "pattern": "treasure trove",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-691a29a063b81813",
      "pattern": "plays a significant role",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-692eeb7224ae3556",
      "pattern": "in conclusion",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-6aa7a34160cf4e5d",
      "pattern": "simply put",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-6baada7e1fae3bdd",
      "pattern": "embark on a journey",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-6d14f27070942d61",
      "pattern": "a stark reminder",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-6d7305de2c5268ae",
      "pattern": "robust and scalable solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-6ff4e59ba089a138",
      "pattern": "represents a paradigm shift",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-7000682d72a0096c",
      "pattern": "i'd be happy to assist you with that",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-7132b3916d846e60",
      "pattern": "in the ever-evolving",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-7152cbd8bd1ed8cd",
      "pattern": "ultimately contributing to",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-71e9b78b7d48de97",
      "pattern": "it should be noted",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-720ece5082ce9ba1",
      "pattern": "fueled by passion",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-728b323bda1484e4",
      "pattern": "i'll say it louder for the people in the back",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-746552ba76adaae5",
      "pattern": "profound heritage",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-74d264d142ff39b6",
      "pattern": "bolstered",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-7818f426df93f469",
      "pattern": "crafted with precision",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-786e80da9ce2f32d",
      "pattern": "just following up",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-787d684259a4c787",
      "pattern": "i'm sorry, but i cannot",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-7b6866f83cfd574e",
      "pattern": "seamlessly integrated",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-7d1069f5b4ecf165",
      "pattern": "seamless user experience",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-7d2ccaef6bf6dcdd",
      "pattern": "proactive",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-7d4086073db9292c",
      "pattern": "innovative solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-7de9fbfef657fc6c",
      "pattern": "there you have it",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-7e659c0eebfcbe93",
      "pattern": "don't hesitate to reach out",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-7e684b7985ba9fee",
      "pattern": "—",
      "matchType": "regex",
      "category": "em_dash",
      "severity": "low"
    },
    {
      "id": "DR-7fbc2bcfa5dba893",
      "pattern": "stunning natural beauty",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-805117fc0f7ca286",
      "pattern": "a unique blend of",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-81fe1ac4580b8d41",
      "pattern": "real talk",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-830e5e6f8f844791",
      "pattern": "improve everything at no cost",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-83845380c95fa019",
      "pattern": "i hope this email finds you well",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-8503dab2dde66a7f",
      "pattern": "said quietly",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-86d7eb16debfd980",
      "pattern": "dynamic",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-86f9796bf55df1a1",
      "pattern": "results may vary",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-877efd50ecd9cf4f",
      "pattern": "i do not have access to real-time",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-882744da191838fb",
      "pattern": "holistic",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-88298ac5470a5296",
      "pattern": "amplified",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-89bc2f1dcdd4c32e",
      "pattern": "unleash your potential",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-89e83e3d31b66bd6",
      "pattern": "needless to say",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-8a2a7e8a037ea6e7",
      "pattern": "thereby enabling",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-8a7a7edfd24fd5da",
      "pattern": "amazing!",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-8d25801e6d8cbf82",
      "pattern": "tends to",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-8ddae9950db0b35b",
      "pattern": "it depends on various factors",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-8e56cf02e398198f",
      "pattern": "reimagined",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-8e98e8c26770676c",
      "pattern": "food for thought",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-8f8b75b9b9c6d986",
      "pattern": "to some extent",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-90b10a8b0b3d6e8f",
      "pattern": "i cannot fulfill this request",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-90d69af73eb7a40d",
      "pattern": "agree?",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-910639b3ba7fc2bc",
      "pattern": "digital transformation",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-91368168be4eaff3",
      "pattern": "best practices",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-914a5c4829ae32da",
      "pattern": "unlock business potential",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-9354ce47cd795c1e",
      "pattern": "notable figures",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-938043dd94c2b727",
      "pattern": "in an age of",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-93f71af3501b541f",
      "pattern": "thank you for reaching out",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-9431351bd14394ae",
      "pattern": "thought leader",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-948ef64bb09b2b9a",
      "pattern": "facilitated",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-94f3e66725040242",
      "pattern": "engineered for excellence",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-95072bd6149fac0c",
      "pattern": "as we've seen",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-9616c1b834fbdc6f",
      "pattern": "your name here",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-9a6ea195628ebd2f",
      "pattern": "please note that i am an ai",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-9af0982b1a40908a",
      "pattern": "dive into",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-9b2cf6701d652a5a",
      "pattern": "insert metric here",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-9d2028262fc2b264",
      "pattern": "business objectives",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-9d4d743cc75d6b82",
      "pattern": "fast-paced environment",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-9ea090e6c6a3a7fd",
      "pattern": "when it comes to",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-9ed79415bf711317",
      "pattern": "it is important to note",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-9fc96764f9280e09",
      "pattern": "drive business value",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-9fe4d7346621e1e0",
      "pattern": "scalable solution",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a000b25ddeb6f934",
      "pattern": "speaks volumes",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a0761e86ccf45a58",
      "pattern": "from a broader perspective",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a0c8af30d93a21ac",
      "pattern": "in an ever-evolving landscape",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-a1682481b0e90819",
      "pattern": "at its core",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a2208a2266d39074",
      "pattern": "signal vs noise",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a2236177428e117b",
      "pattern": "let's delve into",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-a2547450ce721efe",
      "pattern": "plays a crucial role",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a29a4e5324bfe4dd",
      "pattern": "i wanted to reach out",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-a2ad1d5659fecb4c",
      "pattern": "cross-functional synergy",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-a2f82efa77c28179",
      "pattern": "\\b(it depends on your specific needs|there are pros and cons|varies from person to person|both have their (own )?(merits|advantages))\\b",
      "matchType": "regex",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-a31be7eb7d74844a",
      "pattern": "when all is said and done",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a3977379eed8e0d8",
      "pattern": "it could be argued",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a39c00ce54e91b23",
      "pattern": "rich history",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a3b66483abc6732e",
      "pattern": "last but not least",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a473d57710961114",
      "pattern": "game changer",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a4be9dbcf1968e97",
      "pattern": "unwavering commitment",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a5044be92cbd7cea",
      "pattern": "a strong foundation in",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-a592c61bc1506a0d",
      "pattern": "ultimately",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-a5a94d1206ae84a5",
      "pattern": "marks a significant shift",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-a79a9be0e48099eb",
      "pattern": "data-driven decisions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-a9cf6893010001ab",
      "pattern": "per my last email",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-a9e176fc091b0c9c",
      "pattern": "inflection point",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ab97057ae2bcd503",
      "pattern": "i'd be happy to help",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-abb7eecf03967b5e",
      "pattern": "detail-oriented professional",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-abc5baab57e99282",
      "pattern": "showcasing",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-abf1c6c91d686f32",
      "pattern": "based on the provided text",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-ad68ada2756ea5f0",
      "pattern": "it works. mostly. not everything. definitely not",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-ae0163635ad766cb",
      "pattern": "oaicite",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-ae182ccdf353788e",
      "pattern": "as of my last knowledge update",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-af4c1813ba7b3633",
      "pattern": "read that again",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-af8e21a43b513bbb",
      "pattern": "rich tapestry",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-aff6d9803e00df89",
      "pattern": "a wide range of",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-b000e49b6ba56d49",
      "pattern": "navigating the landscape",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-b149f61bf44ca1ad",
      "pattern": "mission-critical solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-b298276b2ae74f7b",
      "pattern": "below, i present",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-b4389bdba8f25626",
      "pattern": "instrumental",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-b500632eaa27dd6c",
      "pattern": "in today’s fast-paced world",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-b63d35bbfcf08ec0",
      "pattern": "\\b(?:best|leading|premier|top-tier|unmatched)\\s+(?:solutions|technology|performance|quality)\\b",
      "matchType": "regex",
      "category": "generic_superlative",
      "severity": "medium"
    },
    {
      "id": "DR-b6e0866695fc39c6",
      "pattern": "let's normalize",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-b9d154988c6a9502",
      "pattern": "in addition",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-bb122bbc8a0f5ec7",
      "pattern": "hit the ground running",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-bb4721ef88f65f0b",
      "pattern": "i don't have the ability to",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-bd02e60aa11d15b5",
      "pattern": "looking forward to hearing from you",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-be1c4544b093c597",
      "pattern": "culture of excellence",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-bed522ca4756c488",
      "pattern": "exceptional",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-bf53cefcef65beea",
      "pattern": "great question!",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-c00734bb2c6d215e",
      "pattern": "therefore caused",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-c02afc417eef3ad4",
      "pattern": "it's important to note",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-c0f566476402c718",
      "pattern": "end-to-end solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-c13ba634a188044c",
      "pattern": "paradigm shift",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-c2dbc300d60354a7",
      "pattern": "optimized",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-c3cedc843228da93",
      "pattern": "delve",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-c69f97eed1157f79",
      "pattern": "passionate about technology",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-c6cd09c8735a0787",
      "pattern": "strategic",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-c91bbc7694fdfe8c",
      "pattern": "as per our conversation",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-c95438ed64163c25",
      "pattern": "in recent years",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ca6773f77bbbe44d",
      "pattern": "left an indelible mark",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ca866e9205e53490",
      "pattern": "seamlessly",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-caecca955c52d6c4",
      "pattern": "in today's competitive environment",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-cb039cc7e78f9d52",
      "pattern": "\\bnot only\\b[^.!?\\n]{1,150}\\bbut also\\b",
      "matchType": "regex",
      "category": "negative_parallelism",
      "severity": "low"
    },
    {
      "id": "DR-cbaa06933448bd5c",
      "pattern": "buckle up",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-cbda8df7ed003144",
      "pattern": "with a deep understanding of",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-cbf53f35f26ca650",
      "pattern": "deeply rooted",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-cc54bc92f753cbc3",
      "pattern": "but here's where it gets interesting",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ccd100642a1d3373",
      "pattern": "redefining what's possible",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ccf4f06d0c306b2e",
      "pattern": "aims to",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-cd9ed7a22e005ed8",
      "pattern": "at the forefront of innovation",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-cdc35a764536330f",
      "pattern": "but what does this really mean?",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-ceae76f5c372ed90",
      "pattern": "lasting legacy",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ceb59eda8da798f6",
      "pattern": "actionable insights",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-cfb6323b4a411367",
      "pattern": "i'm just an ai",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-d0a88fda250f01ff",
      "pattern": "versatile",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-d10312fa3c35679e",
      "pattern": "let's unpack",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-d32730bc1bb6efb6",
      "pattern": "let's dive in",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-d3fc3754a969d490",
      "pattern": "no configuration needed",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-d40e5ef2c81d08bf",
      "pattern": "robust",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-d4cf10756443e07d",
      "pattern": "deliver measurable impact",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-d58b82947b1c3bef",
      "pattern": "world-class solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-d5e7cc50daf7a609",
      "pattern": "game-changer",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-d7c847083e91f754",
      "pattern": "a gateway to",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-d90c588abfebec45",
      "pattern": "i don't have personal opinions",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-d9cb33672d4277df",
      "pattern": "unparalleled",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-db1d576c264ab645",
      "pattern": "has garnered significant attention",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-db28c16763af1a12",
      "pattern": "a nuanced understanding",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-db3b8f6680fb4c29",
      "pattern": "a commitment to",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-dba3b36404991d03",
      "pattern": "thoughts?",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-dc2d66b1fe36b145",
      "pattern": "as an ai language model",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-dd59b67ed8a17051",
      "pattern": "with that in mind",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-dd846d5365bdaff2",
      "pattern": "drive meaningful impact",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-de6209f501392ff9",
      "pattern": "a testament to",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-df2dfa9acb16f67d",
      "pattern": "broadly speaking",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-df6e16e750854382",
      "pattern": "in summary",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-dfc5de4ad98e4b45",
      "pattern": "marks a turning point",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-e217abf4e0dfa486",
      "pattern": "certainly! here's",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-e255d2bff8aead36",
      "pattern": "a dial worth turning",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-e29a96ada9b3e5e2",
      "pattern": "team player",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-e4d2d031e8e9fce1",
      "pattern": "cutting-edge solutions",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-e5257c8d78bc8333",
      "pattern": "visionary",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-e53a917891d7900c",
      "pattern": "not a tool, a movement",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-e5fb658673892aa6",
      "pattern": "\\b(?:turn\\d+search\\d+|oaicite|contentReference)\\b",
      "matchType": "regex",
      "category": "chat_markup",
      "severity": "high"
    },
    {
      "id": "DR-e6435155a7fe9d7c",
      "pattern": "more than ever before",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-e70252a6d5eb4b0f",
      "pattern": "leaves a lasting impact",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-e84699345376fab2",
      "pattern": "enduring legacy",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-e8cde6bd074e7696",
      "pattern": "demonstrated ability",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-e90be7bb0609c15c",
      "pattern": "with a passion for",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-e9e789834d0f46d3",
      "pattern": "would you like me to",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-ecb690d1e664a57a",
      "pattern": "on a larger scale",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ed7ff3059fe9a363",
      "pattern": "[\\u200B\\u200C\\u200D\\uFEFF]",
      "matchType": "regex",
      "category": "zero_width",
      "severity": "low"
    },
    {
      "id": "DR-ed9280e56512a66b",
      "pattern": "underscore",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-edcc27bd9505cb47",
      "pattern": "it's worth noting",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ee101722da9c15c3",
      "pattern": "navigating the ocean of possibilities",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-ee1e71a9bfe0d243",
      "pattern": "it was decided",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "low"
    },
    {
      "id": "DR-ef788bb356baab11",
      "pattern": "here is your revised resume",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-f0117a203ba12d45",
      "pattern": "revolutionized",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f0b80756d500479c",
      "pattern": "high-quality deliverables",
      "matchType": "literal",
      "category": "resume_cliche",
      "severity": "medium"
    },
    {
      "id": "DR-f1119722c5dbba1a",
      "pattern": "cultivated",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f2a3debbb23ecad0",
      "pattern": "\\[(?:insert[^\\]\\n]*|company name|job title|metric|percentage|X%|XX%)\\]",
      "matchType": "regex",
      "category": "placeholder",
      "severity": "high"
    },
    {
      "id": "DR-f2c5373cdc9d0743",
      "pattern": "\\b(?:XX|X|N)\\s*%",
      "matchType": "regex",
      "category": "placeholder_metric",
      "severity": "high"
    },
    {
      "id": "DR-f3997f3e26fcfdbb",
      "pattern": "now more than ever",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f40f72e78af46dbf",
      "pattern": "with a keen eye for",
      "matchType": "literal",
      "category": "boilerplate",
      "severity": "medium"
    },
    {
      "id": "DR-f45e52ac745aa6cc",
      "pattern": "smell of ozone",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f4d27085501aa05d",
      "pattern": "contentreference",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "high"
    },
    {
      "id": "DR-f5b96a1568d0d0b4",
      "pattern": "should you have any questions",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f6554349385fab21",
      "pattern": "enhanced",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f6db2f4f2aa51592",
      "pattern": "solidifies its position as",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-f7fca64c5e587232",
      "pattern": "where innovation meets",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-faf2dbda401df365",
      "pattern": "i hope this message finds you well",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-fafa3ff8affd8cb0",
      "pattern": "here's what you need to know",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-fb8d25edd3e48991",
      "pattern": "i trust this email finds you well",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-fc4e712581ee2fe6",
      "pattern": "plays a pivotal role",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-fdc6e1ae2551ebb5",
      "pattern": "here's why that matters:",
      "matchType": "literal",
      "category": "assistant_residue",
      "severity": "low"
    },
    {
      "id": "DR-fe0fef94d7be4cf7",
      "pattern": "leaves a lasting impression",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    },
    {
      "id": "DR-ff20130f788c4694",
      "pattern": "there are several considerations",
      "matchType": "literal",
      "category": "vocabulary",
      "severity": "low"
    }
  ]
};
