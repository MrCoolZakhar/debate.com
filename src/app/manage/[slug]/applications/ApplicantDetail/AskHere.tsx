'use client';

// A question about the open applicant, asked in the pop-up's own bar where the buttons were
// ("Accept Lucas Moreau?"), so no second pop-up ever opens on top of it (Peter, .claude/rules/ui.md).
// It takes the same config as useConfirmModal and answers the same way.

import { useEffect, useRef, useState } from 'react';
import CrispButton from '@/components/CrispButton';
import type { ConfirmModalConfig, ConfirmModalResult } from '@/components/ConfirmModal';
import { OUTFIT } from './kit';

export default function AskHere({ config, onAnswer }: { config: ConfirmModalConfig; onAnswer: (r: ConfirmModalResult) => void }) {
  const { title, body, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, checkbox, onConfirm } = config;
  const [checked, setChecked] = useState(checkbox?.defaultChecked ?? false);
  const [busy, setBusy] = useState(false);

  // The keyboard and a screen reader land on the question.
  const boxRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { boxRef.current?.focus(); }, []);

  async function yes() {
    if (busy) return;
    if (onConfirm) {
      setBusy(true);
      try { await onConfirm(checked); } finally { setBusy(false); }
    }
    onAnswer({ confirmed: true, checked });
  }

  return (
    <div ref={boxRef} tabIndex={-1} role="alertdialog" aria-labelledby="apd-ask" className="apdAsk focus:outline-none flex flex-wrap items-center" style={{ gap: '14px 24px', fontFamily: OUTFIT }}>
      <div className="min-w-0" style={{ flex: '1 1 300px' }}>
        <p id="apd-ask" className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.25, color: '#1C1410' }}>{title}</p>
        {body && <div className="[overflow-wrap:anywhere]" style={{ marginTop: 3, fontSize: 15, lineHeight: 1.5, color: '#4A4037' }}>{body}</div>}
        {checkbox && (
          <label className="flex items-start gap-2.5" style={{ marginTop: 10, fontSize: 15, lineHeight: 1.45, color: '#1C1410', cursor: checkbox.disabled || busy ? 'not-allowed' : 'pointer', opacity: checkbox.disabled ? 0.6 : 1 }}>
            <input type="checkbox" checked={checked} disabled={checkbox.disabled || busy} onChange={e => setChecked(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: '#1B3828', flexShrink: 0 }} />
            <span>
              {checkbox.label}
              {checkbox.disabled && checkbox.disabledNote && <span className="block" style={{ fontSize: 13.5, color: '#5C5048' }}>{checkbox.disabledNote}</span>}
            </span>
          </label>
        )}
      </div>
      <div className="flex flex-shrink-0 justify-end" style={{ gap: 10, marginInlineStart: 'auto' }}>
        <CrispButton tone="line" size={52} disabled={busy} onClick={() => onAnswer({ confirmed: false, checked })}>{cancelLabel}</CrispButton>
        <CrispButton tone="forest" size={52} disabled={busy} onClick={() => { void yes(); }} style={{ minWidth: 128, ...(danger ? { background: '#8E1F1F' } : null) }}>{confirmLabel}</CrispButton>
      </div>
    </div>
  );
}
