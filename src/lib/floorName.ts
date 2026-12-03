import type { Committee } from './types';
import type { TranslationKey } from './translations';

// ── The name of the main floor (the General Speakers' List) ──────────────────
//
// The chair can rename the main floor in Settings → Motions ("Main floor"), the same way a
// motion is renamed. The name lives in `committees.settings.motionNames.gsl`, beside the motion
// names (so the advisor board, which already selects `settings->motionNames`, gets it for
// free). ONE field: there is no short form. A surface that used to show "GSL" or the long
// "General Speakers' List" shows the one name the chair typed.
//
// Same contract as `docName` and `motionNames`: a pure function of the committee row
// (`dbSettings`), never the localStorage store (AGENTS.md RULE 14), so it answers the same on
// the delegate phone, the advisor board, the voting page and the organiser live wall. A stored
// name that is empty or still equal to the canonical English default means "not renamed": the
// surface keeps its own translated default.
//
// Nothing stored changes: `list_type = 'gsl'`, phase 'speakers-list' and context
// 'speakers-list' are identifiers, never renamed. This is presentation only.

/** The key inside `settings.motionNames`. Not on the `MotionNames` interface (settingsStore
 *  owns that), so it is read and written through the helpers here. */
export const FLOOR_NAME_KEY = 'gsl';
/** The canonical English default: a stored value equal to this is "not renamed". */
export const FLOOR_NAME_DEFAULT = "General Speakers' List";
/** The longest name the Settings field accepts. */
export const FLOOR_NAME_MAX = 40;

type WithSettings = { dbSettings?: Committee['dbSettings'] | null } | null | undefined;

/** The chair's own name for the main floor, or null when it was never renamed. */
export function customFloorName(committee: WithSettings): string | null {
  const names = committee?.dbSettings?.motionNames as Record<string, unknown> | undefined;
  const raw = names?.[FLOOR_NAME_KEY];
  const custom = typeof raw === 'string' ? raw.trim() : '';
  if (!custom || custom === FLOOR_NAME_DEFAULT) return null;
  return custom;
}

/** The visible name of the main floor: the chair's rename, else the surface's own
 *  translated default (`fallback`). */
export function floorName(committee: WithSettings, fallback: string): string {
  return customFloorName(committee) ?? fallback;
}

/** The same lookup over a bare `motionNames` blob (the advisor board holds only that). */
export function floorNameFromMotionNames(motionNames: Record<string, unknown> | null | undefined, fallback: string): string {
  return floorName(motionNames ? { dbSettings: { motionNames } as Committee['dbSettings'] } : null, fallback);
}

/** The value for the Settings field out of the store's `motionNames` object. */
export function storedFloorName(motionNames: unknown): string {
  const raw = (motionNames as Record<string, unknown> | undefined)?.[FLOOR_NAME_KEY];
  return typeof raw === 'string' && raw.trim() ? raw : FLOOR_NAME_DEFAULT;
}

// ── Translated text that names the floor ─────────────────────────────────────

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/** Strings that are ONLY the floor's name (a label, a tag, a column head). */
const NAME_ONLY_KEYS: ReadonlySet<TranslationKey> = new Set<TranslationKey>([
  'gsl_full_name', 'delegate_phase_gsl', 'delegate_gsl_fallback', 'sb_hist_seg_gsl',
  'sb_matrix_gsl', 'fb_tag_gsl', 'adv_mode_gsl', 'adv_mode_gsl_short',
]);

/** Sentences that name the floor inside them. Each has a twin with a `{floor}` slot
 *  (src/lib/translationsFloorName.ts) used only once the chair has renamed the floor, so the
 *  default wording in every locale is untouched. */
const SENTENCE_TWINS: Partial<Record<TranslationKey, TranslationKey>> = {
  sb_title_row_speeches: 'sb_title_row_speeches_floor',
  sb_title_speeches_split: 'sb_title_speeches_split_floor',
  sb_matrix_gsl_title: 'sb_matrix_gsl_title_floor',
  delegate_tip_gsl_request: 'delegate_tip_gsl_request_floor',
  delegate_tip_gsl_not_spoken: 'delegate_tip_gsl_not_spoken_floor',
  delegate_tip_gsl_strategic: 'delegate_tip_gsl_strategic_floor',
  delegate_tip_synthesise: 'delegate_tip_synthesise_floor',
  notif_gsl_requests_addition: 'notif_gsl_requests_addition_floor',
};

/**
 * `t` wrapped so every string that names the main floor reads the chair's name. Returns `t`
 * itself when the floor was never renamed, so nothing changes for a default room. Use it
 * where a call site already has the committee row; pass the result anywhere a `t` goes.
 */
export function floorTranslate<T extends Translate>(t: T, committee: WithSettings): T {
  const custom = customFloorName(committee);
  if (!custom) return t;
  const wrapped: Translate = (key, vars) => {
    if (NAME_ONLY_KEYS.has(key)) return custom;
    const twin = SENTENCE_TWINS[key];
    if (twin) return t(twin, { ...(vars ?? {}), floor: custom });
    return t(key, vars);
  };
  return wrapped as T;
}
