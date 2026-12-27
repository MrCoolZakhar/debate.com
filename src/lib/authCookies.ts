// Where the sign-in is kept: the same cookies @supabase/ssr writes by itself, plus one thing. A browser that
// refuses cookies (an iPhone with Block All Cookies on) took the sign-in, showed the person as signed in, and
// then every read asked the empty cookie jar and went out signed out: "Your session has expired" on every page,
// for days (three delegates, 22 to 26 Dec 2026). A cookie that does not stick is now remembered by this tab, so
// the person stays signed in until the page is closed or loaded again. Where cookies work, nothing changes.

import type { CookieMethodsBrowser } from '@supabase/ssr';

const notKept = new Map<string, string>();

function readJar(): Map<string, string> {
  const jar = new Map<string, string>();
  if (typeof document === 'undefined') return jar;
  let raw = '';
  try { raw = document.cookie; } catch { return jar; }
  for (const part of raw.split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    if (!name || jar.has(name)) continue;
    const value = part.slice(at + 1).trim().replace(/^"(.*)"$/, '$1');
    try { jar.set(name, decodeURIComponent(value)); } catch { jar.set(name, value); }
  }
  return jar;
}

export const authCookies: CookieMethodsBrowser = {
  getAll() {
    const jar = readJar();
    for (const [name, value] of notKept) if (!jar.has(name)) jar.set(name, value);
    return [...jar].map(([name, value]) => ({ name, value }));
  },
  setAll(list) {
    if (typeof document === 'undefined') return;
    for (const { name, value, options } of list) {
      const maxAge = typeof options?.maxAge === 'number' ? `; Max-Age=${Math.floor(options.maxAge)}` : '';
      try { document.cookie = `${name}=${encodeURIComponent(value)}${maxAge}; Path=${options?.path ?? '/'}; SameSite=Lax`; } catch { /* refused: remembered below */ }
      if (value && readJar().get(name) !== value) notKept.set(name, value);
      else notKept.delete(name);
    }
  },
};
