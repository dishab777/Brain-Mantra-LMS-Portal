
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { checkManifest } from "../scripts/check-phase-4-cw.mjs";

const pdf = Buffer.from("%PDF-1.7 test input");
function manifest() {
  return {
    version: 1,
    source: { filename: "fixture.pdf", id: "fixture", pageCount: 1, inspectedPages: [1],
      sha256: createHash("sha256").update(pdf).digest("hex") },
    lesson: { printedNumber: "2", number: 2 },
    sections: [{
      id: "one", title: "Abacus", kind: "abacus", mode: "practice", presentation: "single",
      pages: [1], idealSeconds: 30, maxMarks: 1, sourceQuestionCount: 1,
      questions: [{ label: "A1", page: 1, prompt: "-2 + 1", marks: 1,
        verification: { status: "verified", answer: -1, evidence: "Independently computed" } }],
    }],
    excluded: [],
  };
}

test("accepts a reviewed transcription without reporting its prompts or keys", () => {
  const report = checkManifest(manifest(), pdf);
  assert.equal(report.status, "preflight passed");
  assert.equal(report.sections[0].questions, 1);
  assert.doesNotMatch(JSON.stringify(report), /answer|computed|prompt/i);
});

test("flags unresolved items without releasing the review notes", () => {
  const input = manifest();
  input.sections[0].questions[0].verification = { status: "review", reason: "Private note" };
  const report = checkManifest(input, pdf);
  assert.equal(report.status, "review required");
  assert.deepEqual(report.sections[0].reviewPositions, [1]);
  assert.doesNotMatch(JSON.stringify(report), /Private note/);
});

test("rejects a changed PDF, incomplete page inspection, and a count or marks mismatch", () => {
  const input = manifest();
  input.source.pageCount = 2;
  input.sections[0].maxMarks = 2;
  input.sections[0].sourceQuestionCount = 2;
  const result = checkManifest(input, Buffer.from("%PDF-1.7 revised"));
  assert.equal(result.status, "invalid");
  assert.equal(result.issues.length, 4);
});

test("rejects wrong labels, excluded activities, grading without timing, and missing puzzle grids", () => {
  const input = manifest();
  input.sections[0].title = "Speed Writing";
  input.sections[0].mode = "grading";
  input.sections[0].idealSeconds = null;
  input.sections[0].questions[0].label = "V1";
  input.sections.push({ ...input.sections[0], title: "Puzzle", id: "two", kind: "puzzle", presentation: "grid" });
  const result = checkManifest(input, pdf);
  assert.equal(result.status, "invalid");
  for (const description of [/excluded/, /countdown/, /sequential label/, /source grid/]) {
    assert(result.issues.some(issue => description.test(issue)));
  }
});
