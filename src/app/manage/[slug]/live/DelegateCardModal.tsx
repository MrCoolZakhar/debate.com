'use client';

// ─────────────────────────────────────────────────────────────────────────────
// ONE DELEGATION'S CARD — opened by clicking its flag in a live card's queue.
//
// The owner's ask: each flag in the speakers' list is clickable and opens "that
// delegate's scoreboard: a small CV of their performance in committee and who
// they are", resolving in a conference context to the ACTUAL PERSON representing
// the delegation rather than just the country name.
//
// IT COMPUTES NOTHING. Both halves are lookups into data the page already has:
//
//   • PERFORMANCE — one `ScoreboardDelegateRow` out of the conference scoreboard
//     that `CommitteeScoreboardModal` already renders. Same loader
//     (`loadConferenceScoreboard`), same row, and (23 Sep 2026) the chair's own `DelegateProfile` drill-in, so
//     the number here and the number in the committee scoreboard and the number
//     on the chair's own ScoreboardPanel cannot drift. Nothing is re-derived.
//   • THE PEOPLE — the seats of `conference_allocations` for this committee and
//     this delegation, from the index in ./allocations.
//
// DOUBLE DELEGATION IS THE NORMAL CASE HERE, not an edge case. A delegation is
// ONE seat on the floor and up to TWO people behind it, so this modal shows one
// performance record and a list of holders. That asymmetry is the whole reason
// this is a separate surface from the scoreboard table, which is per-seat.
// ─────────────────────────────────────────────────────────────────────────────

import { useMemo } from 'react';
import { NEU, OUTFIT } from '@/components/neu';
import { SeatCircleFlag } from '@/components/CircleFlag';
import PersonFace from '@/components/PersonFace';
import ProfileLink from '@/components/ProfileLink';
import {
  type ConferenceScoreboard, type ScoreboardDelegateRow,
} from '@/lib/conferenceScoreboard';
import { BigFigure, type LiveCommittee, ModalHead, ModalShell } from './LiveModals';
import { displayCountry } from '@/components/ScoreboardTable';
import { ConferenceRowProfile } from './SessionBoard';
import { committeeIdentity } from './cardModel';
import { allocationKey, type AllocationIndex, type AllocatedPerson } from './allocations';
import { SOFT, RED, AMBER_INK } from './tokens';

const H3: React.CSSProperties = { margin: 0, fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, letterSpacing: '-0.01em', color: NEU.ink };
const LINE: React.CSSProperties = { margin: 0, fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.45, color: SOFT };

/** One place of the delegation, and whoever holds it. */
function SeatRow({ person }: { person: AllocatedPerson }) {
  if (!person.name) return <p style={{ ...LINE, color: AMBER_INK, fontWeight: 600 }}>Not allocated to anyone yet</p>;
  return (
    <ProfileLink userId={person.userId} name={person.name}>
      <span className="inline-flex items-center gap-3 min-w-0">
        <PersonFace url={person.avatarUrl} name={person.name} size={40} />
        <span className="min-w-0 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 700, lineHeight: 1.25, color: NEU.ink }}>{person.name}</span>
      </span>
    </ProfileLink>
  );
}

