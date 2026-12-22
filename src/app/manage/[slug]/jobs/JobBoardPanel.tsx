'use client';

// /manage/[slug]/jobs, the organizer Job Board (docs/conferences/job-board.md).
// Rewritten for prompt 2: the legacy postings code is gone. The manage layout
// gates the page by the job_board permission (SECTION_PERMS jobs); owners
// always pass, and the server answers with a sentence when promoting or a paid
// listing also needs the Store permission.
//
// Two columns that fill the width: the listings as the main column (prompt 72:
// filters Open, Expired, Drafts, Hidden and All, Open first, and the role band
// narrows by role; the funnel's Started and Applied open the people behind
// them in ListingPeoplePopup); the digest (job_digest) and the emails card (job_settings_set) at
// the side. Pop-ups: PostingPopup (post and edit, with "Publish and promote")
// and PromotePopup. Short on credits closes the pop-up first, then
// useJobTopUp opens the credits pop-up and retries the same call once.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Briefcase, Eye, Layers, Mail, Megaphone, MousePointerClick, Plus, UserSearch } from 'lucide-react';
import { GoldButton, GoldButtonStyles } from '@/components/GoldButton';
import ListingPeoplePopup from './ListingPeoplePopup';
import ListingTrafficPopup from './ListingTrafficPopup';
import { useManage } from '@/app/manage/[slug]/layout';
import { useAuth } from '@/components/AuthProvider';
import { GoldWord } from '@/components/BrandHeading';
import { NEU, OUTFIT } from '@/components/neu';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { STORE_CSS } from '../store/storeKit';
import { CARD_ACCENT, ICON_STROKE, JOB_KIT_CSS, BoardCard, EmptyArt, JobCount, RoleBand } from './jobKit';
import type { JobRole } from '@/lib/jobBoard';
import ListingRow, { ROW_CSS } from './ListingRow';
import PostingPopup, { type ShortRequest } from './PostingPopup';
import PromotePopup from './PromotePopup';
import CommitteePackPopup from './CommitteePackPopup';
import JobBoardOnboarding from './JobBoardOnboarding';
import CopyToPopup from './CopyToPopup';
import FindPeoplePopup from './FindPeoplePopup';
import SentInvitesCard from './SentInvitesCard';
import { useJobTopUp } from './useJobTopUp';
import { getFreshAuthedClient } from '@/lib/supabase-auth';

/** The Job Board's visit stamp: once per conference per page load (prompt 81). */
const jobsVisitSent = new Set<string>();
const VISIT_AFTER_MS = 5000;
import {
  dayLabel, readDigest, readPanel, setJobSettings,
  type DigestLine, type JobPanel, type MyMode, type OrgListing,
} from './jobsApi';

const INK = '#1C1410';
const INK_SOFT = '#5C5140';
const FOREST = '#1B3828';

type Popup = { kind: 'post'; listing: OrgListing | null } | { kind: 'promote'; listing: OrgListing } | { kind: 'pack' } | { kind: 'find' } | { kind: 'copy'; listing: OrgListing }
  | { kind: 'people'; listing: OrgListing; stage: 'started' | 'applied' }
  | { kind: 'traffic'; listing: OrgListing; metric: 'views' | 'clicks' } | null;

/** A draft the database wrote by itself when chair applications opened (prompt 44):
 *  a chair draft with no offers, no screening questions and no deadline. */
function isAutoDraft(l: OrgListing): boolean {
  const o = l.offers;
  const noOffers = !o || !(o.paid || o.accommodation || o.travel || o.certificate || o.letter);
  return l.shown === 'draft' && l.role === 'chair' && noOffers && (l.questions?.length ?? 0) === 0 && !l.deadline;
}

// Prompt 72: "All" lists live, drafts, hidden, closed; newest first inside each.
const ORDER: Record<string, number> = { live: 0, draft: 1, hidden: 2, closed: 3 };
type ListFilter = 'live' | 'closed' | 'draft' | 'hidden' | 'all';
const FILTERS: { key: ListFilter; label: string; empty: string }[] = [
  { key: 'live', label: 'Open', empty: 'No open listings' },
  { key: 'closed', label: 'Expired', empty: 'No expired listings' },
  { key: 'draft', label: 'Drafts', empty: 'No drafts' },
  { key: 'hidden', label: 'Hidden', empty: 'No hidden listings' },
  { key: 'all', label: 'All', empty: 'No listings' },
];
const newestFirst = (a: OrgListing, b: OrgListing) => (b.published_at ?? '').localeCompare(a.published_at ?? '');

