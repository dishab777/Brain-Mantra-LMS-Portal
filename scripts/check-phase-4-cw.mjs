
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const text = z.string().trim().min(1);
const page = z.number().int().positive();
const marks = z.number().nonnegative().max(99999).refine(
  value => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001,
);
const pages = z.array(page).nonempty();
const review = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("verified"),
    answer: z.union([text, z.number(), z.boolean(), z.array(z.json()).nonempty(), z.record(text, z.json())]),
    evidence: text,
  }),
  z.strictObject({ status: z.literal("review"), reason: text }),
]);
const question = z.strictObject({
  label: text, page, prompt: text, marks: marks.nullable(), verification: review,
  grid: z.array(z.array(z.json()).nonempty()).nonempty().optional(),
});
const section = z.strictObject({
  id: text, title: text, pages,
  kind: z.enum(["abacus", "visual", "multiplication", "division", "puzzle", "other"]),
  mode: z.enum(["practice", "grading"]),
  presentation: z.enum(["single", "ten", "grid", "source"]),
  idealSeconds: z.number().int().positive().nullable(),
  maxMarks: marks.nullable(), sourceQuestionCount: page, questions: z.array(question).nonempty(),
});
const excludedTitles = ["just a minute", "listen", "speed writing", "circular sums"];
const manifestSchema = z.strictObject({
  version: z.literal(1),
  source: z.strictObject({
    filename: text, id: text, sha256: z.string().regex(/^[a-f0-9]{64}$/),
    pageCount: page, inspectedPages: pages,
  }),
  lesson: z.strictObject({ printedNumber: text.nullable(), number: page }),
  sections: z.array(section).nonempty(),
  excluded: z.array(z.strictObject({ title: text, pages, reason: text })),
});

export function checkManifest(input, pdf) {
  const parsed = manifestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      status: "invalid",
      issues: parsed.error.issues.map(issue => "Invalid or missing field: " + (issue.path.join(".") || "manifest")),
    };
  }

  const { source, lesson, sections, excluded } = parsed.data;
  const issues = [];
  if (createHash("sha256").update(pdf).digest("hex") !== source.sha256) {
    issues.push("The PDF digest does not match the manifest.");
  }
  if (source.inspectedPages.length !== source.pageCount ||
    source.inspectedPages.some((number, index) => number !== index + 1)) {
    issues.push("Record visual inspection for every page in order.");
  }
  for (const [index, item] of excluded.entries()) {
    if (!excludedTitles.includes(item.title.toLowerCase()) || item.pages.some(number => number > source.pageCount)) {
      issues.push("Check the activity and page references in exclusion " + (index + 1) + ".");
    }
  }

  const ids = new Set();
  const report = sections.map((item, sectionIndex) => {
    const location = "Section " + (sectionIndex + 1);
    if (ids.has(item.id)) issues.push(location + " repeats a section ID.");
    ids.add(item.id);
    if (excludedTitles.includes(item.title.toLowerCase())) issues.push(location + " is an excluded activity.");
    if (item.pages.some(number => number > source.pageCount)) issues.push(location + " references a page outside the PDF.");
    if (item.sourceQuestionCount !== item.questions.length) issues.push(location + " has a question count mismatch.");
    if (item.mode === "grading" && item.idealSeconds === null) issues.push(location + " needs a verified countdown duration.");
    if (["abacus", "visual"].includes(item.kind) && item.presentation !== "single") {
      issues.push(location + " must show one question at a time.");
    }
    if (["multiplication", "division"].includes(item.kind) && !["single", "ten"].includes(item.presentation)) {
      issues.push(location + " must show one or ten questions at a time.");
    }

    const reviewPositions = [];
    const labels = new Set();
    for (const [index, entry] of item.questions.entries()) {
      const questionLocation = location + ", question " + (index + 1);
      if (!item.pages.includes(entry.page)) issues.push(questionLocation + " has an unexpected page.");
      if (labels.has(entry.label)) issues.push(questionLocation + " repeats a question label.");
      labels.add(entry.label);
      const prefix = { abacus: "A", visual: "V", multiplication: "", division: "" }[item.kind];
      if (prefix !== undefined && entry.label !== prefix + (index + 1)) {
        issues.push(questionLocation + " has an incorrect sequential label.");
      }
      if (item.kind === "puzzle" && (item.presentation !== "grid" ||
        !entry.grid || entry.grid.some(row => row.length !== entry.grid[0].length))) {
        issues.push(questionLocation + " needs its source grid.");
      }
      if (entry.verification.status === "review") reviewPositions.push(index + 1);
    }

    if (item.maxMarks !== null && (item.questions.some(entry => entry.marks === null) ||
      item.questions.reduce((total, entry) => total + Math.round((entry.marks ?? 0) * 100), 0) !==
        Math.round(item.maxMarks * 100))) {
      issues.push(location + " has missing marks or a section total mismatch.");
    }
    return {
      position: sectionIndex + 1, pages: item.pages, questions: item.questions.length,
      idealSeconds: item.idealSeconds, maxMarks: item.maxMarks, reviewPositions,
    };
  });

  return {
    status: issues.length ? "invalid" : report.some(item => item.reviewPositions.length) ? "review required" : "preflight passed",
    phase: 4, lesson: lesson.number, sourceSha256: source.sha256,
    inspectedPages: source.inspectedPages.length, excludedSections: excluded.length, sections: report, issues,
  };
}

async function main() {
  const [pdfPath, manifestPath] = process.argv.slice(2);
  if (!pdfPath || !manifestPath || process.argv.length !== 4) {
    console.error("Usage: node scripts/check-phase-4-cw.mjs <source.pdf> <private-manifest.json>");
    process.exitCode = 1;
    return;
  }
  try {
    const [pdf, manifest] = await Promise.all([readFile(pdfPath), readFile(manifestPath, "utf8")]);
    if (!pdf.subarray(0, 1024).includes(Buffer.from("%PDF-"))) {
      throw new Error();
    }
    const report = checkManifest(JSON.parse(manifest.replace(/^\uFEFF/, "")), pdf);
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "preflight passed") process.exitCode = 1;
  } catch {
    console.error("Could not read a PDF and JSON manifest from the supplied paths.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
