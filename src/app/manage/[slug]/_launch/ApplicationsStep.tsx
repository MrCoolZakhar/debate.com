'use client';

/**
 * Launch track step 3: Set Up Applications.
 *
 * Delegates are set up RIGHT HERE, open from the start (owner, 17 Dec 2026:
 * "if I click edit it brings me to another page and then takes me back ...").
 * It is Settings > Applications' own role set-up, not a look-alike: the same
 * RoleSheet (settings/roleSetup.tsx) drawn inline (no pop-up, no X, no URL),
 * fed by useRoleSetup (settings/useRoleSetup.tsx), whose every rule and write
 * is the settings page's (settings/roleSetupShared.tsx): the Taking
 * applications switch, Dates, Prices in the conference currency, Preferences,
 * Questions and Final Message, in Settings' order and words, saved by
 * themselves with verified writes. A row of role tabs above switches to head
 * delegates, faculty advisors or observers, which open the same way.
 *
 * Whether the step is done is read by LaunchDashboard from the database setup
 * status, not from anything here.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { ROLE_ICON, rolePlural, windowState, type WindowState } from '@/app/manage/[slug]/settings/panelKit';
import { RoleSheet } from '@/app/manage/[slug]/settings/roleSetup';
import { useRoleSetup } from '@/app/manage/[slug]/settings/useRoleSetup';
import { useNow } from '@/lib/useNow';
import { NextStepButton } from './launchKit';
import type { LaunchData } from './launchTypes';

export const APPS_CSS = `
/* Who applies: four white buttons, the chosen one forest. */
.lt-apx-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 12px}
.lt-apx-tab{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:6px 10px;border-radius:14px;border:0;background:#fff;box-shadow:inset 0 0 0 1px rgba(28,20,16,.16),0 6px 14px -10px rgba(60,44,20,.5);cursor:pointer;font:700 15.5px/1.2 var(--font-brand),sans-serif;color:#1C1410;transition:background-color .15s}
.lt-apx-tab svg{width:18px;height:18px;flex:none}
.lt-apx-tab:hover{background:#FAF8F3}
.lt-apx-tab[aria-selected="true"]{background:#1B3828;color:#fff;box-shadow:0 8px 18px -10px rgba(16,34,24,.8)}
.lt-apx-tab[aria-selected="true"] .lt-apx-word{color:#EED98A}
.lt-apx-tab:focus{outline:none}
.lt-apx-tab:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
@media (max-width:1399px){.lt-apx-tab{font-size:14px;gap:6px;padding-inline:6px}}
@media (max-width:899px){.lt-apx-tabs{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}}
/* Each part has a colour: its button on the left and its card on the right share it. */
.lt-apx-panel{--t1:#CBE2F5;--t2:#FAE6A6;--t3:#CFE6D2;--t4:#F9D5C0;--t5:#E6D6EC}
.lt-apx-panel .gvs-inline-head{background:#fff!important;box-shadow:inset 0 0 0 1px rgba(28,20,16,.14),0 10px 20px -14px rgba(60,44,20,.5)!important}
.lt-apx-panel .gvs-part{background:#fff;box-shadow:inset 0 0 0 1px rgba(28,20,16,.12)}
.lt-apx-panel :is(#step-when,#step-price) button.rounded-xl.px-4{background:#fff!important}
.lt-apx-panel .gvs-part:hover{background:#FAF8F3}
.lt-apx-panel .gvs-part[data-part="step-when"][aria-current],.lt-apx-panel #step-when{background:var(--t1)}
.lt-apx-panel .gvs-part[data-part="step-price"][aria-current],.lt-apx-panel #step-price{background:var(--t2)}
.lt-apx-panel .gvs-part[data-part="step-prefs"][aria-current],.lt-apx-panel #step-prefs{background:var(--t3)}
.lt-apx-panel .gvs-part[data-part="step-form"][aria-current],.lt-apx-panel #step-form{background:var(--t4)}
.lt-apx-panel .gvs-part[data-part="step-after"][aria-current],.lt-apx-panel #step-after{background:var(--t5)}
.lt-apx-panel .gvs-part[aria-current="true"],.lt-apx-panel .gv-st-card.gvk-group{box-shadow:0 1px 2px rgba(60,44,20,.12),0 14px 26px -16px rgba(60,44,20,.42)}
.lt-apx-panel .gvk-group>h3{font-size:21px!important}
@media (min-width:1101px) and (min-height:840px) and (max-height:960px){.lt-apx-panel .gvs-inline-head{padding-block:10px!important}.lt-apx-panel .gvs-partnav{gap:5px}.lt-apx-panel .gvs-part{min-height:50px;padding-block:3px}.lt-apx-panel .gvs-part img{width:38px!important;height:38px!important}.lt-apx-panel .gvs-part small{margin-top:0}}
.lt-apx-panel{min-width:0}
@media (min-width:1101px){.lt-body>.lt-apx-panel{flex:1 1 0;min-height:340px;display:flex;flex-direction:column}}
@media (min-width:1101px) and (max-height:839px){.lt-body>.lt-apx-panel{min-height:290px}}
.lt-apx-word{font-weight:500;color:#5C5248}
.lt-apx-empty{font-size:14px;line-height:1.5;margin:8px 0 0}
`;

/** The roles a conference takes applications for, delegates first. */
const TAB_ROLES = ['delegate', 'head-delegate', 'faculty-advisor', 'observer'] as const;

const STATE_WORD: Record<WindowState, string> = { open: 'open', scheduled: 'opens later', closed: 'closed', off: 'off' };

function tabLabel(role: string): string {
  const p = rolePlural(role);
  return p.charAt(0).toUpperCase() + p.slice(1);
}

export function ApplicationsStep({ data, onDone, renderFooter }: {
  data: LaunchData;
  slug?: string;
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const [role, setRole] = useState<string>('delegate');
  const now = useNow();
  const { configs, loaded, sheet, confirmModal, ensureRole } = useRoleSetup(data.conference, role, data.reload);
  const [setupFailed, setSetupFailed] = useState<string | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const missing = loaded && !sheet.config;

  // A role with no row yet gets one with Settings' own defaults, then the sheet
  // draws. Nothing leaves the dashboard.
  useEffect(() => {
    if (!missing || setupFailed === role) return;
    let cancelled = false;
    void ensureRole(role).then(ok => { if (!ok && !cancelled) setSetupFailed(role); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing, role, setupFailed]);

  function onTabKey(e: KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = (i + step + TAB_ROLES.length) % TAB_ROLES.length;
    tabRefs.current[n]?.focus();
    setRole(TAB_ROLES[n]);
  }

  return (
    <>
      <div role="tablist" aria-label="Who applies" className="lt-apx-tabs">
        {TAB_ROLES.map((r, i) => {
          const Icon = ROLE_ICON[r];
          const on = r === role;
          const word = STATE_WORD[windowState(configs.find(c => c.role === r), now)];
          return (
            <button
              key={r}
              ref={(el) => { tabRefs.current[i] = el; }}
              type="button"
              role="tab"
              id={`lt-apx-tab-${r}`}
              aria-selected={on}
              aria-controls="lt-apx-panel"
              tabIndex={on ? 0 : -1}
              className="lt-apx-tab"
              onClick={() => setRole(r)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {Icon && <Icon aria-hidden strokeWidth={1.5} />}
              {tabLabel(r)}
              {loaded && (
                <>
                  <span className="sr-only">, </span><span className="lt-apx-word">{word}</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      <div id="lt-apx-panel" className="lt-apx-panel" role="tabpanel" aria-labelledby={`lt-apx-tab-${role}`}>
        {missing && setupFailed === role ? (
          <p className="lt-apx-empty lt-soft">
            We could not set up {tabLabel(role).toLowerCase()} just now.{' '}
            <button type="button" className="lt-link" onClick={() => setSetupFailed(null)}>Try again</button>
          </p>
        ) : (
          <RoleSheet key={role} {...sheet} />
        )}
      </div>
      {confirmModal}

      {renderFooter(<NextStepButton onClick={onDone} />)}
    </>
  );
}
