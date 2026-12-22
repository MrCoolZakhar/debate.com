// Gavelling Crisis map: starting the heavy downloads early and side by side.
// The engine (maplibre and its worker script) is the same for every crisis. The borders file depends on the crisis's base map,
// so the one last used for this crisis is remembered on this device; a first visit gets today's world, which most crises use.

import { MODERN_WORLD_FILE, loadWorldData } from './mapData';

let engine: Promise<typeof import('maplibre-gl')> | null = null;

/** MapLibre with its worker already being fetched, so the worker does not wait for the borders or the map itself. */
export function loadMapEngine(): Promise<typeof import('maplibre-gl')> {
  if (!engine) {
    engine = import('maplibre-gl').then((ml) => {
      // The worker script is served from our own origin (public/maplibre), never a CDN.
      // The ?v= is the engine's version, so a browser never keeps the worker of an older engine (next.config.ts headers).
      ml.setWorkerUrl(`${window.location.origin}/maplibre/maplibre-gl-worker.mjs?v=${ml.getVersion()}`);
      try { ml.prewarm(); } catch { /* the map starts its worker itself */ }
      return ml;
    }).catch((e) => { engine = null; throw e; });
  }
  return engine;
}

const fileKey = () => `gv-crisis-map-file:${window.location.pathname.split('/').slice(1, 4).join('/')}`;

/** Called when the Map page's code arrives, before the crisis itself has loaded. */
export function warmMap(): void {
  if (typeof window === 'undefined') return;
  let file = MODERN_WORLD_FILE;
  try {
    const saved = window.localStorage.getItem(fileKey());
    if (saved && saved.startsWith('/crisis/') && saved.endsWith('.json')) file = saved;
  } catch { /* storage is off: today's world */ }
  // A failure here is not shown: the map asks again when it mounts and reports it then.
  void loadMapEngine().catch(() => undefined);
  void loadWorldData(file).catch(() => undefined);
}

export function rememberMapFile(file: string): void {
  try { window.localStorage.setItem(fileKey(), file); } catch { /* storage is off */ }
}
