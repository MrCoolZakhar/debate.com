'use client';

// Today's MUNillion leaderboard (owner, 29 Nov 2026): signed-in players only, opened
// before you start or once you have finished (never mid-game; the database refuses
// with 'in_play' too). Each row is the profile's name, where they are from and the
// score. munillion_leaderboard decides who counts (no 700s, no copied keys, no
// second play from the same browser); this pop-up only draws it, read once per open.

import { useEffect, useState } from 'react';
import { openAuth } from '@/lib/authModal';
import { friendlyError } from '@/lib/friendlyError';
import { munLeaderboard, type MunBoard } from '@/lib/munillion';
import ProfileLink from '@/components/ProfileLink';
import CountryFlag from './Flag';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

export default function Leaderboard({ signedIn, preview, onClose }: { signedIn: boolean; preview: boolean; onClose: () => void }) {
  const [board, setBoard] = useState<MunBoard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    munLeaderboard(preview)
      .then((b) => { if (!cancelled) setBoard(b); })
      .catch((e) => { if (!cancelled) setError(friendlyError(e, "Couldn't load the leaderboard")); });
    return () => { cancelled = true; };
  }, [signedIn, preview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  let body: React.ReactNode;
  if (!signedIn || board?.reason === 'signin') {
    body = (
      <>
        <p className="mn-p mn-tx">Sign in to see who is on top today and put your own name on the board</p>
        <div className="mn-row is-center" style={{ marginTop: 16 }}>
          <button type="button" className="mn-btn mn-px is-gold focus:outline-none" onClick={() => openAuth({ next: '/games' })}>Sign in</button>
        </div>
      </>
    );
  } else if (error) {
    body = <p className="mn-p mn-tx">{error}</p>;
  } else if (!board) {
    body = <p className="mn-p mn-px mn-loading" role="status">Loading the board</p>;
  } else if (board.reason === 'in_play') {
    body = <p className="mn-p mn-tx">Finish today&apos;s game to see the board</p>;
  } else if (!board.ok) {
    body = <p className="mn-p mn-tx">There is no game today yet</p>;
  } else {
    const rows = board.rows ?? [];
    const me = board.me;
    const foot = !board.played
      ? 'Play today’s game to get on the board'
      : me?.place
        ? `You are #${me.place} of ${board.players ?? rows.length}`
        : me?.off_board ? 'Your score isn’t on today’s board' : null;
    body = (
      <>
        {rows.length === 0 ? (
          <p className="mn-p mn-tx">Nobody is on the board yet. Be the first</p>
        ) : (
          <ol className="mn-board-list" aria-label="Leaderboard">
            {rows.map((r) => (
              <li key={r.id} className={`mn-board-row${r.me ? ' is-me' : ''}`}>
                <span className={`mn-board-place mn-px${r.place <= 3 ? ' is-top' : ''}`}>#{r.place}</span>
                <ProfileLink userId={r.id} name={r.name} newTab className="mn-board-who">
                  {r.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="mn-board-av" src={r.avatar} alt="" width={36} height={36} loading="lazy" decoding="async" />
                  ) : (
                    <span className="mn-board-av mn-px" aria-hidden>{initials(r.name)}</span>
                  )}
                  <span style={{ minWidth: 0 }}>
                    <span className="mn-board-name mn-tx">{r.name}{r.me ? ' (you)' : ''}</span>
                    {r.country ? <span className="mn-board-from mn-tx"><CountryFlag country={r.country} size={16} />{r.country}</span> : null}
                  </span>
                </ProfileLink>
                <span className="mn-board-pts mn-px">{r.total}</span>
              </li>
            ))}
          </ol>
        )}
        {foot ? <p className="mn-board-foot mn-tx">{foot}</p> : null}
      </>
    );
  }

  return (
    <div className="mn-modal-back" role="presentation" onClick={onClose}>
      <div className="mn-panel mn-modal is-board" role="dialog" aria-modal="true" aria-labelledby="mn-board-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mn-modal-x mn-px focus:outline-none" aria-label="Close" onClick={onClose}>X</button>
        {board?.game ? <div className="mn-kicker mn-px">MUNillion #{board.game.number}</div> : null}
        <h2 id="mn-board-title" className="mn-h2 mn-px">Today&apos;s Leaderboard</h2>
        {body}
      </div>
    </div>
  );
}
