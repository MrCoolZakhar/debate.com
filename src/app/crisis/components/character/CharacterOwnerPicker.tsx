'use client';
// Gavelling Crisis: the responsible backroomer of one character, shown as their small round picture. The Crisis Director clicks it to
// pick someone else (the same write as the character pop-up: owner_member_id through saveCharacter); anyone else just sees the picture.
// The list is a Portal at fixed coordinates, flipped upward near the bottom edge, and scrolls itself.

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Check, UserRound } from 'lucide-react';
import Portal from '@/components/Portal';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, saveCharacter } from '@/lib/crisis/api';
import type { Character, Member } from '@/lib/crisis/types';
import { ROLE_LABEL } from '@/lib/crisis/types';
import { CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { StaffPic } from '../directives/directiveParts';
import { responsibleMembers } from '../command/setupKit';

const W = 252;

export default function CharacterOwnerPicker({ char, owner, size = 28, editable }: { char: Character; owner: Member | null; size?: number; editable: boolean }) {
  const { ref, core, reloadCore } = useCrisis();
  const btn = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number; maxHeight: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const people = responsibleMembers(core.members);

  const place = useCallback(() => {
    const b = btn.current;
    if (!b) return;
    const r = b.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const wanted = Math.min(320, 60 + people.length * 46);
    const up = below < wanted && above > below;
    const maxHeight = Math.max(120, Math.min(wanted, up ? above : below));
    const left = Math.max(8, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 8));
    setPos(up ? { bottom: window.innerHeight - r.top + 6, left, maxHeight } : { top: r.bottom + 6, left, maxHeight });
  }, [people.length]);

  useLayoutEffect(() => {
    if (!pos) return;
    const onResize = () => place();
    const onScroll = (e: Event) => { if (!box.current?.contains(e.target as Node)) setPos(null); };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (t && (box.current?.contains(t) || btn.current?.contains(t))) return;
      setPos(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null); };
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [pos, place]);

  const pick = async (m: Member | null) => {
    if (busy) return;
    if ((m?.id ?? null) === (owner?.id ?? null)) { setPos(null); return; }
    setBusy(true);
    try {
      await saveCharacter(ref, { id: char.id, owner_member_id: m ? m.id : null });
      notifyOk(m ? `${m.display_name} answers for ${char.name}` : `${char.name} has no backroomer`, 'crisis-characters');
      setPos(null);
      await reloadCore();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not change the backroomer.'), 'crisis-characters');
    } finally { setBusy(false); }
  };

  const hint = owner ? `Backroomer: ${owner.display_name}${editable ? '. Click to change' : ''}` : editable ? 'No backroomer yet. Click to pick one' : 'No backroomer yet';
  const face = <StaffPic member={owner} size={size} />;
  if (!editable) {
    return <HoverHint text={hint}><span role="img" aria-label={hint} style={{ display: 'inline-flex', lineHeight: 0 }}>{face}</span></HoverHint>;
  }
  return (
    <>
      <HoverHint text={hint}>
        <button
          ref={btn}
          type="button"
          onClick={(e) => { e.stopPropagation(); if (pos) setPos(null); else place(); }}
          aria-haspopup="listbox"
          aria-expanded={!!pos}
          aria-label={hint}
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.94] transition-transform"
          style={{ border: 0, padding: 0, background: 'transparent', cursor: 'pointer', borderRadius: '50%', lineHeight: 0, boxShadow: '0 0 0 2px #FFFFFF' }}
        >
          {face}
        </button>
      </HoverHint>
      {pos && (
        <Portal>
          <div
            ref={box}
            role="listbox"
            data-crisis-popover=""
            aria-label="Backroom"
            style={{
              position: 'fixed', left: pos.left, top: pos.top, bottom: pos.bottom, width: W, maxHeight: pos.maxHeight, overflowY: 'auto', zIndex: 300,
              background: CK.card, borderRadius: 16, padding: 6, fontFamily: CK.font, color: CK.ink,
              boxShadow: '0 18px 44px rgba(58,14,15,0.28), 0 0 0 1px rgba(110,30,30,0.1)',
            }}
          >
            {people.length === 0 && <p style={{ margin: 8, fontSize: 13, color: CK.inkSoft }}>No backroomers yet.</p>}
            {people.map((m) => {
              const here = m.id === owner?.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={here}
                  disabled={busy}
                  onClick={() => { void pick(m); }}
                  className="flex items-center w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] disabled:opacity-60"
                  style={{ gap: 10, border: 0, cursor: 'pointer', padding: '6px 8px', borderRadius: 10, background: here ? CK.well : 'transparent', fontFamily: CK.font }}
                >
                  <StaffPic member={m} size={30} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 13.5, color: CK.ink, overflowWrap: 'anywhere', lineHeight: 1.2 }}>{m.display_name}</b>
                    <span style={{ fontSize: 11.5, color: CK.inkSoft }}>{ROLE_LABEL[m.role]}</span>
                  </span>
                  {here && <Check size={15} strokeWidth={1.8} aria-hidden style={{ color: CK.ok, flex: 'none' }} />}
                </button>
              );
            })}
            {owner && (
              <button
                type="button"
                disabled={busy}
                onClick={() => { void pick(null); }}
                className="flex items-center w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] disabled:opacity-60"
                style={{ gap: 10, border: 0, cursor: 'pointer', padding: '6px 8px', borderRadius: 10, background: 'transparent', fontFamily: CK.font, color: CK.inkSoft, fontSize: 13, fontWeight: 700 }}
              >
                <UserRound size={18} strokeWidth={1.5} aria-hidden />
                Nobody
              </button>
            )}
          </div>
        </Portal>
      )}
    </>
  );
}
