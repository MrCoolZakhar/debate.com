'use client';

// Step 6's social links as one row of network icons (Peter, 17 Dec 2026).
// A press opens a small popover ABOVE that icon with one field, Save and, when
// the network is already set, Remove. A set network is drawn filled forest with
// a small check, so the organiser sees at a glance which ones are done.
//
// It stores exactly what the step stored before: one raw string per network
// (instagram, facebook, tiktok, whatsapp, website). Nothing is normalised
// here; handleCreate still passes each value through normalizeSocialUrl.
//
// The popover is portaled at fixed coordinates from the icon's rect, flips
// below the icon when there is no room above, is clamped to the viewport,
// follows scroll and resize, and closes on Escape (typed text dropped) or a press outside
// (a changed, non-empty value is saved).

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import Portal from '@/components/Portal';
import { NEU, OUTFIT, EASE } from '@/components/neu';
import { BRAND } from './brandMarks';

export type SocialKey = 'instagram' | 'website' | 'tiktok' | 'facebook' | 'whatsapp';

interface Network {
  key: SocialKey;
  label: string;
  placeholder: string;
  /** Simple Icons slug in brandMarks.ts; the website is a lucide globe. */
  brand?: string;
}

const NETWORKS: Network[] = [
  { key: 'instagram', label: 'Instagram', placeholder: '@yourmun or instagram.com/yourmun', brand: 'instagram' },
  { key: 'website', label: 'Website', placeholder: 'yourmun.org' },
  { key: 'tiktok', label: 'TikTok', placeholder: '@yourmun', brand: 'tiktok' },
  { key: 'facebook', label: 'Facebook', placeholder: 'facebook.com/yourmun', brand: 'facebook' },
  { key: 'whatsapp', label: 'WhatsApp', placeholder: 'wa.me/44… or your number', brand: 'whatsapp' },
];

const POP_W = 300;
const GAP = 10;
const MARGIN = 10;
const FOREST_BUTTON = 'linear-gradient(90deg,#1B3828 0%,#2A5A3C 55%,#1E4A31 100%)';

function Glyph({ net, size, color }: { net: Network; size: number; color: string }) {
  const mark = net.brand ? BRAND[net.brand] : null;
  if (!mark) return <Globe size={size} strokeWidth={1.5} style={{ color }} aria-hidden />;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill={color} aria-hidden>
      <path d={mark.path} />
    </svg>
  );
}

export default function SocialLinksRow({ values, onChange }: {
  values: Record<SocialKey, string>;
  onChange: (key: SocialKey, value: string) => void;
}) {
  const [openKey, setOpenKey] = useState<SocialKey | null>(null);
  const [openAnchor, setOpenAnchor] = useState<HTMLButtonElement | null>(null);
  const anchors = useRef<Partial<Record<SocialKey, HTMLButtonElement | null>>>({});

  return (
    <div className="flex flex-wrap items-center" style={{ gap: 14 }} role="group" aria-label="Social links">
      {NETWORKS.map((net) => {
        const filled = values[net.key].trim().length > 0;
        const open = openKey === net.key;
        return (
          <div key={net.key} className="relative">
            <button
              ref={(el) => { anchors.current[net.key] = el; }}
              type="button"
              onClick={(e) => { setOpenAnchor(open ? null : e.currentTarget); setOpenKey(open ? null : net.key); }}
              aria-label={filled ? `${net.label}, added. Edit the link` : `Add your ${net.label} link`}
              aria-haspopup="dialog"
              aria-expanded={open}
              className="flex items-center justify-center focus:outline-none focus-visible:shadow-[0_0_0_3px_#EED98A] enabled:hover:-translate-y-0.5 enabled:active:scale-[0.97]"
              style={{
                width: 56, height: 56, borderRadius: 999, cursor: 'pointer',
                border: filled ? '1.5px solid #1B3828' : '1.5px solid rgba(27,56,40,0.22)',
                backgroundColor: filled ? '#1B3828' : '#FFFFFF',
                boxShadow: open
                  ? '0 0 0 3px rgba(27,56,40,0.18)'
                  : '0 1px 2px rgba(27,56,40,0.06), 0 6px 16px -6px rgba(27,56,40,0.18)',
                transition: `transform 180ms ${EASE}, background-color 200ms ${EASE}, border-color 200ms ${EASE}, box-shadow 200ms ${EASE}`,
              }}
            >
              <Glyph net={net} size={24} color={filled ? '#FFFDF6' : NEU.inkSoft} />
            </button>
            {filled && (
              <span
                aria-hidden
                className="absolute flex items-center justify-center"
                style={{
                  right: -3, bottom: -3, width: 20, height: 20, borderRadius: 999,
                  background: `linear-gradient(135deg, ${NEU.gold}, ${NEU.deepGold})`,
                  border: '2px solid #FFFFFF', pointerEvents: 'none',
                }}
              >
                <Check size={11} strokeWidth={3.2} style={{ color: NEU.forest }} />
              </span>
            )}
            <span
              style={{
                display: 'block', textAlign: 'center', marginTop: 6, fontFamily: OUTFIT, fontSize: 12, fontWeight: 700,
                color: filled ? NEU.forest : NEU.inkSoft,
              }}
            >
              {net.label}
            </span>
          </div>
        );
      })}

      {openKey && (
        <LinkPopover
          key={openKey}
          net={NETWORKS.find((n) => n.key === openKey)!}
          initial={values[openKey]}
          anchorEl={openAnchor}
          onSave={(v) => { onChange(openKey, v.trim()); setOpenKey(null); }}
          onRemove={() => { onChange(openKey, ''); setOpenKey(null); }}
          onClose={() => setOpenKey(null)}
        />
      )}
    </div>
  );
}

