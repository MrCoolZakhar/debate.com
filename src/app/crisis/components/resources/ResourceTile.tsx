'use client';
// Gavelling Crisis: one resource tile (round 2, 14 Dec 2026): the name and the amount, a small graph of how it changed, the last change,
// and for staff with the power a pencil that opens the stepper and the reason in place (the tile then takes the whole row).
// Tiles come in different sizes on purpose (Peter, 22 Dec 2026): the pinned ones wide or tall with a big graph, the rest small. A percentage is
// a ring instead of a small graph. A force (ships, aircraft) sits in the Forces band with what the map shows. Pins are the backroom's.
// A resource this cabinet has no amount for yet says "Not set", with a button to set it.

import { useState } from 'react';
import { Map as MapIcon, Minus, Pencil, Pin, PinOff, Plus, TriangleAlert } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { amount } from '@/lib/crisis/format';
import { isFromMap } from '@/lib/crisis/resourceKinds';
import { adjustResource, createResource, crisisError, saveResourceType, type CrisisRef } from '@/lib/crisis/api';
import type { Resource, ResourceType } from '@/lib/crisis/types';
import { Avatar, Btn, CK, fieldStyle, resourceIcon } from '../../crisisKit';
import ResourceHistoryDialog from './ResourceHistoryDialog';
import { FromMap } from './PieCard';
import { PercentRing } from './SharePie';
import { OnMap } from './ForcesBand';
import { forceOf, MAX_PINS, type Place } from '@/lib/crisis/forces';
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

