// acceptFirst: money is never recorded for someone who is not accepted (owner,
// Christian, 9 Dec 2026: "I don't think it makes sense to approve money for a
// delegate that is not approved for the conference"). Marking paid or accepting
// a proof for such a person accepts them first, after a warning shown in place.
//
// The three steps a plain accept runs on the Applications page, in order:
//   1. the role swap check: someone holding another role is never accepted here;
//   2. the verified status write (the same as ApplicationsView.handleAccept's
//      primary write), counted by its returned row;
//   3. acceptFollowUps (the accepted email, delegation auto-cover); a failure
//      here never stops the money step that follows.
// The caller then records the money. Used by MarkPaidDialog and ThingsToDoPopup.

import { getFreshAuthedClient, supabaseAuthClient } from '@/lib/supabase-auth';
import { askFor, checkRoleSwap } from '../applications/roleSwap';
import { acceptFollowUps } from '../applications/teamDecisions';

export interface AcceptFirst { appId: string; name: string; role: string; societyId: string | null }

/** Statuses that are accepted already; withdrawn and rejected are closed and never accepted here. */
const ACCEPTED = new Set(['accepted', 'assigned', 'checked-in']);
const CLOSED = new Set(['withdrawn', 'rejected', 'cancelled']);

/** A payer whose application still waits to be accepted. */
export function needsAccept(status: string | null | undefined): boolean {
  return !!status && !ACCEPTED.has(status) && !CLOSED.has(status);
}

/** Runs steps 1 to 3. `null` when the person is accepted; otherwise the sentence to show (nothing was written). */
export async function acceptBeforeMoney(conferenceId: string, who: AcceptFirst): Promise<string | null> {
  const failed = `Could not accept ${who.name}. Nothing was recorded.`;
  try {
    const supabase = await getFreshAuthedClient();
    const { data: { session } } = await supabaseAuthClient.auth.getSession();
    if (!supabase || !session) return failed;
    const check = await checkRoleSwap(supabase, who.appId);
    if (askFor(check) !== null) return `${who.name} holds another role at this conference. Accept them from Applications first.`;
    const { data, error } = await supabase.from('applications')
      .update({ status: 'accepted', decided_by: session.user.id, decided_at: new Date().toISOString() })
      .eq('id', who.appId)
      .select('id');
    if (error || !data || data.length === 0) return failed;
    try {
      await acceptFollowUps(supabase, { conferenceId, appId: who.appId, role: who.role, societyId: who.societyId, pushDraftNotice: () => {} });
    } catch { /* a follow-up never stops the money step */ }
    return null;
  } catch {
    return failed;
  }
}
