// Gift 23 of the advent calendar (Christian, 22 Dec 2026): the one-word guessing game. The rules only; the card is
// src/components/advent/MunWordleDoorCard.tsx. There is no prize, so nothing touches the server: the guesses live in
// this browser.

/** The game's name. The one place it is written: every screen, tag and label reads it from here. */
export const MUN_WORDLE_NAME = 'MUNordle';

export const WORD = 'CRISIS';
export const WORD_LENGTH = 6;
export const MAX_TRIES = 6;

/** Gift 24 opens and Gavelling Crisis is out: from here the ending no longer says "tomorrow". */
export const CRISIS_OUT_AT = Date.parse('2026-12-24T06:00:00Z');

export type LetterState = 'right' | 'wrong-place' | 'absent';

/** One state per letter, in two passes: the right letters use up their copy of the answer first, then, left to right,
 *  a letter is wrong-place only while an unused copy of it is left. `answer` is only given by the intro's example. */
export function scoreGuess(guess: string, answer: string = WORD): LetterState[] {
  const letters = guess.toUpperCase().split('');
  const left: (string | null)[] = answer.split('');
  const out: LetterState[] = letters.map(() => 'absent');
  letters.forEach((l, i) => {
    if (left[i] === l) { out[i] = 'right'; left[i] = null; }
  });
  letters.forEach((l, i) => {
    if (out[i] === 'right') return;
    const at = left.indexOf(l);
    if (at >= 0) { out[i] = 'wrong-place'; left[at] = null; }
  });
  return out;
}

const RANK: Record<LetterState, number> = { absent: 0, 'wrong-place': 1, right: 2 };

/** Each guessed letter's best state so far, for the keyboard. */
export function keyStates(guesses: string[]): Record<string, LetterState> {
  const m: Record<string, LetterState> = {};
  for (const g of guesses) {
    const s = scoreGuess(g);
    g.split('').forEach((l, i) => {
      if (!m[l] || RANK[s[i]] > RANK[m[l]]) m[l] = s[i];
    });
  }
  return m;
}

export function isSolved(guesses: string[]): boolean {
  return guesses[guesses.length - 1] === WORD;
}

export function isGameOver(guesses: string[]): boolean {
  return isSolved(guesses) || guesses.length >= MAX_TRIES;
}

// ── Kept in this browser ──────────────────────────────────────────────────────

const storageKey = (uid: string) => `gv-mun-wordle-2026:${uid}`;

export function loadGuesses(uid: string): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(storageKey(uid)) ?? '[]');
    if (!Array.isArray(raw) || raw.length > MAX_TRIES) return [];
    return raw.every((g): g is string => typeof g === 'string' && /^[A-Z]{6}$/.test(g)) ? raw : [];
  } catch {
    return [];
  }
}

export function saveGuesses(uid: string, guesses: string[]): void {
  try { window.localStorage.setItem(storageKey(uid), JSON.stringify(guesses)); } catch { /* the game starts again next time */ }
}

// ── The word list ─────────────────────────────────────────────────────────────

let words: Promise<Set<string>> | null = null;

/** Loads the list (about 135 KB) once. Only ever a dynamic import: never import sixLetterWords statically. */
export function loadWords(): Promise<Set<string>> {
  if (!words) {
    words = import('./sixLetterWords').then(({ SIX_LETTER_WORDS }) => {
      const set = new Set<string>();
      for (let i = 0; i < SIX_LETTER_WORDS.length; i += WORD_LENGTH) set.add(SIX_LETTER_WORDS.slice(i, i + WORD_LENGTH));
      return set;
    });
    // A failed load is tried again at the next guess.
    words.catch(() => { words = null; });
  }
  return words;
}

/** Is this a word? When the list fails to load, or takes over 4 seconds, the word is accepted: the game never blocks. */
export async function isKnownWord(word: string): Promise<boolean> {
  try {
    const slow = new Promise<null>((resolve) => { setTimeout(() => resolve(null), 4000); });
    const set = await Promise.race([loadWords(), slow]);
    return set ? set.has(word.toLowerCase()) : true;
  } catch {
    return true;
  }
}
