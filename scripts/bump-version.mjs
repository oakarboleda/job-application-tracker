// Bumps the version in manifest.json and package.json and prints the new version.
// Usage: node scripts/bump-version.mjs [patch|minor|major]
import { readFileSync, writeFileSync } from "node:fs";

const part = process.argv[2] ?? "patch";
if (!["patch", "minor", "major"].includes(part)) {
  throw new Error(`Unknown bump type "${part}". Use patch, minor, or major.`);
}

const files = ["manifest.json", "package.json"];
const versionPattern = /"version":\s*"(\d+)\.(\d+)\.(\d+)"/;

const [major, minor, patch] = versionPattern
  .exec(readFileSync("manifest.json", "utf8"))
  .slice(1)
  .map(Number);

const next = {
  major: [major + 1, 0, 0],
  minor: [major, minor + 1, 0],
  patch: [major, minor, patch + 1],
}[part].join(".");

for (const file of files) {
  const text = readFileSync(file, "utf8");
  writeFileSync(file, text.replace(versionPattern, `"version": "${next}"`));
}

process.stdout.write(`${next}\n`);
