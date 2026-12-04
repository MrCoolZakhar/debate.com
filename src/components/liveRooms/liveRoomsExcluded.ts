// Where no site-wide pop-up opens (live sessions, auth, apply, pay...). Its own file so the
// pop-ups that share the rule do not pull the whole live-rooms gate into their chunk
// (Vercel cost, 4 Dec 2026). Re-exported by LiveRoomsGate for its existing importers.

const EXCLUDED_PREFIXES = [
  '/chair', '/delegate', '/voting', '/advisor', '/join', '/crisis',
  '/auth', '/unsubscribe', '/drafts', '/invites', '/api', '/files', '/i/',
];
export const LIVE_SESSION_PREFIXES = ['/chair', '/delegate', '/voting', '/advisor'];
const EXCLUDED_SEGMENTS = ['/apply', '/pay'];

export function isLiveRoomsExcludedPath(pathname: string | null): boolean {
  if (!pathname) return true;
  if (EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) return true;
  return EXCLUDED_SEGMENTS.some((s) => pathname.includes(s + '/') || pathname.endsWith(s));
}
