'use client';

// Route-level error boundary. Catches an unhandled throw in any page/component
// beneath the root layout and replaces the crashed subtree with a branded,
// recoverable card — instead of the browser's raw "This page couldn't load".
//
// The root layout (nav, fonts, background) still renders around this, so the
// user stays on Gavelling and can retry or navigate away.

import { useEffect } from 'react';
import MaintenanceCard from '@/components/MaintenanceCard';
import { reportCrash, recoverFromStaleDeploy, isStaleDeployError } from '@/lib/reportCrash';

const OUTFIT = "var(--font-brand), sans-serif";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // A chunk missing because we deployed under the visitor's feet is
    // self-healing: reload and the current build's chunks resolve. Don't show
    // an error card the user can't act on, and don't page anyone about it —
    // if the reload doesn't fix it, the second attempt lands here and IS
    // reported, because then something is genuinely wrong.
    if (recoverFromStaleDeploy(error)) return;
    // 'route': a subtree died and this card replaced it — the nav, the rest of
    // the app and every other route still work. The server records it either
    // way, but only pages once it proves recurring, because the overwhelming
    // majority of throws that land here are React losing a DOM race against a
    // page translator, which blocks nobody. See src/lib/reportCrash.ts.
    reportCrash(error, 'route');
  }, [error]);

  return (
    <div className="flex items-center justify-center px-6" style={{ minHeight: '70vh' }}>
      <MaintenanceCard
        fontFamily={OUTFIT}
        digest={error?.digest}
        onRetry={() => {
          // reset() re-renders the same tree, which re-requests the same
          // missing chunk, useless for a stale deploy. A hard reload
          // fetches the current build instead.
          if (isStaleDeployError(error)) window.location.reload();
          else reset();
        }}
      />
    </div>
  );
}
