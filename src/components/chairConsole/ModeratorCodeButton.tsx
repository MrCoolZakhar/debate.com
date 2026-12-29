'use client';

// ─────────────────────────────────────────────────────────────────────────────
// ModeratorCodeButton: the session code button with the small "Moderator" tag on
// its top edge. The tag opens the gavel menu (hand the gavel to another chair).
// Presentational only: every action is a callback from the chair page.
//
// Positioning: the menu is portaled into `#fit-root`, which carries a CSS
// `transform: scale()`. A portaled fixed layer therefore lives in fit-root's
// UNSCALED space while getBoundingClientRect() reports SCALED viewport pixels,
// so every rect is divided by the live scale and the viewport bounds are
// `window.inner* / scale`. Never use vh / vw here.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Maximize2, MessageCircle } from 'lucide-react';
import Portal from '@/components/Portal';
import { useT } from '@/contexts/LanguageContext';

const MENU_W = 300;
const FOREST = '#1B3828';
const GOLD = '#EED98A';
const FONT = 'var(--font-brand), sans-serif';

/** Live scale of the FitToScreen root (1 when not inside one). */
function fitScale(): number {
  if (typeof document === 'undefined') return 1;
  const root = document.getElementById('fit-root');
  if (!root || !root.offsetWidth) return 1;
  const s = root.getBoundingClientRect().width / root.offsetWidth;
  return Number.isFinite(s) && s > 0 ? s : 1;
}

function GavelGlyph({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color}
      strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d="m14.5 12.5-8 8a2.12 2.12 0 1 1-3-3l8-8" />
      <path d="m16 16 6-6" /><path d="m8 8 6-6" />
      <path d="m9 7 8 8" /><path d="m21 11-8-8" />
    </svg>
  );
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  return (Array.from(parts[0])[0] + Array.from(parts[parts.length - 1])[0]).toUpperCase();
}

type Pos = { top: number; left: number; flip: boolean; caretLeft: number };

