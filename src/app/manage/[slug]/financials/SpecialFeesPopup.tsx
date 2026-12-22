'use client';

// ── Special fees (GMC, owner 9 Nov 2026; one question per step, prompt 4, 30 Nov 2026) ──
//
// A different registration fee for chosen people, with no shareable code:
// picked people, whole delegations, or everyone who gave one answer on the
// role's form. Never shown anywhere public: only the person's invoice on /pay
// changes. The rules are live in the database (special_fees_list,
// special_fee_preview, special_fee_save, special_fee_remove,
// special_fee_answer_groups): someone who matches later gets the fee by
// themselves; only unpaid, unlocked invoices are re-priced; several matching
// fees, the lowest wins.
//
// ONE pop-up. The list, then four steps (role, name and fee, who, the
// specifics), each its own question as a heading, replacing the content with
// a back button. Remove, the Head Delegate offer and "Add a question" also
// replace the content; nothing opens on top (CLAUDE.md).
// The pieces live in ./specialFees/.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { DatePicker } from '@/components/DatePicker';
import { activePhaseFee, roundMoney, type FeePhase } from '@/lib/finance';
import type { Conference } from '@/app/manage/[slug]/layout';
import { PurchaseShell, PURCHASE_CSS } from '@/components/purchase/purchaseKit';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import { notifyOk } from '@/lib/appNotify';
import { normalizeBlocks, questionsOf } from '@/lib/customQuestions';
import { STORE_CSS } from '../store/storeKit';
import { addDays, fmtDay, isoDay } from '../store/storeApi';
import { DASH_CSS, READ_ONLY_LINE } from './dashboardKit';
import { formatMoney, ROLE_ORDER_FULL, roleLabelFull } from './shared';
import {
  BackRow, DANGER, FieldErr, FONT, FOREST, INK, INK_SOFT, LEVEL_WORD, LINE, StepHead,
  countWord, dangerOutline, inputStyle, kindOf, labelStyle, stripLabel, targetKey,
  type AnswerGroups, type Person, type Reach, type Society, type SpecialTarget, type WhoKind,
} from './specialFees/kit';
import WhoStep from './specialFees/WhoStep';
import AnswersStep from './specialFees/AnswersStep';
import AddQuestion from './specialFees/AddQuestion';
import PickStep from './specialFees/PickStep';

export type { SpecialTarget } from './specialFees/kit';

export interface SpecialFee {
  id: string; role: string; name: string; amount: number; updated_at: string;
  targets: (SpecialTarget & { label?: string | null })[];
  reach: { matched: number; already_paid: number; locked: number };
  /** 1, or 2 for a fee paid in two parts (special_fees_list; set only by the chat, never sent back). */
  instalments?: number;
  /** Price changes by date (prompt 120), and the price that applies today. */
  phases?: FeePhase[] | null;
  price_today?: number;
}

export async function readSpecialFees(conferenceId: string): Promise<{ ok: true; currency: string; fees: SpecialFee[] } | { ok: false; error: string }> {
  const fallback = 'Special fees could not be read. Try again in a moment.';
  try {
    const c = await getFreshAuthedClient();
    if (!c) return { ok: false, error: fallback };
    const { data, error } = await c.rpc('special_fees_list', { p_conference_id: conferenceId });
    if (error) return { ok: false, error: friendlyError(error, fallback) };
    const d = (data ?? {}) as { ok?: boolean; currency?: string; fees?: SpecialFee[]; error?: string };
    if (d.ok !== true) return { ok: false, error: plainOrFallback(d.error, fallback) };
    return { ok: true, currency: d.currency ?? 'USD', fees: d.fees ?? [] };
  } catch (e) {
    return { ok: false, error: friendlyError(e, fallback) };
  }
}

type Step = 'list' | 'role' | 'fee' | 'who' | 'pick' | 'addq' | 'remove' | 'offer';
/** A price change while it is edited: the price stays as typed, so an empty one is not a 0. */
interface PhaseRow { label: string; start_date: string; end_date: string; amount: string }
interface Draft { id: string | null; role: string; name: string; amount: string; targets: SpecialTarget[]; phases: PhaseRow[] }
interface RoleRow { role: string; is_enabled: boolean; fee_amount: number | null; fee_currency: string | null; fee_phases: FeePhase[] | null; custom_questions: unknown; preference_mode: string | null }

/** The roles people pay for (prompt 12): chair, secretariat and staff are never offered. */
const PAID_ROLES = ['delegate', 'head-delegate', 'faculty-advisor', 'observer'];
/** No fee and no fee phases: the role's price is not set up yet. */
const priceSetUp = (r: RoleRow) => Number(r.fee_amount ?? 0) > 0 || (Array.isArray(r.fee_phases) && r.fee_phases.length > 0);

