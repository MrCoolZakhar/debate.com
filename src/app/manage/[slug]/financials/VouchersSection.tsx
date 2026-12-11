'use client';

/**
 * VouchersSection, conference-scoped voucher creation + management for the
 * organiser financials page. Neumorphic (neu.tsx primitives), house
 * optimistic pattern: instant UI, background write, exact rollback, inline
 * #8B2020 errors, control-level busy for the insert (we need the real UUID
 * back before row actions are enabled).
 *
 * Schema: public.vouchers (migration finance_vouchers_entitlements) —
 * organiser RLS is scope='conference' AND is_conference_organizer(conference_id),
 * so every read/write here pins both.
 */

import { notifyErr, clearErr } from '@/lib/appNotify';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNow } from '@/lib/useNow';
import { Ban, Dices, Plus, Search, Ticket } from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { currencySymbol, formatFeeAmount } from '@/lib/finance';
import { convertApprox } from '@/lib/fxRates';
import {
  NEU, NEU_GRADIENTS, OUTFIT, EASE,
  NeuCard, NeuInset, NeuPill, NeuButton, NeuIconDisc, NeuProgress,
} from '@/components/neu';
import { DatePicker } from '@/components/DatePicker';
import { formatMoney } from './shared';
import { moneyDate } from '@/lib/moneyDate';

// convertApprox lives in src/lib/fxRates.ts (the day's rates, prompt 100).

// ── Types ──────────────────────────────────────────────────────────────────

/** Discount codes only. Referral codes (kind 'referral', amount 0) were removed on
 *  17 Oct 2026 (owner: referrals are counted only through WorldMUN's own application
 *  question). Any referral rows left in the table are not listed here. */
type VoucherKind = 'percent' | 'flat';

interface Voucher {
  id: string;
  code: string;
  kind: VoucherKind;
  amount: number;
  currency: string | null;
  max_redemptions: number | null;
  redeemed_count: number;
  expires_at: string | null;
  active: boolean;
  created_at: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────

/** Random 8-char code, ambiguous glyphs (0/O, 1/I) excluded. */
function generateCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const rand = new Uint32Array(8);
  crypto.getRandomValues(rand);
  for (let i = 0; i < 8; i++) out += alphabet[rand[i] % alphabet.length];
  return out;
}

/** Up to 40 characters, upper case, letters, digits and dashes. */
function sanitizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40);
}

function formatExpiry(iso: string): string {
  return moneyDate(iso);
}

/** Voucher chip label, flat amounts re-display in the chosen currency
 *  (≈-prefixed) when it differs from the voucher's own currency. */
function discountLabel(v: Voucher, displayCurrency?: string): string {
  if (v.kind === 'percent') return `${formatFeeAmount(v.amount)}% off`;
  const vCur = v.currency ?? '';
  if (displayCurrency && vCur && displayCurrency.toUpperCase() !== vCur.toUpperCase()) {
    const conv = convertApprox(v.amount, vCur, displayCurrency);
    if (conv !== null) return `≈\u00A0${formatMoney(conv, displayCurrency)} off`;
  }
  return `${formatMoney(v.amount, vCur || 'USD')} off`;
}

/** The use count in words. redeemed_count is kept by the database (redeem_voucher). */
function usesLabel(v: Voucher): string {
  const n = v.redeemed_count;
  if (v.max_redemptions !== null) return `Used ${n} of ${v.max_redemptions} ${v.max_redemptions === 1 ? 'time' : 'times'}`;
  if (n === 0) return 'Not used yet';
  return `Used ${n} ${n === 1 ? 'time' : 'times'}`;
}

// Neumorphic input well, pressed-in, transparent field inside.
const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  borderRadius: 12,
  border: 'none',
  outline: 'none',
  backgroundColor: NEU.base,
  boxShadow: NEU.inSm,
  color: NEU.ink,
  fontFamily: OUTFIT,
  fontSize: 13,
  fontWeight: 600,
  fontVariantNumeric: 'tabular-nums',
};

const vLink: React.CSSProperties = {
  border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: NEU.forest,
  fontFamily: OUTFIT, fontWeight: 700, fontSize: 12.5, textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap',
};

const fieldLabelStyle: React.CSSProperties = {
  fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700,
  color: NEU.inkSoft, display: 'block', marginBottom: 6,
};

