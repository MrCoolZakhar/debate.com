'use client';

// ─────────────────────────────────────────────────────────────────────────────
// src/components/scoreboard/HistoryTab.tsx
//
// THE SESSION, IN THE ORDER IT HAPPENED — the Scoreboard's third tab, beside
// Ranking and Matrix.
//
// The Ranking and Matrix tabs both answer "who did how much". Neither can answer
// "what actually happened in that caucus", which is the question a chair is asked
// at the closing ceremony and the one an awards decision has to survive. This tab
// answers it: every debate segment of the session, newest first, and under each
// one every speech that was given in it — who spoke, for how long, and what the
// chairs wrote about it, with the author's name on the note.
//
// A SEGMENT IS A MOTION'S DEBATE. `buildSessionHistory` (src/lib/sessionHistory.ts)
// derives them from the log: a run of speeches sharing a speaking context and a
// topic is one segment (a caucus, or a stretch of the General Speakers' List).
// The header says only which kind of debate it was, when, and how long was
// spoken; each row says who spoke, when and for how long, with the chair comment
// inline. No topic is printed (17 Sep 2026, owner): the caucus purpose rides in
// the header's tooltip only.
// Rights of reply, manual awards and the Commenters' unmoderated-caucus notes sit in the
// segment that was running when they happened, in time order with the speeches.
//
// DEC 2026 (owner): MOTIONS ARE NOT ROWS OF A SEGMENT. Each one is a single very compact line
// BETWEEN the segments (`buildHistoryTimeline`), so a GSL stretch reads as speeches only. A
// YIELD is part of the speech it belongs to: the yielder's row says "yielded 0:32 to X", the
// next delegate's row "+0:32 yielded by X", and time yielded to another delegation is a
// speech-style row of its own right after. A POI is a "POI" mark with the raiser's round flag
// on the speech it was raised on.
//
// NEWEST FIRST, THROUGHOUT (17 Sep 2026, owner: "the most recent at the top").
// The segments read newest first, and so do the rows inside each one. Nothing else
// in the scoreboard reads the other way: a delegation's profile timeline has always
// been newest first.
//
// THE COMMENTS ARE EDITABLE IN PLACE. A chair clicks their OWN note and corrects it
// (`EditableNote`); another chair's note is read-only and says whose it is on hover.
//
// COLLAPSIBLE, NEWEST OPEN. The segment the committee is in (or has just left) is
// expanded on arrival and every older one is closed, because that is the one a
// chair opening the board is almost always looking for. Opening another leaves
// this one open: comparing two caucuses is a real thing chairs do.
//
// CHAIR-PRIVATE. Chair notes are rendered here. Mounted only by
// `ScoreboardPanel`, which is mounted only by `/chair/[code]`. A delegate surface
// must never import this (CLAUDE.md §2).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import {
  ChevronRight, ListOrdered, Gavel, Users, MicVocal, CircleDot, Clock, MessagesSquare,
  Check, X, CornerDownRight, Hourglass,
  type LucideIcon,
} from 'lucide-react';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import { SOFT, RED, CARD_BORDER_COLOR } from '@/components/scoreboardTokens';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { HoverHint } from '@/components/HoverHint';
import { getCountryDisplayName } from '@/lib/countries';
import SeatName from '@/components/SeatName';
import { formatSpeakingTime } from '@/lib/conferenceScoreboard';
import { useLanguage, useT } from '@/contexts/LanguageContext';
import type { Committee } from '@/lib/types';
import type { FeedbackEntry } from '@/lib/committeeService';
import {
  buildHistoryTimeline, type HistorySpeech, type HistoryEvent,
  type SegmentKind, type MotionStatus,
} from '@/lib/sessionHistory';
import { describeMotion } from '@/lib/motionLog';
import { motionNames } from '@/lib/committeeFlags';
import { floorName } from '@/lib/floorName';
import { eventIcon, TINT } from './SessionScoreboardParts';
import EditableNote from './EditableNote';
import { manualAuthorKey } from '@/lib/sessionScoreboard';

const KIND_ICON: Record<SegmentKind, LucideIcon> = {
  'speakers-list': ListOrdered,
  'moderated-caucus': Gavel,
  'unmoderated-caucus': Users,
  'tour-de-table': MicVocal,
  consultation: MessagesSquare,
  other: CircleDot,
};

