// Shapes and small helpers for the staff Games tab (admin_munillion_stats).

export interface GameTotals {
  plays: number;
  finished: number;
  signed_in: number;
  /** First plays from a player key and device that never played an earlier game. */
  new_players: number;
  /** Accounts created from 10 minutes before a play started to a day after it. */
  new_accounts: number;
  avg_score: number | null;
  median_score: number | null;
  best_score: number | null;
  avg_seconds: number | null;
}

export interface GamePrevious extends GameTotals {
  number: number;
  date: string;
}

export interface GameHour {
  at: string;
  started: number;
  finished: number;
  prev_started: number | null;
}

export interface GameQuestion {
  position: number;
  prompt: string;
  kind: string;
  seconds: number;
  opened: number;
  answered: number;
  correct: number;
  avg_tier: number | null;
  avg_seconds: number | null;
  avg_attempts: number | null;
  prev_opened: number | null;
  prev_correct: number | null;
  top_answers: { label: string; tier: number; n: number }[];
  top_misses: { typed: string; n: number }[];
}

export interface GameRow {
  number: number;
  date: string;
  published: boolean;
  plays: number;
  finished: number;
  signed_in: number;
  new_players: number;
  new_accounts: number;
  visits: number;
}

export interface GameStats {
  ok: boolean;
  game: { number: number; date: string; published: boolean; starts_at: string };
  totals: GameTotals;
  previous: GamePrevious | null;
  visits: number;
  sources: { source: string; n: number }[];
  hours: GameHour[];
  scores: { lo: number; hi: number; n: number }[];
  questions: GameQuestion[];
  /** Every game so far. Empty when one past day was asked for. */
  games: GameRow[];
}

/** A loaded game and the moment it was read (so "live" is judged without Date.now() in render). */
export interface LoadedGame { data: GameStats; at: number }

export const HOUR_MS = 3600_000;

export function isLive(g: GameStats['game'], now: number): boolean {
  const start = Date.parse(g.starts_at);
  return now >= start && now < start + 24 * HOUR_MS;
}

// ── Numbers ──────────────────────────────────────────────────────────────────

export const rate = (n: number, d: number): number | null => (d > 0 ? (n / d) * 100 : null);

/** 94%, 2.3%: one decimal under 10. */
export function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '–';
  return `${v < 10 ? v.toFixed(1) : Math.round(v)}%`;
}

export function fmtDuration(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '–';
  const s = Math.round(sec);
  if (s < 60) return `${s}s`;
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

export function fmtNum(v: number | null | undefined, digits = 0): string {
  if (v == null || !Number.isFinite(v)) return '–';
  return v.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** "Sun 29 Nov", the game's calendar date. */
export function gameDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
}

export function localTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function localHourLabel(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:00`;
}

// ── Comparisons ──────────────────────────────────────────────────────────────

export interface Delta { text: string; dir: 'up' | 'down' | 'flat' }

const signed = (v: number, digits: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(digits)}`;

/** Relative change of a count: +12%. */
export function pctChange(cur: number | null, prev: number | null): Delta | null {
  if (cur == null || prev == null || prev <= 0) return null;
  const v = ((cur - prev) / prev) * 100;
  const r = Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  return { text: `${signed(r, Math.abs(v) < 10 ? 1 : 0)}%`, dir: r > 0 ? 'up' : r < 0 ? 'down' : 'flat' };
}

/** Change of a rate, in percentage points: +1.2 pp. */
export function ppChange(cur: number | null, prev: number | null): Delta | null {
  if (cur == null || prev == null) return null;
  const v = Math.round((cur - prev) * 10) / 10;
  return { text: `${signed(v, 1)} pp`, dir: v > 0 ? 'up' : v < 0 ? 'down' : 'flat' };
}

/** Change of an average, in its own unit. */
export function diffChange(cur: number | null, prev: number | null, unit: string, digits = 0): Delta | null {
  if (cur == null || prev == null) return null;
  const f = Math.pow(10, digits);
  const v = Math.round((cur - prev) * f) / f;
  return { text: `${signed(v, digits)}${unit}`, dir: v > 0 ? 'up' : v < 0 ? 'down' : 'flat' };
}

// ── Chart axes ───────────────────────────────────────────────────────────────

/** Whole-number gridlines: a 1, 2 or 5 step that reaches the maximum. */
export function niceTicks(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / 4;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((v) => v >= raw) ?? 10 * pow);
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return { top, ticks };
}
