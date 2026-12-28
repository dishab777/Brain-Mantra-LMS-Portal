import test from "node:test";
import assert from "node:assert/strict";
import { AnswerSaveQueue } from "../src/lib/assessment/save-queue.ts";

test("submission waits for the latest edit while an earlier save runs", async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const saved = [];
  const queue = new AnswerSaveQueue(0, async value => { await gate; saved.push(value); }, () => {});
  queue.update("one");
  void queue.flush();
  queue.update("two");
  const complete = queue.drain();
  release();
  assert.equal(await complete, true);
  assert.deepEqual(saved, ["one","two"]);
});

test("failed persistence blocks submission", async () => {
  const queue = new AnswerSaveQueue(0, async () => { throw Error(); }, () => {});
  queue.update("pending");
  assert.equal(await queue.drain(), false);
});
