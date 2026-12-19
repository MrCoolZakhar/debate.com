// Writes the English source for translators: en-mainA.json, en-mainB.json,
// en-mainC.json (the main dictionary of src/lib/translations.ts, split at the same
// key boundaries as translationsPtA/B/C.ts) and en-area.json (every key of the area
// files). Each key carries { en, where }: `where` is the first place in src/ that
// reads the key, so a translator can tell a button from a sentence.
//   node scripts/i18n/dump-en.mjs [outDir]        (default /tmp/i18n)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, transpileDictionaries, englishParts } from './lib.mjs';

const outDir = process.argv[2] || '/tmp/i18n';
const { errors, require: load } = transpileDictionaries();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const { en, parts } = englishParts(load);

// First use of every key: one pass over src/, looking at quoted identifiers.
const where = {};
const keys = new Set(Object.keys(en));
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'locales' && e.name !== '_archive') walk(p); continue; }
    if (!/\.(ts|tsx)$/.test(e.name) || /^translations/.test(e.name)) continue;
    const lines = fs.readFileSync(p, 'utf8').split('\n');
    lines.forEach((line, i) => {
      for (const m of line.matchAll(/['"`]([A-Za-z0-9_]+)['"`]/g)) {
        if (keys.has(m[1]) && !where[m[1]]) where[m[1]] = `${path.relative(ROOT, p)}:${i + 1}`;
      }
    });
  }
};
walk(path.join(ROOT, 'src'));

fs.mkdirSync(outDir, { recursive: true });
for (const [name, dict] of Object.entries(parts)) {
  const out = {};
  for (const [k, v] of Object.entries(dict)) out[k] = { en: v, where: where[k] ?? '' };
  fs.writeFileSync(path.join(outDir, `en-${name}.json`), JSON.stringify(out, null, 1));
  console.log(`${name}: ${Object.keys(dict).length} keys`);
}
console.log(`total ${Object.keys(en).length} keys, written to ${outDir}`);
