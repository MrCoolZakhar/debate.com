// ── Is this a person's name? ──────────────────────────────────────────────────
//
// Owner, 11 Oct 2026: "there is quite a few users that don't actually put their
// name in when they register, but rather stuff like MUN Society Taiwan, chair
// ECOSOC and stuff. we need the people's names". Organisers, chairs and
// certificates all read profiles.display_name, so it has to be a person.
//
// ONE rule, used by sign-up ("Finish signing up" in the auth pop-up), the
// profile page and the "What's Your Name?" gate (src/components/NameGate.tsx).
// Since 22 Dec 2026 (Peter) a name is a real first AND last name. The database
// has the same rule as person_name_problem(text) and refuses a bad name on a
// person's own change, application and publish; change both together.
//
// What is refused (case-insensitive, WHOLE words only, so "Chairez" or
// "Clubb" pass):
//   email     an '@' anywhere
//   too_short fewer than 2 letters in total
//   digits    any digit (0-9 or any other script's digits)
//   symbols   anything but letters, spaces, periods, apostrophes and hyphens
//   role      chair, co-chair, chairperson, secretariat, secretary, president,
//             presidency, admin, official, moderator, delegate, delegation, ...
//   org       society, club, association, school, university, college,
//             academy, conference, council, team, committee, institute, the
//             UN committee names (ECOSOC, UNSC, DISEC, UNHRC, SOCHUM, UNGA,
//             UNESCO, ...), the phrases "Model United Nations" / "United
//             Nations", and MUN.
//
// MUN is matched CASE-SENSITIVELY on purpose: "MUN" as a word, or a word that
// ends in capital "MUN" (LIMUN, WorldMUN, NODMUN). Mun is a common Korean
// family name (문), and "Mun Ji-ho" must pass. Lower-case "mun" alone is not
// refused for the same reason.
//
//   username  one word with a capital after a small letter ("TrickyOtter"),
//             or with an underscore
//   one_word  a single word: a first and a last name are both needed
//
// Names with Chinese, Japanese or Korean characters are never 'username' or
// 'one_word': they are written without spaces. All-capitals names are not
// refused; they get a "Use Title Case" suggestion (titleCaseSuggestion).
// Swear words, insults and famous or joke names are the database's list only
// (nameAllowed below).

export type NameProblem = 'org' | 'role' | 'digits' | 'email' | 'too_short' | 'symbols' | 'username' | 'one_word';

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** Trim, and collapse every run of whitespace (tabs, newlines, NBSP) to one space. */
export function tidyName(name: string | null | undefined): string {
  return (name ?? '').replace(/\s+/gu, ' ').trim();
}

const ROLE_WORDS = new Set([
  'chair', 'chairs', 'cochair', 'chairperson', 'chairman', 'chairwoman', 'chairing',
  'secretariat', 'secretary', 'secretarygeneral', 'president', 'presidency',
  'admin', 'admins', 'administrator', 'administration', 'official', 'officials',
  'moderator', 'rapporteur', 'delegate', 'delegates', 'delegation', 'delegations',
  'organiser', 'organisers', 'organizer', 'organizers', 'staff',
]);

const ORG_WORDS = new Set([
  'society', 'societies', 'club', 'clubs', 'association', 'school', 'schools',
  'university', 'universidad', 'universite', 'université', 'college', 'academy',
  'conference', 'council', 'team', 'committee', 'committees', 'institute',
  'organisation', 'organization', 'foundation', 'department', 'email',
  // UN bodies and the usual MUN committees.
  'ecosoc', 'unsc', 'disec', 'unhrc', 'sochum', 'unga', 'unesco', 'unicef',
  'unep', 'unodc', 'unhcr', 'undp', 'uncsw', 'unwomen', 'iaea', 'icj', 'nato',
  'jcc', 'specpol', 'hrc',
]);

const ORG_PHRASES = ['model united nations', 'united nations', 'high school', 'un women'];

/** Words of a name: runs of letters (any script), marks and apostrophes. A
 *  hyphen splits, so "co-chair" yields "co" + "chair" and "Secretary-General"
 *  yields "secretary". */
