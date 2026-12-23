'use client';

// The one notification stack for the whole site (Peter, 23 Dec 2026), mounted by LazyGlobals.
// Before, success and error messages showed only where a layout had its own stack, or once a
// credits pop-up had been opened. /manage and the live session pages keep theirs: two mounted
// stacks would run every countdown at double speed.

import { useEffect, useState, type ComponentType } from 'react';
import { usePathname } from 'next/navigation';
import { useNotifications } from '@/lib/sessionNotifications';

const OWN_STACK_PREFIXES = ['/manage', '/chair', '/voting', '/delegate', '/advisor'];

/** The last card's slide-out plays after it has left the store. */
const LINGER_MS = 400;

type Stack = ComponentType<{ topPx?: number }>;

export default function SiteNotifications({ preload }: {
  /** Fetch the stack before it is needed: a "no connection" message cannot download its own code. */
  preload: boolean;
}) {
  const pathname = usePathname();
  const own = OWN_STACK_PREFIXES.some((p) => pathname === p || pathname?.startsWith(p + '/'));
  const { items } = useNotifications();
  const count = own ? 0 : items.length;
  const has = count > 0;

  // Loaded by hand, not with next/dynamic: a failed download must not take the page down, and
  // the next message tries again.
  const [Loaded, setLoaded] = useState<Stack | null>(null);
  useEffect(() => {
    if (Loaded || own || !(has || preload)) return;
    let alive = true;
    const id = setTimeout(() => {
      import('./NotificationStack').then(
        (m) => { if (alive) setLoaded(() => m.default); },
        () => { /* offline: tried again with the next message */ },
      );
    }, has ? 0 : 2500);
    return () => { alive = false; clearTimeout(id); };
  }, [Loaded, own, has, count, preload]);

  const [linger, setLinger] = useState(false);
  if (has && !linger) setLinger(true);
  useEffect(() => {
    if (has || !linger) return;
    const id = setTimeout(() => setLinger(false), LINGER_MS);
    return () => clearTimeout(id);
  }, [has, linger]);

  if (own || !Loaded || (!has && !linger)) return null;
  return <Loaded topPx={88} />;
}
