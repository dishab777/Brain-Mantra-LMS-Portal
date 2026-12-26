import test from "node:test";
import assert from "node:assert/strict";
import { calculateAssessmentResult, passingThreshold } from "../src/lib/assessment/scoring.ts";

test("most specific passing threshold wins, including zero", () => {
  assert.equal(passingThreshold(70, null, null), 70);
  assert.equal(passingThreshold(70, 75, null), 75);
  assert.equal(passingThreshold(70, 75, 0), 0);
});

test("exactly 70 percent passes while a lower score fails", () => {
  assert.equal(calculateAssessmentResult([{ earned: 7, possible: 10 }], 70).passed, true);
  assert.equal(calculateAssessmentResult([{ earned: 6, possible: 10 }], 70).passed, false);
});

test("ungraded subjective answers keep the entire result pending", () => {
  assert.deepEqual(calculateAssessmentResult([{ earned: 7, possible: 10 }, { earned: null, possible: 5 }], 70), { status: "pending", earned: 7, possible: 15, pending: 1 });
});

test("invalid and empty scores cannot become a final grade", () => {
  assert.throws(() => calculateAssessmentResult([], 70), RangeError);
  assert.throws(() => calculateAssessmentResult([{ earned: 11, possible: 10 }], 70), RangeError);
  assert.throws(() => passingThreshold(70, null, 101), RangeError);
});
