'use client';

/**
 * Launch track step 3: Set Up Applications (Option C, Peter, 4 Dec 2026).
 *
 * Left: who can apply (a switch per role, a flat fee where the role has no
 * dated prices). Right: when applications open and close, and the delegate
 * form's questions. One verified write per changed role, run through the same
 * timeline rules as Settings (src/lib/roleTimeline.ts). Setting up counts even
 * when applications open on a later date.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Clock } from 'lucide-react';
import { DatePicker } from '@/components/DatePicker';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError, constraintMessage } from '@/lib/friendlyError';
import { normaliseRoleTimeline } from '@/lib/roleTimeline';
import { dayInZone, endOfDayIso, startOfDayIso } from '@/lib/applicationWindow';
import { normalizeBlocks, questionsOf } from '@/lib/customQuestions';
import { ROLE_ORDER } from '@/app/manage/[slug]/settings/applicationsUi';
import { useConferenceTimezone } from '@/app/manage/[slug]/settings/timelineUi';
import { GoButton, fmtDayShort } from './launchKit';
import type { LaunchData, LaunchRole } from './launchTypes';

const SCOPE = 'launch-applications';

const LIST: { role: string; label: string }[] = [
  { role: 'delegate', label: 'Delegates' },
  { role: 'faculty-advisor', label: 'Faculty advisors' },
  { role: 'observer', label: 'Observers' },
  { role: 'chair', label: 'Chairs' },
];

export const APPS_CSS = `
.lt-ap2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}
@media (max-width:820px){.lt-ap2{grid-template-columns:minmax(0,1fr)}}
.lt-tgl{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 13px;margin-bottom:8px;border-radius:12px;background:#FAF8F3;box-shadow:0 0 0 1px rgba(27,56,40,.1);font-size:13.5px;font-weight:600}
.lt-tgl small{display:block;font-weight:500;color:var(--lt-soft);font-size:12px}
.lt-tgl .lt-tr{display:flex;align-items:center;gap:12px;flex:none}
.lt-fee{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--lt-soft)}
.lt-fee input{width:74px;height:32px;border-radius:9px;border:0;background:#FAF8F3;box-shadow:0 0 0 1px rgba(27,56,40,.14);padding:0 9px;font:600 13px var(--font-brand),sans-serif;color:#1C1410;text-align:right}
.lt-fee input:focus{outline:none;box-shadow:0 0 0 2px #1B3828}
.lt-sw{width:42px;height:24px;border-radius:99px;border:0;padding:0;position:relative;cursor:pointer;background:#E2DACA;box-shadow:inset 1px 1px 3px color-mix(in srgb,#1B3828 20%,transparent);transition:background .15s;flex:none}
.lt-sw::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#FAF8F3;box-shadow:0 1px 3px rgba(27,56,40,.3);transition:transform .18s var(--lt-ease)}
.lt-sw[aria-checked="true"]{background:#1B3828}
.lt-sw[aria-checked="true"]::after{transform:translateX(18px);background:#EED98A}
.lt-sw:focus{outline:none}
.lt-sw:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-qchips{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.lt-qchips span,.lt-qchips a{min-height:30px;padding:4px 11px;border-radius:9px;background:#FAF8F3;box-shadow:0 0 0 1px rgba(27,56,40,.12);display:flex;align-items:center;font-size:12px;font-weight:600;overflow-wrap:anywhere}
.lt-qchips a{background:transparent;box-shadow:none;border:1.5px dashed rgba(27,56,40,.35);color:#1B3828;text-decoration:none}
.lt-qchips a:focus{outline:none}
.lt-qchips a:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
`;

type RoleRow = Pick<LaunchRole, 'role' | 'is_enabled' | 'fee_amount' | 'fee_phases' | 'applications_open_at' | 'applications_close_at'>;

function hasDatedPhases(r: { fee_phases?: LaunchRole['fee_phases'] } | undefined): boolean {
  return (r?.fee_phases ?? []).some(p => !!p && !!p.start_date && !!p.end_date);
}

function feeText(n: number | null | undefined): string {
  const v = Number(n) || 0;
  return v > 0 ? String(v) : '';
}

function parseFee(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (t === '') return 0;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

export function ApplicationsStep({ data, slug, onDone, renderFooter }: {
  data: LaunchData;
  slug: string;
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const conf = data.conference;
  const tz = useConferenceTimezone(conf.id);
  const settingsHref = `/manage/${slug}/settings?tab=applications`;
  const currency = conf.fee_currency || '';
  const confEnd = conf.dates_tbd ? '' : (conf.end_date ?? '');

  const [on, setOn] = useState<Record<string, boolean>>({});
  const [fee, setFee] = useState<Record<string, string>>({});
  const [openMode, setOpenMode] = useState<'now' | 'date'>('now');
  const [openDay, setOpenDay] = useState('');
  const [closeDay, setCloseDay] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);

  // Seed from what is stored; re-seed when the stored rows (or the zone)
  // change, never over something the organiser already touched.
  const sig = useMemo(() => JSON.stringify([data.roles.map(r => [r.role, r.is_enabled, r.fee_amount, r.applications_open_at, r.applications_close_at]), tz]), [data.roles, tz]);
  useEffect(() => {
    if (dirty.current) return;
    const rows = data.roles;
    const nextOn: Record<string, boolean> = {};
    const nextFee: Record<string, string> = {};
    for (const { role } of LIST) {
      const r = rows.find(x => x.role === role);
      nextOn[role] = r ? r.is_enabled : (role === 'delegate' || role === 'chair');
      nextFee[role] = feeText(r?.fee_amount);
    }
    const ref = rows.find(r => r.role === 'delegate') ?? rows.find(r => r.is_enabled && r.role !== 'chair') ?? rows[0];
    setOn(nextOn);
    setFee(nextFee);
    setOpenMode(ref?.applications_open_at ? 'date' : 'now');
    setOpenDay(ref?.applications_open_at ? dayInZone(ref.applications_open_at, tz) : '');
    setCloseDay(ref?.applications_close_at ? dayInZone(ref.applications_close_at, tz) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const questions = useMemo(() => {
    const cfg = data.roles.find(r => r.role === 'delegate');
    return questionsOf(normalizeBlocks(cfg?.custom_questions)).map(q => q.label.trim()).filter(Boolean);
  }, [data.roles]);

  function touch() { dirty.current = true; }

  async function save() {
    if (busy) return;
    if (!LIST.some(x => x.role !== 'chair' && on[x.role])) { notifyErr('Switch on at least one role', SCOPE); return; }
    if (openMode === 'date' && !openDay) { notifyErr('Pick the day applications open', SCOPE); return; }
    const fees: Record<string, number> = {};
    for (const { role } of LIST) {
      if (role === 'chair') continue;
      const v = parseFee(fee[role] ?? '');
      if (v === null) { notifyErr('Fees must be a number, or empty for free', SCOPE); return; }
      fees[role] = v;
    }
    setBusy(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has ended. Sign in again to continue.', SCOPE); return; }

      // A conference with no role rows gets the same defaults as Settings.
      let rows: RoleRow[] = data.roles;
      if (rows.length === 0) {
        const defaults = ROLE_ORDER.map(role => ({
          conference_id: conf.id,
          role,
          is_enabled: role === 'delegate' || role === 'chair',
          fee_amount: 0,
          fee_currency: conf.fee_currency,
          auto_accept: false,
          payment_timing: 'anytime' as const,
          hide_dashboard_until_paid: false,
          custom_questions: [],
        }));
        const ins = await client.from('application_role_configs').insert(defaults).select('id');
        if (ins.error || !ins.data || ins.data.length === 0) { notifyErr(friendlyError(ins.error, "Couldn't set up applications. Please try again."), SCOPE); return; }
        const read = await client.from('application_role_configs')
          .select('role, is_enabled, fee_amount, fee_phases, applications_open_at, applications_close_at')
          .eq('conference_id', conf.id);
        if (read.error || !read.data || read.data.length === 0) { notifyErr(friendlyError(read.error, "Couldn't set up applications. Please try again."), SCOPE); return; }
        rows = read.data as RoleRow[];
      }

      const wantOpen = openMode === 'date' && openDay ? startOfDayIso(openDay, tz) : null;
      const wantClose = closeDay ? endOfDayIso(closeDay, tz) : null;
      const ctx = { timeZone: tz, conferenceEnd: confEnd || null };

      const plan: { role: string; updates: Record<string, unknown> }[] = [];
      for (const { role } of LIST) {
        const cur = rows.find(r => r.role === role);
        if (!cur) continue;
        const wasOn = cur.is_enabled;
        const nowOn = !!on[role];
        const updates: Record<string, unknown> = {};
        if (nowOn !== wasOn) updates.is_enabled = nowOn;
        const phased = hasDatedPhases(cur);
        if (role !== 'chair' && !phased && (Number(cur.fee_amount) || 0) !== fees[role]) updates.fee_amount = fees[role];
        // The window applies to every role switched on; chairs keep theirs
        // unless they were off before. Dated prices ARE their own window.
        const takesWindow = nowOn && !phased && (role !== 'chair' || !wasOn);
        if (takesWindow) {
          const res = normaliseRoleTimeline(
            { applications_open_at: wantOpen, applications_close_at: wantClose, fee_phases: cur.fee_phases },
            { phases: false, open: true, close: true },
            ctx,
          );
          if (!res.ok) { notifyErr(constraintMessage(res.rule) ?? "These dates don't fit together, so they were not saved.", SCOPE); return; }
          if (res.applications_open_at !== cur.applications_open_at) updates.applications_open_at = res.applications_open_at;
          if (res.applications_close_at !== cur.applications_close_at) updates.applications_close_at = res.applications_close_at;
        }
        if (Object.keys(updates).length > 0) plan.push({ role, updates });
      }

      for (const step of plan) {
        const { data: done, error } = await client
          .from('application_role_configs')
          .update(step.updates)
          .eq('conference_id', conf.id)
          .eq('role', step.role)
          .select('id');
        if (error || !done || done.length === 0) {
          notifyErr(error ? friendlyError(error, "Couldn't save applications. Please try again.") : "Couldn't save, that role wasn't found.", SCOPE);
          data.reload();
          return;
        }
      }
      dirty.current = false;
      notifyOk('Applications are set up', SCOPE);
      data.reload();
      onDone();
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't save applications. Please try again."), SCOPE);
    } finally {
      setBusy(false);
    }
  }

  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const closeMin = openMode === 'date' && openDay && openDay > todayIso ? openDay : todayIso;

  return (
    <>
      <div className="lt-ap2">
        <div>
          <span className="lt-lab">Who can apply</span>
          {LIST.map(({ role, label }) => {
            const cfg = data.roles.find(r => r.role === role);
            const phased = hasDatedPhases(cfg);
            const checked = !!on[role];
            return (
              <div key={role} className="lt-tgl">
                <span>{label}</span>
                <span className="lt-tr">
                  {role === 'chair' ? (
                    <span className="lt-soft" style={{ fontSize: 12.5, fontWeight: 600 }}>Free, reviewed in Team</span>
                  ) : phased ? (
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                      <span className="lt-soft">Dated prices </span>
                      <Link href={settingsHref} className="lt-link">Edit in Settings</Link>
                    </span>
                  ) : (
                    <label className="lt-fee">
                      <input
                        type="number" inputMode="decimal" min={0} step="any"
                        value={fee[role] ?? ''} placeholder="Free"
                        aria-label={`${label} fee`}
                        onChange={e => { touch(); setFee(f => ({ ...f, [role]: e.target.value })); }}
                      />
                      {currency}
                    </label>
                  )}
                  <button
                    type="button" role="switch" aria-checked={checked} aria-label={label}
                    className="lt-sw"
                    onClick={() => { touch(); setOn(o => ({ ...o, [role]: !o[role] })); }}
                  />
                </span>
              </div>
            );
          })}
        </div>

        <div>
          <span className="lt-lab">When applications open</span>
          <div className="lt-chips" style={{ marginBottom: 10 }}>
            <button type="button" className="lt-chip" aria-pressed={openMode === 'now'} onClick={() => { touch(); setOpenMode('now'); }}>Now</button>
            <button type="button" className="lt-chip" aria-pressed={openMode === 'date'} onClick={() => { touch(); setOpenMode('date'); }}>On a date</button>
          </div>
          {openMode === 'date' && (
            <div style={{ marginBottom: 12, maxWidth: 260 }}>
              <DatePicker value={openDay} min={todayIso} max={confEnd || undefined} placeholder="Opening day" onChange={v => { touch(); setOpenDay(v); }} />
            </div>
          )}

          <span className="lt-lab" style={{ marginTop: 4 }}>Applications close</span>
          <div style={{ maxWidth: 260 }}>
            <DatePicker value={closeDay} min={closeMin} max={confEnd || undefined} placeholder="Closing day" clearable onChange={v => { touch(); setCloseDay(v); }} />
          </div>
          {closeDay && (
            <div className="lt-untl"><Clock aria-hidden strokeWidth={1.5} />Your page shows &quot;Open until {fmtDayShort(closeDay)}&quot;</div>
          )}

          <span className="lt-lab" style={{ marginTop: closeDay ? 0 : 14 }}>Questions</span>
          <div className="lt-soft" style={{ fontSize: 12.5 }}>Name, nationality and date of birth are always asked.</div>
          <div className="lt-qchips">
            {questions.slice(0, 5).map((q, i) => <span key={`${i}-${q}`}>{q}</span>)}
            <Link href={settingsHref}>+ Add a question</Link>
          </div>
        </div>
      </div>
      {renderFooter(
        <GoButton onClick={save} disabled={busy} aria-disabled={busy}><Check aria-hidden strokeWidth={1.8} />Save applications</GoButton>,
        <Link href={settingsHref} className="lt-link">Fees, questions and more in Settings</Link>,
      )}
    </>
  );
}
