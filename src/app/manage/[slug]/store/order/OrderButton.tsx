'use client';

// "Your order N", beside the Store's balances while the marketing order holds something (prompt 52). Its own
// small component so prompt 53's new header can move it as it is.

import { ShoppingBag } from 'lucide-react';

export default function OrderButton({ count, onOpen }: { count: number; onOpen: () => void }) {
  if (count <= 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="focus:outline-none focus-visible:ring-2"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, height: 40, padding: '0 16px', borderRadius: 999,
        border: '1.5px solid rgba(27,56,40,0.35)', background: '#FFFFFF', color: '#1C1410',
        fontFamily: 'inherit', fontSize: 14, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', alignSelf: 'center',
      }}
    >
      <ShoppingBag size={17} strokeWidth={1.5} aria-hidden />
      Your order <span style={{ fontVariantNumeric: 'tabular-nums' }}>{count}</span>
    </button>
  );
}
