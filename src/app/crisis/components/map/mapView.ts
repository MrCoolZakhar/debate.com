// Gavelling Crisis map: what a person chose to show (Show, Sides, Kinds), remembered per crisis and person on this device.
// Never shared, never written to the database. A missing or broken value reads as the defaults.

export interface MapView {
  fog: boolean;
  chars: boolean;
  ranges: boolean;
  cities: boolean;
  landmarks: boolean;
  units: boolean;
  territory: boolean;
  water: boolean;
  regions: boolean;
  zones: boolean;
  /** Owners switched off: cabinet or third-party ids, and 'nobody'. */
  hiddenSides: string[];
  /** Unit kinds switched off. */
  hiddenKinds: string[];
}

export const DEFAULT_MAP_VIEW: MapView = {
  fog: true, chars: true, ranges: true, cities: true, landmarks: true, units: true, territory: true,
  water: true, regions: false, zones: true, hiddenSides: [], hiddenKinds: [],
};

const KEY = 'gavelling-crisis-map-view:';

export function readMapView(key: string): MapView {
  try {
    const raw = window.localStorage.getItem(KEY + key);
    if (!raw) return DEFAULT_MAP_VIEW;
    const o = JSON.parse(raw) as Partial<Record<keyof MapView, unknown>>;
    const out: MapView = { ...DEFAULT_MAP_VIEW };
    for (const k of Object.keys(DEFAULT_MAP_VIEW) as Array<keyof MapView>) {
      const v = o[k];
      if (k === 'hiddenSides' || k === 'hiddenKinds') {
        if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string').slice(0, 40);
      } else if (typeof v === 'boolean') (out as unknown as Record<string, boolean>)[k] = v;
    }
    return out;
  } catch {
    return DEFAULT_MAP_VIEW;
  }
}

export function writeMapView(key: string, view: MapView): void {
  try { window.localStorage.setItem(KEY + key, JSON.stringify(view)); } catch { /* private mode: not remembered */ }
}
