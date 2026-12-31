'use client';
// Gavelling Crisis: a dead, arrested or missing character whose delegate still needs a new one, on the Characters page (Peter,
// 28 Dec 2026: on top, the same size as everyone, "just make them shine a little bit", with the death icon over the picture to fix it).
// Pressing the picture drops down the same list of free characters the dashboards use. Only SpareOffer writes.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Portal from '@/components/Portal';
import type { Character, Member } from '@/lib/crisis/types';
import { CK } from '../../crisisKit';
import { GonePicture } from '../directives/GonePicture';
import SpareOffer from './SpareOffer';
import { delegateLabel } from './delegateName';

const SHINE_CSS = `
@keyframes ch-shine { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
.ch-shine { position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 3px #FFFFFF, 0 0 0 5px rgba(238,217,138,0.95), 0 0 22px 7px rgba(238,200,110,0.6); animation: ch-shine 2.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .ch-shine { animation: none; } }
`;

export default function GoneFix({ char, players, size, color }: { char: Character; players: Member[]; size: number; color: string }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ left: number; top: number; maxH: number } | null>(null);
  const pic = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const W = 300;

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = pic.current?.getBoundingClientRect();
      if (!r) return;
      const top = Math.min(r.bottom + 10, window.innerHeight - 240);
      setAt({ left: Math.max(10, Math.min(r.left + r.width / 2 - W / 2, window.innerWidth - W - 10)), top, maxH: window.innerHeight - top - 12 });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { const t = e.target as Node; if (!panel.current?.contains(t) && !pic.current?.contains(t)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);

  return (
    <span ref={pic} style={{ position: 'relative', display: 'inline-block', lineHeight: 0 }}>
      <style>{SHINE_CSS}</style>
      <span aria-hidden className="ch-shine" />
      <span style={{ position: 'relative' }}><GonePicture char={char} size={size} color={color} expanded={open} hint="Give a new character" onClick={() => setOpen((o) => !o)} /></span>
      {open && at && (
        <Portal>
          <div ref={panel} role="dialog" aria-label="Give a new character" className="cm-drop"
            style={{ position: 'fixed', left: at.left, top: at.top, width: W, maxHeight: at.maxH, overflowY: 'auto', zIndex: 260, padding: 12, borderRadius: 16, background: CK.card, fontFamily: CK.font, boxShadow: `0 14px 36px rgba(58,14,15,0.28), inset 0 0 0 1px ${CK.hair}` }}>
            {players.map((m) => (
              <div key={m.id}>
                <p style={{ margin: '0 0 6px', fontSize: 13.5, lineHeight: 1.35, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>Give {delegateLabel(m, char) ?? 'the delegate'} a new character</p>
                <SpareOffer bare delegate={m} char={char} framed={false} onDone={() => setOpen(false)} />
              </div>
            ))}
          </div>
        </Portal>
      )}
    </span>
  );
}
