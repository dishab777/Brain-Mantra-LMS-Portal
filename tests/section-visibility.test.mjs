import assert from "node:assert/strict";
import test from "node:test";
import { visibleHeading } from "../src/lib/assessment/section-visibility.ts";

test("requires at least half of the actual heading within the viewport", () => {
  const rect = { left: 0, right: 100, top: 0, bottom: 40, height: 40, width: 100 };
  assert.equal(visibleHeading(rect, 300, 600), true);
  assert.equal(visibleHeading({ ...rect, top: -21, bottom: 19 }, 300, 600), false);
  assert.equal(visibleHeading({ ...rect, left: 251, right: 351 }, 300, 600), false);
  assert.equal(visibleHeading({ ...rect, top: 601, bottom: 641 }, 300, 600), false);
  assert.equal(visibleHeading({ ...rect, height: 0 }, 300, 600), false);
});
