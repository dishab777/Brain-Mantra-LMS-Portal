import test from "node:test";
import assert from "node:assert/strict";
import { callbackErrorReason, safeAuthErrorReason } from "../src/lib/auth-errors.ts";

test("known callback failures map to useful, fixed categories", () => {
  assert.equal(callbackErrorReason("access_denied", null), "cancelled");
  assert.equal(callbackErrorReason(null, "otp_expired"), "link");
  assert.equal(callbackErrorReason(null, "flow_state_not_found"), "link");
  assert.equal(callbackErrorReason(null, "pkce_code_verifier_not_found"), "link");
  assert.equal(callbackErrorReason(null, "provider_disabled"), "provider");
});

test("untrusted error text and redirect-like values are never passed through", () => {
  assert.equal(callbackErrorReason("token-or-provider-detail", "unrecognized-secret"), "session");
  assert.equal(safeAuthErrorReason("https://example.test"), "session");
  assert.equal(safeAuthErrorReason("account"), "account");
});