export default function ModeratorCodeButton({
  code,
  onShowCode,
  codeExpanded,
  chairNames,
  myChairName,
  onlineChairs,
  onHandOver,
}: {
  /** The SESSION code (never the chair password). */
  code: string;
  /** Called with the code button's rect on click. */
  onShowCode: (rect: DOMRect) => void;
  /** The code presenter is open. */
  codeExpanded: boolean;
  /** Every chair who joined. */
  chairNames: string[];
  myChairName: string;
  /** Chair names currently on the presence channel. */
  onlineChairs: Set<string>;
  onHandOver: (name: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const codeRef = useRef<HTMLButtonElement>(null);
  const tagRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const others = (() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const n of chairNames) {
      if (!n || n === myChairName || seen.has(n)) continue;
      seen.add(n);
      out.push(n);
    }
    return out;
  })();

  const place = useCallback(() => {
    const tag = tagRef.current;
    const btn = codeRef.current;
    if (!tag || !btn) return;
    const s = fitScale();
    const tr = tag.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    const tagLeft = tr.left / s, tagRight = tr.right / s, tagTop = tr.top / s, tagBottom = tr.bottom / s;
    const btnRight = br.right / s;
    const vw = window.innerWidth / s, vh = window.innerHeight / s;
    const margin = 8;
    const h = menuRef.current?.offsetHeight ?? (200 + others.length * 48);

    // Right-aligned to the code button, then clamped inside the viewport.
    let left = btnRight - MENU_W;
    left = Math.min(left, vw - margin - MENU_W);
    left = Math.max(margin, left);

    const gap = 12;
    const spaceBelow = vh - margin - (tagBottom + gap);
    const spaceAbove = tagTop - gap - margin;
    const flip = h > spaceBelow && spaceAbove > spaceBelow;
    const top = flip ? Math.max(margin, tagTop - gap - h) : tagBottom + gap;

    const tagCenter = (tagLeft + tagRight) / 2;
    const caretLeft = Math.max(20, Math.min(MENU_W - 20, tagCenter - left));
    setPos({ top, left, flip, caretLeft });
  }, [others.length]);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  useEffect(() => {
    // Placed by the layout effect above before the menu paints; a stale `pos` from the last
    // opening is never shown, because the layout effect re-places it first.
    if (!open) return;
    function items(): HTMLElement[] {
      return Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    }
    function onDown(e: MouseEvent) {
      const n = e.target as Node;
      // The menu is portaled, so it is not a DOM descendant of the trigger.
      if (tagRef.current?.contains(n) || menuRef.current?.contains(n)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        tagRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const list = items();
        if (list.length === 0) return;
        e.preventDefault();
        const i = list.indexOf(document.activeElement as HTMLElement);
        const next = e.key === 'ArrowDown'
          ? (i < 0 ? 0 : (i + 1) % list.length)
          : (i < 0 ? list.length - 1 : (i - 1 + list.length) % list.length);
        list[next].focus();
      }
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  const handOver = (name: string) => { onHandOver(name); setOpen(false); };
  const soleOther = others.length === 1 ? others[0] : null;
  const codeLabel = t('chair_hdr_show_code', { code });

  return (
    <div className="relative shrink-0" style={{ marginTop: 7, fontFamily: FONT }}>
      <button
        ref={codeRef}
        type="button"
        data-tutorial="join-code"
        aria-haspopup="dialog"
        aria-expanded={codeExpanded}
        aria-label={codeLabel}
        title={codeLabel}
        onClick={(e) => onShowCode(e.currentTarget.getBoundingClientRect())}
        className="flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
        style={{
          // The code sits in the lower part of the button, clear of the tag on its top edge (22 Dec 2026: the tag covered it).
          height: 34, borderRadius: 11, padding: '9px 12px 0', maxWidth: '9rem', lineHeight: 1,
          background: '#FFFFFF', color: '#1C1410',
          border: '1px solid rgba(27,56,40,.12)',
          boxShadow: '0 1px 2px rgba(27,56,40,.06), 0 6px 14px rgba(27,56,40,.08)',
          fontSize: 14, fontWeight: 900, letterSpacing: '.04em',
          fontVariantNumeric: 'tabular-nums', cursor: 'pointer',
        }}
      >
        <Maximize2 size={12} strokeWidth={2} aria-hidden style={{ opacity: 0.55, flexShrink: 0 }} />
        <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{code}</span>
      </button>

      <button
        ref={tagRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('cc_gavel_menu')}
        onClick={() => setOpen((o) => !o)}
        className="absolute flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
        style={{
          top: -9, left: '50%', transform: 'translateX(-50%)',
          height: 17, gap: 5, padding: '0 9px 0 4px', border: 'none', borderRadius: 999,
          background: FOREST, color: GOLD, fontSize: 11, fontWeight: 800,
          whiteSpace: 'nowrap', cursor: 'pointer',
          boxShadow: open
            ? '0 0 0 2px #EFE9DB, 0 0 0 4px #EED98A, 0 2px 6px rgba(27,56,40,.25)'
            : '0 0 0 2px #EFE9DB, 0 2px 6px rgba(27,56,40,.25)',
        }}
      >
        <span
          aria-hidden
          className="flex items-center justify-center"
          style={{ width: 14, height: 14, borderRadius: '50%', background: GOLD }}
        >
          <GavelGlyph size={8} color={FOREST} />
        </span>
        {t('cc_moderator_tag')}
        <ChevronDown
          size={9} strokeWidth={3} aria-hidden
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 160ms ease' }}
        />
      </button>

      {open && pos && (
        <Portal>
          <div
            ref={menuRef}
            role="menu"
            aria-label={t('cc_gavel_menu')}
            className="fixed"
            style={{
              zIndex: 60, top: pos.top, left: pos.left, width: MENU_W,
              background: '#FFFFFF', borderRadius: 18, padding: 10,
              boxShadow: '0 24px 56px rgba(27,56,40,.26), 0 4px 12px rgba(27,56,40,.12)',
              fontFamily: FONT, color: '#1C1410',
            }}
          >
            <span
              aria-hidden
              style={{
                position: 'absolute', width: 14, height: 14, background: '#FFFFFF',
                left: pos.caretLeft - 7, transform: 'rotate(45deg)', borderRadius: 3,
                ...(pos.flip ? { bottom: -6 } : { top: -6 }),
              }}
            />

            <div className="relative flex items-center" style={{ gap: 12, padding: '4px 4px 12px' }}>
              <span
                aria-hidden
                className="flex shrink-0 items-center justify-center"
                style={{
                  width: 34, height: 34, borderRadius: '50%',
                  background: 'linear-gradient(135deg,#1B3828,#2A5A3C)',
                  boxShadow: '0 0 0 2px #FFFFFF, 0 0 0 3.5px #EED98A',
                }}
              >
                <GavelGlyph size={16} color={GOLD} />
              </span>
              <span className="min-w-0">
                <span className="block" style={{ fontSize: 15, fontWeight: 800 }}>{t('cc_you_hold')}</span>
                <span className="block" style={{ fontSize: 12.5, fontWeight: 500, color: '#6A5A4A' }}>{t('cc_you_hold_sub')}</span>
              </span>
            </div>
            <div aria-hidden style={{ height: 1, background: '#EFE9DC' }} />

            <div className="relative" style={{ padding: '12px 4px 4px' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#6A5A4A', padding: '0 6px 6px' }}>{t('cc_hand_to')}</div>
              {others.length === 0 ? (
                <div style={{ fontSize: 13.5, fontWeight: 500, color: '#6A5A4A', padding: '6px 6px 8px' }}>
                  {t('cc_no_other_chairs')}
                </div>
              ) : (
                <div className="flex flex-col" style={{ gap: 2 }}>
                  {others.map((name) => {
                    const online = onlineChairs.has(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        role="menuitem"
                        tabIndex={-1}
                        onClick={() => handOver(name)}
                        className="flex w-full items-center text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] hover:bg-[#F6F1E9]"
                        style={{ gap: 10, padding: '6px', borderRadius: 12, border: 'none', background: 'transparent', cursor: 'pointer' }}
                      >
                        <span
                          aria-hidden
                          className="flex shrink-0 items-center justify-center"
                          style={{ width: 30, height: 30, borderRadius: '50%', background: '#E4DCC8', color: FOREST, fontSize: 12, fontWeight: 800 }}
                        >
                          {initialsOf(name)}
                        </span>
                        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]" style={{ fontSize: 15, fontWeight: 600 }}>{name}</span>
                        <span
                          aria-hidden
                          className="shrink-0"
                          style={{ width: 8, height: 8, borderRadius: '50%', background: online ? '#3FBF6E' : '#C9BFAE' }}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {soleOther && (
              <>
                <div aria-hidden style={{ height: 1, background: '#EFE9DC', margin: '6px 0 8px' }} />
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => handOver(soleOther)}
                  className="flex w-full items-center text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
                  style={{
                    gap: 10, padding: '10px 12px', borderRadius: 12, border: 'none',
                    background: '#F6F1E9', color: FOREST, fontSize: 15, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  <MessageCircle size={18} strokeWidth={1.75} aria-hidden className="shrink-0" />
                  {t('cc_switch_commenter')}
                </button>
              </>
            )}
          </div>
        </Portal>
      )}
    </div>
  );
}
