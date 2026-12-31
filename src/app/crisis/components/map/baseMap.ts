// Gavelling Crisis map: the base map the crisis is played on (setting `baseMap`, owner, 14 Dec 2026).
// modern = today's world (the default, and every older crisis); year = a per-year border file from public/crisis/basemaps;
// custom = the organiser's own picture laid over a frame of the world. Never imports the app: the callers pass the map in.

import type { Map as MLMap } from 'maplibre-gl';
import type { BaseMap } from '@/lib/crisis/types';
import { MODERN_WORLD_FILE } from './mapData';

export const SRC_CUSTOM = 'crisis-custommap';
export const L_CUSTOM = 'crisis-custommap';

/** The border file a base map draws. A custom map keeps today's borders (so countries can still be given out) under its picture. */
export function baseMapFile(b: BaseMap): string {
  return b.kind === 'year' ? b.file : MODERN_WORLD_FILE;
}

/** The source line shown in a corner of the map, or null when the base map needs none. */
export function baseMapAttribution(b: BaseMap): string | null {
  return b.kind === 'year' ? b.attribution ?? null : null;
}

/** Lays the custom picture over its frame, or takes it away. Throws while the style is loading (call it through the caller's retry). */
export function setCustomMap(map: MLMap, b: BaseMap, beforeId?: string): void {
  if (b.kind !== 'custom') {
    if (map.getLayer(L_CUSTOM)) map.removeLayer(L_CUSTOM);
    if (map.getSource(SRC_CUSTOM)) map.removeSource(SRC_CUSTOM);
    return;
  }
  const [w, s, e, n] = b.bounds;
  const coordinates: [[number, number], [number, number], [number, number], [number, number]] = [[w, n], [e, n], [e, s], [w, s]];
  const src = map.getSource(SRC_CUSTOM) as { updateImage?: (o: { url: string; coordinates: typeof coordinates }) => void } | undefined;
  if (src?.updateImage) src.updateImage({ url: b.imageUrl, coordinates });
  else map.addSource(SRC_CUSTOM, { type: 'image', url: b.imageUrl, coordinates });
  if (!map.getLayer(L_CUSTOM)) {
    // Above the land, under the lakes, tints, borders, zones and everything after, like the old map.
    const before = beforeId ?? (map.getLayer('water-lakes') ? 'water-lakes' : map.getLayer('c-base-fill') ? 'c-base-fill' : undefined);
    map.addLayer({ id: L_CUSTOM, type: 'raster', source: SRC_CUSTOM, paint: { 'raster-opacity': b.opacity ?? 0.9, 'raster-fade-duration': 0 } }, before);
  } else {
    map.setPaintProperty(L_CUSTOM, 'raster-opacity', b.opacity ?? 0.9);
  }
}

/** Bottom-left, so it never sits on the old-map line in the bottom-right corner. The small map keeps its colour key bottom-left, so there it
 *  goes bottom-right (above the old-map line when both show) and the key wraps before it; on a narrow screen it goes to the top corner. */
export const BASEMAP_CSS = `
.wm-attrib-l{position:absolute;left:12px;bottom:52px;z-index:3;max-width:calc(100% - 24px);padding:3px 8px;border-radius:8px;background:rgba(255,255,255,0.82);font:600 10.5px/1.3 var(--font-brand),Inter,system-ui,sans-serif;color:#6B6256;pointer-events:none}
.wm-root[data-compact] .wm-attrib-l{left:auto;right:8px;bottom:8px;max-width:220px}
.wm-root[data-compact]:has(.wm-attrib-l) .wm-legend{max-width:calc(100% - 236px)}
.wm-root[data-compact]:has(.wm-attrib) .wm-attrib-l{bottom:34px}
@media (max-width:1240px){.wm-root[data-compact] .wm-attrib-l.wm-attrib-l{top:8px;bottom:auto}.wm-root[data-compact]:has(.wm-attrib-l) .wm-legend{max-width:none}}
.wm-root[data-stage] .wm-attrib-l{bottom:8px}
@media (max-width:767px){.wm-root:not([data-compact]) .wm-attrib-l{bottom:8px}}
`;
