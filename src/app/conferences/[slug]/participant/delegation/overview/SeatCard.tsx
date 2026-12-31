'use client';

// "Your Seat", the left column of the delegation Overview (owner, 21 Oct 2026),
// drawn the same height as "Your Delegation" beside it and compact enough that
// both fit one screen at 1280x800:
//   the country      its ROUND flag CENTRED and big (CircleFlag, the seat's
//                    crest first; never a rectangle, CLAUDE.md §8 rule 10),
//                    right under it the country name, right under that the
//                    committee's logo with its short name over the full one
//                    (owner, 21 Oct 2026: "no other arrangement"), then the
//                    co-delegate small
//   the topics       conference_committees.topics, numbered 1 to 3, ALWAYS
//                    shown when the committee has any
//   two doc tiles    the study guide (GuideTile, opened through openStudyGuide)
//                    and the position paper (PositionPaperCard's tile variant),
//                    SIDE BY SIDE in two columns (stacked on a narrow card),
//                    each with a quiet action: its icon, a small grey word
//                    beneath (Open, Upload, Submitted)
//   the payment      PaymentsBlock: this role's money from my_pay_overview
//                    (in review, to pay with Pay now, paid, or covered), at the card's foot
// Names wrap, never cut; the conference's own colours (var(--gv-main)).

import Link from '@/app/conferences/IntentLink';
import { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CalendarClock, CheckCircle2, Compass, CreditCard, ExternalLink, Hourglass } from 'lucide-react';
import { CircleFlag } from '@/components/CircleFlag';
import ProfileLink from '@/components/ProfileLink';
import { SkeletonBlock } from '@/components/Skeleton';
import { useNow } from '@/lib/useNow';
import { useSeatCrest } from '../../AllocationCard';
import LockedPayButton from '../../PaymentsLocked';
import { money } from '../../../pay/payApi';
import { readStarted } from '../../../pay/manualApi';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { coveredWords, inReviewWords, ownFeeOwed, owedWords, type RoleMoney } from '../../roleMoney';
import { useAllocationPartner } from '../../shared';
import type { ParticipantAllocation, ParticipantCommittee } from '../../types';
import { BTN_CLASS, cardStyle, CommitteeDisc, committeeEmblemSrc, FONT, INK, INK_SOFT, LINE, linkStyle, OK_GREEN, OWE, STROKE } from '../leaderKit';
import { guideState, useCommitteeGuides, useOpenStudyGuide } from '../committee/useCommitteeGuides';
import DocTile, { TileAction } from './DocTile';
import { committeeDisplayName } from '@/lib/presetNames';
import { SeatTrail, useMyAllocationTrail } from '@/lib/crisis/allocationTrails';
import { dayOf, dayWords, relativeWords, todayStart } from './overviewDates';

/** A main button in the conference's own colour. */
export const mainBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 44, padding: '0 16px',
  borderRadius: 10, fontFamily: FONT, fontSize: 14, fontWeight: 600, cursor: 'pointer', textDecoration: 'none',
  border: 'none', background: 'var(--gv-main)', color: 'var(--gv-on-main)',
};

/** The in-review amber, the same as the Being checked mark. */
const IN_REVIEW = '#8A6614';

const titleStyle: React.CSSProperties = { fontFamily: FONT, fontSize: 19, fontWeight: 600, color: INK, margin: 0, lineHeight: 1.25 };

export function CardTitle({ children }: { children: React.ReactNode }) {
  return <h2 style={titleStyle}>{children}</h2>;
}

/** The two Overview cards' frame: tighter on a phone, the same on both. */
export const OVERVIEW_CARD = 'flex flex-col flex-1 min-w-0 gap-4 p-[18px] sm:px-6 sm:py-[22px]';

