'use client';

// ── Special fees, step 3: "Who Should Get It?" (prompt 4, 30 Nov 2026) ─────
// Three large cards: People, Delegations, Application answers. The three are
// never mixed: picking a card while the fee holds choices of another kind asks
// in place (the step's content changes, no modal) before those are cleared.

import { useState } from 'react';
import { ListChecks, User, Users } from 'lucide-react';
import { BackRow, FONT, FOREST, INK, INK_SOFT, LINE, StepHead, WHO_TITLE, kindOf, type SpecialTarget, type WhoKind } from './kit';

const CARDS: { kind: WhoKind; icon: typeof User; line: string }[] = [
  { kind: 'people', icon: User, line: 'Pick people one by one.' },
  { kind: 'delegations', icon: Users, line: 'Everyone in the delegations you pick.' },
  { kind: 'answers', icon: ListChecks, line: 'Everyone who gave an answer you pick.' },
];

const WHO_CSS = `
.gv-sf-who{display:grid;grid-template-columns:1fr;gap:12px}
@media (min-width:720px){.gv-sf-who{grid-template-columns:repeat(3,minmax(0,1fr))}}
.gv-sf-who-card{display:flex;flex-direction:column;align-items:flex-start;gap:10px;text-align:left;padding:20px 18px;border-radius:16px;background:#FFFFFF;cursor:pointer;font-family:${FONT};transition:border-color 140ms ease,box-shadow 140ms ease}
.gv-sf-who-card:hover{box-shadow:0 10px 24px -16px rgba(27,56,40,0.45)}
.gv-sf-who-card:focus{outline:none}
.gv-sf-who-card:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
`;

export default function WhoStep({ selected, targets, onBack, onPick }: {
  /** The card of the fee's current choices, null when there are none yet. */
  selected: WhoKind | null;
  targets: SpecialTarget[];
  onBack: () => void;
  /** Goes to step 4 on that card; `clearOthers` drops every choice of another kind first. */
  onPick: (kind: WhoKind, clearOthers: boolean) => void;
}) {
  const [asking, setAsking] = useState<WhoKind | null>(null);

  if (asking) {
    const n = targets.filter(t => kindOf(t) !== asking).length;
    return (
      <>
        <BackRow onBack={() => setAsking(null)} step={3} />
        <StepHead
          title={`Switch to ${WHO_TITLE[asking]}?`}
          line={`The ${n} ${n === 1 ? 'choice' : 'choices'} you made will be cleared.`}
        />
        <div className="flex items-center gap-3 flex-wrap">
          <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setAsking(null)}>Keep my choices</button>
          <button type="button" className="gv-st-btn gv-st-forest" onClick={() => { setAsking(null); onPick(asking, true); }}>Switch</button>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{WHO_CSS}</style>
      <BackRow onBack={onBack} step={3} />
      <StepHead title="Who Should Get It?" line="Pick one way to choose people." />
      <div className="gv-sf-who">
        {CARDS.map(({ kind, icon: Icon, line }) => {
          const on = selected === kind;
          return (
            <button
              key={kind}
              type="button"
              aria-pressed={on}
              className="gv-sf-who-card"
              style={{ border: `1.5px solid ${on ? FOREST : LINE}` }}
              onClick={() => {
                if (targets.some(t => kindOf(t) !== kind)) setAsking(kind);
                else onPick(kind, false);
              }}
            >
              <Icon size={28} strokeWidth={1.5} aria-hidden style={{ color: INK }} />
              <span style={{ fontSize: 16, fontWeight: 800, color: INK }}>{WHO_TITLE[kind]}</span>
              <span style={{ fontSize: 13.5, lineHeight: 1.45, color: INK_SOFT }}>{line}</span>
            </button>
          );
        })}
      </div>
    </>
  );
}