/** The organiser's Job Board (moved from jobs/page.tsx; Team > Job Board since
 *  14 Nov 2026). `embedded`: inside the Team page, so its own page title and
 *  outer padding are left out; everything else is unchanged. */
export default function JobBoardPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const { conference } = useManage();
  const { user } = useAuth();
  const confId = conference?.id ?? null;
  const [panel, setPanel] = useState<JobPanel | null>(null);
  const [panelErr, setPanelErr] = useState<string | null>(null);
  const [digest, setDigest] = useState<{ lines: DigestLine[]; views_week: number; clicks_week: number } | null>(null);
  const [digestErr, setDigestErr] = useState<string | null>(null);
  const [popup, setPopup] = useState<Popup>(null);
  const topUp = useJobTopUp();
  const [invitesKey, setInvitesKey] = useState(0);
  const seq = useRef(0);

  const apply = useCallback((p: Awaited<ReturnType<typeof readPanel>>, d: Awaited<ReturnType<typeof readDigest>>) => {
    if (p.ok) { setPanel(p); setPanelErr(null); } else setPanelErr(p.message);
    if (d.ok) { setDigest({ lines: d.lines, views_week: d.views_week, clicks_week: d.clicks_week }); setDigestErr(null); } else setDigestErr(d.message);
  }, []);

  const reload = useCallback(async () => {
    if (!confId) return;
    setInvitesKey((k) => k + 1);
    const mine = ++seq.current;
    const [p, d] = await Promise.all([readPanel(confId), readDigest(confId)]);
    if (mine === seq.current) apply(p, d);
  }, [confId, apply]);

  useEffect(() => {
    if (!confId) return;
    const mine = ++seq.current;
    void Promise.all([readPanel(confId), readDigest(confId)]).then(([p, d]) => {
      if (mine === seq.current) apply(p, d);
    });
  }, [confId, apply]);

  // ?promote=<listing id> (the "Promote for 3 credits" button in the poster's
  // nudge emails): once the panel has loaded, the Promote pop-up for that
  // listing when it is live and promotable, else a quiet line; the param then
  // leaves the URL.
  const [promoteGone, setPromoteGone] = useState(false);
  // Looking at the Job Board completes "List Chair, Secretariat or Staff
  // Positions" (prompt 81): once the panel has loaded and the tab has been in
  // view for 5 seconds, mark_organiser_visit(conference, 'jobs'), once per page
  // load, fire and forget, like Communications and the Store. The timer pauses
  // while the document is hidden and starts again if the tab is left.
  const panelLoaded = !!panel;
  useEffect(() => {
    if (!panelLoaded || !confId || jobsVisitSent.has(confId)) return;
    let left = VISIT_AFTER_MS;
    let startedAt: number | null = null;
    let timer: number | undefined;
    const fire = () => {
      if (jobsVisitSent.has(confId)) return;
      jobsVisitSent.add(confId);
      void (async () => {
        try {
          const client = await getFreshAuthedClient();
          if (client) await client.rpc('mark_organiser_visit', { p_conference: confId, p_page: 'jobs' });
        } catch { /* silent by design: nothing on screen depends on it */ }
      })();
    };
    const run = () => { startedAt = Date.now(); timer = window.setTimeout(fire, left); };
    const pause = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      if (startedAt !== null) left = Math.max(0, left - (Date.now() - startedAt));
      startedAt = null;
    };
    const onVis = () => { if (document.visibilityState === 'visible') { if (startedAt === null) run(); } else pause(); };
    if (document.visibilityState === 'visible') run();
    document.addEventListener('visibilitychange', onVis);
    return () => { pause(); document.removeEventListener('visibilitychange', onVis); };
  }, [panelLoaded, confId]);
  const promoteDone = useRef(false);
  useEffect(() => {
    if (!panel || promoteDone.current) return;
    const url = new URL(window.location.href);
    // ?open=post | find (the Team page's "Post a role" and "Find chairs"): that pop-up, once.
    const ask = url.searchParams.get('open');
    if (ask === 'post' || ask === 'find') {
      const t = window.setTimeout(() => {
        if (promoteDone.current) return;
        promoteDone.current = true;
        url.searchParams.delete('open');
        replaceUrlInPlace(url.pathname + url.search + url.hash);
        setPopup(ask === 'post' ? { kind: 'post', listing: null } : { kind: 'find' });
      }, 0);
      return () => window.clearTimeout(t);
    }
    const pid = url.searchParams.get('promote');
    if (!pid) { promoteDone.current = true; return; }
    const t = window.setTimeout(() => {
      if (promoteDone.current) return;
      promoteDone.current = true;
      url.searchParams.delete('promote');
      replaceUrlInPlace(url.pathname + url.search + url.hash);
      const target = panel.listings.find((l) => l.id === pid);
      if (target && target.shown === 'live') {
        if (panel.can_promote) setPopup({ kind: 'promote', listing: target });
      } else {
        setPromoteGone(true);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [panel]);

  const listings = useMemo(
    () => [...(panel?.listings ?? [])].sort((a, b) => ((ORDER[a.shown] ?? 9) - (ORDER[b.shown] ?? 9)) || newestFirst(a, b)),
    [panel],
  );
  // Open on every load; no live listing but some drafts: Drafts, so a first visit is never empty.
  const [filterPick, setFilterPick] = useState<ListFilter | null>(null);
  const [roleFilter, setRoleFilter] = useState<JobRole | null>(null);
  const filter: ListFilter = filterPick
    ?? (!listings.some((l) => l.shown === 'live') && listings.some((l) => l.shown === 'draft') ? 'draft' : 'live');
  const filterCount = (k: ListFilter) => (k === 'all' ? listings.length : listings.filter((l) => l.shown === k).length);
  const visible = listings.filter((l) => (filter === 'all' || l.shown === filter) && (!roleFilter || l.role === roleFilter));

  const liveByRole = useMemo(() => {
    const n: Record<JobRole, number> = { chair: 0, secretariat: 0, staff: 0 };
    for (const l of listings) if (l.shown === 'live' && l.role in n) n[l.role] += 1;
    return n;
  }, [listings]);

  const handOffShort = useCallback((req: ShortRequest) => {
    setPopup(null);
    topUp({ need: req.need, retry: req.retry, okMessage: req.okMessage, onSettled: () => { void reload(); } });
  }, [topUp, reload]);

  const promoted = useCallback((endsOn: string | null) => {
    setPopup(null);
    notifyOk(endsOn ? `Promoted until ${dayLabel(endsOn)}` : 'Your listing is promoted', 'jobs');
    void reload();
  }, [reload]);

  if (!conference) return null;
  const slug = conference.slug;
  // Prompt 44: whether chair applications are open (the auto drafts follow them).
  const chairOn = !!panel?.roles.some((r) => r.role === 'chair' && r.enabled);
  const draftCount = listings.filter((l) => l.shown === 'draft').length;
  const liveListings = (panel?.listings ?? []).filter((l) => l.shown === 'live');

  return (
    <div className={embedded ? 'gv-jb' : 'gv-jb px-6 md:px-10 py-8'}>
      <style>{STORE_CSS}</style>
      <style>{JOB_KIT_CSS}</style>
      <style>{ROW_CSS}</style>
      <style>{PAGE_CSS}</style>
      <GoldButtonStyles />

      {/* Embedded in the Team page: one row of actions under its header, no title and no gap (prompt 72). */}
      <header className={`gv-jb-head${embedded ? ' gv-jb-head-embedded' : ''}`}>
        {!embedded && (
        <div>
          <p style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: NEU.inkSoft, letterSpacing: '0.06em', margin: '0 0 6px' }}>
            {conference.acronym} / Job Board
          </p>
          <h1 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 'clamp(32px, 3.4vw, 42px)', letterSpacing: '-0.025em', lineHeight: 1.05, color: INK, margin: 0 }}>
            Job <GoldWord>Board</GoldWord>
          </h1>
        </div>
        )}
        {panel && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" className="gv-st-btn gv-st-forest gv-jb-post" onClick={() => setPopup({ kind: 'post', listing: null })}>
              <Plus size={17} strokeWidth={2} aria-hidden /> Post a listing
            </button>
            {panel.can_promote && liveListings.length > 0 && (
              <GoldButton className="gv-jb-gold" onClick={() => setPopup({ kind: 'promote', listing: liveListings[0] })}>
                <Megaphone size={17} strokeWidth={ICON_STROKE} aria-hidden /> Promote a listing
              </GoldButton>
            )}
            {/* Always there (prompt 76): each pop-up says what has to come first. */}
            <button type="button" className="gv-st-btn gv-st-outline gv-jb-post" onClick={() => setPopup({ kind: 'find' })}>
              <UserSearch size={17} strokeWidth={ICON_STROKE} aria-hidden /> Find people
            </button>
            <button type="button" className="gv-st-btn gv-st-outline gv-jb-post" onClick={() => setPopup({ kind: 'pack' })}>
              <Layers size={17} strokeWidth={ICON_STROKE} aria-hidden /> Post chair roles for every committee
            </button>
          </div>
        )}
      </header>

      {promoteGone && (
        <p style={{ fontFamily: OUTFIT, fontSize: 14, color: INK_SOFT, margin: '-18px 0 22px' }}>This listing is no longer live.</p>
      )}

      {!panel && panelErr ? (
        <p className="gv-st-err" role="alert">{panelErr} <button type="button" className="gv-st-link" onClick={() => { void reload(); }}>Try again</button></p>
      ) : !panel ? (
        <div className="gv-jb-grid" aria-busy="true">
          <div className="gv-jb-skel" style={{ minHeight: 420 }} />
          <div className="gv-jb-side"><div className="gv-jb-skel" style={{ minHeight: 220 }} /><div className="gv-jb-skel" style={{ minHeight: 160 }} /></div>
        </div>
      ) : (
        <div className="gv-jb-grid">
          {/* ── Listings, then the invites beneath ── */}
          <div className="gv-jb-side">
          <BoardCard
            title="Your Listings"
            hint="Chair, secretariat and staff listings on the Job Board. Listings where people apply on Gavelling are free; a listing that applies on another site costs credits once"
            icon={Briefcase}
            focus
            className="gv-jb-main"
          >
            {listings.length === 0 && panel.onboarding ? (
              // First time on the Job Board (prompt 14): the onboarding in place of the empty state.
              <JobBoardOnboarding
                openChairHref={chairOn ? null : `/manage/${slug}/settings?tab=applications&role=chair`}
                canPack={panel.committees.length > 0 && panel.roles.some((r) => r.role === 'chair' && r.enabled)}
                onPost={() => setPopup({ kind: 'post', listing: null })}
                onPack={() => setPopup({ kind: 'pack' })}
              />
            ) : listings.length === 0 && !chairOn ? (
              // Prompt 44: chair applications are not open, so nothing was drafted yet.
              <EmptyArt image="/onboarding/hall-01.webp">
                <div className="gv-jb-first">
                  <p className="gv-jb-first-title">Open Chair Applications</p>
                  <p className="gv-jb-first-line">Gavelling drafts a chair listing for every committee as soon as chair applications open. You check them and publish.</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Link href={`/manage/${slug}/settings?tab=applications&role=chair`} className="gv-st-btn gv-st-forest">Open chair applications</Link>
                    <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setPopup({ kind: 'post', listing: null })}>
                      <Plus size={16} strokeWidth={ICON_STROKE} aria-hidden /> Post a listing
                    </button>
                  </div>
                </div>
              </EmptyArt>
            ) : listings.length === 0 ? (
              <EmptyArt image="/onboarding/hall-01.webp">
                <div className="gv-jb-first">
                  <p className="gv-jb-first-title">Post your first listing</p>
                  <p className="gv-jb-first-line">Listings are free when people apply on Gavelling, as many as you like</p>
                  {/* The header carries the one solid forest button of the view. */}
                  <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setPopup({ kind: 'post', listing: null })}>
                    <Plus size={16} strokeWidth={ICON_STROKE} aria-hidden /> Post a listing
                  </button>
                </div>
              </EmptyArt>
            ) : (
              <>
              <RoleBand live={liveByRole} selected={roleFilter} onToggle={setRoleFilter} />
              <div className="gv-jb-filters" role="group" aria-label="Show listings">
                {FILTERS.filter((f) => f.key !== 'hidden' || filterCount('hidden') > 0).map((f) => {
                  const n = filterCount(f.key);
                  return (
                    <button
                      key={f.key}
                      type="button"
                      aria-pressed={filter === f.key}
                      className={`gv-jb-filter${filter === f.key ? ' gv-jb-filter-on' : ''}${n === 0 ? ' gv-jb-filter-none' : ''}`}
                      onClick={() => setFilterPick(f.key)}
                    >
                      {f.label} <span className="gv-jb-filter-n">{n.toLocaleString('en-US')}</span>
                    </button>
                  );
                })}
              </div>
              {draftCount > 0 && filter !== 'draft' && (
                <p style={{ fontFamily: OUTFIT, fontSize: 14, color: INK, margin: '0 0 10px', overflowWrap: 'anywhere' }}>
                  {draftCount} {draftCount === 1 ? 'listing' : 'listings'} ready as drafts. Open each one, check it and publish.{' '}
                  <button type="button" className="gv-jb-showdrafts" onClick={() => setFilterPick('draft')}>Show drafts</button>
                </p>
              )}
              {visible.length === 0 ? (
                <p className="gv-jb-quiet" style={{ padding: '6px 0 4px' }}>{FILTERS.find((f) => f.key === filter)?.empty}</p>
              ) : (
              <ul className="gv-jb-list">
                {visible.map((l) => (
                  <ListingRow
                    key={l.id}
                    listing={l}
                    draftedForYou={isAutoDraft(l)}
                    onCopy={l.shown !== 'closed' && listings.some((x) => x.id !== l.id && x.shown !== 'closed') ? () => setPopup({ kind: 'copy', listing: l }) : undefined}
                    canPromote={panel.can_promote}
                    onEdit={() => setPopup({ kind: 'post', listing: l })}
                    onPromote={() => setPopup({ kind: 'promote', listing: l })}
                    onChanged={(m) => { notifyOk(m, 'jobs'); void reload(); }}
                    onOpenPeople={(stage) => setPopup(stage === 'views' || stage === 'clicks'
                      ? { kind: 'traffic', listing: l, metric: stage }
                      : { kind: 'people', listing: l, stage })}
                  />
                ))}
              </ul>
              )}
              </>
            )}
          </BoardCard>
          </div>

          <div className="gv-jb-side">
            <DigestCard slug={slug} digest={digest} err={digestErr} onRetry={() => { void reload(); }} />
            <EmailsCard
              confId={conference.id}
              settings={panel.settings}
              onSaved={(s) => setPanel((p) => (p ? { ...p, settings: s } : p))}
            />
            {/* Your Invites lives on the right under the emails card (prompt 76). */}
            <SentInvitesCard
              confId={conference.id}
              refreshKey={invitesKey}
              listings={panel.listings.map((l) => ({ id: l.id, title: l.title, role: l.role }))}
              onFindPeople={() => setPopup({ kind: 'find' })}
            />
          </div>
        </div>
      )}

      {popup?.kind === 'people' && (
        <ListingPeoplePopup
          listingId={popup.listing.id}
          title={popup.listing.title}
          slug={slug}
          initial={popup.stage}
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.kind === 'traffic' && (
        <ListingTrafficPopup
          listingId={popup.listing.id}
          title={popup.listing.title}
          initial={popup.metric}
          onClose={() => setPopup(null)}
        />
      )}
      {popup?.kind === 'copy' && panel && (
        <CopyToPopup
          from={popup.listing}
          others={listings.filter((x) => x.id !== popup.listing.id && x.shown !== 'closed')}
          onClose={() => { setPopup(null); void reload(); }}
        />
      )}
      {popup?.kind === 'pack' && panel && (
        <CommitteePackPopup
          conference={{
            id: conference.id, slug, acronym: conference.acronym, full_name: conference.full_name, logo_url: conference.logo_url,
            is_verified: !!conference.is_verified, city: conference.city ?? null, country: conference.country ?? null,
            format: conference.format ?? null, student_level: conference.student_level ?? null,
            start_date: conference.start_date ?? null, end_date: conference.end_date ?? null,
          }}
          panel={panel}
          myUserId={user?.id ?? null}
          onClose={() => setPopup(null)}
          onDone={() => { void reload(); }}
        />
      )}
      {popup?.kind === 'find' && panel && (
        <FindPeoplePopup
          confId={conference.id}
          slug={slug}
          panel={panel}
          onClose={() => setPopup(null)}
          onShort={handOffShort}
          onSent={() => setInvitesKey((k) => k + 1)}
          onPostListing={() => setPopup({ kind: 'post', listing: null })}
        />
      )}
      {popup?.kind === 'post' && panel && (
        <PostingPopup
          conference={{
            id: conference.id, slug, acronym: conference.acronym, full_name: conference.full_name, logo_url: conference.logo_url,
            is_verified: !!conference.is_verified, city: conference.city ?? null, country: conference.country ?? null,
            format: conference.format ?? null, student_level: conference.student_level ?? null,
            start_date: conference.start_date ?? null, end_date: conference.end_date ?? null,
          }}
          panel={panel}
          listing={popup.listing}
          myUserId={user?.id ?? null}
          onClose={() => setPopup(null)}
          onSaved={() => { void reload(); }}
          onPublished={(m) => { setPopup(null); notifyOk(m, 'jobs'); void reload(); }}
          onShort={handOffShort}
          onPromoted={promoted}
        />
      )}
      {popup?.kind === 'promote' && panel && (
        <PromotePopup
          listingId={popup.listing.id}
          listingTitle={popup.listing.title}
          choices={panel.listings.filter((l) => l.shown === 'live').map((l) => ({ id: l.id, title: l.title }))}
          conferenceCredits={panel.conference_credits}
          onClose={() => setPopup(null)}
          onDone={promoted}
          onShort={(req) => handOffShort({ ...req, okMessage: (a) => `Promoted until ${dayLabel(typeof a.ends_on === 'string' ? a.ends_on : null)}` })}
        />
      )}
    </div>
  );
}

