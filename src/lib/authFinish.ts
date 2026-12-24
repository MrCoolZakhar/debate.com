// The two rules every way of signing in shares: which accounts still get the
// sign-up questions, and how a page is asked to open them. Used by the sign-up
// pop-up, /auth/callback and /auth/confirm, so a person who confirms by email
// gets the same questions as everyone else (Peter, 23 Dec 2026). No imports, so
// the server route can use it too.

const NEW_ACCOUNT_MS = 24 * 60 * 60 * 1000;

/** Made, or confirmed by email, in the last day. Older accounts are not asked again. */
export function isNewAccount(user: { created_at?: string | null; email_confirmed_at?: string | null }): boolean {
  return [user.created_at, user.email_confirmed_at].some((at) => !!at && Date.now() - Date.parse(at) < NEW_ACCOUNT_MS);
}

/** `next` with `auth=finish` added, keeping its own query and hash: the page opens
 *  the pop-up on "Finish signing up", then the questions. */
export function withAuthFinish(next: string): string {
  // The old questionnaire page only sends people on, so it is never the destination.
  const to = next.startsWith('/auth/onboarding') ? '/' : next;
  const hashAt = to.indexOf('#');
  const path = hashAt === -1 ? to : to.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : to.slice(hashAt);
  return `${path}${path.includes('?') ? '&' : '?'}auth=finish${hash}`;
}
