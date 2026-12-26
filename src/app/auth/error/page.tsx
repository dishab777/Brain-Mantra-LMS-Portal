import { signOut } from "@/app/auth/sign-out/actions";
import { safeAuthErrorReason, type AuthErrorReason } from "@/lib/auth-errors";

export const instant = false;
const messages: Record<AuthErrorReason, { title: string; body: string }> = {
  link: { title: "This sign-in link can’t be used", body: "It may have expired, already been used, or been opened on a different browser or device. Request a new link and open it in the same browser." },
  cancelled: { title: "Sign-in was cancelled", body: "You can return to sign in and try Google or email again." },
  provider: { title: "Google sign-in is unavailable", body: "Please try email sign-in or contact the academy if the problem continues." },
  session: { title: "We couldn’t complete sign-in", body: "The sign-in link may be invalid or no longer usable. Request a new link and open it in the same browser." },
  account: { title: "Your account needs attention", body: "Your profile may be unavailable or your account may be inactive. Contact the academy before trying again." },
  service: { title: "Sign-in is temporarily unavailable", body: "We couldn’t reach the account service. Please try again later or contact the academy." },
};

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const message = messages[safeAuthErrorReason(reason)];
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-6"><section className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm"><p className="text-3xl" aria-hidden="true">🔐</p><h1 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-extrabold">{message.title}</h1><p className="mt-3 leading-7 text-slate-600">{message.body}</p><form action={signOut}><button className="mt-6 rounded-xl bg-[#ff714b] px-5 py-3 font-bold text-white">Return to sign in</button></form></section></main>;
}
