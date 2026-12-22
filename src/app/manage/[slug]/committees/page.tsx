'use client';

import { CircleFlag } from '@/components/CircleFlag';
import { committeeLanguageFlag } from '@/lib/committeeLanguage';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, X, Copy, Check, Building2, CalendarClock, Clock, Trash2, ArrowDown, ArrowUp, ArrowUpDown, Send, LayoutGrid, LayoutList, UserRound, Languages } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/layout';
import { getAuthedClient } from '@/lib/supabase-auth';
import { useAuth } from '@/components/AuthProvider';
import {
  sendChairInvite,
  findChairInviteRoleConflict,
  fetchPendingChairInvites,
  resendChairInvite,
  revokeChairInvite,
  pendingInviteName,
  type PendingChairInvite,
} from '@/lib/chairInvites';
import { turnOnDefaultEmail } from '@/lib/emailEvents';
import { useDraftNotices, DraftNoticeList } from '@/components/DraftNotice';
import { notifyErr, notifyOk, clearErr, clearOk } from '@/lib/appNotify';
import { ConfirmModal, useConfirmModal } from '@/components/ConfirmModal';
import { DifficultyTile } from '@/components/DifficultyTile';
import { NEU, OUTFIT, NeuButton, NeuCard, NeuInset } from '@/components/neu';
import { GoldWord } from '@/components/BrandHeading';
import ProfileLink from '@/components/ProfileLink';
import Portal from '@/components/Portal';
import { ChairCodeChip, loadOpenDaisChairCodes } from './ChairCodeChip';
import CrisisEnableButton from '@/app/crisis/components/manage/CrisisEnableButton';
import { ChairTitleChips } from '@/components/conferences/ChairTitlePicker';
import { chairTitleLabel, type ChairTitle } from '@/lib/chairTitles';
import { friendlyError, UserFacingError } from '@/lib/friendlyError';
import {
  CommitteeEditorModal,
  MonogramMedallion,
  medallionTone,
  ModalOverlay,
  sessionCommitteeClient,
} from '@/components/CommitteeEditorModal';

// ── Types ─────────────────────────────────────────────────────────────────────

interface DisplayChair {
  name: string;
  avatar_url: string | null;
  /** The account behind an entry (sync_display_chairs, 26 Nov 2026). Absent on a chair typed in by name. */
  user_id?: string | null;
  /** Display-only title from the trigger (src/lib/chairTitles.ts); absent on old rows. */
  title?: string | null;
}

interface CommitteeRow {
  id: string;
  name: string;
  abbreviation: string | null;
  topics: string[] | null;
  difficulty: string;
  committee_type: string;
  total_slots: number;
  delegation_size: number;
  session_code: string | null;
  session_id: string | null;
  pp_submissions_enabled: boolean;
  position_paper_deadline: string | null;
  notification_email: string | null;
  logo_url: string | null;
  chair_user_ids: string[] | null;
  display_chairs: DisplayChair[] | null;
  /** The working language, a display name; null = not set (src/lib/committeeLanguage.ts). */
  working_language: string | null;
}

interface Committee extends CommitteeRow {
  slotCount: number;
}

// Accepted chair applicant (AddChairModal list), same shape the assignment page reads.
interface ChairApplicant {
  id: string;
  user_id: string;
  status: string;
  assigned_committee_id: string | null;
  profiles: { id: string; display_name: string; email: string; avatar_url: string | null } | null;
}

// ── Design constants ──────────────────────────────────────────────────────────

const DIFF_ORDER: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2, expert: 3 };
// Type sort: MUN, Custom (parliamentary; legacy 'specialised' rows read as
// Custom), Crisis last.
const TYPE_RANK: Record<string, number> = { 'general-assembly': 0, specialised: 2, custom: 2, crisis: 3 };

const ROMAN = ['I', 'II', 'III'];

const EASE = 'cubic-bezier(0.22,1,0.36,1)';

function SortButton({ label, dir, onClick }: { label: string; dir: 'asc' | 'desc' | null; onClick: () => void }) {
  const active = dir !== null;
  return (
    <button
      onClick={onClick}
      className="gv-lift flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[11.5px] font-bold focus:outline-none"
      style={{
        backgroundColor: active ? '#1B3828' : 'rgba(237,231,216,0.5)',
        color: active ? '#EED98A' : '#6B5F52',
        border: active ? '1px solid #1B3828' : '1px solid rgba(221,212,192,0.9)',
        fontFamily: "var(--font-brand), sans-serif",
        whiteSpace: 'nowrap',
        cursor: 'pointer',
      }}
    >
      {label}
      {dir === 'asc' ? (
        <ArrowDown size={12} strokeWidth={2.4} />
      ) : dir === 'desc' ? (
        <ArrowUp size={12} strokeWidth={2.4} />
      ) : (
        <ArrowUpDown size={12} strokeWidth={2} style={{ opacity: 0.5 }} />
      )}
    </button>
  );
}

// DifficultyTile (the level marker on each card) lives in
// src/components/DifficultyTile.tsx, shared with the public conference page.
// See the card call site below for the height budget it costs here.

// Segmented cards / list view switch — an inset track holding two pill options,
// the active one lifting on the neu surface (concentric radii, soft shadows).
function ViewToggle({ value, onChange }: { value: 'cards' | 'list'; onChange: (v: 'cards' | 'list') => void }) {
  const opts: { key: 'cards' | 'list'; label: string; Icon: typeof LayoutGrid }[] = [
    { key: 'cards', label: 'Cards', Icon: LayoutGrid },
    { key: 'list', label: 'List', Icon: LayoutList },
  ];
  return (
    <div
      className="inline-flex items-center gap-1 flex-shrink-0"
      style={{ padding: 4, borderRadius: 9999, backgroundColor: NEU.base, boxShadow: NEU.inSm }}
    >
      {opts.map(({ key, label, Icon }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            className="inline-flex items-center gap-1.5 focus:outline-none"
            style={{
              padding: '0 18px',
              minHeight: 40,
              borderRadius: 9999,
              border: 'none',
              cursor: 'pointer',
              fontFamily: OUTFIT,
              fontSize: 14,
              fontWeight: 800,
              backgroundColor: active ? NEU.surface : 'transparent',
              color: active ? NEU.forest : NEU.inkSoft,
              boxShadow: active ? NEU.outSm : 'none',
              transition: `color 200ms ${EASE}, box-shadow 200ms ${EASE}`,
            }}
          >
            <Icon size={16} strokeWidth={2.4} />
            {label}
          </button>
        );
      })}
    </div>
  );
}

// ── Session release (gone) ───────────────────────────────────────────────────
// There is no organiser release date any more (owner, 23 Oct 2026): chairs see
// their room code from a week before the conference, delegates and advisors
// from its first day, and the chair emails go out a week and a day before
// (`queue_chair_session_reminders`). The release pickers, Send buttons and
// their handlers that sat here, unreachable since the release settings were
// removed on 12 Oct 2026, are deleted.

// ── The dais, as a row of faces ──────────────────────────────────────────────
//
// WHAT THIS REPLACED, AND WHY.
//
// The dais used to collapse to an overlapping stack of faces plus a count
// ("2 CHAIRS"), with every name, the remove control and Add chair hidden
// behind a click. That made the card shorter, but it also made the one fact an
// organiser scans a committee grid FOR — who is chairing this, and is anyone
// still only invited — the one fact the card would not say.
//
// It is now the faces side by side, each with its name beneath, pending
// invitees among them, and a "+" circle to add another. Per-face actions
// (remove a chair; resend or withdraw an invite) live in a small popover the
// face opens, which is also how the old hover-only X became reachable on a
// touch device.
//
// The popover is portaled at fixed viewport coordinates and flips upward near
// the bottom edge, per the house rule on popovers never being clipped.

// A dais entry as the row renders it: a seated chair, or an invitation nobody
// has accepted yet. Pending entries are ORGANISER-ONLY — they exist as
// conference_chair_invites rows and never reach display_chairs, which is what
// the public conference page prints.
type DaisMember =
  | { kind: 'chair'; key: string; name: string; avatarUrl: string | null; userId: string | null; index: number; title: string | null; typed: boolean }
  | { kind: 'invite'; key: string; name: string; avatarUrl: string | null; invite: PendingChairInvite; title: string | null };

/** Merges the seated dais and this committee's pending invites into one
 *  ordered row. `linkable` is the usual index-alignment guard: display_chairs
 *  and chair_user_ids are separate arrays correlated only by position. */
function buildDaisMembers(
  chairs: DisplayChair[],
  chairIds: string[],
  linkable: boolean,
  invites: PendingChairInvite[],
): DaisMember[] {
  const seated: DaisMember[] = chairs.map((ch, i) => ({
    kind: 'chair',
    key: `chair-${i}-${ch.name}`,
    name: ch.name,
    avatarUrl: ch.avatar_url,
    userId: ch.user_id ?? (linkable && i < chairIds.length ? chairIds[i] : null),
    index: i,
    title: chairTitleLabel(ch.title),
    // Past the account chairs: a chair typed in by name (no account, nothing to remove from chair_user_ids).
    typed: !ch.user_id && i >= chairIds.length,
  }));
  const pending: DaisMember[] = invites.map(inv => ({
    kind: 'invite',
    key: `invite-${inv.id}`,
    name: pendingInviteName(inv),
    avatarUrl: inv.profiles?.avatar_url ?? null,
    invite: inv,
    title: chairTitleLabel(inv.title),
  }));
  return [...seated, ...pending];
}

// One face. A pending invitee wears a dashed gold ring, a clock badge and a
// gold name, so "invited but not here yet" is readable without opening
// anything.
function DaisAvatar({ member, size }: { member: DaisMember; size: number }) {
  const pending = member.kind === 'invite';
  const inner = member.avatarUrl ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={member.avatarUrl}
      alt=""
      style={{
        width: size, height: size, borderRadius: 9999, objectFit: 'cover',
        backgroundColor: '#EDE7D8', display: 'block',
        // Pure black at 10%, never a tinted neutral — a tinted outline picks
        // up the ivory behind it and reads as dirt on the avatar's edge.
        outline: '1px solid rgba(0,0,0,0.1)', outlineOffset: -1,
        opacity: pending ? 0.62 : 1,
      }}
    />
  ) : (
    <span
      className="flex items-center justify-center"
      style={{
        width: size, height: size, borderRadius: 9999,
        backgroundColor: pending ? 'rgba(27,56,40,0.10)' : '#1B3828',
        color: pending ? '#7A5A10' : '#EED98A',
        fontSize: size * 0.38, fontWeight: 700, fontFamily: OUTFIT,
      }}
    >
      {member.name.charAt(0).toUpperCase()}
    </span>
  );
  return (
    <span className="relative inline-block" style={{ lineHeight: 0 }}>
      {inner}
      {pending && (
        <>
          <span
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{ borderRadius: 9999, border: '1.5px dashed #B6871F' }}
          />
          <span
            aria-hidden
            className="absolute flex items-center justify-center"
            style={{
              right: -3, bottom: -3, width: 13, height: 13, borderRadius: 9999,
              backgroundColor: '#7A5A10', color: '#FAF8F3',
              boxShadow: '0 0 0 1.5px #F0EBDD',
            }}
          >
            <Clock size={8} strokeWidth={3} />
          </span>
        </>
      )}
    </span>
  );
}