function DigestCard({ slug, digest, err, onRetry }: {
  slug: string;
  digest: { lines: DigestLine[]; views_week: number; clicks_week: number } | null;
  err: string | null;
  onRetry: () => void;
}) {
  const yesterday = (digest?.lines ?? []).filter((l) => l.yesterday > 0);
  const week = (digest?.lines ?? []).filter((l) => l.week > 0);
  // Chairs, secretariat and staff are all decided in Team > Team Applications now (14 Nov 2026).
  const hrefOf = (l: DigestLine) => (l.link === 'team' || l.link === 'applications' ? `/manage/${slug}/team?tab=applications` : `/manage/${slug}/applications`);
  const line = (l: DigestLine, n: number) => (
    <li key={l.listing_id}>
      <Link href={hrefOf(l)} className="gv-jb-dl">
        <b>{n.toLocaleString('en-US')}</b> {n === 1 ? 'person' : 'people'} applied to {l.title}
      </Link>
    </li>
  );
  return (
    <BoardCard
      title="Applicants"
      hint="New applicants who came through your listings, and how often the listings were seen this week. Chair applications open in Applications; secretariat and staff in Settings, Team"
      icon={BarChart3}
      accent={CARD_ACCENT.forest}
    >
      {err && !digest ? (
        <p className="gv-st-err" role="alert">{err} <button type="button" className="gv-st-link" onClick={onRetry}>Try again</button></p>
      ) : !digest ? (
        <div className="gv-jb-skel" style={{ minHeight: 120 }} aria-hidden />
      ) : (
        <>
          {week.length === 0 ? (
            <p className="gv-jb-quiet">No new applicants this week</p>
          ) : (
            <>
              {yesterday.length > 0 && (
                <section className="gv-jb-dsec">
                  <h3 className="gv-jb-dh">Yesterday</h3>
                  <ul className="gv-jb-dlist">{yesterday.map((l) => line(l, l.yesterday))}</ul>
                </section>
              )}
              <section className="gv-jb-dsec">
                <h3 className="gv-jb-dh">This Week</h3>
                <ul className="gv-jb-dlist">{week.map((l) => line(l, l.week))}</ul>
              </section>
            </>
          )}
          <div className="gv-jb-dstats">
            <JobCount n={digest.views_week} word={digest.views_week === 1 ? 'view' : 'views'} icon={Eye} />
            <JobCount n={digest.clicks_week} word={digest.clicks_week === 1 ? 'click to apply' : 'clicks to apply'} icon={MousePointerClick} />
            <span className="gv-jb-quiet" style={{ fontSize: 12.5 }}>this week</span>
          </div>
        </>
      )}
    </BoardCard>
  );
}

