// Parity check for the languages that live under src/lib/locales/<code>/ (zh, ru, ko,
// ja, de, cs, sk, tr). For each language and part (mainA, mainB, mainC, area):
//   every English key is present, no unknown key, no empty value, the {placeholders}
//   equal the English ones, no em dash or en dash in prose, and the file parses.
// Values identical to English are LISTED for a look-over (--same), never a failure.
//   node scripts/i18n/check-locales.mjs                 every language, every part
//   node scripts/i18n/check-locales.mjs de              one language
//   node scripts/i18n/check-locales.mjs de mainB        one part
//   add --same to list the values still identical to English
// Exit code 1 when anything fails. No build, no type check: syntax and content only.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, NEW_LANGUAGES, PARTS, transpileDictionaries, englishParts, placeholders } from './lib.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const showSame = process.argv.includes('--same');
const langs = args[0] ? [args[0]] : NEW_LANGUAGES;
const partsWanted = args[1] ? [args[1]] : PARTS;

const { errors, require: load } = transpileDictionaries();
const { parts } = englishParts(load);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
// The legacy plural-suffix keys: a translation may drop {s} (see the glossary, section 0).
// Only these: in motions_delegate_speak {s} is a real slot (the word for delegate / delegates).
const LEGACY_S = new Set(['session_hours_until_delete', 'delegate_status_changes_left', 'delegate_after_speakers']);
const dropS = (v) => placeholders(v).split(',').filter((p) => p && p !== '{s}').join(',');

let failed = false;
for (const lang of langs) {
  let done = 0, total = 0;
  for (const part of partsWanted) {
    const en = parts[part];
    total += Object.keys(en).length;
    const rel = `locales/${lang}/${part}`;
    const problems = [];
    const same = [];
    if (!fs.existsSync(path.join(ROOT, 'src/lib', `${rel}.ts`))) {
      console.log(`${lang}/${part}: MISSING FILE src/lib/${rel}.ts`);
      failed = true;
      continue;
    }
    const syntax = errors.filter((e) => e.startsWith(`${rel}.ts`));
    if (syntax.length) { console.log(`${lang}/${part}: SYNTAX\n  ${syntax.join('\n  ')}`); failed = true; continue; }
    let dict;
    try { dict = load(`${rel}.js`)[`${lang}${cap(part)}`]; } catch (e) { problems.push(`cannot load: ${e.message}`); }
    if (!dict) problems.push(`no export named ${lang}${cap(part)}`);
    else {
      const src = fs.readFileSync(path.join(ROOT, 'src/lib', `${rel}.ts`), 'utf8');
      for (const k of Object.keys(en)) {
        const dup = src.match(new RegExp(`^\\s*${k}:`, 'gm'));
        if (dup && dup.length > 1) problems.push(`DUPLICATE ${k} (${dup.length} times)`);
        const v = dict[k];
        if (v === undefined) { problems.push(`MISSING ${k}`); continue; }
        if (typeof v !== 'string' || !v.trim()) { problems.push(`EMPTY ${k}`); continue; }
        done += 1;
        if (placeholders(v) !== placeholders(en[k]) && !(LEGACY_S.has(k) && dropS(v) === dropS(en[k]))) problems.push(`PLACEHOLDERS ${k}: en ${placeholders(en[k]) || '(none)'} / ${lang} ${placeholders(v) || '(none)'}`);
        if (v.includes('—')) problems.push(`EM DASH ${k}`);
        if (v.includes('–') && !en[k].includes('–')) problems.push(`EN DASH ${k}`);
        if (v === en[k]) same.push(`${k} = ${JSON.stringify(v)}`);
      }
      for (const k of Object.keys(dict)) if (!(k in en)) problems.push(`UNKNOWN ${k}`);
    }
    if (problems.length) failed = true;
    console.log(`${lang}/${part}: ${problems.length ? `${problems.length} problem(s)` : 'ok'} (${Object.keys(en).length} keys, ${same.length} identical to English)`);
    for (const p of problems) console.log(`  ${p}`);
    if (showSame) for (const s of same) console.log(`  ~ ${s}`);
  }
  if (partsWanted.length === PARTS.length) console.log(`${lang}: ${done} of ${total} keys translated`);
}
process.exit(failed ? 1 : 0);
