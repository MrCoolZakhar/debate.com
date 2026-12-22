'use client';

// The organiser's dashboard. Set-up steps while there are any, then the
// dashboard itself (Peter, 22 Dec 2026, Round 4): both are drawn by
// _launch/LaunchDashboard.tsx. This page reads the applications, the committees'
// chairs and the server's own answer for each step, keeps the blue checkmark in
// step, and builds the "Just Now" feed. The old checklist grid was removed that
// day (git: before 22 Dec 2026).

import { FoundersWelcome } from '@/components/conferences/FoundersWelcome';
import EmailIssuesNotice from '@/components/conferences/EmailIssuesNotice';
import CreateOutcomeNotice from './CreateOutcomeNotice';
import { useState, useEffect, useRef, useCallback } from 'react';
import { notifyOk } from '@/lib/appNotify';
import { notify } from '@/lib/sessionNotifications';
import { useManage } from '@/app/manage/[slug]/layout';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { useAuth } from '@/components/AuthProvider';
import { formatFee } from '@/lib/utils';
import { applicationsByRole, type ChairInviteRow } from '@/components/conferences/InviteAcceptance';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { conferencePaymentsReady } from '@/lib/payments';
import { hasExploredEmails } from '@/lib/emailsExplored';
import { hasVisitedOrganiserPage } from '@/lib/organiserVisits';
import { roleWindowState } from '@/lib/applicationWindow';
import { DASH_CSS } from '@/components/conferences/dashboardLayout';
import LaunchDashboard, { LaunchSkeleton } from './_launch/LaunchDashboard';
import type { ActivityEvent, ActivityKind } from './_home/activity';


interface AppRow {
  submitted_at: string;
  status: string;
  payment_status: string | null;
  role: string;
  society_id: string | null;
  /** Pledge columns, so the headline can count a delegation's spots as the
   *  people they are. Arithmetic lives in src/lib/pledgedSpots.ts. */
  id: string;
  pledge_type: string | null;
  spots_pledged: number | null;
  advisors_pledged: number | null;
  /** Null for an imported / invited applicant who has not claimed the invite
   *  yet (claim_import_invite writes it). Read only as "is there an account";
   *  the dial counts on it (src/components/conferences/InviteAcceptance.ts). */
  user_id: string | null;
  /** false: accepted, but said they are not coming. */
  attending: boolean | null;
}

interface DashData {
  apps: AppRow[];
  committees: { id: string; chair_user_ids: string[] | null }[];
  /** Committees with a chair invite still out: they count as staffed for the Chairs step. */
  pendingChairInviteCommitteeIds: string[];
  /** Pending and accepted chair invites (status and account, never the email). */
  chairInvites: ChairInviteRow[];
  /** Every role's switch and window, for the Applications step. */
  roleConfigs: { role: string; is_enabled: boolean; applications_open_at: string | null; applications_close_at: string | null }[];
}

/**
 * Organiser decisions, keyed by the status the row LANDED on. The word is what
 * the feed prints, so it reads as an outcome rather than a database value.
 * A status missing from this map produces no row at all — better silent than
 * a line nobody can parse.
 *
 * 'checked-in' is absent on purpose: check-in has its own event (checked_in_at)
 * and nothing writes decided_at for it. 'assigned' is here for chair seatings,
 * but is suppressed below whenever an allocation event already tells it better.
 */
const DECISION_WORD: Record<string, string> = {
  accepted: 'accepted',
  rejected: 'rejected',
  waitlisted: 'waitlisted',
  assigned: 'allocated',
  withdrawn: 'withdrawn',
  submitted: 'reopened for review',
};

function decisionKind(status: string): ActivityKind {
  return status === 'accepted' ? 'accepted' : status === 'rejected' ? 'rejected' : 'decision';
}

function roleWord(role: string): string {
  const map: Record<string, string> = {
    delegate: 'Delegate', 'head-delegate': 'Head delegate', chair: 'Chair',
    'faculty-advisor': 'Faculty advisor', observer: 'Observer', secretariat: 'Secretariat', staff: 'Staff',
  };
  return map[role] ?? String(role ?? '').replace(/-/g, ' ');
}

/**
 * Renders nothing. Asks the database to recompute the checkmark on mount and
 * whenever the checklist moves (cheap and idempotent: it only refetches the
 * row when the answer changed). It lived inside VerificationStrip, which is
 * not rendered once the priorities card collapses to the share hero, so it is
 * mounted on its own in both states.
 */
