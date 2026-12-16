/** Returns the explicit public origin for server-initiated email redirects. */
export function getAppUrl() {
  const url = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "");
  if (url) return url;
  if (process.env.NODE_ENV === "development") return "http://localhost:3000";
  throw new Error("NEXT_PUBLIC_APP_URL must be set to the production BrainMantra LMS URL.");
}
