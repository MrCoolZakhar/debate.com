// Gavelling Crisis: where the map opens (a frame, west, south, east, north), kept in settings.mapStartView. Plain data, no network.

export type ViewBounds = [number, number, number, number];

export const WORLD_BOUNDS: ViewBounds = [-170, -58, 180, 80];

/** A start view read back from the settings blob: four finite numbers in order, else null. */
export function readStartView(raw: unknown): ViewBounds | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const b = raw.map(Number);
  if (!b.every((n) => Number.isFinite(n))) return null;
  const [w, s, e, n] = b;
  if (w >= e || s >= n || s < -85.06 || n > 85.06 || w < -180 || e > 180) return null;
  return [w, s, e, n];
}
