/** Result status stays pending until every manually graded response is evaluated. */
export type ScoreItem = { earned: number | null; possible: number };
export type AssessmentResult =
  | { status: "pending"; earned: number; possible: number; pending: number }
  | { status: "graded"; earned: number; possible: number; percentage: number; passed: boolean };

/** Worksheet threshold overrides course threshold, which overrides academy default. */
export function passingThreshold(academy: number, course: number | null, worksheet: number | null): number {
  const threshold = worksheet ?? course ?? academy;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) throw new RangeError("Invalid passing threshold");
  return threshold;
}

export function calculateAssessmentResult(items: readonly ScoreItem[], threshold: number): AssessmentResult {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) throw new RangeError("Invalid passing threshold");
  let earned = 0; let possible = 0; let pending = 0;
  for (const item of items) {
    if (!Number.isFinite(item.possible) || item.possible <= 0 || (item.earned !== null && (!Number.isFinite(item.earned) || item.earned < 0 || item.earned > item.possible))) throw new RangeError("Invalid marks");
    possible += item.possible;
    if (item.earned === null) pending++; else earned += item.earned;
  }
  if (possible === 0) throw new RangeError("An assessment must have marks available");
  if (pending > 0) return { status: "pending", earned, possible, pending };
  const percentage = earned / possible * 100;
  return { status: "graded", earned, possible, percentage, passed: percentage >= threshold };
}
