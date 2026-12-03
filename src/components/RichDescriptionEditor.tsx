'use client';

// The one editor for a conference's description (owner, 3 Dec 2026: "change
// font size and style (bold, italics, underline, hyperlink is enough, basic
// colours) in the description"). It replaces the plain textareas in the
// creation wizard, its review step, Settings > About and the organiser's About
// pop-up. The value is still ONE string: the stored format in
// src/lib/richDescription.ts, so every caller keeps its own state, autosave
// and save path untouched.
//
// How it works. A contentEditable shows the text as it will look. Bold, italic
// and underline go through the browser's own commands (so native undo keeps
// working). Size, colour and links work on the stored runs: the selection is
// read as character offsets, the runs over it are changed, the DOM is rebuilt
// from them and the selection is put back. Every input is read back from the
// DOM into runs and serialised, so the stored text is always the whitelist
// format, never HTML. Paste and drop are plain text only.
//
// The link address is asked in place, in a row under the toolbar (a pop-up
// never opens another pop-up). The size and colour menus are GSelect. The
// limit counts VISIBLE characters (the text without its tags); the caller
// draws the counter, with `descriptionVisibleLength`.
//
// onChange fires only for what the person does, never for the first draw, so
// opening a saved description can never start an autosave by itself.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Bold, Italic, Link2, Underline, Unlink } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { HoverHint } from '@/components/HoverHint';
import {
  DESC_COLORS, DESC_SIZES, DESC_SIZE_STYLE, mergeRuns, normaliseTypedUrl, parseDescription,
  safeDescriptionUrl, serializeDescription, type DescColor, type DescRun, type DescSize,
} from '@/lib/richDescription';

const INK = '#1C1410';
const FONT = 'var(--font-brand), sans-serif';

type Style = Omit<DescRun, 'text'>;
type Sel = { s: number; e: number };

// ── DOM <-> runs ────────────────────────────────────────────────────────────

function isEndBreak(el: Element) {
  return el.hasAttribute('data-gv-end');
}

function readDom(root: Node): DescRun[] {
  const out: DescRun[] = [];
  const endsWithNewline = () => {
    const last = out[out.length - 1];
    return !!last && last.text.endsWith('\n');
  };
  const walk = (node: Node, st: Style) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const t = (child.textContent ?? '').replace(/\u00A0/g, ' ');
        if (t) out.push({ ...st, text: t });
        return;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) return;
      const el = child as HTMLElement;
      if (isEndBreak(el)) return;
      const tag = el.tagName;
      if (tag === 'BR') {
        out.push({ ...st, text: '\n' });
        return;
      }
      const next: Style = { ...st };
      const weight = el.style.fontWeight;
      if (tag === 'B' || tag === 'STRONG' || weight === 'bold' || parseInt(weight, 10) >= 600) next.b = true;
      if (tag === 'I' || tag === 'EM' || el.style.fontStyle === 'italic') next.i = true;
      if (tag === 'U' || /underline/.test(el.style.textDecorationLine || el.style.textDecoration || '')) next.u = true;
      if (tag === 'A') {
        const h = el.getAttribute('data-href');
        if (h && safeDescriptionUrl(h)) next.href = h;
      }
      const sz = el.getAttribute('data-size');
      if (sz && (DESC_SIZES as readonly string[]).includes(sz)) next.size = sz as DescSize;
      const col = el.getAttribute('data-color');
      if (col && Object.prototype.hasOwnProperty.call(DESC_COLORS, col)) next.color = col as DescColor;
      if ((tag === 'DIV' || tag === 'P' || tag === 'LI') && out.length && !endsWithNewline()) out.push({ ...st, text: '\n' });
      walk(el, next);
    });
  };
  walk(root, {});
  return mergeRuns(out);
}

const totalLength = (runs: DescRun[]) => runs.reduce((n, r) => n + r.text.length, 0);

/** How many characters of text come before a DOM position. */
function offsetOf(root: HTMLElement, node: Node, off: number): number {
  const r = document.createRange();
  r.setStart(root, 0);
  r.setEnd(node, off);
  return totalLength(readDom(r.cloneContents()));
}

