'use client';
// Gavelling Crisis: the characters a delegate played before (owner, 22 Dec 2026: a delegate who is replaced, killed or moved can
// still view their old information). A small row of overlapping pictures opens ONE pop-up: who they were, when, and the private
// conversation of that time. Everything in it is read only. Their directives stay in My Directives.

import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { loadMyPast, type CrisisRef, type PastCharacter } from '@/lib/crisis/api';
import { Avatar, CK } from '../../crisisKit';
import CrisisDialog from './CrisisDialog';
import { STATUS_WORD } from '../character/characterStatus';

const NONE: PastCharacter[] = [];

/** Read on load and again when the character played changes; a failed read keeps what is on screen. */
export function usePastCharacters(ref: CrisisRef, characterId: string | null): PastCharacter[] {
  const [read, setRead] = useState<{ crisis: string; past: PastCharacter[] } | null>(null);
  useEffect(() => {
    let alive = true;
    loadMyPast(ref)
      .then((past) => { if (alive) setRead({ crisis: ref.id, past: Array.isArray(past) ? past : [] }); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [ref, characterId]);
  return read && read.crisis === ref.id ? read.past : NONE;
}

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

function Conversation({ messages }: { messages: PastCharacter['messages'] }) {
  if (messages.length === 0) return <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>No messages from that time.</p>;
  return (
    <ul className="flex flex-col" style={{ gap: 8, margin: 0, padding: 0, listStyle: 'none' }}>
      {messages.map((m) => (
        <li key={m.id} className="flex flex-col" style={{ alignItems: m.from_staff ? 'flex-start' : 'flex-end' }}>
          <span style={{ margin: '0 6px 2px', fontSize: 12, fontWeight: 700, color: CK.muted }}>{m.from_staff ? 'Backroom' : m.mine === false ? 'Your character' : 'You'}, {when(m.created_at)}</span>
          <span style={{ maxWidth: '82%', padding: '8px 12px', borderRadius: 16, fontSize: 14.5, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: m.from_staff ? CK.well : CK.forest, color: m.from_staff ? CK.ink : '#FFFDF8' }}>{m.body}</span>
        </li>
      ))}
    </ul>
  );
}

export default function PastCharacters({ past }: { past: PastCharacter[] }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  if (past.length === 0) return null;
  const at = Math.max(0, past.findIndex((p) => p.character_id + p.to === picked));
  const p = past[at];
  const gone = p.status === 'dead' || p.status === 'arrested' || p.status === 'missing';
  return (
    <>
      <button
        type="button"
        onClick={() => { setPicked(null); setOpen(true); }}
        className="flex items-center w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.99]"
        style={{ gap: 10, border: 0, cursor: 'pointer', fontFamily: CK.font, color: CK.ink, background: CK.card, borderRadius: 16, boxShadow: CK.shadowSm, padding: '7px 12px' }}
      >
        <span className="inline-flex items-center" aria-hidden style={{ flexShrink: 0 }}>
          {past.slice(0, 4).map((x, i) => (
            <Avatar key={x.character_id + x.to} name={x.name} src={x.picture_url} color={x.color ?? CK.red} size={28} style={{ marginLeft: i === 0 ? 0 : -10, boxShadow: '0 0 0 2px #fff' }} />
          ))}
        </span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 800 }}>Earlier characters</span>
        {past.length > 4 && <b style={{ fontSize: 12.5, fontVariantNumeric: 'tabular-nums', color: CK.inkSoft }}>+{past.length - 4}</b>}
        <ChevronRight size={15} strokeWidth={1.5} aria-hidden style={{ color: CK.red, flexShrink: 0 }} />
      </button>

      {open && (
        <CrisisDialog title="Earlier Characters" onClose={() => setOpen(false)} width={640} step={p.character_id + p.to}>
          <div className="grid" style={{ gap: 16, fontFamily: CK.font, color: CK.ink }}>
            {past.length > 1 && (
              <div role="tablist" aria-label="Earlier characters" className="flex flex-wrap" style={{ gap: 6 }}>
                {past.map((x, i) => (
                  <button
                    key={x.character_id + x.to}
                    type="button"
                    role="tab"
                    aria-selected={i === at}
                    onClick={() => setPicked(x.character_id + x.to)}
                    className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                    style={{ gap: 8, border: 0, cursor: 'pointer', fontFamily: CK.font, fontSize: 13, fontWeight: 700, borderRadius: 99, padding: '4px 12px 4px 4px', background: i === at ? CK.well : 'transparent', color: i === at ? CK.red : CK.inkSoft, textAlign: 'left' }}
                  >
                    <Avatar name={x.name} src={x.picture_url} color={x.color ?? CK.red} size={28} />
                    <span style={{ overflowWrap: 'anywhere' }}>{x.name}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center" style={{ gap: 14 }}>
              <Avatar name={p.name} src={p.picture_url} color={p.color ?? CK.red} size={72} />
              <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <b style={{ display: 'block', fontSize: 21, lineHeight: 1.2, fontWeight: 800 }}>{p.name}</b>
                {p.title && <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: CK.inkSoft }}>{p.title}</span>}
                {p.cabinet && <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: CK.inkSoft }}>{p.cabinet}</span>}
                <span style={{ display: 'block', marginTop: 3, fontSize: 12.5, color: CK.muted }}>{when(p.from)} to {when(p.to)}</span>
                {gone && <span style={{ display: 'block', marginTop: 3, fontSize: 13, fontWeight: 800, color: CK.danger }}>{STATUS_WORD[p.status]}</span>}
              </div>
            </div>

            {p.bio && <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.bio}</p>}

            <section aria-label="Private conversation">
              <h3 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 800, color: CK.red }}>Private Conversation</h3>
              <Conversation messages={p.messages ?? []} />
            </section>
          </div>
        </CrisisDialog>
      )}
    </>
  );
}
