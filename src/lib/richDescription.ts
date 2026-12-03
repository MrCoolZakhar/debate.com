// The conference description's tiny stored format (owner, 3 Dec 2026: "change
// font size and style (bold, italics, underline, hyperlink is enough, basic
// colours) in the description").
//
// The description stays ONE plain text column (`conferences.description`).
// Formatting lives inside it as a whitelist of BBCode-like tags that plain
// writing practically never contains:
//
//   [b]bold[/b]  [i]italic[/i]  [u]underline[/u]
//   [size=small|large|heading]text[/size]
//   [color=red|orange|green|blue|purple|grey]text[/color]
//   [url=https://example.org]label[/url]      (http, https and mailto only)
//
// Everything else is literal text: an unknown tag, a bad value, a tag that is
// never closed, a close with no open. So every description written before this
// existed (stray `*`, `_`, `<`, `[`, listings written by the daily job) prints
// exactly as it always did. Nothing here ever produces HTML: the parser yields
// plain runs, which `RichDescriptionText` turns into React elements. A stored
// value can never inject CSS either: sizes and colours are KEYS, mapped to
// values in code (DESC_SIZE_STYLE, DESC_COLORS).
//
// Literal text that happens to look like one of our tags (a person typing
// "[b]" in the editor) is stored with a zero-width space after the bracket, so
// it never turns into formatting; the space is dropped when the text is read.
//
// This file is pure (no React, no DOM) so the public page's server code can use
// `descriptionPlainText` for metadata and JSON-LD.

export const DESC_SIZES = ['small', 'large', 'heading'] as const;
export type DescSize = (typeof DESC_SIZES)[number];

/** A fixed palette, readable on white and ivory. Ink (the default) has no tag. */
export const DESC_COLORS = {
  red: '#B3261E',
  orange: '#B45309',
  green: '#1F7A3E',
  blue: '#1D5FB8',
  purple: '#6B3FA0',
  grey: '#6B645B',
} as const;
export type DescColor = keyof typeof DESC_COLORS;
export const DESC_COLOR_KEYS = Object.keys(DESC_COLORS) as DescColor[];

/** Sizes are relative (em) so they scale with the surface that draws the text. */
export const DESC_SIZE_STYLE: Record<DescSize, { fontSize: string; fontWeight?: number; lineHeight: number }> = {
  small: { fontSize: '0.85em', lineHeight: 1.4 },
  large: { fontSize: '1.25em', lineHeight: 1.4 },
  heading: { fontSize: '1.6em', fontWeight: 700, lineHeight: 1.3 },
};

/** One stretch of text with the same formatting. */
export type DescRun = {
  text: string;
  b?: true;
  i?: true;
  u?: true;
  size?: DescSize;
  color?: DescColor;
  href?: string;
};

const ZWSP = '\u200B';
const MAX_DEPTH = 12;
const MAX_URL = 500;

/** http(s) and mailto only, on one line with no spaces or markup characters. */
export function safeDescriptionUrl(raw: string): string | null {
  const url = raw.trim();
  if (!url || url.length > MAX_URL) return null;
  if (/[\s"'<>`\\\[\]\u0000-\u001F\u007F]/.test(url)) return null;
  if (/^mailto:/i.test(url)) return /^mailto:[^@/?#]+@[^@/?#]+\.[^@/?#]+/i.test(url) ? url : null;
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const u = new URL(url);
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname.includes('.')) return null;
  } catch {
    return null;
  }
  return url;
}

/** What a person typed in the link box, made into a safe address (or null). */
export function normaliseTypedUrl(typed: string): string | null {
  const t = typed.trim();
  if (!t) return null;
  const encoded = t.replace(/\[/g, '%5B').replace(/\]/g, '%5D').replace(/ /g, '%20');
  if (/^[a-z][a-z0-9+.-]*:/i.test(encoded)) return safeDescriptionUrl(encoded);
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(encoded)) return safeDescriptionUrl(`mailto:${encoded}`);
  return safeDescriptionUrl(`https://${encoded.replace(/^\/\//, '')}`);
}

type Tag = 'b' | 'i' | 'u' | 'size' | 'color' | 'url';
type Token =
  | { kind: 'text'; text: string }
  | { kind: 'open'; tag: Tag; arg?: string; raw: string }
  | { kind: 'close'; tag: Tag; raw: string };

const TAG_RE = /\[(\/)?(b|i|u|size|color|url)(?:=([^\][\s]{1,500}))?\]/g;

function openIsValid(tag: Tag, arg: string | undefined): string | undefined | false {
  switch (tag) {
    case 'b':
    case 'i':
    case 'u':
      return arg === undefined ? undefined : false;
    case 'size':
      return arg && (DESC_SIZES as readonly string[]).includes(arg) ? arg : false;
    case 'color':
      return arg && Object.prototype.hasOwnProperty.call(DESC_COLORS, arg) ? arg : false;
    case 'url': {
      if (!arg) return false;
      const safe = safeDescriptionUrl(arg);
      return safe ?? false;
    }
  }
}

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  const pushText = (t: string) => {
    if (!t) return;
    const prev = out[out.length - 1];
    if (prev && prev.kind === 'text') prev.text += t;
    else out.push({ kind: 'text', text: t });
  };
  while ((m = TAG_RE.exec(src))) {
    pushText(src.slice(last, m.index));
    last = m.index + m[0].length;
    const isClose = !!m[1];
    const tag = m[2] as Tag;
    const arg = m[3];
    if (isClose) {
      if (arg !== undefined) pushText(m[0]);
      else out.push({ kind: 'close', tag, raw: m[0] });
    } else {
      const ok = openIsValid(tag, arg);
      if (ok === false) pushText(m[0]);
      else out.push({ kind: 'open', tag, arg: ok, raw: m[0] });
    }
  }
  pushText(src.slice(last));
  return out;
}

