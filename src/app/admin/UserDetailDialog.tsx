'use client';

// Staff profile of one account, as a pop-up body. Everything this person has done on
// Gavelling in one place: conferences they organise (and what they came for),
// their applications with the seat they were given, the committees they chair,
// the session rooms they sat in (with how long), their delegations, awards, MUN CV,
// money and the emails we sent them.
//
// LOOK (29 Nov 2026): a light hero card on ivory with the avatar half outside its
// top edge, the exact date of birth with the age beside it, a numbers strip, then
// white section cards with bare fine-line icons. A section with nothing in it
// collapses to one line.
//
// DATA: one read, admin_user_record(p_user_id) (migration admin_user_record),
// SECURITY DEFINER, raises unless is_platform_admin(). Read only. The payments
// block is the payments LEDGER, never applications.payment_status (CLAUDE.md §3).
//
// SESSIONS, HONESTLY: `committees` has no creator column. A session room is
// anonymous: a code, a chair suffix, typed names. The only links from an
// account to a room are chair_device_claims (a signed-in chair who opened the
// chair page) and delegate_seat_claims held as 'u:<uid>' (a signed-in
// delegate). Both rows are deleted with the room, and standalone rooms are
// deleted about an hour after they end. So the Sessions section lists rooms
// still on record that this account sat in while signed in, and says so. It
// can never list "every room this person created". Time in a room is this
// person's own span, last_seen minus first_seen; a room counts as "lived" when
// that span is over 30 minutes, the bar the live board uses.
//
// UserRecordView draws no dialog of its own and opens none, so another pop-up can
// render it in place. UserDetailDialog (default export) is only the frame; it can
// open on top of the conference pop-up, so Escape is taken in the capture phase
// and consumed there: it closes only this layer.

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft, ArrowUpRight, Award, BadgeCheck, Building2, CalendarClock, Check, Copy, CreditCard,
  ExternalLink, FileText, FlaskConical, Gavel, Globe, GraduationCap, History, Mail, Mic, Send,
  PencilLine, ScrollText, ShieldCheck, Sparkles, Target, Ticket, Users, Wallet, X, XCircle,
  Clock, Crown, Star,
} from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import Portal from '@/components/Portal';
import Loader from '@/components/Loader';
import Avatar from '@/components/Avatar';
import { HoverHint, InfoHint } from '@/components/HoverHint';
import { LogoDisc } from '@/components/LogoDisc';
import { CircleFlag } from '@/components/CircleFlag';
import VerifiedCheck from '@/components/VerifiedCheck';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { getConferenceIntent, intentLabels } from '@/lib/conferenceIntent';
import { getCountryByName } from '@/lib/countries';
import { moneyFromCents } from '@/lib/conferenceMoney';
import { formatFee } from '@/lib/utils';
import { ageAt } from '@/lib/age';
import { cvHref } from '@/lib/cvLink';
import { useScrollLock } from '@/hooks/useScrollLock';
import { OUTFIT } from '@/components/neu';
import { NUM, RED, fmtDate, fmtDob, fmtDuration, int, timeAgo } from './staffBits';

// Palette: ivory page, white cards, forest accent, gold sparingly.
const C = {
  forest: '#1B3828', forestMid: '#2A5A3C', forestLight: '#3D7A52',
  gold: '#EED98A', goldDeep: '#8A6414', amber: '#9A5B1E',
  ivory: '#EDE7D8', cream: '#FAF8F3', parchment: '#DDD4C0', track: '#E6DECB',
  ink: '#1C1410', inkSoft: '#5E5145', sky: '#2F6076', plum: '#6B4A82',
} as const;
const HAIRLINE = '1px solid rgba(27,56,40,0.12)';
const TINT_FOREST = 'rgba(27,56,40,0.045)';
const TINT_GOLD = 'rgba(238,217,138,0.28)';
const CARD: React.CSSProperties = {
  background: '#FFFFFF', borderRadius: 20,
  boxShadow: '0 1px 2px rgba(27,56,40,0.08), 4px 6px 22px rgba(27,56,40,0.10)',
};

/** One row of admin_user_conference_picks. */
interface UserPick {
  id: string; slug: string | null; acronym: string | null; full_name: string; listed_by?: string | null;
  city?: string | null; country?: string | null; start_date?: string | null; end_date?: string | null;
  kind: 'attended' | 'want'; picked_at: string; emailed_at?: string | null; applied: boolean;
  /** Typed in because we do not list it. */
  typed?: boolean;
}

// ── Types mirroring admin_user_record ───────────────────────────────────────

