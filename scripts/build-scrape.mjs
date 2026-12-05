import * as esbuild from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const entry = path.join(root, "../src/job-scrape-inject.ts");
const outfile = path.join(root, "../dist/job-scrape-inject.js");

await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  outfile,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  legalComments: "none",
});

console.log(`Bundled job scrape inject → ${path.relative(path.join(root, ".."), outfile)}`);