function VerificationRefresher({ doneCount }: { doneCount: number }) {
  const { refreshVerification } = useManage();
  useEffect(() => { void refreshVerification(); }, [doneCount, refreshVerification]);
  return null;
}

// ── Announcing a finished set-up priority ─────────────────────────────────
// A ticked row is REMOVED from the checklist rather than sunk to the bottom,
// so the tick itself is no longer the feedback: the row simply vanishes. The
// notification is what replaces it, and it has to say both what was finished
// and what that unlocked, because the organiser can no longer read the answer
// off a struck-through line.
//
// One sentence each, no second guessing: these fire at most nine times in the
// life of a conference.

/** Long enough to read two lines, short enough to leave on its own. */
const SETUP_NOTICE_TTL_MS = 8_000;

const SETUP_DONE_NOTICE: Record<string, { title: string; body: string }> = {
  page: {
    title: 'Your conference page is ready',
    body: 'Delegates opening your public page now see the banner and the description.',
  },
  committees: {
    title: 'Committees are ready',
    body: 'Delegates can now pick from your committees when they apply.',
  },
  chairs: {
    title: 'Team positions are set',
    body: 'Post or edit chair, secretariat and staff roles on the Job Board any time.',
  },
  applications: {
    title: 'Applications are open',
    body: 'Delegates can apply from your public page now.',
  },
  communications: {
    title: 'Communications explored',
    body: 'You have seen what goes out to applicants and where their questions land.',
  },
  store: {
    title: 'You have seen the Store',
    body: 'Spotlights and email packs are there whenever you want more delegates.',
  },
  email: {
    title: 'Emails explored',
    body: 'You have seen what goes out to applicants automatically.',
  },
  secretariat: {
    // True whichever way the stage was cleared: a co-organizer invited, or the
    // organiser saying they are running this one on their own. This card is
    // raised by SetupCompletionNotices the moment the row flips, so the solo
    // path deliberately does not raise a second one of its own.
    title: 'Your secretariat is settled',
    body: 'That stage is done. You can invite co-organizers whenever you want the help.',
  },
  financials: {
    title: 'Financial information is set',
    body: 'Delegates finally have somewhere to pay their fee, so publishing is unblocked.',
  },
  delegate: {
    title: 'Your first delegate applied',
    body: 'Review applications and start accepting people into committees.',
  },
  publish: {
    title: 'Registrations are live',
    body: 'Your conference is on gavelling.com and open to applications.',
  },
};

/**
 * Renders nothing. Watches the checklist and raises one notification per row
 * that flips from pending to done DURING this visit.
 *
 * Notifications go through `sessionNotifications.notify()` because
 * `manage/[slug]/layout` already mounts the one `<NotificationStack/>` for
 * every organiser page; there is no second toast system to reach for and
 * nothing to mount from here. `appNotify`'s `notifyOk` is the usual organiser
 * front door but it is deliberately title-only and keyed per surface, which
 * would collapse two rows finished in the same breath into one card. These
 * need a body line and a per-item key, so they call the store directly.
 *
 * Key is `setup:<row>:<conferenceId>` — it names the THING (rule 1), not the
 * instant it happened, so a re-render, a refetch or a second tab cannot stack
 * duplicates. TTL is finite: nothing here is actionable, the work is already
 * done, and a sticky card would sit on the dashboard until dismissed by hand.
 *
 * FIRST LOAD IS SILENT. The previous done-set lives in a ref that starts null;
 * the first pass after mount only records the baseline. An organiser arriving
 * at a conference with six rows already ticked gets nothing, which is the
 * whole point — only genuine transitions are news. The ref is re-baselined on
 * a conference change too, so switching conferences is equally quiet.
 */
/** Cards already shown in this browser, so a row's card appears ONCE, never
 *  again on a later visit or after a refetch flips a row back and forth. */
const SHOWN_NOTICES_KEY = 'gv-setup-notices-shown';
function noticeShown(id: string): boolean {
  try { return (JSON.parse(window.localStorage.getItem(SHOWN_NOTICES_KEY) || '[]') as string[]).includes(id); } catch { return false; }
}
function rememberNotice(id: string): void {
  try {
    const list = JSON.parse(window.localStorage.getItem(SHOWN_NOTICES_KEY) || '[]') as string[];
    if (!list.includes(id)) window.localStorage.setItem(SHOWN_NOTICES_KEY, JSON.stringify([...list, id].slice(-300)));
  } catch { /* private mode */ }
}

