'use client';

// ─────────────────────────────────────────────────────────────────────────────
// ExtendTimePopover: the ONE "Extend" panel of every caucus (moderated caucus, Tour de Table,
// unmoderated caucus, Consultation of the Whole), 3 Dec 2026 (owner: "make the extend time in
// all motions a pop-up similar to add time").
//
// Built like the Add time popover: a `DraggablePopover` in the same deep blue (POPOVER_TONES.time),
// so it sits BELOW every dialog (z 40 / 41, never 50+), is dragged by its handle, remembers its
// place for this tab and opens above the button that opened it (`data-floor-anchor="extend-time"`).
// It may be open together with Add time and Right of Reply.
//
// It STICKS: pressing a quick pick or Add keeps it open (like Add time), and it closes only when
// the motion context changes (`closeKey`: the caucus identity, suspend, end) or on its own X /
// the Extend button. It never writes anything itself: `onExtend(addSecs)` is the page's own
// handler, which re-anchors the total clock at its live remaining plus the added seconds
// (RULES 3 to 6b). Purely presentational: no timer, no state per second.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react';
import { ClockPlus } from 'lucide-react';
import DraggablePopover from '@/components/DraggablePopover';
import { POPOVER_TONES } from '@/components/SpeakerControls';
import { useT } from '@/contexts/LanguageContext';

/** `data-floor-anchor` of the Extend button that opens this panel. */
export const EXTEND_TIME_ANCHOR = 'extend-time';

/** The quick picks: 5 and 10 minutes and half of the caucus's total, in half-minute steps. */
export function extendSuggestions(totalSecs: number): number[] {
  const halfMins = totalSecs / 120;
  return [...new Set([5, 10, halfMins].filter((m) => m > 0).map((m) => Math.round(m * 2) / 2))]
    .filter((m) => m > 0)
    .sort((a, b) => a - b);
}

export default function ExtendTimePopover({ totalSecs, closeKey, onExtend, onClose }: {
  /** The caucus's total time in seconds (`caucus.totalTime`), for the "half" quick pick. */
  totalSecs: number;
  /** Changes when the motion context changes (caucus identity, suspend, end): the panel closes. */
  closeKey: string;
  /** The page's own extend handler; `addSecs` is always > 0. */
  onExtend: (addSecs: number) => void;
  onClose: () => void;
}) {
  const t = useT();
  const tone = POPOVER_TONES.time;
  const [mins, setMins] = useState(5);

  // Closes with the motion, exactly like Add time (the page's floorCloseKey rule). The first
  // render only records the key.
  const keyRef = useRef(closeKey);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    if (keyRef.current === closeKey) return;
    keyRef.current = closeKey;
    onCloseRef.current();
  }, [closeKey]);

  const plainLabel = (label: string) => label.replace(/[▶►⏸→←‖]/g, '').replace(/\s+/g, ' ').trim();
  const commit = () => { if (mins > 0) onExtend(mins * 60); };

  return (
    <DraggablePopover
      id="extend-time"
      slot="upper"
      anchor={EXTEND_TIME_ANCHOR}
      accent={tone.accent}
      tone={tone}
      className="w-72"
      handleLabel={t('popover_drag_handle')}
      closeLabel={t('popover_close')}
      onClose={onClose}
      title={
        <span className="inline-flex items-center gap-2 text-sm font-bold">
          <ClockPlus size={16} strokeWidth={1.5} aria-hidden className="shrink-0" />
          {t('caucus_extend')}
        </span>
      }
    >
      <div className="flex gap-2 mb-2">
        {extendSuggestions(totalSecs).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onExtend(m * 60)}
            style={{ backgroundColor: tone.chip, color: tone.ink }}
            className="gv-lift flex-1 py-2 text-xs rounded-lg font-black tabular-nums transition-transform hover:brightness-95 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A57]"
          >
            +{m}m
          </button>
        ))}
      </div>
      <div className="flex gap-2 items-center">
        <input
          type="number"
          min={1}
          value={mins === 0 ? '' : mins}
          onChange={(e) => setMins(e.target.value === '' ? 0 : parseInt(e.target.value, 10) || 0)}
          onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
          style={{ MozAppearance: 'textfield', color: tone.ink } as React.CSSProperties}
          className="flex-1 min-w-0 bg-white/70 border border-[#0E3A57]/25 rounded-lg px-2 py-2 text-xs font-semibold text-center focus:outline-none focus:border-[#0E3A57] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="text-xs font-bold shrink-0" style={{ color: tone.ink }}>m</span>
        <button
          type="button"
          onClick={commit}
          disabled={mins <= 0}
          style={{ backgroundColor: tone.btn, color: tone.btnFg }}
          className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-2 text-xs rounded-lg font-black transition-transform gv-lift disabled:opacity-40 hover:brightness-110 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E3A57] focus-visible:ring-offset-2"
        >
          <ClockPlus size={15} strokeWidth={1.5} aria-hidden className="shrink-0" />
          {plainLabel(t('gsl_add_time_extended')).replace(/^\+\s*/, '')}
        </button>
      </div>
    </DraggablePopover>
  );
}
