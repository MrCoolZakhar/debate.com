'use client';

// CoverPickPopup (prompt 74): "Who Do You Pay For?", opened by choosing Some on
// the leader card's Who you pay for control, or by "Change who you pay for"
// while the mode is already Some. One tick row per delegate who joined; a
// delegate who paid their own ticket is shown unticked and cannot be picked. At
// most as many ticks as the Expected size (prompt 99: ticking more than the leader
// pays for adds a ticket for them, sent as p_count). Save is one verified write
// (set_delegation_cover with mode 'some' and the ticked ids); Cancel closes and
// the mode stays what it was.

import { useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { usePortalTheme } from '../../pay/ManualPayPopup';
import { setDelegationCover, type Cover } from './coverApi';
import { BTN_CLASS, DANGER, FONT, INK, INK_SOFT, primaryBtn, secondaryBtn } from './leaderKit';

const CSS = `
.gv-buy-panel.gv-cpk-panel{max-width:560px;min-height:0}
.gv-buy-panel.gv-cpk-panel .gv-buy-body{flex-direction:column}
.gv-cpk{padding:26px 24px 24px;display:flex;flex-direction:column;gap:14px;width:100%}
.gv-cpk-row{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border-radius:14px;border:none;background:#FFFFFF;text-align:left;cursor:pointer;font-family:inherit;color:${INK};box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--gv-main) 14%, transparent)}
.gv-cpk-row[aria-checked="true"]{box-shadow:inset 0 0 0 2px var(--gv-main)}
.gv-cpk-row:disabled{cursor:default;opacity:0.6}
.gv-cpk-row:focus{outline:none}
.gv-cpk-row:focus-visible{box-shadow:inset 0 0 0 3px var(--gv-main)}
.gv-cpk-dot{width:22px;height:22px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;border-radius:6px;box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--gv-main) 40%, transparent);color:var(--gv-on-main)}
.gv-cpk-row[aria-checked="true"] .gv-cpk-dot{background:var(--gv-main);box-shadow:none}
`;

export default function CoverPickPopup({ societyId, cover, onSaved, onClose }: {
  societyId: string;
  cover: Cover;
  /** The saved cover; the card refreshes from it. */
  onSaved: (c: Cover) => void;
  onClose: () => void;
}) {
  const [themeMarker, themeVars] = usePortalTheme();
  const [ticked, setTicked] = useState<Set<string>>(
    () => new Set(cover.members.filter(m => (cover.mode === 'some' ? m.picked : m.covered) && !m.pays_own).map(m => m.application_id)),
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const busyRef = useRef(false);
  // Prompt 99: tickets follow who you pay for, so ticks may go past today's tickets up to the Expected size.
  const max = Math.max(cover.tickets, cover.expectedSize ?? 0);
  const payingFor = cover.coverCount ?? cover.covered;

  const save = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setErr('');
    // More ticked than they pay for: the count follows (a ticket is added); fewer never lowers it.
    const r = await setDelegationCover(societyId, 'some', [...ticked], ticked.size > payingFor ? ticked.size : null);
    busyRef.current = false; setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    onSaved(r.cover);
    onClose();
  };

  return (
    <>
      <span ref={themeMarker} hidden />
      <PurchaseShell tone="light" label="Who do you pay for" onClose={() => { if (!busyRef.current) onClose(); }} panelClass="gv-cpk-panel" testId="cover-pick">
        <style>{PURCHASE_CSS}{CSS}</style>
        <div className="gv-cpk" style={{ ...themeVars, fontFamily: FONT }}>
          <h2 style={{ margin: 0, paddingRight: 40, fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>Who Do You Pay For?</h2>
          <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.5, color: INK_SOFT }}>Tick the delegates you pay for. The others pay their own ticket.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {cover.members.length === 0 && <p style={{ margin: 0, fontSize: 14.5, color: INK_SOFT }}>Nobody has joined your delegation yet</p>}
            {cover.members.map(m => {
              const on = ticked.has(m.application_id);
              const full = !on && ticked.size >= max;
              return (
                <button key={m.application_id} type="button" role="checkbox" aria-checked={on} className="gv-cpk-row"
                  disabled={m.pays_own || full || busy}
                  onClick={() => {
                    setErr('');
                    const next = new Set(ticked);
                    if (on) next.delete(m.application_id); else next.add(m.application_id);
                    setTicked(next);
                  }}>
                  <span className="gv-cpk-dot" aria-hidden>{on && <Check size={14} strokeWidth={2.5} />}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b className="[overflow-wrap:anywhere]" style={{ display: 'block', fontSize: 15.5, fontWeight: 700 }}>{m.name || 'A delegate'}</b>
                    <small style={{ display: 'block', marginTop: 2, fontSize: 13, color: INK_SOFT }}>
                      {m.pays_own ? 'Paid their own ticket' : m.role === 'head-delegate' ? 'Head delegate' : 'Delegate'}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>{ticked.size} of {max} tickets given</p>
          {err && <p role="alert" style={{ margin: 0, fontSize: 14, color: DANGER }}>{err}</p>}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button type="button" className={BTN_CLASS} style={primaryBtn} disabled={busy} onClick={() => { void save(); }}>{busy ? 'Saving' : 'Save'}</button>
            <button type="button" className={BTN_CLASS} style={secondaryBtn} disabled={busy} onClick={onClose}>Cancel</button>
          </div>
        </div>
      </PurchaseShell>
    </>
  );
}