interface Profile {
  id: string; display_name: string | null; email: string | null; avatar_url: string | null;
  bio: string | null; nationality: string | null; date_of_birth: string | null;
  education_level: string | null; mun_experience_level: string | null;
  created_at: string; last_sign_in_at: string | null;
  is_demo: boolean; is_ambassador: boolean; is_admin: boolean; pre_registered: boolean | null;
  points_balance: number | null; credits_remaining: number; credits_bought: number; credits_used: number;
  unlimited: { plan: string; status: string; current_period_end: string | null } | null;
}
interface Organised {
  id: string; slug: string; full_name: string; acronym: string | null; logo_url: string | null;
  country: string | null; city: string | null; start_date: string | null; end_date: string | null;
  dates_tbd: boolean | null; is_public: boolean; is_verified: boolean; is_demo: boolean;
  role: string; intent: unknown; created_at: string; applications: number; committees: number;
}
interface Application {
  id: string; conference_id: string; slug: string; conference: string; conference_full: string;
  logo_url: string | null; role: string; status: string; payment_status: string;
  is_head_delegate: boolean | null; submitted_at: string | null;
  committee: string | null; committee_full: string | null; committee_logo: string | null;
  country_name: string | null; country_code: string | null; society: string | null;
}
interface ChairRole {
  id: string; committee: string; committee_full: string; committee_logo: string | null;
  conference: string; conference_logo: string | null; slug: string;
  session_code: string | null; room_phase: string | null; room_ended_at: string | null;
  awards_submitted_at: string | null;
}
interface SessionRow {
  committee_id: string; code: string; name: string | null; topic: string | null;
  origin: string; phase: string | null; created_at: string; ended_at: string | null;
  as: 'chair' | 'delegate'; country: string | null; first_seen: string; last_seen: string | null;
  delegates: number; conference: string | null; conference_logo: string | null;
}
interface Delegation {
  id: string; name: string; conference: string; conference_logo: string | null; slug: string;
  is_advisor: boolean; is_head: boolean; members: number; spots_purchased: number | null;
}
interface CvEntry {
  id: string; entry_type: string | null; conference_name: string | null; committee: string | null;
  allocation: string | null; awards: string[] | null; award: string | null; source: string | null;
  logo_url: string | null; conference_logo: string | null; event_date: string | null; created_at: string;
}
interface AwardRow {
  id: string; label: string; status: string; country_name: string | null; country_code: string | null;
  committee: string | null; conference: string; conference_logo: string | null; slug: string;
  points: number | null; published_at: string | null;
}
interface Payments {
  by_currency: { currency: string; stripe_cents: number | null; offline_cents: number | null; pending: number }[];
  recent: {
    id: string; amount_cents: number; currency: string; status: string; method: string;
    created_at: string; conference: string; conference_logo: string | null;
  }[];
}
interface EmailRow { id: string; subject: string; status: string; created_at: string; sent_at: string | null }

export interface UserRecord {
  profile: Profile;
  organised: Organised[];
  applications: Application[];
  chair_roles: ChairRole[];
  sessions: SessionRow[];
  delegations: Delegation[];
  cv_entries: CvEntry[];
  awards: AwardRow[];
  payments: Payments;
  emails: EmailRow[];
}