/** How a motion line states its outcome: an icon and a plain word, never a pill (CLAUDE.md §8). */
const STATUS_LOOK: Record<Exclude<MotionStatus, 'unknown'>, { icon: LucideIcon; color: string; key: 'sb_hist_motion_passed' | 'sb_hist_motion_rejected' | 'sb_hist_motion_failed' | 'sb_hist_motion_fell' | 'sb_hist_motion_pending' }> = {
  passed: { icon: Check, color: '#1B3828', key: 'sb_hist_motion_passed' },
  rejected: { icon: X, color: RED, key: 'sb_hist_motion_rejected' },
  failed: { icon: X, color: RED, key: 'sb_hist_motion_failed' },
  fell: { icon: CornerDownRight, color: SOFT, key: 'sb_hist_motion_fell' },
  pending: { icon: Hourglass, color: '#8B5A20', key: 'sb_hist_motion_pending' },
};

export default function HistoryTab({ committee, feedback, manualAuthors }: {
  committee: Committee;
  /** The panel's feedback rows, minus document-introduction notes (`isDocumentNote`),
   *  which belong to no speech. Chair-private. */
  feedback: FeedbackEntry[];
  /** Who made each manual award / deduction (`manualAuthorIndex`); optional. */
  manualAuthors?: Map<string, string>;
}) {
  const t = useT();
  const { language } = useLanguage();
  const dateLocale = language === 'en' ? 'en-GB' : language;

  const timeline = useMemo(() => buildHistoryTimeline(committee, feedback), [committee, feedback]);
  const segments = useMemo(
    () => timeline.flatMap((it) => (it.kind === 'segment' ? [it.seg] : [])),
    [timeline],
  );

  // `null` = nobody has pressed anything yet, so the newest segment reads as open
  // and the rest as closed. Materialised on the first press. Deriving it this way
  // rather than in an effect keeps the default correct when the log grows under a
  // chair's hands (a speech landing must not collapse what they are reading) and
  // costs no cascading render.
  const [openIds, setOpenIds] = useState<Set<string> | null>(null);
  const isOpen = (id: string, i: number) => (openIds ? openIds.has(id) : i === 0);
  const toggle = (id: string) => setOpenIds((prev) => {
    const next = new Set(prev ?? (segments.length ? [segments[0].id] : []));
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const stamp = (iso: string) => (iso
    ? new Date(iso).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })
    : '');

  const kindLabel = (k: SegmentKind): string => {
    switch (k) {
      case 'speakers-list': return floorName(committee, t('sb_hist_seg_gsl'));
      case 'moderated-caucus': return t('sb_hist_seg_moderated');
      case 'unmoderated-caucus': return t('sb_hist_seg_unmoderated');
      case 'tour-de-table': return t('sb_hist_seg_tour');
      // No dedicated key: the committee's own (renamed or localized) motion name.
      case 'consultation': return motionNames(committee, language).consultation;
      default: return t('sb_hist_seg_other');
    }
  };

  const eventLabel = (e: HistoryEvent): string => {
    switch (e.type) {
      case 'motion-raised': return t('sb_hist_motion_raised');
      case 'right-of-reply': return t('sb_hist_right_of_reply');
      case 'yield': {
        const s = Math.max(0, Math.round(e.seconds ?? 0));
        const time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        return t('sb_hist_yield').replace('{time}', time).replace('{to}', getCountryDisplayName(e.to ?? '', language));
      }
      case 'manual-award':
      case 'manual-deduct': {
        const action = e.type === 'manual-award' ? t('sb_hist_award') : t('sb_hist_deduct');
        const by = manualAuthors?.get(manualAuthorKey(e.country, e.timestamp, e.type));
        return by ? t('sb_adjust_by').replace('{action}', action).replace('{name}', by) : action;
      }
      default: return e.note || e.type;
    }
  };

  if (timeline.length === 0) {
    return (
      <p style={{ fontFamily: OUTFIT, fontSize: 13, color: SOFT, textAlign: 'center', padding: '40px 0', textWrap: 'pretty' }}>
        {t('sb_hist_empty')}
      </p>
    );
  }

  // ── One speech: who, how long, when, and what the chairs wrote ──────────
  // No context label and no topic on the row (17 Sep 2026, owner): the segment
  // header already says GSL or moderated caucus, and repeating the committee
  // topic or the caucus purpose on every line was noise. The chair comment sits
  // where the topic used to be.
  // The marks that belong to a speech and so share its line (Dec 2026, owner): time yielded to
  // it by the previous speaker, the POIs raised on it, and time it yielded away. One small row
  // under the name; nothing is drawn when the speech has none of them.
  const mm = (secs: number) => {
    const v = Math.max(0, Math.round(secs));
    return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
  };
  const markStyle: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, fontFamily: OUTFIT, fontSize: 11, color: SOFT, lineHeight: 1.2 };
  const markFlag = (country: string, hint: string, key?: string) => (
    <HoverHint key={key} text={hint}>
      <span className="inline-flex"><SeatCircleFlag country={country} size={14} decorative /></span>
    </HoverHint>
  );
  const renderSpeechMarks = (s: HistorySpeech) => {
    if (!s.yieldedBy && s.pois.length === 0 && !s.yieldedTo) return null;
    return (
      <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 3, marginBlockStart: 1 }}>
        {s.yieldedBy && (
          <span style={markStyle}>
            {t('sb_hist_yielded_by').replace('{time}', mm(s.yieldedBy.seconds))}
            {markFlag(s.yieldedBy.country, getCountryDisplayName(s.yieldedBy.country, language))}
          </span>
        )}
        {s.pois.length > 0 && (
          <span style={markStyle}>
            <span style={{ fontWeight: 800, letterSpacing: '0.06em', color: NEU.forest }}>{t('sb_hist_poi')}</span>
            {s.pois.map((p) => markFlag(p.country, t('sb_hist_poi_by').replace('{country}', getCountryDisplayName(p.country, language)), p.id))}
          </span>
        )}
        {s.yieldedTo && (
          <span style={markStyle}>
            {t('sb_hist_yielded_to').replace('{time}', mm(s.yieldedTo.seconds))}
            {markFlag(s.yieldedTo.country, getCountryDisplayName(s.yieldedTo.country, language))}
          </span>
        )}
      </span>
    );
  };

  const renderSpeech = (s: HistorySpeech) => (
    <li style={{ display: 'flex', gap: 10, paddingBlock: 7, borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}` }}>
      <SeatCircleFlag country={s.country} size={26} decorative style={{ marginBlockStart: 1 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 10, minHeight: 26 }}>
          <SeatName
            name={getCountryDisplayName(s.country, language)}
            max={26}
            style={{ flex: 1, minWidth: 0, fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: NEU.ink, lineHeight: 1.25, alignSelf: 'center' }}
          />
          <span style={{ flexShrink: 0, alignSelf: 'center', fontFamily: OUTFIT, fontSize: 11, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
            {stamp(s.timestamp)}
          </span>
          <span
            style={{
              flexShrink: 0, alignSelf: 'center', minWidth: 52, textAlign: 'end',
              fontFamily: OUTFIT, fontWeight: 800, fontSize: 12.5, color: NEU.forest,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatSpeakingTime(s.seconds)}
          </span>
        </span>
        {renderSpeechMarks(s)}
        {/* A chair's own comment edits in place here (EditableNote); another
            chair's is read-only and says whose it is on hover. */}
        {s.notes.map((n) => (
          <EditableNote key={n.id} id={n.id} content={n.content} author={n.chairName} style={{ marginBlockStart: 2 }} />
        ))}
      </span>
    </li>
  );

  // ── A motion: who raised it, what it was, how it ended ────────────────────
  // Indented under the segment's speeches' flag column, so a motion reads as a procedural
  // line rather than as a speech (owner, 18 Sep 2026).
  const renderMotion = (e: HistoryEvent) => {
    const m = e.motion!;
    const byChair = !e.country || e.country === '__chair__';
    const what = describeMotion(committee, m, language) ?? t('sb_hist_motion_raised');
    const look = m.status !== 'unknown' ? STATUS_LOOK[m.status] : null;
    const who = byChair ? t('sb_hist_motion_chair') : getCountryDisplayName(e.country, language);
    return (
      <li style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBlock: 6, paddingInlineStart: 14, borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}` }}>
        {byChair ? (
          <span aria-hidden className="inline-flex items-center justify-center" style={{ width: 20, height: 20, borderRadius: 999, flexShrink: 0, backgroundColor: TINT.forest.bg, color: TINT.forest.fg }}>
            <Gavel size={11} strokeWidth={2.4} />
          </span>
        ) : (
          <SeatCircleFlag country={e.country} size={20} decorative />
        )}
        <span
          style={{ flex: 1, minWidth: 0, fontFamily: OUTFIT, fontSize: 12.5, color: NEU.ink, overflowWrap: 'anywhere', lineHeight: 1.25 }}
          title={`${who} · ${what}`}
        >
          <strong style={{ fontWeight: 700 }}>{who}</strong>
          <span style={{ color: SOFT }}>{' · '}</span>
          {what}
        </span>
        {look && (
          <span className="inline-flex items-center gap-1" style={{ flexShrink: 0, fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: look.color }}>
            <look.icon size={12} strokeWidth={2.6} aria-hidden />
            {t(look.key)}
          </span>
        )}
        <span style={{ flexShrink: 0, minWidth: 40, textAlign: 'end', fontFamily: OUTFIT, fontSize: 11, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
          {stamp(e.timestamp)}
        </span>
      </li>
    );
  };

  // ── A motion between segments: ONE very compact line (Dec 2026, owner): the raiser's small
  // flag, the motion, how it ended, the time. No row padding, small type.
  const renderMotionLine = (e: HistoryEvent) => {
    const m = e.motion!;
    const byChair = !e.country || e.country === '__chair__';
    const what = describeMotion(committee, m, language) ?? t('sb_hist_motion_raised');
    const look = m.status !== 'unknown' ? STATUS_LOOK[m.status] : null;
    const who = byChair ? t('sb_hist_motion_chair') : getCountryDisplayName(e.country, language);
    return (
      <li style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBlock: 2.5 }}>
        {byChair ? (
          <span aria-hidden className="inline-flex items-center justify-center" style={{ width: 14, height: 14, borderRadius: 999, flexShrink: 0, backgroundColor: TINT.forest.bg, color: TINT.forest.fg }}>
            <Gavel size={8} strokeWidth={2.6} />
          </span>
        ) : (
          <SeatCircleFlag country={e.country} size={14} decorative />
        )}
        <span style={{ flex: 1, minWidth: 0, fontFamily: OUTFIT, fontSize: 11, color: SOFT, overflowWrap: 'anywhere', lineHeight: 1.25 }}>
          <strong style={{ fontWeight: 700, color: NEU.ink }}>{who}</strong>
          {' · '}
          {what}
        </span>
        {look && (
          <span className="inline-flex items-center gap-0.5" style={{ flexShrink: 0, fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 700, color: look.color }}>
            <look.icon size={10} strokeWidth={2.7} aria-hidden />
            {t(look.key)}
          </span>
        )}
        <span style={{ flexShrink: 0, minWidth: 34, textAlign: 'end', fontFamily: OUTFIT, fontSize: 10.5, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
          {stamp(e.timestamp)}
        </span>
      </li>
    );
  };

  // ── Time yielded to ANOTHER delegation: a speech-style row of its own, right after the
  // yielder's, marked as yielded time (the recipient had no speech row to carry it).
  const renderYieldRow = (e: HistoryEvent) => (
    <li style={{ display: 'flex', gap: 10, paddingBlock: 7, borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}` }}>
      <SeatCircleFlag country={e.to ?? ''} size={26} decorative style={{ marginBlockStart: 1 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 10, minHeight: 26 }}>
          <SeatName
            name={getCountryDisplayName(e.to ?? '', language)}
            max={26}
            style={{ flex: 1, minWidth: 0, fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, color: NEU.ink, lineHeight: 1.25, alignSelf: 'center' }}
          />
          <span style={{ flexShrink: 0, alignSelf: 'center', fontFamily: OUTFIT, fontSize: 11, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
            {stamp(e.timestamp)}
          </span>
          <span style={{ flexShrink: 0, alignSelf: 'center', minWidth: 52, textAlign: 'end', fontFamily: OUTFIT, fontWeight: 800, fontSize: 12.5, color: NEU.forest, fontVariantNumeric: 'tabular-nums' }}>
            {mm(e.seconds ?? 0)}
          </span>
        </span>
        <span style={{ display: 'flex', marginBlockStart: 1 }}>
          <span style={markStyle}>
            {t('sb_hist_yielded_by_plain')}
            {markFlag(e.country, getCountryDisplayName(e.country, language))}
          </span>
        </span>
      </span>
    </li>
  );

  // ── A note a Commenter wrote on a delegation during an unmoderated caucus: compact, the
  // delegation's flag and name, then the note (editable by its author, like any chair note).
  const renderCaucusNote = (e: HistoryEvent) => (
    <li style={{ display: 'flex', gap: 10, paddingBlock: 6, borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}` }}>
      <SeatCircleFlag country={e.country} size={22} decorative style={{ marginBlockStart: 1 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <SeatName
            name={getCountryDisplayName(e.country, language)}
            max={26}
            style={{ minWidth: 0, fontFamily: OUTFIT, fontWeight: 700, fontSize: 12.5, color: NEU.ink, lineHeight: 1.25 }}
          />
          <span style={{ fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: SOFT }}>{t('sb_hist_note')}</span>
          <span style={{ marginInlineStart: 'auto', flexShrink: 0, fontFamily: OUTFIT, fontSize: 11, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
            {stamp(e.timestamp)}
          </span>
        </span>
        {(e.notes ?? []).map((n) => (
          <EditableNote key={n.id} id={n.id} content={n.content} author={n.chairName} style={{ marginBlockStart: 2 }} />
        ))}
      </span>
    </li>
  );

  // ── A right of reply, a manual adjustment ─────────────────────────────────
  const renderEvent = (e: HistoryEvent) => {
    if (e.type === 'motion' && e.motion) return renderMotion(e);
    if (e.type === 'yield' && e.mode === 'other' && e.sortAt && e.to) return renderYieldRow(e);
    if (e.type === 'caucus-note') return renderCaucusNote(e);
    const Icon = eventIcon(e.type);
    const signed = e.type === 'manual-deduct' ? -Math.abs(e.value ?? 0) : e.type === 'manual-award' ? Math.abs(e.value ?? 0) : null;
    return (
      <li style={{ display: 'flex', alignItems: 'center', gap: 10, paddingBlock: 7, borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}` }}>
        {/* Same 26px column as a speech row's flag, so every row lines up. */}
        <span aria-hidden className="inline-flex items-center justify-center" style={{ width: 26, flexShrink: 0, color: SOFT }}>
          <Icon size={14} strokeWidth={2.3} />
        </span>
        <span style={{ flex: 1, minWidth: 0, fontFamily: OUTFIT, fontSize: 12.5, color: NEU.ink, overflowWrap: 'anywhere', lineHeight: 1.25 }}>
          <strong style={{ fontWeight: 700 }}>{getCountryDisplayName(e.country, language)}</strong>
          {` · ${eventLabel(e)}`}
          {e.note && e.type.startsWith('manual') ? <span style={{ color: SOFT }}>{` · ${e.note}`}</span> : null}
        </span>
        <span style={{ flexShrink: 0, fontFamily: OUTFIT, fontSize: 11, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
          {stamp(e.timestamp)}
        </span>
        <span style={{ flexShrink: 0, minWidth: 52, textAlign: 'end', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: signed != null && signed < 0 ? RED : NEU.forest }}>
          {signed != null ? `${signed < 0 ? '' : '+'}${signed}` : ''}
        </span>
      </li>
    );
  };
  // A right of reply carries the notes the Commenters wrote on it in the comment dock.
  const renderEventWithNotes = (e: HistoryEvent) => (e.notes?.length && e.type !== 'caucus-note' ? (
    <>
      {renderEvent(e)}
      <li style={{ paddingInlineStart: 36, paddingBlock: 4, borderBlockEnd: `1px solid ${CARD_BORDER_COLOR}` }}>
        {e.notes.map((n) => (
          <EditableNote key={n.id} id={n.id} content={n.content} author={n.chairName} />
        ))}
      </li>
    </>
  ) : renderEvent(e));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {timeline.map((item, ti) => {
        // A motion is one tight line between the segments; a run of them reads as one block.
        if (item.kind === 'motion') {
          if (ti > 0 && timeline[ti - 1].kind === 'motion') return null;
          const run: HistoryEvent[] = [];
          for (let k = ti; k < timeline.length; k++) {
            const it = timeline[k];
            if (it.kind !== 'motion') break;
            if (it.event.motion) run.push(it.event);
          }
          if (run.length === 0) return null;
          return (
            <ol key={`m-${run[0].id}`} style={{ listStyle: 'none', margin: 0, paddingBlock: 0, paddingInline: 4 }}>
              {run.map((ev) => (
                <React.Fragment key={ev.id}>{renderMotionLine(ev)}</React.Fragment>
              ))}
            </ol>
          );
        }
        const seg = item.seg;
        const i = segments.indexOf(seg);
        const open = isOpen(seg.id, i);
        const Icon = KIND_ICON[seg.kind];
        // One stream, NEWEST FIRST — speeches and events interleaved, the most
        // recent at the top (17 Sep 2026, owner). The segments themselves already
        // read that way (`buildSessionHistory` returns them reversed) and a
        // delegation's profile timeline always did, so the rows inside a segment
        // were the one place still running oldest-first: opening the caucus a
        // chair had just left put its last speech at the bottom of the list.
        const items: ({ kind: 'speech'; at: string; s: HistorySpeech } | { kind: 'event'; at: string; e: HistoryEvent })[] = [
          ...seg.speeches.map((s) => ({ kind: 'speech' as const, at: s.timestamp, s })),
          ...seg.events
            .filter((e) => e.type !== 'motion' && !(e.type === 'yield' && e.folded))
            .map((e) => ({ kind: 'event' as const, at: e.sortAt ?? e.timestamp, e })),
        ].sort((a, b) => (b.at || '').localeCompare(a.at || ''));

        return (
          <section
            key={seg.id}
            style={{
              backgroundColor: NEU.surface, border: `1px solid ${CARD_BORDER_COLOR}`,
              // Concentric: the 14px card holds 10px note cards inside 12px padding.
              borderRadius: 14, boxShadow: open ? NEU.outSm : 'none', overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => toggle(seg.id)}
              aria-expanded={open}
              className="w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] gv-sb-seg"
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'start',
                background: open ? 'rgba(27,56,40,0.05)' : 'transparent', border: 'none',
                cursor: 'pointer', paddingInline: 12, paddingBlock: 10, minHeight: 52,
              }}
            >
              <span
                aria-hidden
                className="inline-flex items-center justify-center"
                style={{ width: 30, height: 30, borderRadius: 10, flexShrink: 0, backgroundColor: TINT.forest.bg, color: TINT.forest.fg }}
              >
                <Icon size={15} strokeWidth={2.4} />
              </span>
              {/* Just the kind of debate and when it opened. The caucus purpose
                  (or the committee topic) is in the tooltip, never on screen:
                  the owner asked for it not to be repeated. */}
              <span style={{ flex: 1, minWidth: 0 }} title={seg.topic || undefined}>
                <span style={{ display: 'block', fontFamily: OUTFIT, fontWeight: 800, fontSize: 13.5, color: NEU.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {kindLabel(seg.kind)}
                </span>
                {seg.startedAt && (
                  <span style={{ display: 'block', fontFamily: OUTFIT, fontSize: 11, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
                    {seg.endedAt && stamp(seg.endedAt) !== stamp(seg.startedAt)
                      ? `${stamp(seg.startedAt)} – ${stamp(seg.endedAt)}`
                      : stamp(seg.startedAt)}
                  </span>
                )}
              </span>
              {seg.totalSeconds > 0 && (
                <span
                  className="inline-flex items-center gap-1"
                  style={{ flexShrink: 0, fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: NEU.forest, fontVariantNumeric: 'tabular-nums' }}
                  title={t('sb_stat_speaking_time')}
                >
                  <Clock size={12} strokeWidth={2.4} aria-hidden style={{ color: SOFT }} />
                  {formatSpeakingTime(seg.totalSeconds)}
                </span>
              )}
              <ChevronRight
                size={15} aria-hidden
                style={{ flexShrink: 0, color: SOFT, transform: open ? 'rotate(90deg)' : 'none', transition: `transform 160ms ${EASE}` }}
              />
            </button>
            {open && (
              <div style={{ paddingInline: 12, paddingBlockEnd: 10, borderBlockStart: `1px solid ${CARD_BORDER_COLOR}` }}>
                {items.length === 0 ? (
                  <p style={{ fontFamily: OUTFIT, fontSize: 12, color: SOFT, paddingBlock: 12 }}>{t('sb_hist_no_speeches')}</p>
                ) : (
                  <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {items.map((it, k) => (
                      <React.Fragment key={k}>
                        {it.kind === 'speech' ? renderSpeech(it.s) : renderEventWithNotes(it.e)}
                      </React.Fragment>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