/** The committee's topics, numbered, whenever it has any. */
export function TopicsList({ topics }: { topics: string[] | null | undefined }) {
  const list = (topics ?? []).filter(t => typeof t === 'string' && t.trim()).slice(0, 3);
  if (list.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5" aria-label="Topics">
      <span style={{ fontFamily: FONT, fontSize: 13, fontWeight: 600, color: INK_SOFT }}>{list.length === 1 ? 'Topic' : 'Topics'}</span>
      <ol className="flex flex-col gap-1.5" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {list.map((t, i) => (
          <li key={i} className="flex items-start gap-2.5 min-w-0">
            <span
              aria-hidden
              className="inline-flex items-center justify-center flex-none"
              style={{ width: 22, height: 22, borderRadius: '50%', marginTop: 1, background: 'color-mix(in srgb, var(--gv-main) 9%, transparent)', color: 'var(--gv-main)', fontFamily: FONT, fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
            >
              {i + 1}
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 14.5, color: INK, lineHeight: 1.4 }}>
              <span className="sr-only">Topic {i + 1}: </span>{t.trim()}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function SeatCard({ seat, committee, payments, paperTile, emptyAction }: {
  seat: ParticipantAllocation | null;
  committee: ParticipantCommittee | null;
  /** The position paper's tile (PositionPaperCard variant="tile"), beside the study guide's. */
  paperTile?: React.ReactNode;
  /** The payment block (PaymentsBlock), drawn at the card's foot. Left out
   *  where the card beside it already says where the fee stands. */
  payments?: React.ReactNode;
  /** With no seat: what a leader can do about it (Open delegation). */
  emptyAction?: React.ReactNode;
}) {
  const crest = useSeatCrest(seat);
  const partner = useAllocationPartner(seat);
  const ccId = seat?.conference_committee_id ?? null;
  // A crisis character swapped or replaced: "Old - New" (owner, 22 Dec 2026).
  const earlier = useMyAllocationTrail(committee?.committee_type === 'crisis' ? ccId : null);

  if (!seat || !committee) {
    return (
      <section aria-label="Your allocation" className={OVERVIEW_CARD} style={cardStyle}>
        <CardTitle>Your Allocation</CardTitle>
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3" style={{ padding: '12px 8px' }}>
          <span aria-hidden className="inline-flex items-center justify-center" style={{ width: 84, height: 84, borderRadius: '50%', background: '#F6F2EA' }}>
            <Compass size={34} strokeWidth={STROKE} style={{ color: 'var(--gv-main)' }} />
          </span>
          <p style={{ fontFamily: FONT, fontSize: 19, fontWeight: 600, color: INK, margin: 0 }}>No allocation yet</p>
          <p style={{ fontFamily: FONT, fontSize: 14, color: INK_SOFT, margin: 0, lineHeight: 1.5, maxWidth: 360 }}>
            Your committee and country appear here once you are allocated.
          </p>
          {emptyAction}
        </div>
        {payments && <div style={{ borderTop: `1px solid ${LINE}`, paddingTop: 14 }}>{payments}</div>}
      </section>
    );
  }

  const short = (committee.abbreviation ?? '').trim() || committeeDisplayName(committee.name, committee.abbreviation);
  const showFull = committee.name.trim() !== short.trim();

  return (
    <section aria-label="Your allocation" className={OVERVIEW_CARD} style={cardStyle}>
      <CardTitle>Your Allocation</CardTitle>

      {/* The country: its round flag big and centred, the country right
          under it, the committee right under that (owner, 21 Oct 2026). */}
      <div className="flex flex-col items-center text-center gap-2 min-w-0">
        <CircleFlag
          code={seat.country_code}
          country={seat.country_code ? null : seat.country_name}
          logoUrl={crest}
          label={seat.country_name}
          size={100}
          loading="eager"
          decorative
          style={{ flexShrink: 0, filter: 'drop-shadow(0 10px 18px color-mix(in srgb, var(--gv-main) 22%, transparent))' }}
        />
        <p className="[overflow-wrap:anywhere] max-w-full" style={{ fontFamily: FONT, fontSize: 26, fontWeight: 700, color: INK, margin: '4px 0 0 0', lineHeight: 1.15, letterSpacing: '-0.01em' }}>
          <SeatTrail trail={earlier} current={seat.country_name}>{seat.country_name}</SeatTrail>
        </p>
        <div className="flex items-center justify-center gap-2.5 min-w-0 max-w-full">
          <CommitteeDisc src={committeeEmblemSrc(committee.logo_url, committee.name, committee.abbreviation)} size={32} />
          <div className="min-w-0 flex flex-col text-left">
            <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 16, fontWeight: 600, color: INK, lineHeight: 1.25 }}>{short}</span>
            {showFull && (
              <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 12.5, color: INK_SOFT, lineHeight: 1.35 }}>{committee.name}</span>
            )}
          </div>
        </div>
        {partner?.name && (
          <p className="[overflow-wrap:anywhere] max-w-full" style={{ fontFamily: FONT, fontSize: 13.5, color: INK_SOFT, margin: 0 }}>
            With <ProfileLink userId={partner.userId} name={partner.name}>{partner.name}</ProfileLink>
          </p>
        )}
      </div>

      <TopicsList topics={committee.topics} />

      {/* The two tiles side by side; stacked on a narrow card. A tile that
          renders nothing (papers closed, none on file) leaves the other full width. */}
      <div className="@container min-w-0">
        <div className="grid gap-2.5 grid-cols-1 @[380px]:grid-cols-2 [&>*:only-child]:col-span-full">
          <GuideTile committeeId={ccId} />
          {paperTile}
        </div>
      </div>

      {payments && <div className="mt-auto" style={{ borderTop: `1px solid ${LINE}`, paddingTop: 14 }}>{payments}</div>}
    </section>
  );
}

/** The study guide as a small tile: released (Open), out on a date, or not out yet. */
function GuideTile({ committeeId }: { committeeId: string | null }) {
  const now = useNow();
  const guides = useCommitteeGuides(committeeId ? [committeeId] : []);
  const openGuide = useOpenStudyGuide();
  const entry = committeeId ? guides?.get(committeeId) : undefined;
  const g = guideState(entry, now);
  const files = entry?.guides ?? [];
  return (
    <DocTile
      Icon={BookOpen}
      title="Study guide"
      line={guides === null && committeeId ? <SkeletonBlock width="60%" height={12} /> : g.line}
      action={g.kind === 'open' && files.length > 0
        ? files.map(f => (
          <TileAction key={f.id} Icon={ExternalLink} label={files.length === 1 ? 'Open' : f.title} onClick={() => openGuide(f.file_url)} />
        ))
        : undefined}
    />
  );
}

/** One money story (prompt 84): what this role (or this delegation) has in
 *  review, still to pay and paid, from my_pay_overview scoped by useRoleMoney
 *  (the same totals /pay shows). A covered ticket says who owes or paid it,
 *  with nothing to pay and no Pay now. "Nothing to pay yet" only when nothing
 *  is owed, nothing is in review and nothing was paid. Drawn in the seat card,
 *  on its own for an advisor, in the Payment section and on the member card. */
/**
 * True when every payment waiting for review on these items was sent without a proof (an in-person
 * payment, prompt 92): read from my_started_payments, the same read /pay makes. Null until known.
 */
function useReviewWithoutProof(slug: string, invoiceIds: string[] | null): boolean | null {
  const key = invoiceIds ? invoiceIds.slice().sort().join(',') : '';
  const [answer, setAnswer] = useState<{ key: string; v: boolean } | null>(null);
  useEffect(() => {
    if (!key) return;
    let alive = true;
    void (async () => {
      try {
        const c = await getFreshAuthedClient();
        if (!c) return;
        const { data } = await c.from('conferences').select('id').eq('slug', slug).maybeSingle();
        const confId = (data as { id?: string } | null)?.id;
        if (!confId) return;
        const info = await readStarted(confId);
        const ids = new Set(key.split(','));
        const mine = info.payments.filter(p => p.status === 'pending' && p.items.some(i => ids.has(i.invoice_id)));
        if (alive && mine.length > 0) setAnswer({ key, v: mine.every(p => !p.proof_path) });
      } catch { /* keep the proof wording */ }
    })();
    return () => { alive = false; };
  }, [slug, key]);
  return answer && answer.key === key ? answer.v : null;
}

export function PaymentsBlock({ money: m, feeFree, slug, afterAcceptance = false, inDelegation = false, paymentsLink = true }: {
  /** useRoleMoney's answer; null draws a skeleton. */
  money: RoleMoney | null;
  /** The role charges no fee today. */
  feeFree: boolean;
  slug: string;
  /** Paying opens once the organisers accept the application. */
  afterAcceptance?: boolean;
  /** A member of a delegation: says so when the delegation does not cover their own ticket. */
  inDelegation?: boolean;
  /** The quiet "Payments" link; off where the card already shows "Open payments" (prompt 92). */
  paymentsLink?: boolean;
}) {
  const reviewIds = m && m.inReviewCents > 0 ? m.items.filter(i => i.state === 'in_review').map(i => i.invoice_id) : [];
  const noProof = useReviewWithoutProof(slug, reviewIds.length > 0 ? reviewIds : null);
  const today = todayStart();
  const icon = <CreditCard size={22} strokeWidth={STROKE} aria-hidden style={{ color: INK, flexShrink: 0, marginTop: 1 }} />;
  if (m === null) {
    return (
      <div className="flex items-start gap-3" aria-hidden>
        {icon}
        <div className="flex-1 flex flex-col gap-2"><SkeletonBlock width="30%" height={14} /><SkeletonBlock width="55%" height={12} /></div>
      </div>
    );
  }
  const sub = (text: string, color: string = INK_SOFT) => (
    <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 13, color }}>{text}</span>
  );
  const rows: React.ReactNode[] = [];

  const covered = coveredWords(m);
  if (covered) {
    rows.push(
      <div key="covered" className="flex items-start gap-3">
        {m.covered?.paid
          ? <CheckCircle2 size={22} strokeWidth={STROKE} aria-hidden style={{ color: OK_GREEN, flexShrink: 0, marginTop: 1 }} />
          : <Hourglass size={22} strokeWidth={STROKE} aria-hidden style={{ color: INK_SOFT, flexShrink: 0, marginTop: 1 }} />}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: m.covered?.paid ? OK_GREEN : INK }}>{covered}</span>
          {m.owedCents === 0 && m.inReviewCents === 0 && sub('Nothing for you to pay.')}
        </div>
      </div>,
    );
  }

  const review = inReviewWords(m);
  if (review) {
    rows.push(
      <div key="review" className="flex items-start gap-3">
        <Hourglass size={22} strokeWidth={STROKE} aria-hidden style={{ color: IN_REVIEW, flexShrink: 0, marginTop: 1 }} />
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: INK }}>{review}</span>
          {sub(noProof ? 'They confirm they received it and let you know.' : 'They check your proof and let you know.')}
        </div>
      </div>,
    );
  }

  const owed = owedWords(m);
  if (owed) {
    const due = dayOf(m.dueDate);
    const late = due !== null && due < today;
    rows.push(
      <div key="owed" className="flex items-start gap-3 flex-wrap">
        {icon}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span style={{ fontFamily: FONT, fontSize: 22, fontWeight: 700, color: OWE, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
            {money(m.owedCents, m.currency)}
            <span style={{ fontSize: 13.5, fontWeight: 500, color: INK_SOFT }}> to pay</span>
          </span>
          {m.owedNames && <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 14, fontWeight: 600, color: INK }}>{m.owedNames}</span>}
          {inDelegation && ownFeeOwed(m) && sub('Your delegation does not cover your fee yet')}
          {due !== null && (
            <span className="inline-flex items-center gap-1.5" style={{ fontFamily: FONT, fontSize: 13, color: late ? '#8B2020' : INK_SOFT }}>
              <CalendarClock size={14} strokeWidth={STROKE} aria-hidden />
              {late ? `Was due ${dayWords(due)}` : `Due ${dayWords(due)}, ${relativeWords(due, today)}`}
            </span>
          )}
          {afterAcceptance
            ? sub('You can pay once the organisers accept your application.')
            : !m.ready
              ? sub('You can pay once the organisers set up payments.')
              : m.ways ? sub(`Pay ${m.ways} on the payments page.`) : null}
        </div>
        {!afterAcceptance && (m.ready ? (
          <Link href={`/conferences/${slug}/pay`} className={BTN_CLASS} style={mainBtn}>
            Pay now <ArrowRight size={16} strokeWidth={STROKE} aria-hidden />
          </Link>
        ) : (
          <LockedPayButton slug={slug} label={<>Pay now</>} className={BTN_CLASS} style={mainBtn} />
        ))}
      </div>,
    );
  }

  if (rows.length === 0) {
    const paid = m.paidCents > 0;
    const word = paid
      ? `${money(m.paidCents, m.currency)} paid`
      : m.waived ? 'Fee waived' : feeFree ? 'No fee to pay' : 'Nothing to pay yet';
    const settled = paid || m.waived || feeFree;
    rows.push(
      <div key="settled" className="flex items-center gap-3 flex-wrap">
        {settled
          ? <CheckCircle2 size={22} strokeWidth={STROKE} aria-hidden style={{ color: OK_GREEN, flexShrink: 0 }} />
          : icon}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: settled ? OK_GREEN : INK, fontVariantNumeric: 'tabular-nums' }}>{word}</span>
          {sub(paid ? 'Receipts are on your payments page.' : 'Anything you owe shows here.')}
        </div>
        {paymentsLink && <Link href={`/conferences/${slug}/pay`} className={BTN_CLASS} style={linkStyle}>Payments</Link>}
      </div>,
    );
  } else if (!owed && m.paidCents > 0) {
    rows.push(
      <div key="paid" className="flex items-center gap-3 flex-wrap">
        <CheckCircle2 size={22} strokeWidth={STROKE} aria-hidden style={{ color: OK_GREEN, flexShrink: 0 }} />
        <span className="flex-1 min-w-0" style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, color: OK_GREEN, fontVariantNumeric: 'tabular-nums' }}>
          {money(m.paidCents, m.currency)} paid
        </span>
        {paymentsLink && <Link href={`/conferences/${slug}/pay`} className={BTN_CLASS} style={linkStyle}>Payments</Link>}
      </div>,
    );
  }

  return <div className="flex flex-col gap-4">{rows}</div>;
}