const SAVE_FALLBACK = 'The special fee could not be saved. Try again.';

const MAX_PHASES = 10; // special_fee_save's own limit
const byStart = <T extends { start_date: string }>(rows: T[]): T[] => [...rows].sort((a, b) => a.start_date.localeCompare(b.start_date));

/** The first problem in the price changes, or null: the same rules as special_fee_save. */
function phasesProblem(rows: PhaseRow[]): string | null {
  if (rows.some(p => !p.start_date || !p.end_date || !p.amount.trim() || !Number.isFinite(Number(p.amount)))) {
    return 'Give every price change both dates and a price.';
  }
  if (rows.some(p => Number(p.amount) < 0)) return 'Give every price change a price of 0 or more.';
  if (rows.some(p => p.start_date > p.end_date)) return 'A price change ends before it starts.';
  const sorted = byStart(rows);
  if (sorted.some((p, i) => i > 0 && p.start_date <= sorted[i - 1].end_date)) return 'Two price changes overlap. Make them follow each other.';
  return null;
}

/** What special_fee_save is sent. ALWAYS sent: a save without p_phases wipes the ones the fee has. */
const phasesToSave = (rows: PhaseRow[]): FeePhase[] => byStart(rows)
  .map(p => ({ label: p.label.trim(), start_date: p.start_date, end_date: p.end_date, amount: roundMoney(Number(p.amount)) }));

/** The fee's price: today's when it changes by date, else its one price. */
const priceText = (f: SpecialFee, currency: string) => (f.phases?.length
  ? `${formatMoney(f.price_today ?? f.amount, currency)} today` : formatMoney(f.amount, currency));

