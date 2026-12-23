// ── Committees: experience, crisis and the committee itself ─────────────────
// One cached answer for every listed conference (/api/explore-committees),
// asked for only when one of these filters is used or All Filters opens.

export const EXPERIENCE_OPTIONS = [
  { key: 'beginner', label: 'Beginner' },
  { key: 'intermediate', label: 'Intermediate' },
  { key: 'advanced', label: 'Advanced' },
  { key: 'expert', label: 'Expert' },
] as const;
export type ExperienceKey = (typeof EXPERIENCE_OPTIONS)[number]['key'];
export const EXPERIENCE_KEYS = EXPERIENCE_OPTIONS.map((e) => e.key) as readonly string[];

export interface CommitteeOption { key: string; label: string; logo: string | null; count: number }
export interface CommitteeIndex {
  committees: CommitteeOption[];
  /** conference id → [experience bits, has a crisis (0/1), indexes into `committees`]. */
  conferences: Record<string, [number, 0 | 1, number[]]>;
}
export const experienceBit = (k: string): number => { const i = EXPERIENCE_KEYS.indexOf(k); return i < 0 ? 0 : 1 << i; };
