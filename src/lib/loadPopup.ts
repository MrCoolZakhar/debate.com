// The site-wide pop-ups load after the page, from the root layout. When one of their files did not arrive
// (a weak phone signal, or a tab left open across a release), the failed import was thrown in the root layout
// and took the WHOLE page down: "Failed to load chunk", about 20 blank pages between 20 and 27 Dec 2026, most
// of them for pop-ups nobody had asked to open. An extra must never break the page it sits on.
//
// No second try here: Turbopack keeps a failed file as failed until the page is loaded again.

import { isStaleDeployError, recoverFromStaleDeploy } from '@/lib/reportCrash';

const Nothing = () => null;

/**
 * Wraps the import inside next/dynamic. When a file did not arrive:
 *   'extra' (it opens by itself): nothing is drawn and the page stays as it is. The next page load tries again.
 *   'asked' (someone pressed a button for it): the page reloads once, which fetches the current release; if it
 *           has only just done that, a message says to check the connection.
 */
export function loadPopup<T>(load: () => Promise<T>, kind: 'extra' | 'asked'): () => Promise<T> {
  return () => load().catch((error: unknown) => {
    // A mistake in our own code is not a missing file: let it be seen and reported.
    if (!isStaleDeployError(error)) throw error;
    if (kind === 'asked' && !recoverFromStaleDeploy(error)) {
      void import('@/lib/appNotify')
        .then((m) => m.notifyErr("This didn't load. Check your connection and refresh the page.", 'popup'))
        .catch(() => {});
    }
    return { default: Nothing } as T;
  });
}
