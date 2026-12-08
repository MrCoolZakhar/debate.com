'use client';

// "Your order", the right column of the order pop-up on every step but Pay and Done (prompt 52, board A):
// each item with its icon, title, line, whether it is set up, the full price struck and the price; a remove X
// per row; the gift 14 line while the sale is open; the total.

import { ShoppingBag, Tag, X } from 'lucide-react';
import type { OrderItem } from '@/lib/marketingOrder';
import { KindIcon } from './orderKit';

export default function OrderRail({ items, saleOpen, isSetUp, onRemove, onOpen }: {
  items: OrderItem[];
  saleOpen: boolean;
  isSetUp: (it: OrderItem) => boolean;
  onRemove: (it: OrderItem) => void;
  /** Opens an item again (its set-up, or its days). */
  onOpen: (it: OrderItem) => void;
}) {
  const full = items.reduce((n, it) => n + it.full, 0);
  const total = items.reduce((n, it) => n + it.price, 0);
  return (
    <aside className="gv-ord-rail" aria-label="Your order">
      <div className="gv-ord-rail-head">
        <ShoppingBag size={20} strokeWidth={1.5} aria-hidden />
        <b>Your order</b>
        <span>{items.length} {items.length === 1 ? 'item' : 'items'}</span>
      </div>
      {items.length === 0 ? (
        <p className="gv-ord-soft" style={{ margin: '12px 0 0', fontSize: 13 }}>Nothing yet. Pick something on the left.</p>
      ) : (
        <ul className="gv-ord-rail-list">
          {items.map((it) => {
            const done = isSetUp(it);
            return (
              <li key={it.key}>
                <span className="gv-ord-ico"><KindIcon kind={it.kind} /></span>
                <div className="gv-ord-rail-main">
                  <button type="button" className="gv-ord-rail-title" onClick={() => onOpen(it)}>{it.title}</button>
                  <span className="gv-ord-soft" style={{ fontSize: 12 }}>{it.line}</span>
                  <span className="gv-ord-state" data-done={done || undefined}>{done ? 'Set up' : 'Set up later'}</span>
                </div>
                <div className="gv-ord-rail-price">
                  {it.price < it.full ? <span className="gv-ord-was">{it.full}</span> : null}
                  <b>{it.price}</b>
                </div>
                <button type="button" className="gv-ord-x" aria-label={`Remove ${it.title}`} onClick={() => onRemove(it)}>
                  <X size={14} strokeWidth={1.8} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {saleOpen ? (
        <p className="gv-ord-sale">
          <Tag size={16} strokeWidth={1.5} aria-hidden />
          <span>75% off your whole order, once for this conference</span>
        </p>
      ) : null}
      <div className="gv-ord-total">
        <span className="gv-ord-soft">Total</span>
        <span>
          {total < full ? <span className="gv-ord-was">{full}</span> : null}{' '}
          <b>{total}</b> {total === 1 ? 'credit' : 'credits'}
        </span>
      </div>
    </aside>
  );
}
