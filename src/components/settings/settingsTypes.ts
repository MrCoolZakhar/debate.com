import type { Committee } from '@/lib/types';
import type { CommitteeSettings, ScoringConfig } from '@/lib/settingsStore';
import type { TranslationKey, Language } from '@/lib/translations';

export type TFn = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export type SettingsTab = 'access' | 'motions' | 'voting' | 'points' | 'people' | 'awards';

export type Upd = <K extends keyof CommitteeSettings>(key: K, value: CommitteeSettings[K]) => void;

/** Everything a tab needs. `upd` / `updScoring` are SettingsPanel's key-level patch writers
 *  (store first, then a debounced patch of only the changed keys) and are no-ops only when the
 *  dialog is read only. */
export interface TabProps {
  committee: Committee;
  s: CommitteeSettings;
  upd: Upd;
  scoring: ScoringConfig;
  updScoring: (next: ScoringConfig) => void;
  /** The settings cannot be changed here (the secretariat's silent view, a chair with no
   *  name). A real Commenter is NOT view only: they edit settings since 3 Dec 2026. Dims a tab. */
  isViewOnly: boolean;
  /** This chair holds the gavel. Moderator-only controls (Settings -> People kicks) read this,
   *  never `isViewOnly`. UI gate only (AGENTS.md rule 15). */
  isModerator: boolean;
  myChairName?: string;
  t: TFn;
  language: Language;
}