function SetupCompletionNotices({
  conferenceId,
  items,
  ready,
}: {
  conferenceId: string;
  items: { key: string; done: boolean }[];
  /** True once every input of the checklist has loaded. The baseline is taken
   *  only then, so rows that arrive late are never reported as just finished. */
  ready: boolean;
}) {
  const prevDone = useRef<Set<string> | null>(null);
  const prevConference = useRef<string | null>(null);
  // Compared by value, so the effect ignores the fresh array identity every
  // render produces and only wakes when a row actually flips.
  const doneSignature = items.filter(i => i.done).map(i => i.key).sort().join(',');

  useEffect(() => {
    if (!ready) return;
    const doneNow = new Set(doneSignature ? doneSignature.split(',') : []);
    const baseline = prevDone.current;
    const sameConference = prevConference.current === conferenceId;
    prevDone.current = doneNow;
    prevConference.current = conferenceId;
    // First pass for this conference: record where we started, say nothing.
    if (!baseline || !sameConference) return;
    for (const key of doneNow) {
      if (baseline.has(key)) continue;
      const copy = SETUP_DONE_NOTICE[key];
      if (!copy) continue;
      const id = `setup:${key}:${conferenceId}`;
      if (noticeShown(id)) continue;
      rememberNotice(id);
      notify({
        key: `setup:${key}:${conferenceId}`,
        kind: 'info',
        level: 'ok',
        title: copy.title,
        body: copy.body,
        ttlMs: SETUP_NOTICE_TTL_MS,
      });
    }
  }, [doneSignature, conferenceId, ready]);

  return null;
}

// ── Dashboard home, single-viewport neumorphic grid, no scroll ────────────