// ── Small helpers ───────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dayLabel(iso: string | null): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : null;
}
function datesLabel(o: { start_date: string | null; end_date: string | null; dates_tbd?: boolean | null }): string {
  if (o.dates_tbd) return 'Dates to be decided';
  const s = dayLabel(o.start_date), e = dayLabel(o.end_date);
  if (s && e && o.start_date !== o.end_date) return `${s} to ${e}`;
  return s ?? e ?? 'No dates set';
}
function roleLabel(role: string): string {
  return role.replace(/[-_]/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
}
function money(cents: number | null | undefined, currency: string): string {
  return formatFee(moneyFromCents(cents), currency);
}

/** Application status as an icon and a plain coloured word (no pills). */
function statusLook(status: string): { icon: typeof Check; colour: string; word: string } {
  const s = status.toLowerCase();
  if (s === 'accepted' || s === 'assigned' || s === 'confirmed') return { icon: Check, colour: C.forestLight, word: roleLabel(s) };
  if (s === 'rejected') return { icon: XCircle, colour: RED, word: 'Rejected' };
  if (s === 'withdrawn' || s === 'cancelled') return { icon: History, colour: C.inkSoft, word: roleLabel(s) };
  if (s === 'waitlisted') return { icon: Clock, colour: C.amber, word: 'Waitlisted' };
  return { icon: Clock, colour: C.sky, word: roleLabel(s || 'submitted') };
}

const PHASE_LABEL: Record<string, string> = {
  'pre-session': 'Roll call', 'roll-call': 'Roll call', 'speakers-list': "General Speakers' List",
  'moderated-caucus': 'Moderated caucus', 'unmoderated-caucus': 'Unmoderated caucus',
  voting: 'Voting', adjourned: 'Suspended',
};
function roomState(phase: string | null, endedAt: string | null): { word: string; colour: string; live: boolean } {
  if (endedAt) return { word: 'Ended', colour: C.inkSoft, live: false };
  if (!phase) return { word: 'No room yet', colour: C.inkSoft, live: false };
  if (phase === 'adjourned') return { word: 'Suspended', colour: C.amber, live: false };
  if (phase === 'pre-session') return { word: 'Not started', colour: C.sky, live: false };
  return { word: PHASE_LABEL[phase] ?? roleLabel(phase), colour: C.forestLight, live: true };
}

// ── Layout pieces ───────────────────────────────────────────────────────────

/** A white card with a bare fine-line icon, a title and a count. With `empty`
 *  set it collapses to one quiet line instead of a full card. */
function Section({
  icon: Icon, title, count, children, note, empty,
}: {
  icon: typeof Globe; title: string; count?: number; note?: React.ReactNode; empty?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const id = `adm-user-${title.replace(/\W+/g, '-').toLowerCase()}`;
  if (empty) {
    return (
      <section aria-labelledby={id} className="flex items-baseline gap-2 flex-wrap" style={{ padding: '4px 4px' }}>
        <Icon size={16} strokeWidth={1.5} aria-hidden style={{ color: C.inkSoft, alignSelf: 'center' }} />
        <h3 id={id} style={{ fontSize: 13, fontWeight: 800, color: C.ink }}>{title}</h3>
        <span style={{ fontSize: 12.5, color: C.inkSoft }}>{empty}</span>
      </section>
    );
  }
  return (
    <section aria-labelledby={id} style={{ ...CARD, padding: '16px 20px 8px' }}>
      <h3 id={id} className="flex items-center gap-2" style={{ fontSize: 15, fontWeight: 800, color: C.ink, marginBottom: 6 }}>
        <Icon size={18} strokeWidth={1.5} aria-hidden style={{ color: C.ink }} />
        {title}
        {count !== undefined && <span style={{ color: C.inkSoft, fontWeight: 700, fontSize: 13, ...NUM }}>{int(count)}</span>}
      </h3>
      {note && <div style={{ fontSize: 12, color: C.inkSoft, lineHeight: 1.5, marginBottom: 4 }}>{note}</div>}
      <div>{children}</div>
    </section>
  );
}

const ROW_LINE = 'rgba(27,56,40,0.09)';

/** One row: a leading picture, a title line, a detail line, a trailing column. */
function Row({
  lead, title, detail, trail, href, highlight,
}: {
  lead: React.ReactNode; title: React.ReactNode; detail?: React.ReactNode; trail?: React.ReactNode;
  href?: string; highlight?: boolean;
}) {
  const body = (
    <>
      <span className="flex-shrink-0">{lead}</span>
      <span className="flex-1 min-w-0">
        <span className="flex items-center gap-x-2 gap-y-0.5 flex-wrap [overflow-wrap:anywhere]" style={{ fontSize: 14, fontWeight: 800, color: C.ink, lineHeight: 1.3 }}>{title}</span>
        {detail && <span className="block mt-0.5 [overflow-wrap:anywhere]" style={{ fontSize: 12.5, color: C.inkSoft, lineHeight: 1.45 }}>{detail}</span>}
      </span>
      {trail && <span className="flex-shrink-0 text-end" style={{ fontSize: 12, color: C.inkSoft, ...NUM }}>{trail}</span>}
      {href && <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden className="flex-shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" style={{ color: C.forest }} />}
    </>
  );
  const style: React.CSSProperties = {
    padding: '11px 4px', borderColor: ROW_LINE, textDecoration: 'none',
    background: highlight ? TINT_FOREST : 'transparent',
  };
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 border-t first:border-t-0 focus:outline-none focus-visible:ring-2" style={style}>
      {body}
    </a>
  ) : (
    <div className="flex items-center gap-3 border-t first:border-t-0" style={style}>{body}</div>
  );
}

/** A logo with a small round flag (or a second logo) on its corner. */
function LogoWithBadge({ src, text, size = 40, badge }: { src: string | null; text: string; size?: number; badge?: React.ReactNode }) {
  return (
    <span className="relative inline-block" style={{ width: size, height: size }}>
      <LogoDisc src={src} alt="" size={size} fallbackText={text.slice(0, 3)} />
      {badge && (
        <span className="absolute" style={{ right: -4, bottom: -3, borderRadius: 999, border: '2px solid #FFFFFF', lineHeight: 0 }}>
          {badge}
        </span>
      )}
    </span>
  );
}

function Word({ icon: Icon, colour, children }: { icon: typeof Globe; colour: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1" style={{ color: colour, fontWeight: 700 }}>
      <Icon size={13} strokeWidth={1.7} aria-hidden />{children}
    </span>
  );
}

/** A fact in the hero: a bare icon and a short line. */
function Fact({ icon: Icon, children, dim }: { icon: typeof Globe; children: React.ReactNode; dim?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" style={{ color: dim ? C.inkSoft : C.ink }}>
      <Icon size={16} strokeWidth={1.5} aria-hidden style={{ color: C.inkSoft, flexShrink: 0 }} />
      <span className="[overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}

// ── Session rooms: the summary and the rows ─────────────────────────────────

/** The live board's bar: a room whose activity span is over 30 minutes. */
const LIVED_MS = 30 * 60 * 1000;

/** This person's own time in a room: last seen minus first seen. Null when the
 *  last-seen stamp is missing, so "no time recorded" is never shown as 0. */
function inRoomMs(s: SessionRow): number | null {
  const a = Date.parse(s.first_seen);
  const b = s.last_seen ? Date.parse(s.last_seen) : NaN;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, b - a);
}

function SessionsSection({ sessions }: { sessions: SessionRow[] }) {
  if (sessions.length === 0) {
    return (
      <Section
        icon={Mic}
        title="Session Rooms"
        empty="No room on record. Rooms are only known while the seat or chair claim exists, so older rooms may be missing."
      />
    );
  }
  const spans = sessions.map(inRoomMs);
  const known = spans.filter((x): x is number => x !== null);
  const asChair = sessions.filter(s => s.as === 'chair').length;
  const asDelegate = sessions.length - asChair;
  const lived = known.filter(ms => ms > LIVED_MS).length;
  const totalMs = known.reduce((a, b) => a + b, 0);
  const longest = known.length ? Math.max(...known) : 0;

  const stats: { value: React.ReactNode; label: string; hint?: string }[] = [
    { value: int(sessions.length), label: sessions.length === 1 ? 'room' : 'rooms' },
    { value: int(asChair), label: 'as chair' },
    { value: int(asDelegate), label: 'as delegate' },
    { value: int(lived), label: 'lived', hint: 'A room counts as lived when this person was in it for more than 30 minutes (last seen minus first seen), the same bar the live board uses.' },
    { value: fmtDuration(totalMs), label: 'in rooms' },
    { value: fmtDuration(longest), label: 'longest' },
  ];

  return (
    <Section
      icon={Mic}
      title="Session Rooms"
      count={sessions.length}
      note="Rooms are only known while the seat or chair claim exists (signed-in claims), so older rooms may be missing."
    >
      <div className="flex flex-wrap gap-x-6 gap-y-2 pb-3">
        {stats.map(s => (
          <span key={s.label} className="inline-flex items-baseline gap-1.5">
            <span style={{ fontSize: 22, fontWeight: 900, letterSpacing: '-0.02em', color: C.ink, ...NUM }}>{s.value}</span>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: C.inkSoft }}>{s.label}</span>
            {s.hint && <InfoHint label="What lived means" text={s.hint} />}
          </span>
        ))}
      </div>
      {sessions.map((s, i) => {
        const room = roomState(s.phase, s.ended_at);
        const standalone = s.origin !== 'conference';
        const ms = spans[i];
        return (
          <Row
            key={`${s.committee_id}-${s.as}`}
            highlight={room.live}
            lead={s.as === 'delegate' && s.country
              ? <CircleFlag country={s.country} size={40} label={s.country} />
              : standalone
                ? <span className="inline-flex items-center justify-center" style={{ width: 40, height: 40, color: C.ink }}><Gavel size={22} strokeWidth={1.5} aria-hidden /></span>
                : <LogoDisc src={s.conference_logo} alt="" size={40} fallbackText={(s.conference ?? 'MUN').slice(0, 3)} />}
            title={<>
              <span>{s.name || 'Untitled room'}</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft }}>
                {s.as === 'chair' ? 'Chair' : `Delegate${s.country ? `, ${s.country}` : ''}`}
              </span>
            </>}
            detail={<>
              {s.topic && s.topic !== 'TBD' && <span className="block" style={{ color: C.ink }}>Topic: {s.topic}</span>}
              <span className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
                <span style={{ color: room.colour, fontWeight: 700 }}>{room.word}</span>
                <span style={{ fontFamily: 'ui-monospace, monospace', letterSpacing: '0.06em' }}>{s.code}</span>
                <span>{standalone ? 'Standalone' : s.conference ?? 'Conference'}</span>
                <span style={NUM}>{int(s.delegates)} delegations</span>
                {ms !== null && ms > LIVED_MS && <Word icon={Check} colour={C.forestLight}>Lived</Word>}
              </span>
            </>}
            trail={<>
              <span className="block" style={{ fontWeight: 800, color: C.ink }}>
                {ms === null ? 'No time recorded' : `${fmtDuration(ms)} in the room`}
              </span>
              <span className="block">{fmtDate(s.first_seen)}</span>
              <span className="block">seen {timeAgo(s.last_seen)}</span>
            </>}
          />
        );
      })}
    </Section>
  );
}

