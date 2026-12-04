// The climb (owner, 27 Nov 2026: "not enough suspense"). After an answer a marker climbs a ladder
// of the five awards. It speeds through the low rungs, rings each one it passes, and near the end
// it creeps up under the next award, trembles to a drumroll and either pushes over or falls back.
// Sometimes it stalls and still makes it, so a stall never gives the result away (randomised further
// 4 Dec 2026, see buildClimb). Then a beat of
// silence, then the score. Positions are in rung units: 0 is the floor, 1 Participation
// Certificate, 2 Honourable Mention, 3 Outstanding Delegate, 4 Best Delegate, 5 The Gavel.

export type Seg =
  | { kind: 'move'; to: number; ms: number; ease: 'inOut' | 'out' | 'in' }
  | { kind: 'stall'; ms: number }
  | { kind: 'drop'; to: number; ms: number }
  | { kind: 'hush'; ms: number };

export const RUNG_TIERS = [10, 30, 60, 85, 100] as const;
export const TOP_RUNG = 5;

export function rungFor(tier: number): number {
  return tier >= 100 ? 5 : tier >= 85 ? 4 : tier >= 60 ? 3 : tier >= 30 ? 2 : tier >= 10 ? 1 : 0;
}

/** The climb for a score. `rand` is injectable so the same result never plays twice the same way. */
export function buildClimb(tier: number, rand: () => number = Math.random, trick = false): Seg[] {
  const t = rungFor(tier);
  const segs: Seg[] = [];
  if (trick) {
    // A trick answer (owner, 4 Dec 2026: MUN on "a word containing un"): it shoots straight past The Gavel,
    // hangs above the ladder for a beat, then crashes back down to its small score. The result says Too smart.
    segs.push({ kind: 'move', to: 5.45, ms: 1100, ease: 'in' });
    segs.push({ kind: 'stall', ms: 700 });
    segs.push({ kind: 'drop', to: Math.max(1, t), ms: 900 });
    segs.push({ kind: 'hush', ms: 450 });
    return segs;
  }
  if (t === 0) {
    // Absent: it tries, stalls just short of the first award, and slides back to the floor
    segs.push({ kind: 'move', to: 0.72, ms: 700, ease: 'out' });
    segs.push({ kind: 'stall', ms: 900 });
    segs.push({ kind: 'drop', to: 0, ms: 520 });
    segs.push({ kind: 'hush', ms: 420 });
    return segs;
  }
  // Owner, 4 Dec 2026: "more random, so people can't anticipate the score". Every rung gets
  // its own speed, a struggle can happen under ANY rung and still push through (it may struggle
  // under Best Delegate and still go on to The Gavel), it sometimes pauses on a rung it then
  // leaves, and the near miss after the last rung happens only some of the time: often it just
  // lands on the award and stops, which also saves a few seconds.
  const between = (a: number, b: number) => a + rand() * (b - a);
  let struggles = 0;
  for (let r = 1; r <= t; r++) {
    const ms = Math.round((300 + r * 140) * between(0.6, 1.5));
    const last = r === t;
    const struggle = last
      ? (t === 5 ? rand() < 0.75 : t >= 2 && rand() < 0.4)
      : r >= 2 && struggles < 1 && rand() < 0.3;
    if (struggle) {
      struggles++;
      segs.push({ kind: 'move', to: r - between(0.1, 0.3), ms: ms + 120, ease: 'out' });
      segs.push({ kind: 'stall', ms: Math.round(between(last ? 800 : 500, last ? 1500 : 1100)) });
      segs.push({ kind: 'move', to: r, ms: Math.round(between(200, 340)), ease: 'in' });
    } else {
      segs.push({ kind: 'move', to: r, ms, ease: r === 1 ? 'in' : rand() < 0.5 ? 'inOut' : 'out' });
    }
    // a short rest on a rung it then leaves, so stopping on a rung never gives the result away
    if (!last && r >= 2 && rand() < 0.22) segs.push({ kind: 'stall', ms: Math.round(between(350, 700)) });
  }
  if (t < TOP_RUNG && rand() < 0.4) {
    // the near miss, some of the time: it creeps toward the next award, trembles, and falls back
    const reach = between(0.55, 0.88);
    segs.push({ kind: 'move', to: t + reach, ms: Math.round(between(650, 1050)), ease: 'out' });
    segs.push({ kind: 'stall', ms: Math.round(between(800, 1350)) });
    segs.push({ kind: 'drop', to: t, ms: 480 });
  }
  segs.push({ kind: 'hush', ms: 450 });
  return segs;
}

export function climbMs(segs: Seg[]): number {
  return segs.reduce((n, s) => n + s.ms, 0);
}

const EASE = {
  inOut: (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
  out: (p: number) => 1 - Math.pow(1 - p, 3),
  in: (p: number) => p * p * p,
  // a drop lands with a small bounce
  drop: (p: number) => {
    const n = 7.5625, d = 2.75;
    if (p < 1 / d) return n * p * p;
    if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
    if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
    return n * (p -= 2.625 / d) * p + 0.984375;
  },
};

export interface ClimbFrame { pos: number; stalling: boolean; hush: boolean; done: boolean; kind: Seg['kind'] | 'done' }

/** Where the marker is `ms` into the climb. */
export function climbAt(segs: Seg[], ms: number): ClimbFrame {
  let t = ms;
  let pos = 0;
  for (const s of segs) {
    if (t <= s.ms) {
      const p = s.ms > 0 ? Math.max(0, Math.min(1, t / s.ms)) : 1;
      if (s.kind === 'move') return { pos: pos + (s.to - pos) * EASE[s.ease](p), stalling: false, hush: false, done: false, kind: 'move' };
      if (s.kind === 'drop') return { pos: pos + (s.to - pos) * EASE.drop(p), stalling: false, hush: false, done: false, kind: 'drop' };
      if (s.kind === 'stall') return { pos, stalling: true, hush: false, done: false, kind: 'stall' };
      return { pos, stalling: false, hush: true, done: false, kind: 'hush' };
    }
    t -= s.ms;
    if (s.kind === 'move' || s.kind === 'drop') pos = s.to;
  }
  return { pos, stalling: false, hush: false, done: true, kind: 'done' };
}
