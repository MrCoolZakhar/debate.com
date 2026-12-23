'use client';

// payPanels.tsx — the /pay page's existing pop-ups and panels, MOVED here
// unchanged from page.tsx in prompt 95 (their RPCs, validation, verified
// writes and busy guards are exactly as they were): AddonsModal,
// AddSpotsPanel, AdvisorTicketsModal,
// PaymentsNotSetUp and the small helpers they share. The page around them was
// rebuilt on my_pay_overview.

import { useEffect, useState } from 'react';
import { GraduationCap, Minus, Plus, Users2 } from 'lucide-react';
import { getAuthedClient } from '@/lib/supabase-auth';
import type { FeePhase } from '@/lib/finance';
import { type InvoiceRow, centsToFee, isInvoiceSettled } from '@/lib/invoices';
import { NEU, NEU_GRADIENTS, OUTFIT, NeuCard, type NeuGradient } from '@/components/neu';
import { type ConferenceTheme } from '@/lib/theme';
import { friendlyError, plainOrFallback } from '@/lib/friendlyError';
import PayActionPopup from '../participant/PayActionPopup';
import { notifyOk } from '@/lib/appNotify';
import { setDelegationExpectedSize, setDelegationCover as setCoverCount } from '../participant/delegation/coverApi';
import { readDelegationCover } from './payApi';

// ── Types ──────────────────────────────────────────────────────────────────

export interface PayConference {
  id: string;
  full_name: string;
  acronym: string | null;
  fee_currency: string;
  contact_email: string | null;
  payment_method: string | null;
  connect_onboarding_status: string;
  /** Gavelling's own Stripe account collects card payments (no Connect). */
  platform_collects: boolean | null;
  external_payment_url: string | null;
  external_payment_note: string | null;
  financial_aid_enabled: boolean;
  aid_questions: unknown[];
  aid_intro: string | null;
  theme: ConferenceTheme | null;
}

export interface PayRoleConfig {
  role: string;
  fee_amount: number | null;
  fee_currency: string | null;
  fee_phases: FeePhase[] | null;
  payment_timing: string;
}

export interface AidRequestRow {
  status: 'pending' | 'approved' | 'denied';
  granted_amount: number | null;
}

export interface ActiveAddon {
  id: string;
  label: string;
  description: string | null;
  amount_cents: number;
  currency: string;
}

// State marks are an icon plus a plain word (CLAUDE.md §8): no pill, no capitals.

// ── Small shared pieces ──────────────────────────────────────────────────────

const NOTE_TONES = {
  amber: { color: '#B8844A', bg: 'rgba(184,132,74,0.1)', border: 'rgba(184,132,74,0.24)' },
  green: { color: 'var(--gv-main-mid)', bg: 'color-mix(in srgb, var(--gv-main-light) 10%, transparent)', border: 'color-mix(in srgb, var(--gv-main-light) 24%, transparent)' },
  muted: { color: '#6E5F4E', bg: 'rgba(154,138,120,0.1)', border: 'rgba(154,138,120,0.24)' },
  red: { color: '#8B2020', bg: 'rgba(139,32,32,0.08)', border: 'rgba(139,32,32,0.22)' },
} as const;

export function Note({ tone, children }: { tone: keyof typeof NOTE_TONES; children: React.ReactNode }) {
  const t = NOTE_TONES[tone];
  return (
    <p
      className="text-[13px] rounded-xl px-4 py-3"
      style={{ color: t.color, fontFamily: OUTFIT, backgroundColor: t.bg, border: `1px solid ${t.border}`, lineHeight: 1.6 }}
    >
      {children}
    </p>
  );
}

