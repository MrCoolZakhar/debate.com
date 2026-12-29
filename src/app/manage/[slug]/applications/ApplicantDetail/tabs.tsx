'use client';

// Overview, Preferences, Experience and Answers for the applicant pop-up.
// Read-only. Every decision still lives in the page's own handlers, which the
// dialog renders in its action bar; nothing here writes.

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Award, BadgeCheck, ChevronRight, ExternalLink, FileQuestion, GraduationCap, Landmark, ListOrdered, Trophy } from 'lucide-react';
import DelegationCrest from '@/components/DelegationCrest';
import { CircleFlag } from '@/components/CircleFlag';
import PersonFace from '@/components/PersonFace';
import { delegationPlace } from '../DelegationAvatar';
import { LevelPanel } from '../rowParts';
import { CommitteeLogo } from '../../allocations/assignmentKit';
import { LogoDisc } from '@/components/LogoDisc';
import VerifiedCheck, { VERIFIED_BLUE } from '@/components/VerifiedCheck';
import { committeeDisplayName } from '@/lib/presetNames';
import { centsToFee } from '@/lib/invoices';
import { AwardArtwork, monogramFor } from '@/app/account/accountUi';
import type { ApplicantApp, CvEntry, LedgerTotals } from './data';
import {
  C, OUTFIT, NUM, Card, SeatFlag, SectionTitle, FactRow, Empty, Spinner, ErrorLine, fmtDay, fmtDateTime, ordinal,
} from './kit';
import type { ApplicantTab } from './url';
import JobPicksBlock, { type JobPick } from '../JobPicksBlock';

// ── helpers ─────────────────────────────────────────────────────────────────

type Pref = ApplicantApp['application_preferences'][number];

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase();

/** The preference this applicant was allocated, if their seat matches one. */
export function matchedPreference(app: ApplicantApp): Pref | null {
  if (!app.assigned_committee_id) return null;
  const prefs = app.application_preferences ?? [];
  const isChair = app.role === 'chair';
  // A committee-only ranking (chairs, and conferences that let delegates
  // rank committees without countries) matches on the committee alone.
  return prefs.find(p => p.conference_committee_id === app.assigned_committee_id && (
    isChair
    || (!p.country_code && !p.country_name)
    || (app.assigned_country_code && norm(p.country_code) === norm(app.assigned_country_code))
    || (app.assigned_country_name && norm(p.country_name) === norm(app.assigned_country_name))
  )) ?? null;
}

/** The committee's own emblem, or the known one for its name (UNSC, DISEC), before any letters. */
function CommitteeDisc({ committee, size, alt }: { committee: { name: string; abbreviation?: string | null; logo_url?: string | null } | null | undefined; size: number; alt: string }) {
  return <CommitteeLogo committee={{ name: committee?.name ?? '', abbreviation: committee?.abbreviation ?? null, logo_url: committee?.logo_url ?? null }} size={size} alt={alt} />;
}

function committeeLabel(c: { name: string; abbreviation: string | null } | null | undefined) {
  if (!c) return { primary: 'Unknown committee', secondary: null as string | null };
  const primary = committeeDisplayName(c.name, c.abbreviation);
  return { primary, secondary: primary !== c.name ? c.name : null };
}

// ── Overview ────────────────────────────────────────────────────────────────
//
// Everything an organiser decides on, on one page (owner, 23 Sep 2026: "the
// answers are quite important so they should be in the main overview"). The
// hero above already says who they are (name, email, nationality, date of
// birth, role, status), so nothing here repeats it.

export interface OverviewDelegation {
  name: string;
  members: number;
  /** The size it expects (src/lib/delegationExpected.ts). */
  expected: number | null;
  country: string | null;
  lead: string | null;
  leadRole: string | null;
  isHead: boolean;
  logoUrl?: string | null;
  city?: string | null;
  countryCode?: string | null;
  /** Its people, leaders first, for the row of faces. */
  people?: { id: string; name: string; url: string | null }[];
}

const FACES = 7;