// ── The profile ─────────────────────────────────────────────────────────────

const ROUND_BTN: React.CSSProperties = {
  borderRadius: 999, cursor: 'pointer', border: 'none', background: '#FFFFFF', color: C.forest,
  boxShadow: '0 0 0 1px rgba(27,56,40,0.14), 0 2px 6px rgba(27,56,40,0.10)', fontSize: 12.5, fontWeight: 800,
};

/** The profile body without its dialog frame, so a pop-up can swap a person in place (owner, 29 Nov 2026: a pop-up never
 *  opens another pop-up on top of itself). `onBack` draws a Back button that returns to wherever the caller was. */
export function UserRecordView({ userId, onClose, onBack }: { userId: string; onClose: () => void; onBack?: () => void }) {
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? null;
  const [rec, setRec] = useState<UserRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Conferences picked in the sign-up pop-up (admin_user_conference_picks). Its
  // own read, so a failure leaves the rest of the record standing.
  const [picks, setPicks] = useState<UserPick[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = viewerId ? await getFreshAuthedClient() : null;
      if (!supabase) { setError('Not signed in.'); return; }
      void supabase.rpc('admin_user_conference_picks', { p_user_id: userId }).then(({ data: rows }) => {
        if (!cancelled && Array.isArray(rows)) setPicks(rows as UserPick[]);
      });
      const { data, error: e } = await supabase.rpc('admin_user_record', { p_user_id: userId });
      if (cancelled) return;
      // Admin console: raw errors are kept on purpose (CLAUDE.md §8).
      if (e) { setError(e.message); return; }
      if (!data) { setError('No account found for this person.'); return; }
      setRec(data as UserRecord);
    })();
    return () => { cancelled = true; };
  }, [viewerId, userId]);

  const p = rec?.profile;
  const name = p?.display_name?.trim() || 'No name';
  const age = ageAt(p?.date_of_birth ?? null);
  const dob = fmtDob(p?.date_of_birth);
  const paid = rec?.payments.by_currency ?? [];
  const requestClose = onClose;

  return (
    <div style={{ fontFamily: OUTFIT, background: C.cream, color: C.ink }}>
      {/* Back and Close sit on the right, so the avatar can hang over the card's top edge on the left. */}
      <div className="flex items-center justify-end gap-2" style={{ padding: '14px 20px 0', minHeight: 48 }}>
        {onBack && (
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2" style={{ ...ROUND_BTN, padding: '7px 13px' }}>
            <ArrowLeft size={14} strokeWidth={1.7} aria-hidden /> Back
          </button>
        )}
        <button type="button" onClick={requestClose} aria-label="Close" className="flex items-center justify-center focus:outline-none focus-visible:ring-2" style={{ ...ROUND_BTN, width: 34, height: 34 }}>
          <X size={16} strokeWidth={1.7} />
        </button>
      </div>

      {!rec && !error && <div className="flex items-center justify-center py-20"><Loader /></div>}

      {error && (
        <div className="py-12 px-6 text-center">
          <p style={{ fontSize: 13, color: RED }}>{error}</p>
          <button type="button" onClick={requestClose} className="mt-4 focus:outline-none focus-visible:ring-2" style={{ ...ROUND_BTN, padding: '8px 15px' }}>
            Close
          </button>
        </div>
      )}

      {rec && p && (
        <div style={{ padding: '0 20px 24px' }}>
          {/* ── Hero ── */}
          <header className="relative" style={{ ...CARD, borderRadius: 24, padding: '20px 0 0', overflow: 'visible' }}>
            <span
              className="absolute"
              style={{ top: -44, left: 26, borderRadius: 999, border: '4px solid #FFFFFF', boxShadow: '0 6px 18px rgba(27,56,40,0.22)', lineHeight: 0, background: '#FFFFFF' }}
            >
              <Avatar url={p.avatar_url} name={name} size={88} rounded />
            </span>

            <div className="flex flex-wrap items-start gap-x-5 gap-y-2" style={{ padding: '0 26px' }}>
              <span aria-hidden className="flex-shrink-0" style={{ width: 88, height: 44 }} />
              <div className="flex-1" style={{ minWidth: 220 }}>
                <h2 className="flex items-center gap-x-3 gap-y-1 flex-wrap [overflow-wrap:anywhere]" style={{ fontSize: 26, fontWeight: 900, letterSpacing: '-0.02em', lineHeight: 1.1, color: C.ink }}>
                  {name}
                  {p.is_admin && <span className="inline-flex items-center gap-1" style={{ fontSize: 12.5, fontWeight: 800, color: C.goldDeep }}><ShieldCheck size={15} strokeWidth={1.6} aria-hidden />Staff</span>}
                  {p.is_ambassador && <span className="inline-flex items-center gap-1" style={{ fontSize: 12.5, fontWeight: 800, color: C.forestLight }}><Sparkles size={15} strokeWidth={1.6} aria-hidden />Ambassador</span>}
                  {p.is_demo && <span className="inline-flex items-center gap-1" style={{ fontSize: 12.5, fontWeight: 800, color: C.inkSoft }}><FlaskConical size={15} strokeWidth={1.6} aria-hidden />Demo</span>}
                </h2>
                <p className="mt-1 [overflow-wrap:anywhere]" style={{ fontSize: 14, fontWeight: 600, color: C.inkSoft }}>{p.email}</p>
              </div>
              <HoverHint text="Their public MUN CV, in a new tab">
                <Link
                  href={cvHref(p.id, p.display_name) ?? `/cv/${p.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 focus:outline-none focus-visible:ring-2"
                  style={{ ...ROUND_BTN, padding: '8px 14px', textDecoration: 'none' }}
                >
                  Public CV <ArrowUpRight size={14} strokeWidth={1.7} aria-hidden />
                </Link>
              </HoverHint>
            </div>

            <div className="flex items-center gap-x-5 gap-y-1.5 flex-wrap" style={{ padding: '14px 26px 0', fontSize: 13.5, fontWeight: 600 }}>
              <span className="inline-flex items-center gap-1.5" style={{ color: p.nationality ? C.ink : C.inkSoft }}>
                {p.nationality
                  ? <CircleFlag country={p.nationality} size={20} label={p.nationality} fallback={<Globe size={12} style={{ color: C.forest }} />} />
                  : <Globe size={16} strokeWidth={1.5} aria-hidden style={{ color: C.inkSoft }} />}
                <span className="[overflow-wrap:anywhere]">{p.nationality || 'No nationality'}</span>
              </span>
              <Fact icon={CalendarClock} dim={!dob}>
                {dob
                  ? <>{dob}{age !== null && age >= 0 && age < 120 && <span style={{ color: C.inkSoft, fontWeight: 600 }}> · {age} years old</span>}</>
                  : 'No date of birth'}
              </Fact>
              <Fact icon={History}>Joined {fmtDate(p.created_at)}</Fact>
              <Fact icon={Clock}>Seen {timeAgo(p.last_sign_in_at)}</Fact>
              {p.mun_experience_level && <Fact icon={Gavel}>{roleLabel(p.mun_experience_level)}</Fact>}
              {p.education_level && <Fact icon={GraduationCap}>{p.education_level === 'both' ? 'High school and university' : roleLabel(p.education_level)}</Fact>}
            </div>

            {p.bio && (
              <p className="[overflow-wrap:anywhere]" style={{ margin: '14px 26px 0', fontSize: 13, color: C.ink, lineHeight: 1.6, padding: '9px 14px', borderRadius: 12, background: TINT_FOREST, borderInlineStart: `3px solid ${C.forestLight}` }}>
                {p.bio}
              </p>
            )}

            {/* ── Numbers strip ── */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" style={{ marginTop: 18, borderTop: HAIRLINE }}>
              {[
                {
                  icon: Ticket, label: p.unlimited ? 'plan' : 'credits left',
                  value: p.unlimited ? `Unlimited${p.unlimited.status === 'trialing' ? ' (trial)' : ''}` : int(p.credits_remaining),
                },
                { icon: FileText, label: 'credits used', value: int(p.credits_used) },
                { icon: CreditCard, label: 'credits bought', value: int(p.credits_bought) },
                { icon: Star, label: 'points', value: int(p.points_balance) },
                {
                  icon: Wallet, label: 'paid via Gavelling',
                  value: paid.filter(x => (x.stripe_cents ?? 0) > 0).map(x => money(x.stripe_cents, x.currency)).join(' + ') || 'Nothing',
                },
                { icon: Building2, label: 'organises', value: int(rec.organised.length) },
              ].map((s, i) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} style={{ padding: '14px 20px', paddingInlineStart: i === 0 ? 26 : 20, borderInlineStart: i === 0 ? 'none' : HAIRLINE }}>
                    <span className="flex items-baseline gap-1.5 flex-wrap">
                      <span style={{ fontSize: 21, fontWeight: 900, color: C.ink, letterSpacing: '-0.02em', ...NUM }}>{s.value}</span>
                    </span>
                    <span className="flex items-center gap-1.5 mt-0.5" style={{ fontSize: 12, fontWeight: 600, color: C.inkSoft }}>
                      <Icon size={14} strokeWidth={1.5} aria-hidden />{s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-[1.35fr_1fr] items-start" style={{ gap: 20, marginTop: 20 }}>
            {/* ── Left: what they run and what they applied to ── */}
            <div className="min-w-0 flex flex-col" style={{ gap: 14 }}>
              <Section icon={Building2} title="Conferences They Organise" count={rec.organised.length} empty={rec.organised.length === 0 ? 'None' : undefined}>
                {rec.organised.map(o => {
                  const title = o.acronym?.trim() || o.full_name;
                  const intent = getConferenceIntent(o.intent);
                  const labels = intentLabels(intent);
                  return (
                    <div key={o.id} className="border-t first:border-t-0" style={{ borderColor: ROW_LINE, padding: '11px 4px' }}>
                      <a href={`/manage/${o.slug}`} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 focus:outline-none focus-visible:ring-2" style={{ textDecoration: 'none' }}>
                        <LogoWithBadge src={o.logo_url} text={title} size={46}
                          badge={o.country ? <CircleFlag country={o.country} size={18} ring={false} decorative /> : undefined} />
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-1.5 [overflow-wrap:anywhere]" style={{ fontSize: 14.5, fontWeight: 900, color: C.ink }}>
                            <span>{title}</span>
                            <VerifiedCheck verified={o.is_verified} showUnverified size={15} title={o.is_verified ? 'Verified' : 'Not verified yet'} />
                          </span>
                          <span className="block [overflow-wrap:anywhere]" style={{ fontSize: 12.5, color: C.inkSoft }}>
                            {title !== o.full_name && <>{o.full_name} · </>}{datesLabel(o)}{o.city || o.country ? ` · ${[o.city, o.country].filter(Boolean).join(', ')}` : ''}
                          </span>
                          <span className="flex items-center gap-x-3 gap-y-0.5 flex-wrap mt-0.5" style={{ fontSize: 12 }}>
                            <span style={{ fontWeight: 800, color: o.role === 'owner' ? C.goldDeep : C.inkSoft }}>{roleLabel(o.role)}</span>
                            {o.is_public ? <Word icon={Globe} colour={C.forestLight}>Published</Word> : <Word icon={PencilLine} colour={C.inkSoft}>Draft</Word>}
                            {o.is_demo && <span style={{ color: C.inkSoft }}>Demo</span>}
                            <span style={{ color: C.inkSoft, ...NUM }}>{int(o.applications)} applications · {int(o.committees)} committees</span>
                          </span>
                        </span>
                        <ArrowUpRight size={15} strokeWidth={1.5} aria-hidden className="flex-shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" style={{ color: C.forest }} />
                      </a>
                      {/* What they came for: the creation wizard's intent answer. */}
                      <div className="mt-2 flex items-start gap-2" style={{ padding: '7px 10px', borderRadius: 10, background: labels.length ? TINT_GOLD : TINT_FOREST, fontSize: 12.5 }}>
                        <Target size={14} strokeWidth={1.5} aria-hidden style={{ color: C.goldDeep, marginTop: 2, flexShrink: 0 }} />
                        <span style={{ color: C.ink }}>
                          <strong style={{ fontWeight: 800 }}>Came for </strong>
                          {labels.length
                            ? labels.join(' · ')
                            : intent.skipped ? <span style={{ color: C.inkSoft }}>skipped the question</span>
                            : <span style={{ color: C.inkSoft }}>never asked (created before the question existed)</span>}
                          {intent.other && <span style={{ color: C.inkSoft }}> · “{intent.other}”</span>}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </Section>

              <Section icon={FileText} title="Applications" count={rec.applications.length} empty={rec.applications.length === 0 ? 'None' : undefined}>
                {rec.applications.map(a => {
                  const st = statusLook(a.status);
                  const seat = a.country_name || a.country_code;
                  return (
                    <Row
                      key={a.id}
                      href={`/manage/${a.slug}/applications`}
                      lead={<LogoWithBadge src={a.logo_url} text={a.conference} size={42}
                        badge={a.committee_logo ? <LogoDisc src={a.committee_logo} alt="" size={18} fallbackText={(a.committee ?? '').slice(0, 2)} /> : undefined} />}
                      title={<>
                        <span>{a.conference}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft }}>{roleLabel(a.role)}{a.is_head_delegate ? ' (head)' : ''}</span>
                      </>}
                      detail={<span className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
                        <Word icon={st.icon} colour={st.colour}>{st.word}</Word>
                        {a.committee && <span>{a.committee_full && a.committee_full !== a.committee ? `${a.committee} (${a.committee_full})` : a.committee}</span>}
                        {seat && (
                          <span className="inline-flex items-center gap-1.5" style={{ color: C.ink, fontWeight: 700 }}>
                            <CircleFlag code={a.country_code} country={a.country_name} size={16} decorative />
                            {a.country_name || a.country_code}
                          </span>
                        )}
                        {a.society && <span className="inline-flex items-center gap-1"><Users size={13} strokeWidth={1.5} aria-hidden />{a.society}</span>}
                      </span>}
                      trail={a.submitted_at ? fmtDate(a.submitted_at) : 'Not submitted'}
                    />
                  );
                })}
              </Section>

              <Section icon={Gavel} title="Chairs at Conferences" count={rec.chair_roles.length} empty={rec.chair_roles.length === 0 ? 'Not on any dais' : undefined}>
                {rec.chair_roles.map(r => {
                  const room = roomState(r.room_phase, r.room_ended_at);
                  return (
                    <Row
                      key={r.id}
                      highlight={room.live}
                      href={`/manage/${r.slug}/committees`}
                      lead={<LogoWithBadge src={r.committee_logo} text={r.committee} size={42}
                        badge={<LogoDisc src={r.conference_logo} alt="" size={18} fallbackText={r.conference.slice(0, 2)} />} />}
                      title={<>
                        <span>{r.committee}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: C.inkSoft }}>{r.conference}</span>
                      </>}
                      detail={<>
                        {r.committee_full && r.committee_full !== r.committee && <span className="block">{r.committee_full}</span>}
                        <span className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
                          <span className="inline-flex items-center gap-1" style={{ color: room.colour, fontWeight: 700 }}>
                            {room.live && <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, background: room.colour, boxShadow: `0 0 0 3px color-mix(in srgb, ${room.colour} 18%, transparent)` }} />}
                            {room.word}
                          </span>
                          {r.session_code && <span style={{ fontFamily: 'ui-monospace, monospace', letterSpacing: '0.06em' }}>{r.session_code}</span>}
                          {r.awards_submitted_at && <Word icon={Award} colour={C.goldDeep}>Awards submitted</Word>}
                        </span>
                      </>}
                    />
                  );
                })}
              </Section>

              <SessionsSection sessions={rec.sessions} />
            </div>

            {/* ── Right: delegations, honours, money, email ── */}
            <div className="min-w-0 flex flex-col" style={{ gap: 14 }}>
              <Section icon={Users} title="Delegations" count={rec.delegations.length} empty={rec.delegations.length === 0 ? 'None' : undefined}>
                {rec.delegations.map(d => (
                  <Row
                    key={d.id}
                    href={`/manage/${d.slug}/applications`}
                    lead={<LogoDisc src={d.conference_logo} alt="" size={38} fallbackText={d.conference.slice(0, 3)} />}
                    title={<span>{d.name}</span>}
                    detail={<span className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
                      <span>{d.conference}</span>
                      {d.is_advisor && <Word icon={ScrollText} colour={C.sky}>Faculty advisor</Word>}
                      {d.is_head && <Word icon={Crown} colour={C.goldDeep}>Head delegate</Word>}
                      {!d.is_advisor && !d.is_head && <span>Member</span>}
                      <span style={NUM}>{int(d.members)} members</span>
                    </span>}
                  />
                ))}
              </Section>

              <Section icon={Award} title="Awards" count={rec.awards.length} empty={rec.awards.length === 0 ? 'None' : undefined}>
                {rec.awards.map(w => (
                  <Row
                    key={w.id}
                    highlight={w.status === 'published'}
                    lead={<LogoWithBadge src={w.conference_logo} text={w.conference} size={38}
                      badge={w.country_name || w.country_code ? <CircleFlag code={w.country_code} country={w.country_name} size={16} ring={false} decorative /> : undefined} />}
                    title={<span>{w.label}</span>}
                    detail={<span className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
                      <span>{[w.conference, w.committee, w.country_name].filter(Boolean).join(' · ')}</span>
                      {w.status === 'published'
                        ? <Word icon={BadgeCheck} colour={C.forestLight}>Published</Word>
                        : <Word icon={Clock} colour={C.amber}>{roleLabel(w.status)}, not public</Word>}
                    </span>}
                    trail={w.points ? `${int(w.points)} pts` : undefined}
                  />
                ))}
              </Section>

              <Section icon={Target} title="Conference Picks" count={picks.length} empty={picks.length === 0 ? 'None picked at sign-up' : undefined}>
                {picks.map(k => {
                  const short = (k.acronym ?? '').trim() || k.full_name;
                  return (
                    <Row
                      key={k.id}
                      href={k.slug ? `/conferences/${k.slug}` : undefined}
                      lead={<LogoWithBadge src={null} text={short} size={38}
                        badge={k.country && getCountryByName(k.country) ? <CircleFlag country={k.country} size={16} ring={false} decorative /> : undefined} />}
                      title={<span>{short}</span>}
                      detail={[
                        k.kind === 'attended' ? 'Has been' : 'Wants to go',
                        k.typed ? 'Typed in, not on Gavelling' : null,
                        [k.city, k.country].filter(Boolean).join(', '),
                        k.applied ? 'Applied' : k.emailed_at && k.kind === 'want' ? `Told it opened ${fmtDate(k.emailed_at)}` : null,
                      ].filter(Boolean).join(' · ')}
                      trail={k.start_date ? dayLabel(k.start_date) : k.typed ? undefined : 'Dates to be decided'}
                    />
                  );
                })}
              </Section>

              <Section icon={ScrollText} title="MUN CV" count={rec.cv_entries.length} empty={rec.cv_entries.length === 0 ? 'No experience recorded' : undefined}>
                {rec.cv_entries.map(e => {
                  const awards = (e.awards ?? []).filter(a => a && a !== 'None');
                  const verified = e.source === 'gavelling_verified';
                  const title = e.conference_name || 'Untitled';
                  return (
                    <Row
                      key={e.id}
                      lead={<LogoWithBadge src={e.logo_url || e.conference_logo} text={title} size={38}
                        badge={e.allocation && getCountryByName(e.allocation) ? <CircleFlag country={e.allocation} size={16} ring={false} decorative /> : undefined} />}
                      title={<><span>{title}</span><VerifiedCheck verified={verified} showUnverified size={13} title={verified ? 'Verified by Gavelling' : 'Self-reported'} /></>}
                      detail={<span className="flex items-center gap-x-2.5 gap-y-0.5 flex-wrap">
                        <span>{[e.entry_type ? roleLabel(e.entry_type) : null, e.committee, e.allocation].filter(Boolean).join(' · ')}</span>
                        {awards.map(a => <Word key={a} icon={Award} colour={C.goldDeep}>{a}</Word>)}
                      </span>}
                      trail={e.event_date ? dayLabel(e.event_date) : fmtDate(e.created_at)}
                    />
                  );
                })}
              </Section>

              <Section icon={Wallet} title="Payments" empty={paid.length === 0 && rec.payments.recent.length === 0 ? 'No payment on record' : undefined}>
                {paid.length > 0 && (
                  <div className="mb-2 flex flex-col" style={{ gap: 6 }}>
                    {paid.map(x => (
                      <div key={x.currency} className="flex items-baseline gap-x-3 gap-y-0.5 flex-wrap" style={{ padding: '9px 12px', borderRadius: 12, background: TINT_FOREST, fontSize: 12.5, color: C.inkSoft }}>
                        <span><strong style={{ fontSize: 18, fontWeight: 900, color: C.ink, ...NUM }}>{money(x.stripe_cents, x.currency)}</strong> via Gavelling</span>
                        {(x.offline_cents ?? 0) > 0 && <span><strong style={{ color: C.ink, ...NUM }}>{money(x.offline_cents, x.currency)}</strong> recorded offline</span>}
                        {x.pending > 0 && <span style={NUM}>{int(x.pending)} pending</span>}
                      </div>
                    ))}
                  </div>
                )}
                {rec.payments.recent.map(py => (
                  <Row
                    key={py.id}
                    lead={<LogoDisc src={py.conference_logo} alt="" size={30} fallbackText={py.conference.slice(0, 3)} />}
                    title={<span style={{ fontSize: 13.5, ...NUM }}>{money(py.amount_cents, py.currency)}</span>}
                    detail={<>{py.conference} · {py.method === 'stripe' ? 'Card' : 'Offline'} · <span style={{ color: py.status === 'succeeded' ? C.forestLight : C.amber, fontWeight: 700 }}>{roleLabel(py.status)}</span></>}
                    trail={fmtDate(py.created_at)}
                  />
                ))}
              </Section>

              <Section icon={Mail} title="Emails We Sent" count={rec.emails.length} empty={rec.emails.length === 0 ? 'Nothing on record' : undefined}>
                {rec.emails.map(m => (
                  <div key={m.id} className="flex items-start gap-3 border-t first:border-t-0" style={{ padding: '9px 4px', borderColor: ROW_LINE, fontSize: 12.5 }}>
                    <span className="flex-1 [overflow-wrap:anywhere]" style={{ color: C.ink }}>{m.subject}</span>
                    <span style={{ fontWeight: 700, color: m.status === 'sent' ? C.forestLight : m.status === 'failed' ? RED : C.inkSoft }}>{roleLabel(m.status)}</span>
                    <span style={{ color: C.inkSoft, ...NUM }}>{fmtDate(m.sent_at ?? m.created_at)}</span>
                  </div>
                ))}
              </Section>

              {p.email && (
                <Section icon={Send} title={`Email ${name.split(' ')[0]}`}>
                  <div style={{ paddingBottom: 8 }}><EmailDraft to={p.email} name={name} /></div>
                </Section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Email draft (moved from UsersTab; still does not send) ──────────────────

/**
 * DRAFT ONLY: composes a message and hands it to the operator's own mail client
 * (mailto:) or clipboard. Nothing is queued and nothing is sent from the app.
 */
function EmailDraft({ to, name }: { to: string; name: string }) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [copied, setCopied] = useState<'subject' | 'body' | null>(null);
  const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const ready = !!(subject || body);
  const first = name.split(' ')[0] || 'there';

  async function copy(what: 'subject' | 'body') {
    try {
      await navigator.clipboard.writeText(what === 'subject' ? subject : body);
      setCopied(what);
      setTimeout(() => setCopied(c => (c === what ? null : c)), 1600);
    } catch { /* clipboard blocked: the fields are selectable anyway */ }
  }

  const field: React.CSSProperties = {
    width: '100%', borderRadius: 12, padding: '9px 12px', backgroundColor: '#FFFFFF',
    border: `1px solid ${C.parchment}`, color: C.ink, fontFamily: OUTFIT, fontSize: 13, outline: 'none',
  };
  return (
    <div>
      <p className="mb-2.5" style={{ fontSize: 11.5, color: C.inkSoft }}>
        To <strong style={{ color: C.ink }}>{to}</strong>. Opens in your mail app; nothing is sent from here.
      </p>
      <input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject" style={{ ...field, marginBottom: 8 }} />
      <textarea value={body} onChange={e => setBody(e.target.value)} placeholder={`Hi ${first},`} rows={5}
        style={{ ...field, lineHeight: 1.6, resize: 'vertical' }} />
      <div className="flex items-center gap-2 mt-2.5 flex-wrap">
        <a
          href={mailto}
          aria-disabled={!ready}
          className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2"
          style={{
            padding: '8px 15px', borderRadius: 999, border: `1px solid ${ready ? C.forest : C.parchment}`,
            background: ready ? C.forest : C.cream, color: ready ? C.gold : C.inkSoft,
            boxShadow: ready ? '0 4px 10px -2px rgba(27,56,40,0.4), inset 0 1px 0 rgba(255,255,255,0.14)' : 'none',
            fontSize: 12.5, fontWeight: 800, textDecoration: 'none', pointerEvents: ready ? 'auto' : 'none',
          }}
        >
          <ExternalLink size={14} strokeWidth={1.6} aria-hidden /> Open in mail app
        </a>
        {(['subject', 'body'] as const).map(what => (
          <button
            key={what}
            type="button"
            onClick={() => void copy(what)}
            className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2"
            style={{
              padding: '8px 13px', borderRadius: 999, border: 'none', background: C.cream,
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5), 0 1px 2px rgba(27,56,40,0.12), 0 3px 7px -2px rgba(27,56,40,0.17)',
              color: C.forest, fontSize: 12, fontWeight: 800, cursor: 'pointer',
            }}
          >
            {copied === what ? <Check size={14} strokeWidth={1.6} aria-hidden /> : <Copy size={14} strokeWidth={1.6} aria-hidden />}
            Copy {what}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── The dialog frame ────────────────────────────────────────────────────────

export default function UserDetailDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const closeRef = useRef<(() => void) | null>(null);

  useScrollLock(true);

  // Capture phase and consumed: this can sit on top of the conference pop-up,
  // whose own Escape handler skips an event that is already prevented.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      (closeRef.current ?? onClose)();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <Portal>
      <GrowDialog
        onClose={onClose}
        closeRef={closeRef}
        ariaLabel="Account"
        panelClassName="w-full max-w-5xl overflow-y-auto"
        panelStyle={{
          maxHeight: '90vh', backgroundColor: C.cream, borderRadius: 28, fontFamily: OUTFIT,
          border: HAIRLINE, boxShadow: '0 28px 70px rgba(27,56,40,0.32)',
        }}
        backdropStyle={{ background: 'rgba(16,28,20,0.5)' }}
      >
        {requestClose => <UserRecordView userId={userId} onClose={requestClose} />}
      </GrowDialog>
    </Portal>
  );
}