function wordsOf(name: string): string[] {
  return name.split(/[^\p{L}\p{M}'’]+/u).filter(Boolean);
}

function letterCount(name: string): number {
  return (name.match(/\p{L}/gu) ?? []).length;
}

function hasMunWord(words: string[]): boolean {
  // Case-sensitive on the original word: MUN, LIMUN, WorldMUN. Never "Mun".
  return words.some((w) => /^\p{L}*MUN$/u.test(w));
}

/** Why `name` is not a person's name, or null when it can be used. */
export function nameProblem(name: string | null | undefined): NameProblem | null {
  const clean = tidyName(name);
  if (clean.includes('@')) return 'email';
  if (letterCount(clean) < 2) return 'too_short';
  if (/\p{Nd}/u.test(clean)) return 'digits';
  // Combining marks (\p{M}) are part of a letter in many scripts.
  if (/[^\p{L}\p{M} .'’-]/u.test(clean)) return 'symbols';
  const words = wordsOf(clean);
  const lower = words.map((w) => w.toLowerCase());
  // "co chair" / "co-chair" / "vice chair" are all caught by "chair";
  // "secretary general" by "secretary".
  if (lower.some((w) => ROLE_WORDS.has(w))) return 'role';
  const spaced = ` ${lower.join(' ')} `;
  if (ORG_PHRASES.some((p) => spaced.includes(` ${p} `))) return 'org';
  if (lower.some((w) => ORG_WORDS.has(w))) return 'org';
  if (hasMunWord(words)) return 'org';
  if (CJK.test(clean)) return null;
  if (!clean.includes(' ')) return /\p{Ll}\p{Lu}|_/u.test(clean) ? 'username' : 'one_word';
  return null;
}

/** For pointing at a field: what is wrong with a first OR last name on its own.
 *  The rules about the whole name (length, one word, username) do not apply. */
export function namePartProblem(part: string): NameProblem | null {
  const p = nameProblem(part);
  return p === 'too_short' || p === 'one_word' || p === 'username' ? null : p;
}

/** The sentence shown under the field for each problem. */
export function nameProblemMessage(problem: NameProblem): string {
  switch (problem) {
    case 'email':
      return "That looks like an email address. Use your own name, the way you'd sign a certificate.";
    case 'too_short':
      return 'Enter your name. It needs at least 2 letters.';
    case 'digits':
      return "Names don't have numbers in them. Use your own name, the way you'd sign a certificate.";
    case 'symbols':
      return "Use only letters in your name, the way you'd sign a certificate.";
    case 'username':
      return 'Use your real first and last name, not a username.';
    case 'one_word':
      return 'Add your last name too. Gavelling needs your first and last name.';
    case 'role':
      return "Use your own name, not your role. The conference shows your role as chair or secretariat on its own.";
    case 'org':
    default:
      return "Use your own name, the way you'd sign a certificate. Your MUN society goes in your delegation later.";
  }
}

/** Convenience: the sentence for `name`, or null when it is fine. */
export function nameError(name: string | null | undefined): string | null {
  const p = nameProblem(name);
  return p ? nameProblemMessage(p) : null;
}

/** True when the name has letters and every cased letter is a capital. */
export function isAllCaps(name: string | null | undefined): boolean {
  const clean = tidyName(name);
  const cased = clean.match(/\p{Lu}|\p{Ll}/gu) ?? [];
  if (cased.length < 2) return false;
  return cased.every((c) => /\p{Lu}/u.test(c));
}

/** "JEAN-LUC O'NEIL" → "Jean-Luc O'Neil". Each part after a space, hyphen or
 *  apostrophe starts with a capital. */
export function toTitleCase(name: string): string {
  return tidyName(name)
    .toLocaleLowerCase()
    .replace(/(^|[\s\-'’])(\p{Ll})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase());
}

/** For an all-capitals name, the Title Case version to offer ("Use Title
 *  Case"); null otherwise. Never applied without the person pressing it. */
export function titleCaseSuggestion(name: string | null | undefined): string | null {
  if (!isAllCaps(name)) return null;
  const t = toTitleCase(name ?? '');
  return t && t !== tidyName(name) ? t : null;
}

/** Joins a first and last name the way sign-up stores them: "First Last",
 *  tidied. */
export function joinName(first: string, last: string): string {
  return tidyName(`${tidyName(first)} ${tidyName(last)}`);
}

// ── The database's own name rule (Prompt 106, 14 Dec 2026) ────────────────────
//
// Swear words, insults and famous people's names are refused by rpc
// name_allowed. The list lives ONLY in the database (site_rude_terms); never
// copy it here. On account creation the database never refuses (it swaps the
// name for the email's first part), so the screens ask BEFORE saving. A failed
// or slow check lets the person continue: sign-up is never blocked on it.

export const NAME_NOT_ALLOWED_MESSAGE = "Use your own real name. Gavelling doesn't allow famous people's names, insults or swear words.";

const NAME_CHECK_TIMEOUT_MS = 6000;

/** False only when the database says the name breaks the rule; true on any error or no answer. */
export async function nameAllowed(name: string): Promise<boolean> {
  try {
    const { getFreshAuthedClient } = await import('./supabase-auth');
    const { supabase } = await import('./supabase');
    const client = (await getFreshAuthedClient()) ?? supabase;
    const ask = (async () => {
      const { data, error } = await client.rpc('name_allowed', { p_name: name.trim() });
      if (error) return true;
      return data !== false;
    })();
    const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(true), NAME_CHECK_TIMEOUT_MS));
    return await Promise.race([ask, timeout]);
  } catch {
    return true;
  }
}
