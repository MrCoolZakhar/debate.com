'use client';

/**
 * Emails you sent (Peter, 23 Dec 2026): the list on the left, drafts first, and the chosen
 * email on the right. Below 860px of its own width it is one pane at a time: the list, then
 * the email with a back button. Draws only: the page reads and writes.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { FONT, INK, SOFT_INK, FOREST, DANGER } from './commsKit';

export interface SentItem {
  key: string;
  title: string;
  /** "21 Dec, 412 people" */
  line: string;
  /** "3 failed" */
  problem?: string | null;
  draft?: boolean;
}

export type SentPreview =
  | { state: 'loading' | 'error' | 'missing' }
  | { state: 'html' | 'text'; content: string };

export interface SentDetail {
  title: string;
  /** "412 delivered, 3 failed" */
  counts: ReactNode;
  about: string;
  warning?: string | null;
  /** Null when there is nothing to show but the people. */
  preview: SentPreview | null;
  /** Said above the email when it is not an exact copy of what went out. */
  previewNote?: string | null;
  /** Null for a draft: nobody has it yet. */
  people: ReactNode | null;
  actions?: ReactNode;
}

const CARD_SHADOW = '0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)';
const LINK = 'inline-flex items-center min-h-[44px] p-0 border-0 bg-transparent cursor-pointer text-[15px] font-bold text-[#1B3828] underline underline-offset-4 rounded focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6871F]';
const TWO_PANES = 860;

