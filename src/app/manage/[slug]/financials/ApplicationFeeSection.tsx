'use client';

/**
 * Conference Registration Fee — editor for the ONE application_surcharges row
 * per conference (kind='app_fee' on the invoices it seeds via
 * sync_participant_invoices). Always payable pre-acceptance; gates_acceptance
 * (default off) controls whether it blocks acceptance until paid (see PART 7,
 * applications/page.tsx). Creates the row on first save if none exists yet;
 * every later save updates it in place.
 */

import { useState, useEffect, useRef } from 'react';
import { notifyErr, clearErr } from '@/lib/appNotify';
import { ChevronDown, ShieldAlert } from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { CurrencyChip, ConferenceCurrencyLine } from '@/components/ConferenceCurrency';
import { PillToggle } from '@/app/account/accountUi';
import {
  NEU, NEU_GRADIENTS, OUTFIT, NeuCard, NeuButton, NeuIconDisc, NeuPill,
} from '@/components/neu';
import { inputStyle, fieldLabelStyle } from './shared';
import { InfoHint } from '../settings/applicationsUi';

interface SurchargeRow {
  id: string;
  label: string;
  description: string;
  amount_cents: number;
  currency: string;
  applies_to: 'per_delegation' | 'per_delegate';
  active: boolean;
  gates_acceptance: boolean;
  independents_pay: boolean;
}