// Shown wherever a delegate reaches a payable invoice but the organizer's
// financial setup isn't ready yet — grandfathered conferences may never
// finish this, so the copy points the delegate at the organizer rather than
// asking them to wait for something that might not arrive.
export function PaymentsNotSetUp({ contactEmail }: { contactEmail: string | null }) {
  return (
    <div className="rounded-xl px-4 py-3" style={{ backgroundColor: 'rgba(184,132,74,0.1)', border: '1px solid rgba(184,132,74,0.24)' }}>
      <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: '#B8844A' }}>This conference has not set up payments yet</p>
      <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.muted, marginTop: 4, lineHeight: 1.6 }}>
        The organizing team has not finished their payment setup, so there is nothing to pay here yet. Contact them and they can sort it out.
      </p>
      {contactEmail && (
        <a
          href={`mailto:${contactEmail}`}
          className="inline-block mt-2"
          style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: '#B8844A', textDecoration: 'underline', textUnderlineOffset: 3 }}
        >
          {contactEmail}
        </a>
      )}
    </div>
  );
}


// ── Manual payment action, shared by every manual-mode pay surface ─────────
// A manual-mode invoice (or the combined selected batch) either already has
// a proof under review — a quiet status chip, nothing to click — or it
// doesn't, in which case "I HAVE PAID, UPLOAD PROOF" is the one primary
// action; the organizing team's own payment page (when they've set one) is
// secondary guidance above it, not the dead end it used to be.

// ── Buy Add-ons modal ────────────────────────────────────────────────────────
// Opt-in selection: checkbox + quantity stepper per active addon, pre-filled
// from the applicant's existing UNPAID addon invoices. Already-purchased
// (settled) addons show read-only. Save reconciles via set_addon_selection —
// paid invoices are never touched by that RPC, so purchased rows are simply
// excluded from the payload entirely.

interface AddonSelection {
  checked: boolean;
  quantity: number;
}

