// How a manual payment was made, in words (prompts 12 and 13, Dec 2026): the kind of
// the payment method (payment_way_kind on money_things_to_do and my_started_payments),
// then the organiser's own name for it in brackets. "Paid through: Payment link (Test)"
// in Things to Do, "Paying through Payment link (Test)" on /pay.

export const PAYMENT_WAY_KIND_WORD: Record<string, string> = {
  link: 'Payment link',
  bank: 'Bank transfer',
  qr: 'QR code',
  phone: 'Phone payment',
  in_person: 'In person',
};

/** "Payment link (Test)"; the kind alone with no name; the name alone with no known kind; null with neither. */
export function paymentWayLabel(kind: string | null | undefined, name: string | null | undefined): string | null {
  const word = kind ? PAYMENT_WAY_KIND_WORD[kind] : undefined;
  const n = name?.trim() || '';
  if (word) return n ? `${word} (${n})` : word;
  return n || null;
}
