'use client';

// Today's MUNillion scoreboard (owner, 29 to 30 Nov 2026). On wide screens it stands on the side of the hall
// (SideBoard, in place of the old Scoring panel); on phones and tablets it opens as a pop-up from the
// Leaderboard button (default export). Both draw BoardBody: five rows in view, the rest of the top 100 by
// scrolling, and the player's own place pinned underneath. Places count every player who finished, guests
// included and cheaters left out; the rows name signed-in players only, at their place among everyone. Signed-in players only, and never mid-game (the
// database refuses with 'in_play' too). munillion_leaderboard decides who counts (first play only, no 700s,
// no copied keys, no second play from the same browser); this file only draws it.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Trophy } from 'lucide-react';
import { openAuth } from '@/lib/authModal';
import { friendlyError } from '@/lib/friendlyError';
import { munFinalBoard, munLeaderboard, rememberSaveAfterAuth, type MunBoard, type MunBoardRow } from '@/lib/munillion';
import ProfileLink from '@/components/ProfileLink';
import CountryFlag from './Flag';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

const fmt = (n: number) => n.toLocaleString('en-US');

function placeClass(place: number | null | undefined): string {
  if (place === 1) return ' is-gold';
  if (place === 2) return ' is-silver';
  if (place === 3) return ' is-bronze';
  return '';
}

function Avatar({ name, avatar }: { name: string; avatar: string | null | undefined }) {
  return avatar ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="mn-board-av" src={avatar} alt="" width={32} height={32} loading="lazy" decoding="async" />
  ) : (
    <span className="mn-board-av mn-px" aria-hidden>{initials(name)}</span>
  );
}

function Row({ r, rowRef }: { r: MunBoardRow; rowRef?: (el: HTMLLIElement | null) => void }) {
  return (
    <li ref={rowRef} className={`mn-board-row${r.me ? ' is-me' : ''}${placeClass(r.place)}`}>
      <span className={`mn-board-place mn-px${placeClass(r.place)}`}>{fmt(r.place)}</span>
      <ProfileLink userId={r.id} name={r.name} newTab className="mn-board-who">
        <Avatar name={r.name} avatar={r.avatar} />
        <span style={{ minWidth: 0 }}>
          <span className="mn-board-name mn-tx">{r.name}</span>
          {r.country ? <span className="mn-board-from mn-tx"><CountryFlag country={r.country} size={14} />{r.country}</span> : null}
        </span>
      </ProfileLink>
      <span className="mn-board-pts mn-px">{r.total}</span>
    </li>
  );
}

/** Reads the board once per `refreshKey` while `enabled`. finalGame: a closed game's final board (the winner pop-up). */
function useBoard(enabled: boolean, preview: boolean, refreshKey: string, finalGame?: number) {
  const [board, setBoard] = useState<MunBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (finalGame ? munFinalBoard(finalGame) : munLeaderboard(preview))
      .then((b) => { if (!cancelled) { setBoard(b); setError(null); } })
      .catch((e) => { if (!cancelled) setError(friendlyError(e, "Couldn't load the leaderboard")); });
    return () => { cancelled = true; };
  }, [enabled, preview, refreshKey, finalGame]);
  return { board, error };
}

function LockedRows() {
  return (
    <ol className="mn-board-list is-locked" aria-hidden>
      {[1, 2, 3, 4, 5].map((p) => (
        <li key={p} className={`mn-board-row${placeClass(p)}`}>
          <span className={`mn-board-place mn-px${placeClass(p)}`}>{p}</span>
          <span className="mn-board-who">
            <span className="mn-board-av" />
            <span className="mn-board-ghost" style={{ width: `${78 - p * 9}%` }} />
          </span>
          <span className="mn-board-pts mn-px">???</span>
        </li>
      ))}
    </ol>
  );
}

