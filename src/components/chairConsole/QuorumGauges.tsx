'use client';

// ─────────────────────────────────────────────────────────────────────────────
// QuorumGauges: the attendance and majority read-out in the floating chair sidebar's
// masthead (chair console, owner's pick R9 "Medium", Nov 2026). Today's half-circle gauges
// (QuorumRings), resized: a 48px arc, stroke 6 with round caps, the number SMALL (13px)
// inside the curve at its foot with clear space under the stroke, the label beneath.
//   Present   the delegations present                    (full arc)
//   2/3       ceil(present x 2/3)                         (2/3 of the arc)
//   1/2+1     floor(present / 2) + 1                      (half the arc)
// The arc is a pictogram of the fraction, never a live value, so it never animates. The same
// numbers and the same counting as QuorumRings (observers included), which the pre-session
// roll call and the voting page keep. `trailing` (the Add a seat button) ends the same line.
// The quorum line appears only when Settings -> Voting -> Quorum is set.
// ─────────────────────────────────────────────────────────────────────────────

import type { ReactNode } from 'react';
import { Check, TriangleAlert } from 'lucide-react';
import { useT } from '@/contexts/LanguageContext';

const OUTFIT = "var(--font-brand), sans-serif";
const ARC = 'M 4 25 A 20 20 0 0 1 44 25';

function Gauge({ value, label, fill, color, aria }: { value: number; label: string; fill: number; color: string; aria: string }) {
  const pct = Math.min(1, Math.max(0, fill)) * 100;
  return (
    <li aria-label={aria} className="flex flex-col items-center shrink-0" style={{ width: 56, gap: 6 }}>
      <span aria-hidden className="relative block" style={{ width: 48, height: 25 }}>
        <svg width={48} height={25} viewBox="0 0 48 25" className="absolute inset-0 overflow-visible rtl:-scale-x-100">
          <path d={ARC} fill="none" stroke="rgba(237,231,216,0.15)" strokeWidth={6} strokeLinecap="round" />
          <path d={ARC} fill="none" stroke={color} strokeWidth={6} strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} />
        </svg>
        <span className="absolute inset-x-0 text-center tabular-nums" style={{ bottom: -1, fontFamily: OUTFIT, fontSize: value > 99 ? 11 : 13, fontWeight: 900, color: '#F4EFE3', lineHeight: 1 }}>{value}</span>
      </span>
      <span aria-hidden className="whitespace-nowrap" style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: 'rgba(237,231,216,0.8)', lineHeight: 1 }}>{label}</span>
    </li>
  );
}

export default function QuorumGauges({ present, total, quorumNeeded = null, trailing }: {
  /** Delegations present, observers included. */
  present: number;
  /** Delegations on the roster, observers included. */
  total: number;
  /** Delegations the quorum rule requires, or null when no rule is set. */
  quorumNeeded?: number | null;
  /** Drawn at the inline end of the row (the Add a seat button). */
  trailing?: ReactNode;
}) {
  const t = useT();
  const twoThirds = Math.ceil((present * 2) / 3);
  const majority = Math.floor(present / 2) + 1;
  const quorumMet = quorumNeeded !== null && present >= quorumNeeded;
  return (
    // @container: the Add a seat button folds to its + when this row is narrow.
    <div className="@container flex flex-col gap-2">
      {quorumNeeded !== null && (
        <p
          className="m-0 flex items-center gap-1"
          style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, lineHeight: 1.15, color: quorumMet ? '#9FD3AE' : '#F2C77E' }}
        >
          {quorumMet ? <Check size={12} strokeWidth={3} aria-hidden className="shrink-0" /> : <TriangleAlert size={12} strokeWidth={2.5} aria-hidden className="shrink-0" />}
          <span>{quorumMet ? t('identity_quorum_met') : t('identity_quorum_needs', { n: quorumNeeded })}</span>
        </p>
      )}
      <div className="flex items-end gap-2.5">
        <ul role="group" aria-label={t('identity_quorum_group')} title={t('identity_observers_counted')} className="m-0 p-0 list-none flex items-end gap-2.5">
          <Gauge value={present} label={t('identity_present')} fill={1} color="#5FA877" aria={t('identity_present_aria', { n: present, total })} />
          <Gauge value={twoThirds} label={t('identity_tab_two_thirds')} fill={2 / 3} color="#E3C166" aria={t('identity_two_thirds_aria', { n: twoThirds })} />
          <Gauge value={majority} label={t('identity_tab_majority')} fill={0.5} color="rgba(237,231,216,0.7)" aria={t('identity_majority_aria', { n: majority })} />
        </ul>
        {trailing ? <div className="ms-auto shrink-0" style={{ marginBottom: 2 }}>{trailing}</div> : null}
      </div>
    </div>
  );
}