export default function ResourceTile({ refx, type, resource, target, last, canEdit: mayEdit, who, series, barColor, onClose, place, onMap, pins }: {
  refx: CrisisRef; type: ResourceType; resource: Resource | null;
  target: { cabinet_id?: string; character_id?: string };
  last: LastChange | null; canEdit: boolean;
  /** The amounts over time for the small graph (undefined = still reading). */
  series?: Series | null;
  who?: { name: string; picture_url: string | null; color: string };
  /** The cabinet's colour, for the bar of a percentage. */
  barColor?: string;
  /** Its place in the irregular layout, or 'force' in the Forces band; left out: a plain tile (a character's). */
  place?: Place | 'force';
  /** A force: how many stand on the map. */
  onMap?: number;
  /** How many resources are pinned; given only where this one can be pinned. */
  pins?: number;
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
  const look = place === 'force' ? 'force' : place?.look ?? 'plain';
  const force = look === 'force';
  const pinned = !!type.pinned_at;
  const canPin = mayEdit && pins !== undefined && !open;
  const pin = async () => {
    if (!pinned && (pins ?? 0) >= MAX_PINS) { notifyErr('Three are pinned already. Unpin one first.', 'crisis-resource'); return; }
    setBusy(true);
    try { await saveResourceType(refx, type.id, { pinned_at: pinned ? null : new Date().toISOString() }); onClose?.(true); }
    catch (e) { notifyErr(crisisError(e, 'Could not pin the resource.'), 'crisis-resource'); }
    finally { setBusy(false); }
  };
  // A small tile that stands alone beside the tall one has room for a big ring and number.
  const roomy = look === 'small' && place !== 'force' && (place?.rows ?? 0) > 2;
  const size = roomy ? 40 : { wide: 44, tall: 38, small: 28, plain: 28, force: 22 }[look];
  // A force nobody typed an amount for is simply what the map shows.
  const auto = force && !resource && !!onMap;
  const name = auto ? forceOf(type)?.label ?? type.name : type.name;
  const ring = isBar && !!resource;
  const tint = barColor ?? who?.color ?? CK.red;

  return (
    <div className={`${force ? 'res-force' : 'res-t'}${open ? ' res-t-open' : ''}`} data-look={look} style={{ ...(place && place !== 'force' && !open ? { gridColumn: `span ${place.cols}`, gridRow: `span ${place.rows}` } : {}), position: 'relative', display: 'flex', flexDirection: 'column', ...(open ? { gridColumn: '1 / -1', gridRow: 'auto' } : {}), minWidth: 0, ...(force ? {} : { background: `linear-gradient(165deg, ${CK.card} 45%, color-mix(in oklab, ${tint} 11%, ${CK.card}))`, borderRadius: 16, boxShadow: CK.shadow, padding: look === 'wide' ? '14px 18px' : '12px 14px' }) }}>
      {/* Clicking the name or the amount opens the history graph. */}
      <button
        type="button"
        disabled={!resource}
        onClick={() => setHistory(true)}
        aria-label={`${type.name}: see how it changed`}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ display: 'flex', flexDirection: 'column', flex: '1 0 auto', width: '100%', border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: resource ? 'pointer' : 'default', fontFamily: CK.font, color: 'inherit', borderRadius: 10 }}
      >
      <span className="res-t-title flex items-center gap-2" style={{ color: CK.red, paddingRight: open || (!canEdit && !canPin) ? 0 : force || look !== 'wide' || !pinned ? 32 : 68 }}>
        {who ? <Avatar name={who.name} src={who.picture_url} size={26} color={who.color} /> : <span style={{ flex: 'none', lineHeight: 0 }}>{resourceIcon(type.name, look === 'wide' || look === 'tall' ? 20 : 18)}</span>}
        <span style={{ minWidth: 0, display: 'block', overflowWrap: 'break-word' }}>
          {who && <span style={{ display: 'block', margin: 0, fontSize: 12.5, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{who.name}</span>}
          <span className="flex items-center gap-1.5" style={{ margin: 0, fontSize: who ? 11.5 : look === 'wide' || look === 'tall' ? 15 : 13, fontWeight: who || look === 'small' || force ? 700 : 800, color: who ? CK.inkSoft : CK.ink, overflowWrap: 'break-word' }}>
            {who && <span style={{ color: CK.red, lineHeight: 0 }}>{resourceIcon(type.name, 14)}</span>}{name}
          </span>
        </span>
      </span>
      <span className="res-t-main">
      <span className="res-t-words" style={{ lineHeight: 1 }}>
        {resource ? (
          <><b className="res-t-num" style={{ fontSize: size, fontWeight: 800, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{fmt(resource.amount)}</b><span style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft }}>{type.unit === '%' ? '%' : unit}</span></>
        ) : auto ? (
          <span className="inline-flex items-center" style={{ gap: 6 }}><b style={{ fontSize: size, fontWeight: 800, letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{fmt(onMap ?? 0)}</b><MapIcon size={14} strokeWidth={1.5} role="img" aria-label="From the map" style={{ color: CK.red }} /></span>
        ) : <span style={{ fontSize: 13, color: CK.muted, fontWeight: 600 }}>Not set</span>}
        {force && last && <b className="res-force-last" style={{ marginLeft: 6, fontSize: 12, fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: last.delta < 0 ? CK.danger : CK.ok }}>{signed(last.delta)}</b>}
      </span>
      {ring && <PercentRing pct={now} color={tint} size={look === 'wide' ? 76 : look === 'tall' || roomy ? 84 : 46}>{resourceIcon(type.name, look === 'wide' || look === 'tall' || roomy ? 28 : 18)}</PercentRing>}
      {!force && (!ring || look === 'wide') && <span className="res-t-graph" style={resource ? undefined : { opacity: 0.5 }}><ResourceSpark values={resource ? series : NONE} height={30} fill /></span>}
      </span>
      </button>
      {((!auto && !!onMap) || (last && !fromMap && !force)) && (
        <span className="flex items-center flex-wrap" style={{ gap: '1px 12px', marginTop: 4 }}>
          {!auto && !!onMap && <OnMap n={onMap} />}
          {last && !fromMap && !force && (
            <span style={{ fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}><b style={{ color: last.delta < 0 ? CK.danger : CK.ok, fontVariantNumeric: 'tabular-nums' }}>{signed(last.delta)}</b>{last.reason ? `, ${last.reason}` : ''}</span>
          )}
        </span>
      )}
      {fromMap && <span style={{ marginTop: 5 }}><FromMap /></span>}
      {canPin && (
        <span className="res-pin" data-on={pinned ? '' : undefined} style={{ position: 'absolute', right: force ? -4 : 8, zIndex: 1, ...(look === 'wide' ? { top: 8, marginRight: canEdit && resource ? 36 : 0 } : { top: (force ? -4 : 8) + (canEdit && (resource || force) ? 34 : 0) }) }}>
          <HoverHint text={pinned ? 'Unpin' : 'Pin: show it big'}>
            <button type="button" disabled={busy} onClick={() => { void pin(); }} aria-pressed={pinned} aria-label={`${pinned ? 'Unpin' : 'Pin'} ${type.name}`}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.96] transition-transform"
              style={{ border: 0, cursor: 'pointer', width: 32, height: 32, borderRadius: 10, display: 'grid', placeItems: 'center', background: pinned && !force ? 'transparent' : '#F8F0F0', color: CK.red }}>
              {pinned ? <Pin size={14} strokeWidth={1.5} fill="currentColor" aria-hidden className="res-pin-on" /> : <Pin size={14} strokeWidth={1.5} aria-hidden />}
              {pinned && <PinOff size={14} strokeWidth={1.5} aria-hidden className="res-pin-off" />}
            </button>
          </HoverHint>
        </span>
      )}
      {canEdit && !open && (resource || force) && (
        <span className={force ? 'res-force-edit' : undefined} style={{ position: 'absolute', top: force ? -4 : 8, right: force ? -4 : 8 }}>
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
      {canEdit && !open && !resource && !force && (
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
