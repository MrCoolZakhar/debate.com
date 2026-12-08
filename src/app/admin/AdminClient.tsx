'use client';

// Gavelling staff console: one tab per area of the platform.
//
// SECURITY: this component holds no access logic worth trusting. The gate is
// admin_conference_overview(), a SECURITY DEFINER function that raises
// 'not authorised' unless is_platform_admin(). A non-staff visitor who loads
// this page gets an error from the database and sees the same "nothing here"
// screen as a logged-out one — the route being reachable leaks nothing. The tab
// shell renders only AFTER that RPC has succeeded, so an outsider never even
// sees the tabs; each sibling tab still owns (and must keep) its own DB-side
// gate, because a UI that never renders is not a permission.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Briefcase, Building2, Gamepad2, Radio, ShoppingBag, Users, TrendingUp } from 'lucide-react';
import SiteNav from '@/components/SiteNav';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import ConferencesTab, { type AdminConferenceRow } from './ConferencesTab';
import { isPastConference } from './conferenceDates';
import { outstandingPledgedSpotsByConference, type PledgeRow } from '@/lib/pledgedSpots';
import { fetchAdminSocialOrders } from '@/lib/marketing';
import { fetchAdminAmbassadorApplications } from '@/lib/ambassadorProgram';
import { CountDot } from './reviewKit';

// ── Sibling tabs. Each is self-contained: no required props, fetches its own
// data, owns its own loading/empty/denied states. Built concurrently by other
// agents; if any of these three modules is missing the build fails on the
// import alone, which is expected until they land.
import UsersTab from './UsersTab';
import LiveCommitteesTab from './LiveCommitteesTab';
// The morning landing page: platform numbers, grouped for a founder read.
// Same contract as the other siblings — no props, own fetch, own DB-side gate
// (admin_platform_metrics / admin_data_lists, both is_platform_admin).
import DataTab from './DataTab';
import TrafficTab from './TrafficTab';
import StoreTab from './StoreTab';
// MUNillion and any later game: today in detail, every past day, the weeks (owner, 29 Nov 2026).
import GamesTab from './GamesTab';
// The Job Board: every listing (hide / unhide) and Gavelling's premium listings.
import JobBoardTab from './JobBoardTab';
// Gavelling's own conference listings: hand over to the organiser, hide, show again.

// Shared branded spinner (Gavelling green), built by a sibling agent.
import Loader from '@/components/Loader';

// Activity lives inside Traffic as its second view (owner, 29 Nov 2026).
type TabKey = 'data' | 'traffic' | 'games' | 'store' | 'conferences' | 'users' | 'live' | 'jobs';

// Data is first and is the default: this console is opened every morning to
// read the numbers, and the other four tabs are what you go to afterwards.
const TABS: { key: TabKey; label: string; icon: typeof Building2 }[] = [
  { key: 'data',        label: 'Data',        icon: BarChart3 },
  { key: 'traffic',     label: 'Traffic',     icon: TrendingUp },
  { key: 'games',       label: 'Games',       icon: Gamepad2 },
  { key: 'store',       label: 'Store',       icon: ShoppingBag },
  { key: 'conferences', label: 'Conferences', icon: Building2 },
  { key: 'users',       label: 'Users',       icon: Users },
  { key: 'live',        label: 'Live',        icon: Radio },
  { key: 'jobs',        label: 'Job Board',   icon: Briefcase },
];