function readSelection(root: HTMLElement): Sel | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const a = offsetOf(root, range.startContainer, range.startOffset);
  const b = range.collapsed ? a : offsetOf(root, range.endContainer, range.endOffset);
  return { s: Math.min(a, b), e: Math.max(a, b) };
}

function buildDom(root: HTMLElement, runs: DescRun[]) {
  root.replaceChildren();
  for (const r of runs) {
    let leaf: Node = document.createTextNode(r.text);
    const wrap = (el: HTMLElement) => { el.appendChild(leaf); leaf = el; };
    if (r.u) wrap(document.createElement('u'));
    if (r.i) wrap(document.createElement('i'));
    if (r.b) wrap(document.createElement('b'));
    if (r.size) {
      const el = document.createElement('span');
      el.setAttribute('data-size', r.size);
      Object.assign(el.style, { fontSize: DESC_SIZE_STYLE[r.size].fontSize, lineHeight: String(DESC_SIZE_STYLE[r.size].lineHeight) });
      if (DESC_SIZE_STYLE[r.size].fontWeight) el.style.fontWeight = String(DESC_SIZE_STYLE[r.size].fontWeight);
      wrap(el);
    }
    if (r.color) {
      const el = document.createElement('span');
      el.setAttribute('data-color', r.color);
      el.style.color = DESC_COLORS[r.color];
      wrap(el);
    }
    if (r.href) {
      const el = document.createElement('a');
      el.setAttribute('data-href', r.href);
      Object.assign(el.style, { color: 'var(--rde-accent)', fontWeight: '700', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'text' });
      wrap(el);
    }
    root.appendChild(leaf);
  }
  ensureEndBreak(root);
}

/** A trailing newline only shows as a line when something follows it. */
function ensureEndBreak(root: HTMLElement) {
  const needed = (root.textContent ?? '').endsWith('\n');
  root.querySelectorAll('[data-gv-end]').forEach((m) => { if (!needed || m !== root.lastChild) m.remove(); });
  if (needed && !(root.lastChild instanceof HTMLElement && isEndBreak(root.lastChild))) {
    const br = document.createElement('br');
    br.setAttribute('data-gv-end', '');
    root.appendChild(br);
  }
}

function placeSelection(root: HTMLElement, sel: Sel) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let pos = 0;
  let startAt: { n: Node; o: number } | null = null;
  let endAt: { n: Node; o: number } | null = null;
  let lastNode: Text | null = null;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const len = n.data.length;
    if (!startAt && sel.s < pos + len) startAt = { n, o: sel.s - pos };
    if (!endAt && sel.e <= pos + len) endAt = { n, o: sel.e - pos };
    pos += len;
    lastNode = n;
    if (startAt && endAt) break;
  }
  const range = document.createRange();
  if (!lastNode) {
    range.setStart(root, 0);
    range.setEnd(root, 0);
  } else {
    const fallback = { n: lastNode as Node, o: lastNode.data.length };
    const a = startAt ?? fallback;
    const b = endAt ?? fallback;
    range.setStart(a.n, a.o);
    range.setEnd(b.n, b.o);
  }
  const s = window.getSelection();
  s?.removeAllRanges();
  s?.addRange(range);
}

function insertTextAtCaret(root: HTMLElement, text: string) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer)) return;
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.setEndAfter(node);
  sel.removeAllRanges();
  sel.addRange(range);
}

// ── Runs: reading and changing the part under a selection ──────────────────

function applyOver(runs: DescRun[], s: number, e: number, fn: (r: DescRun) => DescRun): DescRun[] {
  const out: DescRun[] = [];
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    const b = pos + r.text.length;
    pos = b;
    if (e <= a || s >= b) { out.push(r); continue; }
    const from = Math.max(s, a) - a;
    const to = Math.min(e, b) - a;
    if (from > 0) out.push({ ...r, text: r.text.slice(0, from) });
    out.push(fn({ ...r, text: r.text.slice(from, to) }));
    if (to < r.text.length) out.push({ ...r, text: r.text.slice(to) });
  }
  return mergeRuns(out);
}

