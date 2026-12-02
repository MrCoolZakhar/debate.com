'use client';

// The small filter tabs of Manage account (prompt 16): Activity's Everything /
// Added / Spent / Gifts, Gifts for You's Available / Used / All, Gifts You
// Sent's All / Not opened / Opened / Came back. A radio group: one is picked,
// the arrows move between them.

import { OUTFIT, T } from '../accountUi';
import { FOREST, INK_SOFT } from '../accountShell';

export interface ManageTab<K extends string> { key: K; label: string; count?: number }

const CSS = `
.gv-mtabs{display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;border-radius:14px;background:rgba(27,56,40,0.06);box-shadow:inset 0 1px 2px rgba(27,56,40,0.08)}
.gv-mtab{display:inline-flex;align-items:center;gap:6px;min-height:40px;padding:0 14px;border-radius:10px;border:none;background:transparent;cursor:pointer;font-family:${OUTFIT};font-size:${T.body}px;font-weight:600;color:${INK_SOFT};transition:background-color 150ms ease-out,color 150ms ease-out}
.gv-mtab:hover{color:${FOREST}}
.gv-mtab[aria-checked="true"]{background:linear-gradient(180deg,#FFFFFF,#F7F3EA);color:${FOREST};font-weight:800;box-shadow:inset 0 1px 0 #FFFFFF,0 0 0 1px rgba(27,56,40,0.10),0 4px 10px -4px rgba(27,56,40,0.28)}
.gv-mtab:focus{outline:none}
.gv-mtab:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-mtab b{font-weight:800;font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.gv-mtab{transition:none}}
`;

export function ManageTabs<K extends string>({ tabs, value, onChange, label }: {
  tabs: ManageTab<K>[];
  value: K;
  onChange: (k: K) => void;
  label: string;
}) {
  return (
    <div className="gv-mtabs" role="radiogroup" aria-label={label}>
      <style>{CSS}</style>
      {tabs.map((t, i) => (
        <button
          key={t.key}
          type="button"
          role="radio"
          aria-checked={value === t.key}
          tabIndex={value === t.key ? 0 : -1}
          className="gv-mtab"
          data-tab={t.key}
          onClick={() => onChange(t.key)}
          onKeyDown={(e) => {
            const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            const next = tabs[(i + d + tabs.length) % tabs.length];
            onChange(next.key);
            e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-tab="${next.key}"]`)?.focus();
          }}
        >
          {t.label}
          {t.count !== undefined && <b>{t.count}</b>}
        </button>
      ))}
    </div>
  );
}
