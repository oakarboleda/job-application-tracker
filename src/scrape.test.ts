import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCapturedJob,
  descriptionFromJsonLd,
  findJobPosting,
  htmlToPlainText,
  splitJobDescription,
} from "./scrape.js";

test("findJobPosting locates JobPosting in @graph", () => {
  const posting = findJobPosting({
    "@graph": [{ "@type": "Organization", name: "Acme" }, { "@type": "JobPosting", title: "Engineer" }],
  });
  assert.equal(posting?.title, "Engineer");
});

test("descriptionFromJsonLd strips HTML", () => {
  const text = descriptionFromJsonLd({
    description: "<p>We need <strong>React</strong>.</p><ul><li>TypeScript</li></ul>",
  });
  assert.match(text, /React/);
  assert.match(text, /TypeScript/);
});

test("splitJobDescription separates required and preferred", () => {
  const split = splitJobDescription(`Intro text.

Required qualifications:
• React
• TypeScript

Preferred qualifications:
• GraphQL
`);
  assert.match(split.requiredQualifications, /React/);
  assert.doesNotMatch(split.requiredQualifications, /GraphQL/);
  assert.match(split.preferredQualifications, /GraphQL/);
});

test("splitJobDescription recognizes common board section titles", () => {
  const split = splitJobDescription(`About the role
Build products.

What We're Looking For
• 5+ years of TypeScript
• Strong system design

Minimum qualifications
• Bachelor's degree

Qualifications
• Experience with React

Nice to have
• GraphQL
`);
  assert.match(split.requiredQualifications, /TypeScript/);
  assert.match(split.requiredQualifications, /Bachelor/);
  assert.match(split.requiredQualifications, /React/);
  assert.doesNotMatch(split.requiredQualifications, /GraphQL/);
  assert.doesNotMatch(split.requiredQualifications, /About the role|Build products/);
  assert.match(split.preferredQualifications, /GraphQL/);
});

test("htmlToPlainText keeps headings as their own lines for splitting", () => {
  const text = htmlToPlainText(
    "<p>Intro</p><h3>What We're Looking For</h3><ul><li>React</li></ul><h3>Nice to have</h3><ul><li>GraphQL</li></ul>",
  );
  const split = splitJobDescription(text);
  assert.match(split.requiredQualifications, /React/);
  assert.match(split.preferredQualifications, /GraphQL/);
});

test("buildCapturedJob marks json-ld source and cleans tracking params", () => {
  const captured = buildCapturedJob({
    posting: {
      "@type": "JobPosting",
      title: "Senior Engineer",
      description: "Required qualifications:\n• JavaScript",
      hiringOrganization: { name: "Acme" },
    },
    h1: "",
    ogTitle: "",
    url: "https://example.com/jobs/1?utm_source=x",
    descriptionText: descriptionFromJsonLd({
      description: "Required qualifications:\n• JavaScript",
    }),
    descriptionSource: "json-ld",
  });
  assert.equal(captured.company, "Acme");
  assert.equal(captured.url, "https://example.com/jobs/1");
  assert.equal(captured.descriptionSource, "json-ld");
  assert.match(captured.requiredQualifications, /JavaScript/);
});

test("htmlToPlainText keeps bullets", () => {
  assert.match(htmlToPlainText("<li>One</li><li>Two</li>"), /• One/);
});
