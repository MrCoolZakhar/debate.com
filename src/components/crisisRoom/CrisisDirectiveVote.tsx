'use client';

// The cabinet chair's vote on a directive, one delegation at a time (crisis setting directiveVoting = 'vote').
// Lives inside CrisisDirectiveStage in place of its footer. Moderator only (the stage never mounts it for anyone else).
// The tally is kept in localStorage `gavelling-crisis-room-vote:<code>:<directive id>` until it is recorded, so a reload
// or a closed stage never loses it. Presentation plus one write the caller owns (onRecord). Nothing per second.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Minus, X } from 'lucide-react';
import SeatName from '@/components/SeatName';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { useLanguage } from '@/contexts/LanguageContext';
import { getCountryDisplayName } from '@/lib/countries';
import type { Delegate } from '@/lib/types';
import { BRAND_FONT, FOREST, GOLD, INK, RED } from './crisisRoomKit';

type Choice = 'for' | 'against' | 'abstain';
interface Tally { order: string[]; votes: Record<string, Choice> }

export const crisisVoteKey = (code: string, directiveId: string) => `gavelling-crisis-room-vote:${code}:${directiveId}`;

/** True when a half-finished vote is stored, so the stage reopens on it. */
export function hasStoredCrisisVote(code: string, directiveId: string): boolean {
  try { return !!localStorage.getItem(crisisVoteKey(code, directiveId)); } catch { return false; }
}

function loadTally(key: string): Tally | null {
  try {
    const raw = localStorage.getItem(key);
    const p = raw ? (JSON.parse(raw) as Tally) : null;
    if (!p || !Array.isArray(p.order) || p.order.length === 0 || typeof p.votes !== 'object' || !p.votes) return null;
    return { order: p.order.filter((x) => typeof x === 'string'), votes: p.votes };
  } catch { return null; }
}
function saveTally(key: string, tally: Tally) { try { localStorage.setItem(key, JSON.stringify(tally)); } catch { /* storage full or blocked: the vote still works this visit */ } }

/** The delegations that vote: present or present and voting, observers out, A to Z. */
function votingOrder(delegates: Delegate[], language: string): string[] {
  return delegates
    .filter((d) => d.status !== 'absent' && !d.isObserver)
    .map((d) => d.country)
    .sort((a, b) => getCountryDisplayName(a, language).localeCompare(getCountryDisplayName(b, language), undefined, { sensitivity: 'base' }));
}

const CHOICES: { id: Choice; label: string; key: string; Icon: typeof Check; bg: string; fg: string }[] = [
  { id: 'for', label: 'For', key: 'F', Icon: Check, bg: FOREST, fg: GOLD },
  { id: 'against', label: 'Against', key: 'A', Icon: X, bg: RED, fg: '#FFFFFF' },
  { id: 'abstain', label: 'Abstain', key: 'S', Icon: Minus, bg: 'rgba(28,20,16,0.10)', fg: INK },
];