// ── Section ────────────────────────────────────────────────────────────────

export default function VouchersSection({
  conference,
  displayCurrency,
  bare = false,
}: {
  conference: Conference;
  /** Inside a pop-up (prompt 94): no section header and no top margin. */
  bare?: boolean;
  /** Display-only currency for flat amounts in the list, creation stays in
   *  the conference currency regardless. */
  displayCurrency?: string;
}) {
  const now = useNow();
  const { session, user } = useAuth();
  // The row asking "Delete …?" in place, and the row being edited in place (prompt 38).
  const [askingId, setAskingId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [eCode, setECode] = useState('');
  const [eKind, setEKind] = useState<VoucherKind>('percent');
  const [eAmount, setEAmount] = useState('');
  const [eMax, setEMax] = useState('');
  const [eExpiry, setEExpiry] = useState('');
  const [eErr, setEErr] = useState('');
  const [eBusy, setEBusy] = useState(false);

  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create form state
  const [code, setCode] = useState('');
  const [kind, setKind] = useState<VoucherKind>('percent');
  const [amount, setAmount] = useState('');
  const [maxRedemptions, setMaxRedemptions] = useState('');
  const [expiry, setExpiry] = useState('');
  const [active, setActive] = useState(true);
  const [creating, setCreating] = useState(false);

  // A conference can hold a code per ambassador (WorldMUN runs 59), so the
  // list is searchable and shows the first PAGE_SIZE until asked for more.
  // Without this it is one unsearchable 59-card column.
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  // Voucher ids with a write in flight, double-click guard for row actions.
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  function markBusy(id: string, busy: boolean) {
    setBusyIds(prev => {
      const next = new Set(prev);
      if (busy) next.add(id); else next.delete(id);
      return next;
    });
  }

  const voucherToken = session?.access_token ?? null;
  const loadVouchers = useCallback(async () => {
    if (!voucherToken) return;
    const supabase = getAuthedClient(voucherToken);
    const { data } = await supabase
      .from('vouchers')
      .select('id, code, kind, amount, currency, max_redemptions, redeemed_count, expires_at, active, created_at')
      .eq('scope', 'conference')
      .eq('conference_id', conference.id)
      .order('created_at', { ascending: false });
    // Referral rows (removed 17 Oct 2026) are never listed.
    setVouchers(((data ?? []) as Array<Voucher | (Omit<Voucher, 'kind'> & { kind: string })>)
      .filter((v): v is Voucher => v.kind === 'percent' || v.kind === 'flat'));
    setLoading(false);
  }, [conference.id, voucherToken]);

  // Started a microtask later so no state is set synchronously in the effect.
  useEffect(() => { void Promise.resolve().then(() => loadVouchers()); }, [loadVouchers]);

  // ── Create, optimistic append (temp row), replace with the real UUID row
  // on success, remove exactly the temp row on failure. The CREATE button is
  // the busy control while the insert returns the id.
  function handleCreate() {
    if (!session || !user || creating) return;
    const trimmed = sanitizeCode(code.trim());
    const amt = Number(amount);
    if (trimmed.length < 3) { setError('Voucher codes need at least 3 characters.'); return; }
    if (!Number.isFinite(amt) || amt <= 0) { setError('Enter a discount amount greater than zero.'); return; }
    if (kind === 'percent' && amt > 100) { setError('Percentage discounts can be at most 100%.'); return; }
    if (vouchers.some(v => v.code === trimmed)) { setError(`Code ${trimmed} already exists on this conference.`); return; }
    const maxRed = maxRedemptions.trim() === '' ? null : Math.floor(Number(maxRedemptions));
    if (maxRed !== null && (!Number.isFinite(maxRed) || maxRed < 1)) { setError('Max redemptions must be a whole number of at least 1.'); return; }
    const expiresAt = expiry ? new Date(`${expiry}T23:59:59`).toISOString() : null;

    setError('');
    clearErr('financials-vouchers');
    setCreating(true);

    const tempId = `temp-${Date.now()}`;
    const optimistic: Voucher = {
      id: tempId, code: trimmed, kind, amount: amt,
      currency: kind === 'flat' ? conference.fee_currency : null,
      max_redemptions: maxRed, redeemed_count: 0,
      expires_at: expiresAt, active, created_at: new Date().toISOString(),
    };
    setVouchers(cur => [optimistic, ...cur]);

    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const { data, error: insertError } = await supabase
        .from('vouchers')
        .insert({
          scope: 'conference',
          conference_id: conference.id,
          code: trimmed,
          kind,
          amount: amt,
          currency: kind === 'flat' ? conference.fee_currency : null,
          max_redemptions: maxRed,
          expires_at: expiresAt,
          active,
          created_by: user.id,
        })
        .select('id, code, kind, amount, currency, max_redemptions, redeemed_count, expires_at, active, created_at')
        .single();
      if (insertError || !data) throw insertError ?? new Error('insert returned no row');

      // Swap the temp row for the real one (real UUID enables row actions).
      setVouchers(cur => cur.map(v => (v.id === tempId ? (data as Voucher) : v)));
      // Reset the form for the next code.
      setCode(''); setAmount(''); setMaxRedemptions(''); setExpiry(''); setActive(true);
    })()
      .catch((e: unknown) => {
        setVouchers(cur => cur.filter(v => v.id !== tempId));
        const isDuplicate = typeof e === 'object' && e !== null && (e as { code?: string }).code === '23505';
        notifyErr(isDuplicate
          ? `Code ${trimmed} is already taken, try another.`
          : 'Could not create the voucher, it was removed from the list. Please try again.', 'financials-vouchers');
      })
      .finally(() => setCreating(false));
  }

  // ── Toggle active, optimistic flip, exact revert on failure.
  function handleToggleActive(v: Voucher) {
    if (!session || busyIds.has(v.id) || v.id.startsWith('temp-')) return;
    const prev = v.active;
    setError('');
    clearErr('financials-vouchers');
    markBusy(v.id, true);
    setVouchers(cur => cur.map(x => (x.id === v.id ? { ...x, active: !prev } : x)));

    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const { data, error: updateError } = await supabase
        .from('vouchers')
        .update({ active: !prev })
        .eq('id', v.id)
        .eq('scope', 'conference')
        .eq('conference_id', conference.id)
        .select('id');
      if (updateError) throw updateError;
      if (!data || data.length !== 1) throw new Error('voucher not updated');
    })()
      .catch((e: unknown) => {
        setVouchers(cur => cur.map(x => (x.id === v.id ? { ...x, active: prev } : x)));
        notifyErr(friendlyError(e, `Could not ${prev ? 'stop offering' : 'offer again'} ${v.code}. The change was reverted.`), 'financials-vouchers');
      })
      .finally(() => markBusy(v.id, false));
  }

  // ── Delete, only at 0 redemptions (redeemed vouchers deactivate instead,
  // so redemption history stays intact). Confirm first, optimistic remove,
  // restore the exact row on failure.
  function startEdit(v: Voucher) {
    setAskingId(null);
    setEditId(v.id);
    setECode(v.code);
    setEKind(v.kind);
    setEAmount(String(v.amount));
    setEMax(v.max_redemptions === null ? '' : String(v.max_redemptions));
    setEExpiry(v.expires_at ? new Date(v.expires_at).toISOString().slice(0, 10) : '');
    setEErr('');
  }

  /** Edit in place: only the fields that changed; a used voucher keeps its code and discount (trigger aa_voucher_guard). */
  async function saveEdit(v: Voucher) {
    if (!session || eBusy) return;
    const patch: Partial<Voucher> = {};
    const max = eMax.trim() === '' ? null : Number(eMax);
    if (max !== null && (!Number.isInteger(max) || max < 1)) { setEErr('The limit must be a whole number above zero, or empty for no limit.'); return; }
    if (max !== v.max_redemptions) patch.max_redemptions = max;
    const exp = eExpiry ? new Date(`${eExpiry}T23:59:59`).toISOString() : null;
    if ((exp ?? '') !== (v.expires_at ? new Date(`${new Date(v.expires_at).toISOString().slice(0, 10)}T23:59:59`).toISOString() : '')) patch.expires_at = exp;
    if (v.redeemed_count === 0) {
      const c = sanitizeCode(eCode.trim());
      if (c.length < 3) { setEErr('The code needs at least 3 letters or numbers.'); return; }
      const amt = Number(eAmount);
      if (!Number.isFinite(amt) || amt <= 0) { setEErr('Enter an amount greater than zero.'); return; }
      if (eKind === 'percent' && amt > 100) { setEErr('Percentage discounts can be at most 100%.'); return; }
      if (c !== v.code) patch.code = c;
      if (eKind !== v.kind) { patch.kind = eKind; patch.currency = eKind === 'flat' ? conference.fee_currency : null; }
      if (amt !== v.amount) patch.amount = amt;
    }
    if (Object.keys(patch).length === 0) { setEditId(null); return; }
    setEBusy(true);
    setEErr('');
    try {
      const supabase = getAuthedClient(session.access_token);
      const { data, error: updateError } = await supabase
        .from('vouchers')
        .update(patch)
        .eq('id', v.id)
        .eq('scope', 'conference')
        .eq('conference_id', conference.id)
        .select('id');
      if (updateError || !data || data.length !== 1) { setEErr(friendlyError(updateError, `Could not save ${v.code}. Please try again.`)); return; }
      setVouchers(cur => cur.map(x => (x.id === v.id ? { ...x, ...patch } : x)));
      setEditId(null);
    } catch (e) {
      setEErr(friendlyError(e, `Could not save ${v.code}. Please try again.`));
    } finally {
      setEBusy(false);
    }
  }

  function handleDelete(v: Voucher) {
    if (!session || busyIds.has(v.id) || v.id.startsWith('temp-') || v.redeemed_count > 0) return;
    setAskingId(null);
    setError('');
    clearErr('financials-vouchers');
    markBusy(v.id, true);
    setVouchers(cur => cur.filter(x => x.id !== v.id));

    (async () => {
      const supabase = getAuthedClient(session.access_token);
      const { data, error: deleteError } = await supabase
        .from('vouchers')
        .delete()
        .eq('id', v.id)
        .eq('scope', 'conference')
        .eq('conference_id', conference.id)
        .eq('redeemed_count', 0) // server-side guard against a racing redemption
        .select('id');
      if (deleteError) throw deleteError;
      if (!data || data.length !== 1) throw new Error('voucher not deleted');
    })()
      .catch((e: unknown) => {
        setVouchers(cur => [v, ...cur.filter(x => x.id !== v.id)]);
        notifyErr(friendlyError(e, `Could not delete ${v.code}. Please try again.`), 'financials-vouchers');
      })
      .finally(() => markBusy(v.id, false));
  }

  const symbol = currencySymbol(conference.fee_currency);
  const codeValid = sanitizeCode(code.trim()).length >= 3;
  const amountValid = Number(amount) > 0 && (kind !== 'percent' || Number(amount) <= 100);
  const canCreate = codeValid && amountValid && !creating;

  // Search is a plain, case-insensitive substring on the code.
  const PAGE_SIZE = 12;
  const filtered = useMemo(() => {
    const q = query.trim().toUpperCase().replace(/\s+/g, '');
    if (!q) return vouchers;
    return vouchers.filter(v => v.code.toUpperCase().includes(q));
  }, [vouchers, query]);
  const visible = showAll || query.trim() ? filtered : filtered.slice(0, PAGE_SIZE);
  const hiddenCount = filtered.length - visible.length;

  return (
    <section className={bare ? undefined : 'mt-8'}>
      {/* Section header */}
      {!bare && (
      <div className="flex items-center gap-3 mb-4">
          <NeuIconDisc gradient={NEU_GRADIENTS.gold} icon={Ticket} emoji="Ticket" size={36} />
          <div>
            <h2 style={{ fontFamily: OUTFIT, fontWeight: 900, fontSize: 18, color: NEU.ink, lineHeight: 1.15 }}>
              Vouchers
            </h2>
            <p style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.inkSoft }}>
              {`Discount codes scoped to ${conference.acronym} only.`}
            </p>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold mb-3" style={{ color: '#8B2020', fontFamily: OUTFIT }}>
          {error}
        </p>
      )}

      {/* ── Create card ── */}
      <NeuCard style={{ padding: '18px 20px' }}>
        <p style={{ ...fieldLabelStyle, fontSize: 14, fontWeight: 800, color: NEU.ink, marginBottom: 12 }}>New Voucher</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Code + generate */}
          <div className="lg:col-span-2">
            <label htmlFor="voucher-code" style={fieldLabelStyle}>Code</label>
            <div className="flex items-center gap-2">
              <input
                id="voucher-code"
                type="text"
                value={code}
                onChange={e => setCode(sanitizeCode(e.target.value))}
                placeholder="EARLYBIRD"
                spellCheck={false}
                style={{ ...inputStyle, letterSpacing: '0.08em', fontWeight: 800 }}
              />
              <button
                type="button"
                onClick={() => setCode(generateCode())}
                aria-label="Generate a random code"
                className="inline-flex items-center gap-1.5 flex-shrink-0 focus:outline-none"
                style={{
                  padding: '8px 14px', minHeight: 36, borderRadius: 999, border: 'none', cursor: 'pointer',
                  backgroundColor: NEU.surface, boxShadow: NEU.outSm, color: NEU.forest,
                  fontFamily: OUTFIT, fontSize: 13, fontWeight: 800,
                  transition: `box-shadow 200ms ${EASE}`,
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSmHover; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = NEU.outSm; }}
              >
                <Dices size={15} strokeWidth={1.5} aria-hidden="true" />
                Generate
              </button>
            </div>
          </div>

          {/* Kind toggle */}
          <div>
            <span style={fieldLabelStyle}>Code Type</span>
            <div className="flex items-center gap-2 flex-wrap" style={{ paddingTop: 3 }}>
              <NeuPill active={kind === 'percent'} gradient={NEU_GRADIENTS.forest} onClick={() => setKind('percent')}>
                Percent
              </NeuPill>
              <NeuPill active={kind === 'flat'} gradient={NEU_GRADIENTS.forest} onClick={() => setKind('flat')}>
                Flat {conference.fee_currency}
              </NeuPill>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label htmlFor="voucher-amount" style={fieldLabelStyle}>
              {kind === 'percent' ? 'Amount (%)' : `Amount (${symbol || conference.fee_currency})`}
            </label>
            <div className="relative">
              <input
                id="voucher-amount"
                type="number"
                min={kind === 'percent' ? 1 : 0.01}
                max={kind === 'percent' ? 100 : undefined}
                step={kind === 'percent' ? 1 : 0.01}
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder={kind === 'percent' ? '20' : '10'}
                style={{ ...inputStyle, paddingRight: 34 }}
              />
              <span
                className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, color: NEU.muted }}
              >
                {kind === 'percent' ? '%' : symbol || conference.fee_currency}
              </span>
            </div>
          </div>

          {/* Max redemptions */}
          <div>
            <label htmlFor="voucher-max" style={fieldLabelStyle}>Max Uses (Optional)</label>
            <input
              id="voucher-max"
              type="number"
              min={1}
              step={1}
              value={maxRedemptions}
              onChange={e => setMaxRedemptions(e.target.value)}
              placeholder="Unlimited"
              style={inputStyle}
            />
          </div>

          {/* Expiry */}
          <div>
            <label htmlFor="voucher-expiry" style={fieldLabelStyle}>Expiry Date (Optional)</label>
            <DatePicker
              futureOnly
              value={expiry}
              onChange={setExpiry}
              min={new Date().toISOString().slice(0, 10)}
              placeholder="No expiry"
            />
          </div>

          {/* Active toggle + create */}
          <div className="lg:col-span-2 flex items-end justify-between gap-3 flex-wrap">
            <div>
              <span style={fieldLabelStyle}>Status</span>
              <div className="flex items-center gap-2" style={{ paddingTop: 3 }}>
                <NeuPill active={active} gradient={NEU_GRADIENTS.green} onClick={() => setActive(true)}>
                  Active
                </NeuPill>
                <NeuPill active={!active} gradient={NEU_GRADIENTS.amber} onClick={() => setActive(false)}>
                  Inactive
                </NeuPill>
              </div>
            </div>
            <NeuButton icon={Plus} onClick={handleCreate} disabled={!canCreate}>
              {creating ? 'Creating…' : 'Create voucher'}
            </NeuButton>
          </div>
        </div>
      </NeuCard>

      {/* ── Voucher list ── */}
      <div className="mt-4">
        {/* Search, only once there are enough codes for the list to be hard
            to read. 59 ambassador codes in one column is not a list anyone
            can find a name in. */}
        {!loading && vouchers.length > PAGE_SIZE && (
          <div className="mb-3 flex items-center gap-2">
            <div className="relative flex-1 min-w-0" style={{ maxWidth: 340 }}>
              <Search
                size={14}
                strokeWidth={2.4}
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: NEU.muted }}
              />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search codes"
                aria-label="Search voucher codes"
                spellCheck={false}
                style={{ ...inputStyle, paddingLeft: 32, letterSpacing: '0.04em' }}
              />
            </div>
            <span style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 700, color: NEU.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
              {filtered.length} of {vouchers.length}
            </span>
          </div>
        )}
        {loading ? (
          <NeuInset small className="animate-pulse" style={{ height: 64 }}><span /></NeuInset>
        ) : vouchers.length === 0 ? (
          <NeuInset className="flex flex-col items-center text-center px-6 py-8">
            <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.ink }}>
              No vouchers yet
            </p>
            <p className="mt-1 max-w-sm" style={{ fontFamily: OUTFIT, fontSize: 11.5, color: NEU.muted, lineHeight: 1.55 }}>
              Create your first code above, early-bird discounts and partner codes are the usual starting points.
            </p>
          </NeuInset>
        ) : filtered.length === 0 ? (
          <NeuInset className="px-6 py-6 text-center">
            <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>
              No code matches {query.trim()}
            </p>
          </NeuInset>
        ) : (
          <div className="flex flex-col gap-2.5">
            {visible.map(v => {
              const rowBusy = busyIds.has(v.id) || v.id.startsWith('temp-');
              const expired = !!v.expires_at && new Date(v.expires_at).getTime() < now;
              const exhausted = v.max_redemptions !== null && v.redeemed_count >= v.max_redemptions;
              const live = v.active && !expired && !exhausted;
              return (
                <NeuCard key={v.id} style={{ padding: '12px 16px', opacity: rowBusy ? 0.6 : live ? 1 : 0.78 }}>
                  <div className="flex items-center gap-3 flex-wrap">
                    {/* Code */}
                    <span
                      style={{
                        fontFamily: OUTFIT, fontWeight: 900, fontSize: 14, color: NEU.ink,
                        letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums', minWidth: 110,
                      }}
                    >
                      {v.code}
                    </span>

                    {/* The discount, plain text */}
                    <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: NEU.ink, fontVariantNumeric: 'tabular-nums' }}>
                      {discountLabel(v, displayCurrency)}
                    </span>

                    {/* Redemptions */}
                    <span className="inline-flex items-center gap-2" style={{ minWidth: 120 }}>
                      <span style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 600, color: NEU.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
                        {usesLabel(v)}
                      </span>
                      {v.max_redemptions !== null && (
                        <NeuProgress
                          value={v.redeemed_count}
                          max={v.max_redemptions}
                          height={7}
                          gradient={exhausted ? NEU_GRADIENTS.amber : NEU_GRADIENTS.forest}
                          style={{ width: 64 }}
                        />
                      )}
                      {exhausted && (
                        <span className="inline-flex items-center gap-1" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: '#9A6B2F' }}>
                          <Ban size={14} strokeWidth={1.5} aria-hidden="true" />
                          Full
                        </span>
                      )}
                    </span>

                    {/* Expiry */}
                    <span style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 600, color: expired ? '#8B2020' : NEU.muted, fontVariantNumeric: 'tabular-nums' }}>
                      {v.expires_at ? `${expired ? 'Expired' : 'Expires'} ${formatExpiry(v.expires_at)}` : 'No expiry'}
                    </span>

                    <span className="flex-1" />

                    {/* Actions (prompt 38): Edit, Stop offering / Offer again, Delete while never used. */}
                    {!v.active && <span style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.muted }}>Stopped</span>}
                    {askingId === v.id ? (
                      <span role="alertdialog" aria-label={`Delete ${v.code}`} className="flex items-center gap-3 flex-wrap" style={{ fontFamily: OUTFIT, fontSize: 13 }}>
                        <span style={{ color: NEU.ink }}>Delete {v.code}?</span>
                        <button type="button" disabled={rowBusy} onClick={() => handleDelete(v)} className="focus:outline-none" style={{ ...vLink, color: '#8B2020' }}>Delete</button>
                        <button type="button" onClick={() => setAskingId(null)} className="focus:outline-none" style={vLink}>Cancel</button>
                      </span>
                    ) : editId !== v.id && (
                      <span className="flex items-center gap-3 flex-wrap">
                        <button type="button" disabled={rowBusy} onClick={() => startEdit(v)} className="focus:outline-none" style={vLink}>Edit</button>
                        <button type="button" disabled={rowBusy} onClick={() => handleToggleActive(v)} className="focus:outline-none" style={vLink}>
                          {v.active ? 'Stop offering' : 'Offer again'}
                        </button>
                        {v.redeemed_count === 0 && (
                          <button type="button" disabled={rowBusy} onClick={() => { setEditId(null); setAskingId(v.id); }} className="focus:outline-none" style={{ ...vLink, color: '#8B2020' }}>Delete</button>
                        )}
                      </span>
                    )}
                  </div>
                  {editId === v.id && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" style={{ marginTop: 12 }}>
                      {v.redeemed_count === 0 ? (
                        <>
                          <div>
                            <label htmlFor={`v-edit-code-${v.id}`} style={fieldLabelStyle}>Code</label>
                            <input id={`v-edit-code-${v.id}`} type="text" value={eCode} onChange={e => setECode(sanitizeCode(e.target.value))} style={inputStyle} />
                          </div>
                          <div>
                            <span style={fieldLabelStyle}>Discount</span>
                            <div className="flex items-stretch gap-2 flex-wrap">
                              {(['percent', 'flat'] as const).map(k => (
                                <button key={k} type="button" onClick={() => setEKind(k)} className="focus:outline-none"
                                  style={{ ...vLink, textDecoration: eKind === k ? 'underline' : 'none', color: eKind === k ? NEU.forest : NEU.muted }}>
                                  {k === 'percent' ? 'Percent' : `Amount (${conference.fee_currency})`}
                                </button>
                              ))}
                              <input aria-label="Discount amount" type="number" min={0.01} step="0.01" value={eAmount} onChange={e => setEAmount(e.target.value)} style={{ ...inputStyle, maxWidth: 160 }} />
                            </div>
                          </div>
                        </>
                      ) : (
                        <p className="sm:col-span-2" style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, margin: 0 }}>
                          {v.code} · {discountLabel(v, displayCurrency)}. Used {v.redeemed_count} {v.redeemed_count === 1 ? 'time' : 'times'}, so the code and discount are locked.
                        </p>
                      )}
                      <div>
                        <label htmlFor={`v-edit-max-${v.id}`} style={fieldLabelStyle}>Max Uses (Optional)</label>
                        <input id={`v-edit-max-${v.id}`} type="number" min={1} step={1} value={eMax} onChange={e => setEMax(e.target.value)} placeholder="No limit" style={inputStyle} />
                      </div>
                      <div>
                        <span style={fieldLabelStyle}>Expiry Date (Optional)</span>
                        <DatePicker futureOnly value={eExpiry} onChange={setEExpiry} min={new Date().toISOString().slice(0, 10)} placeholder="No expiry" />
                      </div>
                      {eErr && <p role="alert" className="sm:col-span-2" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: '#8B2020', margin: 0 }}>{eErr}</p>}
                      <div className="sm:col-span-2 flex items-center gap-3">
                        <NeuButton onClick={() => { void saveEdit(v); }} disabled={eBusy}>{eBusy ? 'Saving' : 'Save'}</NeuButton>
                        <button type="button" onClick={() => setEditId(null)} className="focus:outline-none" style={vLink}>Cancel</button>
                      </div>
                    </div>
                  )}
                </NeuCard>
              );
            })}
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="self-start focus:outline-none"
                style={{
                  marginTop: 2, padding: 0, background: 'none', border: 'none', cursor: 'pointer',
                  fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.forest,
                  textDecoration: 'underline', textUnderlineOffset: 3,
                }}
              >
                Show all {filtered.length} codes
              </button>
            )}
          </div>
        )}
      </div>

      {/* Footnote */}
      <p className="mt-3" style={{ fontFamily: OUTFIT, fontSize: 10.5, color: NEU.inkSoft, lineHeight: 1.6 }}>
        Payers enter the code when they pay.
      </p>

    </section>
  );
}
