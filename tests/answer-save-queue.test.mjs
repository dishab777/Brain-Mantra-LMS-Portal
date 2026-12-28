import test from "node:test";
import assert from "node:assert/strict";
import { AnswerSaveQueue } from "../src/lib/assessment/save-queue.ts";

test("serializes edits while a save is in flight", async () => {
  let release;
  const writes = [];
  const gate = new Promise(resolve => { release = resolve; });
  const queue = new AnswerSaveQueue(4, async (value, revision) => {
    writes.push([value, revision]);
    if (writes.length === 1) await gate;
  }, () => {}, 10000);
  queue.update("first");
  const flight = queue.flush();
  queue.update("newer");
  queue.update("latest");
  release();
  await flight;
  assert.deepEqual(writes, [["first", 5], ["latest", 7]]);
  assert.equal(queue.hasUnsavedChanges(), false);
});

test("retains failed edits and retries the latest revision", async () => {
  const writes = [];
  let fail = true;
  const queue = new AnswerSaveQueue(0, async (value, revision) => {
    writes.push([value, revision]);
    if (fail) throw new Error("network");
  }, () => {}, 0);
  queue.update("answer");
  await queue.flush();
  assert.equal(queue.hasUnsavedChanges(), true);
  fail = false;
  queue.retry();
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(queue.hasUnsavedChanges(), false);
  assert.deepEqual(writes, [["answer", 1], ["answer", 1]]);
});

test("rapid edits debounce and saved waits for acknowledgement", async () => {
  const states = [], writes = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const queue = new AnswerSaveQueue(0, async value => { writes.push(value); await gate; }, state => states.push(state), 5);
  for (let i = 1; i <= 20; i++) queue.update(i);
  await new Promise(resolve => setTimeout(resolve, 25));
  assert.deepEqual(writes,[20]);
  assert.equal(states.at(-1), "saving");
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(states.at(-1), "saved");
});
