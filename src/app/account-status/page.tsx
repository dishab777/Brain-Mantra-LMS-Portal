import { signOut } from "@/app/auth/sign-out/actions";
import { requireUser } from "@/lib/auth";

export const instant = false;

export default async function AccountStatus() {
  await requireUser(["teacher"]);
  return <main className="mx-auto max-w-xl space-y-4 p-8">
    <h1 className="text-2xl font-bold">Contact your academy</h1>
    <p>Your account is active. Contact your academy about access to the LMS.</p>
    <form action={signOut}><button className="rounded-lg bg-orange-700 px-4 py-2 font-semibold text-white">Sign out</button></form>
  </main>;
}
