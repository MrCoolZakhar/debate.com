// moneyDate.ts — the one way a money date is shown (prompt 80, Christian's notes 12, 22, 43.1).
// The whole site runs on UTC, so receipts, invoices, /pay and the Financials lists (on screen
// and in the PDF) all format in UTC: a payment at 23:30 UTC is that day everywhere.
// "9 Dec 2026" (day, short month, year); `long` keeps a document's "9 December 2026";
// a time, where one is shown, ends in " UTC". Only how a date is shown; nothing stored changes.

const SHORT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const TIME = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });

function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v === null || v === undefined || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "9 Dec 2026" in UTC ("9 December 2026" with long); '' for a missing or bad date. */
export function moneyDate(v: string | number | Date | null | undefined, opts?: { long?: boolean }): string {
  const d = toDate(v);
  return d ? (opts?.long ? LONG : SHORT).format(d) : '';
}

/** "9 Dec 2026, 23:30 UTC"; '' for a missing or bad date. */
export function moneyDateTime(v: string | number | Date | null | undefined): string {
  const d = toDate(v);
  return d ? `${SHORT.format(d)}, ${TIME.format(d)} UTC` : '';
}

/** Today's date in UTC as YYYY-MM-DD, to compare with a stored due date. */
export function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}
