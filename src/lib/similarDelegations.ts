// Two spellings of one school make two delegations: a delegation is matched by its exact name
// (capitals aside). This finds pairs that look like the same one, so an organiser can say so
// (Christian, 23 Dec 2026, before MUNIK imports its people in batches). It only ever asks;
// nothing is joined by itself. Pure, no reads.

const FILLER = new Set(['of', 'the', 'and', 'for', 'de', 'la', 'del', 'di', 'da', 'du', 'des', 'et', 'y', 'e', 'in', 'at']);

const wordsOf = (name: string) => name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
  .replace(/['’.]/g, '').replace(/&/g, ' and ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Edits between two words lists' letters, given up on once above `max`. */
function editsWithin(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...row) > max) return false;
    prev = row;
  }
  return prev[b.length] <= max;
}

/** Do these two names look like one delegation? False for the very same name. */
export function looksLikeSameDelegation(a: string, b: string): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return false;
  const wa = wordsOf(a), wb = wordsOf(b);
  if (wa.length === 0 || wb.length === 0) return false;
  // "Delegation 1" and "Delegation 2", "Team A" and "Team B": told apart on purpose.
  const mark = (w: string[]) => w.filter(x => /\d/.test(x) || /^[a-z]$/.test(x)).sort().join(' ');
  if (mark(wa) && mark(wb) && mark(wa) !== mark(wb)) return false;
  const ka = wa.join(''), kb = wb.join('');
  if (ka === kb) return true;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  if (short.length >= 4 && long.startsWith(short)) return true;
  // "LUMS" and "Lahore University of Management Sciences".
  const initials = (w: string[]) => w.filter(x => !FILLER.has(x)).map(x => x[0]).join('');
  if (wa.length === 1 && wa[0].length >= 3 && wb.length >= 3 && initials(wb) === wa[0]) return true;
  if (wb.length === 1 && wb[0].length >= 3 && wa.length >= 3 && initials(wa) === wb[0]) return true;
  // The same words in another order, or a typo or two in a long name.
  if (wa.length > 1 && [...wa].sort().join(' ') === [...wb].sort().join(' ')) return true;
  return short.length >= 8 && editsWithin(ka, kb, 2);
}

export interface SimilarPair<T> { a: T; b: T }

/** Every pair that looks like one delegation, in the order given. */
export function similarPairs<T extends { name: string }>(list: T[]): SimilarPair<T>[] {
  const out: SimilarPair<T>[] = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    if (looksLikeSameDelegation(list[i].name, list[j].name)) out.push({ a: list[i], b: list[j] });
  }
  return out;
}
