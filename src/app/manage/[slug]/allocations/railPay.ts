'use client';

// The unassigned rail's payment filter (owner, 15 Nov 2026): allocate paid
// people first. Paid = moneyState 'paid' or 'none' (nothing owed); Not paid =
// everything else. Read from the invoices (src/lib/applicationMoney.ts), kept
// in the URL as ?pay=paid / ?pay=unpaid.

import { moneySettled, type MoneyState } from '@/lib/applicationMoney';

export type RailPay = 'all' | 'paid' | 'unpaid';

export function railPayFromUrl(v: string | null): RailPay {
  return v === 'paid' || v === 'unpaid' ? v : 'all';
}

export function matchesRailPay(state: MoneyState, filter: RailPay): boolean {
  if (filter === 'all') return true;
  return filter === 'paid' ? moneySettled(state) : !moneySettled(state);
}
