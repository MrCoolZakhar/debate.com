'use client';

// The Store's thin line (prompt 53; board https://claude.ai/artifact/YYjAiRDbPMCSicct4MCvBx, artboard Main):
// one white 44px row that replaces the gift 14 band and the "Ready to use" card. Left, when paid pieces wait:
// how many and "Set them up" (the Your purchases tab). Right, while gift 14 is open: the forest chip with the
// end and the time left; once it was used: what it was used on. Draws nothing when both sides are empty.

import { Clock, Gift } from 'lucide-react';
import { FOREST, INK_SOFT } from './storeKit';

const CSS = `
.gv-sl{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 6px 0 16px;border-radius:14px;background:#FFFFFF;box-shadow:0 1px 0 rgba(27,56,40,0.06),0 10px 28px -18px rgba(27,56,40,0.45);flex-wrap:wrap}
.gv-sl-left{display:flex;align-items:center;gap:8px;font-size:14px;min-width:0}
.gv-sl-left b{font-weight:700}
.gv-sl-link{border:none;background:none;padding:0;font:inherit;font-weight:700;color:${FOREST};text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.gv-sl-link:focus{outline:none}
.gv-sl-link:focus-visible{outline:2px solid ${FOREST};outline-offset:2px;border-radius:4px}
.gv-sl-right{margin-left:auto;display:flex;align-items:center}
.gv-sl-chip{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:10px;background:${FOREST};color:#FFFFFF;font-size:13px;font-weight:600;white-space:nowrap}
.gv-sl-chip svg{color:#EED98A}
.gv-sl-used{font-size:13px;color:${INK_SOFT};padding-right:10px}
@media (max-width:640px){.gv-sl{padding:8px 10px 8px 14px}.gv-sl-right{margin-left:0}.gv-sl-chip{white-space:normal;height:auto;min-height:32px;padding:6px 12px}}
`;

export default function SetupLine({ pending, saleOpen, countdown, usedOn, onSetUp }: {
  pending: number;
  saleOpen: boolean;
  /** "3 days 4 hours", or '' when there is no countdown today. */
  countdown: string;
  /** What the 75% off was used on, while the offer still runs; null otherwise. */
  usedOn: string | null;
  onSetUp: () => void;
}) {
  const left = pending > 0;
  const right = saleOpen || !!usedOn;
  if (!left && !right) return null;
  return (
    <div className="gv-sl" role="note">
      <style>{CSS}</style>
      {left ? (
        <span className="gv-sl-left">
          <Clock size={18} strokeWidth={1.5} color="#8A5A00" aria-hidden />
          <b>{pending === 1 ? '1 purchase is waiting to be set up' : `${pending} purchases are waiting to be set up`}</b>
          <button type="button" className="gv-sl-link" onClick={onSetUp}>Set them up</button>
        </span>
      ) : null}
      {right ? (
        <span className="gv-sl-right">
          {saleOpen ? (
            // The offer ends 06:00 UTC on 1 January: the last day to order is 31 December (Christian, 27 Dec 2026).
            <span className="gv-sl-chip">
              <Gift size={16} strokeWidth={1.5} aria-hidden />
              75% off one whole order until 31 December{countdown ? ` · ${countdown} left` : ''}
            </span>
          ) : (
            <span className="gv-sl-used">Your 75% off was used on {usedOn}</span>
          )}
        </span>
      ) : null}
    </div>
  );
}
