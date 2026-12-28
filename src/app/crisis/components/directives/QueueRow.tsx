'use client';
// Gavelling Crisis: one directive as a queue row (the one shared look for every directive row).
// The TITLE comes first, runs the full width of the card and is the biggest text on it; it wraps and is
// never cut. The number is part of it ("13: Title"); the small badge overlapping the top edge is the CABINET's name in its colour. Under the title: the
// character on the left (round portrait, surname in bold, the character's title beneath it), and on the
// right, small: theme, kind, cabinet logo, wait time, backroomer. Clicking the portrait opens the character.
// Used by the backroom inbox and the "Waiting for a Reply" card on Command.
// A CABINET directive is drawn as design B (cabinetStamp.tsx): framed in its cabinet's colour with a faint wash of it over the card, the
// seal (no border, bigger), the number and the small CABINET stamp overlapping its top border, the name a small label on one line, the
// title big, the sender's portrait hanging on the bottom border with their name small above it and the icons and the wait to its right,
// and no backroomer (cabinet directives do not care who the responsible backroomer is).

import { Clock, MessageCircle, Pencil } from 'lucide-react';
import { VisibilityMark, visibilityOf } from './visibilityMark';
import type { Directive } from '@/lib/crisis/types';
import { Avatar, CK } from '../../crisisKit';
import { CharacterLink, CharacterName } from '../character/CharacterProfileHost';
import { seatFitFontPx } from '@/lib/seatName';
import { CabinetBadge, CabinetLogo, shortName, StaffPic, ThemeTags } from './directiveParts';
import { KIND_ICON, authorName, titleWithNo, writerOf, writingAge, writtenByOther, type Names } from './directiveKit';
import { CARD_GAP_BELOW, CabinetCrest, CabinetFoot, CabinetName, SEAL_ROW, cabinetColorOf, cabinetRing, cabinetWash, crestIndent, isCabinetDirective } from './cabinetStamp';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { useNow } from './useNow';
import { plainText } from './attachedImage';
import { HoverHint } from '@/components/HoverHint';

export const WAIT_COLOR = { ok: CK.ink, late: CK.goldDeep, very: CK.danger } as const;