export function DelegateCardModal({
  data,
  country,
  scoreboard,
  allocations,
  loading,
  error,
  onClose,
}: {
  data: LiveCommittee;
  country: string;
  /** The whole-conference scoreboard, loaded once by the page. */
  scoreboard: ConferenceScoreboard | null;
  /** The whole-conference allocation index, loaded once by the page. Null while
   *  it is still in flight or after it failed — the modal degrades to the
   *  delegation without its people rather than refusing to open. */
  allocations: AllocationIndex | null;
  loading: boolean;
  error: string;
  onClose: () => void;
}) {
  const { title } = committeeIdentity(data.conf);

  // `ScoreboardDelegateRow.country` is `delegates.country`, the same string the
  // speakers' list stores, so the flag we were clicked from matches it exactly.
  const row: ScoreboardDelegateRow | null = useMemo(
    () => (scoreboard?.rows ?? []).find(
      (r) => r.committeeId === data.conf.id && r.country === country,
    ) ?? null,
    [scoreboard, data.conf.id, country],
  );

  const people = allocations?.get(allocationKey(data.conf.id, country)) ?? [];
  // The committee-wide flag, mirrored from `committee_country_slots` by the
  // conferences layer. `>= 2` rather than `=== 2` so a future three-delegate
  // format does not silently read as single.
  const isDouble = (data.conf.delegationSize ?? 1) >= 2;

  const onFloor = data.currentSpeaker?.country === country;
  const gslPos = data.gslQueue.indexOf(country);
  const caucusPos = data.caucusQueue.indexOf(country);
  const seat = data.delegates.find((d) => d.country === country);
  const rollStatus = seat?.status ?? null;
  const where = onFloor
    ? 'Has the floor right now'
    : gslPos >= 0
      ? `Number ${gslPos + 1} on the speakers' list`
      : caucusPos >= 0
        ? `Number ${caucusPos + 1} in the caucus queue`
        : rollStatus === 'present-voting' ? 'Present and voting'
          : rollStatus === 'present' ? 'Present'
            : rollStatus === 'absent' ? 'Absent'
              : 'Not on the live roll';

  return (
    <ModalShell onClose={onClose} maxWidth={720}>
      <ModalHead
        mark={<SeatCircleFlag seat={{ country, logoUrl: seat?.logoUrl ?? null, groupColor: seat?.groupColor ?? null, groupShort: seat?.groupShort ?? null }} size={64} decorative fallback="initials" />}
        title={displayCountry(country)}
        lines={[title, where]}
      />

      {!loading && !error && row && (
        <div className="mb-7"><BigFigure value={String(row.headline)} words={row.headline === 1 ? 'point in this committee' : 'points in this committee'} /></div>
      )}

      {/* ── The people behind the nameplate ──
          A delegation is one seat on the floor and, with a shared country, two or three
          people. The live session tables cannot express that — `delegates` is
          UNIQUE on (committee_id, country) — so this is the only surface on the
          page where the second person can appear at all. */}
      <div className="mb-7">
        <h3 style={{ ...H3, marginBlockEnd: 10 }}>{isDouble ? 'Shared Delegation' : 'Represented By'}</h3>
        {people.length > 0 ? (
          <div className="flex flex-col items-start gap-3">
            {people.map((p) => (
              <SeatRow key={p.allocationId} person={p} />
            ))}
            {isDouble && people.length < (data.conf.delegationSize ?? 1) && (
              <p style={{ ...LINE, color: AMBER_INK }}>
                This delegation has {data.conf.delegationSize} places and only {people.length} {people.length === 1 ? 'is' : 'are'} allocated.
              </p>
            )}
          </div>
        ) : (
          // DEGRADE HONESTLY. This is common, not exceptional: 37.5% of
          // production allocations have no `user_id`, and a delegation can also
          // be on a chair's live roll while having no allocation row at all —
          // measured, chairs do edit the live roster away from the allocation
          // table (YOMUN's IPL committee is the clearest case). Saying which of
          // those it is would be a guess, so this says what is true: the link
          // could not be resolved, and the delegation still stands.
          <p style={LINE}>
            {allocations === null
              ? 'Still loading who holds this delegation.'
              : "No allocation is on file for this delegation, so it can't be matched to a person. "
                + 'The chair may have added it to the live roll directly, or it may not have been allocated yet.'}
          </p>
        )}
      </div>

      {/* ── Performance ── */}
      <h3 style={{ ...H3, marginBlockEnd: 10 }}>Performance in Committee</h3>

      {error && (
        <p style={{ ...LINE, color: RED, fontWeight: 600 }}>{error}</p>
      )}

      {loading && (
        <div className="flex flex-col gap-3 animate-pulse" aria-busy="true">
          <div style={{ height: 20, width: '60%', borderRadius: 8, backgroundColor: '#E8E6E1' }} />
          <div style={{ height: 12, borderRadius: 8, backgroundColor: '#E8E6E1' }} />
          <div style={{ height: 80, borderRadius: 12, backgroundColor: '#E8E6E1' }} />
        </div>
      )}

      {!loading && !error && !row && (
        <p style={LINE}>This delegation has not been scored in this committee yet.</p>
      )}

      {!loading && !error && row && scoreboard && (
        // The chair's own drill-in (23 Sep 2026): one line of figures, where the
        // points came from, ratings, and every speech with the chairs' comments.
        // Read only: no manual points, no note editing.
        <ConferenceRowProfile row={row} scoreboard={scoreboard} />
      )}
    </ModalShell>
  );
}
