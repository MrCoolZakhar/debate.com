// Runs before `npm run dev` (the `predev` script): deletes Turbopack's dev cache
// (.next/dev/cache) when it has grown past a limit (29 Nov 2026).
//
// Why: Turbopack keeps a disk cache of everything `next dev` has compiled and
// reloads it at start. Over weeks it grew to 5.7 GB on Peter's 8 GB MacBook, and
// reloading it pushed the dev server past 3.4 GB on its FIRST page, within half a
// minute, which made localhost unusable. Measured the same day: with the cache
// cleared, the homepage plus the chair page held at about 2.5 GB, and the cache
// rebuilt at about 0.3 GB. Deleting it only costs a slower first compile of each
// page; nothing of yours is in it.
//
// Limit: 1.5 GB. NEXT_DEV_CACHE_MAX_MB overrides it in MB; 0 turns the trim off.
// Never touches the cache while a `next dev` is already running for this project.
// Never fails `npm run dev`: any problem here is printed and dev starts anyway.

import { existsSync, readdirSync, lstatSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const CACHE_DIR = path.join(process.cwd(), '.next', 'dev', 'cache');
const DEFAULT_MAX_MB = 1536;

function maxBytes() {
  const raw = process.env.NEXT_DEV_CACHE_MAX_MB;
  if (raw !== undefined && raw !== '') {
    const mb = Number(raw);
    return Number.isFinite(mb) && mb > 0 ? mb * 1024 * 1024 : 0;
  }
  return DEFAULT_MAX_MB * 1024 * 1024;
}

/** Size of a folder in bytes, stopping as soon as it passes `stopAt`. */
function sizeUpTo(dir, stopAt) {
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    let entries;
    try { entries = readdirSync(current, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) { stack.push(full); continue; }
      try { total += lstatSync(full).size; } catch { /* vanished */ }
      if (total > stopAt) return total;
    }
  }
  return total;
}

/** True when a `next dev` for this folder is already running (macOS and Linux). */
function devAlreadyRunning() {
  try {
    const out = execFileSync('pgrep', ['-fl', 'next dev'], { encoding: 'utf8' });
    return out.split('\n').some((line) => line.includes(process.cwd()) || line.includes('node_modules/.bin/next dev'));
  } catch {
    return false; // pgrep found nothing, or is not available (Windows)
  }
}

try {
  const limit = maxBytes();
  if (limit && existsSync(CACHE_DIR) && !devAlreadyRunning()) {
    const size = sizeUpTo(CACHE_DIR, limit);
    if (size > limit) {
      rmSync(CACHE_DIR, { recursive: true, force: true });
      const shown = limit >= 1024 ** 3 ? `${(limit / 1024 ** 3).toFixed(1)} GB` : `${Math.round(limit / 1024 ** 2)} MB`;
      console.log(`Cleared the Turbopack dev cache (it was over ${shown}). The first load of each page will be a little slower.`);
    }
  }
} catch (err) {
  console.warn('Could not check the dev cache size, starting anyway:', err instanceof Error ? err.message : err);
}
