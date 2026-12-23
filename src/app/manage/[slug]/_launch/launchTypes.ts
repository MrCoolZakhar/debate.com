/**
 * The data the launch track's pieces share. LaunchDashboard reads it once
 * (src/app/manage/[slug]/_launch/useLaunchData.ts) and hands it down; the
 * pieces never read the same rows again.
 */

import type { Conference } from '@/app/manage/[slug]/layout';
import type { FeePhase } from '@/lib/finance';

export type LaunchStepKey = 'page' | 'committees' | 'applications' | 'share' | 'financials' | 'chairs';

export interface LaunchCommittee {
  id: string;
  name: string;
  abbreviation: string | null;
  logo_url: string | null;
  topics: string[] | null;
  delegation_size: number | null;
  chair_user_ids: string[] | null;
  /** Seats: the sum of delegation_size over the country slots. */
  seats: number;
  /** The committee's countries, in slot order (code may be null for a custom seat). */
  countries: { code: string | null; name: string }[];
}

export interface LaunchRole {
  id: string;
  role: string;
  is_enabled: boolean;
  applications_open_at: string | null;
  applications_close_at: string | null;
  fee_amount: number | null;
  fee_currency: string | null;
  fee_phases: FeePhase[] | null;
  custom_questions: unknown;
}

export interface LaunchData {
  conference: Conference;
  committees: LaunchCommittee[];
  roles: LaunchRole[];
  /** The public link people share: the vanity /ACRONYM link once confirmed. */
  publicUrl: string;
  /** Re-read committees and roles (after a save in a step). */
  reload: () => void;
}