/** Their delegation: the crest, the place, then the people in it. The whole card opens it. */
function DelegationCard({ d, onOpen }: { d: OverviewDelegation; onOpen?: () => void }) {
  const place = delegationPlace(d.city, d.countryCode);
  const people = d.people ?? [];
  const faces = people.length > FACES ? people.slice(0, FACES - 1) : people;
  const more = d.members - faces.length;
  const big: React.CSSProperties = { fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', color: C.ink, ...NUM };
  const ring: React.CSSProperties = { boxShadow: '0 0 0 3px #FFFFFF' };
  const inside = (
    <>
      <span className="flex items-center w-full" style={{ gap: 14 }}>
        <span className="relative flex-shrink-0" style={{ lineHeight: 0 }}>
          <DelegationCrest name={d.name} logoUrl={d.logoUrl ?? null} size={62} />
          {place?.code && (
            <span className="absolute rounded-full" style={{ insetInlineEnd: -4, bottom: -2, boxShadow: '0 0 0 2.5px #FFFFFF' }}><CircleFlag code={place.code} size={24} decorative /></span>
          )}
        </span>
        <span className="min-w-0 flex-1" style={{ lineHeight: 1.3 }}>
          <b className="block" style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, color: C.ink, overflowWrap: 'anywhere' }}>{d.name}</b>
          {(place?.label || d.country) && <span className="block" style={{ fontSize: 14.5, color: C.inkSoft }}>{place?.label ?? `Mostly from ${d.country}`}</span>}
        </span>
        {onOpen && <ChevronRight size={20} strokeWidth={2.4} aria-hidden style={{ flexShrink: 0, color: C.ink }} />}
      </span>
      {faces.length > 0 && (
        <span className="flex items-center" style={{ marginTop: 16, paddingInlineStart: 3 }}>
          {faces.map((p, i) => (
            <span key={p.id} title={p.name} className="relative" style={{ marginInlineStart: i ? -9 : 0, lineHeight: 0, borderRadius: 999, ...ring }}>
              <PersonFace name={p.name} url={p.url} size={42} />
            </span>
          ))}
          {more > 0 && (
            <span className="relative inline-flex items-center justify-center" style={{ width: 42, height: 42, marginInlineStart: -9, borderRadius: 999, background: '#EED98A', fontSize: 14.5, fontWeight: 800, color: C.ink, ...ring, ...NUM }}>+{more}</span>
          )}
        </span>
      )}
      <span className="flex flex-wrap" style={{ gap: '2px 22px', marginTop: 12, fontSize: 14.5, color: C.inkSoft }}>
        <span><b style={big}>{d.members}</b> {d.members === 1 ? 'member' : 'members'}</span>
        {d.expected != null && d.expected > 0 && <span><b style={big}>{d.expected}</b> expected</span>}
      </span>
      <span className="block" style={{ marginTop: 4, fontSize: 14.5, lineHeight: 1.4, color: C.inkSoft, overflowWrap: 'anywhere' }}>
        {d.isHead ? 'They lead it' : d.lead ? <>Led by <b style={{ color: C.ink }}>{d.lead}</b>{d.leadRole ? `, ${d.leadRole.toLowerCase()}` : ''}</> : 'Nobody leads it yet'}
      </span>
    </>
  );
  if (!onOpen) return <Card label="Delegation"><div style={{ fontFamily: OUTFIT }}>{inside}</div></Card>;
  return (
    <Card label="Delegation" className="apdDel" style={{ padding: 0 }}>
      <button type="button" onClick={onOpen} title={`Open ${d.name}`} className="block w-full text-start focus:outline-none" style={{ padding: '18px 20px', border: 'none', background: 'none', borderRadius: 'inherit', cursor: 'pointer', fontFamily: OUTFIT }}>
        {inside}
      </button>
    </Card>
  );
}

const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', padding: '6px 0', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: C.ink,
  textDecoration: 'underline', textUnderlineOffset: 3,
};
const LINK_CLASS = 'inline-flex items-center focus:outline-none';

