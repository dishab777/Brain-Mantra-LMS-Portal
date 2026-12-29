# Phase 4 CW PDF workflow

This is the standard operating procedure for every Phase 4 Coursework (CW) PDF, including a request such as “Add this PDF to Phase 4 CW as the next lesson, following the established workflow.” A PDF upload alone does not authorize an import unless the accompanying request establishes that intent. Apply this procedure even if the user does not repeat the details. Do not assume a particular PDF layout or lesson number.

## Readiness gate

The requirements below describe the target behavior, not a claim that it is already implemented. Check the current implementation and deployed database before each import. A lesson is not ready for student use if any question is missing or unresolved, the answer key is not independently verified, duplicate or placement checks are inconclusive, or a critical requirement fails. Keep it unpublished and report the blocker. Never expose keys or review artifacts containing keys in a student-facing API, page, or public repository.

As of this document's creation, shared worksheet infrastructure exists, but it does **not** satisfy this entire workflow. See the implementation audit below; recheck it before relying on it.

## 1. Inspect the source

1. Acquire the specific uploaded PDF through the authorized file library. Record the filename, a SHA-256 digest, page count, and source identifier in the private import record. Read every page and visually inspect every page, especially scans, handwriting, images, diagrams, grids, tables, symbols, and expressions. Extracted text or OCR alone is insufficient. Compare extraction with the page image.
2. Record the printed lesson number, ordered sections and their page references, question sequence and counts, ideal time, and maximum marks, including missing or illegible values. Record exactly what the source says separately from the LMS lesson number. Inspect every new or unfamiliar activity; include it if it is an eligible mathematical exercise.
3. Exclude **Just a Minute**, **Listen**, **Speed Writing**, and **Circular Sums**; record each excluded section and reason. Include all other eligible activities. If eligibility or source content cannot be resolved, flag it rather than guessing or silently excluding it.

## 2. Transcribe and verify

1. Preserve source groupings, order, question count, signs, operators, numbers, and expressions. Do not simplify, replace, invent, or omit questions. Preserve source ideal times and marks when given; do not invent missing values. Preserve puzzles as grids and verify all stated relationships.
2. Label Abacus questions A1, A2, A3…; Visual questions V1, V2, V3…; Multiplication and Division separately 1, 2, 3…. Restart numbering where the source's section or lesson boundaries require it. Retain source identifiers in the private transcription and map them to LMS positions.
3. Independently calculate each answer, including negatives and puzzle constraints. Handwriting is evidence, not ground truth. Cross-check calculations independently and document discrepancies, ambiguous symbols, non-unique solutions, and unreadable questions by page and question identifier. Never invent an answer. An unresolved question requires admin review and must not be published as automatically gradable. Verify per-question and section marks add to the source totals; if the allocation cannot be established, flag it.
4. Keep the transcription, key, verification evidence, source metadata, and any reports containing answers in access-controlled storage. Do not place keys in frontend bundles, student-facing APIs, logs, or a public Git repository. Confirm RLS and role permissions in the target environment.

## 3. Inspect existing data and prevent duplicates

1. Identify the correct target environment and Phase 4 course and its CW structure. Inspect existing lesson numbers, modules, worksheets, sections, questions, versions, and existing import records. Confirm the next sequential lesson number; do not presume Lesson 1. If the printed number differs from the next LMS number, resolve the discrepancy before writing.
2. Compare source digest and identifiers, lesson number, section groupings, question positions and normalized content against existing records. A digest match identifies an exact file duplicate, but a changed PDF may still duplicate existing material. Report the evidence. Do not import if the check is inconclusive.
3. If an existing lesson or questions match, determine whether this is a duplicate, additional document, or explicitly requested replacement. Ask for clarification if the intent cannot be established. Never automatically overwrite. A replacement must use versioned content and preserve historic attempts, submissions, scores, and their original assessment versions.
4. Use a repeatable, transactional import with unique constraints and concurrency-safe checks; record immutable source and import identifiers. Preview changes and counts before mutation; roll back on any failure. Do not infer an import is idempotent merely because a script can be rerun. Preserve all existing courses, lessons, records, submissions and scores. Do not apply unreviewed migrations or change the target environment by assumption.

## 4. Use shared LMS infrastructure

Use existing course, module, lesson, worksheet, question-version, section, attempt and evaluation facilities. A reusable import format should represent source IDs, page references, lesson and section ordering, section type, layout, ideal seconds, marks, questions, independently verified answers and review status; it must support new layouts without lesson-specific application code. Treat answers as private data. Validate the import before committing a single transaction. Do not create a parallel assessment system.

