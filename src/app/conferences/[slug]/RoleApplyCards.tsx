'use client';

/**
 * "Apply as" on the public conference page (Peter's pick, 23 Dec 2026): pick who you are, see
 * the price beside it, then press one big button that says what it does.
 *
 * Presentation only: the caller decides which roles show, whether each is open, the price
 * (publicFees) and what the press does. A role that is not open stays in the list and says why;
 * it cannot be picked. With nothing open there is no button. The first open role is picked for you.
 */

import { useState } from 'react';
import { UserRound, Users, Eye, GraduationCap, Gavel, Newspaper, Siren, IdCard, type LucideIcon } from 'lucide-react';
import { roleWithArticle } from '@/lib/roleCombos';

const FONT = 'var(--font-brand), sans-serif';

const ROLE_GLYPH: Record<string, LucideIcon> = {
  delegate: UserRound,
  'head-delegate': Users,
  'faculty-advisor': GraduationCap,
  observer: Eye,
  chair: Gavel,
  press: Newspaper,
  crisis: Siren,
  staff: IdCard,
  secretariat: IdCard,
};

/** Delegate, Head Delegate, Faculty Advisor, Observer first; every other role after them in the
 *  order given. */
const ROLE_ORDER: Record<string, number> = { delegate: 0, 'head-delegate': 1, 'faculty-advisor': 2, observer: 3 };

export function orderRoleTiles<T extends { role: string }>(tiles: T[]): T[] {
  const rank = (r: string) => ROLE_ORDER[r] ?? Object.keys(ROLE_ORDER).length;
  // Array.prototype.sort is stable, so the rest keep their order.
  return [...tiles].sort((a, b) => rank(a.role) - rank(b.role));
}

export type RoleTileState = 'open' | 'opens-soon' | 'closed';

export interface RoleTile {
  role: string;
  label: string;
  state: RoleTileState;
  /** Price of the current (or opening) fee stage, already formatted. */
  price: string;
  /** "Opens 12 Nov" for an upcoming role. */
  opensLabel?: string | null;
  /** "Open until 1 April" for an open role with a closing date. */
  closesLabel?: string | null;
  /** One line under the name (a link on the conference's own website). */
  note?: string | null;
}

const CSS = `
.gv-as{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;border:0;min-width:0}
.gv-as-row{position:relative;display:flex;align-items:center;gap:13px;width:100%;box-sizing:border-box;min-height:54px;padding:8px 16px 8px 15px;border:0;border-radius:14px;background:#F5F0E5;color:#1C1410;font-family:${FONT};text-align:left;cursor:pointer;transition:background-color 160ms ease,color 160ms ease}
.gv-as-row:hover{background:#EFE8D8}
.gv-as-row[data-on="true"]{background:var(--gv-main);color:var(--gv-on-main)}
.gv-as-row[data-open="false"]{cursor:default;background:#F8F5EE;color:#5F554A}
.gv-as-row input{position:absolute;opacity:0;pointer-events:none}
.gv-as-row:focus-within:has(input:focus-visible){outline:2px solid #1C1410;outline-offset:2px}
.gv-as-name{flex:1;min-width:0;font-size:16px;font-weight:700;line-height:1.2;overflow-wrap:anywhere}
.gv-as-when{display:block;margin-top:2px;font-size:13px;font-weight:500}
.gv-as-price{flex:none;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
.gv-as-go{display:flex;align-items:center;justify-content:center;width:100%;min-height:58px;margin-top:6px;padding:8px 18px;border:0;border-radius:16px;background:var(--gv-accent-light);color:#1C1410;font-family:${FONT};font-size:18px;font-weight:700;line-height:1.2;text-wrap:balance;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(60,44,10,.18),0 1px 2px rgba(60,44,10,.25),0 12px 22px -12px color-mix(in srgb,var(--gv-accent) 70%,transparent);transition:transform 150ms ease,filter 150ms ease}
.gv-as-go:hover{filter:brightness(1.04)}.gv-as-go:active{transform:scale(.97)}
.gv-as-go:focus{outline:none}.gv-as-go:focus-visible{outline:2px solid #1C1410;outline-offset:3px}
.gv-as-until{margin:20px 0 4px;text-align:center;font-family:${FONT};font-size:15px;font-weight:600;color:#1C1410}
@media (prefers-reduced-motion:reduce){.gv-as-row,.gv-as-go{transition:none}.gv-as-go:active{transform:none}}
`;

/** "Pakistani Delegates" -> "Apply as a Pakistani delegate", for a conference that names its own links. */
export function applyAsLabel(name: string): string {
  const w = name.trim().split(/\s+/).map((x) => (/^(international|local|national|private|school|university|regular|junior|senior|independent|outstation|foreign|head|faculty|delegates?|advisors?|observers?)$/i.test(x) ? x.toLowerCase() : x));
  const last = w.length - 1;
  w[last] = w[last].replace(/^(delegate|advisor|observer)s$/, '$1');
  const words = w.join(' ');
  return `Apply as ${/^(uni|eu|one)/i.test(words) || !/^[aeiou]/i.test(words) ? 'a' : 'an'} ${words}`;
}

export function RoleApplyCards({ tiles: given, onPick, name = 'gv-apply-as', goLabel }: {
  tiles: RoleTile[];
  onPick: (role: string) => void;
  /** The radio group's name, when two lists can be on one page. */
  name?: string;
  /** The button's words for a role, when it is not "Apply as a delegate". */
  goLabel?: (t: RoleTile) => string;
}) {
  const tiles = orderRoleTiles(given);
  const open = tiles.filter(t => t.state === 'open');
  const [picked, setPicked] = useState<string | null>(null);
  const on = open.find(t => t.role === picked) ?? open[0] ?? null;
  return (
    <div>
      <style>{CSS}</style>
      <fieldset className="gv-as" aria-label="Apply as">
        {tiles.map(t => {
          const isOpen = t.state === 'open';
          const isOn = on?.role === t.role;
          const Icon = ROLE_GLYPH[t.role.split(':')[0]] ?? UserRound;
          return (
            <label key={t.role} className="gv-as-row" data-on={isOn} data-open={isOpen}>
              <input type="radio" name={name} value={t.role} checked={isOn} disabled={!isOpen} onChange={() => setPicked(t.role)} />
              <Icon size={24} strokeWidth={1.9} aria-hidden style={{ flex: 'none', color: isOn ? 'var(--gv-accent-light)' : isOpen ? 'var(--gv-main)' : 'currentColor' }} />
              <span className="gv-as-name">
                {t.label}
                {isOpen && t.note && <span className="gv-as-when">{t.note}</span>}
                {!isOpen && <span className="gv-as-when">{t.state === 'opens-soon' ? (t.opensLabel ?? 'Not yet open') : 'Applications closed'}</span>}
              </span>
              {t.state !== 'closed' && <span className="gv-as-price">{t.price}</span>}
            </label>
          );
        })}
        {on && (
          <button type="button" className="gv-as-go" onClick={() => onPick(on.role)}>
            {goLabel?.(on) ?? `Apply as ${roleWithArticle(on.role)}`}
          </button>
        )}
      </fieldset>
      {on?.closesLabel && <p className="gv-as-until">{on.closesLabel}</p>}
    </div>
  );
}