type TreeNode = string | { tag: Tag; arg?: string; children: TreeNode[] };
type Frame = { tag: Tag; arg?: string; raw: string; children: TreeNode[] };

function buildTree(tokens: Token[]): TreeNode[] {
  const root: Frame = { tag: 'b', raw: '', children: [] };
  const stack: Frame[] = [root];
  // A frame that never closed, or was crossed by another close, is plain text.
  const demote = (f: Frame, into: Frame) => {
    into.children.push(f.raw, ...f.children);
  };
  for (const t of tokens) {
    const top = stack[stack.length - 1];
    if (t.kind === 'text') {
      top.children.push(t.text);
    } else if (t.kind === 'open') {
      const insideUrl = t.tag === 'url' && stack.some((f) => f.tag === 'url' && f !== root);
      if (insideUrl || stack.length > MAX_DEPTH) top.children.push(t.raw);
      else stack.push({ tag: t.tag, arg: t.arg, raw: t.raw, children: [] });
    } else {
      let at = -1;
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tag === t.tag) { at = k; break; }
      }
      if (at < 0) {
        top.children.push(t.raw);
        continue;
      }
      while (stack.length - 1 > at) {
        const f = stack.pop()!;
        demote(f, stack[stack.length - 1]);
      }
      const f = stack.pop()!;
      stack[stack.length - 1].children.push({ tag: f.tag, arg: f.arg, children: f.children });
    }
  }
  while (stack.length > 1) {
    const f = stack.pop()!;
    demote(f, stack[stack.length - 1]);
  }
  return root.children;
}

function sameStyle(a: DescRun, b: DescRun) {
  return !!a.b === !!b.b && !!a.i === !!b.i && !!a.u === !!b.u && a.size === b.size && a.color === b.color && a.href === b.href;
}

/** Joins neighbours with identical formatting and drops empty runs. */
export function mergeRuns(runs: DescRun[]): DescRun[] {
  const out: DescRun[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const prev = out[out.length - 1];
    if (prev && sameStyle(prev, r)) prev.text += r.text;
    else out.push({ ...r });
  }
  return out;
}

function flatten(nodes: TreeNode[], style: Omit<DescRun, 'text'>, out: DescRun[]) {
  for (const n of nodes) {
    if (typeof n === 'string') {
      out.push({ ...style, text: n });
      continue;
    }
    const next = { ...style };
    switch (n.tag) {
      case 'b': next.b = true; break;
      case 'i': next.i = true; break;
      case 'u': next.u = true; break;
      case 'size': next.size = n.arg as DescSize; break;
      case 'color': next.color = n.arg as DescColor; break;
      case 'url': next.href = n.arg; break;
    }
    // A link with nothing inside it shows its own address.
    if (n.tag === 'url' && !n.children.some((c) => (typeof c === 'string' ? c.length > 0 : true))) {
      out.push({ ...next, text: (n.arg ?? '').replace(/^mailto:/i, '') });
    } else {
      flatten(n.children, next, out);
    }
  }
}

/** The stored text as formatted runs. Plain text comes back as one run. */
export function parseDescription(stored: string | null | undefined): DescRun[] {
  const src = stored ?? '';
  if (!src) return [];
  // The zero-width space only exists to keep a literal "[b]" from parsing, so
  // it is tokenised first and dropped from the text afterwards.
  const clean = (runs: DescRun[]) => mergeRuns(runs.map((r) => ({ ...r, text: r.text.replace(/\u200B/g, '') })));
  // The common case: no bracket at all, nothing to parse.
  if (!src.includes('[')) return clean([{ text: src }]);
  const out: DescRun[] = [];
  flatten(buildTree(tokenize(src)), {}, out);
  return clean(out);
}

/** Text that would read as one of our tags gets a zero-width space after `[`. */
function escapeText(t: string): string {
  return t.replace(/\[(?=\/?(?:b|i|u|size|color|url)[\]=])/g, `[${ZWSP}`);
}

/** Runs back into the stored text. */
export function serializeDescription(runs: DescRun[]): string {
  let out = '';
  for (const r of mergeRuns(runs)) {
    let s = escapeText(r.text);
    const href = r.href ? safeDescriptionUrl(r.href) : null;
    if (r.u) s = `[u]${s}[/u]`;
    if (r.i) s = `[i]${s}[/i]`;
    if (r.b) s = `[b]${s}[/b]`;
    if (r.size) s = `[size=${r.size}]${s}[/size]`;
    if (r.color) s = `[color=${r.color}]${s}[/color]`;
    if (href) s = `[url=${href}]${s}[/url]`;
    out += s;
  }
  return out;
}

/** What a reader that wants plain text sees: no tags, a link is its label. */
export function descriptionPlainText(stored: string | null | undefined): string {
  return parseDescription(stored).map((r) => r.text).join('');
}

/** The visible length: what the 1500 limit counts. */
export function descriptionVisibleLength(stored: string | null | undefined): number {
  return descriptionPlainText(stored).length;
}
