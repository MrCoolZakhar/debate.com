'use client';

// "Delegate fee" under step 7's cards, shown when the organiser picks "Delegates
// pay a fee" (Peter, 17 Dec 2026). An amount field with the currency picker on
// its right: the same CurrencyPicker Financials uses, limited to the currencies
// the database knows rates for (the list Financials' currency chip offers).
//
// The amount is the organiser's own number in the currency's MAJOR units (25
// means 25.00), exactly what Settings writes to application_role_configs.fee_amount.
// It is optional. The parent owns both values; an empty amount changes nothing.

import { useEffect, useState } from 'react';
import { CurrencyPicker } from '@/components/CurrencyPicker';
import { loadFxRates } from '@/lib/fxRates';
import { NEU, OUTFIT, EASE } from '@/components/neu';

/** Keeps only digits and one decimal point (a comma counts as the point), at most two decimals. */
export function cleanFeeInput(raw: string): string {
  let v = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const dot = v.indexOf('.');
  if (dot !== -1) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, '').slice(0, 2);
  return v.slice(0, 10);
}

/** The typed fee as a number in major units, or 0 when empty or not a number. */
export function parseFee(raw: string): number {
  const n = parseFloat(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

export default function DelegateFeePanel({ amount, currency, onAmount, onCurrency }: {
  amount: string;
  /** The code shown in the picker: the organiser's pick, else the country's suggestion. */
  currency: string;
  onAmount: (v: string) => void;
  onCurrency: (code: string) => void;
}) {
  const [codes, setCodes] = useState<string[] | undefined>(undefined);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    let alive = true;
    void loadFxRates().then((rates) => {
      if (alive && rates.size > 0) setCodes([...rates.keys()].map((k) => k.toUpperCase()));
    });
    return () => { alive = false; };
  }, []);

  return (
    <div
      className="gv-wz-rise"
      style={{ marginTop: 18, padding: '18px 20px 20px', borderRadius: 16, backgroundColor: '#FFFFFF', boxShadow: '0 1px 2px rgba(27,56,40,0.06), 0 6px 20px -6px rgba(27,56,40,0.16)' }}
    >
      <label htmlFor="gv-delegate-fee" style={{ display: 'block', fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, color: NEU.ink, marginBottom: 10 }}>
        Delegate fee
      </label>
      <div className="flex items-stretch" style={{ gap: 10 }}>
        <input
          id="gv-delegate-fee"
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(e) => onAmount(cleanFeeInput(e.target.value))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="e.g. 25"
          autoComplete="off"
          style={{
            flex: '1 1 0', minWidth: 0, backgroundColor: '#FFFFFF', borderRadius: 12, padding: '14px 16px',
            border: `1.5px solid ${focused ? NEU.forest : 'rgba(27,56,40,0.22)'}`,
            fontSize: 16, fontWeight: 600, color: NEU.ink, fontFamily: OUTFIT, outline: 'none',
            fontVariantNumeric: 'tabular-nums', transition: `border-color 180ms ${EASE}`,
          }}
        />
        <div style={{ flex: '0 0 auto', width: 168 }}>
          <CurrencyPicker value={currency} onChange={onCurrency} options={codes} variant="bordered" ariaLabel="Fee currency" style={{ minHeight: 52 }} />
        </div>
      </div>
      <p style={{ margin: '10px 0 0', fontFamily: OUTFIT, fontSize: 13.5, color: NEU.inkSoft, lineHeight: 1.5 }}>
        Optional. Leave it empty and your dashboard walks you through prices next.
      </p>
    </div>
  );
}