export function AddonsModal({
  open, onClose, addons, invoices, applicationId, accessToken, onSaved,
}: {
  open: boolean;
  onClose: () => void;
  addons: ActiveAddon[];
  invoices: InvoiceRow[];
  applicationId: string;
  accessToken: string | undefined;
  onSaved: () => void;
}) {
  const [selections, setSelections] = useState<Record<string, AddonSelection>>({});
  const [purchased, setPurchased] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Re-seeds from `invoices` every time the modal opens — a state-adjustment-
  // during-render (compared against a `prevOpen` snapshot) rather than a
  // useEffect, same fix as AidRequestModal's page reset: this modal stays
  // mounted across opens (the caller just flips `open`), so an effect here
  // would fire a render late and cascade.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setError('');
      const nextSelections: Record<string, AddonSelection> = {};
      const nextPurchased = new Set<string>();
      for (const addon of addons) {
        const existing = invoices.find(inv => inv.kind === 'addon' && inv.config_id === addon.id);
        if (existing && isInvoiceSettled(existing)) {
          nextPurchased.add(addon.id);
          nextSelections[addon.id] = { checked: true, quantity: existing.quantity || 1 };
        } else {
          nextSelections[addon.id] = { checked: !!existing, quantity: existing?.quantity || 1 };
        }
      }
      setSelections(nextSelections);
      setPurchased(nextPurchased);
    }
  }

  if (!open) return null;

  function toggleChecked(addonId: string) {
    if (purchased.has(addonId)) return;
    setSelections(prev => ({ ...prev, [addonId]: { ...prev[addonId], checked: !prev[addonId]?.checked } }));
  }

  function setQuantity(addonId: string, quantity: number) {
    if (purchased.has(addonId)) return;
    setSelections(prev => ({ ...prev, [addonId]: { ...prev[addonId], quantity: Math.max(1, quantity) } }));
  }

  async function handleSave() {
    if (saving || !accessToken) return;
    setSaving(true);
    setError('');
    const supabase = getAuthedClient(accessToken);
    const p_selections = Object.entries(selections)
      .filter(([addonId, sel]) => sel.checked && !purchased.has(addonId))
      .map(([addonId, sel]) => ({ addon_id: addonId, quantity: sel.quantity }));
    const { data, error: rpcError } = await supabase.rpc('set_addon_selection', {
      p_application_id: applicationId,
      p_selections,
    });
    const result = data as { ok?: boolean; error?: string } | null;
    setSaving(false);
    if (rpcError || !result?.ok) {
      setError((result?.error ? plainOrFallback(result.error, 'Could not save your add-ons. Please try again.') : friendlyError(rpcError, 'Could not save your add-ons. Please try again.')));
      return;
    }
    notifyOk('Saved');
    onSaved();
    onClose();
  }

  return (
    <PayActionPopup
      title="Buy Add-ons"
      line="Add-ons you pick here are for you."
      onClose={() => { if (!saving) onClose(); }}
      testId="pay-addons"
    >

        {addons.length === 0 ? (
          <p style={{ fontFamily: OUTFIT, fontSize: 13, color: '#6E5F4E' }}>
            This conference hasn&apos;t added any add-ons yet.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {addons.map(addon => {
              const sel = selections[addon.id] ?? { checked: false, quantity: 1 };
              const isPurchased = purchased.has(addon.id);
              const inputId = `addon-${addon.id}`;
              return (
                <div
                  key={addon.id}
                  className="rounded-xl px-4 py-3"
                  style={{ border: '1px solid var(--gv-border)', backgroundColor: sel.checked || isPurchased ? 'color-mix(in srgb, var(--gv-main) 3%, transparent)' : '#FFFFFF' }}
                >
                  <div className="flex items-start gap-3">
                    {/* 44px tap target around the 18px box. The name/price/description
                        below carry the <label htmlFor>, so tapping any of them toggles
                        the add-on and the checkbox finally has an accessible name.
                        The quantity stepper deliberately sits OUTSIDE that label —
                        a button inside a label also fires the label's toggle. */}
                    <span
                      className="flex items-center justify-center flex-shrink-0"
                      style={{ width: 44, height: 44, marginTop: -12, marginBottom: -12, marginLeft: -14, marginRight: -14 }}
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={sel.checked}
                        disabled={isPurchased}
                        onChange={() => toggleChecked(addon.id)}
                        style={{ width: 18, height: 18, accentColor: 'var(--gv-main)', cursor: isPurchased ? 'default' : 'pointer' }}
                      />
                    </span>
                    <div className="flex-1 min-w-0">
                      <label htmlFor={inputId} className="block" style={{ cursor: isPurchased ? 'default' : 'pointer' }}>
                        <div className="flex items-center justify-between gap-2">
                          <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13.5, color: 'var(--gv-on-surface)' }}>{addon.label}</p>
                          <span style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: 'var(--gv-on-surface)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                            {centsToFee(addon.amount_cents, addon.currency)}
                            <span style={{ color: 'var(--gv-muted)', fontWeight: 600 }}> ea.</span>
                          </span>
                        </div>
                        {addon.description && (
                          <p className="mt-0.5" style={{ fontFamily: OUTFIT, fontSize: 11.5, color: 'var(--gv-muted)', lineHeight: 1.5 }}>
                            {addon.description}
                          </p>
                        )}
                      </label>

                      {isPurchased ? (
                        <p className="mt-2 inline-flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 800, color: 'var(--gv-main-mid)' }}>
                          Purchased ✓
                        </p>
                      ) : (
                        // The stepper's space is kept from the start (prompt 92), so ticking never moves Save.
                        <div className="mt-2.5 flex items-center gap-2.5" aria-hidden={!sel.checked || undefined}
                          style={sel.checked ? undefined : { visibility: 'hidden' }}>
                          <span style={{ fontFamily: OUTFIT, fontSize: 10.5, fontWeight: 700, color: 'var(--gv-muted)', letterSpacing: '0.06em' }}>
                            QTY
                          </span>
                          {/* 44px tap targets: these were 24px, below the minimum for
                              a finger, on the one flow that takes money. */}
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`Fewer ${addon.label}`}
                              onClick={() => setQuantity(addon.id, sel.quantity - 1)}
                              disabled={sel.quantity <= 1}
                              className="flex items-center justify-center rounded-full focus:outline-none"
                              style={{ width: 44, height: 44, border: 'none', background: 'none', color: sel.quantity <= 1 ? 'var(--gv-border)' : 'var(--gv-main)', cursor: sel.quantity <= 1 ? 'default' : 'pointer' }}
                            >
                              <span className="flex items-center justify-center rounded-full" style={{ width: 28, height: 28, border: '1px solid var(--gv-border)', backgroundColor: 'var(--gv-surface)' }}>
                                <Minus size={14} />
                              </span>
                            </button>
                            <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: 'var(--gv-on-surface)', minWidth: 20, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>
                              {sel.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`More ${addon.label}`}
                              onClick={() => setQuantity(addon.id, sel.quantity + 1)}
                              className="flex items-center justify-center rounded-full focus:outline-none"
                              style={{ width: 44, height: 44, border: 'none', background: 'none', color: 'var(--gv-main)', cursor: 'pointer' }}
                            >
                              <span className="flex items-center justify-center rounded-full" style={{ width: 28, height: 28, border: '1px solid var(--gv-border)', backgroundColor: 'var(--gv-surface)' }}>
                                <Plus size={14} />
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <div><Note tone="red">{error}</Note></div>
        )}

        <div className="flex gap-3">
          <button
            onClick={() => { if (!saving) onClose(); }}
            disabled={saving}
            className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none transition-colors"
            style={{ border: '1.5px solid var(--gv-border)', color: 'var(--gv-on-surface)', backgroundColor: 'transparent', fontFamily: OUTFIT, cursor: saving ? 'default' : 'pointer' }}
          >
            Cancel
          </button>
          {addons.length > 0 && (
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex-1 rounded-xl py-2.5 font-bold text-sm focus:outline-none transition-colors"
              style={{
                backgroundColor: saving ? 'var(--gv-border)' : 'var(--gv-main)',
                color: saving ? 'var(--gv-muted)' : 'var(--gv-on-main)',
                fontFamily: OUTFIT, cursor: saving ? 'default' : 'pointer',
              }}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          )}
        </div>
    </PayActionPopup>
  );
}

// ── Add delegation spots ─────────────────────────────────────────────────────
// Pledges MORE spots for the leader's delegation via add_pledged_spots, which
// materializes each new spot as an owed pledge_spot invoice — no payment
// happens here, the new invoices just appear in the list above (genericInvoices)
// once onAdded triggers a refetch.

export function AddSpotsPanel({
  applicationId, accessToken, onAdded, societyId,
}: {
  applicationId: string;
  accessToken: string | undefined;
  onAdded: () => void;
  /** Prompt 99: tickets follow the delegation's numbers, so with a society the tickets are added
   *  through it (All: Expected size + n; Some: You pay for + n), never add_pledged_spots. */
  societyId?: string | null;
}) {
  const addCount = societyId ? async (n: number): Promise<string | null> => {
    const fallback = 'Could not add tickets. Please try again.';
    // Read at press time, so the new number is built on what the server holds now.
    const cover = await readDelegationCover(societyId);
    if (!cover) return fallback;
    const r = cover.mode === 'some'
      ? await setCoverCount(societyId, 'some', null, (cover.cover_count ?? cover.covered) + n)
      : await setDelegationExpectedSize(societyId, (cover.expected_size ?? cover.tickets) + n);
    return r.ok ? null : r.error;
  } : undefined;
  return (
    <AddTicketsPanel
      addCount={addCount}
      rpc="add_pledged_spots"
      applicationId={applicationId}
      accessToken={accessToken}
      onAdded={onAdded}
      icon={Users2}
      gradient={NEU_GRADIENTS.forest}
      heading="Add Delegate Tickets"
      hint="Raise your Expected size. Each ticket is added to what you owe."
      button="Add tickets"
      inputLabel="Number of Delegate Tickets to add"
      added={n => `Added ${n} ${n === 1 ? 'ticket' : 'tickets'}.`}
      failed="Could not add tickets. Please try again."
    />
  );
}

/**
 * The ticket panel both ticket pop-ups share (prompt 83: Add Advisor Tickets matches Add Delegation
 * Tickets exactly): a heading with its icon, one line, the number field and its button, a green note
 * once added. It stays open after an add so more can be added; the page re-reads through onAdded.
 */
/** The pay flow's stepper look (gv-pf-step, prompt 90): a -, the number, a +, in the conference's main colour. */
const TICKET_STEP_CSS = `
.gv-tp-step{display:inline-flex;align-items:center;gap:2px;flex-shrink:0}
.gv-tp-step button{width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;border:none;border-radius:999px;background:none;color:var(--gv-main);cursor:pointer}
.gv-tp-step button:focus{outline:none}
.gv-tp-step button:focus-visible{box-shadow:0 0 0 2px var(--gv-main)}
.gv-tp-step output{min-width:28px;text-align:center;font-size:16px;font-weight:800;font-variant-numeric:tabular-nums}
.gv-tp-step .gv-tp-gap{display:inline-block;width:40px;height:40px;visibility:hidden}
`;

function AddTicketsPanel({
  addCount, rpc, applicationId, accessToken, onAdded, icon: Icon, heading, hint, button, inputLabel, added, failed,
}: {
  /** When given, adds the tickets itself (null = landed, else the sentence) instead of calling rpc. */
  addCount?: (n: number) => Promise<string | null>;
  rpc: 'add_pledged_spots' | 'add_pledged_advisor_spots';
  applicationId: string;
  accessToken: string | undefined;
  onAdded: () => void;
  icon: typeof Users2;
  /** No longer drawn (prompt 90: a bare icon, no tile); kept so callers need not change. */
  gradient?: NeuGradient;
  heading: string;
  hint: React.ReactNode;
  button: string;
  inputLabel: string;
  added: (n: number) => string;
  failed: string;
}) {
  // A stepper (prompt 90): never below 1, no upper limit.
  const [countNum, setCount] = useState(1);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd() {
    if (adding || !accessToken || countNum < 1) return;
    setAdding(true);
    setError(null);
    if (addCount) {
      const err = await addCount(countNum).catch(e => friendlyError(e, failed));
      setAdding(false);
      if (err) { setError(err); return; }
      notifyOk(added(countNum));
      setCount(1);
      onAdded();
      return;
    }
    const supabase = getAuthedClient(accessToken);
    const { data, error: rpcError } = await supabase.rpc(rpc, {
      p_application_id: applicationId,
      p_count: countNum,
    });
    const result = data as { ok?: boolean; error?: string } | null;
    setAdding(false);
    if (rpcError || !result?.ok) {
      setError((result?.error ? plainOrFallback(result.error, failed) : friendlyError(rpcError, failed)));
      return;
    }
    // The bottom pill (style rule 13), never a note in the card (prompt 97).
    notifyOk(added(countNum));
    setCount(1);
    onAdded();
  }

  return (
    <NeuCard style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <style>{TICKET_STEP_CSS}</style>
      {/* A bare line icon in the conference's colour before the heading, like the other /pay cards (prompt 90). */}
      <div className="flex items-center gap-2.5">
        <Icon size={22} strokeWidth={1.5} aria-hidden style={{ color: 'var(--gv-main)', flexShrink: 0 }} />
        <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 13, color: NEU.ink, margin: 0 }}>{heading}</p>
      </div>
      <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.muted, margin: 0, lineHeight: 1.5 }}>
        {hint}
      </p>
      <div className="flex items-center gap-2">
        <span className="gv-tp-step" role="group" aria-label={inputLabel}>
          {countNum <= 1 ? <span className="gv-tp-gap" aria-hidden /> : (
            <button type="button" aria-label="One fewer" onClick={() => setCount(n => Math.max(1, n - 1))}>
              <Minus size={16} strokeWidth={2.4} aria-hidden />
            </button>
          )}
          <output aria-live="polite">{countNum}</output>
          <button type="button" aria-label="One more" onClick={() => setCount(n => n + 1)}>
            <Plus size={16} strokeWidth={2.4} aria-hidden />
          </button>
        </span>
        <button
          type="button"
          onClick={handleAdd}
          disabled={adding || countNum < 1}
          className="flex-1 rounded-xl text-xs font-bold focus:outline-none"
          style={{
            border: 'none', minHeight: 44,
            backgroundColor: adding || countNum < 1 ? 'var(--gv-border)' : 'var(--gv-main)',
            color: adding || countNum < 1 ? 'var(--gv-muted)' : 'var(--gv-on-main)',
            fontFamily: OUTFIT, cursor: adding || countNum < 1 ? 'default' : 'pointer',
          }}
        >
          {adding ? 'Adding…' : button}
        </button>
      </div>
      {error && <Note tone="red">{error}</Note>}
    </NeuCard>
  );
}

