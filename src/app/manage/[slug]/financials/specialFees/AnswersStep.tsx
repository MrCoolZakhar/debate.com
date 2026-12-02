'use client';

// ── Special fees, step 4 for Application answers (prompt 4, 30 Nov 2026) ────
// Laid out like the Applications page's sections: a sticky left rail from
// 900px wide (tabs above on narrower screens) and one titled card per section:
// MUN level (always the four levels), Committee preference (only when the
// role's form asks for committees, the apply form's own test) and Application
// questions (one card per live choice question, archived questions with
// answers under "No longer on the form"). The rail follows the section in view.

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { isChoiceType, usableOptions, type QuestionBlock } from '@/lib/customQuestions';
import { FONT, FOREST, INK, INK_SOFT, LEVELS, LEVEL_WORD, LINE, PickRow, type AnswerGroups, type SpecialTarget } from './kit';

type SectionId = 'level' | 'committee' | 'questions';

const ANS_CSS = `
.gv-sf-ans{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;align-items:start}
.gv-sf-rail{display:flex;gap:6px;flex-wrap:wrap}
@media (min-width:900px){
  .gv-sf-ans{grid-template-columns:200px minmax(0,1fr);gap:22px}
  .gv-sf-rail{position:sticky;top:0;flex-direction:column;flex-wrap:nowrap}
}
.gv-sf-rail-btn{border:none;background:none;text-align:left;padding:8px 12px;border-radius:10px;font-family:${FONT};font-size:14px;font-weight:700;cursor:pointer}
.gv-sf-rail-btn:focus{outline:none}
.gv-sf-rail-btn:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-sf-sec{background:#FFFFFF;border:1px solid ${LINE};border-radius:16px;padding:16px;scroll-margin-top:8px}
.gv-sf-sec-title{margin:0 0 10px;font-family:${FONT};font-size:16px;font-weight:800;color:${INK}}
`;

