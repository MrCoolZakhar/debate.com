'use client';

// Root error boundary — the last line of defence. This one replaces the ENTIRE
// document (it renders its own <html>/<body>), because it catches throws in the
// root layout itself, where nav, fonts and providers may never have mounted.
//
// So it is deliberately self-contained: no imports from the design system, no
// webfont, no providers — only inline styles and system fonts. A fallback that
// depends on the thing that just broke is not a fallback.

import { useEffect } from 'react';
import { isStaleDeployError, reportCrash, recoverFromStaleDeploy } from '@/lib/reportCrash';
import MaintenanceCard from '@/components/MaintenanceCard';

const SYSTEM_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Same self-healing path as the route boundary — see src/app/error.tsx.
    if (recoverFromStaleDeploy(error)) return;
    // 'root': the root layout itself died, so the document rendered NOTHING.
    // Whatever the message says, this user is blocked — it always pages.
    reportCrash(error, 'root');
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, backgroundColor: '#EDE7D8' }}>
        <div
          style={{
            minHeight: '100vh', display: 'flex', alignItems: 'center',
            justifyContent: 'center', padding: '24px', boxSizing: 'border-box',
          }}
        >
          <MaintenanceCard fontFamily={SYSTEM_FONT} digest={error?.digest} onRetry={() => {
            // reset() asks for the same missing file again; only a reload fetches the current build (as in error.tsx).
            if (isStaleDeployError(error)) window.location.reload();
            else reset();
          }} />
        </div>
      </body>
    </html>
  );
}
