import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { handle, setup } from "../src/lib/student-password.ts";

test("student login accepts normalized handles only", () => {
  assert.equal(handle.parse(" BM012345ABCDEF "), "bm012345abcdef");
  for (const invalid of ["a@example.test", "admin", "bm123", "bm012345abcdef/"])
    assert.equal(handle.safeParse(invalid).success, false);
});

test("setup rejects mismatches, weak credentials and byte truncation", () => {
  const password = randomUUID();
  assert.ok(setup.safeParse({password, confirmation:password}).success);
  assert.equal(setup.safeParse({password, confirmation:randomUUID()}).success, false);
  for (const bad of ["BM123", "a".repeat(20), password+"🙂".repeat(12)])
    assert.equal(setup.safeParse({password:bad,confirmation:bad}).success,false);
});