export default function AdminClient() {
  const { session, user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<AdminConferenceRow[] | null>(null);
  const [logos, setLogos] = useState<Record<string, string | null>>({});
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  /** Conference id → delegation spots pledged that nobody has registered
   *  against yet. Not in admin_conference_overview()'s return type (changing a
   *  function's signature means dropping and recreating it), so it is a
   *  follow-up read, netted off client side. */
  const [pledged, setPledged] = useState<Record<string, number>>({});
  /** Conference id → organizer_id, so a click on the organiser opens their account. */
  const [organizerIds, setOrganizerIds] = useState<Record<string, string | null>>({});
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState<TabKey>('data');
  /** Instagram orders waiting and ambassador applications not yet read: the red dots on Store and Job Board. */
  const [queues, setQueues] = useState<{ orders: number; ambassadors: number }>({ orders: 0, ambassadors: 0 });
  const readQueues = useCallback(async () => {
    const [orders, ambassadors] = await Promise.all([
      fetchAdminSocialOrders('ordered').then((l) => l.length).catch(() => null),
      fetchAdminAmbassadorApplications('submitted').then((l) => l.length).catch(() => null),
    ]);
    setQueues((q) => ({ orders: orders ?? q.orders, ambassadors: ambassadors ?? q.ambassadors }));
  }, []);
  // Keyed on the user id, never the token; again whenever a tab reports a change.
  useEffect(() => { if (userId) void Promise.resolve().then(() => readQueues()); }, [userId, readQueues]);

  const load = useCallback(async () => {
    if (!session) { setDenied(true); return; }
    const supabase = getAuthedClient(session.access_token);
    const { data, error } = await supabase.rpc('admin_conference_overview');
    if (error) { setDenied(true); return; }
    setRows((data ?? []) as AdminConferenceRow[]);

    // Logos and organiser avatars are not part of admin_conference_overview()'s
    // return type, so they come from two follow-up reads. NEITHER widens the
    // staff gate:
    //   • `conferences` already has a public SELECT policy ("Anyone can read
    //     conferences by link") — the anon key could fetch this already.
    //   • `profiles` is read under the EXISTING "Organizers read co-organizer
    //     profiles" policy, which passes here only because
    //     is_conference_organizer() short-circuits on is_platform_admin(). A
    //     non-staff caller gets zero rows from RLS, and never reaches this code
    //     at all because the RPC above already failed.
    // Either read failing is harmless: rows fall back to monogram / initials.

    // Pledged delegation spots, platform wide. An application row is one
    // person; a pledge of 20 spots is twenty, so the "apps" column on the
    // conferences tab would otherwise read a 200-person delegation conference
    // as a handful of rows. Scoped to rows that can possibly matter — the ones
    // that pledged, and the ones that belong to a delegation and therefore
    // fill a pledge — so this is a few hundred rows, not the whole table.
    // Readable here for the same reason as `profiles` above:
    // is_conference_organizer() short-circuits on is_platform_admin(). A failed
    // read just leaves the pledged figures off the rows.
    void (async () => {
      const { data: pledgeRows } = await supabase
        .from('applications')
        .select('id, conference_id, status, society_id, pledge_type, spots_pledged, advisors_pledged')
        .or('society_id.not.is.null,pledge_type.eq.delegation');
      if (!pledgeRows) return;
      const map = outstandingPledgedSpotsByConference(
        pledgeRows as (PledgeRow & { conference_id: string | null })[],
      );
      setPledged(Object.fromEntries(map));
    })();

    // Gavelling listings (listed_by = 'gavelling') never appear anywhere in
    // the admin dashboard (Peter, 20 Oct 2026); the RPCs exclude them too.
    const { data: confRows } = await supabase
      .from('conferences')
      .select('id, logo_url, organizer_id')
      .eq('listed_by', 'organiser');
    if (!confRows) return;

    const logoMap: Record<string, string | null> = {};
    const organizerOf: Record<string, string | null> = {};
    for (const c of confRows as { id: string; logo_url: string | null; organizer_id: string | null }[]) {
      logoMap[c.id] = c.logo_url;
      organizerOf[c.id] = c.organizer_id;
    }
    setLogos(logoMap);
    setOrganizerIds(organizerOf);

    const organizerIds = Array.from(new Set(Object.values(organizerOf).filter((x): x is string => !!x)));
    if (organizerIds.length === 0) return;
    const { data: profileRows } = await supabase.from('profiles').select('id, avatar_url').in('id', organizerIds);
    if (!profileRows) return;

    const avatarOfUser = new Map((profileRows as { id: string; avatar_url: string | null }[]).map(p => [p.id, p.avatar_url]));
    const byConference: Record<string, string | null> = {};
    for (const [confId, userId] of Object.entries(organizerOf)) {
      byConference[confId] = userId ? avatarOfUser.get(userId) ?? null : null;
    }
    setAvatars(byConference);
  }, [session]);

  useEffect(() => { if (!authLoading) void Promise.resolve().then(() => load()); }, [authLoading, load]);

  // The tab badge counts current and upcoming conferences only; past ones have
  // their own section inside the tab and are not part of the total.
  const counts = useMemo(() => ({ conferences: (rows ?? []).filter(r => !isPastConference(r)).length }), [rows]);

  if (authLoading || (!rows && !denied)) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: NEU.base }}>
        <SiteNav />
        <div className="flex justify-center" style={{ padding: '96px 0' }}>
          <Loader size={40} />
        </div>
      </div>
    );
  }

  // Deliberately bland and identical for "logged out", "not staff" and "RPC
  // failed" — it should not confirm that a staff view exists here.
  if (denied || !rows) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: NEU.base }}>
        <SiteNav />
        <div className="flex flex-col items-center justify-center text-center px-6" style={{ minHeight: '60vh' }}>
          <h1 className="font-black text-xl" style={{ color: NEU.ink, fontFamily: OUTFIT }}>Nothing here</h1>
          <p className="mt-2 text-sm" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
            This page isn&apos;t available for your account.
          </p>
          <Link href="/" className="mt-6 text-sm font-bold" style={{ color: NEU.forest, fontFamily: OUTFIT }}>
            Back to Gavelling →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', backgroundColor: NEU.base }}>
      <SiteNav />
      <main className="mx-auto w-full max-w-7xl px-5 md:px-8 py-9">
        {/* Header (owner, 29 Nov 2026 redesign): one plain title, no icon tile, no capitals eyebrow. */}
        <div className="flex items-end justify-between gap-4 flex-wrap mb-5">
          <div>
            <h1 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 'clamp(24px, 2.4vw, 32px)', color: NEU.ink, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              Platform Console
            </h1>
            <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>
              Gavelling staff only
            </p>
          </div>
        </div>

        {/* Tab bar: one row of quiet tabs, the active one a forest underline and ink text. Arrow keys move between
            tabs (roving tabindex), matching the ARIA tabs pattern. Sticky, with no band of its own at rest. */}
        <div
          role="tablist"
          aria-label="Staff console sections"
          className="flex items-center gap-1 mb-7 overflow-x-auto"
          style={{ borderBottom: '1px solid rgba(27,56,40,0.12)', scrollbarWidth: 'none' }}
        >
          {TABS.map((t, i) => {
            const on = tab === t.key;
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                role="tab"
                id={`admin-tab-${t.key}`}
                aria-selected={on}
                aria-controls={`admin-panel-${t.key}`}
                tabIndex={on ? 0 : -1}
                onClick={() => setTab(t.key)}
                onKeyDown={e => {
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                  e.preventDefault();
                  const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
                  setTab(next.key);
                  document.getElementById(`admin-tab-${next.key}`)?.focus();
                }}
                className="inline-flex items-center gap-2 flex-shrink-0 focus:outline-none focus-visible:ring-2"
                style={{
                  padding: '11px 14px 12px', border: 'none', background: 'transparent', cursor: 'pointer',
                  fontFamily: OUTFIT, fontSize: 14, fontWeight: on ? 700 : 500,
                  color: on ? NEU.ink : NEU.inkSoft,
                  boxShadow: on ? `inset 0 -2.5px 0 ${NEU.forest}` : 'none',
                  transition: `color 200ms ${EASE}, box-shadow 200ms ${EASE}`,
                }}
              >
                <Icon size={16} strokeWidth={1.5} style={{ color: on ? NEU.forest : NEU.inkSoft }} />
                {t.label}
                {t.key === 'conferences' && (
                  <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: on ? NEU.forest : NEU.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                    {counts.conferences}
                  </span>
                )}
                {t.key === 'store' && <CountDot n={queues.orders} />}
                {t.key === 'jobs' && <CountDot n={queues.ambassadors} />}
              </button>
            );
          })}
        </div>

        {/* Panels. Only the selected tab mounts, so a sibling tab never fetches
            until a staff member actually opens it. */}
        <div role="tabpanel" id={`admin-panel-${tab}`} aria-labelledby={`admin-tab-${tab}`}>
          {tab === 'data' && <DataTab />}
          {tab === 'traffic' && <TrafficTab />}
          {tab === 'games' && <GamesTab />}
          {tab === 'store' && <StoreTab waiting={queues.orders} onCountsChanged={() => void readQueues()} />}
          {tab === 'conferences' && <ConferencesTab rows={rows} logos={logos} avatars={avatars} pledged={pledged} organizerIds={organizerIds} onChanged={() => void load()} />}
          {tab === 'users' && <UsersTab />}
          {tab === 'live' && <LiveCommitteesTab />}
          {tab === 'jobs' && <JobBoardTab fresh={queues.ambassadors} onCountsChanged={() => void readQueues()} />}
        </div>
      </main>
    </div>
  );
}
