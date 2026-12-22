'use client';
// Gavelling Crisis: one resource tile (round 2, 14 Dec 2026): the name and the amount, a small graph of how it changed, the last change,
// and for staff with the power a pencil that opens the stepper and the reason in place (the tile then takes the whole row).
// Two tiles stand in a row and EVERY one has its graph (Peter, 22 Dec 2026): under the amount when the tile is tall, beside it when it is
// low (the page's CSS decides). A percentage has its bar as well. A number the map sets has no pencil.
// A resource this cabinet has no amount for yet says "Not set", with a button to set it.

import { useState } from 'react';
import { Minus, Pencil, Plus, TriangleAlert } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { amount } from '@/lib/crisis/format';
import { isFromMap } from '@/lib/crisis/resourceKinds';
import { adjustResource, createResource, crisisError, type CrisisRef } from '@/lib/crisis/api';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Avatar, Btn, CK, fieldStyle, resourceIcon } from '../../crisisKit';
import ResourceHistoryDialog from './ResourceHistoryDialog';
import { FromMap } from './PieCard';
import ResourceSpark, { type Series } from './ResourceSpark';

/** A resource with no amount yet has an empty graph. */
const NONE: Series = [0];

export interface LastChange { delta: number; reason: string | null }

/** Reasons staff reach for most; a tap fills the reason box (they can still type their own). */
const REASONS = ['Spent', 'Lost in action', 'Reinforcements', 'Trade', 'Correction'] as const;

