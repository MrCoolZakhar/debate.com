'use client';

// StepBack — the Back button at the top left of a step drawn inside another
// pop-up (prompt 76): pop-ups never stack, so Mark as paid, Mark as unpaid,
// Refund and the invoice details replace the person's drawer content and
// Back returns to the person.

import { ArrowLeft } from 'lucide-react';

export default function StepBack({ onBack, disabled }: { onBack: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="gv-st-link focus:outline-none" onClick={onBack} disabled={disabled}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, alignSelf: 'flex-start', padding: 0 }}>
      <ArrowLeft size={16} strokeWidth={2.4} aria-hidden /> Back
    </button>
  );
}