/** One plain line per price change, under the price. */
function PhaseLines({ fee, currency }: { fee: SpecialFee; currency: string }) {
  if (!fee.phases?.length) return null;
  return byStart(fee.phases).map((p, i) => (
    <p key={i} className="[overflow-wrap:anywhere]" style={{ margin: '2px 0 0', fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>
      {p.label || 'From'} {fmtDay(p.start_date)} to {fmtDay(p.end_date)}: {formatMoney(p.amount, currency)}
    </p>
  ));
}

export default function SpecialFeesPopup({ conference, readOnly, onClose, startEditFeeId, onChanged }: {
  conference: Conference; readOnly: boolean; onClose: () => void;
  /** Called after every landed save or removal, so the card behind updates while this stays open (prompt 91). */
  onChanged?: () => void;
  /** Things to do's "Move to a new question" (prompt 63): opens this fee's edit with its broken rules left out. */
  startEditFeeId?: string;
}) {
  const [fees, setFees] = useState<SpecialFee[] | null>(null);
  const [currency, setCurrency] = useState<string>(conference.fee_currency ?? 'USD');
  const [loadErr, setLoadErr] = useState('');
  const [step, setStep] = useState<Step>('list');
  const [draft, setDraft] = useState<Draft>({ id: null, role: '', name: '', amount: '', targets: [], phases: [] });
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [societies, setSocieties] = useState<Society[] | null>(null);
  const [whoKind, setWhoKind] = useState<WhoKind | null>(null);
  const [query, setQuery] = useState('');
  const [openQ, setOpenQ] = useState<string | null>(null);
  const [reach, setReach] = useState<Reach | null>(null);
  const [errs, setErrs] = useState<{ role?: string; name?: string; amount?: string; phases?: string; targets?: string; save?: string }>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [removeErr, setRemoveErr] = useState('');
  const [offer, setOffer] = useState<{ name: string; amount: number; targets: SpecialTarget[]; phases: FeePhase[] } | null>(null);
  const [offerErr, setOfferErr] = useState('');
  const topRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    const r = await readSpecialFees(conference.id);
    if (!r.ok) { setLoadErr(r.error); setFees([]); return; }
    setLoadErr('');
    setCurrency(r.currency);
    setFees(r.fees);
  }, [conference.id]);

  useEffect(() => {
    void load();
    void (async () => {
      const c = await getFreshAuthedClient();
      if (!c) return;
      const { data } = await c.from('application_role_configs')
        .select('role, is_enabled, fee_amount, fee_currency, fee_phases, custom_questions, preference_mode').eq('conference_id', conference.id);
      // Every role the conference has, in a fixed order (special_fee_save accepts any of them).
      const rank = (r: string) => { const i = ROLE_ORDER_FULL.indexOf(r); return i < 0 ? 99 : i; };
      setRoles(((data ?? []) as RoleRow[]).sort((a, b) => rank(a.role) - rank(b.role)));
    })();
  }, [load, conference.id]);

  // Each step starts at the top of the pop-up's scroll area.
  useEffect(() => {
    topRef.current?.closest('.gv-buy-body')?.scrollTo({ top: 0 });
  }, [step]);

  // Steps 3 and 4 (and Add a question) read the role's people, the delegations and the answer groups once per role.
  const inWho = step === 'who' || step === 'pick' || step === 'addq';
  useEffect(() => {
    if (!inWho || !draft.role) return;
    let cancelled = false;
    setPeople(null);
    void (async () => {
      const c = await getFreshAuthedClient();
      if (!c || cancelled) return;
      const [{ data: apps }, { data: soc }] = await Promise.all([
        c.from('applications').select('id, invited_name, invited_email, profiles (display_name, email)')
          .eq('conference_id', conference.id).eq('role', draft.role).not('status', 'in', '(withdrawn,rejected)').limit(5000),
        c.from('applications').select('society_id, role, status, societies (name)')
          .eq('conference_id', conference.id).not('society_id', 'is', null).limit(5000),
      ]);
      if (cancelled) return;
      type AppRow = { id: string; invited_name: string | null; invited_email: string | null; profiles: { display_name: string | null; email: string | null } | { display_name: string | null; email: string | null }[] | null };
      setPeople(((apps ?? []) as AppRow[]).map(a => {
        const p = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles;
        return { id: a.id, name: p?.display_name || a.invited_name || 'Unnamed applicant', email: p?.email || a.invited_email || '' };
      }).sort((x, y) => x.name.localeCompare(y.name)));
      type SocRow = { society_id: string; role: string; status: string; societies: { name: string | null } | { name: string | null }[] | null };
      const seen = new Map<string, { name: string; count: number }>();
      for (const s of (soc ?? []) as SocRow[]) {
        const n = Array.isArray(s.societies) ? s.societies[0]?.name : s.societies?.name;
        const row = seen.get(s.society_id) ?? { name: n || 'Unnamed delegation', count: 0 };
        // "<N> people" (prompt 12): this role's people in the delegation, the same people the fee can reach.
        if (s.role === draft.role && s.status !== 'withdrawn' && s.status !== 'rejected') row.count += 1;
        seen.set(s.society_id, row);
      }
      setSocieties([...seen].map(([id, v]) => ({ id, name: v.name, count: v.count })).sort((x, y) => x.name.localeCompare(y.name)));
    })();
    return () => { cancelled = true; };
  }, [inWho, draft.role, conference.id]);

  const [groups, setGroups] = useState<AnswerGroups | null>(null);
  useEffect(() => {
    if (!inWho || !draft.role) return;
    let cancelled = false;
    setGroups(null);
    void (async () => {
      const c = await getFreshAuthedClient();
      if (!c || cancelled) return;
      const { data, error } = await c.rpc('special_fee_answer_groups', { p_conference_id: conference.id, p_role: draft.role });
      if (cancelled) return;
      const d = (data ?? {}) as { ok?: boolean } & Partial<AnswerGroups>;
      setGroups(error || d.ok !== true ? { levels: [], committees: [], answers: [] } : { levels: d.levels ?? [], committees: d.committees ?? [], answers: d.answers ?? [] });
    })();
    return () => { cancelled = true; };
  }, [inWho, draft.role, conference.id]);

  const roleRow = roles.find(r => r.role === draft.role);
  // The role's questions, live AND archived, to label answers (never file uploads).
  const roleQuestions = useMemo(
    () => questionsOf(normalizeBlocks(roleRow?.custom_questions ?? []), { includeArchived: true }).filter(q => q.type !== 'file_upload'),
    [roleRow],
  );

  // Live reach of the targets, debounced.
  const targetsKey = draft.targets.map(targetKey).join('|');
  useEffect(() => {
    if (!inWho || !draft.role || draft.targets.length === 0) { setReach(null); return; }
    let cancelled = false;
    const t = window.setTimeout(() => {
      void (async () => {
        const c = await getFreshAuthedClient();
        if (!c || cancelled) return;
        const { data, error } = await c.rpc('special_fee_preview', {
          p_conference_id: conference.id, p_role: draft.role, p_targets: draft.targets.map(stripLabel),
        });
        if (cancelled || error) return;
        const d = (data ?? {}) as { ok?: boolean } & Partial<Reach>;
        if (d.ok) setReach({ matched: d.matched ?? 0, already_paid: d.already_paid ?? 0, locked: d.locked ?? 0 });
      })();
    }, 400);
    return () => { cancelled = true; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inWho, draft.role, targetsKey, conference.id]);

  const toggleTarget = (t: SpecialTarget) => {
    // "Choose who gets this fee." goes the moment anything is picked (prompt 12).
    setErrs(e => (e.targets ? { ...e, targets: undefined } : e));
    setDraftTarget(t);
  };
  const setDraftTarget = (t: SpecialTarget) => setDraft(d => (d.targets.some(x => targetKey(x) === targetKey(t))
    ? { ...d, targets: d.targets.filter(x => targetKey(x) !== targetKey(t)) }
    : { ...d, targets: [...d.targets, t] }));
  const hasTarget = (t: SpecialTarget) => draft.targets.some(x => targetKey(x) === targetKey(t));

  const startNew = () => {
    setDraft({ id: null, role: '', name: '', amount: '', targets: [], phases: [] });
    setWhoKind(null); setErrs({}); setStep('role');
  };
  // Only state setters inside, so one stable function (Things to do opens it from an effect, prompt 63).
  const startEdit = useCallback((f: SpecialFee) => {
    const targets = f.targets.map(t => ({ ...t, label: t.label ?? undefined }) as SpecialTarget);
    const phases = byStart(f.phases ?? []).map(p => ({ label: p.label ?? '', start_date: p.start_date, end_date: p.end_date, amount: String(p.amount) }));
    setDraft({ id: f.id, role: f.role, name: f.name, amount: String(f.amount), targets, phases });
    setErrs({}); setQuery(''); setOpenQ(null);
    const kinds = new Set(targets.map(kindOf));
    // A fee made before the three ways were kept apart opens on step 4 of its first target's kind, every target kept.
    setWhoKind(targets.length ? kindOf(targets[0]) : null);
    setStep(kinds.size > 1 ? 'pick' : 'who');
  }, []);

  // Opened from Things to do on a fee whose rule broke: edit it once, without the broken targets, so the
  // organiser picks the new question and answer in the normal steps. An unknown id opens the list.
  const startedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!startEditFeeId || !fees || startedFor.current === startEditFeeId) return;
    startedFor.current = startEditFeeId;
    const f = fees.find(x => x.id === startEditFeeId);
    if (!f || readOnly) return;
    const kept: SpecialFee = { ...f, targets: f.targets.filter(t => !(t as { broken?: boolean }).broken) };
    void Promise.resolve().then(() => startEdit(kept));
  }, [startEditFeeId, fees, readOnly, startEdit]);

  // The Head Delegate offer: a new Delegate fee whose targets also mean something on the Head Delegate form.
  const hdRow = roles.find(r => r.role === 'head-delegate');
  const hdLiveIds = useMemo(
    () => new Set(questionsOf(normalizeBlocks(hdRow?.custom_questions ?? [])).map(q => q.id)),
    [hdRow],
  );
  const offerFits = (d: Draft) => d.id === null && d.role === 'delegate' && !!hdRow && d.targets.length > 0
    && d.targets.every(t => t.kind === 'society' || t.kind === 'level' || t.kind === 'committee'
      || (t.kind === 'answer' && hdLiveIds.has(t.question_id)));

  async function save() {
    if (busyRef.current || readOnly) return;
    const amount = Number(draft.amount);
    if (!draft.role) { setErrs({ role: 'Choose a role.' }); setStep('role'); return; }
    if (!draft.name.trim()) { setErrs({ name: 'Give this fee a name.' }); setStep('fee'); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setErrs({ amount: 'Enter a fee above zero.' }); setStep('fee'); return; }
    const phaseErr = phasesProblem(draft.phases);
    if (phaseErr) { setErrs({ phases: phaseErr }); setStep('fee'); return; }
    if (draft.targets.length === 0) { setErrs({ targets: 'Choose who gets this fee.' }); return; }
    const phases = phasesToSave(draft.phases);
    busyRef.current = true;
    setBusy(true);
    setErrs({});
    try {
      const c = await getFreshAuthedClient();
      if (!c) { setErrs({ save: 'Your session has expired. Please sign in again.' }); return; }
      const { data, error } = await c.rpc('special_fee_save', {
        p_conference_id: conference.id, p_fee_id: draft.id, p_role: draft.role, p_name: draft.name.trim(),
        p_amount: amount, p_targets: draft.targets.map(stripLabel), p_phases: phases,
      });
      if (error) { setErrs({ save: friendlyError(error, SAVE_FALLBACK) }); return; }
      const d = (data ?? {}) as { ok?: boolean; field?: string; error?: string };
      if (d.ok !== true) {
        const msg = plainOrFallback(d.error, SAVE_FALLBACK);
        if (d.field === 'role') { setErrs({ role: msg }); setStep('role'); }
        else if (d.field === 'name' || d.field === 'amount' || d.field === 'phases') { setErrs({ [d.field]: msg }); setStep('fee'); }
        else setErrs({ targets: msg });
        return;
      }
      notifyOk('Special fee saved');
      onChanged?.();
      await load();
      if (offerFits(draft)) {
        setOffer({ name: draft.name.trim(), amount, targets: draft.targets, phases });
        setOfferErr('');
        setStep('offer');
      } else {
        setStep('list');
      }
    } catch (e) {
      setErrs({ save: friendlyError(e, SAVE_FALLBACK) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function saveForHeadDelegates() {
    if (busyRef.current || readOnly || !offer) return;
    busyRef.current = true;
    setBusy(true);
    setOfferErr('');
    try {
      const c = await getFreshAuthedClient();
      if (!c) { setOfferErr('Your session has expired. Please sign in again.'); return; }
      const { data, error } = await c.rpc('special_fee_save', {
        p_conference_id: conference.id, p_fee_id: null, p_role: 'head-delegate', p_name: offer.name,
        p_amount: offer.amount, p_targets: offer.targets.map(stripLabel), p_phases: offer.phases,
      });
      if (error) { setOfferErr(friendlyError(error, SAVE_FALLBACK)); return; }
      const d = (data ?? {}) as { ok?: boolean; error?: string };
      if (d.ok !== true) { setOfferErr(plainOrFallback(d.error, SAVE_FALLBACK)); return; }
      notifyOk('Special fee added for Head Delegates');
      onChanged?.();
      await load();
      setOffer(null);
      setStep('list');
    } catch (e) {
      setOfferErr(friendlyError(e, SAVE_FALLBACK));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (busyRef.current || readOnly) return;
    busyRef.current = true;
    setBusy(true);
    setRemoveErr('');
    const fallback = 'The special fee could not be removed.';
    try {
      const c = await getFreshAuthedClient();
      if (!c) { setRemoveErr('Your session has expired. Please sign in again.'); return; }
      const { data, error } = await c.rpc('special_fee_remove', { p_fee_id: id });
      const d = (data ?? {}) as { ok?: boolean; error?: string };
      if (error || d.ok !== true) { setRemoveErr(error ? friendlyError(error, fallback) : plainOrFallback(d.error, fallback)); return; }
      notifyOk('Special fee removed');
      onChanged?.();
      await load();
      setRemoveId(null);
      setStep('list');
    } catch (e) {
      setRemoveErr(friendlyError(e, fallback));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // Price changes by date, on the "Name your fee" step (prompt 120).
  const setPhase = (i: number, patch: Partial<PhaseRow>) => setDraft(d => ({ ...d, phases: d.phases.map((p, x) => (x === i ? { ...p, ...patch } : p)) }));
  const addPhase = () => setDraft(d => {
    const last = d.phases[d.phases.length - 1];
    return { ...d, phases: [...d.phases, { label: '', start_date: last?.end_date ? addDays(last.end_date, 1) : isoDay(new Date()), end_date: '', amount: '' }] };
  });
  const removePhase = (i: number) => {
    setErrs(e => (e.phases ? { ...e, phases: undefined } : e));
    setDraft(d => ({ ...d, phases: d.phases.filter((_, x) => x !== i) }));
  };

  const roleName = roleLabelFull(draft.role);
  // Step 1: only the roles people pay for, priced in the conference currency (prompt 12).
  const offered = roles.filter(r => PAID_ROLES.includes(r.role));
  const confCurrency = conference.fee_currency || currency;

  let body: React.ReactNode;
  if (step === 'list') {
    body = (
      <>
        {loadErr && <p role="alert" className="gv-st-err">{loadErr}</p>}
        {fees === null ? (
          <p className="gv-st-quiet">Loading</p>
        ) : fees.length === 0 ? (
          <p className="gv-st-quiet" style={{ fontSize: 14.5 }}>No special fees yet</p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {fees.map(f => (
              <li key={f.id} style={{ border: `1px solid ${LINE}`, borderRadius: 14, padding: '12px 14px', background: '#FFFFFF' }}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0" style={{ flex: '1 1 220px' }}>
                    <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: FONT, fontSize: 15, fontWeight: 800, color: INK }}>{f.name}</p>
                    <p style={{ margin: '2px 0 0', fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>
                      {roleLabelFull(f.role)} · {priceText(f, currency)}
                      {/* Two-part fees are set by the chat only (AUMUN X); shown here, never changed (prompt 69). */}
                      {f.instalments === 2 ? ` · paid in two parts of ${formatMoney(f.amount / 2, currency)}` : ''}
                    </p>
                    <PhaseLines fee={f} currency={currency} />
                    <p style={{ margin: '2px 0 0', fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>
                      {countWord(f.reach?.matched ?? 0)}{(f.reach?.already_paid ?? 0) > 0 ? `, ${f.reach.already_paid} already paid the normal fee` : ''}
                    </p>
                  </div>
                  {!readOnly && (
                    <div className="flex items-center gap-3">
                      <button type="button" className="gv-st-link" onClick={() => startEdit(f)}>Edit</button>
                      <button type="button" className="gv-st-link" style={{ color: DANGER }}
                        onClick={() => { setRemoveId(f.id); setRemoveErr(''); setStep('remove'); }}>Remove</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {!readOnly && (
          <div style={{ marginTop: 16 }}>
            <button type="button" className="gv-st-btn gv-st-forest" onClick={startNew}>Add a special fee</button>
          </div>
        )}
      </>
    );
  } else if (step === 'remove') {
    const f = fees?.find(x => x.id === removeId) ?? null;
    body = (
      <>
        <BackRow onBack={() => setStep('list')} />
        <StepHead title="Remove This Special Fee?" line="Unpaid fees go back to the normal price. What people already paid stays as it is." />
        {f && (
          <div style={{ border: `1px solid ${LINE}`, borderRadius: 14, padding: '12px 14px', background: '#FFFFFF' }}>
            <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: FONT, fontSize: 15, fontWeight: 800, color: INK }}>{f.name}</p>
            <p style={{ margin: '2px 0 0', fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>{roleLabelFull(f.role)} · {priceText(f, currency)}</p>
            <PhaseLines fee={f} currency={currency} />
          </div>
        )}
        <FieldErr m={removeErr} />
        <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 16 }}>
          <button type="button" className="gv-st-btn gv-st-outline" onClick={() => setStep('list')}>Keep it</button>
          <button type="button" className="gv-st-btn gv-st-outline" style={dangerOutline} disabled={busy || !f}
            onClick={() => { if (f) void remove(f.id); }}>
            {busy ? 'Removing' : 'Remove'}
          </button>
        </div>
      </>
    );
  } else if (step === 'offer') {
    body = (
      <>
        <StepHead title="Also Give This Fee to Head Delegates?" line="Head delegates usually pay the same as their delegates. This creates the same fee for the Head Delegate role." />
        <FieldErr m={offerErr} />
        <div className="flex items-center gap-3 flex-wrap" style={{ marginTop: 8 }}>
          <button type="button" className="gv-st-btn gv-st-outline" disabled={busy} onClick={() => { setOffer(null); setStep('list'); }}>No, just delegates</button>
          <button type="button" className="gv-st-btn gv-st-forest" disabled={busy} onClick={() => { void saveForHeadDelegates(); }}>
            {busy ? 'Adding' : 'Yes, add it'}
          </button>
        </div>
      </>
    );
  } else if (step === 'role') {
    body = (
      <>
        <BackRow onBack={() => setStep('list')} step={1} />
        <StepHead title="Which Role Is This Fee For?" line="The fee for this role changes for the people you choose. One role per fee." />
        <div className="flex flex-col gap-2">
          {offered.map(r => priceSetUp(r) ? (
            <button
              key={r.role}
              type="button"
              onClick={() => {
                if (draft.role !== r.role) setWhoKind(null);
                setDraft(d => ({ ...d, role: r.role, targets: d.role === r.role ? d.targets : [] }));
                setErrs({}); setStep('fee');
              }}
              className="flex items-center justify-between gap-3 focus:outline-none"
              style={{ border: `1.5px solid ${draft.role === r.role ? FOREST : LINE}`, borderRadius: 14, padding: '12px 14px', background: '#FFFFFF', cursor: 'pointer', fontFamily: FONT, textAlign: 'left' }}
            >
              <span style={{ fontSize: 15, fontWeight: 700, color: INK }}>{roleLabelFull(r.role)}</span>
              <span style={{ fontSize: 13.5, color: INK_SOFT }}>{formatMoney(Number(activePhaseFee({ fee_amount: r.fee_amount ?? 0, fee_phases: r.fee_phases }).amount ?? 0), confCurrency)}</span>
            </button>
          ) : (
            // No price yet: not selectable, with the way to set it up (prompt 12).
            <div
              key={r.role}
              className="flex items-center justify-between gap-3 flex-wrap"
              style={{ border: `1.5px dashed ${LINE}`, borderRadius: 14, padding: '10px 14px', background: '#FFFFFF', fontFamily: FONT }}
            >
              <span style={{ fontSize: 15, fontWeight: 700, color: INK_SOFT }}>{roleLabelFull(r.role)}</span>
              <span className="flex items-center gap-3 flex-wrap">
                <span style={{ fontSize: 13.5, color: INK_SOFT }}>Not set up</span>
                <Link
                  href={`/manage/${conference.slug}/settings?tab=applications&role=${encodeURIComponent(r.role)}&focus=prices`}
                  className="gv-st-btn gv-st-outline"
                  style={{ minHeight: 36, padding: '0 12px', fontSize: 13, textDecoration: 'none' }}
                >
                  Set up the fee
                </Link>
              </span>
            </div>
          ))}
          {offered.length === 0 && <p className="gv-st-quiet">This conference has no paid roles yet.</p>}
        </div>
        <FieldErr m={errs.role} />
      </>
    );
  } else if (step === 'fee') {
    body = (
      <>
        <BackRow onBack={() => setStep('role')} step={2} />
        <StepHead title="Name Your Fee" line="People see this name on their invoice and on their payments page." />
        <label htmlFor="sf-name" style={labelStyle}>Name</label>
        <input id="sf-name" style={inputStyle} maxLength={60} value={draft.name}
          onChange={(e) => setDraft(d => ({ ...d, name: e.target.value }))} />
        <FieldErr m={errs.name} />
        <label htmlFor="sf-amount" style={{ ...labelStyle, marginTop: 14 }}>Fee ({currency.toUpperCase()})</label>
        <input id="sf-amount" style={inputStyle} type="number" inputMode="decimal" min={0} step="any" value={draft.amount}
          onChange={(e) => setDraft(d => ({ ...d, amount: e.target.value }))} />
        <FieldErr m={errs.amount} />
        <h4 style={{ ...labelStyle, margin: '22px 0 2px' }}>Price changes by date</h4>
        <p style={{ margin: 0, fontFamily: FONT, fontSize: 13.5, lineHeight: 1.5, color: INK_SOFT }}>Optional. Between these dates the price below replaces the fee above.</p>
        {draft.phases.map((p, i) => (
          <div key={i} role="group" aria-label={`Price change ${i + 1}`} className="flex items-start gap-2" style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${LINE}` }}>
            {/* One line on a wide screen, wrapping on a phone. */}
            <div className="flex flex-wrap gap-2 min-w-0" style={{ flex: 1 }}>
              <div style={{ flex: '1 1 130px', minWidth: 0 }}>
                <label htmlFor={`sf-ph-name-${i}`} style={labelStyle}>Name</label>
                <input id={`sf-ph-name-${i}`} style={inputStyle} maxLength={40} placeholder="Early bird" value={p.label}
                  onChange={(e) => setPhase(i, { label: e.target.value })} />
              </div>
              <div style={{ flex: '1 1 130px', minWidth: 0 }}>
                <label htmlFor={`sf-ph-from-${i}`} style={labelStyle}>From</label>
                <DatePicker id={`sf-ph-from-${i}`} value={p.start_date} placeholder="Pick a day"
                  onChange={(iso) => setPhase(i, { start_date: iso, ...(p.end_date && iso > p.end_date ? { end_date: '' } : {}) })} />
              </div>
              <div style={{ flex: '1 1 130px', minWidth: 0 }}>
                <label htmlFor={`sf-ph-to-${i}`} style={labelStyle}>To</label>
                <DatePicker id={`sf-ph-to-${i}`} value={p.end_date} min={p.start_date || undefined} placeholder="Pick a day"
                  onChange={(iso) => setPhase(i, { end_date: iso })} />
              </div>
              <div style={{ flex: '1 1 110px', minWidth: 0 }}>
                <label htmlFor={`sf-ph-price-${i}`} style={labelStyle}>Price ({currency.toUpperCase()})</label>
                <input id={`sf-ph-price-${i}`} style={inputStyle} type="number" inputMode="decimal" min={0} step="any" value={p.amount}
                  onChange={(e) => setPhase(i, { amount: e.target.value })} />
              </div>
            </div>
            <button type="button" aria-label="Remove this price change" onClick={() => removePhase(i)}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]/40 flex-shrink-0"
              style={{ marginTop: 26, padding: 10, border: 'none', borderRadius: 10, background: 'none', cursor: 'pointer', color: INK_SOFT, lineHeight: 0 }}>
              <X size={18} strokeWidth={1.5} aria-hidden />
            </button>
          </div>
        ))}
        <FieldErr m={errs.phases} />
        {draft.phases.length < MAX_PHASES && (
          <div style={{ marginTop: 12 }}>
            <button type="button" className="gv-st-link" onClick={addPhase}>Add a price change</button>
          </div>
        )}
        <div style={{ marginTop: 20 }}>
          <button
            type="button"
            className="gv-st-btn gv-st-forest"
            onClick={() => {
              const amount = Number(draft.amount);
              if (!draft.name.trim()) { setErrs({ name: 'Give this fee a name.' }); return; }
              if (!Number.isFinite(amount) || amount <= 0) { setErrs({ amount: 'Enter a fee above zero.' }); return; }
              const phaseErr = phasesProblem(draft.phases);
              if (phaseErr) { setErrs({ phases: phaseErr }); return; }
              setDraft(d => ({ ...d, phases: byStart(d.phases) }));
              setErrs({});
              setStep('who');
            }}
          >
            Continue
          </button>
        </div>
      </>
    );
  } else if (step === 'who') {
    body = (
      <WhoStep
        selected={whoKind}
        targets={draft.targets}
        onBack={() => setStep('fee')}
        onPick={(kind, clearOthers) => {
          if (clearOthers) setDraft(d => ({ ...d, targets: d.targets.filter(t => kindOf(t) === kind) }));
          if (kind !== whoKind) { setQuery(''); setOpenQ(null); }
          setWhoKind(kind); setErrs({}); setStep('pick');
        }}
      />
    );
  } else if (step === 'addq') {
    body = (
      <AddQuestion
        conferenceId={conference.id}
        role={draft.role}
        roleLabel={roleName}
        onBack={() => setStep('pick')}
        onAdded={(blocks, id) => {
          setRoles(rs => rs.map(r => (r.role === draft.role ? { ...r, custom_questions: blocks } : r)));
          setOpenQ(id);
          setStep('pick');
        }}
      />
    );
  } else {
    const chipLabel = (t: SpecialTarget): string => {
      if (t.label) return t.label;
      if (t.kind === 'application') return people?.find(p => p.id === t.application_id)?.name ?? 'A person';
      if (t.kind === 'society') return societies?.find(s => s.id === t.society_id)?.name ?? 'A delegation';
      if (t.kind === 'level') return `MUN level: ${LEVEL_WORD[t.answer] ?? t.answer}`;
      if (t.kind === 'committee') return `Committee preference: ${groups?.committees.find(c => c.answer === t.answer)?.name ?? 'a committee'}`;
      const qq = roleQuestions.find(x => x.id === t.question_id);
      return `${qq?.label ?? 'Answer'}: ${t.answer}`;
    };
    const mode = roleRow?.preference_mode ?? 'none';
    // The apply form's own test for asking committee preferences; a fee that already targets one keeps the section.
    const showCommittees = mode === 'committees_and_countries' || mode === 'committees_only'
      || draft.targets.some(t => t.kind === 'committee');
    body = (
      <PickStep
        kind={whoKind ?? 'people'}
        onBack={() => setStep('who')}
        query={query}
        setQuery={setQuery}
        people={people}
        societies={societies}
        hasTarget={hasTarget}
        toggleTarget={toggleTarget}
        answers={(
          <AnswersStep
            roleLabel={roleName}
            groups={groups}
            questions={roleQuestions}
            showCommittees={showCommittees}
            hasTarget={hasTarget}
            toggleTarget={toggleTarget}
            readOnly={readOnly}
            openId={openQ}
            onAddQuestion={() => setStep('addq')}
          />
        )}
        targets={draft.targets}
        chipLabel={chipLabel}
        reach={reach}
        targetsErr={errs.targets}
        saveErr={errs.save}
        busy={busy}
        readOnly={readOnly}
        onSave={() => { void save(); }}
      />
    );
  }

  const editingFee = draft.id ? (fees ?? []).find(f => f.id === draft.id) ?? null : null;
  return (
    <>
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{PURCHASE_CSS}</style>
      <PurchaseShell tone="light" label="Special Fees" onClose={onClose} panelClass="gv-fd-wide" testId="financials-special-fees">
        <div ref={topRef} className="gv-fd-pop gv-st">
          {step === 'list' && (
            <>
              <div style={{ paddingRight: 40 }}>
                <h2 className="gv-fd-pop-title" style={{ paddingRight: 0 }}>Special Fees</h2>
                <p className="gv-fd-note" style={{ marginTop: 6, fontSize: 15 }}>A different conference fee for people you choose. Only their invoice changes.</p>
              </div>
              {readOnly && <p className="gv-fd-note">{READ_ONLY_LINE}</p>}
            </>
          )}
          {/* Which fee is being edited (prompt 65): one small line on every step of an existing fee. */}
          {editingFee && step !== 'list' && step !== 'remove' && step !== 'offer' && (
            <p className="gv-fd-note [overflow-wrap:anywhere]" style={{ margin: '0 0 6px', paddingRight: 40, fontSize: 13, fontWeight: 600 }}>
              Editing {editingFee.name}, {formatMoney(editingFee.amount, currency)}
            </p>
          )}
          <div style={{ marginTop: step === 'list' ? 14 : 0, paddingRight: step === 'list' ? 0 : 40 }}>{body}</div>
        </div>
      </PurchaseShell>
    </>
  );
}