export default function AnswersStep({
  roleLabel, groups, questions, showCommittees, hasTarget, toggleTarget, readOnly, openId, onAddQuestion,
}: {
  roleLabel: string;
  groups: AnswerGroups | null;
  /** The role's questions, live and archived, no file uploads. */
  questions: QuestionBlock[];
  showCommittees: boolean;
  hasTarget: (t: SpecialTarget) => boolean;
  toggleTarget: (t: SpecialTarget) => void;
  readOnly: boolean;
  /** A question card to show open (the one just added). */
  openId: string | null;
  onAddQuestion: () => void;
}) {
  const count = (pred: (a: AnswerGroups['answers'][number]) => boolean) => (groups?.answers ?? []).filter(pred);
  const liveChoice = questions.filter(q => !q.archived && isChoiceType(q.type) && usableOptions(q).length > 0);
  const archived = questions
    .filter(q => q.archived)
    .map(q => ({ q, answers: count(a => a.question_id === q.id) }))
    .filter(x => x.answers.length > 0);
  const fold = liveChoice.length > 3;
  // Mounted afresh on every return from "Add a question", so the new question opens from the first render.
  const [open, setOpen] = useState<Set<string>>(() => new Set(openId ? [openId] : []));

  const sections: { id: SectionId; title: string }[] = [
    { id: 'level', title: 'MUN level' },
    ...(showCommittees ? [{ id: 'committee' as const, title: 'Committee preference' }] : []),
    { id: 'questions', title: 'Application questions' },
  ];

  // Scroll-spy (prompt 12): the rail highlights the section whose top is
  // nearest the top of the step's scroll area, and the one you clicked while
  // the jump to it runs (a passive scroll listener, no state per frame).
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const secRefs = useRef<Partial<Record<SectionId, HTMLElement | null>>>({});
  const [active, setActive] = useState<SectionId>('level');
  const jumpingRef = useRef<number | null>(null);
  const sectionKey = sections.map(s => s.id).join('|');
  useEffect(() => {
    const root = (wrapRef.current?.closest('.gv-buy-body') as HTMLElement | null) ?? null;
    if (!root) return;
    const order = sectionKey.split('|') as SectionId[];
    let frame = 0;
    const measure = () => {
      frame = 0;
      const top = root.getBoundingClientRect().top;
      let best: SectionId | null = null;
      let bestD = Infinity;
      for (const id of order) {
        const el = secRefs.current[id];
        if (!el) continue;
        const d = Math.abs(el.getBoundingClientRect().top - top);
        if (d < bestD) { bestD = d; best = id; }
      }
      // At the very bottom the last section is the one in view, even when its top cannot reach the top.
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 2) best = order[order.length - 1] ?? best;
      if (best) setActive(prev => (prev === best ? prev : best));
    };
    const onScroll = () => {
      if (jumpingRef.current !== null) {
        // A clicked jump is still scrolling: keep the clicked section until it settles.
        window.clearTimeout(jumpingRef.current);
        jumpingRef.current = window.setTimeout(() => { jumpingRef.current = null; }, 160);
        return;
      }
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    root.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      root.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sectionKey]);

  const jump = (id: SectionId) => {
    setActive(id);
    if (jumpingRef.current !== null) window.clearTimeout(jumpingRef.current);
    jumpingRef.current = window.setTimeout(() => { jumpingRef.current = null; }, 600);
    secRefs.current[id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const optionRows = (q: QuestionBlock, opts: string[]) => {
    const given = count(a => a.question_id === q.id);
    // The form's options first, then any answer given that is no longer an option.
    const all = [...opts, ...given.map(a => a.answer).filter(a => !opts.includes(a))];
    return (
      <div className="flex flex-col gap-1.5">
        {all.map(ans => (
          <PickRow key={ans}
            on={hasTarget({ kind: 'answer', question_id: q.id, answer: ans })}
            onClick={() => toggleTarget({ kind: 'answer', question_id: q.id, answer: ans, label: `${q.label}: ${ans}` })}
            main={ans} count={given.find(a => a.answer === ans)?.count ?? 0} />
        ))}
      </div>
    );
  };

  const questionCard = (q: QuestionBlock, opts: string[]) => {
    const isOpen = !fold || open.has(q.id);
    return (
      <div key={q.id} style={{ borderTop: `1px solid ${LINE}`, paddingTop: 12, marginTop: 12 }}>
        {fold ? (
          <button type="button" aria-expanded={isOpen}
            onClick={() => setOpen(s => { const n = new Set(s); if (n.has(q.id)) n.delete(q.id); else n.add(q.id); return n; })}
            className="flex items-center justify-between gap-3 w-full focus:outline-none"
            style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: FONT, textAlign: 'left' }}>
            <span className="[overflow-wrap:anywhere]" style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{q.label || 'Untitled question'}</span>
            <ChevronDown size={18} strokeWidth={1.5} aria-hidden style={{ color: INK_SOFT, flexShrink: 0, transform: isOpen ? 'rotate(180deg)' : undefined, transition: 'transform 140ms ease' }} />
          </button>
        ) : (
          <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: FONT, fontSize: 14.5, fontWeight: 700, color: INK }}>{q.label || 'Untitled question'}</p>
        )}
        {isOpen && <div style={{ marginTop: 8 }}>{optionRows(q, opts)}</div>}
      </div>
    );
  };

  const committees = groups?.committees ?? [];

  return (
    <div ref={wrapRef} className="gv-sf-ans">
      <style>{ANS_CSS}</style>
      <nav className="gv-sf-rail" aria-label="Answer sections">
        {sections.map(s => (
          <button key={s.id} type="button" className="gv-sf-rail-btn" aria-current={active === s.id ? 'true' : undefined} onClick={() => jump(s.id)}
            style={{ color: active === s.id ? INK : INK_SOFT, background: active === s.id ? 'rgba(27,56,40,0.08)' : 'none' }}>
            {s.title}
          </button>
        ))}
      </nav>

      <div className="flex flex-col gap-4 min-w-0">
        <section className="gv-sf-sec" data-sec="level" ref={(el) => { secRefs.current.level = el; }}>
          <h4 className="gv-sf-sec-title">MUN level</h4>
          <div className="flex flex-col gap-1.5">
            {LEVELS.map(l => (
              <PickRow key={l}
                on={hasTarget({ kind: 'level', answer: l })}
                onClick={() => toggleTarget({ kind: 'level', answer: l, label: `MUN level: ${LEVEL_WORD[l]}` })}
                main={LEVEL_WORD[l]} count={(groups?.levels ?? []).find(x => x.answer === l)?.count ?? 0} />
            ))}
          </div>
        </section>

        {showCommittees && (
          <section className="gv-sf-sec" data-sec="committee" ref={(el) => { secRefs.current.committee = el; }}>
            <h4 className="gv-sf-sec-title">Committee preference</h4>
            {groups === null ? <p className="gv-st-quiet">Loading</p>
              : committees.length === 0 ? <p className="gv-st-quiet">Nobody has picked a committee yet.</p>
              : (
                <div className="flex flex-col gap-1.5">
                  {committees.map(c => (
                    <PickRow key={c.answer}
                      on={hasTarget({ kind: 'committee', answer: c.answer })}
                      onClick={() => toggleTarget({ kind: 'committee', answer: c.answer, label: `Committee preference: ${c.name}` })}
                      main={c.name} sub={c.full_name && c.full_name !== c.name ? c.full_name : undefined} count={c.count} />
                  ))}
                </div>
              )}
          </section>
        )}

        <section className="gv-sf-sec" data-sec="questions" ref={(el) => { secRefs.current.questions = el; }}>
          <h4 className="gv-sf-sec-title" style={{ marginBottom: 0 }}>Application questions</h4>
          {liveChoice.length === 0 ? (
            <p className="gv-st-quiet [overflow-wrap:anywhere]" style={{ marginTop: 8 }}>No questions with choices on the {roleLabel} form yet.</p>
          ) : liveChoice.map(q => questionCard(q, usableOptions(q)))}
          {archived.length > 0 && (
            <>
              <p style={{ margin: '18px 0 0', fontFamily: FONT, fontSize: 13, fontWeight: 700, color: INK_SOFT }}>No longer on the form</p>
              {archived.map(({ q, answers }) => questionCard(q, answers.map(a => a.answer)))}
            </>
          )}
          {!readOnly && (
            <div style={{ marginTop: 16 }}>
              <button type="button" className="gv-st-btn gv-st-outline" onClick={onAddQuestion}>Add a question</button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