export default function ApplicationFeeSection({ conference, bare = false }: {
  conference: Conference;
  /** Inside a pop-up (prompt 94): no section header and no top margin. */
  bare?: boolean;
}) {
  const { session } = useAuth();
  const [existing, setExisting] = useState<SurchargeRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const [label, setLabel] = useState('Conference Registration Fee');
  const [description, setDescription] = useState('A registration charge, collected in addition to any conference fees.');
  const [amount, setAmount] = useState('');
  const [appliesTo, setAppliesTo] = useState<'per_delegation' | 'per_delegate'>('per_delegation');
  // A NEW fee starts Inactive (prompt 106); a saved row keeps its own value below.
  const [active, setActive] = useState(false);
  const [gatesAcceptance, setGatesAcceptance] = useState(false);
  // Off by default: a per-delegation fee reaches independents only when this is on (8 Dec 2026).
  const [independentsPay, setIndependentsPay] = useState(false);
  // Turning a live fee off is asked in place, above Save (prompt 38).
  const [askOff, setAskOff] = useState(false);
  // "Must be paid before acceptance" sits under More options unless the saved fee
  // already uses it (prompt 81). A view state, never written.
  const [moreOpen, setMoreOpen] = useState(false);
  const askingRef = useRef(false);

  useEffect(() => {
    if (!session) return;
    const supabase = getAuthedClient(session.access_token);
    (async () => {
      const { data } = await supabase
        .from('application_surcharges')
        .select('id, label, description, amount_cents, currency, applies_to, active, gates_acceptance, independents_pay')
        .eq('conference_id', conference.id)
        .maybeSingle();
      const row = data as SurchargeRow | null;
      setExisting(row);
      if (row) {
        setLabel(row.label);
        setDescription(row.description ?? '');
        setAmount(row.amount_cents ? String(row.amount_cents / 100) : '');
        setAppliesTo(row.applies_to);
        setActive(row.active);
        setGatesAcceptance(row.gates_acceptance);
        setIndependentsPay(!!row.independents_pay);
      }
      setLoading(false);
    })();
  }, [conference.id, !!session]); // eslint-disable-line react-hooks/exhaustive-deps

  // A fee of 0 can never be settled, so a zero-amount gate would block every
  // applicant with no way through. The DB enforces this too, via the
  // application_surcharges_gate_needs_amount check constraint.
  const amountMinor = Math.round(Number(amount) * 100);
  const amountIsPositive = Number.isFinite(amountMinor) && amountMinor > 0;

  async function handleSave(confirmedOff = false) {
    if (!session || saving || (askingRef.current && !confirmedOff)) return;
    const amt = Number(amount);
    if (!label.trim()) { setError('Give the fee a label.'); return; }
    if (!Number.isFinite(amt) || amt < 0) { setError('Enter an amount of 0 or more.'); return; }
    if (gatesAcceptance && Math.round(amt * 100) <= 0) {
      setError('A fee of 0 cannot block acceptance. Enter an amount above 0, or turn acceptance gating off.');
      return;
    }
    // Turning a live fee off cancels pending Registration Fee invoices on the
    // server (owner, 8 Oct 2026), so ask first. Only when the SAVED fee is on
    // and this save turns it off: never on first setup, never when already off.
    if (existing?.active && !active && !confirmedOff) {
      askingRef.current = true;
      setAskOff(true);
      return;
    }
    askingRef.current = false;
    setAskOff(false);
    setError('');
    clearErr('financials-fee');
    setSaving(true);
    const supabase = getAuthedClient(session.access_token);
    const payload = {
      conference_id: conference.id,
      label: label.trim(),
      description: description.trim(),
      amount_cents: Math.round(amt * 100),
      // No currency: the database gives a new fee the conference's currency
      // and a fee is never moved off it from here (prompt 126).
      applies_to: appliesTo,
      active,
      // Default-off is guaranteed by useState(false) above, so the toggle's
      // current value is always the organizer's actual intent, on create and
      // on update alike.
      gates_acceptance: gatesAcceptance,
      independents_pay: appliesTo === 'per_delegation' ? independentsPay : false,
    };
    const { data, error: writeError } = existing
      ? await supabase.from('application_surcharges').update(payload).eq('id', existing.id).select('id').single()
      : await supabase.from('application_surcharges').insert(payload).select('id').single();
    setSaving(false);
    if (writeError || !data) {
      notifyErr('Could not save the application fee. Please try again.', 'financials-fee');
      return;
    }
    // Keep what is saved in step with the form, so the next turn-off asks again only when the fee is on.
    setExisting(prev => ({ ...(prev ?? {}), id: (data as { id: string }).id, ...payload } as SurchargeRow));
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  return (
    <section className={bare ? undefined : 'mt-8'}>
      {!bare && (
      <div className="flex items-center gap-3 mb-4">
          <NeuIconDisc gradient={NEU_GRADIENTS.amber} icon={ShieldAlert} emoji="Locked" size={36} />
          <div>
            <h2 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 18, color: NEU.ink, lineHeight: 1.15 }}>
              Conference Registration Fee
            </h2>
            <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.muted }}>
              A registration charge collected alongside conference fees. Set whether it must be paid before you can accept an applicant.
            </p>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold mb-3" style={{ color: '#8B2020', fontFamily: OUTFIT }}>{error}</p>
      )}

      {loading ? (
        <div className="rounded-[22px] animate-pulse" style={{ height: 160, backgroundColor: NEU.surface, boxShadow: NEU.out }} />
      ) : (
        <NeuCard style={{ padding: bare ? '14px 18px' : '18px 20px' }}>
          {/* The switch comes first (prompt 106): everything below is what it turns on. */}
          <div className="flex items-center justify-between gap-3 flex-wrap" style={{ marginBottom: bare ? 10 : 14 }}>
            <div className="flex items-center gap-3">
              <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink }}>Charge a registration fee</span>
              <PillToggle value={active} onChange={setActive} size="sm" />
              <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: active ? '#2A5A3C' : NEU.muted }}>
                {active ? 'Active' : 'Inactive'}
              </span>
            </div>
          </div>
          {/* Full width under the title row (prompt 81), so nobody takes it for the ticket price. */}
          <div className="flex items-center gap-2" style={{
            fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: '#7A5A10',
            background: 'rgba(238,217,138,0.4)', borderRadius: 14, padding: '10px 14px',
            marginBottom: bare ? 12 : 16,
          }}>
            <span className="min-w-0 [overflow-wrap:anywhere]">Different from the conference fee</span>
            <InfoHint label="About the registration fee" size={16}
              text="This is charged once on top of the ticket price, for example a deposit. Ticket prices are set for each role in Settings." />
          </div>

          {/* Faded and locked while Inactive, but still there to see. */}
          <fieldset
            disabled={!active}
            aria-disabled={!active}
            style={{ border: 'none', margin: 0, padding: 0, minWidth: 0, opacity: active ? 1 : 0.5, transition: 'opacity 160ms ease', pointerEvents: active ? undefined : 'none' }}
          >
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${bare ? 'gap-3' : 'gap-4'}`}>
            <div>
              <label htmlFor="appfee-label" style={fieldLabelStyle}>Label</label>
              <input
                id="appfee-label"
                type="text"
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder="Conference Registration Fee"
                style={inputStyle}
              />
            </div>

            <div>
              <label htmlFor="appfee-amount" style={fieldLabelStyle}>Amount</label>
              <div className="flex items-stretch gap-2">
                <input
                  id="appfee-amount"
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={e => {
                    setAmount(e.target.value);
                    const nextMinor = Math.round(Number(e.target.value) * 100);
                    if (!Number.isFinite(nextMinor) || nextMinor <= 0) setGatesAcceptance(false);
                  }}
                  placeholder="25.00"
                  style={inputStyle}
                />
                <CurrencyChip code={existing?.currency || conference.fee_currency} width={118} />
              </div>
              <ConferenceCurrencyLine code={existing?.currency || conference.fee_currency} slug={conference.slug} style={{ marginTop: 6 }} />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="appfee-desc" style={fieldLabelStyle}>Description</label>
              <textarea
                id="appfee-desc"
                rows={bare ? 1 : 2}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Shown to applicants on the invoice detail"
                style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }}
              />
            </div>

            <div>
              <span style={fieldLabelStyle}>Charged per</span>
              <div className="flex items-center gap-2" style={{ paddingTop: 3 }}>
                <NeuPill active={appliesTo === 'per_delegation'} gradient={NEU_GRADIENTS.forest} onClick={() => setAppliesTo('per_delegation')}>
                  Delegation
                </NeuPill>
                <NeuPill active={appliesTo === 'per_delegate'} gradient={NEU_GRADIENTS.forest} onClick={() => setAppliesTo('per_delegate')}>
                  Delegate
                </NeuPill>
              </div>
            </div>
          </div>

          <div style={{ marginTop: bare ? 14 : 18 }}>
            {appliesTo === 'per_delegation' && (
              <FeeSwitchRow
                title="Independent delegates pay it too"
                desc={independentsPay
                  ? 'Each independent delegate pays it once, as a delegation of one.'
                  : 'Off: only delegations pay it. Turn it on to charge each independent delegate once.'}
                value={independentsPay}
                onChange={setIndependentsPay}
              />
            )}
            {(existing?.gates_acceptance || moreOpen) ? (
              <FeeSwitchRow
                title="Must be paid before acceptance"
                desc={!amountIsPositive
                  ? 'Set an amount above 0 to use this.'
                  : gatesAcceptance
                    ? "Applicants can't be accepted until this fee is paid."
                    : 'Off: you can accept applicants before they pay this fee.'}
                value={gatesAcceptance}
                onChange={setGatesAcceptance}
                disabled={!amountIsPositive || !active}
              />
            ) : (
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                aria-expanded={false}
                className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 rounded"
                style={{ marginTop: 6, border: 'none', background: 'none', padding: '6px 0', cursor: 'pointer', fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: NEU.muted }}
              >
                <ChevronDown size={14} strokeWidth={2} aria-hidden />
                More options
              </button>
            )}
          </div>
          </fieldset>

          {askOff && (
            <div role="alertdialog" aria-label="Turn Off Registration Fee?" style={{ marginTop: bare ? 12 : 16, padding: '12px 14px', borderRadius: 14, background: 'rgba(139,32,32,0.06)', boxShadow: 'inset 0 0 0 1.5px rgba(139,32,32,0.22)', fontFamily: OUTFIT }}>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 800, color: NEU.ink }}>Turn Off Registration Fee?</p>
              <p style={{ margin: '4px 0 10px', fontSize: 13, lineHeight: 1.5, color: NEU.inkSoft }}>
                Turning off registration fee will cancel any pending Registration Fee invoices from applicants. Do you wish to continue?
              </p>
              <div className="flex items-center gap-3 flex-wrap">
                <NeuButton onClick={() => { void handleSave(true); }} disabled={saving}>{saving ? 'Saving…' : 'Turn off'}</NeuButton>
                <button type="button" className="focus:outline-none" onClick={() => { askingRef.current = false; setAskOff(false); setActive(true); }}
                  style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.forest, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                  Keep it on
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 flex-wrap" style={{ marginTop: bare ? 12 : 16 }}>
            <NeuButton onClick={() => { void handleSave(); }} disabled={saving || askOff} gradient={saved ? NEU_GRADIENTS.green : NEU_GRADIENTS.forest}>
              {saving ? 'Saving…' : saved ? 'Saved' : 'Save'}
            </NeuButton>
          </div>
        </NeuCard>
      )}
    </section>
  );
}

/** One setting row (prompt 58): fixed title and its explanation on the left, the switch on the right. */
function FeeSwitchRow({ title, desc, value, onChange, disabled = false }: {
  title: string;
  desc: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={title} className="flex items-center justify-between" style={{ gap: 16, padding: '14px 0', borderTop: '1px solid rgba(28,20,16,0.08)' }}>
      {/* Pressing the words flips the switch too; the switch stays the focusable control. */}
      <div
        className="[overflow-wrap:anywhere]"
        style={{ minWidth: 0, cursor: disabled ? 'default' : 'pointer' }}
        onClick={() => { if (!disabled) onChange(!value); }}
      >
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 800, color: NEU.ink }}>{title}</p>
        <p style={{ margin: '3px 0 0', fontFamily: OUTFIT, fontSize: 12, lineHeight: 1.45, color: NEU.muted }}>{desc}</p>
      </div>
      <div style={{ flex: 'none' }}>
        <PillToggle value={value} onChange={onChange} size="sm" disabled={disabled} />
      </div>
    </div>
  );
}
