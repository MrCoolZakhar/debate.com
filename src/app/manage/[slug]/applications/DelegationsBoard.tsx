'use client';

// The People | Delegations switch on Applications. The Delegations list itself
// is delegations/DelegationsTab.tsx.

import { useMemo } from 'react';
import { Mail, UserRound, UsersRound } from 'lucide-react';
import { NEU, NEU_GRADIENTS, OUTFIT, NeuInset } from '@/components/neu';
import { plural } from './DelegationAvatar';

// ── People | Delegations switch ──────────────────────────────────────────────
// Mounted by the page above its stat tiles. The Delegations side carries the
// number of delegations with members waiting on a decision, so the "clear the
// inbox" signal a unified queue gives is still on screen.

export function PeopleDelegationsSwitch({ view, onChange, applications }: {
  view: 'people' | 'delegations';
  onChange: (v: 'people' | 'delegations') => void;
  applications: { status: string; attending: boolean; society_id: string | null }[];
}) {
  const waiting = useMemo(() => {
    const ids = new Set<string>();
    for (const a of applications) if (a.society_id && a.status === 'submitted' && a.attending) ids.add(a.society_id);
    return ids.size;
  }, [applications]);
  const opts: { v: 'people' | 'delegations'; label: string; icon: typeof Mail }[] = [
    { v: 'people', label: 'People', icon: UserRound },
    { v: 'delegations', label: 'Delegations', icon: UsersRound },
  ];
  return (
    <NeuInset className="inline-flex p-1.5 mb-5" style={{ borderRadius: 999, gap: 4 }}>
      <div role="tablist" aria-label="Show applications by" className="inline-flex" style={{ gap: 4 }}>
        {opts.map(o => {
          const active = view === o.v;
          const Icon = o.icon;
          return (
            <button
              key={o.v}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(o.v)}
              className="dlgSwitch inline-flex items-center gap-2 focus:outline-none"
              style={{
                padding: '8px 16px', borderRadius: 999, border: 'none', cursor: 'pointer',
                fontFamily: OUTFIT, fontSize: 13, fontWeight: 800,
                background: active ? `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})` : 'transparent',
                color: active ? NEU.gold : NEU.inkSoft,
                boxShadow: active ? NEU.outSm : 'none',
                transition: 'color 180ms, box-shadow 180ms',
              }}
            >
              <Icon size={15} strokeWidth={2.5} aria-hidden />
              {o.label}
              {o.v === 'delegations' && waiting > 0 && (
                <span title={`${plural(waiting, 'delegation')} with members waiting on you`}
                  style={{ fontVariantNumeric: 'tabular-nums', color: active ? NEU.gold : '#8A5A12' }}>
                  {waiting}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <style>{`.dlgSwitch:focus-visible { box-shadow: 0 0 0 2.5px var(--gv-main); }`}</style>
    </NeuInset>
  );
}