export function BoardBody({ signedIn, preview, playing, refreshKey, tall = false, finalGame }: {
  signedIn: boolean;
  preview: boolean;
  /** true mid-game: nothing is read and the board says when it opens */
  playing: boolean;
  refreshKey: string;
  /** the pop-up shows more rows at once */
  tall?: boolean;
  /** Draws munillion_final_board for this closed game instead of today's board. */
  finalGame?: number;
}) {
  const { board, error } = useBoard(signedIn && !playing, preview, refreshKey, finalGame);
  const listRef = useRef<HTMLOListElement>(null);
  const meRef = useRef<HTMLLIElement | null>(null);

  const scrollToMe = () => {
    const list = listRef.current;
    const row = meRef.current;
    if (!list || !row) return;
    list.scrollTo({ top: row.offsetTop - list.offsetTop - list.clientHeight / 2 + row.clientHeight / 2, behavior: 'smooth' });
    row.classList.remove('is-flash');
    void row.offsetWidth;
    row.classList.add('is-flash');
  };

  let body: ReactNode;
  let foot: ReactNode = null;
  if (!signedIn || board?.reason === 'signin') {
    body = <LockedRows />;
    foot = (
      <div className="mn-board-cta">
        <p className="mn-tx">Sign in to see who is on top and where you place</p>
        <button type="button" className="mn-btn mn-px is-gold is-small focus:outline-none" onClick={() => { rememberSaveAfterAuth(); openAuth({ title: 'Sign In to See the Leaderboard' }); }}>Sign in</button>
      </div>
    );
  } else if (playing || board?.reason === 'in_play') {
    body = <LockedRows />;
    foot = <p className="mn-board-note mn-tx">The board opens when you finish</p>;
  } else if (error) {
    body = <p className="mn-board-note mn-tx">{error}</p>;
  } else if (!board) {
    body = (
      <ol className="mn-board-list" aria-hidden>
        {[1, 2, 3, 4, 5].map((p) => <li key={p} className="mn-board-row is-skeleton"><span /><span className="mn-board-ghost" /><span /></li>)}
      </ol>
    );
  } else if (!board.ok) {
    body = <p className="mn-board-note mn-tx">There is no game today yet</p>;
  } else {
    const rows = board.rows ?? [];
    const me = board.me;
    body = rows.length === 0 ? (
      <p className="mn-board-note mn-tx">Nobody is on the board yet. Be the first</p>
    ) : (
      <ol ref={listRef} className={`mn-board-list${tall ? ' is-tall' : ''}`} aria-label="Leaderboard">
        {rows.map((r) => <Row key={r.id} r={r} rowRef={r.me ? (el) => { meRef.current = el; } : undefined} />)}
      </ol>
    );
    if (!board.played || !me) {
      foot = <p className="mn-board-note mn-tx">Play today&apos;s game to get on the board</p>;
    } else if (me.place == null) {
      foot = <p className="mn-board-note mn-tx">Your score isn&apos;t on today&apos;s board</p>;
    } else {
      const name = me.name || 'You';
      foot = (
        <div className="mn-board-me">
          <div className="mn-board-me-label mn-px">Your place out of {fmt(board.players ?? rows.length)} players</div>
          <button
            type="button"
            className={`mn-board-row is-me is-pinned${placeClass(me.place)} focus:outline-none`}
            onClick={scrollToMe}
            disabled={!me.listed}
            aria-label={me.listed ? `You are number ${me.place} of ${board.players}. Show me on the board` : `You are number ${me.place} of ${board.players}`}
          >
            <span className={`mn-board-place mn-px${placeClass(me.place)}`}>{fmt(me.place)}</span>
            <span className="mn-board-who">
              <Avatar name={name} avatar={me.avatar} />
              <span style={{ minWidth: 0 }}>
                <span className="mn-board-name mn-tx">{name}</span>
                {me.country ? <span className="mn-board-from mn-tx"><CountryFlag country={me.country} size={14} />{me.country}</span> : null}
              </span>
            </span>
            <span className="mn-board-pts mn-px">{me.total}</span>
          </button>
        </div>
      );
    }
  }

  return (
    <>
      {body}
      {foot}
    </>
  );
}

function Title({ id }: { id?: string }) {
  return (
    <div className="mn-board-head">
      <h2 id={id} className="mn-px"><Trophy size={18} strokeWidth={1.75} aria-hidden />Leaderboard</h2>
      <span className="mn-px">Today</span>
    </div>
  );
}

/** The board on the side of the hall (wide screens only; CSS hides .mn-side below 1200px). */
export function SideBoard(props: { signedIn: boolean; preview: boolean; playing: boolean; refreshKey: string }) {
  return (
    <aside className="mn-side" aria-label="Leaderboard">
      <div className="mn-panel mn-board-side">
        <Title />
        <BoardBody {...props} />
      </div>
    </aside>
  );
}

/** The pop-up for phones and tablets (opened from the Leaderboard button). */
export default function Leaderboard({ signedIn, preview, refreshKey, onClose }: { signedIn: boolean; preview: boolean; refreshKey: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="mn-modal-back" role="presentation" onClick={onClose}>
      <div className="mn-panel mn-modal is-board" role="dialog" aria-modal="true" aria-labelledby="mn-board-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="mn-modal-x mn-px focus:outline-none" aria-label="Close" onClick={onClose}>X</button>
        <Title id="mn-board-title" />
        <BoardBody signedIn={signedIn} preview={preview} playing={false} refreshKey={refreshKey} tall />
      </div>
    </div>
  );
}