// ── Add Advisor Tickets ──────────────────────────────────────────────────────
// Prompt 83: the same pop-up as Add Delegation Tickets (ActionsColumn), its panel the shared
// AddTicketsPanel. The price per ticket is my_advisor_ticket_price (prompt 59: special fees included,
// the same price the database puts on the ticket), never rebuilt from the role settings. Pooled per
// delegation exactly like delegate spots. add_pledged_advisor_spots materializes each ticket as an
// owed advisor_spot invoice; nothing is charged here, the new items appear once onAdded re-reads.

export function AdvisorTicketsModal({
  open, onClose, applicationId, accessToken, advisorRoleConfig, currency: conferenceCurrency, onAdded, summary,
}: {
  open: boolean;
  onClose: () => void;
  applicationId: string;
  accessToken: string | undefined;
  advisorRoleConfig: PayRoleConfig | null;
  /** The conference's ONE currency (prompt 126). */
  currency: string;
  onAdded: () => void;
  /** Drawn at the top: the advisor tickets the delegation's leaders have requested (prompt 101). */
  summary?: React.ReactNode;
}) {
  // One ticket's price in minor units: undefined while it loads, null when the read failed.
  const [priceCents, setPriceCents] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (!open || !accessToken) return;
    let alive = true;
    void Promise.resolve().then(() => { if (alive) setPriceCents(undefined); });
    void Promise.resolve(getAuthedClient(accessToken).rpc('my_advisor_ticket_price', { p_application_id: applicationId }))
      .then(({ data, error: rpcError }) => {
        if (!alive) return;
        const n = Number(data);
        setPriceCents(rpcError || data == null || !Number.isFinite(n) ? null : Math.max(0, n));
      })
      .catch(() => { if (alive) setPriceCents(null); });
    return () => { alive = false; };
  }, [open, accessToken, applicationId]);

  if (!open) return null;

  const currency = conferenceCurrency || advisorRoleConfig?.fee_currency || '';
  const price = priceCents == null ? '' : priceCents > 0 ? ` Each costs ${centsToFee(priceCents, currency)}.` : ' They are free.';

  return (
    <PayActionPopup
      title="Add Advisor Tickets"
      line="Expected Faculty Advisors is how many advisor tickets you buy, not counting you."
      onClose={onClose}
      width={640}
      testId="pay-advisors"
    >
      {summary}
      {/* Mounted per open, so the field starts at 1 each time. */}
      <AddTicketsPanel
        rpc="add_pledged_advisor_spots"
        applicationId={applicationId}
        accessToken={accessToken}
        onAdded={onAdded}
        icon={GraduationCap}
        gradient={NEU_GRADIENTS.forest}
        heading="Add Advisor Tickets"
        hint={`Raise your Expected Faculty Advisors. Each new ticket is added to what you owe.${price}`}
        button="Add advisor tickets"
        inputLabel="Number of advisor tickets to add"
        added={n => `Added ${n} advisor ticket${n === 1 ? '' : 's'}. Check the items above.`}
        failed="Could not add advisor tickets. Please try again."
      />
    </PayActionPopup>
  );
}

// ── Manual payment proof modal ───────────────────────────────────────────────
// Opens once a participant on a manual-mode conference says they've already
// paid, for one invoice's own pay path or the combined selected batch alike.
// Uploads a proof image to the private payment-proofs bucket at
// {conferenceId}/{uuid}-{filename}, then creates a pending payment_batches
// row covering every invoice id passed in — create_manual_payment_batch
// validates the caller may pay them and rejects any invoice already
// awaiting review, surfaced here verbatim.

// ── Payments panel (participant's own payment_batches history) ─────────────
// The Payments tab: every payment_batches row for this conference the caller
// can see (RLS scopes it to their own), newest first. Settled invoices move
// here entirely once paid — this is the one place their record lives on.