export default function CrisisDirectiveVote({ code, directiveId, delegates, onRecord }: {
  code: string;
  directiveId: string;
  delegates: Delegate[];
  /** Records the decision. Resolves whether it landed; on false the result screen stays so the chair can try again. */
  onRecord: (approve: boolean, note: string) => Promise<boolean>;
}) {
  const { language } = useLanguage();
  const key = crisisVoteKey(code, directiveId);
  const [tally, setTally] = useState<Tally>(() => loadTally(key) ?? { order: votingOrder(delegates, language), votes: {} });
  const [cursor, setCursor] = useState<number>(() => {
    const t = loadTally(key);
    if (!t) return 0;
    const i = t.order.findIndex((c) => !t.votes[c]);
    return i < 0 ? t.order.length : i;
  });
  const [busy, setBusy] = useState(false);
  const { order, votes } = tally;

  // The first save (a fresh vote has no stored copy yet).
  // Never an empty one: a vote opened before the roll call would stay empty for good.
  useEffect(() => { if (tally.order.length) saveTally(key, tally); }, [key, tally]);

  const counts = useMemo(() => {
    let f = 0; let a = 0; let s = 0;
    for (const c of order) { const v = votes[c]; if (v === 'for') f++; else if (v === 'against') a++; else if (v === 'abstain') s++; }
    return { f, a, s };
  }, [order, votes]);

  const cast = useCallback((choice: Choice) => {
    if (busy || cursor >= order.length) return;
    const country = order[cursor];
    setTally((t) => ({ ...t, votes: { ...t.votes, [country]: choice } }));
    setCursor((i) => i + 1);
  }, [busy, cursor, order]);
  const back = useCallback(() => { if (!busy) setCursor((i) => Math.max(0, i - 1)); }, [busy]);

  // F, A, S cast; the left arrow goes back. Not while typing, never with a modifier.
  const castRef = useRef(cast);
  const backRef = useRef(back);
  useEffect(() => { castRef.current = cast; backRef.current = back; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === 'f') { e.preventDefault(); castRef.current('for'); }
      else if (k === 'a') { e.preventDefault(); castRef.current('against'); }
      else if (k === 's') { e.preventDefault(); castRef.current('abstain'); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); backRef.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const record = async () => {
    if (busy) return;
    const passed = counts.f > counts.a;
    setBusy(true);
    const ok = await onRecord(passed, `Committee vote: ${counts.f} for, ${counts.a} against, ${counts.s} abstained`);
    setBusy(false);
    if (ok) { try { localStorage.removeItem(key); } catch { /* nothing to clear */ } }
  };

  const tallyRow = (
    <div className="flex items-baseline gap-5 tabular-nums" style={{ ...BRAND_FONT, color: INK }} aria-live="polite">
      <span><b style={{ fontSize: 28, color: FOREST }}>{counts.f}</b> <span style={{ fontSize: 14 }}>for</span></span>
      <span><b style={{ fontSize: 28, color: RED }}>{counts.a}</b> <span style={{ fontSize: 14 }}>against</span></span>
      <span><b style={{ fontSize: 28 }}>{counts.s}</b> <span style={{ fontSize: 14 }}>abstained</span></span>
    </div>
  );

  if (order.length === 0) {
    return (
      <p className="py-4" style={{ ...BRAND_FONT, fontSize: 18, color: INK }}>
        No delegations are present. Take the roll call first, then start the vote again.
      </p>
    );
  }

  // The result.
  if (cursor >= order.length) {
    const passed = counts.f > counts.a;
    return (
      <div className="flex flex-wrap items-center justify-between gap-5 py-2" style={BRAND_FONT}>
        <div>
          <div className="font-black" style={{ fontSize: 'clamp(28px, 3.4vw, 48px)', color: passed ? FOREST : RED, lineHeight: 1.05 }}>
            {passed ? 'Passed' : 'Failed'}
          </div>
          <div className="mt-2">{tallyRow}</div>
        </div>
        <div className="flex items-center gap-3">
          <button type="button" onClick={back} disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] disabled:opacity-50"
            style={{ fontSize: 16, color: FOREST, background: 'rgba(27,56,40,0.08)' }}>
            <ArrowLeft size={18} strokeWidth={1.5} aria-hidden /> Back
          </button>
          <button type="button" onClick={record} disabled={busy}
            className="px-6 py-3 rounded-2xl font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] disabled:opacity-60"
            style={{ fontSize: 18, background: FOREST, color: GOLD }}>
            {busy ? 'Recording' : 'Record the result'}
          </button>
        </div>
      </div>
    );
  }

  const country = order[cursor];
  const seat = delegates.find((d) => d.country === country);
  const mine = votes[country];
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-2" style={BRAND_FONT}>
      <div className="flex items-center gap-4 min-w-0">
        <SeatCircleFlag country={country} logoUrl={seat?.logoUrl} size={64} decorative />
        <div className="min-w-0">
          <div style={{ fontSize: 13, color: 'rgba(28,20,16,0.7)' }}>Delegation {cursor + 1} of {order.length}</div>
          <SeatName name={getCountryDisplayName(country, language)} className="font-black" style={{ fontSize: 'clamp(24px, 2.8vw, 40px)', color: INK, lineHeight: 1.05 }} />
        </div>
      </div>
      <div className="flex flex-col items-end gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={back} disabled={cursor === 0}
            className="inline-flex items-center gap-1.5 px-3 py-3 rounded-2xl font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] disabled:opacity-40"
            style={{ fontSize: 15, color: FOREST, background: 'rgba(27,56,40,0.08)' }}>
            <ArrowLeft size={18} strokeWidth={1.5} aria-hidden /> Back
          </button>
          {CHOICES.map(({ id, label, key: hot, Icon, bg, fg }) => (
            <button key={id} type="button" onClick={() => cast(id)}
              aria-keyshortcuts={hot}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97]"
              style={{ fontSize: 20, background: bg, color: fg, boxShadow: mine === id ? '0 0 0 3px #EED98A, 0 0 0 5px #1B3828' : undefined }}>
              <Icon size={20} strokeWidth={1.5} aria-hidden />
              {label}
              <span style={{ fontSize: 12, opacity: 0.7 }}>{hot}</span>
            </button>
          ))}
        </div>
        {tallyRow}
      </div>
    </div>
  );
}
