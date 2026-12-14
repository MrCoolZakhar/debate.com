'use client';
// Gavelling Crisis: "Get Your Crisis Ready", the set-up checklist on Crisis Command. A new Crisis Director who set the crisis up alone
// sees what is still missing, one plain row per step with a tick and one button that goes to the place where it is done. Everything is
// derived from what Command already reads (the core world and the resources); the only extra read is ONE tiny one, "does any cabinet
// own any land yet", made once when the card is shown. It lives in the Waiting for a Reply card while that card has nothing to
// show (WaitingCard's `setup`), so Command gains no band and never scrolls. It hides when every step is done and the director can
// dismiss it (remembered in this browser, per crisis).

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Circle, ListChecks, X } from 'lucide-react';
import { getCrisisClient } from '@/lib/crisis/client';
import type { CrisisCore, CrisisRef } from '@/lib/crisis/api';
import type { Resource } from '@/lib/crisis/types';
import { Btn, CK } from '../../crisisKit';
import { LinkBtn } from './commandParts';

const dismissKey = (ref: Pick<CrisisRef, 'conf' | 'crisis'>) => `gavelling-crisis-setup-dismissed:${ref.conf}/${ref.crisis}`;

export interface SetupStep {
  key: string;
  label: string;
  done: boolean;
  /** Where it is done: a page of this crisis (a link), or the Command header's date pop-over (`action: 'date'`). */
  href?: string;
  action?: 'date';
  button: string;
}

export interface SetupState {
  steps: SetupStep[];
  /** False until the one extra read and the resources have answered: nothing is shown before then. */
  ready: boolean;
  allDone: boolean;
  dismissed: boolean;
  dismiss: () => void;
  /** The step-by-step set-up flow of this crisis. */
  setupHref: string;
}

/** Works out the steps. `resources` is what Command already loaded (null = not loaded yet). */
export function useSetupSteps(ref: CrisisRef, base: string, core: CrisisCore, resources: Resource[] | null, enabled: boolean): SetupState {
  // Has any cabinet been given land? One read of one row, once, only while the card could show.
  const [landOwned, setLandOwned] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const client = await getCrisisClient(ref.conf, ref.crisis);
        const r = await client.from('crisis_map_regions').select('region_key').eq('crisis_id', ref.id).not('owner_cabinet_id', 'is', null).limit(1);
        if (!cancelled) setLandOwned(r.error ? null : (r.data ?? []).length > 0);
      } catch { /* the step stays hidden-from-ready; Command works without it */ }
    })();
    return () => { cancelled = true; };
  }, [enabled, ref.conf, ref.crisis, ref.id]);

  const key = dismissKey(ref);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => {
      try { setDismissed(window.localStorage.getItem(key) === '1'); } catch { /* private window */ }
    }, 0);
    return () => window.clearTimeout(t);
  }, [key]);
  const dismiss = useCallback(() => {
    setDismissed(true);
    try { window.localStorage.setItem(key, '1'); } catch { /* private window */ }
  }, [key]);

  const steps = useMemo<SetupStep[]>(() => {
    const members = core.members;
    return [
      { key: 'director', label: 'Name a Crisis Director', done: members.some((m) => m.role === 'director'), href: `${base}/setup?step=team`, button: 'Name one' },
      { key: 'characters', label: 'Add your characters', done: core.characters.some((c) => c.status !== 'spare'), href: `${base}/characters`, button: 'Characters' },
      { key: 'staff', label: 'Invite a backroomer to answer directives', done: members.some((m) => m.role === 'backroomer' || m.role === 'assistant_director'), href: `${base}/staff`, button: 'Staff' },
      { key: 'delegates', label: 'Put delegates on their characters', done: members.some((m) => m.role === 'delegate' && !!m.character_id), href: `${base}/staff`, button: 'Staff' },
      { key: 'resources', label: 'Add resources, like money or troops', done: (resources ?? []).length > 0, href: `${base}/resources`, button: 'Resources' },
      { key: 'map', label: 'Give countries to the cabinets', done: landOwned === true, href: `${base}/map`, button: 'Map' },
      { key: 'date', label: 'Set the in-world date', done: !!core.crisis.scenario_at, action: 'date', button: 'Set date' },
    ];
  }, [core.characters, core.members, core.crisis.scenario_at, resources, landOwned, base]);

  const ready = resources !== null && landOwned !== null;
  return { steps, ready, allDone: steps.every((s) => s.done), dismissed, dismiss, setupHref: `${base}/setup` };
}

export function SetupChecklist({ state, onSetDate }: { state: SetupState; onSetDate: () => void }) {
  const done = state.steps.filter((s) => s.done).length;
  return (
    <div className="flex flex-col" style={{ flex: '1 1 0', minHeight: 0 }}>
      <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 8 }}>
        <h2 className="flex items-center" style={{ gap: 7, margin: 0, fontSize: 15, fontWeight: 800, color: CK.ink, minWidth: 0 }}>
          <span style={{ color: CK.red, lineHeight: 0 }}><ListChecks size={17} strokeWidth={1.5} /></span>
          Get Your Crisis Ready
        </h2>
        <span className="inline-flex items-center" style={{ gap: 8, flex: 'none' }}>
          <span className="inline-flex items-baseline" style={{ gap: 4, whiteSpace: 'nowrap' }}>
            <b style={{ fontSize: 22, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{done}</b>
            <span style={{ fontSize: 12, fontWeight: 600, color: CK.inkSoft }}>of {state.steps.length}</span>
          </span>
          <button
            type="button"
            onClick={state.dismiss}
            aria-label="Hide this checklist"
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ border: 0, background: 'transparent', cursor: 'pointer', color: CK.muted, lineHeight: 0, padding: 3, borderRadius: 7 }}
          >
            <X size={15} strokeWidth={1.5} />
          </button>
        </span>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 0', minHeight: 0, overflowY: 'auto' }}>
        {state.steps.map((s, i) => (
          <li key={s.key} className="flex items-center" style={{ gap: 9, padding: '7px 0', borderTop: i === 0 ? 0 : `1px solid ${CK.hair}` }}>
            <span aria-hidden style={{ flex: 'none', lineHeight: 0, color: s.done ? CK.ok : CK.muted }}>
              {s.done ? <Check size={17} strokeWidth={2} /> : <Circle size={17} strokeWidth={1.5} />}
            </span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.3, fontWeight: 600, color: s.done ? CK.muted : CK.ink, textDecoration: s.done ? 'line-through' : 'none', overflowWrap: 'anywhere' }}>
              {s.label}
              <span className="sr-only">{s.done ? ', done' : ', not done yet'}</span>
            </span>
            {!s.done && (s.href
              ? <LinkBtn href={s.href} tone="red">{s.button}</LinkBtn>
              : <Btn size="sm" tone="red" onClick={onSetDate}>{s.button}</Btn>)}
          </li>
        ))}
      </ul>
      <p style={{ margin: '6px 0 0', flex: 'none' }}>
        <Link href={state.setupHref} style={{ fontSize: 12.5, fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Set up step by step</Link>
      </p>
    </div>
  );
}
