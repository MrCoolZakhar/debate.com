'use client';

/**
 * Launch track step 3: Set Up Applications.
 *
 * Not a form of its own any more (owner, 17 Dec 2026: "if we have a flow for
 * something already, then have that flow for the same thing"). The set-up of a
 * role is one thing in Gavelling, the role sheet in Settings > Applications
 * (settings/roleSetup.tsx: dates, price, questions, final message, taking
 * applications on or off). This step says where applications stand and opens
 * that sheet; closing it there returns here (?from=launch, settings/page.tsx).
 * Every price, currency and date is therefore written by Settings' own code.
 *
 * Whether the step is done is read by LaunchDashboard from the database setup
 * status, not from anything here.
 */

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { ClipboardList } from 'lucide-react';
import { closedByDate, rolePlural, shortDate, windowState, ROLE_ICON } from '@/app/manage/[slug]/settings/panelKit';
import { currentStageAmount, priceDate } from '@/lib/publicFees';
import { formatFee } from '@/lib/utils';
import { GoButton, NextStepButton } from './launchKit';
import type { LaunchData, LaunchRole } from './launchTypes';

export const APPS_CSS = `
.lt-apx{max-width:720px}
.lt-apx-line{display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45;margin:0 0 14px;font-weight:500}
.lt-apx-line svg{width:18px;height:18px;flex:none;margin-top:1px;color:#1B3828}
.lt-apx-line b{font-weight:800}
.lt-apx-rows{display:flex;flex-direction:column;gap:8px;margin:0;padding:0;list-style:none}
.lt-apx-row{display:flex;align-items:center;gap:12px;padding:11px 14px;border-radius:14px;background:#FAF8F3;box-shadow:var(--lt-outSm),0 0 0 1px rgba(27,56,40,.08)}
.lt-apx-row[data-on="true"]{box-shadow:var(--lt-outSm),0 0 0 1.5px rgba(27,56,40,.3)}
.lt-apx-row>svg{width:20px;height:20px;flex:none;color:#1B3828}
.lt-apx-main{flex:1;min-width:0}
.lt-apx-main>b{display:block;font-size:14px;font-weight:800;overflow-wrap:anywhere}
.lt-apx-main>span{display:block;font-size:12.5px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
`;

const TONE = { open: '#2A5A3C', closed: '#8B2020', muted: 'var(--lt-soft)' } as const;

const ROLES: { role: string; always: boolean }[] = [
  { role: 'delegate', always: true },
  { role: 'faculty-advisor', always: true },
  { role: 'observer', always: true },
  { role: 'chair', always: false },
];

function priceWord(cfg: LaunchRole, currency: string, now: number): string {
  const { amount } = currentStageAmount(cfg, priceDate(cfg, new Date(now)));
  return amount > 0 ? formatFee(amount, currency || cfg.fee_currency || '') : 'Free';
}

/** The role's window in words, the way Settings' list says it. */
function stateOf(cfg: LaunchRole | undefined, now: number): { text: string; tone: keyof typeof TONE; priced: boolean } {
  if (!cfg) return { text: 'Not taking applications', tone: 'muted', priced: false };
  const st = windowState(cfg, now);
  if (st === 'off') {
    return closedByDate(cfg, now)
      ? { text: `closed ${shortDate(cfg.applications_close_at, now)}`, tone: 'closed', priced: true }
      : { text: 'Not taking applications', tone: 'muted', priced: false };
  }
  if (st === 'scheduled') return { text: `opens ${shortDate(cfg.applications_open_at, now)}`, tone: 'muted', priced: true };
  if (st === 'closed') return { text: `closed ${shortDate(cfg.applications_close_at, now)}`, tone: 'closed', priced: true };
  return { text: cfg.applications_close_at ? `open until ${shortDate(cfg.applications_close_at, now)}` : 'open, no closing date', tone: 'open', priced: true };
}

export function ApplicationsStep({ data, slug, onDone, renderFooter }: {
  data: LaunchData;
  slug: string;
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const currency = data.conference.fee_currency || '';
  const cfgOf = (role: string) => data.roles.find(r => r.role === role);

  const delegate = cfgOf('delegate');
  const dState = stateOf(delegate, now);
  const delegateOn = !!delegate?.is_enabled;
  const sheetHref = (role: string) => `/manage/${slug}/settings?tab=applications&role=${role}&from=launch`;
  const open = (role: string) => router.push(sheetHref(role));

  const line: ReactNode = !delegate || !delegateOn
    ? (dState.tone === 'closed'
      ? <>Delegate applications <b>{dState.text}</b>. Move the closing date to open them again.</>
      : <>Delegates cannot apply yet. Set the dates, the price and your questions, then switch applications on.</>)
    : <>Delegate applications are <b>{dState.text}</b>, <b>{priceWord(delegate, currency, now)}</b> per delegate.</>;

  const rows = ROLES.filter(r => r.always || cfgOf(r.role)?.is_enabled);

  return (
    <>
      <div className="lt-apx">
        <p className="lt-apx-line"><ClipboardList aria-hidden strokeWidth={1.5} /><span>{line}</span></p>
        <ul className="lt-apx-rows">
          {rows.map(({ role }) => {
            const cfg = cfgOf(role);
            const st = stateOf(cfg, now);
            const Icon = ROLE_ICON[role];
            const plural = rolePlural(role);
            const label = plural.charAt(0).toUpperCase() + plural.slice(1);
            return (
              <li key={role} className="lt-apx-row" data-on={cfg?.is_enabled ? 'true' : undefined}>
                {Icon && <Icon aria-hidden strokeWidth={1.5} />}
                <div className="lt-apx-main">
                  <b>{label}</b>
                  <span style={{ color: TONE[st.tone] }}>
                    {cfg && st.priced && <><b style={{ display: 'inline', color: '#1C1410', fontWeight: 800 }}>{priceWord(cfg, currency, now)}</b>{' · '}</>}
                    {st.text}
                  </span>
                </div>
                <button type="button" className="lt-link" onClick={() => open(role)} aria-label={`Edit ${plural}`}>Edit</button>
              </li>
            );
          })}
        </ul>
        <div style={{ marginTop: 16 }}>
          <GoButton onClick={() => open('delegate')}><ClipboardList aria-hidden strokeWidth={1.8} />{delegateOn ? 'Edit delegate applications' : 'Set up delegate applications'}</GoButton>
        </div>
      </div>
      {renderFooter(
        <NextStepButton onClick={onDone} />,
        delegateOn ? null : <button type="button" className="lt-link" onClick={onDone}>Do this later</button>,
      )}
    </>
  );
}