export default function SentSplit({ items, openKey, detail, showPeople, onShowPeople, onOpen, onBack, onRetry, onWrite }: {
  items: SentItem[];
  openKey: string | null;
  detail: SentDetail | null;
  showPeople: boolean;
  onShowPeople: (v: boolean) => void;
  onOpen: (key: string) => void;
  onBack: () => void;
  onRetry: () => void;
  onWrite: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [wide, setWide] = useState(false);
  const empty = items.length === 0;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width >= TWO_PANES));
    ro.observe(el);
    return () => ro.disconnect();
  }, [empty]);

  // With two panes the right one is never empty: the newest email that went out, or a draft.
  const firstKey = (items.find(i => !i.draft) ?? items[0])?.key ?? null;
  const onOpenRef = useRef(onOpen);
  useEffect(() => { onOpenRef.current = onOpen; });
  useEffect(() => {
    if (wide && !detail && firstKey) onOpenRef.current(firstKey);
  }, [wide, detail, firstKey]);

  if (empty) {
    return (
      <div className="flex flex-col items-start gap-4" style={{ backgroundColor: '#FFFFFF', borderRadius: 20, boxShadow: CARD_SHADOW, padding: 28, fontFamily: FONT }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', color: INK }}>Nothing Sent Yet</h2>
          <p style={{ margin: '4px 0 0', fontSize: 15, color: SOFT_INK }}>Every email you or Gavelling sends for this conference shows up here.</p>
        </div>
        <CrispButton onClick={onWrite}>Write an email</CrispButton>
      </div>
    );
  }

  const people = !!detail && detail.people !== null && (showPeople || detail.preview === null);

  return (
    <div ref={wrapRef} className="gv-sent-wrap" style={{ fontFamily: FONT }}>
      <style>{CSS}</style>
      <div className={`gv-sent${detail ? ' has-sel' : ''}`}>
        <nav aria-label="Emails" className="gv-sent-list">
          {items.map(i => {
            const on = !!detail && i.key === openKey;
            return (
              <button key={i.key} type="button" aria-current={on ? 'true' : undefined} onClick={() => onOpen(i.key)} className="gv-sent-row">
                <span className="gv-sent-name">{i.title}</span>
                <span className="gv-sent-line">
                  {i.line}{i.problem && <b style={{ color: DANGER }}>, {i.problem}</b>}
                </span>
              </button>
            );
          })}
        </nav>

        <section aria-label={detail ? detail.title : 'Email'} className="gv-sent-open">
          {detail && (
            <>
              <div className="flex items-start gap-3">
                <button type="button" onClick={onBack} aria-label="All emails" className="gv-sent-back">
                  <ArrowLeft size={18} strokeWidth={2.4} aria-hidden />
                </button>
                <div className="min-w-0 flex-1">
                  <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.2, color: INK, overflowWrap: 'anywhere' }}>{detail.title}</h2>
                  <p style={{ margin: '6px 0 0', fontSize: 16, fontWeight: 600, lineHeight: 1.45, color: INK, fontVariantNumeric: 'tabular-nums' }}>{detail.counts}</p>
                  <p style={{ margin: '2px 0 0', fontSize: 15, lineHeight: 1.45, color: SOFT_INK, overflowWrap: 'anywhere' }}>{detail.about}</p>
                  {detail.warning && <p style={{ margin: '6px 0 0', fontSize: 15, fontWeight: 600, lineHeight: 1.45, color: DANGER, overflowWrap: 'anywhere' }}>{detail.warning}</p>}
                </div>
              </div>

              {detail.actions && <div className="flex flex-wrap gap-2.5 mt-4">{detail.actions}</div>}
              {detail.people !== null && detail.preview !== null && (
                <button type="button" className={`${LINK} mt-1 self-start`} onClick={() => onShowPeople(!people)}>
                  {people ? 'Show the email' : 'See who got it'}
                </button>
              )}

              {people ? <div className="gv-sent-people">{detail.people}</div> : detail.preview && (
                <>
                  {detail.previewNote && <p style={{ margin: '0 0 10px', fontSize: 14, color: SOFT_INK }}>{detail.previewNote}</p>}
                  <Preview preview={detail.preview} title={detail.title} onRetry={onRetry} />
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function Preview({ preview, title, onRetry }: { preview: SentPreview; title: string; onRetry: () => void }) {
  if (preview.state === 'loading') {
    return <div className="gv-sent-frame animate-pulse" style={{ backgroundColor: '#E8E6E1' }} aria-busy="true" />;
  }
  if (preview.state === 'error') {
    return (
      <div className="flex flex-col items-start gap-3 mt-2">
        <p style={{ margin: 0, fontSize: 15, color: INK }}>This email could not be opened.</p>
        <CrispButton tone="line" onClick={onRetry}>Try again</CrispButton>
      </div>
    );
  }
  if (!('content' in preview)) return <p style={{ margin: '8px 0 0', fontSize: 15, color: SOFT_INK }}>No copy of this email was kept.</p>;
  if (preview.state === 'text') return <p className="gv-sent-text">{preview.content}</p>;
  return <iframe className="gv-sent-frame" srcDoc={preview.content} sandbox="allow-same-origin" title={title} style={{ colorScheme: 'light' }} />;
}

const CSS = `
.gv-sent-wrap{container-type:inline-size}
.gv-sent-list,.gv-sent-open{background:#FFFFFF;border-radius:20px;box-shadow:${CARD_SHADOW}}
.gv-sent-list{padding:10px;display:flex;flex-direction:column;gap:2px}
.gv-sent-open{display:none;flex-direction:column;padding:22px}
.gv-sent.has-sel .gv-sent-list{display:none}
.gv-sent.has-sel .gv-sent-open{display:flex}
.gv-sent-row{display:flex;flex-direction:column;gap:2px;width:100%;flex:none;text-align:start;border:0;background:transparent;cursor:pointer;border-radius:12px;padding:12px 14px;font-family:inherit;content-visibility:auto;contain-intrinsic-size:auto 64px;transition:background-color 140ms ease}
.gv-sent-row:hover{background:#FAF8F3}
.gv-sent-row[aria-current]{background:#F4EFE4}
.gv-sent-row:focus{outline:none}.gv-sent-row:focus-visible{outline:2px solid #B6871F;outline-offset:-2px}
.gv-sent-name{font-size:16px;font-weight:700;line-height:1.3;color:${INK};overflow-wrap:anywhere}
.gv-sent-line{font-size:14px;line-height:1.4;color:${SOFT_INK};font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.gv-sent-back{flex:none;width:40px;height:40px;margin:-6px 0 0 -6px;border:0;border-radius:999px;display:grid;place-items:center;background:#F1ECE1;color:${FOREST};cursor:pointer}
.gv-sent-back:hover{background:#E7DFCE}
.gv-sent-back:focus{outline:none}.gv-sent-back:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.gv-sent-frame{display:block;width:100%;height:70dvh;min-height:360px;border:0;border-radius:12px;background:#FFFFFF;box-shadow:inset 0 0 0 1px rgba(28,20,16,.10);margin-top:8px}
.gv-sent-text{margin:12px 0 0;font-size:16px;line-height:1.6;color:${INK};white-space:pre-wrap;overflow-wrap:anywhere}
.gv-sent-people{margin-top:6px}
@container (min-width:${TWO_PANES}px){
  .gv-sent{display:grid;grid-template-columns:340px minmax(0,1fr);gap:16px;height:max(480px, calc(100dvh - 210px))}
  .gv-sent-list,.gv-sent.has-sel .gv-sent-list{display:flex;min-height:0;overflow-y:auto;overscroll-behavior:contain}
  .gv-sent-open,.gv-sent.has-sel .gv-sent-open{display:flex;min-height:0;padding:26px 28px;overflow-y:auto;overscroll-behavior:contain}
  .gv-sent-back{display:none}
  .gv-sent-frame{flex:1 0 360px;height:auto}
}
`;