function EmailsCard({ confId, settings, onSaved }: {
  confId: string;
  settings: { emails_on: boolean; my_mode: MyMode };
  onSaved: (s: { emails_on: boolean; my_mode: MyMode }) => void;
}) {
  const [local, setLocal] = useState(settings);
  const [seen, setSeen] = useState(settings);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  if (seen !== settings) { setSeen(settings); setLocal(settings); }

  const save = async (emailsOn: boolean | null, mode: MyMode | null) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const before = local;
    setLocal({ emails_on: emailsOn ?? local.emails_on, my_mode: mode ?? local.my_mode });
    try {
      const r = await setJobSettings(confId, emailsOn, mode);
      if (!r.ok) {
        setLocal(before);
        notifyErr(r.message, 'jobs');
        return;
      }
      onSaved({ emails_on: r.emails_on, my_mode: r.my_mode });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const MODES: { key: MyMode; label: string }[] = [
    { key: 'each', label: 'Every new applicant' },
    { key: 'digest', label: 'One daily digest' },
    { key: 'off', label: 'No emails for me' },
  ];

  return (
    <BoardCard
      title="Applicant Emails"
      hint="When this is on, your organizers get an email when someone applies through one of your listings. Each organizer picks below how often they hear, just for themselves"
      icon={Mail}
    >
      <div className="gv-jb-switchrow">
        <button
          type="button"
          role="switch"
          aria-checked={local.emails_on}
          aria-label="Email organizers about new applicants"
          className={`gv-jb-switch${local.emails_on ? ' gv-jb-switch-on' : ''}`}
          onClick={() => { void save(!local.emails_on, null); }}
          disabled={busy}
        >
          <span aria-hidden />
        </button>
        <span className="gv-jb-switch-label">Email organizers about new applicants</span>
      </div>
      {local.emails_on && (
        <div className="gv-jb-modes" role="radiogroup" aria-label="Your emails">
          {MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              role="radio"
              aria-checked={local.my_mode === m.key}
              className={`gv-jb-mode${local.my_mode === m.key ? ' gv-jb-mode-on' : ''}`}
              onClick={() => { if (local.my_mode !== m.key) void save(null, m.key); }}
              disabled={busy}
            >
              <span className="gv-jb-dot" aria-hidden>{local.my_mode === m.key && <span />}</span>
              {m.label}
            </button>
          ))}
        </div>
      )}
    </BoardCard>
  );
}