function insertRunAt(runs: DescRun[], at: number, add: DescRun): DescRun[] {
  const out: DescRun[] = [];
  let pos = 0;
  let done = false;
  for (const r of runs) {
    const a = pos;
    const b = pos + r.text.length;
    pos = b;
    if (!done && at > a && at < b) {
      out.push({ ...r, text: r.text.slice(0, at - a) }, add, { ...r, text: r.text.slice(at - a) });
      done = true;
    } else {
      if (!done && at <= a) { out.push(add); done = true; }
      out.push(r);
    }
  }
  if (!done) out.push(add);
  return mergeRuns(out);
}

/** The runs touched by a selection (a caret touches the run it sits in). */
function runsUnder(runs: DescRun[], s: number, e: number): DescRun[] {
  const hit: DescRun[] = [];
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    const b = pos + r.text.length;
    pos = b;
    if (s === e ? (s > a && s <= b) || (s === 0 && a === 0) : s < b && e > a) hit.push(r);
  }
  return hit;
}

/** The whole link around a position, as offsets. */
function linkExtent(runs: DescRun[], at: number): { s: number; e: number; href: string } | null {
  let pos = 0;
  for (const r of runs) {
    const a = pos;
    const b = pos + r.text.length;
    pos = b;
    if (r.href && at >= a && at <= b) return { s: a, e: b, href: r.href };
  }
  return null;
}

type Active = { sel: boolean; b: boolean; i: boolean; u: boolean; link: boolean; size: 'normal' | DescSize; color: 'default' | DescColor };
const IDLE: Active = { sel: false, b: false, i: false, u: false, link: false, size: 'normal', color: 'default' };

function activeFor(runs: DescRun[], sel: Sel): Active {
  const hit = runsUnder(runs, sel.s, sel.e);
  if (!hit.length) return { ...IDLE, sel: sel.s !== sel.e };
  const same = <T,>(f: (r: DescRun) => T): T | undefined => (hit.every((r) => f(r) === f(hit[0])) ? f(hit[0]) : undefined);
  return {
    sel: sel.s !== sel.e,
    b: hit.every((r) => r.b),
    i: hit.every((r) => r.i),
    u: hit.every((r) => r.u),
    link: hit.every((r) => !!r.href),
    size: same((r) => r.size) ?? 'normal',
    color: same((r) => r.color) ?? 'default',
  };
}

const SIZE_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'small', label: 'Small' },
  { value: 'large', label: 'Large' },
  { value: 'heading', label: 'Heading' },
] as const;

const dot = (hex: string) => (
  <span aria-hidden style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 999, background: hex, boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.18)' }} />
);
const COLOR_OPTIONS = [
  { value: 'default', label: 'Ink', icon: dot(INK) },
  { value: 'red', label: 'Red', icon: dot(DESC_COLORS.red) },
  { value: 'orange', label: 'Orange', icon: dot(DESC_COLORS.orange) },
  { value: 'green', label: 'Green', icon: dot(DESC_COLORS.green) },
  { value: 'blue', label: 'Blue', icon: dot(DESC_COLORS.blue) },
  { value: 'purple', label: 'Purple', icon: dot(DESC_COLORS.purple) },
  { value: 'grey', label: 'Grey', icon: dot(DESC_COLORS.grey) },
] as const;

