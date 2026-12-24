'use client';

// ─────────────────────────────────────────────────────────────────────────────
// The per-committee scoreboard, opened from a live-status card.
//
// The owner's ask, verbatim: the scoreboard should not be its own dashboard tab;
// it should open when you click a committee in live status, and clicking Points
// should open the same scoreboard the chairs see, with full delegate performance
// detail. And (23 Sep 2026): "Amend this to be the absolute same."
//
// It computes NOTHING and renders the chair's own board: `SessionScoreboardBoard`
// (./SessionBoard) is the chair's `ScoreboardPanel` body — Ranking (header sorting, round flags, the chair's score cell, `DelegateProfile`
// on expand), Matrix and History — minus the Moderator's manual points and note
// editing, because an organiser observes and never scores. The session is read by
// `useSessionCommittee` through the chair page's own loaders.
// ─────────────────────────────────────────────────────────────────────────────

import { OUTFIT } from '@/components/neu';
import { LogoDisc } from '@/components/LogoDisc';
import { type LiveCommittee, ModalHead, ModalShell, RoomHeadline } from './LiveModals';
import { committeeIdentity } from './cardModel';
import { SessionScoreboardBoard, SessionLoadState } from './SessionBoard';
import { useSessionCommittee } from './useSessionCommittee';
import { SOFT } from './tokens';

export function CommitteeScoreboardModal({
  data,
  onClose,
}: {
  data: LiveCommittee;
  onClose: () => void;
}) {
  const { title, subtitle, mono } = committeeIdentity(data.conf);
  const live = useSessionCommittee(data.session?.code ?? null);
  const double = (data.conf.delegationSize ?? 1) >= 2;

  return (
    <ModalShell onClose={onClose} maxWidth={880}>
      <ModalHead
        mark={<LogoDisc src={data.conf.logoUrl} size={64} fallbackText={mono} alt={title} />}
        title={`${title} Scoreboard`}
        lines={[subtitle]}
      />
      {data.session && <div className="mb-5"><RoomHeadline data={data} /></div>}
      {double && (
        <p style={{ margin: '0 0 20px', color: SOFT, fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.45, maxWidth: 620 }}>
          Countries are shared here: each row is one delegation of {data.conf.delegationSize} delegates,
          scored together because the chairs score the country.
        </p>
      )}

      <SessionLoadState loading={live.loading && !live.data} error={live.error} hasSession={!!data.session}>
        {live.data && <SessionScoreboardBoard committee={live.data.committee} feedback={live.data.feedback} showChips={false} />}
      </SessionLoadState>
    </ModalShell>
  );
}
