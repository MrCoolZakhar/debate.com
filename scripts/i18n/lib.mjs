// Shared by dump-en.mjs and check-locales.mjs: loads the TypeScript dictionaries
// without a build. Every src/lib/translations*.ts file and everything under
// src/lib/locales/ is transpiled (syntax only, no type check) to CommonJS in a
// temporary folder and required from there. Light: no tsc project, no Next.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const ts = require(path.join(ROOT, 'node_modules/typescript'));

export const NEW_LANGUAGES = ['zh', 'ru', 'ko', 'ja', 'de', 'cs', 'sk', 'tr'];
export const PARTS = ['mainA', 'mainB', 'mainC', 'area'];

/** Transpiles the dictionaries; returns { dir, errors } (errors: syntax diagnostics per file). */
export function transpileDictionaries() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gv-i18n-'));
  const errors = [];
  const lib = path.join(ROOT, 'src/lib');
  const files = fs.readdirSync(lib).filter((f) => /^translations.*\.ts$/.test(f)).map((f) => f);
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(lib, rel), { withFileTypes: true })) {
      const r = path.join(rel, e.name);
      if (e.isDirectory()) walk(r);
      else if (e.name.endsWith('.ts')) files.push(r);
    }
  };
  if (fs.existsSync(path.join(lib, 'locales'))) walk('locales');
  for (const rel of files) {
    const src = fs.readFileSync(path.join(lib, rel), 'utf8');
    const out = ts.transpileModule(src, {
      fileName: rel,
      reportDiagnostics: true,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    });
    for (const d of out.diagnostics ?? []) {
      const pos = d.file && d.start != null ? d.file.getLineAndCharacterOfPosition(d.start) : null;
      errors.push(`${rel}${pos ? `:${pos.line + 1}` : ''}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
    }
    const dest = path.join(dir, rel.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, out.outputText);
  }
  return { dir, errors, require: (rel) => require(path.join(dir, rel)) };
}

/** The English dictionary split the way the new locales are: mainA / mainB / mainC / area. */
export function englishParts(load) {
  const en = load('translations.js').enTranslations;
  const libDir = path.join(ROOT, 'src/lib');
  const areaKeys = new Set();
  for (const f of fs.readdirSync(libDir)) {
    if (!/^translations[A-Z].*\.ts$/.test(f) || /^translationsPt[ABC]\.ts$/.test(f)) continue;
    const mod = load(f.replace(/\.ts$/, '.js'));
    for (const v of Object.values(mod)) if (v && typeof v === 'object' && v.en) for (const k of Object.keys(v.en)) areaKeys.add(k);
  }
  const a = new Set(Object.keys(load('translationsPtA.js').ptTranslationsA));
  const b = new Set(Object.keys(load('translationsPtB.js').ptTranslationsB));
  const parts = { mainA: {}, mainB: {}, mainC: {}, area: {} };
  for (const [k, v] of Object.entries(en)) {
    const part = areaKeys.has(k) ? 'area' : a.has(k) ? 'mainA' : b.has(k) ? 'mainB' : 'mainC';
    parts[part][k] = v;
  }
  return { en, parts };
}

export const placeholders = (v) => (String(v).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join(',');