export function OverviewTab({
  app, isDelegate, conferenceSlug, totals, ledgerLoading, feeCharged, onTab,
  answerItems, orphanAnswers, delegation, onOpenDelegation, dob, age, jobPicks, best = null,
}: {
  app: ApplicantApp;
  isDelegate: boolean;
  conferenceSlug: string;
  totals: LedgerTotals | null;
  ledgerLoading: boolean;
  feeCharged: boolean;
  onTab: (t: ApplicantTab) => void;
  answerItems: AnswerItem[];
  orphanAnswers: AnswerItem[];
  delegation: OverviewDelegation | null;
  onOpenDelegation?: () => void;
  dob: string | null;
  age: number | null;
  /** A chair applicant's ranked Job Board picks (job_application_picks). */
  jobPicks?: JobPick[] | null;
  /** ApplicantBestSeats' two parts, while they have no allocation. */
  best?: { seats: ReactNode; prefs: ReactNode } | null;
}) {
  const allocated = !!app.assigned_committee && (app.status === 'assigned' || app.status === 'checked-in' || !!app.assigned_country_name);
  const pref = matchedPreference(app);
  const committee = committeeLabel(app.assigned_committee);
  const prefs = [...(app.application_preferences ?? [])].sort((a, b) => a.preference_order - b.preference_order);
  const answered = answerItems.filter(i => i.answer).length;
  const showsSeat = isDelegate || app.role === 'chair';
  const accepted = app.status === 'accepted' || app.status === 'assigned' || app.status === 'checked-in';
  const teamRole = app.role === 'chair' || app.role === 'secretariat' || app.role === 'staff';
  const hasAnswers = answerItems.length > 0 || orphanAnswers.length > 0;

  return (
    <div className="apdTwo">
      <div className="min-w-0 flex flex-col" style={{ gap: 14 }}>
        {app.status === 'rejected' && app.organizer_note && (
          <Card label="Note sent to them" style={{ background: '#FBE6E3' }}>
            <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: '#8E1F1F' }}>Note sent to them</p>
            <p style={{ margin: '4px 0 0', fontFamily: OUTFIT, fontSize: 17, lineHeight: 1.5, color: C.ink, overflowWrap: 'anywhere' }}>&ldquo;{app.organizer_note}&rdquo;</p>
          </Card>
        )}

        {/* Once they have an allocation it leads: a big flag, then the committee beside it. */}
        {showsSeat && allocated && (
          <Card label="Allocation">
            <div className="apdSeat">
              <span className="flex items-center min-w-0" style={{ gap: 16 }}>
                {app.role === 'chair' || !app.assigned_country_name ? (
                  <CommitteeDisc committee={app.assigned_committee} size={76} alt={committee.primary} />
                ) : (
                  <SeatFlag name={app.assigned_country_name} code={app.assigned_country_code} size={76} />
                )}
                <span className="min-w-0">
                  <b className="block" style={{ fontFamily: OUTFIT, fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, color: C.ink, overflowWrap: 'anywhere' }}>
                    {app.role === 'chair' ? 'Chair' : (app.assigned_country_name ?? 'Country to be named')}
                  </b>
                  {pref ? (
                    <span className="inline-flex items-center gap-1.5" style={{ marginTop: 4, fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: '#1E5A34' }}>
                      <BadgeCheck size={17} aria-hidden /> Their {ordinal(pref.preference_order)} choice
                    </span>
                  ) : prefs.length > 0 ? (
                    <span className="block" style={{ marginTop: 4, fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft }}>Not one of their choices</span>
                  ) : null}
                </span>
              </span>
              <span className="flex items-center min-w-0" style={{ gap: 12 }}>
                {app.role !== 'chair' && app.assigned_country_name && (
                  <CommitteeDisc committee={app.assigned_committee} size={52} alt="" />
                )}
                <span className="min-w-0" style={{ fontFamily: OUTFIT, lineHeight: 1.25 }}>
                  <b className="block" style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.02em', color: C.ink, overflowWrap: 'anywhere' }}>{committee.primary}</b>
                  {committee.secondary && <span className="block" style={{ fontSize: 14, color: C.inkSoft, overflowWrap: 'anywhere' }}>{committee.secondary}</span>}
                </span>
              </span>
            </div>
          </Card>
        )}

        {/* Their answers: the application itself. */}
        {hasAnswers && (
          <Card label="Their answers">
            <SectionTitle aside={answerItems.length > 0 ? <span style={NUM}>{answered} of {answerItems.length} answered</span> : undefined}>Their answers</SectionTitle>
            {answerItems.length > 0 && <ol style={{ margin: '-6px 0 -10px', padding: 0, listStyle: 'none' }}>{answerItems.map((it, i) => <AnswerBlock key={it.key} item={it} index={i} />)}</ol>}
            {orphanAnswers.length > 0 && (
              <div className="mt-4">
                <p style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: C.inkSoft }}>Answers to questions no longer on the form</p>
                <ol style={{ margin: 0, padding: 0, listStyle: 'none' }}>{orphanAnswers.map((it, i) => <AnswerBlock key={it.key} item={it} index={i} />)}</ol>
              </div>
            )}
          </Card>
        )}

        {best && <Card label="Best matches">{best.seats}</Card>}

        {/* A team applicant's Job Board picks; one plain line when they did not come through a listing. */}
        {teamRole && ((jobPicks?.length ?? 0) > 0
          ? <JobPicksBlock picks={jobPicks} />
          : <p style={{ margin: 0, padding: '0 4px', fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft }}>Did not apply through a Job Board listing</p>)}
      </div>

      <div className="min-w-0 flex flex-col" style={{ gap: 14 }}>
        {best && <Card label="Preferences">{best.prefs}</Card>}

        {/* What they asked for, when the best matches do not already list it. */}
        {showsSeat && !allocated && !best && (
          <Card label="Preferences">
            <SectionTitle aside={accepted && isDelegate ? (
              <Link href={`/manage/${conferenceSlug}/allocations`} className={LINK_CLASS} style={{ ...linkBtn, padding: 0 }}>Allocate</Link>
            ) : undefined}>Preferences</SectionTitle>
            {prefs.length === 0 ? (
              <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft }}>They did not rank anything</p>
            ) : (
              <ol style={{ margin: 0, padding: 0, listStyle: 'none' }}>
                {prefs.slice(0, 5).map((p, i) => {
                  const c = committeeLabel(p.conference_committees);
                  const committeeOnly = app.role === 'chair' || !p.country_name;
                  return (
                    <li key={p.preference_order} className="flex items-center gap-3 min-w-0" style={{ padding: '9px 0', borderTop: i ? '1px solid #EFE8DA' : 'none' }}>
                      <span style={{ width: 16, fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, color: C.goldInk, ...NUM }} aria-label={`${ordinal(p.preference_order)} choice`}>{p.preference_order}</span>
                      {committeeOnly
                        ? <CommitteeDisc committee={p.conference_committees} size={34} alt="" />
                        : <SeatFlag name={p.country_name} code={p.country_code} size={34} />}
                      <span className="min-w-0 flex-1" style={{ fontFamily: OUTFIT, fontSize: 15.5, fontWeight: 700, lineHeight: 1.25, color: C.ink, overflowWrap: 'anywhere' }}>
                        {committeeOnly ? c.primary : p.country_name}
                        {(committeeOnly ? c.secondary : c.primary) && <span className="block" style={{ fontSize: 13.5, fontWeight: 500, color: C.inkSoft }}>{committeeOnly ? c.secondary : c.primary}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
            {prefs.length > 5 && <button type="button" onClick={() => onTab('preferences')} className={LINK_CLASS} style={linkBtn}>All {prefs.length} preferences</button>}
          </Card>
        )}

        {delegation && <DelegationCard d={delegation} onOpen={onOpenDelegation} />}

        <Card label="Payment">
          <SectionTitle aside={<button type="button" onClick={() => onTab('payment')} className={LINK_CLASS} style={{ ...linkBtn, padding: 0 }}>Open payment</button>}>Payment</SectionTitle>
          {!feeCharged && !totals ? (
            <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft }}>This role is free</p>
          ) : ledgerLoading ? (
            <span aria-hidden className="block animate-pulse" style={{ height: 46, borderRadius: 12, background: '#F1ECE1' }} />
          ) : !totals ? (
            <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft }}>No invoice yet</p>
          ) : (
            <MoneyStrip totals={totals} compact />
          )}
        </Card>

        <Card label="Details" style={{ padding: '12px 20px' }}>
          {dob ? <FactRow label="Born">{fmtDay(dob)}{age !== null ? `, ${age}` : ''}</FactRow> : age !== null ? <FactRow label="Age">{age}</FactRow> : null}
          <FactRow label="Sent">{fmtDay(app.submitted_at)}</FactRow>
          {app.resubmitted_at && <FactRow label="Sent again">{fmtDay(app.resubmitted_at)}</FactRow>}
          {app.checked_in_at && app.status === 'checked-in' && <FactRow label="Checked in">{fmtDateTime(app.checked_in_at)}</FactRow>}
        </Card>
      </div>
    </div>
  );
}

