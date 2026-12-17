'use client';

/**
 * The launch track's phone shows ONLY the conference page (src/lib/previewFrame.ts).
 * Anything site-wide that must stay out of that frame asks this hook.
 *
 * It is read with useSyncExternalStore: the SERVER snapshot is true (the same
 * answer a normal visitor gets), so the server HTML and a normal visitor's
 * first client render are identical to what they were before the frame
 * existed: no extra render and no layout shift for anyone outside it. Inside
 * the frame React hydrates with true, then switches to false straight away
 * (a post-hydration re-render, before paint), so the gated component is
 * mounted for one commit at most and never shows. Reading window.name
 * directly in render or in initial state would instead make the frame's
 * hydration disagree with the server HTML.
 */

import { useSyncExternalStore } from 'react';
import { isPreviewFrame } from '@/lib/previewFrame';

const subscribe = () => () => {};
const outside = () => !isPreviewFrame();
const onServer = () => true;

export function useOutsidePreviewFrame(): boolean {
  return useSyncExternalStore(subscribe, outside, onServer);
}
