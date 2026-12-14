// Gavelling Crisis: map presets. One click on the set-up map step picks a base map (today, or the borders of a year that has a
// file in public/crisis/basemaps) AND where the map opens (a frame, west, south, east, north). A preset only sets those two things
// (settings.baseMap and settings.mapStartView); it never touches regions, owners or units. Plain data, no network.

export type ViewBounds = [number, number, number, number];

export interface MapPreset {
  id: string;
  name: string;
  /** The year whose borders are used; null = today's world. A year with no file is simply not offered. */
  year: number | null;
  /** Where the map opens: [west, south, east, north] in degrees. */
  bounds: ViewBounds;
}

export const WORLD_BOUNDS: ViewBounds = [-170, -58, 180, 80];

export const MAP_PRESETS: MapPreset[] = [
  { id: 'world-today', name: 'World today', year: null, bounds: WORLD_BOUNDS },
  { id: 'europe-1815', name: 'Europe 1815', year: 1815, bounds: [-12, 34, 45, 62] },
  { id: 'europe-1914', name: 'Europe 1914', year: 1914, bounds: [-12, 34, 50, 64] },
  { id: 'europe-1938', name: 'Europe 1938', year: 1938, bounds: [-12, 34, 50, 64] },
  { id: 'world-1945', name: 'World 1945', year: 1945, bounds: WORLD_BOUNDS },
  { id: 'cold-war-1960', name: 'Cold War world', year: 1960, bounds: WORLD_BOUNDS },
  { id: 'caribbean-1962', name: 'Caribbean 1962', year: 1960, bounds: [-92, 8, -58, 30] },
  { id: 'europe-today', name: 'Europe today', year: null, bounds: [-25, 34, 45, 72] },
  { id: 'middle-east', name: 'Middle East', year: null, bounds: [24, 10, 64, 42] },
  { id: 'east-asia', name: 'East Asia', year: null, bounds: [90, 5, 150, 55] },
  { id: 'africa', name: 'Africa', year: null, bounds: [-20, -37, 55, 38] },
  { id: 'americas', name: 'The Americas', year: null, bounds: [-130, -57, -30, 60] },
];

/** A start view read back from the settings blob: four finite numbers in order, else null. */
export function readStartView(raw: unknown): ViewBounds | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const b = raw.map(Number);
  if (!b.every((n) => Number.isFinite(n))) return null;
  const [w, s, e, n] = b;
  if (w >= e || s >= n || s < -85.06 || n > 85.06 || w < -180 || e > 180) return null;
  return [w, s, e, n];
}
