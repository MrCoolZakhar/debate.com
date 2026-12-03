'use client';

// ─────────────────────────────────────────────────────────────────────────────
// src/components/dock/PoiControl.tsx
//
// "WHO RAISED A POI", VERY SMALL, IN THE COMMENT BAR (Dec 2026, owner: "record who raised a
// poi, very small in the actual comment bar, can be adding multiple and their flag just
// appears next to it"). Each POI scores the `poi` source for its raiser (3 Dec 2026, scoring.ts); nothing here touches the committee.
//
// A tiny POI button that opens the delegation picker (the list stays open after a pick, so
// several can be added in a row), and one round flag per delegation already recorded. Tapping
// a flag removes it (the hint says whose). Every write is the dock's: this component only
// reports `onAdd(country)` / `onRemove(id)`.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { HoverHint } from '@/components/HoverHint';
import DelegationPicker from '@/components/dock/DelegationPicker';
import { getCountryDisplayName } from '@/lib/countries';
import { useLanguage, useT } from '@/contexts/LanguageContext';

export default function PoiControl({ pois, options, onAdd, onRemove, onOpenChange }: {
  /** The delegations recorded on this speech, in the order they were added. */
  pois: { id: string; country: string }[];
  /** Everyone who could have raised one (the speaker is already left out). */
  options: string[];
  onAdd: (country: string) => void;
  onRemove: (id: string) => void;
  /** Lets the dock hold its focus on this card while the list is open. */
  onOpenChange?: (open: boolean) => void;
}) {
  const t = useT();
  const { language } = useLanguage();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const setOpenBoth = (v: boolean) => { setOpen(v); onOpenChange?.(v); };
  // The card can collapse (or the speaker change) with the list open: let go of the dock's hold.
  const openRef = useRef(false);
  const cbRef = useRef(onOpenChange);
  useEffect(() => { openRef.current = open; cbRef.current = onOpenChange; });
  useEffect(() => () => { if (openRef.current) cbRef.current?.(false); }, []);

  const chosen = new Set(pois.map((p) => p.country));
  const free = options.filter((c) => !chosen.has(c));

  return (
    <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <HoverHint text={t('fb_poi_add')}>
        <button
          ref={setAnchor}
          type="button"
          aria-label={t('fb_poi_add')}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpenBoth(!open)}
          className="inline-flex h-5 items-center gap-0.5 rounded-full px-1.5 text-[10px] font-black uppercase tracking-wider focus:outline-none"
          style={{ color: '#1B3828', border: '1px solid rgba(27,56,40,0.28)', backgroundColor: open ? 'rgba(27,56,40,0.08)' : 'transparent', cursor: 'pointer' }}
        >
          <Plus size={10} strokeWidth={2.6} aria-hidden />
          {t('fb_poi')}
        </button>
      </HoverHint>
      {pois.map((p) => {
        const label = t('fb_poi_remove').replace('{country}', getCountryDisplayName(p.country, language));
        return (
          <HoverHint key={p.id} text={label}>
            <button
              type="button"
              aria-label={label}
              onClick={() => onRemove(p.id)}
              className="inline-flex rounded-full focus:outline-none"
              style={{ cursor: 'pointer' }}
            >
              <SeatCircleFlag country={p.country} size={18} decorative />
            </button>
          </HoverHint>
        );
      })}
      {open && (
        <DelegationPicker
          anchor={anchor}
          options={free}
          onPick={onAdd}
          onClose={() => setOpenBoth(false)}
          placeholder={t('fb_poi_pick')}
        />
      )}
    </div>
  );
}
