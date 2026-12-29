'use client';

// ─────────────────────────────────────────────────────────────────────────────
// RegistrationConfirmation — the confirmation moment.
//
// One component, two arrivals:
//
//   1. straight after an application is submitted
//      (/conferences/[slug]/apply/confirmation)
//   2. coming back from Stripe with a successful charge
//      (ConferenceDetailClient, ?payment=success)
//
// A "delegate pass" card on the left, the headline and the actions on the
// right. The pass turns to face the reader on entry, then the pill, the date
// chip and the logo disc pop in behind it. All of that is switched off under
// `prefers-reduced-motion`.
//
// THREE STATES, and the difference is only ever what the DATA says:
//   'paid'      — gold seal, "Paid" row, CTA "Go to conference page"
//   'due'       — no seal, amber "Due" row, CTA "Pay <amount>" with a card icon
//   'in_review' — a proof of payment waits for the organizers (prompt 11,
//                 1 Dec 2026): "Proof sent" pill, "Being checked" row, no Pay
//
// NOTHING here decides that a payment succeeded. The caller passes `state`
// straight off the application row the webhook wrote; the `processing` flag
// is the only thing this component knows about a charge still in flight, and
// while it is true the Pay CTA is suppressed rather than the state changed.
//
// The committee row deliberately reads "Not allocated yet" unless the caller
// hands over a released allocation. There is no allocation-date column in the
// schema, so the pass promises no date it cannot keep.
// ─────────────────────────────────────────────────────────────────────────────

import Link from '@/app/conferences/IntentLink';
import { Check, CalendarDays, CreditCard, Clock } from 'lucide-react';
import { LogoDisc } from '@/components/LogoDisc';
import { NEU } from '@/components/neu';
import { formatFee } from '@/lib/finance';
import { conferenceAcronymLabel, conferenceFullNameLabel } from '@/lib/conferenceLabels';
import { formatConferenceDates } from '@/lib/conferenceDates';
// The SAME date maths the emails use. It lived here as a private copy; the
// add_to_calendar email button needs it too, and two copies of an exclusive
// end date is exactly the bug that would only show up in somebody's diary.
import { googleCalendarDates } from '@/lib/emailBlocks';
import LockedPayButton, { useConferencePaymentsReady } from '@/app/conferences/[slug]/participant/PaymentsLocked';

const OUTFIT = "var(--font-brand), sans-serif";
const EASE = 'cubic-bezier(0.22,1,0.36,1)';
const IVORY = '#FAF8F3';

/** Everything the pass needs off the conference row. Structural on purpose so
 *  both the public page's `Conference` and a narrow select satisfy it. */
export interface RegistrationConfirmationConference {
  slug: string;
  full_name: string;
  acronym: string;
  start_date: string | null;
  end_date: string | null;
  city?: string | null;
  country?: string | null;
  banner_url?: string | null;
  logo_url?: string | null;
}

export type RegistrationConfirmationState = 'paid' | 'due' | 'in_review';

export interface RegistrationConfirmationProps {
  conference: RegistrationConfirmationConference;
  /** Read off the application row, never inferred on the client. */
  state: RegistrationConfirmationState;
  /** Application role, for the "Delegate registration" line. */
  role: string;
  /** Society name, or null for an independent applicant. */
  delegation?: string | null;
  /** A RELEASED allocation's committee name. Null reads "Not allocated yet". */
  committee?: string | null;
  /** Amount paid ('paid'), outstanding ('due') or being checked ('in_review'). Null hides the row. */
  amount?: number | null;
  currency: string;
  /** The webhook has not landed yet. Shows the reassurance line and holds the
   *  Pay CTA back, because a charge is already on its way. */
  processing?: boolean;
  /** Where "Go to conference page" goes. Omit to render it as a button and
   *  handle it with `onContinue` instead (used when the moment is already
   *  sitting on the conference page). */
  continueHref?: string;
  onContinue?: () => void;
  /** Payment surface. Without it the Pay CTA never renders, which is how a
   *  "pay after acceptance" role avoids offering a payment it cannot take. */
  payHref?: string | null;
  /** The conference's id. With it, the Pay CTA is drawn locked while the
   *  conference has not set up payments (prompt 108). */
  conferenceId?: string | null;
  /** Accepted (or assigned, checked in). False before acceptance: "Application Sent", no
   *  allocation or fee-held line. Defaults to true, today's behaviour for every other caller. */
  accepted?: boolean;
  /** Two-part payment (prompt 64): payment 2 is booked on the saved card. Amount in major units, `on` ISO.
   *  The pass reads "1 of 2 paid" with a Next payment row and no Pay button. */
  nextPayment?: { amount: number; on: string } | null;
  /** The role's payment_timing (prompt 85). 'anytime' adds "You can pay now or after you are
   *  accepted." to the Application Sent card when a fee is owed. */
  paymentTiming?: string | null;
  /** Rendered under the two columns (the apply page keeps its timeline). */
  children?: React.ReactNode;
  className?: string;
}