export default function DashboardPage() {
  const { conference, verification, money } = useManage();
  const { session } = useAuth();
  const [dash, setDash] = useState<DashData | null>(null);
  const [activity, setActivity] = useState<ActivityEvent[] | null>(null);
  // `now` starts at 0 (same on server + client, no hydration mismatch) and is
  // set on mount, then ticked every minute so relative times stay fresh.
  const [now, setNow] = useState(0);
  useEffect(() => {
    void Promise.resolve().then(() => setNow(Date.now()));
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  // Success toast for a redirect from /invites/organizer/[token] after
  // accepting, read via window.location rather than useSearchParams so this
  // stays a plain client-side effect (matches the pattern used for the
  // account-deletion and password-reset homepage toasts).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('organizerInvite') !== 'accepted') return;
    // Goes to the corner notification stack — the same cards the live committee
    // session raises — rather than a green strip that pushed the whole
    // dashboard down for five seconds. The store owns the countdown.
    notifyOk("Invite accepted. You're now part of the organizing team.", 'organizer-invite');
    const url = new URL(window.location.href);
    url.searchParams.delete('organizerInvite');
    window.history.replaceState({}, '', url.toString());
  }, []);

  useEffect(() => {
    if (!conference) return;
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    const confId = conference.id;
    (async () => {
      const [appsRes, committeesRes, chairInvRes, chairInvAllRes, roleCfgRes] = await Promise.all([
        // Paged: one request stops silently at 1,000 rows, which undercounted
        // every tile of a big conference.
        fetchAllRows((from, to) => supabase
          .from('applications')
          .select('id, user_id, submitted_at, status, payment_status, role, society_id, pledge_type, spots_pledged, advisors_pledged, attending')
          .eq('conference_id', confId)
          .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
          .order('id', { ascending: true })
          .range(from, to)),
        supabase
          .from('conference_committees')
          .select('id, chair_user_ids')
          .eq('conference_id', confId),
        // Chair invites that are still out: their committee counts as staffed
        // for the "Invite chairs" checklist row. Only the committee id is
        // needed — never the invitee's email.
        supabase
          .from('conference_chair_invites')
          .select('committee_id')
          .eq('conference_id', confId)
          .eq('status', 'pending'),
        // Who has accepted and what is still out. Declined and revoked rows are not counted.
        supabase
          .from('conference_chair_invites')
          .select('status, invited_user_id')
          .eq('conference_id', confId)
          .in('status', ['pending', 'accepted']),
        // Checklist v2, "Launch applications": is any role switched on with a
        // window that has not closed (the same rule as conference_setup_status).
        supabase
          .from('application_role_configs')
          .select('role, is_enabled, applications_open_at, applications_close_at')
          .eq('conference_id', confId),
      ]);
      setDash({
        apps: (appsRes.data ?? []) as AppRow[],
        committees: (committeesRes.data ?? []) as { id: string; chair_user_ids: string[] | null }[],
        pendingChairInviteCommitteeIds: ((chairInvRes.data ?? []) as { committee_id: string | null }[])
          .map(r => r.committee_id)
          .filter((id): id is string => !!id),
        chairInvites: (chairInvAllRes.data ?? []) as ChairInviteRow[],
        roleConfigs: (roleCfgRes.data ?? []) as DashData['roleConfigs'],
      });
    })();
  }, [conference?.id, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  // Checklist v2 (owner, 12 Oct 2026): "Go to the Communications page" and
  // "Visit the Store" are done once an organiser has opened that page. The
  // server stamps (conferences.comms_visited_at / store_visited_at, written by
  // mark_organiser_visit, scratch-checklist-v2.sql) are the truth;
  // localStorage, written by the same pages (src/lib/organiserVisits.ts and,
  // for Communications, src/lib/emailsExplored.ts), is the instant tick on the
  // way back. Read in an effect, never during render, so the server-rendered
  // markup still matches.
  const [emailsExplored, setEmailsExplored] = useState(false);
  const [commsVisited, setCommsVisited] = useState(false);
  const [storeVisited, setStoreVisited] = useState(false);
  const [visitsRead, setVisitsRead] = useState(false);
  useEffect(() => {
    if (!conference) return;
    // localStorage is an external store; it can only be read after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmailsExplored(hasExploredEmails(conference.id));
    setCommsVisited(hasVisitedOrganiserPage(conference.id, 'communications'));
    setStoreVisited(hasVisitedOrganiserPage(conference.id, 'store'));
    setVisitsRead(true);
  }, [conference?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The server's own answer per checklist key, from conference_setup_status().
   *  Re-read whenever the layout's verification answer changes (the dashboard
   *  asks for that whenever its checklist moves). Before the v2 SQL is applied
   *  it carries the old keys, and the rows below simply fall back to their
   *  client checks; nothing here assumes which keys come back. */
  // The launch track reads the same answer (it is handed down, never asked for a second time).
  const [serverDone, setServerDone] = useState<Record<string, boolean>>({});
  const [serverDoneLoaded, setServerDoneLoaded] = useState(false);
  useEffect(() => {
    if (!conference?.id || !session) return;
    let alive = true;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || !alive) return;
      const { data } = await client.rpc('conference_setup_status', { p_conference_id: conference.id });
      const items = (data as { items?: { key?: unknown; done?: unknown }[] } | null)?.items;
      if (!alive || !Array.isArray(items)) return;
      const next: Record<string, boolean> = {};
      for (const i of items) if (typeof i.key === 'string') next[i.key] = i.done === true;
      setServerDone(next);
      setServerDoneLoaded(true);
    })();
    return () => { alive = false; };
  }, [conference?.id, !!session, verification]); // eslint-disable-line react-hooks/exhaustive-deps

  // The launch track's Chairs step sent invites: re-read just the invite lists (two small reads),
  // so the step and the checklist see them at once without reloading the whole dashboard.
  const confIdForInvites = conference?.id;
  const refreshChairInvites = useCallback(async () => {
    const confId = confIdForInvites;
    if (!confId) return;
    const client = await getFreshAuthedClient();
    if (!client) return;
    const [pendingRes, allRes] = await Promise.all([
      client.from('conference_chair_invites').select('committee_id').eq('conference_id', confId).eq('status', 'pending'),
      client.from('conference_chair_invites').select('status, invited_user_id').eq('conference_id', confId).in('status', ['pending', 'accepted']),
    ]);
    if (pendingRes.error || allRes.error) return; // a failed read keeps what is on screen
    setDash(prev => prev && {
      ...prev,
      pendingChairInviteCommitteeIds: ((pendingRes.data ?? []) as { committee_id: string | null }[])
        .map(r => r.committee_id)
        .filter((id): id is string => !!id),
      chairInvites: (allRes.data ?? []) as ChairInviteRow[],
    });
  }, [confIdForInvites]);

  // True once every step is done or moved past: the feed below is read only then.
  const [trackFinished, setTrackFinished] = useState(false);

  /** "Go to the Communications page": a UNION, never a precedence chain, so a
   *  stale sibling can never outvote a true one (the old "Explore emails" row
   *  stuck for exactly that reason). emails_explored_at is the older stamp the
   *  same page has written on every first visit since Sep 2026, so it counts. */
  const commsStageDone =
    !!serverDone.communications
    || !!conference?.emails_explored_at
    || emailsExplored
    || commsVisited;
  // A verified conference has done its set-up; the Store row never nags it.
  const storeStageDone = !!serverDone.store || storeVisited || !!conference?.is_verified;

  const feedOn = !!conference?.is_verified || trackFinished;

  // The "Just Now" feed, read only when the finished dashboard shows: recent applications + allocations, expanded into
  // per-timestamp events (submitted / paid / checked-in / resubmitted /
  // allocated), merged newest-first.
  useEffect(() => {
    if (!feedOn) return;
    if (!conference || !session) return;
    const supabase = getAuthedClient(session.access_token);
    const confId = conference.id;
    const currency = conference.fee_currency;
    let cancelled = false;
    (async () => {
      const [appsRes, allocRes, decisionRes, payRes] = await Promise.all([
        supabase
          .from('applications')
          .select('id, user_id, role, submitted_at, checked_in_at, checked_in_by, resubmitted_at, invited_name, profiles(id, display_name, avatar_url)')
          .eq('conference_id', confId)
          .neq('status', 'payment_pending') // Pay when they apply: not sent yet (prompt 8)
          .order('submitted_at', { ascending: false })
          .limit(25),
        supabase
          .from('conference_allocations')
          .select('id, created_at, country_code, country_name, user_id, application_id, assigned_by, conference_committees:conference_committee_id(name, abbreviation, logo_url), profiles:user_id(id, display_name, avatar_url), societies:society_id(name)')
          .eq('conference_id', confId)
          .order('created_at', { ascending: false })
          .limit(15),
        // Decisions get their OWN window rather than riding along on the query
        // above. That one takes the newest 25 by submitted_at, so accepting a
        // six-month-old application — exactly the case a "who did this" feed
        // exists for — would fall outside it and never show. Ordering by
        // decided_at is also what the partial index is built for.
        supabase
          .from('applications')
          .select('id, user_id, status, decided_at, decided_by, invited_name, profiles(id, display_name, avatar_url)')
          .eq('conference_id', confId)
          .not('decided_at', 'is', null)
          .order('decided_at', { ascending: false })
          .limit(15),
        // Real payments from the payments ledger (prompt 59), one row per payment. A failed read adds none.
        Promise.resolve(supabase.rpc('recent_payments', { p_conference_id: confId, p_limit: 15 })).catch(() => ({ data: null, error: true })),
      ]);
      if (cancelled) return;
      const evs: ActivityEvent[] = [];
      // Actor id -> subject id, collected as events are built. The actor
      // columns are FKs to auth.users, NOT to public.profiles, so PostgREST
      // has no relationship to embed a second profiles join through — the
      // names/avatars come from one follow-up lookup keyed by these ids.
      const actorBySubject: { key: string; actorId: string; subjectId: string | null }[] = [];

      type ActApp = { id: string; user_id: string | null; role: string; submitted_at: string | null; checked_in_at: string | null; checked_in_by: string | null; resubmitted_at: string | null; invited_name: string | null; profiles: { id: string; display_name: string; avatar_url: string | null } | null };
      type PayRow = { key: string; at: string; user_id: string | null; name: string | null; avatar_url: string | null; total_cents: number; currency: string | null };
      if (!payRes.error && Array.isArray(payRes.data)) {
        for (const p of payRes.data as PayRow[]) {
          const ts = new Date(p.at).getTime();
          if (!Number.isFinite(ts)) continue;
          evs.push({ key: `pay-${p.key}`, ts, kind: 'payment', name: p.name ?? 'Someone', subject: { id: p.user_id, avatarUrl: p.avatar_url }, detail: formatFee(Number(p.total_cents) / 100, p.currency || currency) });
        }
      }
      for (const a of (appsRes.data ?? []) as unknown as ActApp[]) {
        const name = a.profiles?.display_name ?? a.invited_name ?? 'Someone';
        const subject = { id: a.profiles?.id ?? null, avatarUrl: a.profiles?.avatar_url ?? null };
        // submitted / resubmitted are the applicant's OWN doing —
        // self-service, so they deliberately carry no actor.
        if (a.submitted_at) evs.push({ key: `sub-${a.id}`, ts: new Date(a.submitted_at).getTime(), kind: 'application', name, subject, detail: roleWord(a.role).toLowerCase() });
        if (a.checked_in_at) {
          const key = `chk-${a.id}`;
          evs.push({ key, ts: new Date(a.checked_in_at).getTime(), kind: 'checkin', name, subject });
          if (a.checked_in_by) actorBySubject.push({ key, actorId: a.checked_in_by, subjectId: a.user_id });
        }
        if (a.resubmitted_at) evs.push({ key: `res-${a.id}`, ts: new Date(a.resubmitted_at).getTime(), kind: 'resubmit', name, subject });
      }

      type ActAlloc = { id: string; created_at: string | null; country_code: string | null; country_name: string | null; user_id: string | null; application_id: string | null; assigned_by: string | null; conference_committees: { name: string; abbreviation: string | null; logo_url: string | null } | null; profiles: { id: string; display_name: string; avatar_url: string | null } | null; societies: { name: string } | null };
      // Applications that already have an allocation event this pass; their
      // 'assigned' decision is the same moment told twice, so it is dropped.
      const allocatedAppIds = new Set<string>();
      for (const al of (allocRes.data ?? []) as unknown as ActAlloc[]) {
        if (!al.created_at) continue;
        const who = al.profiles?.display_name ?? al.societies?.name ?? 'A delegation';
        const committee = al.conference_committees?.abbreviation ?? al.conference_committees?.name;
        const detail = [al.country_name, committee].filter(Boolean).join(' in ') || undefined;
        const cc = al.conference_committees;
        const key = `alloc-${al.id}`;
        evs.push({
          key, ts: new Date(al.created_at).getTime(), kind: 'allocation', name: who, detail,
          seat: (al.country_name || cc) ? {
            countryCode: al.country_code,
            countryName: al.country_name,
            committee: cc ? { name: cc.name, abbreviation: cc.abbreviation, logoUrl: cc.logo_url } : null,
          } : undefined,
          // A delegation-level allocation has no `profiles` row — `who` is the
          // society's name, which is an organisation and not a face.
          subject: { id: al.profiles?.id ?? null, avatarUrl: al.profiles?.avatar_url ?? null },
        });
        if (al.application_id) allocatedAppIds.add(al.application_id);
        if (al.assigned_by) actorBySubject.push({ key, actorId: al.assigned_by, subjectId: al.user_id });
      }

      // Organiser decisions — the "someone else did this" case the actor chip
      // exists for. Built from their own query so an old application decided
      // today is never outside the window.
      type ActDecision = { id: string; user_id: string | null; status: string; decided_at: string | null; decided_by: string | null; invited_name: string | null; profiles: { id: string; display_name: string; avatar_url: string | null } | null };
      for (const d of (decisionRes.data ?? []) as unknown as ActDecision[]) {
        if (!d.decided_at) continue;
        const word = DECISION_WORD[d.status];
        if (!word) continue;
        // The allocation event already says this, with country and committee.
        // Chair seatings have no allocation row, so they still come through.
        if (d.status === 'assigned' && allocatedAppIds.has(d.id)) continue;
        const key = `dec-${d.id}`;
        evs.push({
          key,
          ts: new Date(d.decided_at).getTime(),
          kind: decisionKind(d.status),
          name: d.profiles?.display_name ?? d.invited_name ?? 'Someone',
          subject: { id: d.profiles?.id ?? null, avatarUrl: d.profiles?.avatar_url ?? null },
          detail: word,
        });
        if (d.decided_by) actorBySubject.push({ key, actorId: d.decided_by, subjectId: d.user_id });
      }

      evs.sort((x, y) => y.ts - x.ts);

      // The WHOLE list is kept in state now, not the top 8. The card still
      // paints only its first few rows (ACTIVITY_INLINE_LIMIT) — clicking it
      // opens the rest in a modal, and that modal reads this same array. One
      // feed, one query, one attribution pass; no second fetch on open.
      //
      // Attribution therefore has to cover every event rather than only the
      // visible slice. That is still ONE lookup: the ids are de-duplicated,
      // and the three queries above are capped at 25/15/15 rows between them,
      // so the distinct actors are a handful of organisers however busy the
      // conference is.
      const pending = actorBySubject.filter(r => r.actorId !== r.subjectId);
      if (pending.length > 0) {
        const { data: actorRows } = await supabase
          .from('profiles')
          .select('id, display_name, avatar_url')
          .in('id', Array.from(new Set(pending.map(r => r.actorId))));
        if (cancelled) return;
        const byId = new Map(
          ((actorRows ?? []) as { id: string; display_name: string | null; avatar_url: string | null }[])
            .map(p => [p.id, { id: p.id, name: p.display_name ?? 'An organiser', avatarUrl: p.avatar_url }]),
        );
        const actorByKey = new Map(pending.map(r => [r.key, byId.get(r.actorId)]));
        for (const ev of evs) {
          const actor = actorByKey.get(ev.key);
          if (actor) ev.actor = actor;
        }
      }
      setActivity(evs);
    })();
    return () => { cancelled = true; };
  }, [conference?.id, !!session, feedOn]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!conference || !dash) {
    return (
      <div className="gv-dash">
        <style>{DASH_CSS}</style>
        <LaunchSkeleton />
      </div>
    );
  }

  const slug = conference.slug;
  const committeeCount = dash.committees.length;
  // A committee counts as handled once a chair is assigned, or invited and not answered yet.
  const invited = new Set(dash.pendingChairInviteCommitteeIds);
  const chairOnOne = dash.committees.some(c => (c.chair_user_ids?.length ?? 0) > 0 || invited.has(c.id));
  const applicationsLaunched = !!serverDone.applications || dash.roleConfigs.some(r => {
    const state = roleWindowState(r, now);
    return state === 'open' || state === 'not_open';
  });
  const byRole = applicationsByRole(dash.apps, dash.chairInvites);
  const acceptedOf = (k: string) => byRole.find(r => r.key === k)?.accepted ?? 0;
  const paymentsReady = conferencePaymentsReady(conference);

  // The seven steps of the blue checkmark: the client twin of conference_setup_status()
  // (same keys, same order; .claude/rules/checkmark-and-launch-track.md). A step is done
  // when either side says so.
  const steps = [
    { key: 'page', done: !!conference.banner_url && !!conference.description?.trim() && !conference.dates_tbd && !!conference.start_date },
    { key: 'committees', done: committeeCount > 0 },
    { key: 'financials', done: paymentsReady },
    { key: 'applications', done: applicationsLaunched },
    { key: 'communications', done: commsStageDone },
    { key: 'chairs', done: chairOnOne || !!serverDone.chairs },
    { key: 'store', done: storeStageDone },
  ];
  const doneOf = (k: string) => steps.find(s => s.key === k)?.done ?? false;

  return (
    <div className="gv-dash relative" style={{ fontFamily: 'var(--font-brand), sans-serif', overflowX: 'clip' }}>
      <style>{DASH_CSS}</style>
      <h1 className="sr-only">{conference.full_name}, dashboard</h1>
      <FoundersWelcome conferenceId={conference.id} />
      {/* Emails the database refused to send because they were empty. Nothing is drawn while there is none. */}
      <EmailIssuesNotice conferenceId={conference.id} slug={slug} compact />
      {/* Headless: the stored checkmark, the wizard's outcome and the step-done cards. */}
      <VerificationRefresher doneCount={steps.filter(s => s.done).length} />
      <CreateOutcomeNotice />
      <SetupCompletionNotices conferenceId={conference.id} items={steps} ready={serverDoneLoaded && visitsRead} />
      <LaunchDashboard
        conference={conference}
        slug={slug}
        apps={dash.apps}
        acceptedChairs={byRole.find(r => r.key === 'chairs')?.applied ?? 0}
        also={{ chairs: acceptedOf('chairs'), advisors: acceptedOf('advisors'), observers: acceptedOf('observers') }}
        money={money}
        statusKeys={serverDone}
        statusLoaded={serverDoneLoaded}
        onChairsProgress={refreshChairInvites}
        onFinishedChange={setTrackFinished}
        activity={activity}
        now={now}
        truth={{
          page: doneOf('page'),
          committees: doneOf('committees'),
          applications: applicationsLaunched,
          financials: paymentsReady,
          chairs: doneOf('chairs'),
          communications: commsStageDone,
          store: storeStageDone,
        }}
      />
    </div>
  );
}
