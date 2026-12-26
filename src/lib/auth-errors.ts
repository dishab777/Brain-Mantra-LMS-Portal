export type AuthErrorReason = "link" | "cancelled" | "provider" | "session" | "account" | "service";

/** Only map known public error codes; never render provider-supplied descriptions. */
export function callbackErrorReason(error: string | null, code: string | null): AuthErrorReason {
  if (error === "access_denied" || code === "access_denied") return "cancelled";
  if (code === "provider_disabled") return "provider";
  if (code === "otp_expired" || code === "flow_state_expired" || code === "flow_state_not_found" || code === "bad_code_verifier" || code === "pkce_code_verifier_not_found") return "link";
  return "session";
}

export function safeAuthErrorReason(reason: string | undefined): AuthErrorReason {
  return reason === "link" || reason === "cancelled" || reason === "provider" || reason === "session" || reason === "account" || reason === "service" ? reason : "session";
}