const CSS = `
.gv-rde-edit:empty:before{content:attr(data-placeholder);color:#8A7B69;pointer-events:none}
.gv-rde-edit:focus{outline:none}
.gv-rde-tb{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:6px 8px;border-bottom:1px solid rgba(27,56,40,0.10)}
.gv-rde-ic{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:0;background:none;padding:0;margin:0;cursor:pointer;color:${INK};border-radius:8px;transition:background-color 140ms ease}
.gv-rde-ic:hover{background:rgba(27,56,40,0.06)}
.gv-rde-ic:focus{outline:none}
.gv-rde-ic:focus-visible{box-shadow:0 0 0 2px rgba(27,56,40,0.35)}
.gv-rde-ic:disabled{opacity:0.4;cursor:default}
.gv-rde-sep{width:1px;height:20px;background:rgba(27,56,40,0.14);margin:0 4px}
.gv-rde-link{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px;border-bottom:1px solid rgba(27,56,40,0.10);background:rgba(27,56,40,0.03)}
.gv-rde-link input{flex:1 1 180px;min-width:0;box-sizing:border-box;height:36px;padding:0 10px;border:1.5px solid rgba(27,56,40,0.22);border-radius:10px;background:#FFFFFF;color:${INK};font-family:${FONT};font-size:15px}
.gv-rde-link input:focus{outline:none;border-color:var(--rde-accent)}
.gv-rde-btn{height:36px;padding:0 14px;border:0;border-radius:10px;background:var(--rde-accent);color:var(--rde-on);font-family:${FONT};font-size:13.5px;font-weight:700;cursor:pointer}
.gv-rde-btn:focus{outline:none}
.gv-rde-btn:focus-visible{box-shadow:0 0 0 3px rgba(27,56,40,0.25)}
.gv-rde-quiet{height:36px;padding:0 10px;border:0;border-radius:10px;background:none;color:${INK};font-family:${FONT};font-size:13.5px;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.gv-rde-quiet:focus{outline:none}
.gv-rde-quiet:focus-visible{box-shadow:0 0 0 2px rgba(27,56,40,0.35)}
`;

export type RichDescriptionEditorProps = {
  /** The stored text. */
  value: string;
  /** Called with the new stored text, only for what the person does. */
  onChange: (value: string) => void;
  placeholder?: string;
  /** The limit on VISIBLE characters (the text without its tags). */
  maxLength?: number;
  /** Height of the writing area in px. */
  minHeight?: number;
  id?: string;
  'aria-label'?: string;
  disabled?: boolean;
  className?: string;
  /** The box around toolbar and text: border, background, radius, text colour and font. */
  style?: CSSProperties;
  /** Padding of the writing area. */
  padding?: string;
  /** Focus edge, link colour and the Add link button. On a conference page leave the
   *  default, the conference's own colour; Gavelling's own pages pass forest. */
  accent?: string;
  /** Text on the accent colour. */
  onAccent?: string;
};

type LinkBar = { s: number; e: number; href: string; text: string; hadLink: boolean; needsText: boolean; bad: boolean };

