'use client';
// Gavelling Crisis: a dead, arrested or missing character, shown as review rule 8 says (docs/crisis/review-round-1.md) and round 2
// (14 Dec 2026): the character's own picture, greyed, with a white status icon (a skull for the dead) over it, never red. When it can be clicked, a hint says
// "Assign a character" and the click opens the give-a-character flow. SpareSuggestions is the spare characters laid out right under it.

import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError } from '@/lib/crisis/api';
import { placeDelegate } from '@/lib/crisis/placeDelegate';
import type { Character, Member } from '@/lib/crisis/types';
import { Avatar, CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { StatusIcon } from '../character/characterStatus';
import { freeCharacters } from '../character/SpareOffer';

export function GonePicture({ char, size = 54, color, onClick, expanded, hint = 'Assign a character' }: {
  char: Character; size?: number; color?: string; onClick?: () => void; expanded?: boolean; /** The hover hint when it can be clicked. */ hint?: string;
}) {
  const { core } = useCrisis();
  const tone = color ?? core.cabinets.find((c) => c.id === char.cabinet_id)?.color ?? CK.inkSoft;
  const mark = Math.round(size * 0.5);
  // Round 2 (owner, 14 Dec 2026): the picture goes grey and a plain WHITE icon sits over it. Never red, no coloured disc behind the icon.
  const pic = (
    <span style={{ position: 'relative', display: 'inline-block', lineHeight: 0, width: size, height: size, flex: 'none', borderRadius: '50%' }}>
      <span style={{ lineHeight: 0, filter: 'grayscale(1) brightness(0.9)', opacity: 0.8, display: 'inline-block' }}><Avatar name={char.name} src={char.picture_url} size={size} color={tone} /></span>
      <span aria-hidden style={{ position: 'absolute', inset: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'rgba(60,60,60,0.42)', color: '#FFFFFF' }}>
        <span style={{ lineHeight: 0, filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.35))' }}><StatusIcon status={char.status} size={mark} /></span>
      </span>
    </span>
  );
  if (!onClick) return pic;
  return (
    <HoverHint text={hint}>
      <button
        type="button"
        onClick={onClick}
        aria-label={`Assign a character in place of ${char.name}`}
        aria-expanded={expanded}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
        style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', borderRadius: '50%', lineHeight: 0 }}
      >
        {pic}
      </button>
    </HoverHint>
  );
}

/** The characters nobody plays, spare ones first, as pictures with their names: a press gives that character to the delegate. */
export function SpareSuggestions({ delegate, char, onDone, max = 12, children }: {
  delegate: Member; char: Character; onDone?: () => void; max?: number; children?: ReactNode;
}) {
  const { ref, core, reloadCore } = useCrisis();
  const [busy, setBusy] = useState<string | null>(null);
  const list = freeCharacters(core.characters, core.members, char.cabinet_id).slice(0, max);
  const give = async (to: Character) => {
    if (busy) return;
    setBusy(to.id);
    try {
      const r = await placeDelegate(ref, delegate, to);
      if (!r.ok) { notifyErr(`${to.name} was just given to someone else. Pick another character`, 'crisis-spare'); await reloadCore(); return; }
      notifyOk(`${delegate.display_name} now plays ${to.name}`, 'crisis-spare');
      await reloadCore();
      onDone?.();
    } catch (e) { notifyErr(crisisError(e, 'Could not give the character.'), 'crisis-spare'); }
    finally { setBusy(null); }
  };
  const addHref = `/crisis/${ref.conf}/${ref.crisis}/characters?new=${encodeURIComponent(char.cabinet_id ?? '')}`;
  return (
    <div role="list" aria-label={`Characters for ${delegate.display_name}`} style={{ display: 'grid', gap: '10px 8px', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', fontFamily: CK.font }}>
      {list.map((s) => {
        const cab = core.cabinets.find((c) => c.id === s.cabinet_id);
        return (
          <button
            key={s.id}
            type="button"
            role="listitem"
            onClick={() => { void give(s); }}
            disabled={!!busy}
            className="flex flex-col items-center text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
            style={{ gap: 4, border: 0, background: 'transparent', cursor: busy ? 'wait' : 'pointer', padding: '4px 2px', borderRadius: 12, fontFamily: CK.font, minWidth: 0, opacity: busy && busy !== s.id ? 0.5 : 1 }}
          >
            <Avatar name={s.name} src={s.picture_url} size={52} color={cab?.color ?? CK.red} />
            <b style={{ fontSize: 12.5, lineHeight: 1.2, color: CK.ink, overflowWrap: 'anywhere' }}>{s.name}</b>
            {s.status === 'spare' && <span style={{ fontSize: 11, fontWeight: 700, color: CK.inkSoft }}>Spare</span>}
          </button>
        );
      })}
      <HoverHint text="Add a new character">
        <a href={addHref} aria-label="Add a new character" className="flex flex-col items-center justify-start focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ padding: '4px 2px', textDecoration: 'none', borderRadius: 12 }}>
          <span style={{ width: 52, height: 52, borderRadius: '50%', display: 'grid', placeItems: 'center', color: CK.forest, boxShadow: `inset 0 0 0 1.5px ${CK.hair}`, background: CK.card }}><Plus size={20} strokeWidth={1.5} aria-hidden /></span>
        </a>
      </HoverHint>
      {children}
    </div>
  );
}
