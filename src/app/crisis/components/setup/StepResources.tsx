'use client';
// Gavelling Crisis, set-up step 4: resources. With none yet, the ready-made templates open at once (the existing
// ResourceTemplates card: pick one, see every line, untick what you do not want, add). With some, each cabinet shows its
// amounts with the starting figure editable in place; an edit saves when you leave the box (a first amount is created,
// a changed one is adjusted with the reason "Starting amount"). "Skip for now" is in the footer of the flow.

import { useState } from 'react';
import { LayoutTemplate, Plus } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { adjustResource, createResource, crisisError } from '@/lib/crisis/api';
import { isFromMap, isPie } from '@/lib/crisis/resourceKinds';
import type { Cabinet, Resource, ResourceType } from '@/lib/crisis/types';
import { Btn, CK, Skeleton, fieldStyle, resourceIcon } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import AddResourceType from '../resources/AddResourceType';
import PieCard, { FromMap } from '../resources/PieCard';
import ResourceTemplates from '../resources/ResourceTemplates';
import { Panel, StepHeading } from './setupFlowKit';

const KEY = 'crisis-setup';

export interface ResourceData { types: ResourceType[]; resources: Resource[] }

/** A number box that saves when you leave it, and only if the figure changed. */
function AmountField({ value, label, unit, onCommit }: { value: number | null; label: string; unit: string | null; onCommit: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? '' : String(value));
  const commit = () => {
    if (draft === null) return;
    const text = draft.trim();
    setDraft(null);
    if (text === '') return;
    const n = Number(text);
    if (!Number.isFinite(n)) { notifyErr('Type a number.', KEY); return; }
    if (n !== value) onCommit(n);
  };
  return (
    <label className="flex items-center" style={{ gap: 8 }}>
      <input
        type="number"
        aria-label={label}
        value={shown}
        placeholder="0"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        style={{ ...fieldStyle, width: 110, textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '7px 10px' }}
      />
      <span style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft, minWidth: 44 }}>{unit ?? ''}</span>
    </label>
  );
}

export default function StepResources({ data, reload }: { data: ResourceData | null; reload: () => void }) {
  const { ref, core } = useCrisis();
  const [view, setView] = useState<null | 'list' | 'templates' | 'custom'>(null);

  if (!data) return <div className="flex flex-col" style={{ gap: 12 }}><Skeleton h={30} w={220} /><Skeleton h={140} r={22} /></div>;

  const shownView = view ?? (data.types.length === 0 ? 'templates' : 'list');
  const pieTypes = data.types.filter(isPie);
  const cabinetTypes = data.types.filter((t) => t.scope === 'cabinet' && !isPie(t));
  const characterTypes = data.types.filter((t) => t.scope === 'character');
  const amountOf = (typeId: string, cab: Cabinet): Resource | undefined => data.resources.find((r) => r.type_id === typeId && r.cabinet_id === cab.id);

  const commit = async (type: ResourceType, cab: Cabinet, existing: Resource | undefined, next: number) => {
    try {
      if (existing) await adjustResource(ref, existing.id, next - Number(existing.amount), 'Starting amount');
      else await createResource(ref, { type_id: type.id, cabinet_id: cab.id, amount: next });
      reload();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save that amount.'), KEY);
      reload();
    }
  };

  if (shownView === 'templates') {
    return (
      <div>
        <StepHeading title="Resources" line="Pick a ready-made set, like money or troops. You see everything before it is added." />
        <ResourceTemplates
          refx={ref}
          types={data.types}
          resources={data.resources}
          cabinets={core.cabinets}
          characters={core.characters}
          onCustom={() => setView('custom')}
          onClose={() => setView('list')}
          onChanged={reload}
        />
      </div>
    );
  }

  if (shownView === 'custom') {
    return (
      <div>
        <StepHeading title="Resources" line="Make your own resource, with your own name and measure." />
        <AddResourceType refx={ref} onClose={() => { setView('list'); reload(); }} />
      </div>
    );
  }

  return (
    <div>
      <StepHeading
        title="Resources"
        line="Set what each cabinet starts with. Type a new figure and leave the box to save it."
        right={(
          <div className="flex items-center flex-wrap" style={{ gap: 8 }}>
            <Btn tone="green" icon={<LayoutTemplate size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setView('templates')}>Add from a template</Btn>
            <Btn tone="ghost" icon={<Plus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setView('custom')}>Add your own</Btn>
          </div>
        )}
      />
      {data.types.length === 0 && (
        <Panel><p style={{ margin: 0, fontSize: 14.5, color: CK.inkSoft }}>No resources yet. Add a template to get started, or skip this for now and add them later.</p></Panel>
      )}
      <div className="grid" style={{ gap: 14, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))' }}>
        {pieTypes.map((t) => <PieCard key={t.id} refx={ref} type={t} resources={data.resources} cabinets={core.cabinets} canEdit size={150} onChanged={reload} />)}
        {cabinetTypes.length > 0 && core.cabinets.map((cab) => (
          <Panel key={cab.id}>
            <h2 className="flex items-center" style={{ gap: 9, margin: '0 0 8px', fontSize: 16, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>
              <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: cab.color, flex: 'none' }} />
              {cab.name}
            </h2>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {cabinetTypes.map((t, i) => {
                const r = amountOf(t.id, cab);
                return (
                  <li key={t.id} className="flex items-center" style={{ gap: 10, padding: '8px 0', borderTop: i === 0 ? 0 : `1px solid ${CK.hair}` }}>
                    <span aria-hidden style={{ color: CK.red, lineHeight: 0, flex: 'none' }}>{resourceIcon(t.name, 18)}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}>{t.name}</span>
                    {isFromMap(t) ? <><b style={{ fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>{r ? Number(r.amount).toLocaleString('en-US') : 0}</b><FromMap /></> : <AmountField
                      value={r ? Number(r.amount) : null}
                      label={`${t.name} for ${cab.name}`}
                      unit={t.unit}
                      onCommit={(n) => { void commit(t, cab, r, n); }}
                    />}
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))}
        {characterTypes.length > 0 && (
          <Panel>
            <h2 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: CK.ink }}>For each character</h2>
            <p style={{ margin: '0 0 8px', fontSize: 13.5, color: CK.inkSoft }}>Every character starts with their own amount. Change a single one later on the Resources page.</p>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {characterTypes.map((t) => (
                <li key={t.id} className="flex items-center" style={{ gap: 10, padding: '6px 0' }}>
                  <span aria-hidden style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(t.name, 18)}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}>{t.name}</span>
                  <span style={{ fontSize: 12.5, color: CK.inkSoft }}>{((n) => `${n} ${n === 1 ? 'amount' : 'amounts'}`)(data.resources.filter((r) => r.type_id === t.id).length)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </div>
  );
}
