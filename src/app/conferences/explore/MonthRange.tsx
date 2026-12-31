'use client';

// The months in Explore's When (Christian, 27 Dec 2026: "from this month to this month"):
// press the first month, then the last one. One press alone is that one month.

import { useState } from 'react';
import { monthKey, monthsToRange, parseDateOnly, rangeToMonths } from './exploreFilters';

const COUNT = 18;

const CSS = `
.gx-months { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.gx-month { height: 42px; border: 0; border-radius: 11px; background: #F6F2E9; color: #1C1410; font: 600 14.5px/1 var(--font-brand), sans-serif; cursor: pointer; font-variant-numeric: tabular-nums; }
.gx-month:hover { background: #EDE6D7; }
.gx-month.is-in { background: #DCE8DC; } .gx-month.is-end { background: #1B3828; color: #FFFFFF; }
.gx-month:focus { outline: none; } .gx-month:focus-visible { outline: 3px solid #B6871F; outline-offset: 2px; }
.gx-month-y { grid-column: 1 / -1; margin: 6px 0 0; font: 800 13px/1.3 var(--font-brand), sans-serif; color: #5C5140; } .gx-month-y:first-child { margin-top: 0; }
`;

export default function MonthRange({ from, to, onChange }: {
  from: string;
  to: string;
  /** Both empty when the choice is taken back. */
  onChange: (from: string, to: string) => void;
}) {
  const chosen = rangeToMonths(from, to);
  // True after the first press: the next one closes the range.
  const [half, setHalf] = useState(false);
  const press = (k: string) => {
    if (chosen && half && k !== chosen.a) {
      const r = monthsToRange(chosen.a, k);
      setHalf(false); onChange(r.from, r.to); return;
    }
    if (chosen && chosen.a === chosen.b && chosen.a === k) { setHalf(false); onChange('', ''); return; }
    const r = monthsToRange(k, k);
    setHalf(true); onChange(r.from, r.to);
  };
  const months = Array.from({ length: COUNT }, (_, i) => monthKey(i));
  const years = [...new Set(months.map((k) => k.slice(0, 4)))];
  return (
    <div className="gx-months" role="group" aria-label="Months">
      <style>{CSS}</style>
      {years.map((y) => [
        <p key={y} className="gx-month-y">{y}</p>,
        ...months.filter((k) => k.startsWith(y)).map((k) => {
          const inside = !!chosen && k >= chosen.a && k <= chosen.b;
          const end = !!chosen && (k === chosen.a || k === chosen.b);
          const d = parseDateOnly(`${k}-01`) as Date;
          return (
            <button key={k} type="button" className={`gx-month${end ? ' is-end' : inside ? ' is-in' : ''}`} aria-pressed={inside}
              aria-label={d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} onClick={() => press(k)}>
              {d.toLocaleDateString('en-GB', { month: 'short' })}
            </button>
          );
        }),
      ])}
    </div>
  );
}
