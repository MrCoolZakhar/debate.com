// Seats a chair removed from a room in Roll Call (owner, 29 Nov 2026), remembered on this
// device so a removed custom name comes back as an ordinary suggestion when the chair types it
// again in Add a seat. Nothing tells the chair it was saved: the suggestion looks like any
// other. A country needs no memory (every country is always suggested). Per room code, newest
// first, at most 50; a failed localStorage read or write simply remembers nothing.

export interface RemovedSeat { name: string; observer: boolean }

const KEY = (code: string) => `gavelling-removed-seats:${code.toUpperCase()}`;
const MAX = 50;

export function removedSeatsFor(code: string | undefined | null): RemovedSeat[] {
  if (!code || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(KEY(code));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((e) => e && typeof e.name === 'string').map((e) => ({ name: String(e.name), observer: e.observer === true })) : [];
  } catch {
    return [];
  }
}

export function rememberRemovedSeat(code: string, seat: RemovedSeat): void {
  if (!code || typeof window === 'undefined' || !seat.name.trim()) return;
  try {
    const key = seat.name.trim().toLowerCase();
    const next = [seat, ...removedSeatsFor(code).filter((e) => e.name.trim().toLowerCase() !== key)].slice(0, MAX);
    window.localStorage.setItem(KEY(code), JSON.stringify(next));
  } catch { /* storage unavailable: nothing remembered */ }
}