interface DaisRowProps {
  members: DaisMember[];
  /** Face diameter. 36 on the card (names beneath), 33 in the list row. */
  size: number;
  showNames: boolean;
  onAdd: () => void;
  onRemoveChair: (index: number, name: string) => void;
  onResendInvite: (invite: PendingChairInvite) => void;
  onRevokeInvite: (invite: PendingChairInvite) => void;
}

function DaisRow({ members, size, showNames, onAdd, onRemoveChair, onResendInvite, onRevokeInvite }: DaisRowProps) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const popRef = useRef<HTMLDivElement | null>(null);
  // The measured position carries the key it was measured for, so a stale
  // position from the previously open face can never paint under the new one
  // for a frame (and so closing needs no setState of its own inside an effect).
  const [pos, setPos] = useState<{ key: string; top: number; left: number } | null>(null);

  const open = members.find(m => m.key === openKey) ?? null;
  const placed = pos && pos.key === openKey ? pos : null;

  // AT MOST THREE FACES (owner, 23 Sep 2026: "with more chairs the tab just
  // gets taller; just have the most important chairs displayed and the rest
  // as +N"). Three or fewer: all of them. Four or more: the first two (the
  // seated dais comes first, in chair_user_ids order, then invites) and a
  // plain "+N" in the third slot, so the row keeps the width and the ONE-line
  // height it was budgeted for below. Hover or focus on "+N" lists everyone;
  // a name there opens that person's usual actions, anchored on the "+N".
  const MAX_FACES = 3;
  const overflowing = members.length > MAX_FACES;
  const shown = overflowing ? members.slice(0, MAX_FACES - 1) : members;
  const hiddenCount = members.length - shown.length;
  const [moreOpen, setMoreOpen] = useState(false);
  const moreCloseTimer = useRef<number | null>(null);
  const morePopRef = useRef<HTMLDivElement | null>(null);
  const [morePos, setMorePos] = useState<{ top: number; left: number } | null>(null);
  const showMore = () => {
    if (moreCloseTimer.current) { window.clearTimeout(moreCloseTimer.current); moreCloseTimer.current = null; }
    const b = btnRefs.current['__more'];
    if (b) {
      const r = b.getBoundingClientRect();
      const W = 220;
      const H = Math.min(260, 40 + members.length * 32);
      const below = window.innerHeight - r.bottom - 10;
      const up = below < H && r.top - 10 > below;
      setMorePos({
        top: up ? Math.max(8, r.top - 8 - H) : r.bottom + 8,
        left: Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8)),
      });
    }
    setMoreOpen(true);
  };
  const hideMoreSoon = () => {
    if (moreCloseTimer.current) window.clearTimeout(moreCloseTimer.current);
    moreCloseTimer.current = window.setTimeout(() => setMoreOpen(false), 160);
  };
  useEffect(() => () => { if (moreCloseTimer.current) window.clearTimeout(moreCloseTimer.current); }, []);
  useEffect(() => {
    if (!moreOpen) return;
    const onScroll = () => setMoreOpen(false);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMoreOpen(false); };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('scroll', onScroll, true); window.removeEventListener('keydown', onKey); };
  }, [moreOpen]);

  const place = useCallback(() => {
    if (!openKey) return;
    // A hidden member has no face of its own: its popover anchors on "+N".
    const b = btnRefs.current[openKey] ?? btnRefs.current['__more'];
    if (!b) return;
    const r = b.getBoundingClientRect();
    const W = 216;
    // Height of the tallest popover we render (header + two action rows).
    const H = 152;
    const below = window.innerHeight - r.bottom - 10;
    const up = below < H && r.top - 10 > below;
    setPos({
      key: openKey,
      top: up ? Math.max(8, r.top - 8 - H) : r.bottom + 8,
      left: Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8)),
    });
  }, [openKey]);

  useEffect(() => {
    if (!openKey) return;
    place();
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if ((btnRefs.current[openKey] ?? btnRefs.current['__more'])?.contains(t) || popRef.current?.contains(t)) return;
      setOpenKey(null);
    };
    const onScroll = () => setOpenKey(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenKey(null); };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [openKey, place]);

  // SLOT WIDTH IS LOAD-BEARING. The narrowest card this grid produces is 242px
  // (five across at 1440), so 214px of content. Three chairs plus the "+" must
  // fit on ONE line there — at size 36 they need 3×50 + 42 + 3×4 of gap = 204,
  // which leaves 10px of slack in the 214 (it was 196 at size 34, so 36 is the
  // last step this budget affords: 38 would want 3×52 + 44 + 12 = 212 and any
  // more overflows). A wrapped second row costs the card another ~72px and the
  // grid is items-stretch, so one wrapping card drags its whole row taller.
  // Four or more chairs do wrap, which is correct: that is a genuinely bigger
  // dais.
  //
  // At 50px a name still has to clamp to two lines and break mid-word rather
  // than be cut to a few useless characters; the full name is on the button's
  // title/aria and in the popover header. The "+" needs no name slot, so it
  // gets a narrower one.
  const slot = showNames ? Math.max(size + 14, 48) : size;
  const addSlot = showNames ? size + 6 : size;

  const actionStyle: React.CSSProperties = {
    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
    padding: '7px 9px', borderRadius: 10, border: 'none', backgroundColor: 'transparent',
    fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, letterSpacing: '0.02em',
    cursor: 'pointer', textAlign: 'left',
  };

  return (
    <>
      <div className={`flex flex-wrap items-start ${showNames ? 'justify-center gap-x-1 gap-y-2' : 'gap-1.5'}`}>
        {shown.map(m => {
          const who = m.title ? `${m.name} (${m.title})` : m.name;
          const label = m.kind === 'invite'
            ? `${who}, invite pending. Open to resend or remove.`
            : `${who}, open to view or remove.`;
          return (
            <button
              key={m.key}
              ref={el => { btnRefs.current[m.key] = el; }}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={openKey === m.key}
              title={label}
              aria-label={label}
              onClick={() => setOpenKey(k => (k === m.key ? null : m.key))}
              className="flex flex-col items-center focus:outline-none active:scale-[0.94]"
              style={{
                width: showNames ? slot : undefined,
                padding: 0, border: 'none', background: 'none', cursor: 'pointer',
                transitionProperty: 'scale', transitionDuration: '200ms', transitionTimingFunction: EASE,
              }}
            >
              <DaisAvatar member={m} size={size} />
              {showNames && (
                <span
                  style={{
                    marginTop: 4, fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 700,
                    lineHeight: '12px', minHeight: m.title ? 12 : 24, width: '100%', textAlign: 'center',
                    color: m.kind === 'invite' ? '#7A5A10' : '#4A3F33',
                    // Never cut a name (CLAUDE.md §8): it wraps inside its
                    // slot, breaking mid-word when it must. A long name makes
                    // this card a line taller rather than losing letters.
                    overflowWrap: 'anywhere',
                  }}
                >
                  {m.name}
                </span>
              )}
              {showNames && m.title && (
                <span style={{ fontFamily: OUTFIT, fontSize: 9, fontWeight: 600, lineHeight: '12px', minHeight: 12, width: '100%', textAlign: 'center', color: '#6B5F52', overflowWrap: 'anywhere' }}>
                  {m.title}
                </span>
              )}
            </button>
          );
        })}

        {/* "+N": the rest of the dais, listed on hover or focus. Plain type,
            no pill (CLAUDE.md §8), in the same slot a face takes. */}
        {overflowing && (
          <button
            ref={el => { btnRefs.current['__more'] = el; }}
            type="button"
            aria-haspopup="true"
            aria-expanded={moreOpen}
            aria-label={`${hiddenCount} more on this dais. Show everyone.`}
            onMouseEnter={showMore}
            onMouseLeave={hideMoreSoon}
            onFocus={showMore}
            onBlur={hideMoreSoon}
            onClick={() => (moreOpen ? setMoreOpen(false) : showMore())}
            className="flex flex-col items-center focus:outline-none focus-visible:[&>span:first-child]:shadow-[0_0_0_2px_#1B3828]"
            style={{ width: showNames ? slot : undefined, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}
          >
            <span
              className="flex items-center justify-center tabular-nums"
              style={{ width: size, height: size, borderRadius: 9999, fontFamily: OUTFIT, fontSize: Math.round(size * 0.36), fontWeight: 800, color: '#1B3828', backgroundColor: 'rgba(27,56,40,0.06)' }}
            >
              +{hiddenCount}
            </span>
            {showNames && (
              <span style={{ marginTop: 4, fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 700, lineHeight: '12px', minHeight: 24, width: '100%', textAlign: 'center', color: '#4A3F33' }}>
                more
              </span>
            )}
          </button>
        )}

        {/* Add another chair — the "+" in a circle that closes the row. */}
        <button
          type="button"
          onClick={onAdd}
          title="Add a chair to this dais"
          aria-label="Add a chair to this dais"
          className="flex flex-col items-center focus:outline-none active:scale-[0.94]"
          style={{
            width: showNames ? addSlot : undefined,
            padding: 0, border: 'none', background: 'none', cursor: 'pointer',
            transitionProperty: 'scale', transitionDuration: '200ms', transitionTimingFunction: EASE,
          }}
        >
          <span
            className="flex items-center justify-center"
            style={{
              width: size, height: size, borderRadius: 9999,
              border: '1.5px dashed rgba(27,56,40,0.4)',
              color: '#1B3828', backgroundColor: 'rgba(27,56,40,0.04)',
              transitionProperty: 'background-color, color', transitionDuration: '200ms', transitionTimingFunction: EASE,
            }}
            onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = '#1B3828'; el.style.color = '#EED98A'; }}
            onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'rgba(27,56,40,0.04)'; el.style.color = '#1B3828'; }}
          >
            <Plus size={Math.round(size * 0.46)} strokeWidth={2.2} />
          </span>
          {showNames && (
            <span
              style={{
                marginTop: 4, fontFamily: OUTFIT, fontSize: 10, fontWeight: 800,
                lineHeight: '12px', minHeight: 24,
                width: '100%', textAlign: 'center', color: '#6B5F52',
              }}
            >
              Add
            </span>
          )}
        </button>
      </div>

      {moreOpen && morePos && (
        <Portal>
          <div
            ref={morePopRef}
            role="menu"
            aria-label="Everyone on this dais"
            onMouseEnter={showMore}
            onMouseLeave={hideMoreSoon}
            style={{
              position: 'fixed', top: morePos.top, left: morePos.left, width: 220, zIndex: 60,
              maxHeight: 260, overflowY: 'auto',
              backgroundColor: '#FAF8F3', borderRadius: 14,
              border: '1px solid rgba(27,56,40,0.12)',
              boxShadow: '0 12px 30px rgba(27,56,40,0.18)',
              padding: 6, fontFamily: OUTFIT,
            }}
          >
            <p style={{ margin: 0, padding: '4px 8px 6px', fontSize: 9.5, fontWeight: 800, letterSpacing: '0.12em', color: '#6B5F52' }}>
              THE DAIS · {members.length}
            </p>
            {members.map(m => (
              <button
                key={m.key}
                type="button"
                role="menuitem"
                onClick={() => { setMoreOpen(false); setOpenKey(m.key); }}
                onFocus={showMore}
                onBlur={hideMoreSoon}
                className="flex w-full items-center gap-2 rounded-[9px] px-2 py-1 text-left focus:outline-none focus-visible:bg-[#1B3828]/[0.07] hover:bg-[#1B3828]/[0.06]"
                style={{ border: 'none', background: undefined, cursor: 'pointer' }}
              >
                <DaisAvatar member={m} size={22} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]" style={{ fontSize: 12, fontWeight: 700, color: m.kind === 'invite' ? '#7A5A10' : '#1C1410' }}>
                  {m.name}
                  {m.title && <span style={{ fontWeight: 500, color: '#6B5F52' }}> · {m.title}</span>}
                </span>
                {m.kind === 'invite' && <Clock size={11} strokeWidth={2.4} aria-label="Invite pending" style={{ color: '#7A5A10', flexShrink: 0 }} />}
              </button>
            ))}
          </div>
        </Portal>
      )}

      {open && placed && (
        <Portal>
          <div
            ref={popRef}
            role="dialog"
            aria-label={open.name}
            style={{
              position: 'fixed', top: placed.top, left: placed.left, width: 216, zIndex: 60,
              backgroundColor: '#FAF8F3', borderRadius: 16,
              border: '1px solid rgba(221,212,192,0.95)',
              boxShadow: '0 14px 34px rgba(27,56,40,0.20)',
              padding: '10px 10px 8px', fontFamily: OUTFIT,
            }}
          >
            <div className="flex items-center gap-2.5" style={{ padding: '0 2px 8px' }}>
              <DaisAvatar member={open} size={30} />
              <span className="min-w-0 flex-1">
                <span style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#1C1410', overflowWrap: 'anywhere' }}>
                  {open.name}
                </span>
                <span style={{ display: 'block', fontSize: 9, fontWeight: 800, letterSpacing: '0.12em', color: open.kind === 'invite' ? '#7A5A10' : '#6B5F52', marginTop: 1 }}>
                  {open.title ? `${open.title.toUpperCase()} · ` : ''}{open.kind === 'invite' ? 'INVITE PENDING' : 'ON THE DAIS'}
                </span>
              </span>
            </div>

            <div style={{ borderTop: '1px solid #EDE7D8', paddingTop: 6 }}>
              {open.kind === 'invite' ? (
                <>
                  <button
                    type="button"
                    onClick={() => { setOpenKey(null); onResendInvite(open.invite); }}
                    style={{ ...actionStyle, color: '#1B3828' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.07)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                  >
                    <Send size={13} strokeWidth={2.2} />
                    Resend invite
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOpenKey(null); onRevokeInvite(open.invite); }}
                    style={{ ...actionStyle, color: '#8B2020' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(139,32,32,0.08)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                  >
                    <X size={13} strokeWidth={2.6} />
                    Remove
                  </button>
                  <p style={{ margin: '2px 4px 0', fontSize: 10, color: '#9A8A78', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                    {open.invite.email}
                  </p>
                </>
              ) : (
                <>
                  {open.userId ? (
                    <ProfileLink userId={open.userId} name={open.name} className="block">
                      <span
                        style={{ ...actionStyle, color: '#1B3828' }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.07)'; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                      >
                        <UserRound size={13} strokeWidth={2.2} />
                        View MUN CV
                      </span>
                    </ProfileLink>
                  ) : (
                    <p style={{ margin: '2px 4px 6px', fontSize: 10, color: '#9A8A78', lineHeight: 1.4 }}>
                      Not linked to a Gavelling account.
                    </p>
                  )}
                  {!open.typed && (
                  <button
                    type="button"
                    onClick={() => { setOpenKey(null); onRemoveChair(open.index, open.name); }}
                    style={{ ...actionStyle, color: '#8B2020' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(139,32,32,0.08)'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                  >
                    <X size={13} strokeWidth={2.6} />
                    Remove from dais
                  </button>
                  )}
                </>
              )}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}

// ── AddChairModal, assign an accepted chair applicant, or invite by email ────

function AddChairModal({ conferenceId, committee, committees, onClose, onDone, onInvited, onAssign }: {
  conferenceId: string;
  committee: Committee;
  committees: Committee[];
  onClose: () => void;
  onDone: () => void;
  onInvited: (name: string) => void;
  // Optimistic path, the parent patches its list, closes this modal, and
  // persists in the background (AGENTS.md Rule 5).
  onAssign: (app: ChairApplicant) => void;
}) {
  const { session } = useAuth();
  const { confirm, modal: confirmModal } = useConfirmModal();
  const [applicants, setApplicants] = useState<ChairApplicant[] | null>(null);
  const [email, setEmail] = useState('');
  const [inviteTitle, setInviteTitle] = useState<ChairTitle | null>(null);
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState('');
  // Its own component, its own useAuth() — so its own stable token. See the
  // note on loadCommittees: depending on the session OBJECT re-runs this on
  // every token refresh and around tab focus.
  const accessToken = session?.access_token;

  useEffect(() => {
    if (!accessToken) return;
    let cancelled = false;
    (async () => {
      const supabase = getAuthedClient(accessToken);
      const { data } = await supabase
        .from('applications')
        .select('id, user_id, status, assigned_committee_id, profiles (id, display_name, email, avatar_url)')
        .eq('conference_id', conferenceId)
        .eq('role', 'chair')
        .in('status', ['accepted', 'assigned']);
      if (!cancelled) setApplicants((data ?? []) as unknown as ChairApplicant[]);
    })();
    return () => { cancelled = true; };
  }, [accessToken, conferenceId]);

  const currentIds = new Set(committee.chair_user_ids ?? []);
  const visible = (applicants ?? [])
    .filter(a => !currentIds.has(a.user_id))
    .sort((a, b) => {
      // Accepted chairs not seated anywhere first (status 'accepted', Team 14 Nov 2026), then unassigned.
      const na = a.status === 'accepted' ? 0 : 1;
      const nb = b.status === 'accepted' ? 0 : 1;
      if (na !== nb) return na - nb;
      const ua = a.assigned_committee_id ? 1 : 0;
      const ub = b.assigned_committee_id ? 1 : 0;
      if (ua !== ub) return ua - ub; // unassigned first
      return (a.profiles?.display_name ?? '').localeCompare(b.profiles?.display_name ?? '');
    });

  async function handleInvite() {
    const em = email.trim();
    if (!em || !session) return;
    setInviting(true); setError('');
    const supabase = getAuthedClient(session.access_token);

    async function doSend() {
      const result = await sendChairInvite(supabase, {
        conferenceId,
        committeeId: committee.id,
        committeeName: committee.name,
        email: em,
        title: inviteTitle,
      });
      if (!result.ok) {
        setError(result.error ?? 'Could not invite that chair.');
        return;
      }
      onInvited(result.invitedName ?? em);
      setEmail('');
      onDone();
    }

    // Two-roles warning: this email already holds an active application in
    // another role, confirm before giving them a second one. The confirm
    // dialog's own loading state (onConfirm) is the busy-state guard on
    // PROCEED here, so the outer `inviting` flag can drop immediately.
    const conflict = await findChairInviteRoleConflict(supabase, conferenceId, em);
    if (conflict) {
      setInviting(false);
      await confirm({
        title: 'This Person Already Holds a Role',
        body: `${conflict.displayName} already has an active ${conflict.role.replace(/-/g, ' ')} application at this conference. Accepting this chair invite will give them two roles.`,
        confirmLabel: 'Proceed',
        cancelLabel: 'Cancel',
        onConfirm: doSend,
      });
      return;
    }

    await doSend();
    setInviting(false);
  }

  return (
    <ModalOverlay onClose={onClose}>
      <div className="rounded-2xl p-6" style={{ backgroundColor: '#FAF8F3', border: '1px solid #DDD4C0', width: 460, maxWidth: 'calc(100vw - 32px)', maxHeight: '80dvh', overflowY: 'auto' }}>
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <p style={{ margin: 0, fontFamily: "var(--font-brand), sans-serif", fontSize: '9px', fontWeight: 700, letterSpacing: '0.16em', color: '#B6871F' }}>
              ADD CHAIR
            </p>
            <p className="font-bold text-[15px] mt-0.5" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
              {committee.name}
            </p>
          </div>
          <button onClick={onClose} className="focus:outline-none flex-shrink-0" style={{ color: '#9A8A78' }}><X size={18} /></button>
        </div>

        {/* Accepted chair applicants */}
        <p style={{ margin: '0 0 8px 0', fontFamily: "var(--font-brand), sans-serif", fontSize: '10px', fontWeight: 700, letterSpacing: '0.12em', color: '#6B5F52' }}>
          ACCEPTED CHAIR APPLICANTS
        </p>
        {applicants === null ? (
          <div className="flex justify-center py-6">
            <div className="w-5 h-5 rounded-full border-2 animate-spin" style={{ borderColor: '#1B3828', borderTopColor: 'transparent' }} />
          </div>
        ) : visible.length === 0 ? (
          <p className="text-xs py-3 text-center rounded-xl" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif", border: '1px dashed #DDD4C0', backgroundColor: 'rgba(237,231,216,0.3)' }}>
            No accepted chair applicants available.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {visible.map(app => {
              const name = app.profiles?.display_name ?? 'Unknown';
              const assignedTo = app.assigned_committee_id
                ? committees.find(cc => cc.id === app.assigned_committee_id)
                : null;
              return (
                <div key={app.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ border: '1px solid #EDE7D8', backgroundColor: 'rgba(237,231,216,0.3)' }}>
                  {/* Avatar + name link to this applicant's public MUN CV. The row is a
                      plain div and ASSIGN is a sibling button, so no nesting concerns.
                      An invited-but-unclaimed applicant has no user_id — ProfileLink
                      then renders the children bare. */}
                  <ProfileLink userId={app.user_id} name={name} className="flex items-center gap-3 min-w-0 flex-1">
                    {app.profiles?.avatar_url ? (
                      <img
                        src={app.profiles.avatar_url}
                        alt={name}
                        style={{ width: 30, height: 30, borderRadius: '9999px', objectFit: 'cover', backgroundColor: '#EDE7D8', flexShrink: 0 }}
                      />
                    ) : (
                      <span
                        className="flex items-center justify-center flex-shrink-0"
                        style={{ width: 30, height: 30, borderRadius: '9999px', backgroundColor: '#1B3828', color: '#EED98A', fontSize: 12, fontWeight: 700, fontFamily: "var(--font-brand), sans-serif" }}
                      >
                        {name.charAt(0)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold [overflow-wrap:anywhere]" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>{name}</p>
                      <p className="text-[11px] [overflow-wrap:anywhere]" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>{app.profiles?.email ?? ''}</p>
                      {app.status === 'accepted' && (
                        <p className="text-[11px] font-bold" style={{ color: '#9A6B2F', fontFamily: "var(--font-brand), sans-serif", margin: 0 }}>Needs a committee</p>
                      )}
                    </div>
                  </ProfileLink>
                  {app.assigned_committee_id && (
                    <span
                      className="flex-shrink-0 [overflow-wrap:anywhere]"
                      style={{ fontSize: '11px', fontWeight: 700, fontFamily: "var(--font-brand), sans-serif", color: '#7A5A10', maxWidth: 110, textAlign: 'right' }}
                    >
                      {assignedTo ? `On ${assignedTo.abbreviation ?? assignedTo.name}` : 'Assigned'}
                    </span>
                  )}
                  <button
                    onClick={() => onAssign(app)}
                    className="gv-lift rounded-lg py-1.5 px-3 font-bold text-[11.5px] focus:outline-none flex-shrink-0"
                    style={{
                      backgroundColor: '#1B3828',
                      color: '#EED98A',
                      fontFamily: "var(--font-brand), sans-serif", cursor: 'pointer',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
                  >
                    Assign
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Invite by email */}
        <div className="mt-5 pt-5" style={{ borderTop: '1px solid #EDE7D8' }}>
          <p style={{ margin: '0 0 8px 0', fontFamily: "var(--font-brand), sans-serif", fontSize: '10px', fontWeight: 700, letterSpacing: '0.12em', color: '#6B5F52' }}>
            INVITE BY EMAIL
          </p>
          <div className="flex gap-2">
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleInvite(); } }}
              placeholder="chair@example.com"
              style={{
                flex: 1, border: '1px solid #DDD4C0', borderRadius: 8, padding: '8px 12px',
                fontSize: 13, color: '#1C1410', backgroundColor: '#FAF8F3', outline: 'none',
                fontFamily: "var(--font-brand), sans-serif",
              }}
            />
            <button
              onClick={handleInvite}
              disabled={inviting || !email.trim()}
              className="gv-lift rounded-lg px-4 font-bold text-[12px] focus:outline-none"
              style={{
                backgroundColor: inviting || !email.trim() ? '#DDD4C0' : '#1B3828',
                color: inviting || !email.trim() ? '#9A8A78' : '#EED98A',
                fontFamily: "var(--font-brand), sans-serif", cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {inviting ? 'Inviting…' : 'Invite'}
            </button>
          </div>
          <p className="text-[11px] mt-3 mb-1.5" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif", fontWeight: 600 }}>
            Title on the dais <span style={{ fontWeight: 400, color: '#9A8A78' }}>(optional, display only)</span>
          </p>
          <ChairTitleChips value={inviteTitle} onChange={setInviteTitle} disabled={inviting} />
          <p className="text-[11px] mt-2" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.45 }}>
            We&apos;ll email them an invite. If they don&apos;t have a Gavelling account yet, they can make one from the email. They join this dais when they accept.
          </p>
          {error && <p className="text-xs mt-2" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif" }}>{error}</p>}
        </div>
      </div>
      {confirmModal}
    </ModalOverlay>
  );
}

// ── CommitteesPage ────────────────────────────────────────────────────────────


export default function CommitteesPage() {
  const { conference } = useManage();
  const { session } = useAuth();
  /** The stable half of `session`. AuthProvider replaces the session OBJECT on
   *  every auth event (token refresh, tab focus), so any loader that depends on
   *  `session` refetches on each of those; the token is a string and only
   *  changes when it really changes. Use this in loader deps, and keep using
   *  `session` for anything that needs the rest of it. */
  const accessToken = session?.access_token;
  const [committees, setCommittees] = useState<Committee[]>([]);
  // Accepted chairs not seated anywhere yet (status 'accepted'; Team, 14 Nov
  // 2026): one line above the list. Re-read whenever the committees change.
  const [unseatedChairs, setUnseatedChairs] = useState(0);
  const unseatedConfId = conference?.id ?? null;
  useEffect(() => {
    if (!unseatedConfId || !accessToken) return;
    let cancelled = false;
    void (async () => {
      const { count, error } = await getAuthedClient(accessToken)
        .from('applications').select('id', { count: 'exact', head: true })
        .eq('conference_id', unseatedConfId).eq('role', 'chair').eq('status', 'accepted');
      if (!cancelled && !error) setUnseatedChairs(count ?? 0);
    })();
    return () => { cancelled = true; };
  }, [unseatedConfId, accessToken, committees]);
  // Chairs who have been invited but have not accepted. Kept in its own piece
  // of state rather than folded into `committees`, because it comes from a
  // different table (conference_chair_invites) that the DB trigger behind
  // display_chairs knows nothing about — and must, deliberately, keep knowing
  // nothing about: display_chairs is what the PUBLIC page prints.
  const [chairInvites, setChairInvites] = useState<PendingChairInvite[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editTarget, setEditTarget] = useState<Committee | null>(null);
  const [addChairTarget, setAddChairTarget] = useState<Committee | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  // Chair codes keyed by committee id, present ONLY for an open dais (ChairCodeChip.tsx).
  const [openDaisCodes, setOpenDaisCodes] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<CommitteeRow | null>(null);
  // Deleting a crisis committee: what happens to its crisis, one line in the confirm (docs/crisis/sql/074). No line when the
  // committee has no crisis or the read fails.
  const [crisisFate, setCrisisFate] = useState<{ id: string; line: string } | null>(null);
  useEffect(() => {
    if (!deleteTarget || deleteTarget.committee_type !== 'crisis' || !accessToken) return;
    const id = deleteTarget.id;
    let cancelled = false;
    void (async () => {
      const supabase = getAuthedClient(accessToken);
      const mine = await supabase.from('crisis_cabinets').select('crisis_id').eq('conference_committee_id', id).maybeSingle();
      if (cancelled || mine.error || !mine.data) return;
      // `neq` leaves out cabinets with no committee, as the database trigger does.
      const others = await supabase.from('crisis_cabinets').select('id').eq('crisis_id', mine.data.crisis_id).neq('conference_committee_id', id).limit(1);
      if (cancelled || others.error) return;
      setCrisisFate({
        id,
        line: others.data.length === 0 ? 'Its crisis is archived with everything in it' : 'Its cabinet stays in the crisis without a committee',
      });
    })();
    return () => { cancelled = true; };
  }, [deleteTarget, accessToken]);
  // No Overview / Settings sections and no settings pop-up (owner, 12 Oct
  // 2026: session codes go out automatically, so the release settings were
  // removed). An old `?section=settings` / `?tab=settings` link just opens the page.
  // Cards (default) vs compact list view for the overview grid, remembered locally.
  const [view, setView] = useState<'cards' | 'list'>('cards');
  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('committees-view') : null;
    if (saved === 'cards' || saved === 'list') void Promise.resolve().then(() => setView(saved));
  }, []);
  const changeView = useCallback((v: 'cards' | 'list') => {
    setView(v);
    try { window.localStorage.setItem('committees-view', v); } catch { /* private mode */ }
  }, []);
  const [sortKey, setSortKey] = useState<'' | 'difficulty' | 'name' | 'type'>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  // Outcome feedback goes to the corner notification stack (the same one the
  // live committee session uses), not to strips above the page. These two
  // keep the call shape the page has always used — `setFlash(null)` still
  // clears, `setActionError('')` still clears — so every existing call site is
  // untouched; only where the message lands changed.
  const setFlash = useCallback((msg: string | null) => {
    if (msg) notifyOk(msg, 'committees'); else clearOk('committees');
  }, []);
  const setActionError = useCallback((msg: string) => {
    if (msg) notifyErr(msg, 'committees'); else clearErr('committees');
  }, []);
  // Ids with a write in flight, disables only that control (double-click guard).
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  // Stale-response guard for background (silent) reloads.
  const loadSeq = useRef(0);
  const { draftNotices, dismissDraftNotice } = useDraftNotices();
  const { confirm, modal: confirmModal } = useConfirmModal();

  function showFlash(msg: string) {
    // The store owns the countdown now; no local timeout to leak.
    setFlash(msg);
  }

  function markBusy(id: string, busy: boolean) {
    setBusyIds(prev => {
      const next = new Set(prev);
      if (busy) next.add(id); else next.delete(id);
      return next;
    });
  }

  // `silent` skips the page-level loading flag so background refetches never
  // unmount the grid; the seq guard drops stale responses.
  const loadCommittees = useCallback(async (opts?: { silent?: boolean }) => {
    if (!conference || !accessToken) return;
    const seq = ++loadSeq.current;
    if (!opts?.silent) setLoading(true);
    const supabase = getAuthedClient(accessToken);
    // The dais is two queries, not one: seated chairs ride along on the
    // committee row (display_chairs), pending invitations live in their own
    // table. Fetched together so a card never renders half a dais.
    const [{ data }, invites] = await Promise.all([
      supabase
        .from('conference_committees')
        .select('id, name, abbreviation, topics, difficulty, committee_type, total_slots, delegation_size, session_code, session_id, position_paper_deadline, notification_email, pp_submissions_enabled, logo_url, chair_user_ids, display_chairs, working_language')
        .eq('conference_id', conference.id)
        .order('name', { ascending: true }),
      fetchPendingChairInvites(supabase, conference.id),
    ]);
    if (seq !== loadSeq.current) return; // stale, a newer load superseded this one

    const rows = (data ?? []) as CommitteeRow[];
    setChairInvites(invites);

    const chairCodesPromise = loadOpenDaisChairCodes(supabase, rows); // runs beside the seat counts, never throws
    const slotCounts = await Promise.all(
      rows.map(async c => {
        const { count } = await supabase
          .from('committee_country_slots')
          .select('*', { count: 'exact', head: true })
          .eq('conference_committee_id', c.id);
        return count ?? 0;
      })
    );
    const chairCodes = await chairCodesPromise;
    if (seq !== loadSeq.current) return; // stale

    setCommittees(rows.map((c, i) => ({ ...c, slotCount: slotCounts[i] })));
    setOpenDaisCodes(chairCodes);
    setLoading(false);
    // Depends on the TOKEN, not on the session object.
    //
    // The bug being fixed: with `[conference]` alone, this callback was built
    // once against whatever session existed when `conference` resolved. If
    // auth had not landed yet the guard above returned early, and nothing ever
    // re-triggered the effect — the grid sat empty until something else forced
    // a re-render.
    //
    // But `session` is the wrong dependency. AuthProvider calls setSession on
    // EVERY onAuthStateChange event with a fresh object out of the SDK, so its
    // identity changes on each token refresh (roughly hourly) and on the
    // events fired around tab focus — each one would refetch every committee
    // and its slot counts for no reason. `access_token` is a string, so it
    // compares by value: identical across those events, different only when
    // the token genuinely changes or when it arrives for the first time, which
    // is exactly the transition this needs to catch.
  }, [conference, accessToken]);

  // Started a microtask later so no state is set synchronously in the effect.
  useEffect(() => { void Promise.resolve().then(() => loadCommittees()); }, [loadCommittees]);

  // ── Live rooms (owner, 23 Oct 2026) ───────────────────────────────────────
  // A committee's live room and code are created when the committee is
  // created: saving a new committee in the editor (CommitteeEditorModal) and
  // creating a conference in the wizard (conferences/new, through
  // `start_my_chair_session`). A committee left without one (an older
  // committee, or a create whose mint failed) gets it from its chair's
  // "Start your committee room" button. This page never mints: not on load,
  // not from an effect, not from any button.

  function handleCopyCode(code: string) {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  }

  // Optimistic (AGENTS.md Rule 5): the card disappears immediately; the DB
  // deletes run in the background and the row is re-inserted on failure.
  function handleDeleteCommittee(c: CommitteeRow) {
    if (!session || busyIds.has(c.id)) return;
    const removedIndex = committees.findIndex(x => x.id === c.id);
    const removedRow = removedIndex >= 0 ? committees[removedIndex] : null;
    setCommittees(prev => prev.filter(x => x.id !== c.id));
    setDeleteTarget(null);
    setActionError('');
    markBusy(c.id, true);
    const supabase = getAuthedClient(session.access_token);
    // Set once the live room is confirmed gone (deleted here, or already
    // absent), so the failure copy below can tell the organiser which half
    // happened and the restored card can drop its dead session code.
    let sessionGone = false;
    (async () => {
      // ── The live session goes FIRST, and its failure ABORTS the whole delete.
      //
      // `committees` has exactly one DELETE policy, `sess_chair_delete USING
      // is_session_chair(id)`, and `is_session_chair` compares nothing but the
      // `x-chair-suffix` HEADER. An organiser's JWT satisfies it in no way, so
      // this delete used to match zero rows and return NO ERROR — the `if
      // (sessionError) throw` could never fire — while the conference_committees
      // delete on the next line went through. The room survived forever, still
      // joinable by its code, with nothing on the conference side pointing at
      // it. Ninety of those exist in production.
      //
      // ORDER: session first, then the conference committee. The FK is
      // `conference_committees.session_id REFERENCES committees(id) ON DELETE
      // SET NULL`, so the session can always be deleted independently. Session
      // first means the only possible half-finished state is a conference
      // committee that has lost its session code — visible on the card,
      // recoverable by its chair's "Start your committee room" on their page
      // (`start_my_chair_session`; the organiser's code buttons are gone,
      // owner 23 Oct 2026), and harmless. The other order recreates
      // the exact orphan this is fixing, because once conference_committees is
      // gone nothing remembers the room existed.
      if (c.session_id) {
        const res = await sessionCommitteeClient(supabase, c.session_id);
        if ('error' in res) {
          // The row is already gone (a previously orphaned link, or a second
          // click). Nothing to delete, so carry on to the committee itself.
          if (!res.missing) throw new UserFacingError(res.error);
          sessionGone = true;
        } else {
          // `.select('id')` is not decoration: an RLS mismatch on a DELETE is
          // reported as zero rows changed, never as an error, so a returned row
          // is the ONLY proof the room is actually gone.
          const { data: gone, error: sessionError } = await res.client
            .from('committees')
            .delete()
            .eq('id', c.session_id)
            .select('id');
          if (sessionError) {
            console.error('[committees]', sessionError);
            throw new UserFacingError('the live session refused the delete');
          }
          if (!gone || gone.length === 0) throw new UserFacingError('the live session refused the delete');
          sessionGone = true;
        }
      }
      // Delete the conference committee, cascades slots, allocations, awards, position_papers, study_guides, application_preferences; sets applications' committee link to null (preserved).
      const { data: removed, error } = await supabase
        .from('conference_committees')
        .delete()
        .eq('id', c.id)
        .select('id');
      if (error) throw error;
      if (!removed || removed.length === 0) throw new UserFacingError('the committee refused the delete');
    })().catch((e: unknown) => {
      const reason = friendlyError(e, 'the delete was rejected');
      if (removedRow) {
        setCommittees(prev => {
          const next = prev.filter(x => x.id !== c.id);
          // If the room went but the committee did not, the restored card must
          // not keep advertising a join code that no longer resolves.
          next.splice(Math.min(removedIndex, next.length), 0,
            sessionGone ? { ...removedRow, session_id: null, session_code: null } : removedRow);
          return next;
        });
      }
      setActionError(sessionGone
        ? `The live room for "${c.name}" is gone, but the committee itself was not deleted: ${reason}. Try deleting it again. If you keep it, its chair can start the room again from their page with "Start your committee room".`
        : `Couldn't delete "${c.name}": ${reason}. It was restored, and its live room is still running.`);
      loadCommittees({ silent: true });
    }).finally(() => markBusy(c.id, false));
  }

  // Same semantics as assignment/page.tsx handleRemoveChair, filter the id out of
  // chair_user_ids and revert the chair's application to accepted. display_chairs
  // is recomputed by the DB trigger; never written client-side. The avatar→user_id
  // mapping relies on the trigger keeping display_chairs index-aligned with
  // chair_user_ids; on a mismatch (hand-seeded demo dais) fall back to profiles.
  /** The dais the database will write (sync_display_chairs, 26 Nov 2026): the account chairs in
   *  chair_user_ids order (by user_id when an entry has one, else by its old position), then every
   *  chair typed in by name, kept in order. */
  function optimisticDais(prevDc: DisplayChair[], prevIds: string[], nextIds: string[], added?: DisplayChair & { user_id: string }): DisplayChair[] {
    const accountAt = (id: string): DisplayChair | null => {
      const byId = prevDc.find(e => e.user_id === id);
      if (byId) return byId;
      const pos = prevIds.indexOf(id);
      if (pos >= 0 && pos < prevDc.length && !prevDc[pos].user_id) return prevDc[pos];
      return added && added.user_id === id ? added : null;
    };
    const accounts = nextIds.map(accountAt).filter((e): e is DisplayChair => !!e);
    const typed = prevDc.filter((e, i) => !e.user_id && i >= prevIds.length);
    return [...accounts, ...typed];
  }

  async function handleRemoveChair(c: Committee, index: number, name: string) {
    if (!session || !conference || busyIds.has(c.id)) return;
    if (!window.confirm(`Remove ${name} from the ${c.abbreviation || c.name} dais?`)) return;
    const supabase = getAuthedClient(session.access_token);
    const ids = c.chair_user_ids ?? [];
    const dc = c.display_chairs ?? [];
    let userId: string | null = dc[index]?.user_id ?? null;
    if (userId) {
      // The entry names its account.
    } else if (dc.length >= ids.length && index < ids.length) {
      // Account chairs come first, in chair_user_ids order; typed chairs follow.
      userId = ids[index] ?? null;
    } else if (ids.length > 0 && index < ids.length) {
      const { data } = await supabase.from('profiles').select('id, display_name').in('id', ids);
      userId = ((data ?? []) as { id: string; display_name: string }[]).find(p => p.display_name === name)?.id ?? null;
    }
    if (!userId) {
      window.alert('This dais entry is not linked to a Gavelling account, so it cannot be removed here.');
      return;
    }
    // Optimistic: drop the chair from the card immediately; the trigger's
    // authoritative display_chairs arrives via the silent refetch.
    const prevIds = c.chair_user_ids;
    const prevDisplay = c.display_chairs;
    const nextIds = ids.filter(id => id !== userId);
    const nextDisplay = optimisticDais(dc, ids, nextIds);
    setCommittees(prev => prev.map(x => x.id === c.id ? { ...x, chair_user_ids: nextIds, display_chairs: nextDisplay } : x));
    setActionError('');
    markBusy(c.id, true);
    (async () => {
      const { error: primaryError } = await supabase.from('conference_committees').update({ chair_user_ids: nextIds }).eq('id', c.id);
      if (primaryError) {
        // Primary write failed, restore exactly the fields we touched.
        setCommittees(prev => prev.map(x => x.id === c.id ? { ...x, chair_user_ids: prevIds, display_chairs: prevDisplay } : x));
        setActionError(`Couldn't remove ${name}. The dais was restored.`);
        return;
      }
      const { error: appError } = await supabase.from('applications')
        .update({ status: 'accepted', assigned_committee_id: null, decided_by: session.user.id, decided_at: new Date().toISOString() })
        .eq('conference_id', conference.id)
        .eq('user_id', userId)
        .eq('role', 'chair');
      if (appError) {
        // Secondary effect failed, surface it, but the removal stands.
        setActionError(`${name} was removed from the dais, but their application couldn't be reset to accepted.`);
      }
      loadCommittees({ silent: true });
    })().finally(() => markBusy(c.id, false));
  }

  // ── Pending chair invites: the two actions a pending face offers ───────────

  // Resend. Not optimistic and not fire-and-forget: the whole point of the
  // action is "did another email actually go out", so the organiser waits the
  // moment it takes and is told either way. The invite row and its accept
  // token are untouched — see resendChairInvite.
  async function handleResendInvite(c: Committee, invite: PendingChairInvite) {
    if (!session || !conference) return;
    const label = pendingInviteName(invite);
    const busyKey = `invite-${invite.id}`;
    if (busyIds.has(busyKey)) return;
    const { confirmed } = await confirm({
      title: 'Resend This Invite?',
      body: `${label} will get another email inviting them to chair ${c.abbreviation || c.name}. Their existing link keeps working.`,
      confirmLabel: 'Resend',
    });
    if (!confirmed) return;
    markBusy(busyKey, true);
    setActionError('');
    const supabase = getAuthedClient(session.access_token);
    const result = await resendChairInvite(supabase, {
      conferenceId: conference.id,
      committeeId: c.id,
      committeeName: c.name,
      email: invite.email,
    });
    markBusy(busyKey, false);
    if (!result.ok) { setActionError(result.error ?? `Couldn't resend the invite to ${label}.`); return; }
    showFlash(`Invite resent to ${label}.`);
  }

  // Withdraw. Optimistic (AGENTS.md Rule 5) — the pending face disappears at
  // once and comes back if the write fails. Same 'revoked' semantics as the
  // assignment page's handleRevokeInvite, so the two surfaces agree.
  async function handleRevokeInvite(c: Committee, invite: PendingChairInvite) {
    if (!session) return;
    const label = pendingInviteName(invite);
    const busyKey = `invite-${invite.id}`;
    if (busyIds.has(busyKey)) return;
    const { confirmed } = await confirm({
      title: 'Remove This Invite?',
      body: `Withdraw the chair invite to ${label} for ${c.abbreviation || c.name}? Their invite link stops working.`,
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!confirmed) return;
    markBusy(busyKey, true);
    setActionError('');
    // Remember where it sat, so a failed revoke can put it back exactly there.
    let atIndex = 0;
    setChairInvites(prev => {
      const i = prev.findIndex(x => x.id === invite.id);
      if (i >= 0) atIndex = i;
      return prev.filter(x => x.id !== invite.id);
    });
    const supabase = getAuthedClient(session.access_token);
    const ok = await revokeChairInvite(supabase, invite.id);
    markBusy(busyKey, false);
    if (!ok) {
      // Restore at its ORIGINAL index, not on the end. Appending moved a face
      // to the back of the dais row on a failed revoke, so the row silently
      // reordered itself as the price of an error — which reads as a second
      // bug on top of the one that just happened.
      setChairInvites(prev => {
        if (prev.some(i => i.id === invite.id)) return prev;
        const next = [...prev];
        next.splice(Math.min(atIndex, next.length), 0, invite);
        return next;
      });
      setActionError(`Couldn't remove the invite to ${label}.`);
      return;
    }
    showFlash(`Invite to ${label} removed.`);
  }

  // Optimistic assign (mirrors assignment/page.tsx handleAssignChair semantics):
  // dedup-append to chair_user_ids, patch the card at once, persist in the
  // background; the DB trigger recomputes display_chairs and the silent
  // refetch syncs the authoritative version.
  function handleAssignChair(c: Committee, app: ChairApplicant) {
    if (!session || busyIds.has(c.id)) return;
    const prevIds = c.chair_user_ids;
    const prevDisplay = c.display_chairs;
    const nextIds = Array.from(new Set([...(c.chair_user_ids ?? []), app.user_id]));
    const alreadyOnDais = (c.chair_user_ids ?? []).includes(app.user_id);
    // Typed chairs stay after the account chairs (sync_display_chairs, 26 Nov 2026).
    const nextDisplay = alreadyOnDais
      ? (c.display_chairs ?? [])
      : optimisticDais(c.display_chairs ?? [], c.chair_user_ids ?? [], nextIds, { name: app.profiles?.display_name ?? 'Unknown', avatar_url: app.profiles?.avatar_url ?? null, user_id: app.user_id });
    setCommittees(prev => prev.map(x => x.id === c.id ? { ...x, chair_user_ids: nextIds, display_chairs: nextDisplay } : x));
    setAddChairTarget(null);
    setActionError('');
    markBusy(c.id, true);
    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { error: primaryError } = await supabase.from('conference_committees').update({ chair_user_ids: nextIds }).eq('id', c.id);
      if (primaryError) {
        setCommittees(prev => prev.map(x => x.id === c.id ? { ...x, chair_user_ids: prevIds, display_chairs: prevDisplay } : x));
        setActionError(`Couldn't add ${app.profiles?.display_name ?? 'that chair'} to the dais. The change was reverted.`);
        return;
      }
      const { error: appError } = await supabase.from('applications').update({ status: 'assigned', assigned_committee_id: c.id, decided_by: session.user.id, decided_at: new Date().toISOString() }).eq('id', app.id);
      if (appError) {
        setActionError(`${app.profiles?.display_name ?? 'The chair'} was added to the dais, but their application couldn't be marked assigned.`);
      }
      loadCommittees({ silent: true });
    })().finally(() => markBusy(c.id, false));
  }

  if (!conference) return null;

  // Pending invites, bucketed per committee for the dais rows below.
  const invitesByCommittee = new Map<string, PendingChairInvite[]>();
  for (const inv of chairInvites) {
    const list = invitesByCommittee.get(inv.committee_id) ?? [];
    list.push(inv);
    invitesByCommittee.set(inv.committee_id, list);
  }
  // The server said open at load; a chair account added since closes it here
  // at once, without waiting for the refetch. Never opens what the server gated.
  // A pending invite never hides it: invited is not joined (owner, 28 Oct 2026).
  // Since 26 Nov 2026 (owner) the chair password works with chairs seated too
  // (an emergency chair), so it shows whenever the server gave one.
  const chairCodeFor = (c: { id: string }) => openDaisCodes[c.id] ?? null;

  let sortedCommittees = committees;
  if (sortKey) {
    sortedCommittees = [...committees].sort((a, b) => {
      if (sortKey === 'name') {
        const cmp = a.name.localeCompare(b.name);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      let va = 0, vb = 0;
      if (sortKey === 'difficulty') {
        va = DIFF_ORDER[(a.difficulty ?? '').toLowerCase()] ?? 99;
        vb = DIFF_ORDER[(b.difficulty ?? '').toLowerCase()] ?? 99;
      } else {
        va = TYPE_RANK[a.committee_type] ?? 2;
        vb = TYPE_RANK[b.committee_type] ?? 2;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });
  }
  const cycleSort = (key: 'difficulty' | 'name' | 'type') => {
    if (sortKey !== key) { setSortKey(key); setSortDir('asc'); }
    else if (sortDir === 'asc') { setSortDir('desc'); }
    else { setSortKey(''); setSortDir('asc'); }
  };

  return (
    <div className="px-6 md:px-10 pt-4 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <p style={{ color: NEU.inkSoft, fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', marginBottom: 6 }}>
            {conference.acronym} / Committees
          </p>
          <h1 style={{ color: '#1C1410', fontFamily: OUTFIT, fontWeight: 900, fontSize: 'clamp(32px, 3.4vw, 42px)', letterSpacing: '-0.025em', lineHeight: 1.05, margin: 0 }}>
            Your <GoldWord>Committees</GoldWord>
          </h1>
        </div>
        {/* Add a committee — the header only ever holds this one action, and
            the "+" says it on its own, so the label came off and the pill
            became a 52px disc (the text pill sat at 40px tall). `style` is
            spread last inside NeuButton, so padding/width/height here beat its
            own '11px 22px'. The glyph is a child rather than the `icon` prop
            because that prop hardcodes size 15, which would leave a small "+"
            floating in a big circle. The glyph carries no text, so the name and
            the tooltip come from NeuButton's ariaLabel/title props. */}
        <NeuButton
          onClick={() => setShowAdd(true)}
          ariaLabel="Add committee"
          title="Add committee"
          style={{ padding: 0, width: 52, height: 52 }}
        >
          <Plus size={22} strokeWidth={2.6} />
        </NeuButton>
      </div>

      <DraftNoticeList
        notices={draftNotices}
        conferenceSlug={conference.slug}
        onDismiss={dismissDraftNotice}
        onTurnOn={async (eventKey) => {
          if (!session) return;
          const supabase = getAuthedClient(session.access_token);
          await turnOnDefaultEmail(supabase, conference.id, eventKey);
        }}
      />

      {loading && (
        <div className="flex justify-center py-16">
          <div className="w-6 h-6 rounded-full border-2 animate-spin" style={{ borderColor: '#1B3828', borderTopColor: 'transparent' }} />
        </div>
      )}

      {!loading && committees.length === 0 && (
        <div
          className="flex flex-col items-center text-center py-16 px-6 rounded-2xl"
          style={{
            border: '1.5px dashed #C8BEA8',
            backgroundColor: 'rgba(250,248,243,0.6)',
          }}
        >
          <span
            className="flex items-center justify-center mb-4"
            style={{
              width: 56, height: 56, borderRadius: '9999px',
              background: 'linear-gradient(150deg, rgba(27,56,40,0.12), rgba(27,56,40,0.05))',
              border: '1.5px solid rgba(27,56,40,0.18)',
            }}
          >
            <Building2 size={24} style={{ color: '#1B3828' }} />
          </span>
          <p className="font-bold text-lg mb-1" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>No committees yet</p>
          <p className="text-sm mb-5" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif", maxWidth: 320 }}>
            Committees are where delegates debate. Add your first one to give applicants somewhere to be assigned.
          </p>
          <button
            onClick={() => setShowAdd(true)}
            className="gv-lift flex items-center gap-2 rounded-xl py-2.5 px-5 font-bold text-sm focus:outline-none"
            style={{ backgroundColor: '#1B3828', color: '#EED98A', fontFamily: "var(--font-brand), sans-serif" }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
            onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
          >
            <Plus size={15} />
            Add your first committee
          </button>
        </div>
      )}

      {!loading && committees.length > 0 && (
        <>
          {/* Sort bar + Settings + cards/list view toggle */}
          <div className="flex items-center justify-between gap-3 flex-wrap mb-5">
            <div className="flex items-center gap-2.5 flex-wrap">
            {committees.length > 1 && (
              <div
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full px-2 py-1.5"
                style={{
                  backgroundColor: 'rgba(250,248,243,0.72)',
                  backdropFilter: 'blur(16px) saturate(1.4)',
                  WebkitBackdropFilter: 'blur(16px) saturate(1.4)',
                  border: '1px solid rgba(221,212,192,0.85)',
                  boxShadow: '0 6px 20px rgba(27,56,40,0.07)',
                }}
              >
                <SortButton label="Difficulty" dir={sortKey === 'difficulty' ? sortDir : null} onClick={() => cycleSort('difficulty')} />
                <SortButton label="Name" dir={sortKey === 'name' ? sortDir : null} onClick={() => cycleSort('name')} />
                <SortButton label="MUN / Crisis" dir={sortKey === 'type' ? sortDir : null} onClick={() => cycleSort('type')} />
              </div>
            )}
            </div>
            <ViewToggle value={view} onChange={changeView} />
          </div>

          {unseatedChairs > 0 && (
            <p className="[overflow-wrap:anywhere]" style={{ fontFamily: "var(--font-brand), sans-serif", fontSize: 13.5, fontWeight: 600, color: '#9A6B2F', margin: '0 0 12px' }}>
              {unseatedChairs} accepted {unseatedChairs === 1 ? 'chair needs' : 'chairs need'} a committee. Use the plus button on a committee to seat them.
            </p>
          )}

          {view === 'list' ? (
          /* ── Compact list view: one committee per row ─────────────────── */
          <div className="flex flex-col gap-2.5">
            {sortedCommittees.map(c => {
              const isCrisis = c.committee_type === 'crisis';
              const isCustom = c.committee_type === 'custom';
              const topics = c.topics ?? [];
              const seats = c.slotCount || c.total_slots;
              const copied = copiedCode === c.session_code && !!c.session_code;
              const dais = c.display_chairs ?? [];
              // display_chairs and chair_user_ids are SEPARATE arrays, correlated only
              // by position (the DB trigger keeps them index-aligned). Only link a dais
              // avatar to a CV when the lengths match — on a mismatch (hand-seeded dais)
              // index i could point at the wrong person. Same guard as
              // ConferenceDetailClient.tsx and handleRemoveChair above.
              const daisIds = c.chair_user_ids ?? [];
              // Account chairs first, typed chairs after (26 Nov 2026): the first
              // chair_user_ids.length entries line up with the accounts.
              const daisLinkable = dais.length >= daisIds.length;
              // A room with no countries yet (13 Oct 2026): slotCount 0 used to fall back to
              // total_slots (1) and read "1 seat".
              const seatLabel = c.slotCount === 0
                ? (isCrisis ? 'No roles yet' : isCustom ? 'No members yet' : 'No countries yet')
                : !isCrisis && c.delegation_size >= 2
                ? `${seats} ${isCustom ? 'members' : 'countries'} · ${seats * c.delegation_size} seats`
                : `${seats} ${isCrisis ? (seats === 1 ? 'role' : 'roles') : isCustom ? (seats === 1 ? 'member' : 'members') : (seats === 1 ? 'seat' : 'seats')}`;
              return (
                <NeuCard key={c.id} hover style={{ padding: '13px 16px', borderRadius: 18 }}>
                  <div className="flex items-center gap-3.5 flex-wrap">
                    {/* Emblem */}
                    {c.logo_url ? (
                      <img
                        src={c.logo_url}
                        alt={c.abbreviation ?? c.name}
                        style={{ width: 55, height: 55, margin: '-4.5px 0', objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 5px 10px rgba(27,56,40,0.24))' }}
                      />
                    ) : (
                      /* 46 → 55 (+20%, owner, 9 Oct 2026). The negative block
                         margin keeps the row's layout box at 46px, so the row
                         is exactly as tall as before. */
                      <span style={{ display: 'inline-flex', flexShrink: 0, margin: '-4.5px 0' }}>
                        <MonogramMedallion text={c.abbreviation || c.name} tone={medallionTone(c.committee_type)} size={55} />
                      </span>
                    )}

                    {/* Name + meta */}
                    <div className="min-w-0" style={{ flex: '1 1 240px' }}>
                      <div className="flex items-center gap-2 flex-wrap">
                        {c.abbreviation && (
                          <span style={{ fontFamily: OUTFIT, fontSize: 9.5, fontWeight: 700, letterSpacing: '0.16em', color: NEU.deepGold, fontVariantNumeric: 'tabular-nums' }}>
                            {c.abbreviation.toUpperCase()}
                          </span>
                        )}
                        {isCrisis && (
                          <span style={{ fontFamily: OUTFIT, fontSize: 9, fontWeight: 800, letterSpacing: '0.12em', color: '#8B2020' }}>CRISIS</span>
                        )}
                        {isCustom && (
                          <span style={{ fontFamily: OUTFIT, fontSize: 9, fontWeight: 800, letterSpacing: '0.12em', color: '#7A5416' }}>CUSTOM</span>
                        )}
                      </div>
                      <h3 className="font-bold [overflow-wrap:anywhere]" style={{ color: NEU.ink, fontFamily: OUTFIT, fontSize: 14.5, lineHeight: 1.25, margin: '1px 0 0 0' }}>
                        {c.name}
                      </h3>
                      {/* items-start, not items-center: the difficulty tile is
                          now a 47px stacked column and everything beside it is
                          a 15px line of text. Centring hung that text off the
                          middle of the tile, level with the gap under the
                          disc; top-aligning puts it beside the disc itself. */}
                      <div className="flex items-start gap-2 mt-1.5 flex-wrap">
                        <DifficultyTile level={c.difficulty} size="sm" />
                        <span className="text-[11.5px] font-semibold" style={{ color: NEU.muted, fontFamily: OUTFIT, fontVariantNumeric: 'tabular-nums' }}>
                          {seatLabel}
                        </span>
                        {topics.length > 0 && (
                          <span className="text-[11.5px] font-semibold" style={{ color: NEU.muted, fontFamily: OUTFIT }}>
                            · {topics.length} topic{topics.length === 1 ? '' : 's'}
                          </span>
                        )}
                        {c.working_language && (
                          <span className="inline-flex items-center gap-1" title="Working language" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 600, color: '#6B5F52' }}>
                            {committeeLanguageFlag(c.working_language)
                              ? <CircleFlag code={committeeLanguageFlag(c.working_language)!} size={13} decorative />
                              : <Languages size={11} style={{ color: NEU.deepGold, flexShrink: 0 }} aria-hidden />}
                            {c.working_language}
                          </span>
                        )}
                        {c.position_paper_deadline && (
                          <span className="inline-flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 600, color: NEU.muted }}>
                            <CalendarClock size={11} style={{ color: NEU.deepGold, flexShrink: 0 }} />
                            {new Date(c.position_paper_deadline).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dais cluster — same faces (and the same per-face actions)
                        the card renders, names off because the row has no room
                        for them. Pending invitees appear here too. */}
                    <div className="flex-shrink-0" style={{ paddingLeft: 6 }}>
                      <DaisRow
                        members={buildDaisMembers(dais, daisIds, daisLinkable, invitesByCommittee.get(c.id) ?? [])}
                        size={33}
                        showNames={false}
                        onAdd={() => setAddChairTarget(c)}
                        onRemoveChair={(idx, name) => handleRemoveChair(c, idx, name)}
                        onResendInvite={inv => handleResendInvite(c, inv)}
                        onRevokeInvite={inv => handleRevokeInvite(c, inv)}
                      />
                    </div>

                    {/* Session code (a committee without one shows nothing here:
                        its chair starts the room, see "Live rooms" above) */}
                    {c.session_code && (
                      <button
                        onClick={() => handleCopyCode(c.session_code!)}
                        title="Copy session code"
                        className="inline-flex items-center gap-1.5 flex-shrink-0 focus:outline-none"
                        style={{ padding: '6px 12px', borderRadius: 9999, backgroundColor: copied ? 'rgba(61,122,82,0.12)' : NEU.surface, boxShadow: copied ? 'none' : NEU.outSm, cursor: 'pointer', transition: `background-color 250ms ${EASE}` }}
                      >
                        {copied ? (
                          <>
                            <Check size={12} style={{ color: NEU.green }} />
                            <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: NEU.green }}>Copied</span>
                          </>
                        ) : (
                          <>
                            <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, letterSpacing: '0.12em', color: NEU.forest, fontVariantNumeric: 'tabular-nums' }}>{c.session_code}</span>
                            <Copy size={11} style={{ color: 'rgba(27,56,40,0.55)' }} />
                          </>
                        )}
                      </button>
                    )}
                    <ChairCodeChip layout="row" code={chairCodeFor(c)} copiedCode={copiedCode} onCopy={handleCopyCode} />
                    {isCrisis && <CrisisEnableButton conferenceSlug={conference.slug} conferenceCommitteeId={c.id} committeeName={c.name} />}

                    {/* No send here: there is no organiser release any more
                        (owner, 23 Oct 2026). Chairs get their codes by email a
                        week and a day before the conference and on their page
                        from a week before; delegates from the first day. */}

                    {/* Edit / delete */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => setEditTarget(c)}
                        className="focus:outline-none"
                        style={{ padding: '7px 14px', borderRadius: 9999, backgroundColor: NEU.surface, boxShadow: NEU.outSm, color: NEU.forest, fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, cursor: 'pointer' }}
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => setDeleteTarget(c)}
                        title="Delete committee"
                        className="flex items-center justify-center focus:outline-none"
                        style={{ width: 32, height: 32, borderRadius: 9999, backgroundColor: NEU.surface, boxShadow: NEU.outSm, color: '#8B2020', cursor: 'pointer', transition: `background-color 250ms ${EASE}, color 250ms ${EASE}` }}
                        onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = '#8B2020'; el.style.color = '#FFFFFF'; el.style.boxShadow = 'none'; }}
                        onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = NEU.surface; el.style.color = '#8B2020'; el.style.boxShadow = NEU.outSm; }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </NeuCard>
              );
            })}
          </div>
          ) : (
          /* ── Cards view (default) ───────────────────────────────────────
             FIVE IN A ROW AT DESKTOP, and the card is sized to the PUBLIC
             committee card on the conference page rather than to itself.

             The manage content column is the viewport less the 96px rail and
             the page's own 24/40px inset, so the ladder resolves to:

               375  → 1 col, 327px      768  → 2 col, 289px
               1024 → 3 col, 273px     1280 → 4 col, 265px
               1440 → 5 col, 242px     1536+→ 5 col, 262px+

             Every step lands within ~20% of the public card's 298px, which is
             the point: the two surfaces should read as the same object. Nothing
             below 5 columns is a compromise — a 242px card holds this content
             comfortably now that the dais and the full release detail are one
             click away rather than printed in full. */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1400px]:grid-cols-5 gap-3.5 items-stretch">
            {sortedCommittees.map(c => {
              const isCrisis = c.committee_type === 'crisis';
              const isCustom = c.committee_type === 'custom';
              const topics = c.topics ?? [];
              const seats = c.slotCount || c.total_slots;
              const copied = copiedCode === c.session_code && !!c.session_code;
              const dais = c.display_chairs ?? [];
              // display_chairs and chair_user_ids are SEPARATE arrays, correlated only
              // by position (the DB trigger keeps them index-aligned). Only link a dais
              // face to a CV when the lengths match — on a mismatch (hand-seeded dais)
              // index i could point at the wrong person. Same guard as
              // ConferenceDetailClient.tsx and handleRemoveChair above.
              const daisIds = c.chair_user_ids ?? [];
              // Account chairs first, typed chairs after (26 Nov 2026).
              const daisLinkable = dais.length >= daisIds.length;
              return (
                <article
                  key={c.id}
                  className="flex flex-col"
                  style={{
                    backgroundColor: NEU.surface,
                    borderRadius: 22,
                    boxShadow: NEU.out,
                    transition: `transform 300ms ${EASE}, box-shadow 300ms ${EASE}`,
                  }}
                  onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translateY(-2px)'; el.style.boxShadow = NEU.outHover; }}
                  onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.transform = 'translateY(0)'; el.style.boxShadow = NEU.out; }}
                >
                  <div className="flex flex-col items-center px-3.5 pt-2 flex-1">
                    {/* DIFFICULTY, TOP-RIGHT. It used to sit in the meta row
                        under the name, competing with the seat count for the
                        eye; up here it is the card's corner stamp and the meta
                        row is left to say one thing.

                        A right-aligned strip rather than an absolutely
                        positioned corner on purpose: at the five-across size
                        the card is 242px, its content box 214px, and the 60px
                        emblem is centred — which leaves 77px each side, while
                        the stacked tile needs ~75 for its widest label
                        ("Intermediate", under a 30px disc). That now very
                        nearly fits beside the emblem, but overlaying it would
                        still put a rank marker on top of the artwork at
                        exactly the width this grid is tuned for, so it keeps
                        its own strip.

                        HEIGHT BUDGET, HONESTLY: the old horizontal tile was
                        26px tall and its strip was paid for by dropping the
                        card's top padding (pt-4 → pt-2) and by the meta row
                        losing its tallest element, so the card did not grow.
                        The stacked tile is 47px (30 disc + 4 gap + 13 label),
                        so the strip is 21px taller and NOTHING pays for it —
                        the card is 21px taller than it was, deliberately. That
                        is safe: every card in a row grows by the same 21px and
                        the grid is items-stretch, so nothing misaligns, and
                        the column count is set by the grid classes (five at
                        ≥1400px), not by card height, so no card wraps to a new
                        row. If this ever has to be clawed back, the topics
                        block and the session well are where the room is. */}
                    <div className="w-full flex justify-end" style={{ minHeight: 47 }}>
                      <DifficultyTile level={c.difficulty} size="sm" />
                    </div>

                    {/* Emblem — 84px → 60px → 72px. The public card's emblem is the
                        largest thing on it because that card is a poster; this
                        one is a control panel, so the emblem identifies and
                        then gets out of the way.

                        72px since 9 Oct 2026 (owner: "make the logo of the
                        committee 20% bigger, do not change size of
                        rectangle"). The extra 12px are taken back by a -12px
                        top margin, so the emblem rises into the empty middle
                        of the difficulty strip above it and the card keeps its
                        height. Horizontally that is clear even at the 242px
                        five-across card: the emblem spans 71..143 of the 214px
                        content box, the right-aligned tile ("Intermediate",
                        the widest label, ~66px) starts at ~148. The monogram
                        follows: 56 → 67, -11px. */}
                    {c.logo_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={c.logo_url}
                        alt={c.abbreviation ?? c.name}
                        style={{
                          width: '72px', height: '72px', marginTop: -12, objectFit: 'contain', flexShrink: 0,
                          filter: 'drop-shadow(0 6px 12px rgba(27,56,40,0.24))',
                        }}
                      />
                    ) : (
                      <span style={{ display: 'inline-flex', flexShrink: 0, marginTop: -11 }}>
                        <MonogramMedallion text={c.abbreviation || c.name} tone={medallionTone(c.committee_type)} size={67} />
                      </span>
                    )}

                    {/* Abbreviation eyebrow (when art carries the emblem, the
                        monogram moves up here).

                        `#7A5A10`, not the `#B6871F` this card used to carry.
                        Measured on the card surface #F0EBDD, #B6871F is 2.72:1
                        — below AA for something a reader is meant to read, and
                        this is a 9.5px all-caps label where it matters most.
                        #7A5A10 is 5.35:1, is already the manage layout's own
                        gold ink, and is the same hue two steps down. Applied to
                        the roman numerals and the dais heading for the same
                        reason. */}
                    {c.abbreviation && (
                      <p style={{ margin: '9px 0 0 0', fontFamily: "var(--font-brand), sans-serif", fontSize: '9.5px', fontWeight: 700, letterSpacing: '0.18em', color: '#7A5A10', fontVariantNumeric: 'tabular-nums' }}>
                        {c.abbreviation.toUpperCase()}
                      </p>
                    )}

                    {/* Name — `balance` so a two-line committee name breaks into
                        two even lines rather than one full line and one orphan. */}
                    <h3
                      className="text-center font-bold text-[13px] leading-snug"
                      style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif", margin: c.abbreviation ? '3px 0 0 0' : '10px 0 0 0', minHeight: '2.4em', textWrap: 'balance' }}
                    >
                      {c.name}
                    </h3>

                    {/* Meta row — seats (the rank insignia moved to the corner) */}
                    <div className="flex flex-wrap items-center justify-center gap-1.5 mt-1">
                      <span className="text-[11px] font-semibold" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>
                        {c.slotCount === 0
                          ? (isCrisis ? 'No roles yet' : isCustom ? 'No members yet' : 'No countries yet')
                          : !isCrisis && c.delegation_size >= 2
                          ? (isCustom ? `${seats} members × ${c.delegation_size} seats` : `${seats} × ${c.delegation_size} seats`)
                          : `${seats} ${isCrisis ? (seats === 1 ? 'role' : 'roles') : isCustom ? (seats === 1 ? 'member' : 'members') : (seats === 1 ? 'seat' : 'seats')}`}
                      </span>
                      {isCrisis && (
                        <>
                          <span aria-hidden style={{ color: 'rgba(182,135,31,0.55)', fontSize: '7px' }}>◆</span>
                          <span className="text-[9.5px] font-bold" style={{ color: '#8B2020', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.12em' }}>
                            CRISIS
                          </span>
                        </>
                      )}
                      {isCustom && (
                        <>
                          <span aria-hidden style={{ color: 'rgba(182,135,31,0.55)', fontSize: '7px' }}>◆</span>
                          <span className="text-[9.5px] font-bold" style={{ color: '#7A5416', fontFamily: "var(--font-brand), sans-serif", letterSpacing: '0.12em' }}>
                            CUSTOM
                          </span>
                        </>
                      )}
                      {c.working_language && (
                        <>
                          <span aria-hidden style={{ color: 'rgba(182,135,31,0.55)', fontSize: '7px' }}>◆</span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold" title="Working language" style={{ color: '#6B5F52', fontFamily: "var(--font-brand), sans-serif" }}>
                            {committeeLanguageFlag(c.working_language)
                              ? <CircleFlag code={committeeLanguageFlag(c.working_language)!} size={13} decorative />
                              : <Languages size={11} aria-hidden style={{ color: '#7A5A10' }} />}
                            {c.working_language}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Topics, roman numerals — the public card's own treatment,
                        one step tighter. */}
                    {topics.length > 0 && (
                      <div className="w-full mt-3 pt-3" style={{ borderTop: '1px solid rgba(221,212,192,0.55)' }}>
                        {topics.map((topic, ti) => (
                          <div key={topic} className="flex items-start gap-2" style={{ padding: '1.5px 0' }}>
                            <span
                              className="flex-shrink-0 text-right"
                              style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 600, fontVariantNumeric: 'tabular-nums', fontSize: '10px', color: '#7A5A10', width: '15px', lineHeight: '17px' }}
                            >
                              {ROMAN[ti] ?? String(ti + 1)}.
                            </span>
                            <span className="text-[11.5px] font-medium" style={{ color: '#2E2820', fontFamily: "var(--font-brand), sans-serif", lineHeight: 1.45, textWrap: 'pretty' }}>
                              {topic}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Dais + session well, pinned to the card bottom */}
                    <div className="w-full mt-auto">
                      {/* THE DAIS, AS A ROW OF FACES. Chairs side by side with
                          their names beneath, pending invitees among them, and
                          a "+" to add another — see `DaisRow` for what this
                          replaced and why. */}
                      <div className="w-full mt-2 pt-2" style={{ borderTop: '1px solid rgba(221,212,192,0.55)' }}>
                        <DaisRow
                          members={buildDaisMembers(dais, daisIds, daisLinkable, invitesByCommittee.get(c.id) ?? [])}
                          size={36}
                          showNames
                          onAdd={() => setAddChairTarget(c)}
                          onRemoveChair={(idx, name) => handleRemoveChair(c, idx, name)}
                          onResendInvite={inv => handleResendInvite(c, inv)}
                          onRevokeInvite={inv => handleRevokeInvite(c, inv)}
                        />
                      </div>

                      {/* THE SESSION WELL: the code and the chair password
                          side by side, two equal tiles on one row (owner,
                          23 Oct 2026: "instead of vertical just make it
                          horizontal"). Each tile is its own copy target. With
                          no chair password (a gated dais) the code fills the
                          row alone; with neither, the well is not drawn. */}
                      {(c.session_code || chairCodeFor(c)) && (
                        <div className="w-full mt-2">
                          <NeuInset small style={{ padding: 9 }}>
                            <div className="flex items-stretch gap-2">
                              {c.session_code && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyCode(c.session_code!)}
                                  title={`Copy session code ${c.session_code}`}
                                  aria-label={`Copy session code ${c.session_code}`}
                                  className="flex-1 basis-0 min-w-0 flex flex-col items-start justify-center gap-1 rounded-[10px] px-2 py-2 text-start focus:outline-none active:scale-[0.96]"
                                  style={{
                                    minHeight: 48,
                                    border: 'none',
                                    backgroundColor: copied ? 'rgba(61,122,82,0.12)' : NEU.surface,
                                    boxShadow: copied ? 'none' : NEU.outSm,
                                    cursor: 'pointer',
                                    transitionProperty: 'background-color, scale',
                                    transitionDuration: '300ms', transitionTimingFunction: EASE,
                                  }}
                                >
                                  <span style={{ fontFamily: OUTFIT, fontSize: 8.5, fontWeight: 700, letterSpacing: '0.14em', color: '#6B5F52' }}>
                                    CODE
                                  </span>
                                  {copied ? (
                                    <span className="inline-flex items-center gap-1.5">
                                      <Check size={12} style={{ color: NEU.green }} />
                                      <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: '#2F6644' }}>Copied</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 min-w-0">
                                      <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, letterSpacing: '0.12em', color: NEU.forest, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>
                                        {c.session_code}
                                      </span>
                                      <Copy size={11} style={{ color: 'rgba(27,56,40,0.55)', flexShrink: 0 }} />
                                    </span>
                                  )}
                                </button>
                              )}
                              <ChairCodeChip layout="tile" code={chairCodeFor(c)} copiedCode={copiedCode} onCopy={handleCopyCode} />
                            </div>

                            {/* No release send on this card: there is no
                                organiser release date any more (owner, 23 Oct
                                2026). */}

                            {/* The position-paper deadline used to print a third
                                band here ("Papers due 4 Mar"). Removed: it is a
                                date the organiser sets in the editor and reads on
                                the Documents page, never something they act on
                                from this grid, and it was costing the card the
                                room the dais now uses. Still on the list row,
                                where it is free. */}
                          </NeuInset>
                        </div>
                      )}
                    </div>
                  </div>

                  {isCrisis && <CrisisEnableButton layout="tile" conferenceSlug={conference.slug} conferenceCommitteeId={c.id} committeeName={c.name} />}
                  {/* Actions */}
                  <div className="px-3.5 pb-3.5 pt-3 flex gap-2">
                    <button
                      onClick={() => setEditTarget(c)}
                      className="gv-lift flex-1 rounded-xl text-[12px] font-bold focus:outline-none"
                      style={{
                        minHeight: 40,
                        backgroundColor: 'transparent', color: '#1B3828',
                        border: '1.5px solid rgba(27,56,40,0.35)',
                        fontFamily: "var(--font-brand), sans-serif", cursor: 'pointer',
                      }}
                      onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = '#1B3828'; el.style.color = '#EED98A'; }}
                      onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'transparent'; el.style.color = '#1B3828'; }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => setDeleteTarget(c)}
                      title={`Delete ${c.name}`}
                      aria-label={`Delete ${c.name}`}
                      className="gv-lift flex items-center justify-center rounded-xl focus:outline-none"
                      style={{
                        minWidth: 44, minHeight: 40,
                        border: '1.5px solid rgba(139,32,32,0.32)', color: '#8B2020', backgroundColor: 'transparent',
                        cursor: 'pointer',
                      }}
                      onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = '#8B2020'; el.style.color = '#FFFFFF'; }}
                      onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.backgroundColor = 'transparent'; el.style.color = '#8B2020'; }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          )}
        </>
      )}

      {showAdd && (
        <CommitteeEditorModal
          conference={conference}
          committee={null}
          onClose={() => setShowAdd(false)}
          onSaved={() => { setShowAdd(false); loadCommittees({ silent: true }); }}
        />
      )}
      {editTarget && (
        <CommitteeEditorModal
          conference={conference}
          committee={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={() => { setEditTarget(null); loadCommittees({ silent: true }); }}
        />
      )}
      {addChairTarget && (
        <AddChairModal
          conferenceId={conference.id}
          committee={addChairTarget}
          committees={committees}
          onClose={() => setAddChairTarget(null)}
          onDone={() => { setAddChairTarget(null); loadCommittees({ silent: true }); }}
          onInvited={name => showFlash(`Invite sent to ${name}`)}
          onAssign={app => handleAssignChair(addChairTarget, app)}
        />
      )}
      {deleteTarget && (
        <ConfirmModal
          title="Delete This Committee?"
          body={<><b style={{ fontWeight: 800, color: '#1C1410' }}>{deleteTarget.name}</b> and its live session are deleted, with every delegate, document, message, country slot and allocation. Applicants are kept and go back to unassigned. This can&apos;t be undone{crisisFate?.id === deleteTarget.id && <span style={{ display: 'block', marginTop: 8, fontWeight: 700, color: '#1C1410' }}>{crisisFate.line}</span>}</>}
          confirmLabel="Delete committee"
          danger
          onConfirm={() => handleDeleteCommittee(deleteTarget)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
      {confirmModal}
    </div>
  );
}