Inspect the actual schema and published content model first: `lessons` and `worksheets` are distinct, and worksheet-to-lesson association must be established correctly rather than assumed. Use safe migrations and versioned updates. Make required shared improvements before publishing; verify they apply to future lessons without altering unrelated coursework.

## 5. Required assessment behavior

- **Saving:** debounce typing, persist server-side, restore after refresh/navigation, and prevent mutations of submitted or locked sections and questions. Do not require a Save Draft button. Handle failed and out-of-order saves visibly.
- **Scoring:** verify and score on the backend using private keys; submit each applicable section, lock it, and persist marks. Preserve submitted and unattempted responses. Do not publish unresolved answers as automatically gradable.
- **Regular CW timing:** show Ideal Time and a per-section stopwatch. Start it when scrolling activates the section; save the authoritative start and finish server-side, independently per section, and restore elapsed time after refresh. Stop on submission.
- **Grading Sections in all phases:** show a strict countdown, not the regular stopwatch interface. Start automatically on activation, persist the server-side deadline, reject late writes on the backend, automatically submit attempted answers at expiry, and lock blanks. Refresh, multiple tabs, disconnection, or delayed clients must not extend the deadline. Ensure expired work is finalized even if the student never revisits it.
- **Attempts:** allow at most three incorrect attempts per sum; immediately show correct/incorrect status, persist attempts, lock after correct or three incorrect attempts, and do not reveal the key prematurely. Enforce limits server-side across refreshes and concurrent sessions. Define and test how checking and autosave interact so intermediate keystrokes do not consume attempts.
- **Presentation:** Abacus and Visual one question at a time; Multiplication and Division one or ten at a time according to the source; puzzles retain their grids and validate relationships. Preserve section order and independent numbering.
- **Scoresheets:** provide an individual scoresheet for every grading section, and an overall score separately. Show section name, attempted/total, correct/total, incorrect, unattempted, obtained/maximum marks, ideal time and actual time where applicable. Enforce existing student, teacher and admin role permissions.
- **Admin portal:** show existing courses, Phase 4 lessons and CW sections, question counts, ideal times, maximum marks, verification status, submissions, individual scoresheets, assessment status and completion time. Do not grant student access to keys.

## 6. Test and report each import

Before declaring readiness, compare the complete transcribed count and order against every source page and independently verify every key. Test duplicate re-import and concurrent import, correct and incorrect answers including signs, retries across refresh, save failures, locking, individual section and overall results, source-specific puzzle layout, and role isolation. Test stopwatch activation and persistence, countdown expiry including refresh and offline return, rejection of late saves, automatic finalization without another visit, and access to each scoresheet. Run appropriate automated tests and relevant repository lint/build checks. Verify existing lessons and historical records remain intact in the target environment; do not claim this from repository inspection alone.

Produce an import quality-control report recording:

1. PDF filename, source identifier and digest; phase and LMS lesson number (plus printed number if different).
2. Page count and confirmation of visual inspection; identified sections and excluded sections with reasons.
3. Per included section: source pages, question count, ideal time, maximum marks and answer-key verification status.
4. Questions requiring admin review and the reason, without exposing keys to unauthorized users.
5. Database records created or changed, identifiers and counts, target environment, duplicate checks and their results.
6. Functional/security tests performed and outcomes; any untested behavior or outstanding defects.
7. Status: ready, draft/review required, duplicate/no change, or blocked. Never mark ready if the readiness gate fails.

## Implementation audit at creation

Repository inspection found existing debounced answer queues, server-side assessment actions, section timing records, retry records and score calculations in `src/lib/assessment/`, the student worksheet UI, and the Supabase migrations dated 20261228. These require deployment and behavior verification; repository code alone does not establish production state.

Known gaps include: sections currently require an **Enter section** button rather than scroll activation; all questions render together instead of respecting `presentation`; check feedback requires a button and is not immediate; server-side deadline finalization is triggered by a subsequent request rather than proven background execution; and the admin builder does not establish a PDF identity, verification status, idempotent import or an explicit lesson association. Teacher access is not established (the admin-console migration disables `is_course_teacher`); admin and teacher section-score visibility must be verified and completed. Score displays need to include the required section time details and correct/total. Puzzle-grid validation and safe handling of unresolved keys require implementation. Review the interactions of worksheet-wide duration and section deadlines before enabling imports. An existing untracked submission draft is not a deployed migration and must not be treated as one.

No generic import script is provided yet: the current schema lacks a verified, concurrency-safe PDF import identity and complete source-to-lesson mapping. Implement and test those shared foundations before using an importer for live data. Do not publish a lesson merely because `admin_build_worksheet` accepts the JSON.
