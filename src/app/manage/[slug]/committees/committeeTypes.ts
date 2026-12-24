/**
 * The committee row the Committees tab reads, and the constants its card and
 * dais row share. Shared with the organiser dashboard's committee step
 * (_launch/CommitteesStep.tsx), which shows the very same card.
 */

export interface DisplayChair {
  name: string;
  avatar_url: string | null;
  /** The account behind an entry (sync_display_chairs, 26 Nov 2026). Absent on a chair typed in by name. */
  user_id?: string | null;
  /** Display-only title from the trigger (src/lib/chairTitles.ts); absent on old rows. */
  title?: string | null;
}

export interface CommitteeRow {
  /** The place count, embedded so the page needs one read and not one per committee. */
  committee_country_slots?: { count: number }[];
  id: string;
  name: string;
  abbreviation: string | null;
  topics: string[] | null;
  difficulty: string;
  committee_type: string;
  total_slots: number;
  delegation_size: number;
  session_code: string | null;
  session_id: string | null;
  pp_submissions_enabled: boolean;
  position_paper_deadline: string | null;
  notification_email: string | null;
  logo_url: string | null;
  chair_user_ids: string[] | null;
  display_chairs: DisplayChair[] | null;
  /** The working language, a display name; null = not set (src/lib/committeeLanguage.ts). */
  working_language: string | null;
}

export interface Committee extends CommitteeRow {
  slotCount: number;
}

/** The columns of a committee row, as the Committees tab selects them. */
export const COMMITTEE_ROW_SELECT = 'id, name, abbreviation, topics, difficulty, committee_type, total_slots, delegation_size, session_code, session_id, position_paper_deadline, notification_email, pp_submissions_enabled, logo_url, chair_user_ids, display_chairs, working_language, committee_country_slots(count)';

export const ROMAN = ['I', 'II', 'III'];

export const EASE = 'cubic-bezier(0.22,1,0.36,1)';