const ROLE_REGISTRATION_LABEL: Record<string, string> = {
  delegate: 'Delegate registration',
  'head-delegate': 'Head delegate registration',
  'faculty-advisor': 'Faculty advisor registration',
  observer: 'Observer registration',
  chair: 'Chair registration',
  crisis: 'Crisis staff registration',
  press: 'Press registration',
  staff: 'Staff registration',
};

const TEAM_ROLES = new Set(['chair', 'crisis', 'press', 'staff', 'secretariat']);

function registrationLabel(role: string): string {
  return ROLE_REGISTRATION_LABEL[role]
    ?? `${role.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())} registration`;
}

export default function RegistrationConfirmation({
  conference,
  state,
  role,
  delegation = null,
  committee = null,
  amount = null,
  currency,
  processing = false,
  continueHref,
  onContinue,
  payHref = null,
  conferenceId = null,
  accepted = true,
  nextPayment = null,
  paymentTiming = null,
  children,
  className,
}: RegistrationConfirmationProps) {
  const paid = state === 'paid';
  // "8 Jan 2027", in UTC like the plan date on /pay and Stripe's.
  const nextOn = nextPayment
    ? (() => { const d = new Date(nextPayment.on); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); })()
    : '';
  const inReview = state === 'in_review';
  const acronym = conferenceAcronymLabel(conference);
  const fullName = conferenceFullNameLabel(conference) || conference.full_name;
  // The pass shows the acronym big; a conference with no acronym on record
  // falls back to its name rather than printing an empty hero.
  const heroLabel = acronym || fullName;
  const place = [conference.city, conference.country].filter(Boolean).join(', ');
  const dates = formatConferenceDates(conference.start_date, conference.end_date, {
    style: 'dmy-end-year-spaced',
    fallback: 'Dates to be confirmed',
  });

  const money = amount !== null && amount !== undefined && amount > 0
    ? formatFee(amount, currency)
    : null;

  // The Pay CTA only exists when there is somewhere to pay, something to pay,
  // and no charge already in flight.
  const showPay = !paid && !inReview && !processing && !!payHref && !!money && !nextPayment;

  const gcalDates = googleCalendarDates(conference.start_date, conference.end_date);
  const calendarHref = gcalDates
    ? 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + `&text=${encodeURIComponent(fullName)}`
      + `&dates=${gcalDates}`
      + (place ? `&location=${encodeURIComponent(place)}` : '')
      + `&details=${encodeURIComponent(
        state === 'paid'
          ? `Your ${role.replace(/-/g, ' ')} place at ${heroLabel} is confirmed. See it on Gavelling.`
          : `Your ${role.replace(/-/g, ' ')} registration for ${heroLabel}. See it on Gavelling.`,
      )}`
    : null;

  // A conference with no fee still gets the moment, but never a word about
  // money: no "Payment due" pill, no fee sentence, no Pay button.
  const owesMoney = !paid && !inReview && !!money;
  // No Pay button because payment waits for acceptance (prompt 90): the pill says Registered, never Payment due.
  const waitsForAcceptance = owesMoney && !showPay && !processing && !nextPayment && (paymentTiming === 'after_acceptance' || !payHref);
  const pillLabel = paid && nextPayment ? '1 of 2 paid' : paid ? 'Paid' : inReview ? 'Proof sent' : owesMoney && !waitsForAcceptance ? 'Payment due' : 'Registered';

  const headline = !accepted
    ? 'Application Sent'
    : paid
    ? `You're going to ${heroLabel}`
    : role === 'chair'
    ? "You're chairing"
    : "You're on the roster";
  // Worded by role (prompt 7, 1 Dec 2026): only delegates and head delegates
  // hear about committee allocations; advisors, observers and the team do not.
  const isTeam = TEAM_ROLES.has(role);
  const heldLine = 'Your registration is in. Your place is held while the fee is outstanding, and it is confirmed the moment it is paid.';
  const sub = nextPayment
    ? (accepted
      ? `Your place is confirmed. Your second payment is charged to your saved card on ${nextOn}.`
      : `Your application is in. Your second payment is charged to your saved card on ${nextOn}.`)
    : inReview
    ? 'Your application is in and your proof of payment is with the organizers. They will review both and let you know.'
    : !accepted
    ? `Your application is in. The ${heroLabel} organizers will review it and let you know.${owesMoney && paymentTiming === 'anytime' ? ' You can pay now or after you are accepted.' : ''}`
    : role === 'chair' && !owesMoney
    ? (committee ? `Your committee is ${committee}.` : "You haven't been assigned a committee yet. We will email you as soon as you are.")
    : isTeam
    ? 'Your place on the team is confirmed. The organizers will be in touch with the details.'
    : role === 'faculty-advisor'
    ? (owesMoney ? heldLine : `Your place is confirmed${paid ? ' and paid' : ''}. You can follow your delegation on the advisor board once the conference starts.`)
    : role === 'observer'
    ? (owesMoney ? heldLine : `Your place is confirmed${paid ? ' and paid' : ''}. We will email you the programme and anything you need before the conference.`)
    : paid
    ? 'Your place is confirmed and paid. Committee allocations are not out yet, and we will email you the moment yours is ready.'
    : owesMoney
      ? heldLine
      : 'Your registration is in. Committee allocations are not out yet, and we will email you the moment yours is ready.';
  // The Committee row: never for advisors and observers; on a team pass only when a committee is known.
  const showCommitteeRow = role === 'faculty-advisor' || role === 'observer' ? false : isTeam ? !!committee : true;
  // The Delegation row: only roles that travel with a delegation (prompt 11).
  const showDelegationRow = role === 'delegate' || role === 'head-delegate' || role === 'faculty-advisor';

  const ctaInner = (
    <>
      {showPay && <CreditCard size={17} strokeWidth={2.2} style={{ flexShrink: 0 }} />}
      <span>{showPay ? `Pay ${money}` : 'Go to conference page'}</span>
    </>
  );
  const ctaStyle: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 9,
    fontFamily: OUTFIT, fontSize: 14, fontWeight: 800,
    // Sentence case (prompt 85): "Pay $30", never "PAY $30".
    padding: '15px 28px', borderRadius: 999, border: 'none', cursor: 'pointer',
    background: `linear-gradient(135deg, ${NEU.forest}, ${NEU.green})`,
    color: NEU.gold, textDecoration: 'none',
    boxShadow: `0 4px 10px color-mix(in srgb, ${NEU.forest} 30%, transparent), ${NEU.outSm}`,
  };

  const ctaHref = showPay ? (payHref as string) : continueHref;
  // "Go to conference page" is always on the pass (prompt 90): beside Pay as an outline button of the same height.
  const outlineStyle: React.CSSProperties = {
    ...ctaStyle,
    padding: '13.5px 26.5px', background: 'transparent', color: NEU.forest,
    border: `1.5px solid ${NEU.forest}`, boxShadow: 'none',
  };
  // Applications never wait for payments; paying does (prompt 108).
  const paymentsReady = useConferencePaymentsReady(showPay ? conferenceId : null);
  const payLocked = showPay && paymentsReady === false;

  return (
    <div className={`rc-root ${className ?? ''}`}>
      <style>{`
        .rc-stage {
          display: grid;
          grid-template-columns: minmax(300px, 392px) auto;
          gap: clamp(36px, 6vw, 84px);
          align-items: center;
          justify-content: center;
          perspective: 1700px;
        }
        /* The status pill and the date chip are both absolutely positioned on
           the hero's top row, one left, one right, and both are
           white-space: nowrap — so neither can wrap or shrink. On a 360px
           phone the pass is 312px wide and "Payment due" plus the
           "Dates to be confirmed" fallback need more than the row has: the
           chip landed ON TOP of the pill and hid the word "due". Below 460px
           they stack instead. !important because both positions are inline. */
        @media (max-width: 459px) {
          .rc-datechip { top: 48px !important; left: 13px !important; right: auto !important; }
        }
        @media (max-width: 900px) {
          .rc-stage { grid-template-columns: minmax(0,1fr); gap: 40px; justify-items: center; }
          .rc-pass { max-width: 380px; width: 100%; }
          .rc-message { text-align: center; max-width: 100%; }
          .rc-sub { margin-left: auto; margin-right: auto; }
          .rc-stall, .rc-actions { justify-content: center; }
        }
        @keyframes rc-spin-in {
          0%   { opacity: 0; transform: rotateY(-90deg) scale(0.93); }
          45%  { opacity: 1; }
          74%  { transform: rotateY(6deg) scale(1.012); }
          100% { opacity: 1; transform: rotateY(0deg) scale(1); }
        }
        @keyframes rc-rise { 0% { opacity: 0; transform: translateY(15px); } 100% { opacity: 1; transform: none; } }
        @keyframes rc-pop  { 0% { opacity: 0; transform: scale(0.6); } 100% { opacity: 1; transform: scale(1); } }
        .rc-pass      { animation: rc-spin-in 1500ms ${EASE} both; }
        .rc-pill,
        .rc-datechip  { animation: rc-pop 460ms ${EASE} 1060ms both; }
        .rc-logo      { animation: rc-pop 520ms ${EASE} 1160ms both; }
        .rc-seal      { animation: rc-pop 620ms ${EASE} 1260ms both; }
        .rc-eyebrow   { animation: rc-rise 560ms ${EASE} 420ms both; }
        .rc-headline  { animation: rc-rise 660ms ${EASE} 540ms both; }
        .rc-sub       { animation: rc-rise 660ms ${EASE} 680ms both; }
        .rc-actions   { animation: rc-rise 660ms ${EASE} 820ms both; }
        .rc-cta { transition: transform 160ms ${EASE}, box-shadow 160ms ease; }
        .rc-cta:hover { transform: translateY(-1px); }
        .rc-cta:active { transform: translateY(0); }
        .rc-link { transition: border-color 160ms ease; }
        .rc-link:hover { border-bottom-color: ${NEU.forest} !important; }
        @media (prefers-reduced-motion: reduce) {
          .rc-pass, .rc-pill, .rc-datechip, .rc-logo, .rc-seal,
          .rc-eyebrow, .rc-headline, .rc-sub, .rc-actions { animation: none !important; }
          .rc-cta, .rc-link { transition: none; }
          .rc-cta:hover { transform: none; }
        }
      `}</style>

      <div className="rc-stage">
        {/* ── The pass ───────────────────────────────────────────────── */}
        <article
          className="rc-pass"
          aria-labelledby="rc-pass-title"
          style={{
            background: NEU.surface,
            borderRadius: 26,
            padding: '14px 14px 22px',
            boxShadow: `0 28px 60px color-mix(in srgb, ${NEU.forest} 20%, transparent), inset 0 1px 0 rgba(255,255,255,0.75), 0 0 0 1px color-mix(in srgb, var(--gv-main) 7%, transparent)`,
            transformOrigin: '50% 50%',
          }}
        >
          {/* Exists only so the overlapping badges have an unclipped parent:
              the hero itself must keep overflow:hidden for its corners. */}
          <div style={{ position: 'relative' }}>
            <div
              role="img"
              aria-label={`${heroLabel} banner`}
              style={{
                position: 'relative', borderRadius: 17, overflow: 'hidden',
                aspectRatio: '4 / 3.15',
                // A missing banner is a forest field, never a broken image.
                background: conference.banner_url
                  ? `url("${conference.banner_url}") center 42% / cover no-repeat, linear-gradient(160deg, ${NEU.forest}, ${NEU.green})`
                  : `linear-gradient(160deg, ${NEU.forest}, ${NEU.green})`,
                display: 'flex', flexDirection: 'column',
                alignItems: 'flex-start', justifyContent: 'flex-end',
                textAlign: 'left', padding: '26px 22px 30px',
              }}
            >
              {/* Forest-tinted scrim, heavier at the bottom so the acronym and
                  the floating logo hold over a bright photo. */}
              <span
                aria-hidden
                style={{
                  content: '""', position: 'absolute', inset: 0, pointerEvents: 'none',
                  background: 'linear-gradient(to top, rgba(10,22,16,0.92) 0%, rgba(12,26,19,0.70) 26%, rgba(18,36,27,0.30) 58%, rgba(12,26,19,0.44) 100%)',
                }}
              />

              <span
                className="rc-pill"
                style={{
                  position: 'absolute', top: 13, left: 13, zIndex: 3,
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '6px 12px 6px 10px', borderRadius: 999,
                  background: NEU.surface, fontFamily: OUTFIT,
                  fontSize: 12.5, fontWeight: 700, color: NEU.ink,
                  boxShadow: `0 3px 10px color-mix(in srgb, ${NEU.forest} 26%, transparent)`,
                  whiteSpace: 'nowrap',
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 7, height: 7, borderRadius: 999, flexShrink: 0,
                    background: owesMoney ? NEU.amber : inReview ? 'var(--gv-accent)' : NEU.green,
                  }}
                />
                {pillLabel}
              </span>

              <span
                className="rc-datechip"
                style={{
                  position: 'absolute', top: 13, right: 13, zIndex: 3,
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '4px 10px', borderRadius: 999,
                  background: 'rgba(20,36,27,0.5)',
                  backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
                  border: '1px solid rgba(250,248,243,0.2)',
                  fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600, color: IVORY,
                  fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
                }}
              >
                <CalendarDays size={12} strokeWidth={2.4} style={{ color: NEU.gold, flexShrink: 0 }} />
                {dates}
              </span>

              <p
                style={{
                  position: 'relative', zIndex: 1, margin: 0,
                  fontFamily: OUTFIT, fontSize: 'clamp(26px, 6.2vw, 44px)', fontWeight: 800,
                  lineHeight: 1, color: NEU.gold, letterSpacing: '-0.02em',
                  textShadow: '0 2px 14px rgba(0,0,0,0.45)',
                  // Clears the logo disc overlapping the bottom-left edge.
                  paddingLeft: 72,
                  overflowWrap: 'break-word',
                }}
              >
                {heroLabel}
              </p>
              {place && (
                <p
                  style={{
                    position: 'relative', zIndex: 1, margin: '7px 0 0',
                    fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600,
                    letterSpacing: '0.15em', textTransform: 'uppercase',
                    color: 'rgba(250,248,243,0.82)',
                    textShadow: '0 1px 8px rgba(0,0,0,0.5)',
                    paddingLeft: 72,
                  }}
                >
                  {place}
                </p>
              )}
            </div>

            {/* Overlapping badges: siblings of the hero, so nothing clips them. */}
            <LogoDisc
              className="rc-logo"
              src={conference.logo_url}
              alt={`${heroLabel} logo`}
              size={60}
              fallbackText={(conference.acronym || conference.full_name || '?').trim().slice(0, 2).toUpperCase()}
              style={{
                position: 'absolute', left: 16, bottom: -22, zIndex: 4,
                border: `3px solid ${NEU.surface}`,
                boxShadow: '0 8px 18px rgba(6,14,10,0.38)',
              }}
            />

            {paid && (
              <span
                className="rc-seal"
                aria-hidden
                style={{
                  position: 'absolute', right: 18, bottom: -18, zIndex: 4,
                  width: 50, height: 50, borderRadius: 999,
                  display: 'grid', placeItems: 'center',
                  background: `linear-gradient(140deg, ${NEU.gold}, ${NEU.deepGold})`,
                  boxShadow: `0 8px 20px color-mix(in srgb, ${NEU.forest} 30%, transparent), inset 0 1px 0 rgba(255,255,255,0.5)`,
                }}
              >
                <Check size={23} strokeWidth={3} style={{ color: NEU.forest }} />
              </span>
            )}
          </div>

          <div style={{ padding: '34px 8px 0' }}>
            <h2
              id="rc-pass-title"
              style={{
                fontFamily: OUTFIT, fontSize: 18.5, fontWeight: 700, lineHeight: 1.28,
                margin: '0 0 4px', color: NEU.ink, textWrap: 'balance',
              }}
            >
              {fullName}
            </h2>
            <p style={{ fontFamily: OUTFIT, fontSize: 14, color: NEU.inkSoft, margin: 0 }}>
              {registrationLabel(role)}
            </p>

            <dl
              style={{
                marginTop: 20, paddingTop: 17, borderTop: '1px solid var(--gv-border)',
                display: 'flex', flexDirection: 'column', gap: 11,
              }}
            >
              {showCommitteeRow && <PassRow label="Committee" value={committee ?? 'Not allocated yet'} pending={!committee} />}
              {/* Only delegates, head delegates and advisors travel with a delegation (prompt 11). */}
              {showDelegationRow && (
                <PassRow label="Delegation" value={delegation || 'Independent'} />
              )}
              {money && (
                <PassRow
                  label={paid ? 'Paid' : inReview ? 'Being checked' : 'Due'}
                  value={money}
                  total
                  valueColor={paid || inReview ? NEU.ink : NEU.amber}
                />
              )}
              {nextPayment && (
                <PassRow label="Next payment" value={`${formatFee(nextPayment.amount, currency)} on ${nextOn}, by card`} />
              )}
            </dl>
          </div>
        </article>

        {/* ── Message column ─────────────────────────────────────────── */}
        <div className="rc-message" style={{ maxWidth: '30rem' }}>
          {acronym && (
            <p
              className="rc-eyebrow"
              style={{
                fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, letterSpacing: '0.16em',
                textTransform: 'uppercase', color: NEU.amber, margin: '0 0 16px',
              }}
            >
              {acronym}
            </p>
          )}
          <h1
            className="rc-headline"
            style={{
              fontFamily: OUTFIT, fontSize: 'clamp(34px, 5vw, 56px)', fontWeight: 800,
              lineHeight: 1.04, letterSpacing: '-0.028em', margin: '0 0 18px',
              color: NEU.forest, textWrap: 'balance',
            }}
          >
            {headline}
          </h1>
          <p
            className="rc-sub"
            style={{
              fontFamily: OUTFIT, fontSize: 16.5, lineHeight: 1.55, color: NEU.inkSoft,
              margin: processing ? '0 0 14px' : '0 0 30px', maxWidth: '34ch',
            }}
          >
            {sub}
          </p>
          {/* Our first email to somebody is the likeliest one to be junked, and pressing
              Not Junk once is what teaches their mail app to trust the next (23 Dec 2026). */}
          {!processing && (
            <p className="rc-sub" style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.5, color: NEU.inkSoft, margin: '-16px 0 30px', maxWidth: '38ch' }}>
              No email from us in a few minutes? Look in your junk folder and press Not Junk.
            </p>
          )}

          {processing && (
            <p
              className="rc-stall"
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                fontFamily: OUTFIT, fontSize: 13.5, color: NEU.amber, margin: '0 0 26px',
              }}
            >
              <Clock size={15} strokeWidth={2.2} style={{ flexShrink: 0 }} />
              Still recording your payment. Nothing more to do, this page updates itself.
            </p>
          )}

          <div
            className="rc-actions"
            style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}
          >
            {payLocked ? (
              <LockedPayButton slug={conference.slug} label={ctaInner} className="rc-cta focus:outline-none" style={ctaStyle} />
            ) : ctaHref ? (
              <Link href={ctaHref} className="rc-cta focus:outline-none" style={ctaStyle}>
                {ctaInner}
              </Link>
            ) : (
              <button type="button" onClick={onContinue} className="rc-cta focus:outline-none" style={ctaStyle}>
                {ctaInner}
              </button>
            )}
            {showPay && (continueHref ? (
              <Link href={continueHref} className="rc-cta focus:outline-none" style={outlineStyle}>Go to conference page</Link>
            ) : onContinue ? (
              <button type="button" onClick={onContinue} className="rc-cta focus:outline-none" style={outlineStyle}>Go to conference page</button>
            ) : null)}

            {calendarHref && (
              <a
                href={calendarHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rc-link focus:outline-none min-h-11 sm:min-h-0"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7,
                  fontFamily: OUTFIT, fontSize: 14, fontWeight: 700,
                  color: NEU.forest, padding: '6px 2px', textDecoration: 'none',
                  borderBottom: `1.5px solid color-mix(in srgb, ${NEU.forest} 28%, transparent)`,
                }}
              >
                <CalendarDays size={14} strokeWidth={2.2} style={{ flexShrink: 0 }} />
                Add to calendar
              </a>
            )}
          </div>
        </div>
      </div>

      {children}
    </div>
  );
}

function PassRow({
  label, value, pending = false, total = false, valueColor,
}: {
  label: string;
  value: string;
  pending?: boolean;
  total?: boolean;
  valueColor?: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16 }}>
      <dt style={{ fontFamily: OUTFIT, fontSize: 13.5, color: NEU.inkSoft, margin: 0 }}>{label}</dt>
      <dd
        style={{
          fontFamily: OUTFIT,
          fontSize: total ? 16 : 14,
          fontWeight: pending ? 500 : total ? 700 : 600,
          color: valueColor ?? (pending ? NEU.muted : NEU.ink),
          margin: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums',
          // Values are user data (committee, delegation, an amount). A flex
          // item's automatic minimum size is its content, so one long
          // unspaced name pushed this row wider than the pass itself.
          minWidth: 0, overflowWrap: 'anywhere',
        }}
      >
        {value}
      </dd>
    </div>
  );
}