function LinkPopover({ net, initial, anchorEl, onSave, onRemove, onClose }: {
  net: Network;
  initial: string;
  anchorEl: HTMLButtonElement | null;
  onSave: (value: string) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hadValue = initial.trim().length > 0;
  const valueRef = useRef(value);
  useEffect(() => { valueRef.current = value; }, [value]);

  const place = useCallback(() => {
    if (!anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    const h = panelRef.current?.offsetHeight ?? 150;
    const width = Math.min(POP_W, window.innerWidth - MARGIN * 2);
    let left = r.left + r.width / 2 - width / 2;
    left = Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN));
    // Above the icon; below it only when the top of the screen cannot hold it.
    let top = r.top - GAP - h;
    if (top < MARGIN) top = Math.min(r.bottom + GAP, window.innerHeight - h - MARGIN);
    setPos((prev) => (prev && Math.abs(prev.left - left) < 0.5 && Math.abs(prev.top - top) < 0.5 ? prev : { left, top }));
  }, [anchorEl]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- positions a portaled popover from a measured DOM rect
  useLayoutEffect(() => { place(); }, [place]);
  // Measured again once the panel has its real height.
  useEffect(() => { const t = requestAnimationFrame(place); return () => cancelAnimationFrame(t); }, [place]);

  useEffect(() => {
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [place]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); anchorEl?.focus(); }
    }
    function onDown(e: PointerEvent) {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || anchorEl?.contains(t)) return;
      // Pressing outside saves a changed, non-empty value; only Escape discards.
      const v = valueRef.current.trim();
      if (v && v !== initial.trim()) onSave(v); else onClose();
    }
    window.addEventListener('keydown', onKey, true);
    function onFocusIn(e: FocusEvent) {
      const t = e.target as Node | null;
      if (!t || panelRef.current?.contains(t) || anchorEl?.contains(t)) return;
      const v = valueRef.current.trim();
      if (v && v !== initial.trim()) onSave(v); else onClose();
    }
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('focusin', onFocusIn, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('pointerdown', onDown, true); window.removeEventListener('focusin', onFocusIn, true); };
  }, [onClose, onSave, anchorEl, initial]);

  useEffect(() => { if (pos) inputRef.current?.focus({ preventScroll: true }); }, [pos === null]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Portal>
      <div
        ref={(el) => { panelRef.current = el; if (el) place(); }}
        role="dialog"
        aria-label={`${net.label} link`}
        className="gv-wz-pop"
        style={{
          position: 'fixed', zIndex: 80, left: pos?.left ?? -9999, top: pos?.top ?? -9999,
          width: Math.min(POP_W, typeof window === 'undefined' ? POP_W : window.innerWidth - MARGIN * 2),
          padding: 16, borderRadius: 16, backgroundColor: '#FFFFFF',
          boxShadow: '0 1px 2px rgba(27,56,40,0.08), 0 14px 36px -8px rgba(27,56,40,0.30)',
          border: '1px solid rgba(27,56,40,0.10)', fontFamily: OUTFIT,
        }}
      >
        <label htmlFor={`gv-soc-${net.key}`} style={{ display: 'block', fontSize: 14, fontWeight: 700, color: NEU.ink, marginBottom: 8 }}>
          {net.label} link
        </label>
        <input
          id={`gv-soc-${net.key}`}
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSave(value); } }}
          placeholder={net.placeholder}
          autoComplete="off"
          style={{
            width: '100%', backgroundColor: '#FFFFFF', border: '1.5px solid rgba(27,56,40,0.22)', borderRadius: 11,
            padding: '11px 13px', fontSize: 14, fontWeight: 600, color: NEU.ink, fontFamily: OUTFIT, outline: 'none',
            transition: `border-color 180ms ${EASE}`,
          }}
          onFocus={(e) => { e.currentTarget.style.borderColor = NEU.forest; }}
          onBlur={(e) => { e.currentTarget.style.borderColor = 'rgba(27,56,40,0.22)'; }}
        />
        <div className="flex items-center justify-between" style={{ marginTop: 12 }}>
          <button
            type="button"
            onClick={() => onSave(value)}
            className="focus:outline-none focus-visible:shadow-[0_0_0_3px_#EED98A] transition-[transform,filter] duration-200 hover:brightness-110 active:scale-[0.98]"
            style={{ background: FOREST_BUTTON, color: '#FFFFFF', border: 'none', borderRadius: 11, padding: '10px 22px', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
          >
            Save
          </button>
          {hadValue && (
            <button
              type="button"
              onClick={onRemove}
              className="focus:outline-none"
              style={{
                background: 'none', border: 'none', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700,
                color: NEU.ink, textDecoration: 'underline', textDecorationThickness: 1.5, textUnderlineOffset: 3,
              }}
            >
              Remove
            </button>
          )}
        </div>
      </div>
    </Portal>
  );
}
