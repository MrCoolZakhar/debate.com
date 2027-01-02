// Shared types for the participant view, mirroring the shapes
// ConferenceDetailClient already fetches (MyApplication, RoleConfig, the
// conference_allocations join) so the extracted components don't refetch.

import type { FeePhase } from '@/lib/finance';

export interface ParticipantApplication {
  id: string;
  role: string;
  status: string;
  payment_status: string;
  amount_paid: number;
  society_id: string | null;
  self_paid: boolean;
  pledge_type: 'delegation' | null;
  spots_pledged: number | null;
  pledge_confirmed_at: string | null;
  organizer_note: string | null;
  /** Times turned down (server-owned); after 3 no resubmission. */
  rejection_count?: number | null;
  /** A delegate who leads their delegation (reads 'head-delegate' documents). */
  is_head_delegate?: boolean | null;
}

export interface ParticipantRoleConfig {
  role: string;
  fee_amount: number | null;
  fee_currency: string | null;
  payment_timing: string;
  allow_partial_payments: boolean;
  fee_phases?: FeePhase[] | null;
  allow_resubmission: boolean;
  is_enabled?: boolean | null;
  applications_open_at?: string | null;
  applications_close_at?: string | null;
  /** Accepted, unpaid participants see only Overview, Payment and Support
   *  (off by default; see getGateState). Missing = false. */
  hide_dashboard_until_paid?: boolean;
}

export interface ParticipantAllocation {
  id: string;
  country_code: string;
  country_name: string;
  conference_committee_id: string;
  conference_committees: {
    name: string;
    position_paper_deadline: string | null;
    session_code: string | null;
    released_to_delegates_at: string | null;
  } | null;
}

export interface ParticipantCommittee {
  id: string;
  name: string;
  abbreviation: string | null;
  topics: string[] | null;
  difficulty: string;
  committee_type: string;
  logo_url: string | null;
  /** Assigned chairs (conference committee read); used to show 'chair' documents. */
  chair_user_ids?: string[] | null;
}
