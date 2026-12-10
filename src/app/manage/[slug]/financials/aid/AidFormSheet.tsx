'use client';

// The aid form's editor as a pop-up (prompt 81, Christian's note 13): the same
// shell a role's application questions open in (settings/roleSetup.tsx's
// sheet: backdrop, panel, white header with the X, white section cards on the
// cream ground) and the same QuestionBuilder, always open.
//
// Presentation only. Every write stays AidFormEditor's own (saveAidConfig for
// the intro, handleBlocksChange -> persistBlocks for the questions), passed in
// unchanged. Escape closes it only while it is the top layer, Tab stays inside.

import { useEffect, useRef } from 'react';
import { HandCoins, ListChecks, MessageSquareText, X, type LucideIcon } from 'lucide-react';
import Portal from '@/components/Portal';
import QuestionBuilder from '@/components/QuestionBuilder';
import { useScrollLock } from '@/hooks/useScrollLock';
import type { FormBlock } from '@/lib/customQuestions';
import { STORE_CSS } from '../../store/storeKit';
import { DASH_CSS } from '../dashboardKit';
import { ROLE_SHEET_CSS, ROLE_SHEET_NOT_A_LAYER } from '../../settings/roleSetup';
import { F, INK, INK_SOFT, HAIRLINE, ROW_CSS, TYPE, TYPE_PX } from '../../settings/panelKit';

const SHEET_LOCAL_CSS = `
.gva-col { width: 100%; max-width: 800px; margin: 0 auto; padding: 16px clamp(10px, 2.4vw, 22px) 36px;
  display: flex; flex-direction: column; gap: 12px; }
.gva-intro { width: 100%; background: #FAF8F3; border: 1.5px solid #DDD4C0; border-radius: 10px; padding: 10px 14px;
  font-size: ${TYPE_PX.body}px; color: ${INK}; font-family: ${F}; outline: none; resize: vertical; line-height: 1.6;
  transition: border-color 150ms ease; }
.gva-intro:focus { border-color: #1B3828; }
`;

/** The role sheet's section card, with a fine-line icon (style A) instead of a 3D emoji. */
function SheetSection({ id, icon: Icon, title, children }: { id: string; icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="gv-st-card gvk-group" style={{ padding: 'clamp(14px, 3vw, 20px)' }}>
      <h3 id={`${id}-h`} className="flex items-center gap-2.5 mb-3" style={TYPE.card}>
        <Icon size={22} strokeWidth={1.5} aria-hidden style={{ color: INK, flexShrink: 0 }} />
        <span style={{ overflowWrap: 'anywhere' }}>{title}</span>
      </h3>
      {children}
    </section>
  );
}

export default function AidFormSheet({
  onClose, intro, onIntroChange, onSaveIntro, introSaving, introSaved, blocks, onBlocksChange, blocksProblem,
}: {
  onClose: () => void;
  intro: string;
  onIntroChange: (v: string) => void;
  onSaveIntro: () => void;
  introSaving: boolean;
  introSaved: boolean;
  blocks: FormBlock[];
  onBlocksChange: (next: FormBlock[]) => void;
  blocksProblem: string | null;
}) {
  useScrollLock(true);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => { opener?.focus?.(); };
  }, []);

  // Escape closes the sheet only while it is the top layer (a question menu
  // portaled after it owns that Escape), as in the role sheet.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const root = rootRef.current;
      if (!root) return;
      for (let n = root.nextElementSibling; n; n = n.nextElementSibling) {
        if (ROLE_SHEET_NOT_A_LAYER.has(n.tagName)) continue;
        if (n.getClientRects().length === 0) continue;
        const pos = window.getComputedStyle(n).position;
        if (pos === 'fixed' || pos === 'absolute') return;
      }
      onCloseRef.current();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function trapTab(e: React.KeyboardEvent) {
    if (e.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel || !panel.contains(document.activeElement)) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter(el => el.getClientRects().length > 0);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  return (
    <Portal>
      <div ref={rootRef} className="gvs-backdrop" onClick={onClose}>
        <style>{STORE_CSS}</style>
        <style>{DASH_CSS}</style>
        <style>{ROW_CSS}</style>
        <style>{ROLE_SHEET_CSS}</style>
        <style>{SHEET_LOCAL_CSS}</style>
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="aid-sheet-title"
          className="gvs-panel"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={trapTab}
        >
          <header
            className="flex items-center gap-3 flex-shrink-0"
            style={{ backgroundColor: '#FFFFFF', borderBottom: `1px solid ${HAIRLINE}`, padding: '12px clamp(12px, 2.6vw, 20px)' }}
          >
            <HandCoins size={30} strokeWidth={1.5} aria-hidden style={{ color: INK, flexShrink: 0 }} />
            <div className="min-w-0 flex-1">
              <h2 id="aid-sheet-title" style={{ fontFamily: F, fontSize: 'clamp(19px, 2.4vw, 24px)', fontWeight: 800, color: INK, lineHeight: 1.15, letterSpacing: '-0.01em', overflowWrap: 'anywhere' }}>
                Financial Aid Application
              </h2>
              <p className="mt-0.5" style={{ fontFamily: F, fontSize: TYPE_PX.hint, color: INK_SOFT }}>
                Questions save by themselves
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex items-center justify-center flex-shrink-0 focus:outline-none focus-visible:ring-2 rounded-full"
              style={{ width: 44, height: 44, border: 'none', cursor: 'pointer', backgroundColor: '#F3EEE2', color: INK }}
            >
              <X size={20} strokeWidth={2.4} />
            </button>
          </header>

          <div className="gvs-body">
            <div className="gva-col">
              <SheetSection id="aid-intro" icon={MessageSquareText} title="Intro Message">
                <p className="mb-3" style={{ fontFamily: F, fontSize: TYPE_PX.hint, color: INK_SOFT, lineHeight: 1.5 }}>
                  Shown at the top of the aid form. Optional.
                </p>
                <textarea
                  rows={3}
                  value={intro}
                  onChange={(e) => onIntroChange(e.target.value)}
                  placeholder="Shown at the top of the aid form"
                  aria-label="Intro message"
                  className="gva-intro"
                />
                <div className="flex justify-end mt-2">
                  <button
                    type="button"
                    onClick={onSaveIntro}
                    disabled={introSaving || introSaved}
                    className="gv-st-btn gv-st-forest inline-flex items-center gap-2"
                    style={{ opacity: introSaving ? 0.75 : 1, cursor: introSaving ? 'wait' : 'pointer' }}
                  >
                    {introSaving ? 'Saving' : introSaved ? 'Saved' : 'Save'}
                  </button>
                </div>
              </SheetSection>

              <SheetSection id="aid-questions" icon={ListChecks} title="Questions">
                {blocksProblem && (
                  <p
                    role="alert"
                    className="text-sm mb-3 rounded-lg px-3 py-2"
                    style={{ color: '#8B2020', backgroundColor: 'rgba(139,32,32,0.06)', border: '1px solid rgba(139,32,32,0.2)', fontFamily: F }}
                  >
                    {blocksProblem}
                  </p>
                )}
                {/* No conferenceId: question documents are not shown on the aid form, as before. */}
                <QuestionBuilder alwaysOpen value={blocks} onChange={onBlocksChange} />
              </SheetSection>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <span style={{ fontFamily: F, fontSize: TYPE_PX.hint, color: INK_SOFT }}>Questions save by themselves</span>
                <button type="button" onClick={onClose} className="gv-st-btn gv-st-forest">Done</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Portal>
  );
}
