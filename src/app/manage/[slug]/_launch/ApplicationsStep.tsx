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
.lt-apx-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px;padding:4px;border-radius:14px;background:#EDE7D8;box-shadow:var(--lt-inSm);width:max-content;max-width:100%}
.lt-apx-tab{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 13px;border-radius:10px;border:0;background:transparent;cursor:pointer;font:600 13.5px var(--font-brand),sans-serif;color:#1C1410;white-space:nowrap}
.lt-apx-tab svg{width:16px;height:16px;flex:none}
.lt-apx-tab:hover{background:rgba(250,248,243,.7)}
.lt-apx-tab[aria-selected="true"]{background:#FAF8F3;box-shadow:var(--lt-outSm),0 0 0 1.5px #1B3828;font-weight:800}
.lt-apx-tab:focus{outline:none}
.lt-apx-tab:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
@media (max-width:699px){.lt-apx-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}.lt-apx-tab{justify-content:center;padding:0 8px;font-size:13px}}
.lt-apx-panel{min-width:0}
@media (min-width:1101px){.lt-body>.lt-apx-panel{flex:1 1 0;min-height:340px;display:flex;flex-direction:column}}
@media (min-width:1101px) and (max-height:839px){.lt-body>.lt-apx-panel{min-height:290px}}
.lt-apx-word{font-weight:500;color:#6B5F52}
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