export function fmt(n: number): string {
  return amount(n);
}
export function signed(n: number): string { return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`; }

export default function ResourceTile({ refx, type, resource, target, last, canEdit: mayEdit, who, series, barColor, onClose }: {
  refx: CrisisRef; type: ResourceType; resource: Resource | null;
  target: { cabinet_id?: string; character_id?: string };
  last: LastChange | null; canEdit: boolean;
  /** The amounts over time for the small graph (undefined = still reading). */
  series?: Series | null;
  who?: { name: string; picture_url: string | null; color: string };
  /** The cabinet's colour, for the bar of a percentage. */
  barColor?: string;
  /** The editor was left: by Save (true) or Back (false). */
  onClose?: (saved: boolean) => void;
}) {
  const fromMap = isFromMap(type);
  const canEdit = mayEdit && !fromMap;
  const [open, setOpen] = useState(false);
  // Kept as typed: a number field reads "" while only the minus sign is there, and turning that into 0 wiped the minus.
  const [deltaText, setDeltaText] = useState('');
  const delta = Number(deltaText) || 0;
  const [initial, setInitial] = useState('0');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const unit = type.unit ? ` ${type.unit}` : '';

  const save = async () => {
    setBusy(true);
    try {
      if (!resource) {
        const n = Number(initial);
        if (!Number.isFinite(n)) { setHint('Type a number.'); return; }
        await createResource(refx, { type_id: type.id, amount: n, ...target });
        notifyOk(`${type.name} set`, 'crisis-resource');
      } else {
        if (!delta) { setHint('Change the amount first.'); return; }
        if (!reason.trim()) { setHint('Say why it changed.'); return; }
        await adjustResource(refx, resource.id, delta, reason.trim());
        notifyOk(`${type.name} changed`, 'crisis-resource');
      }
      setOpen(false); setDeltaText(''); setReason(''); setHint(null);
      onClose?.(true);
    } catch (e) {
      notifyErr(crisisError(e, 'Could not change the resource.'), 'crisis-resource');
    } finally { setBusy(false); }
  };

  const step = (d: number) => { setHint(null); setDeltaText((v) => String((Number(v) || 0) + d)); };
  // Quick steps grow with the amount, so a big stockpile does not need a hundred taps. Going below zero is warned about, never blocked.
  const now = resource?.amount ?? 0;
  const steps = Math.abs(now) >= 1000 ? [10, 100, 1000] : [1, 10, 100];
  const after = now + delta;
  const belowZero = !!resource && delta !== 0 && after < 0;

  const isBar = type.unit === '%' && now >= 0 && now <= 100;
  const tint = barColor ?? who?.color ?? CK.red;

  return (
    <div className={open ? 'res-t res-t-open' : 'res-t'} style={{ position: 'relative', display: 'flex', flexDirection: 'column', ...(open ? { gridColumn: '1 / -1', gridRow: 'auto' } : {}), background: `linear-gradient(165deg, ${CK.card} 45%, color-mix(in oklab, ${tint} 11%, ${CK.card}))`, borderRadius: 16, boxShadow: CK.shadow, padding: '12px 14px', minWidth: 0 }}>
      {/* Clicking the name or the amount opens the history graph. */}
      <button
        type="button"
        disabled={!resource}
        onClick={() => setHistory(true)}
        aria-label={`${type.name}: see how it changed`}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto', width: '100%', border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: resource ? 'pointer' : 'default', fontFamily: CK.font, color: 'inherit', borderRadius: 10 }}
      >
      <span className="flex items-center gap-2" style={{ color: CK.red, paddingRight: canEdit && resource && !open ? 30 : 0 }}>
        {who ? <Avatar name={who.name} src={who.picture_url} size={26} color={who.color} /> : <span style={{ flex: 'none', lineHeight: 0 }}>{resourceIcon(type.name, 18)}</span>}
        <span style={{ minWidth: 0, display: 'block' }}>
          {who && <span style={{ display: 'block', margin: 0, fontSize: 12.5, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{who.name}</span>}
          <span className="flex items-center gap-1.5" style={{ margin: 0, fontSize: who ? 11.5 : 13, fontWeight: 700, color: who ? CK.inkSoft : CK.ink, overflowWrap: 'anywhere' }}>
            {who && <span style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(type.name, 14)}</span>}{type.name}
          </span>
        </span>
      </span>
      <span className="res-t-main">
      <span className="res-t-words" style={{ lineHeight: 1 }}>
        {resource ? (
          <><b style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{fmt(resource.amount)}</b><span style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft }}>{type.unit === '%' ? '%' : unit}</span></>
        ) : <span style={{ fontSize: 13, color: CK.muted, fontWeight: 600 }}>Not set</span>}
      </span>
      <span className="res-t-graph" style={resource ? undefined : { opacity: 0.5 }}><ResourceSpark values={resource ? series : NONE} height={30} fill /></span>
      </span>
      {resource && isBar && (
        <span aria-hidden style={{ display: 'block', height: 8, borderRadius: 99, marginTop: 8, flex: 'none', background: CK.well, overflow: 'hidden' }}>
          <span style={{ display: 'block', height: '100%', width: `${now}%`, borderRadius: 99, background: `linear-gradient(90deg, color-mix(in oklab, ${tint} 72%, #fff), ${tint})`, transition: 'width 400ms' }} />
        </span>
      )}
      </button>
      {fromMap && <span style={{ marginTop: 5 }}><FromMap /></span>}
      {last && !fromMap && (
        <p style={{ margin: '4px 0 0', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
          <b style={{ color: last.delta < 0 ? CK.danger : CK.ok, fontVariantNumeric: 'tabular-nums' }}>{signed(last.delta)}</b>{last.reason ? `, ${last.reason}` : ''}
        </p>
      )}
      {canEdit && !open && resource && (
        <span style={{ position: 'absolute', top: 8, right: 8 }}>
          <HoverHint text="Change">
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={`Change ${type.name}`}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.94] transition-transform"
              style={{ border: 0, cursor: 'pointer', width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', background: CK.well, color: CK.forest }}
            >
              <Pencil size={14} strokeWidth={1.5} aria-hidden />
            </button>
          </HoverHint>
        </span>
      )}
      {canEdit && !open && !resource && (
        <div style={{ marginTop: 8 }}>
          <Btn tone="ghost" size="sm" onClick={() => setOpen(true)}>Set amount</Btn>
        </div>
      )}
      {canEdit && open && (
        <div className="flex flex-col" style={{ gap: 8, marginTop: 10 }}>
          {resource ? (
            <>
              <div className="flex flex-wrap items-center" style={{ gap: 4 }} role="group" aria-label="Quick steps">
                {[...steps].reverse().map((n) => (
                  <Btn key={`m${n}`} tone="ghost" size="sm" aria-label={`Take ${n} off`} onClick={() => step(-n)} style={{ padding: '4px 7px' }}><Minus size={12} strokeWidth={1.5} aria-hidden />{fmt(n)}</Btn>
                ))}
                {steps.map((n) => (
                  <Btn key={`p${n}`} tone="ghost" size="sm" aria-label={`Add ${n}`} onClick={() => step(n)} style={{ padding: '4px 7px' }}><Plus size={12} strokeWidth={1.5} aria-hidden />{fmt(n)}</Btn>
                ))}
              </div>
              <input type="number" value={deltaText} placeholder="0" onChange={(e) => { setHint(null); setDeltaText(e.target.value); }} aria-label="Change by" style={{ ...fieldStyle, textAlign: 'center', fontVariantNumeric: 'tabular-nums', padding: '6px 8px' }} />
              {delta !== 0 && (
                <p style={{ margin: 0, fontSize: 12.5, color: CK.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                  {fmt(now)} <span aria-hidden>to</span> <b style={{ color: belowZero ? CK.danger : CK.ink }}>{fmt(after)}</b>{unit}
                </p>
              )}
              {belowZero && (
                <p role="status" className="flex items-start" style={{ margin: 0, gap: 6, fontSize: 12.5, fontWeight: 700, color: CK.goldDeep }}>
                  <TriangleAlert size={14} strokeWidth={1.5} aria-hidden style={{ flex: 'none', marginTop: 1 }} />
                  This takes it below zero. You can still save it.
                </p>
              )}
              <input value={reason} onChange={(e) => { setReason(e.target.value); setHint(null); }} maxLength={300} aria-label="Reason" placeholder="Why it changed (required)" style={fieldStyle} />
              <span className="flex flex-wrap" style={{ gap: 5 }}>
                {REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => { setHint(null); setReason(r); }}
                    className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
                    style={{ border: 0, cursor: 'pointer', borderRadius: 8, padding: '3px 8px', fontSize: 11.5, fontWeight: 700, fontFamily: CK.font, background: reason === r ? CK.greenBtn : CK.well, color: reason === r ? '#fff' : CK.inkSoft }}
                  >
                    {r}
                  </button>
                ))}
              </span>
            </>
          ) : (
            <input type="number" value={initial} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setInitial(e.target.value)} aria-label="Starting amount" style={fieldStyle} />
          )}
          {hint && <span role="alert" style={{ fontSize: 12, fontWeight: 700, color: CK.red }}>{hint}</span>}
          <div className="flex gap-2">
            <Btn tone="green" size="sm" disabled={busy} onClick={save}>{resource ? `Save ${delta ? signed(delta) : ''}`.trim() : 'Save'}</Btn>
            <Btn tone="ghost" size="sm" onClick={() => { setOpen(false); setHint(null); setDeltaText(''); onClose?.(false); }}>Back</Btn>
          </div>
        </div>
      )}
      {history && resource && (
        <ResourceHistoryDialog resource={{ id: resource.id, amount: resource.amount }} typeName={type.name} unit={type.unit} color={who?.color ?? CK.red} onClose={() => setHistory(false)} />
      )}
    </div>
  );
}
