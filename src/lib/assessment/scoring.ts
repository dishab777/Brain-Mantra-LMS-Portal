/** Result status stays pending until every manually graded response is evaluated. */
export type ScoreItem = { earned: number | null; possible: number };
export type AssessmentResult =
  | { status: "pending"; earned: number; possible: number; pending: number }
  | { status: "graded"; earned: number; possible: number; percentage: number; passed: boolean };

/** Marks and thresholds are stored as PostgreSQL numeric values with two decimal places. */
function hundredths(value: number): number {
  const scaled = Math.round(value * 100);
  if (!Number.isFinite(value) || !Number.isSafeInteger(scaled) || Math.abs(value - scaled / 100) > 1e-9) throw new RangeError("Values must have at most two decimal places");
  return scaled;
}

/** Worksheet threshold overrides course threshold, which overrides academy default. */
export function passingThreshold(academy: number, course: number | null, worksheet: number | null): number {
  const threshold = worksheet ?? course ?? academy;
  if (threshold < 0 || threshold > 100) throw new RangeError("Invalid passing threshold");
  hundredths(threshold);
  return threshold;
}

export function calculateAssessmentResult(items: readonly ScoreItem[], threshold: number): AssessmentResult {
  const thresholdUnits = hundredths(passingThreshold(threshold, null, null));
  let earnedUnits = 0; let possibleUnits = 0; let pending = 0;
  for (const item of items) {
    const possible = hundredths(item.possible);
    const earned = item.earned === null ? null : hundredths(item.earned);
    if (possible <= 0 || (earned !== null && (earned < 0 || earned > possible))) throw new RangeError("Invalid marks");
    possibleUnits += possible;
    if (earned === null) pending++; else earnedUnits += earned;
    if (!Number.isSafeInteger(possibleUnits) || !Number.isSafeInteger(earnedUnits)) throw new RangeError("Assessment marks exceed supported precision");
  }
  if (possibleUnits === 0) throw new RangeError("An assessment must have marks available");
  const earned = earnedUnits / 100; const possible = possibleUnits / 100;
  if (pending > 0) return { status: "pending", earned, possible, pending };
  // Integer cross-multiplication prevents an exact threshold being rounded below itself.
  const passed = BigInt(earnedUnits) * BigInt(10000) >= BigInt(thresholdUnits) * BigInt(possibleUnits);
  const percentage = Number((BigInt(earnedUnits) * BigInt(100000000)) / BigInt(possibleUnits)) / 1000000;
  return { status: "graded", earned, possible, percentage, passed };
}
