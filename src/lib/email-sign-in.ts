type EmailSignInClient = {
  auth: {
    signInWithOtp: (args: {
      email: string;
      options: { shouldCreateUser: false; emailRedirectTo: string };
    }) => PromiseLike<unknown>;
  };
};

// Request a link only for an existing account. Do not expose provider errors,
// which can reveal whether the email is registered.
export async function requestEmailSignIn(client: EmailSignInClient, email: string, origin: string) {
  await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` },
  });
}