const PAGE_CSS = `
.gv-jb-head{display:flex;align-items:flex-end;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:34px}
.gv-jb-head-embedded{justify-content:flex-start;margin-bottom:18px}
.gv-jb-post{min-height:48px;padding:0 22px;font-size:15px}
.gv-gold-cta.gv-jb-gold{min-height:48px;padding:0 22px;gap:8px;text-transform:none;letter-spacing:0.01em;font-weight:700}
.gv-jb-filters{display:flex;flex-wrap:wrap;gap:6px 8px;margin:0 0 12px}
.gv-jb-filter{min-height:38px;padding:0 14px;border-radius:12px;border:1.5px solid rgba(28,20,16,0.12);background:#FFFFFF;cursor:pointer;font-family:${OUTFIT};font-size:14px;font-weight:700;color:${INK}}
.gv-jb-filter-on{border-color:${FOREST};background:#F4F0E6;color:${FOREST}}
.gv-jb-filter-none{color:${INK_SOFT};opacity:0.6}
.gv-jb-filter-n{font-weight:600;font-variant-numeric:tabular-nums;margin-left:3px}
.gv-jb-filter:focus{outline:none}
.gv-jb-filter:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-jb-showdrafts{border:none;background:none;padding:0;cursor:pointer;font:inherit;font-weight:800;color:${INK};text-decoration:underline;text-underline-offset:3px}
.gv-jb-showdrafts:focus{outline:none}
.gv-jb-showdrafts:focus-visible{outline:2px solid ${FOREST};outline-offset:2px;border-radius:4px}
.gv-jb-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:34px 24px;align-items:start}
@media (min-width:1100px){.gv-jb-grid{grid-template-columns:minmax(0,1fr) minmax(320px,380px)}}
@media (min-width:1600px){.gv-jb-grid{grid-template-columns:minmax(0,1fr) minmax(360px,440px)}}
.gv-jb-side{display:flex;flex-direction:column;gap:34px;min-width:0}
.gv-jb-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.gv-jb-first{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:4px 4px 8px}
.gv-jb-first-title{margin:0;font-family:${OUTFIT};font-size:22px;font-weight:800;color:${INK}}
.gv-jb-first-line{margin:0 0 6px;font-family:${OUTFIT};font-size:15px;color:${INK_SOFT}}
.gv-jb-quiet{margin:0;font-family:${OUTFIT};font-size:14.5px;color:${INK_SOFT}}
.gv-jb-dsec{margin-bottom:14px}
.gv-jb-dh{margin:0 0 8px;font-family:${OUTFIT};font-size:14px;font-weight:800;color:${INK}}
.gv-jb-dlist{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
.gv-jb-dl{font-family:${OUTFIT};font-size:14.5px;font-weight:700;line-height:1.45;color:${INK};text-decoration:underline;text-decoration-color:rgba(28,20,16,0.35);text-underline-offset:3px;overflow-wrap:anywhere}
.gv-jb-dl:hover{text-decoration-color:${FOREST};color:${FOREST}}
.gv-jb-dl b{font-weight:800;font-variant-numeric:tabular-nums;color:${FOREST}}
.gv-jb-dstats{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 20px;padding-top:14px;border-top:1px solid #EFEAE0}
.gv-jb-switchrow{display:flex;align-items:center;gap:12px}
.gv-jb-switch{position:relative;flex-shrink:0;width:46px;height:26px;border-radius:9999px;border:none;cursor:pointer;background:rgba(28,20,16,0.2);transition:background-color 160ms ease}
.gv-jb-switch span{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:9999px;background:#FFFFFF;box-shadow:0 1px 3px rgba(0,0,0,0.25);transition:transform 180ms cubic-bezier(0.22,1,0.36,1)}
.gv-jb-switch-on{background:${FOREST}}
.gv-jb-switch-on span{transform:translateX(20px)}
.gv-jb-switch:disabled{cursor:default;opacity:0.7}
.gv-jb-switch:focus{outline:none}
.gv-jb-switch:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-jb-switch-label{font-family:${OUTFIT};font-size:14.5px;font-weight:600;color:${INK}}
.gv-jb-modes{display:flex;flex-direction:column;gap:6px;margin-top:14px}
.gv-jb-mode{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:12px;border:1.5px solid rgba(28,20,16,0.12);background:#FFFFFF;cursor:pointer;font-family:${OUTFIT};font-size:14.5px;font-weight:600;color:${INK};text-align:left}
.gv-jb-mode-on{border-color:${FOREST};background:#F4F0E6}
.gv-jb-mode:disabled{cursor:default}
.gv-jb-mode:focus{outline:none}
.gv-jb-mode:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-jb-dot{flex-shrink:0;width:18px;height:18px;border-radius:9999px;border:1.5px solid rgba(28,20,16,0.35);display:inline-flex;align-items:center;justify-content:center;background:#FFFFFF}
.gv-jb-mode-on .gv-jb-dot{border-color:${FOREST}}
.gv-jb-dot span{width:9px;height:9px;border-radius:9999px;background:${FOREST}}
.gv-jb-skel{border-radius:20px;background:linear-gradient(90deg,#EFEAE0 0%,#F7F4EE 50%,#EFEAE0 100%);background-size:200% 100%;animation:gvJbSkel 1.3s ease-in-out infinite}
@keyframes gvJbSkel{from{background-position:100% 0}to{background-position:-100% 0}}
@media (prefers-reduced-motion:reduce){.gv-jb-skel{animation:none}}
`;
