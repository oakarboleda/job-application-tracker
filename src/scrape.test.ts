import assert from "node:assert/strict";
import { test } from "node:test";
import { capturedJobFromExtract, htmlToPlainText, splitJobDescription } from "./scrape.js";

test("htmlToPlainText keeps list-like structure", () => {
  const text = htmlToPlainText("<p>Intro</p><ul><li>React</li><li>TypeScript</li></ul>");
  assert.match(text, /Intro/);
  assert.match(text, /• React/);
  assert.match(text, /• TypeScript/);
});

test("splitJobDescription separates required and preferred sections", () => {
  const split = splitJobDescription(`About the role
Build products.

Required qualifications:
• 5 years React
• TypeScript

Preferred qualifications:
• GraphQL
• AWS
`);
  assert.match(split.requiredQualifications, /React/);
  assert.match(split.requiredQualifications, /TypeScript/);
  assert.doesNotMatch(split.requiredQualifications, /GraphQL/);
  assert.match(split.preferredQualifications, /GraphQL/);
  assert.match(split.preferredQualifications, /AWS/);
  assert.match(split.jobDescription, /About the role/);
});

test("splitJobDescription falls back to full text as required", () => {
  const split = splitJobDescription("Must know JavaScript and ship features.");
  assert.equal(split.requiredQualifications, "Must know JavaScript and ship features.");
  assert.equal(split.preferredQualifications, "");
});

test("capturedJobFromExtract uses JSON-LD description and page sections", () => {
  const captured = capturedJobFromExtract({
    url: "https://example.com/jobs/1?utm_source=x",
    jsonLdText: [
      JSON.stringify({
        "@type": "JobPosting",
        title: "Senior Engineer",
        description: "<p>We need builders.</p><p>Required qualifications</p><ul><li>React</li></ul>",
        hiringOrganization: { name: "Acme" },
        jobLocation: {
          "@type": "Place",
          address: { addressLocality: "Austin", addressRegion: "TX", addressCountry: "US" },
        },
        industry: "Software",
      }),
    ],
    metaOgTitle: "",
    metaDescription: "",
    h1: "",
    descriptionHtml: "",
    descriptionText: "",
    sectionBlocks: [
      { heading: "Preferred qualifications", text: "GraphQL experience" },
    ],
  });

  assert.equal(captured.company, "Acme");
  assert.equal(captured.role, "Senior Engineer");
  assert.equal(captured.url, "https://example.com/jobs/1");
  assert.match(captured.location, /Austin/);
  assert.match(captured.jobDescription, /builders|React/i);
  assert.match(captured.preferredQualifications, /GraphQL/);
});