/** Received / offline / outstanding, shown apart and never added (.claude/rules/money.md). */
export function MoneyStrip({ totals, compact }: { totals: LedgerTotals; compact?: boolean }) {
  const cells: { label: string; value: number; tint: string; title: string }[] = [
    { label: 'Received via Gavelling', value: totals.receivedCents, tint: C.forestLight, title: 'Succeeded Stripe payments' },
    { label: 'Outstanding', value: totals.outstandingCents, tint: totals.outstandingCents > 0 ? C.red : C.inkSoft, title: 'Open invoice balances' },
  ];
  if (totals.offlineCents > 0 || !compact) {
    cells.splice(1, 0, { label: 'Recorded offline', value: totals.offlineCents, tint: C.goldInk, title: 'Marked paid, or proof approved, outside Gavelling' });
  }
  return (
    <div>
      <div className={`apdMoney grid ${compact ? '' : 'full'}`} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))', gap: 12 }}>
        {cells.map(c => (
          <div key={c.label} title={c.title} style={compact ? undefined : { padding: '16px 18px', borderRadius: 20, background: '#FFFFFF', boxShadow: '0 1px 2px rgba(60,44,20,0.06), 0 12px 26px -18px rgba(60,44,20,0.4)' }}>
            <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: compact ? 24 : 32, fontWeight: 800, color: c.tint, letterSpacing: '-0.035em', lineHeight: 1.05, ...NUM }}>
              {centsToFee(c.value, totals.currency)}
            </p>
            <p style={{ margin: '4px 0 0', fontFamily: OUTFIT, fontSize: compact ? 13.5 : 14.5, fontWeight: 500, color: C.inkSoft, lineHeight: 1.3 }}>{c.label}</p>
          </div>
        ))}
      </div>
      {(totals.pendingProofs > 0 || totals.startedNoProof > 0 || totals.aidCents > 0 || totals.otherCurrencies.length > 0) && (
        <p className="mt-2" style={{ fontFamily: OUTFIT, fontSize: 13.5, color: C.inkSoft, ...NUM }}>
          {[
            totals.pendingProofs > 0 ? `${totals.pendingProofs} proof${totals.pendingProofs === 1 ? '' : 's'} waiting for review` : null,
            // Started on /pay, no proof sent (prompt 137): only when no proof is waiting.
            totals.pendingProofs === 0 && totals.startedNoProof > 0 ? `${totals.startedNoProof} payment${totals.startedNoProof === 1 ? '' : 's'} started, no proof yet` : null,
            totals.aidCents > 0 ? `${centsToFee(totals.aidCents, totals.currency)} of financial aid applied` : null,
            totals.otherCurrencies.length > 0 ? `Also billed in ${totals.otherCurrencies.join(', ')}` : null,
          ].filter(Boolean).join(' · ')}
        </p>
      )}
    </div>
  );
}

