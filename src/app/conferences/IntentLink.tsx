'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ComponentProps, type FocusEvent, type MouseEvent, type PointerEvent } from 'react';

type LinkProps = ComponentProps<typeof Link>;

/** How long a mouse rests on a link before its page is fetched. Crossing a card on the way elsewhere is not intent. */
const REST_MS = 120;

/**
 * A Link that prefetches on INTENT: a mouse resting on it, or keyboard focus. Never on
 * entering the viewport (25 Oct 2026), and never on touchstart (Vercel cost, 29 Dec 2026):
 * on a phone every scroll begins with a touch, usually on some link, and each one fetched a
 * whole page in several requests. A tap navigates at once anyway. The router dedupes repeated
 * prefetches of the same address.
 */
export default function IntentLink({ href, onPointerEnter, onPointerLeave, onClick, onFocus, ...rest }: LinkProps) {
  const router = useRouter();
  const target = typeof href === 'string' ? href : null;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const warm = () => {
    if (!target) return;
    try {
      router.prefetch(target);
    } catch {
      // A prefetch is an optimisation: the click still navigates.
    }
  };
  return (
    <Link
      href={href}
      prefetch={false}
      onPointerEnter={(e: PointerEvent<HTMLAnchorElement>) => {
        if (e.pointerType === 'mouse') { cancel(); timer.current = setTimeout(warm, REST_MS); }
        onPointerEnter?.(e);
      }}
      onPointerLeave={(e: PointerEvent<HTMLAnchorElement>) => { cancel(); onPointerLeave?.(e); }}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => { cancel(); onClick?.(e); }}
      onFocus={(e: FocusEvent<HTMLAnchorElement>) => { if (e.currentTarget.matches(':focus-visible')) warm(); onFocus?.(e); }}
      {...rest}
    />
  );
}
