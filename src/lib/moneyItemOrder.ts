// One way to list money items for every screen a person or organiser reads.
// Tickets are never numbered (Christian, 9 Dec 2026): buying 2 of the same
// shirt is "Shirt x 2", never "Shirt 1" and "Shirt 2". The 10 Nov 2026 "number
// order" rule is gone. Stored names may still carry a number (past conferences
// keep theirs), so every screen strips it with displayName and folds items with
// the same name, amount and state into one row with groupMoneyItems. Display
// only: never use this to change what is sent to a server or which ids are ticked.
//
// Order, by group:
//   0 delegate tickets (kind 'pledge_spot' or a "Delegate Ticket" name)
//   1 advisor tickets (kind 'advisor_spot' or an "Advisor Ticket" name)
//   2 any other "... Ticket"
//   3 the registration / application fee (kind 'app_fee')
//   4 role fees and everything else
//   5 add-ons (kind 'addon')
// Inside a group: alphabetical by the shown name.

type Item = { label?: string | null; kind?: string | null };

/** The name shown for a money item: trimmed, and a ticket's trailing " {digits}" (or " #{digits}")
 *  removed, only when what comes before it ends with the word "Ticket" or is "Delegation Spot"
 *  ("Delegate Ticket 3" is "Delegate Ticket"). Any other label is returned trimmed and unchanged,
 *  so an add-on "Day 2" never shows as "Day" or merges with "Day 1" (prompt 69). */
export function displayName(label: string | null | undefined): string {
  const l = (label ?? '').trim();
  const m = l.match(/^(.*?)\s+#?\d+$/);
  if (!m) return l;
  const before = m[1].trim();
  return /\bTicket$/.test(before) || before === 'Delegation Spot' ? before : l;
}

export function moneyItemGroup(label: string, kind?: string | null): number {
  const l = displayName(label);
  if (/^Delegate Ticket\b/i.test(l) || kind === 'pledge_spot') return 0;
  if (/^Advisor Ticket\b/i.test(l) || kind === 'advisor_spot') return 1;
  if (/\bTicket$/i.test(l)) return 2;
  if (kind === 'app_fee' || /^(Registration Fee|Application fee)/i.test(l)) return 3;
  if (kind === 'addon') return 5;
  return 4;
}

export function compareMoneyItems(a: Item, b: Item): number {
  const ga = moneyItemGroup(a.label ?? '', a.kind);
  const gb = moneyItemGroup(b.label ?? '', b.kind);
  if (ga !== gb) return ga - gb;
  return displayName(a.label).localeCompare(displayName(b.label), undefined, { numeric: true, sensitivity: 'base' });
}

export interface MoneyGroup<T> { key: string; name: string; count: number; unit: number; total: number; items: T[] }

/**
 * Items with the same shown name, unit amount and state, as one row "{name} x {count}".
 * Items keep their order inside a group; groups come in the order of their first item.
 */
export function groupMoneyItems<T>(items: T[], opts: {
  amountOf: (i: T) => number;
  stateOf?: (i: T) => string;
  labelOf?: (i: T) => string | null | undefined;
}): MoneyGroup<T>[] {
  const labelOf = opts.labelOf ?? ((i: T) => (i as { label?: string | null }).label ?? '');
  const groups = new Map<string, MoneyGroup<T>>();
  for (const it of items) {
    const name = displayName(labelOf(it));
    const unit = opts.amountOf(it);
    const key = `${name}|${unit}|${opts.stateOf ? opts.stateOf(it) : ''}`;
    let g = groups.get(key);
    if (!g) { g = { key, name, count: 0, unit, total: 0, items: [] }; groups.set(key, g); }
    g.items.push(it);
    g.count += 1;
    g.total += unit;
  }
  return [...groups.values()];
}

/** "Delegate Ticket x 8", or just the name for one. */
export function groupLabel(g: { name: string; count: number }): string {
  return g.count > 1 ? `${g.name} x ${g.count}` : g.name;
}