export default function RichDescriptionEditor({
  value, onChange, placeholder, maxLength, minHeight = 110, id, 'aria-label': ariaLabel, disabled, className, style, padding = '10px 12px',
  accent = 'var(--gv-main, #1B3828)', onAccent = 'var(--gv-on-main, #FFFFFF)',
}: RichDescriptionEditorProps) {
  const editRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const selRef = useRef<Sel | null>(null);
  const runsRef = useRef<DescRun[]>([]);
  const emittedRef = useRef<string | null>(null);
  const composingRef = useRef(false);
  const maxRef = useRef(maxLength);
  const onChangeRef = useRef(onChange);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState<Active>(IDLE);
  const [bar, setBar] = useState<LinkBar | null>(null);

  useEffect(() => { maxRef.current = maxLength; onChangeRef.current = onChange; });

  const refreshActive = useCallback(() => {
    const el = editRef.current;
    if (!el) return;
    const sel = readSelection(el);
    if (sel) selRef.current = sel;
    const cur = sel ?? selRef.current;
    if (!cur) return;
    const next = activeFor(runsRef.current, cur);
    setActive((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, []);

  // Draw (and redraw, when a caller sets a different value) from the stored text.
  useLayoutEffect(() => {
    const el = editRef.current;
    if (!el) return;
    if (emittedRef.current !== null && value === emittedRef.current) return;
    const runs = parseDescription(value);
    runsRef.current = runs;
    emittedRef.current = value;
    buildDom(el, runs);
  }, [value]);

  // The caret and selection feed the toolbar's state and the saved offsets.
  useEffect(() => {
    const onSel = () => {
      const el = editRef.current;
      if (!el) return;
      if (readSelection(el)) refreshActive();
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, [refreshActive]);

  // The limit: refuse typing past it (paste is cut to fit in onPaste).
  useEffect(() => {
    const el = editRef.current;
    if (!el) return;
    const onBefore = (ev: Event) => {
      const e = ev as InputEvent;
      const max = maxRef.current;
      if (!max || !e.inputType.startsWith('insert') || e.inputType === 'insertCompositionText') return;
      const incoming = e.data ?? '';
      if (!incoming) return;
      const sel = readSelection(el);
      const removed = sel ? sel.e - sel.s : 0;
      if (totalLength(runsRef.current) - removed + incoming.length > max) e.preventDefault();
    };
    el.addEventListener('beforeinput', onBefore);
    return () => el.removeEventListener('beforeinput', onBefore);
  }, []);

  // Read the DOM back into runs, keep it tidy and tell the caller.
  const handleInput = useCallback(() => {
    const el = editRef.current;
    if (!el) return;
    const composing = composingRef.current;
    const runs = readDom(el);
    const max = maxRef.current;
    if (!composing && max && totalLength(runs) > max && totalLength(runs) > totalLength(runsRef.current)) {
      // Past the limit by some route we did not intercept: put the last good text back.
      const good = runsRef.current;
      const sel = selRef.current;
      buildDom(el, good);
      el.focus();
      placeSelection(el, { s: Math.min(sel?.s ?? 0, totalLength(good)), e: Math.min(sel?.e ?? 0, totalLength(good)) });
      return;
    }
    if (!composing) {
      if (totalLength(runs) === 0) el.replaceChildren();
      else {
        ensureEndBreak(el);
      }
    }
    runsRef.current = runs;
    const str = serializeDescription(runs);
    emittedRef.current = str;
    onChangeRef.current(str);
    refreshActive();
  }, [refreshActive]);

  // Put new runs on screen, keep the selection and tell the caller.
  const commit = useCallback((runs: DescRun[], sel: Sel) => {
    const el = editRef.current;
    if (!el) return;
    const max = maxRef.current;
    if (max && totalLength(runs) > max) return;
    runsRef.current = runs;
    buildDom(el, runs);
    el.focus();
    placeSelection(el, sel);
    selRef.current = sel;
    const str = serializeDescription(runs);
    emittedRef.current = str;
    onChangeRef.current(str);
    setActive(activeFor(runs, sel));
  }, []);

  const currentSel = useCallback((): Sel => {
    const el = editRef.current;
    const live = el ? readSelection(el) : null;
    const t = totalLength(runsRef.current);
    const sel = live ?? selRef.current ?? { s: t, e: t };
    return { s: Math.min(sel.s, t), e: Math.min(sel.e, t) };
  }, []);

  const exec = useCallback((cmd: 'bold' | 'italic' | 'underline') => {
    const el = editRef.current;
    if (!el || disabled) return;
    const sel = currentSel();
    const had = document.activeElement === el;
    el.focus();
    if (!had) placeSelection(el, sel);
    try { document.execCommand('styleWithCSS', false, 'false'); } catch { /* tags are the default */ }
    document.execCommand(cmd);
    handleInput();
  }, [currentSel, handleInput, disabled]);

  const setSize = useCallback((v: string) => {
    const { s, e } = currentSel();
    if (s === e) return;
    const runs = applyOver(runsRef.current, s, e, (r) => {
      const next = { ...r };
      if (v === 'normal') delete next.size; else next.size = v as DescSize;
      return next;
    });
    commit(runs, { s, e });
  }, [commit, currentSel]);

  const setColor = useCallback((v: string) => {
    const { s, e } = currentSel();
    if (s === e) return;
    const runs = applyOver(runsRef.current, s, e, (r) => {
      const next = { ...r };
      if (v === 'default') delete next.color; else next.color = v as DescColor;
      return next;
    });
    commit(runs, { s, e });
  }, [commit, currentSel]);

  const openLink = useCallback(() => {
    if (disabled) return;
    const sel = currentSel();
    const ext = sel.s === sel.e ? linkExtent(runsRef.current, sel.s) : null;
    const around = sel.s !== sel.e ? runsUnder(runsRef.current, sel.s, sel.e) : [];
    const existing = ext?.href ?? (around.length && around.every((r) => r.href === around[0].href) ? around[0].href : undefined);
    const range = ext ? { s: ext.s, e: ext.e } : sel;
    selRef.current = range;
    setBar({
      s: range.s, e: range.e, href: existing ?? '', text: '', hadLink: !!existing,
      needsText: range.s === range.e && !existing, bad: false,
    });
  }, [currentSel, disabled]);

  const closeBar = useCallback(() => {
    setBar(null);
    const el = editRef.current;
    if (!el) return;
    el.focus();
    if (selRef.current) placeSelection(el, selRef.current);
  }, []);

  const applyLink = useCallback(() => {
    if (!bar) return;
    const typed = bar.href.trim();
    if (!typed && bar.hadLink) {
      const runs = applyOver(runsRef.current, bar.s, bar.e, (r) => { const n = { ...r }; delete n.href; return n; });
      setBar(null);
      commit(runs, { s: bar.s, e: bar.e });
      return;
    }
    const url = normaliseTypedUrl(typed);
    if (!url) { setBar({ ...bar, bad: true }); return; }
    if (bar.needsText) {
      const label = bar.text.trim() || url.replace(/^https?:\/\//i, '').replace(/^mailto:/i, '').replace(/\/$/, '');
      const runs = insertRunAt(runsRef.current, bar.s, { text: label, href: url });
      const max = maxRef.current;
      if (max && totalLength(runs) > max) { setBar({ ...bar, bad: true }); return; }
      setBar(null);
      commit(runs, { s: bar.s, e: bar.s + label.length });
      return;
    }
    const runs = applyOver(runsRef.current, bar.s, bar.e, (r) => ({ ...r, href: url }));
    setBar(null);
    commit(runs, { s: bar.s, e: bar.e });
  }, [bar, commit]);

  const removeLink = useCallback(() => {
    if (!bar) return;
    const runs = applyOver(runsRef.current, bar.s, bar.e, (r) => { const n = { ...r }; delete n.href; return n; });
    setBar(null);
    commit(runs, { s: bar.s, e: bar.e });
  }, [bar, commit]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const el = editRef.current;
    if (!el) return;
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openLink();
      return;
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      const max = maxRef.current;
      const sel = readSelection(el);
      if (max && totalLength(runsRef.current) - (sel ? sel.e - sel.s : 0) + 1 > max) return;
      insertTextAtCaret(el, '\n');
      ensureEndBreak(el);
      handleInput();
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = editRef.current;
    if (!el || disabled) return;
    let text = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    const max = maxRef.current;
    if (max) {
      const sel = readSelection(el);
      const room = max - (totalLength(runsRef.current) - (sel ? sel.e - sel.s : 0));
      text = text.slice(0, Math.max(0, room));
    }
    if (!text) return;
    insertTextAtCaret(el, text);
    ensureEndBreak(el);
    handleInput();
  };

  const label = ariaLabel ?? placeholder ?? 'Description';
  const noSel = !active.sel;


  return (
    <div
      ref={wrapRef}
      className={className}
      style={{ ...style, ...(focused ? { borderColor: 'var(--rde-accent)' } : {}), overflow: 'hidden', ['--rde-accent' as string]: accent, ['--rde-on' as string]: onAccent } as CSSProperties}
      onFocus={() => setFocused(true)}
      onBlur={(e) => { if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) setFocused(false); }}
    >
      <style href="gv-rde-css" precedence="medium">{CSS}</style>
      <div className="gv-rde-tb" role="toolbar" aria-label="Text formatting">
        <ToolButton name="Bold" hint="Bold (Ctrl or Cmd + B)" on={active.b} disabled={disabled} onClick={() => exec('bold')} icon={<Bold size={17} strokeWidth={active.b ? 2.4 : 1.5} aria-hidden />} />
        <ToolButton name="Italic" hint="Italic (Ctrl or Cmd + I)" on={active.i} disabled={disabled} onClick={() => exec('italic')} icon={<Italic size={17} strokeWidth={active.i ? 2.4 : 1.5} aria-hidden />} />
        <ToolButton name="Underline" hint="Underline (Ctrl or Cmd + U)" on={active.u} disabled={disabled} onClick={() => exec('underline')} icon={<Underline size={17} strokeWidth={active.u ? 2.4 : 1.5} aria-hidden />} />
        <ToolButton name="Link" hint="Add a link (Ctrl or Cmd + K)" on={active.link || !!bar} disabled={disabled} onClick={openLink} icon={<Link2 size={17} strokeWidth={active.link || bar ? 2.4 : 1.5} aria-hidden />} />
        <span className="gv-rde-sep" aria-hidden />
        <div style={{ width: 112 }}>
          <GSelect
            size="sm"
            value={active.size}
            onChange={setSize}
            options={SIZE_OPTIONS}
            disabled={disabled || noSel}
            aria-label="Text size"
            panelMinWidth={150}
          />
        </div>
        <div style={{ width: 112 }}>
          <GSelect
            size="sm"
            value={active.color}
            onChange={setColor}
            options={COLOR_OPTIONS}
            disabled={disabled || noSel}
            aria-label="Text colour"
            panelMinWidth={150}
          />
        </div>
      </div>

      {bar && (
        <div className="gv-rde-link">
          <input
            type="url"
            inputMode="url"
            autoFocus
            aria-label="Link address"
            aria-invalid={bar.bad}
            placeholder="gavelling.com or name@email.com"
            value={bar.href}
            onChange={(e) => setBar({ ...bar, href: e.target.value, bad: false })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); applyLink(); }
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeBar(); }
            }}
          />
          {bar.needsText && (
            <input
              type="text"
              aria-label="Link text"
              placeholder="Link text (optional)"
              value={bar.text}
              onChange={(e) => setBar({ ...bar, text: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); applyLink(); }
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeBar(); }
              }}
            />
          )}
          <button type="button" className="gv-rde-btn focus:outline-none" onClick={applyLink}>{bar.hadLink ? 'Update link' : 'Add link'}</button>
          {bar.hadLink && (
            <HoverHint text="Remove the link and keep the text">
              <button type="button" className="gv-rde-ic focus:outline-none" aria-label="Remove link" onClick={removeLink}><Unlink size={17} strokeWidth={1.5} aria-hidden /></button>
            </HoverHint>
          )}
          <button type="button" className="gv-rde-quiet focus:outline-none" onClick={closeBar}>Cancel</button>
          {bar.bad && (
            <p role="alert" style={{ flexBasis: '100%', margin: 0, fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: '#8B2020' }}>
              Use a web address like gavelling.com or an email address.
            </p>
          )}
        </div>
      )}

      <div
        ref={editRef}
        id={id}
        className="gv-rde-edit"
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        aria-disabled={disabled || undefined}
        contentEditable={!disabled}
        suppressContentEditableWarning
        spellCheck
        data-placeholder={placeholder}
        onInput={handleInput}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onDrop={(e) => e.preventDefault()}
        onCompositionStart={() => { composingRef.current = true; }}
        onCompositionEnd={() => { composingRef.current = false; handleInput(); }}
        onKeyUp={refreshActive}
        onMouseUp={refreshActive}
        style={{
          minHeight, padding, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', lineHeight: 1.6, cursor: 'text', outline: 'none',
          color: 'inherit', fontFamily: 'inherit', fontSize: 'inherit',
        }}
      />
    </div>
  );
}

/** One toolbar icon button. A component (not a render helper) so its click handlers, which
 *  read the editor's refs, are never touched during render. */
function ToolButton({ name, hint, on, onClick, icon, disabled, off }: {
  name: string; hint: string; on: boolean; onClick: () => void; icon: React.ReactNode; disabled?: boolean; off?: boolean;
}) {
  return (
    <HoverHint text={hint}>
      <button
        type="button"
        className="gv-rde-ic focus:outline-none"
        aria-label={name}
        aria-pressed={on}
        disabled={disabled || off}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
      >
        {icon}
      </button>
    </HoverHint>
  );
}
