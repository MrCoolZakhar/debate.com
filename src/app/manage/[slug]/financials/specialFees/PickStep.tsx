'use client';

// ── Special fees, step 4: the specifics (prompt 4, 30 Nov 2026) ────────────
// "Pick People", "Pick Delegations" or "Pick Answers". People and delegations
// are a search box over a list; the answers come in as `answers`
// (AnswersStep). The footer (prompt 12) stays at the bottom of the pop-up:
// Save special fee bottom left, and on its right the chips of what was added,
// the live reach and the "match later" line (above the button on a narrow
// screen). Delegations scroll inside a box at most six rows tall, so the
// title, the search and the footer never move.

import { Search } from 'lucide-react';
import { CREAM } from '@/components/purchase/purchaseKit';
import {
  BackRow, FieldErr, FONT, INK, INK_SOFT, LINE, PickRow, StepHead, TargetChips, inputStyle,
  type Person, type Reach, type Society, type SpecialTarget, type WhoKind,
} from './kit';

const FOOT_CSS = `
.gv-sf-foot{position:sticky;bottom:-1px;z-index:2;margin-top:18px;padding:14px 0 4px;background:${CREAM};border-top:1px solid ${LINE};display:flex;flex-direction:column-reverse;gap:12px}
.gv-sf-foot-sum{min-width:0}
.gv-sf-chips > div{margin-top:0 !important}
@media (min-width:720px){
  .gv-sf-foot{flex-direction:row;align-items:flex-end;justify-content:space-between;gap:20px}
  .gv-sf-foot-sum{flex:1 1 auto;display:flex;flex-direction:column;align-items:flex-end;text-align:right}
  .gv-sf-foot-sum .gv-sf-chips > div{justify-content:flex-end}
}
`;
/** One delegation row's height (PickRow with its gap): the box shows at most six. */
const ROW_PX = 47;

const HEAD: Record<WhoKind, { title: string; line: string }> = {
  people: { title: 'Pick People', line: 'Only the people you pick get this fee' },
  delegations: { title: 'Pick Delegations', line: 'Everyone in a delegation you pick gets this fee' },
  answers: { title: 'Pick Answers', line: 'MUN level, committee preference or an answer from the form' },
};

export default function PickStep({
  kind, onBack, query, setQuery, people, societies, hasTarget, toggleTarget, answers,
  targets, chipLabel, reach, targetsErr, saveErr, busy, readOnly, onSave,
}: {
  kind: WhoKind; onBack: () => void;
  query: string; setQuery: (q: string) => void;
  people: Person[] | null; societies: Society[] | null;
  hasTarget: (t: SpecialTarget) => boolean; toggleTarget: (t: SpecialTarget) => void;
  answers: React.ReactNode;
  targets: SpecialTarget[]; chipLabel: (t: SpecialTarget) => string; reach: Reach | null;
  targetsErr?: string; saveErr?: string; busy: boolean; readOnly: boolean; onSave: () => void;
}) {
  const q = query.trim().toLowerCase();
  const shownPeople = (people ?? []).filter(p => !q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)).slice(0, 200);
  const shownSocieties = (societies ?? []).filter(s => !q || s.name.toLowerCase().includes(q));
  const search = (placeholder: string) => (
    <div className="flex items-center gap-2" style={{ ...inputStyle, padding: '0 12px' }}>
      <Search size={16} strokeWidth={1.5} aria-hidden style={{ color: INK_SOFT, flexShrink: 0 }} />
      <input aria-label={placeholder} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)}
        style={{ border: 'none', outline: 'none', flex: 1, padding: '10px 0', fontSize: 16, fontFamily: FONT, background: 'transparent', color: INK }} />
    </div>
  );

  return (
    <>
      <BackRow onBack={onBack} step={4} />
      <StepHead title={HEAD[kind].title} line={HEAD[kind].line} />
      {kind === 'people' && (
        <>
          {search('Search by name or email')}
          <div className="flex flex-col gap-1.5" style={{ marginTop: 10, maxHeight: 300, overflowY: 'auto' }}>
            {people === null ? <p className="gv-st-quiet">Loading</p>
              : shownPeople.length === 0 ? <p className="gv-st-quiet">Nobody matches</p>
              : shownPeople.map(p => (
                <PickRow key={p.id} on={hasTarget({ kind: 'application', application_id: p.id })}
                  onClick={() => toggleTarget({ kind: 'application', application_id: p.id, label: p.name })} main={p.name} sub={p.email} />
              ))}
          </div>
        </>
      )}
      {kind === 'delegations' && (
        <>
          {search('Search by delegation name')}
          <div className="flex flex-col gap-1.5" style={{
            marginTop: 10, overflowY: 'auto', overscrollBehavior: 'contain',
            // Sized by every delegation, not the search's matches, so typing never moves what is below.
            height: societies && societies.length > 0 ? Math.min(6, societies.length) * ROW_PX : undefined,
          }}>
            {societies === null ? <p className="gv-st-quiet">Loading</p>
              : societies.length === 0 ? <p className="gv-st-quiet">No delegations have people here yet</p>
              : shownSocieties.length === 0 ? <p className="gv-st-quiet">No delegation matches</p>
              : shownSocieties.map(s => (
                <PickRow key={s.id} on={hasTarget({ kind: 'society', society_id: s.id })}
                  onClick={() => toggleTarget({ kind: 'society', society_id: s.id, label: s.name })} main={s.name} count={s.count ?? 0} />
              ))}
          </div>
        </>
      )}
      {kind === 'answers' && answers}

      <div className="gv-sf-foot">
        <style>{FOOT_CSS}</style>
        <div style={{ flexShrink: 0 }}>
          <FieldErr m={targetsErr} />
          <FieldErr m={saveErr} />
          <button type="button" className="gv-st-btn gv-st-forest" style={{ marginTop: targetsErr || saveErr ? 8 : 0 }} disabled={busy || readOnly} onClick={onSave}>
            {busy ? 'Saving' : 'Save special fee'}
          </button>
        </div>
        <div className="gv-sf-foot-sum">
          <div className="gv-sf-chips" style={{ maxHeight: 96, overflowY: 'auto' }}>
            <TargetChips targets={targets} label={chipLabel} onRemove={toggleTarget} />
          </div>
          {reach && targets.length > 0 && (
            <p style={{ margin: '8px 0 0', fontFamily: FONT, fontSize: 14, color: INK }}>
              {reach.matched === 1 ? '1 person gets this fee.' : `${reach.matched} people get this fee.`}
              {reach.already_paid > 0 ? ` ${reach.already_paid} already paid the normal fee and keep what they paid.` : ''}
              {reach.locked > 0 ? ` ${reach.locked} have a payment in progress and keep the price they started with.` : ''}
            </p>
          )}
          {/* A hand-picked list never grows by itself (prompt 81). */}
          {kind !== 'people' && <p className="gv-st-quiet" style={{ marginTop: 4 }}>People who match later get this fee automatically.</p>}
        </div>
      </div>
    </>
  );
}
