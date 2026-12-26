import "server-only";

/** Auth settings are public; only the provider's availability is returned to the page. */
export async function googleSignInAvailable(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return false;
  try {
    const response = await fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const settings: unknown = await response.json();
    return typeof settings === "object" && settings !== null && "external" in settings && typeof settings.external === "object" && settings.external !== null && "google" in settings.external && settings.external.google === true;
  } catch {
    return false;
  }
}