export default function QueueRow({ d, names, whenLabel, sev, selected, delegateNote, onOpen, onTakeOver, compact, tight }: {
  d: Directive;
  names: Names;
  /** "14 min", "Answered 3 min ago". */
  whenLabel: string;
  /** Severity of the wait; null for answered and waiting-for-delegate rows. */
  sev: 'ok' | 'late' | 'very' | null;
  selected?: boolean;
  /** The delegate wrote back after a request for detail. */
  delegateNote?: boolean;
  onOpen: () => void;
  /** When a teammate is writing the reply: the row is greyed and offers "Take over" (moves the mark to you, then opens it). */
  onTakeOver?: () => void;
  /** Command's one-screen card: smaller portrait and title, no backroomer name. */
  compact?: boolean;
  /** The backroomer's dashboard (owner, 3 Dec 2026): a cabinet card sits closer to the one above (its seal pushed down into the card)
   *  and shows the first lines of the directive's text. */
  tight?: boolean;
}) {
  const now = useNow(60_000);
  const { memberId } = useCrisis();
  const writer = writerOf(d, names, now);
  const other = writtenByOther(d, memberId, now);
  const cab = d.cabinet_id ? names.cabinets.get(d.cabinet_id) : undefined;
  const ch = d.author_character_id ? names.characters.get(d.author_character_id) : undefined;
  const who = authorName(d, names);
  const color = cab?.color ?? CK.red;
  const KindIcon = KIND_ICON[d.kind];
  const waitColor = sev ? WAIT_COLOR[sev] : CK.inkSoft;
  const isCab = isCabinetDirective(d);
  // Command only: the first lines of the text, hidden unless the page gives the card height to spare (see `.qr-lines` in CommandPage).
  const lines = compact ? <span className="qr-lines" style={{ fontSize: 13, lineHeight: '17px', fontWeight: 500, color: CK.inkSoft, overflowWrap: 'anywhere' }}><span>{plainText(d.body).replace(/\s+/g, ' ').trim()}</span></span> : null;
  const responsible = (d.assigned_member_id ?? ch?.owner_member_id ?? null);
  const backroomer = responsible ? names.members.get(responsible) : undefined;

  if (isCab) {
    const cc = cabinetColorOf(cab);
    const ring = selected ? 3 : 2;
    const seal = compact ? 40 : SEAL_ROW;
    const padX = compact ? 12 : 14;
    // Tight: the seal hangs only a quarter of its height above the card, so the card needs that much room above it, not half.
    const hang = tight || compact; // small gaps between cards (review round 1): the seal hangs a quarter above the card, not half
    const above = hang ? Math.round(seal / 4) : Math.round(seal / 2);
    const excerpt = tight ? d.body.replace(/\s+/g, ' ').trim() : '';
    return (
      <div
        className="qr-card"
        style={{
          position: 'relative', overflow: 'visible', background: cabinetWash(cc), borderRadius: compact ? 14 : 18, minWidth: 0,
          margin: `${above + 2}px 3px ${CARD_GAP_BELOW}px`, boxShadow: cabinetRing(cc, ring, CK.shadowSm), opacity: other ? 0.62 : 1, filter: other ? 'grayscale(0.7)' : undefined,
        }}
      >
        {/* The seal, the number and the small stamp sit ON the card's top border; the submitter is not shown on the card. */}
        <CabinetCrest cabinet={cab} sealSize={seal} left={padX} stamp={compact ? 'xs' : 'row'} sealTop={hang ? -above : undefined} />
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open cabinet directive ${titleWithNo(d)}`}
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.99]"
          style={{ position: 'absolute', inset: 0, zIndex: 1, width: '100%', border: 0, background: 'transparent', borderRadius: 'inherit', cursor: 'pointer', padding: 0 }}
        />
        <div className="qr-body" style={{ position: 'relative', fontFamily: CK.font, color: CK.ink, padding: compact ? `11px ${padX}px 9px` : `13px ${padX}px 11px`, pointerEvents: 'none' }}>
          {/* The name: one line beside the seal; Command hangs the assignee's avatar on the card's top right corner, so it keeps clear of it. */}
          <CabinetName cabinet={cab} size={compact ? 12.5 : 13.5} indent={crestIndent(seal)} style={{ paddingRight: compact ? 40 : 0 }} />
          <span style={{ display: 'block', marginTop: compact ? 5 : 7, fontSize: compact ? 15.5 : 18, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{titleWithNo(d)}</span>
          {excerpt && (
            <HoverHint text={excerpt}><span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: 4, fontSize: 13.5, lineHeight: 1.45, fontWeight: 500, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{excerpt}</span></HoverHint>
          )}
          {lines}
          {/* The bottom line: the icons and the wait. */}
          <CabinetFoot marginTop={compact ? 6 : 8}>
            <VisibilityMark v={visibilityOf(d)} size="sm" />
            {delegateNote && <MessageCircle size={14} strokeWidth={1.5} aria-label="The delegate sent a note" style={{ color: '#3E6A9A' }} />}
            {d.themes.length > 0 && <ThemeTags themes={d.themes} maxChips={1} />}
            <span className="inline-flex items-center" style={{ gap: 3, fontSize: 12, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: waitColor, flex: 'none' }}>
              <Clock size={12} strokeWidth={1.6} aria-hidden />{whenLabel}
            </span>
          </CabinetFoot>
          {writer && (
            <span className="flex items-center" style={{ gap: 6, marginTop: compact ? 7 : 9, fontSize: compact ? 11.5 : 12, fontWeight: 800, color: CK.goldDeep, lineHeight: 1.25 }}>
              <StaffPic member={writer} size={compact ? 16 : 18} />
              <Pencil size={12} strokeWidth={1.6} aria-hidden style={{ flex: 'none' }} />
              <span style={{ overflowWrap: 'anywhere' }}>Being written by {writer.display_name}, {writingAge(d, now)}</span>
              {other && onTakeOver && (
                <button type="button" onClick={onTakeOver} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                  style={{ position: 'relative', zIndex: 2, pointerEvents: 'auto', marginLeft: 'auto', border: 0, borderRadius: 10, padding: '3px 9px', fontSize: compact ? 11.5 : 12, fontWeight: 800, cursor: 'pointer', background: CK.card, color: CK.forest, boxShadow: CK.shadowSm, fontFamily: CK.font }}>
                  Take over
                </button>
              )}
            </span>
          )}
        </div>
      </div>
    );
  }

  const P = compact ? 30 : 42;              // portrait, inside the row (it no longer hangs over the top corner)
  const titleSize = compact ? 15 : 18;
  const short = shortName(who);
  const nameWidth = compact ? 120 : 160;
  const bigPx = seatFitFontPx(short, nameWidth, compact ? 13 : 14.5, { lines: 1, minPx: 10 });
  const under = ch?.title?.trim() || (short !== who.trim() ? who : '');
  const shadow = selected ? `${CK.shadowSm}, 0 0 0 2px ${color}` : sev === 'very' ? `${CK.shadowSm}, 0 0 0 1px rgba(163,65,47,0.45)` : CK.shadowSm;

  const portrait = <Avatar name={who} src={ch?.picture_url} size={P} color={color} />;

  return (
    <div
      className="qr-card"
      style={{
        position: 'relative', overflow: 'visible', background: CK.card, borderRadius: compact ? 14 : 18, border: '1px solid rgba(27,56,40,0.14)', minWidth: 0,
        marginTop: compact ? 10 : 14, boxShadow: shadow, opacity: other ? 0.62 : 1, filter: other ? 'grayscale(0.7)' : undefined,
      }}
    >
      <CabinetBadge cabinet={cab} color={color} style={{ position: 'absolute', zIndex: 2, top: -10, left: 12 }} />

      {/* The whole card opens the directive: one button laid over the content; the portrait is a second button above it. */}
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open directive ${titleWithNo(d)}`}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.99]"
        style={{ position: 'absolute', inset: 0, zIndex: 1, width: '100%', border: 0, background: 'transparent', borderRadius: 'inherit', cursor: 'pointer', padding: 0 }}
      />

      <div className="qr-body" style={{ position: 'relative', fontFamily: CK.font, color: CK.ink, padding: compact ? '14px 12px 9px' : '16px 14px 11px', pointerEvents: 'none' }}>
        {/* The title runs the whole width of the card. */}
        <span style={{ display: 'block', fontSize: titleSize, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{titleWithNo(d)}</span>

        {lines}

        {/* Under it: the character (portrait, surname, title) on the left; wait, theme and backroomer small on the right. */}
        <span className="flex flex-wrap items-center" style={{ gap: '6px 10px', marginTop: compact ? 8 : 10 }}>
          <span className="flex items-center" style={{ gap: 8, flex: '1 1 130px', minWidth: 0 }}>
            {/* The portrait: its own button above the card's open button. */}
            <span style={{ flex: 'none', lineHeight: 0, position: 'relative', zIndex: 2, pointerEvents: 'auto' }}>
              <CharacterLink id={ch?.id} style={{ borderRadius: '50%', lineHeight: 0 }}>{portrait}</CharacterLink>
            </span>
            <span style={{ display: 'block', minWidth: 0, flex: 1 }}>
              <span style={{ display: 'block', fontSize: bigPx, fontWeight: 800, lineHeight: 1.2, color: CK.ink, overflowWrap: 'normal', wordBreak: 'normal' }}>
                {ch ? <span style={{ position: 'relative', zIndex: 2, pointerEvents: 'auto' }}><CharacterName id={ch.id}>{short}</CharacterName></span> : short}
              </span>
              {under && <span style={{ display: 'block', marginTop: 1, fontSize: compact ? 11 : 11.5, fontWeight: 600, lineHeight: 1.25, color: CK.muted, overflowWrap: 'anywhere' }}>{under}</span>}
            </span>
          </span>
          <span className="flex flex-wrap items-center justify-end" style={{ gap: '4px 8px', marginLeft: 'auto' }}>
            <VisibilityMark v={visibilityOf(d)} size="sm" />
            {delegateNote && <MessageCircle size={14} strokeWidth={1.5} aria-label="The delegate sent a note" style={{ color: '#3E6A9A' }} />}
            {d.themes.length > 0 && <ThemeTags themes={d.themes} maxChips={1} />}
            <KindIcon size={14} strokeWidth={1.5} aria-label={d.kind} style={{ flex: 'none', color: CK.red }} />
            <CabinetLogo cabinet={cab} size={compact ? 16 : 18} />
            <span className="inline-flex items-center" style={{ gap: 3, fontSize: 12, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: waitColor, flex: 'none' }}>
              <Clock size={12} strokeWidth={1.6} aria-hidden />{whenLabel}
            </span>
            {!compact && (
              <HoverHint text="Responsible"><span style={{ fontSize: 11.5, fontWeight: 700, color: backroomer ? CK.inkSoft : CK.muted, overflowWrap: 'anywhere' }}>
                {backroomer ? backroomer.display_name : 'Unassigned'}
              </span></HoverHint>
            )}
          </span>
        </span>
        {writer && (
          <span className="flex items-center" style={{ gap: 6, marginTop: compact ? 7 : 9, fontSize: compact ? 11.5 : 12, fontWeight: 800, color: CK.goldDeep, lineHeight: 1.25 }}>
            <StaffPic member={writer} size={compact ? 16 : 18} />
            <Pencil size={12} strokeWidth={1.6} aria-hidden style={{ flex: 'none' }} />
            <span style={{ overflowWrap: 'anywhere' }}>Being written by {writer.display_name}, {writingAge(d, now)}</span>
            {other && onTakeOver && (
              <button type="button" onClick={onTakeOver} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                style={{ position: 'relative', zIndex: 2, pointerEvents: 'auto', marginLeft: 'auto', border: 0, borderRadius: 10, padding: '3px 9px', fontSize: 11.5, fontWeight: 800, cursor: 'pointer', background: CK.card, color: CK.forest, boxShadow: CK.shadowSm, fontFamily: CK.font }}>
                Take over
              </button>
            )}
          </span>
        )}
      </div>

    </div>
  );
}