// ── Preferences ─────────────────────────────────────────────────────────────

export function PreferencesTab({ app, action }: {
  app: ApplicantApp;
  /** The Allocate button of one preference, while its place is open. */
  action?: (p: Pref) => ReactNode;
}) {
  const prefs = [...(app.application_preferences ?? [])].sort((a, b) => a.preference_order - b.preference_order);
  const isChair = app.role === 'chair';
  const got = matchedPreference(app);
  const anyCountry = prefs.some(p => !!p.country_name);
  if (prefs.length === 0) {
    return <Empty icon={ListOrdered} title="No preferences" body={isChair ? 'They did not rank any committee.' : 'They did not rank any committee or country.'} />;
  }
  const outside = !!app.assigned_committee_id && !got && (app.status === 'assigned' || app.status === 'checked-in');
  return (
    <Card>
      <SectionTitle
        aside={got ? <span style={{ color: C.forestLight, fontWeight: 700 }}>Allocated their {ordinal(got.preference_order)} choice</span>
          : outside ? 'Allocated outside these' : undefined}
      >
        {anyCountry ? 'Committee and country ranking' : 'Committee ranking'}
      </SectionTitle>
      <ol className="apdPrefGrid">
        {prefs.map(p => {
          const on = got?.preference_order === p.preference_order;
          const c = committeeLabel(p.conference_committees);
          const committeeOnly = isChair || !p.country_name;
          return (
            <li
              key={p.preference_order}
              className="flex items-center gap-3 min-w-0"
              aria-current={on ? 'true' : undefined}
              style={{
                padding: '10px 12px', borderRadius: 16,
                background: on ? '#FBF3D9' : '#FFFFFF',
                boxShadow: on ? 'inset 0 0 0 2px #B6871F' : 'inset 0 0 0 1px rgba(28,20,16,0.13)',
              }}
            >
              <span
                className="inline-flex items-center justify-center flex-shrink-0"
                style={{
                  width: 30, height: 30, borderRadius: 999, fontFamily: OUTFIT, fontSize: 14, fontWeight: 900, ...NUM,
                  background: on ? C.forest : '#F2EBDC', color: on ? C.gold : C.ink,
                }}
                aria-label={`${ordinal(p.preference_order)} choice`}
              >
                {p.preference_order}
              </span>
              {committeeOnly ? (
                <CommitteeDisc committee={p.conference_committees} size={34} alt="" />
              ) : (
                <SeatFlag name={p.country_name} code={p.country_code} size={34} />
              )}
              <div className="min-w-0 flex-1">
                <p style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em', color: C.ink, lineHeight: 1.2, overflowWrap: 'anywhere' }}>
                  {committeeOnly ? c.primary : p.country_name}
                </p>
                {(committeeOnly ? c.secondary : c.primary) && (
                  <p title={p.conference_committees?.name} style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 500, color: C.inkSoft, lineHeight: 1.3, overflowWrap: 'anywhere' }}>
                    {committeeOnly ? c.secondary : c.primary}
                  </p>
                )}
              </div>
              {on && (
                <span className="inline-flex items-center gap-1 flex-shrink-0" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, color: C.goldInk }}>
                  <BadgeCheck size={15} aria-hidden /> Allocated
                </span>
              )}
              {!on && action?.(p)}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

// ── Experience ──────────────────────────────────────────────────────────────

function awardsOf(e: { awards?: string[] | null; award?: string | null }) {
  if (e.awards && e.awards.length) return e.awards;
  return e.award && e.award !== 'None' ? [e.award] : [];
}

function entryRole(t: string | null) {
  return t === 'chair' ? 'Chair' : t === 'secretariat' ? 'Secretariat' : t === 'faculty-advisor' ? 'Faculty advisor' : t === 'other' ? 'Other' : 'Delegate';
}

function CvRow({ e }: { e: CvEntry }) {
  const verified = e.source === 'gavelling_verified';
  const where = [e.committee, e.allocation].map(s => (s ?? '').trim()).filter(Boolean).join(' · ');
  const awards = awardsOf(e);
  return (
    <li className="flex items-start gap-3" style={{ padding: '11px 0', borderTop: '1px solid #EFE8DA' }}>
      <LogoDisc src={e.logo_url} size={40} fallbackText={monogramFor(e.conference_name)} alt={e.conference_name} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 flex-wrap" style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em', color: C.ink, lineHeight: 1.25 }}>
          <span style={{ overflowWrap: 'anywhere' }}>{e.conference_name}</span>
          <VerifiedCheck
            verified={verified}
            showUnverified
            size={15}
            title={verified ? 'Verified by Gavelling: written by the conference’s awards' : 'Self-reported'}
          />
        </p>
        <p style={{ fontFamily: OUTFIT, fontSize: 14, color: C.inkSoft, lineHeight: 1.45, overflowWrap: 'anywhere' }}>
          {[entryRole(e.entry_type), where, fmtDay(e.event_date)].filter(Boolean).join('\u00a0· ')}
        </p>
      </div>
      {awards.length > 0 && (
        <span className="flex items-center gap-1 flex-shrink-0" title={awards.join(', ')}>
          {awards.slice(0, 3).map(a => <AwardArtwork key={a} name={a} size={24} />)}
        </span>
      )}
    </li>
  );
}

export function ExperienceTab({
  app, experienceLevel, cv, cvLoading, cvError, onRetry, listedEntries, showListed,
}: {
  app: ApplicantApp;
  experienceLevel: string;
  cv: CvEntry[] | undefined;
  cvLoading: boolean;
  cvError: string | undefined;
  onRetry: () => void;
  listedEntries: ApplicantApp['experience_entries'];
  showListed: boolean;
}) {
  const verified = (cv ?? []).filter(e => e.source === 'gavelling_verified');
  const self = (cv ?? []).filter(e => e.source !== 'gavelling_verified');
  const allAwards = (cv ?? []).flatMap(awardsOf);

  return (
    <div className="flex flex-col" style={{ gap: 14 }}>
      {/* The level as the row draws it, then what is on their CV. */}
      <Card style={{ padding: 0, overflow: 'hidden', display: 'flex', alignItems: 'stretch', flexWrap: 'wrap' }}>
        <LevelPanel level={experienceLevel} size={46} className="apdLevelCard" style={{ minHeight: 120 }} />
        {app.user_id && cv ? (
          <div className="apdStats flex items-center flex-wrap flex-1">
            {[
              { n: cv.length, label: cv.length === 1 ? 'conference' : 'conferences', tint: C.ink },
              { n: verified.length, label: 'verified', tint: VERIFIED_BLUE },
              { n: allAwards.length, label: allAwards.length === 1 ? 'award' : 'awards', tint: C.goldInk },
            ].map(x => (
              <div key={x.label}>
                <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 38, fontWeight: 800, letterSpacing: '-0.04em', color: x.tint, lineHeight: 1, ...NUM }}>{x.n}</p>
                <p style={{ margin: '4px 0 0', fontFamily: OUTFIT, fontSize: 15, color: C.inkSoft }}>{x.label}</p>
              </div>
            ))}
          </div>
        ) : <p className="self-center" style={{ margin: 0, padding: '18px 24px', fontFamily: OUTFIT, fontSize: 15, color: C.inkSoft }}>The level they chose</p>}
      </Card>

      {showListed && (
        <Card>
          <SectionTitle icon={GraduationCap} aside={`${listedEntries.length}`}>
            <span id="apd-listed">Listed on this application</span>
          </SectionTitle>
          {listedEntries.length === 0 ? (
            <p style={{ fontFamily: OUTFIT, fontSize: 13, color: C.inkSoft }}>No MUN experience listed.</p>
          ) : (
            <ul>
              {listedEntries.map(e => (
                <li key={e.id} className="flex items-start gap-3" style={{ padding: '11px 0', borderTop: '1px solid #EFE8DA' }}>
                  <LogoDisc src={null} size={40} fallbackText={monogramFor(e.conference_name)} alt={e.conference_name} />
                  <div className="min-w-0 flex-1">
                    <p style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: C.ink, overflowWrap: 'anywhere' }}>{e.conference_name}</p>
                    <p style={{ fontFamily: OUTFIT, fontSize: 14, color: C.inkSoft, overflowWrap: 'anywhere' }}>
                      {[entryRole(e.entry_type), [e.allocation, e.committee].filter(Boolean).join(' · '), fmtDay(e.event_date)].filter(Boolean).join('\u00a0· ')}
                    </p>
                    {e.description && (
                      <p className="mt-1 whitespace-pre-wrap" style={{ fontFamily: OUTFIT, fontSize: 13, color: C.ink, lineHeight: 1.55, overflowWrap: 'anywhere' }}>{e.description}</p>
                    )}
                  </div>
                  {e.awards.length > 0 && (
                    <span className="flex items-center gap-1 flex-shrink-0" title={e.awards.join(', ')}>
                      {e.awards.slice(0, 3).map(a => <AwardArtwork key={a} name={a} size={24} />)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <SectionTitle icon={Trophy} tint={C.goldDeep}><span id="apd-cv">MUN CV</span></SectionTitle>
        {!app.user_id ? (
          <Empty icon={Landmark} title="No account yet" body="They were invited or imported and have not signed up, so there is no MUN CV to show." />
        ) : cvError ? (
          <ErrorLine text={cvError} onRetry={onRetry} />
        ) : cvLoading || !cv ? (
          <Spinner label="Reading their MUN CV" />
        ) : cv.length === 0 ? (
          <Empty icon={Award} title="No conferences yet" body="Their MUN CV is empty." />
        ) : (
          <div className="flex flex-col" style={{ gap: 18 }}>
            {verified.length > 0 && (
              <div>
                <p className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: VERIFIED_BLUE, marginBottom: 2 }}>
                  <VerifiedCheck verified size={13} /> Verified by Gavelling
                </p>
                <ul>{verified.map(e => <CvRow key={e.id} e={e} />)}</ul>
              </div>
            )}
            {self.length > 0 && (
              <div>
                <p className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: C.inkSoft, marginBottom: 2 }}>
                  <VerifiedCheck verified={false} showUnverified size={13} /> Self-reported
                </p>
                <ul>{self.map(e => <CvRow key={e.id} e={e} />)}</ul>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

// ── Answers ─────────────────────────────────────────────────────────────────

const URL_RE = /(https?:\/\/[^\s<>"')]+)/g;

/** Plain text with links made clickable (a Drive file, a portfolio). */
function Linkified({ text }: { text: string }) {
  const parts = text.split(URL_RE);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? (
        <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5" style={{ color: C.forest, fontWeight: 700, overflowWrap: 'anywhere', textDecoration: 'underline', textUnderlineOffset: 2 }}>
          {part.replace(/^https?:\/\//, '')}<ArrowUpRight size={13} aria-hidden />
        </a>
      ) : <span key={i}>{part}</span>))}
    </>
  );
}

/** href: a file answer (file_upload), opened through /files/application/... */
export interface AnswerItem { key: string; label: string; answer: string; archived?: boolean; href?: string }

function AnswerBlock({ item, index }: { item: AnswerItem; index: number }) {
  return (
    <li style={{ padding: '14px 0', borderTop: index ? '1px solid #EFE8DA' : 'none' }}>
      <p className="flex items-baseline gap-2" style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: C.inkSoft, lineHeight: 1.45, overflowWrap: 'anywhere' }}>
        {/* A question saved with no label rendered as a blank heading over its answer. */}
        <span>{item.label?.trim() || 'Untitled question'}</span>
        {item.archived && <span style={{ fontSize: 11.5, fontWeight: 600, color: C.inkSoft }}>(no longer on the form)</span>}
      </p>
      {item.answer && item.href ? (
        <p className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5" style={{ fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.5 }}>
          <a href={item.href} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, color: C.ink, textDecoration: 'underline', textUnderlineOffset: 3, overflowWrap: 'anywhere' }}>
            {item.answer}
          </a>
          <span className="inline-flex items-center gap-1" style={{ fontSize: 12.5, color: C.inkSoft }}>
            Open <ExternalLink size={13} strokeWidth={1.75} aria-hidden />
          </span>
        </p>
      ) : item.answer ? (
        <p
          className="mt-1 whitespace-pre-wrap"
          style={{
            fontFamily: OUTFIT, fontSize: 17, lineHeight: 1.5, letterSpacing: '-0.005em', color: C.ink, maxWidth: '68ch',
            overflowWrap: 'anywhere', fontWeight: 400,
          }}
        >
          <Linkified text={item.answer} />
        </p>
      ) : (
        <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 13.5, color: C.inkSoft, fontStyle: 'italic' }}>No answer.</p>
      )}
    </li>
  );
}

export function AnswersTab({ items, orphans }: { items: AnswerItem[]; orphans: AnswerItem[] }) {
  if (items.length === 0 && orphans.length === 0) {
    return <Empty icon={FileQuestion} title="No questions for this role" body="Add questions to this role's application form in Settings." />;
  }
  const answered = items.filter(i => i.answer).length;
  return (
    <div className="flex flex-col" style={{ gap: 22 }}>
      {items.length > 0 && (
        <section aria-labelledby="apd-answers">
          <SectionTitle aside={<span style={NUM}>{answered} of {items.length} answered</span>}>
            <span id="apd-answers">Their answers</span>
          </SectionTitle>
          <ol>{items.map((it, i) => <AnswerBlock key={it.key} item={it} index={i} />)}</ol>
        </section>
      )}
      {orphans.length > 0 && (
        <section aria-labelledby="apd-orphans">
          <SectionTitle icon={FileQuestion} tint={C.inkSoft}><span id="apd-orphans">Answers to removed questions</span></SectionTitle>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: C.inkSoft, marginBottom: 4 }}>
            These questions are gone from the form, so each answer shows the field it was saved as.
          </p>
          <ol>{orphans.map((it, i) => <AnswerBlock key={it.key} item={it} index={i} />)}</ol>
        </section>
      )}
    </div>
  );
}
