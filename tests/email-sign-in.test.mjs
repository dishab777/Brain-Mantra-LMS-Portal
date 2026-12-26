import test from "node:test";
import assert from "node:assert/strict";
import { requestEmailSignIn } from "../src/lib/email-sign-in.ts";

test("email fallback uses the existing-account flow and exact callback", async () => {
  let request;
  const client = { auth: { signInWithOtp: async (args) => { request = args; return { error: null }; } } };
  await requestEmailSignIn(client, " student@example.test ", "http://localhost:3000");
  assert.deepEqual(request, {
    email: "student@example.test",
    options: { shouldCreateUser: false, emailRedirectTo: "http://localhost:3000/auth/callback" },
  });
});

test("provider responses do not expose account existence", async () => {
  const client = { auth: { signInWithOtp: async () => ({ error: { message: "unknown account" } }) } };
  assert.equal(await requestEmailSignIn(client, "student@example.test", "https://example.test"), undefined);
});
