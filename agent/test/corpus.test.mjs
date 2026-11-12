import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { STUDY_POLICY } from "@contoso/shared";
import { loadCorpus, markdownChunks, policyChunks, policyFacts } from "../src/corpus.ts";

// Anchored to this file so the tests pass from any working directory.
const DOCS_DIR = path.resolve(import.meta.dirname, "../../docs");

test("markdown is split on second-level headings with identifiers derived from the heading", () => {
  const chunks = markdownChunks("handbook.md", [
    "# Title",
    "intro prose that belongs to no section",
    "## How much notice",
    "At least five calendar days.",
    "## Choosing coverage",
    "Pick a colleague.",
    "## Empty section",
  ].join("\n\n"));
  assert.deepEqual(chunks.map(chunk => chunk.id), ["handbook#how-much-notice", "handbook#choosing-coverage"]);
  assert.equal(chunks[0].source, "Title");
  assert.equal(chunks[0].heading, "How much notice");
  // The heading is part of the embedded text so that it influences retrieval.
  assert.match(chunks[0].text, /^How much notice\n\nAt least five calendar days\.$/);
});

test("chunk identifiers are stable when a document is reordered", () => {
  const a = markdownChunks("d.md", "# T\n\n## One\n\nalpha\n\n## Two\n\nbeta");
  const b = markdownChunks("d.md", "# T\n\n## Two\n\nbeta\n\n## One\n\nalpha");
  assert.deepEqual(
    a.map(chunk => chunk.id).sort(),
    b.map(chunk => chunk.id).sort(),
  );
  assert.equal(a.find(chunk => chunk.id === "d#one").text, b.find(chunk => chunk.id === "d#one").text);
});

test("the corpus combines canonical policy with the docs directory and has unique identifiers", async () => {
  const chunks = await loadCorpus(DOCS_DIR);
  const ids = chunks.map(chunk => chunk.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate chunk identifiers");
  assert.ok(ids.some(id => id.startsWith("policy#")), "policy sections missing");
  assert.ok(ids.some(id => id.startsWith("onboarding-handbook#")), "handbook missing");
  assert.ok(chunks.length >= 12, `expected a corpus of at least 12 chunks, got ${chunks.length}`);
});

test("a missing docs directory degrades to policy-only rather than failing", async () => {
  const chunks = await loadCorpus("./does-not-exist");
  assert.deepEqual(chunks.map(chunk => chunk.id), policyChunks().map(chunk => chunk.id));
});

test("the handbook states the same policy numbers as the canonical policy", async () => {
  // Study validity depends on the documentation and the assistant teaching identical rules.
  const handbook = await readFile(path.join(DOCS_DIR, "onboarding-handbook.md"), "utf8");
  assert.ok(
    handbook.includes(`${STUDY_POLICY.noticeDays} calendar days`),
    "handbook does not state the notice period in calendar days",
  );
  assert.ok(
    handbook.includes(`${STUDY_POLICY.annualAllowance} days`),
    "handbook does not state the annual allowance",
  );
  assert.match(handbook, /not\*{0,2} excluded|not excluded/, "handbook does not state the holiday rule");
});

test("pinned policy facts track the policy constants", () => {
  const facts = policyFacts();
  assert.ok(facts.includes(STUDY_POLICY.referenceDate));
  assert.ok(facts.includes(String(STUDY_POLICY.noticeDays)));
  assert.ok(facts.includes(String(STUDY_POLICY.annualAllowance)));
  const custom = policyFacts({ referenceDate: "2027-01-04", noticeDays: 10, annualAllowance: 30 });
  assert.ok(custom.includes("2027-01-04") && custom.includes("10") && custom.includes("30"));
});
