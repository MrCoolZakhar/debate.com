'use client';

/**
 * The launch track's live phone (Peter, 17 Dec 2026): the organiser dashboard
 * shows the real public page of their conference in an iframe named
 * PREVIEW_FRAME_NAME. Inside that frame the page is "just the conference page":
 *
 *  - no site-wide pop-up, gate, sale bar or demo gate opens (isPreviewFrame()),
 *  - nothing is counted: no conference view, no site view, no spotlight event,
 *    no OG warm-up (each sender returns early on isPreviewFrame()),
 *  - the dashboard can push unsaved colours into it (sendPreviewMessage), so a
 *    colour change shows at once without a reload or a database write.
 *
 * Detection is the frame's own window.name, never a URL parameter, so the
 * public page's cached HTML is the same for everyone.
 */

import type { ConferenceTheme } from '@/lib/theme';

export const PREVIEW_FRAME_NAME = 'gv-launch-preview';
/** The name of a copy that is still loading behind the visible one: it is the same
 *  preview frame (isPreviewFrame() is true), but live messages go only to the visible
 *  copy, which is the one named PREVIEW_FRAME_NAME. It takes that name when it is promoted. */
export const PREVIEW_FRAME_NEXT_NAME = 'gv-launch-preview-next';

export type PreviewMessage =
  | { source: 'gv-preview'; type: 'theme'; theme: ConferenceTheme }
  | { source: 'gv-preview'; type: 'description'; description: string }
  /** A banner or logo just saved from the dashboard: a key that is present is applied
   *  (null clears it), a key that is left out is unchanged. */
  | { source: 'gv-preview'; type: 'images'; banner_url?: string | null; logo_url?: string | null };

/** True inside the dashboard's phone preview. Safe on the server (false). */
export function isPreviewFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (window.name === PREVIEW_FRAME_NAME || window.name === PREVIEW_FRAME_NEXT_NAME) && window.self !== window.top;
  } catch {
    return true; // a cross-origin parent: treat as a frame, count nothing
  }
}

/** Dashboard side: post a message to the phone preview, if it is mounted. */
export function sendPreviewMessage(msg: PreviewMessage): void {
  if (typeof document === 'undefined') return;
  const frame = document.querySelector<HTMLIFrameElement>(`iframe[name="${PREVIEW_FRAME_NAME}"]`);
  frame?.contentWindow?.postMessage(msg, window.location.origin);
}

/** Page side: listen for dashboard messages (same origin only). Returns the unsubscribe. */
export function onPreviewMessage(handler: (msg: PreviewMessage) => void): () => void {
  if (!isPreviewFrame()) return () => {};
  const listener = (e: MessageEvent) => {
    if (e.origin !== window.location.origin) return;
    const d = e.data as PreviewMessage | undefined;
    if (d && d.source === 'gv-preview') handler(d);
  };
  window.addEventListener('message', listener);
  return () => window.removeEventListener('message', listener);
}
