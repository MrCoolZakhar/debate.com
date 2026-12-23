import { useState, useEffect, useCallback, useRef } from 'react';
import { Plus, X, Clock, Send, UserRound } from 'lucide-react';
import { OUTFIT } from '@/components/neu';
import ProfileLink from '@/components/ProfileLink';
import Portal from '@/components/Portal';
import { pendingInviteName, type PendingChairInvite } from '@/lib/chairInvites';
import { chairTitleLabel } from '@/lib/chairTitles';
import { EASE, type DisplayChair } from './committeeTypes';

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
export type DaisMember =
  | { kind: 'chair'; key: string; name: string; avatarUrl: string | null; userId: string | null; index: number; title: string | null; typed: boolean }
  | { kind: 'invite'; key: string; name: string; avatarUrl: string | null; invite: PendingChairInvite; title: string | null };

/** Merges the seated dais and this committee's pending invites into one
 *  ordered row. `linkable` is the usual index-alignment guard: display_chairs
 *  and chair_user_ids are separate arrays correlated only by position. */
export function buildDaisMembers(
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

export function DaisRow({ members, size, showNames, onAdd, onRemoveChair, onResendInvite, onRevokeInvite }: DaisRowProps) {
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
