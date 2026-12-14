// Gavelling Crisis: the five steps of "Set Up Your Crisis" and how each one counts as done. One pure definition,
// read by the step-by-step flow and by the organiser's Crisis page in Manage, so the two never disagree.
// Done is always derived from data the crisis already holds; nothing is stored just to say a step is finished
// (except "skip resources", which lives in the crisis settings as setupSkipped.resources).

import type { Character, Crisis, Member } from '@/lib/crisis/types';

export type StepKey = 'name' | 'map' | 'characters' | 'resources' | 'team';

export const SETUP_STEPS: Array<{ key: StepKey; label: string }> = [
  { key: 'name', label: 'Name and Date' },
  { key: 'map', label: 'Map' },
  { key: 'characters', label: 'Characters' },
  { key: 'resources', label: 'Resources' },
  { key: 'team', label: 'Team' },
];

export interface SetupInput {
  crisis: Pick<Crisis, 'name' | 'scenario_at' | 'settings'>;
  characters: Array<Pick<Character, 'status'>>;
  /** How many resource types the crisis has. */
  resourceTypes: number;
  members: Array<Pick<Member, 'role'>>;
}

export interface SetupProgress {
  done: Record<StepKey, boolean>;
  doneCount: number;
  total: number;
  /** Every step is done. */
  complete: boolean;
  /** A Crisis Director is named: the one thing that is required. */
  hasDirector: boolean;
  /** The first step not done yet (the last step when all are). */
  next: StepKey;
}

interface LooseSettings { baseMap?: unknown; setupSkipped?: { resources?: unknown } }

export function computeSetup(i: SetupInput): SetupProgress {
  const s = (i.crisis.settings ?? {}) as LooseSettings;
  const skipped = !!(s.setupSkipped && typeof s.setupSkipped === 'object' && s.setupSkipped.resources === true);
  const hasDirector = i.members.some((m) => m.role === 'director');
  const done: Record<StepKey, boolean> = {
    name: !!i.crisis.name?.trim() && !!i.crisis.scenario_at,
    map: !!s.baseMap,
    characters: i.characters.some((c) => c.status !== 'spare'),
    resources: i.resourceTypes > 0 || skipped,
    team: hasDirector,
  };
  const doneCount = SETUP_STEPS.filter((st) => done[st.key]).length;
  const next = SETUP_STEPS.find((st) => !done[st.key])?.key ?? 'team';
  return { done, doneCount, total: SETUP_STEPS.length, complete: doneCount === SETUP_STEPS.length, hasDirector, next };
}

export const setupHref = (conf: string, crisis: string, step?: StepKey | 'done') => `/crisis/${conf}/${crisis}/setup${step ? `?step=${step}` : ''}`;
