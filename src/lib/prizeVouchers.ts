// Prize vouchers (Christian, 5 Dec 2026): conference vouchers a person won (competitive MUNillion, later the
// advent's $10 and $50), shown in Manage account > Gifts and Codes. The database is the truth
// (migrations prize_vouchers, prize_vouchers_delegate_fees_only): my_prize_vouchers lists them,
// prize_voucher_conferences lists where one can be used, and request_prize_voucher marks it requested and
// emails the team (reply-to is the person). The client sends no email. Read once when the page loads.

import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { UserFacingError, friendlyError } from '@/lib/friendlyError';

export type PrizeVoucherStatus = 'ready' | 'requested' | 'used' | 'lapsed';

export interface PrizeVoucher {
  id: string;
  amount_usd: number;
  title: string;
  status: PrizeVoucherStatus;
  requested_at: string | null;
  used_at: string | null;
  expires_at: string | null;
  created_at: string | null;
  already_paid: boolean | null;
  conference: { name: string; acronym: string | null; slug: string | null; logo_url: string | null } | null;
}

export interface VoucherConference {
  application_id: string;
  role: string;
  status: string;
  name: string;
  acronym: string | null;
  slug: string | null;
  logo_url: string | null;
  start_date: string | null;
  end_date: string | null;
  city: string | null;
  country: string | null;
}

const SESSION_EXPIRED = 'Your session has expired. Refresh the page and sign in again.';

async function call(fn: string, args: Record<string, unknown> | undefined, fallback: string): Promise<unknown> {
  try {
    const c = await getFreshAuthedClient();
    if (!c) throw new UserFacingError(SESSION_EXPIRED);
    const { data, error } = args ? await c.rpc(fn, args) : await c.rpc(fn);
    if (error) throw new UserFacingError(friendlyError(error, fallback));
    return data;
  } catch (e) {
    throw new UserFacingError(friendlyError(e, fallback));
  }
}

const STATUSES: PrizeVoucherStatus[] = ['ready', 'requested', 'used', 'lapsed'];
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

export async function fetchPrizeVouchers(): Promise<PrizeVoucher[]> {
  const data = await call('my_prize_vouchers', undefined, 'Could not load your vouchers. Refresh the page to try again.');
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw): PrizeVoucher[] => {
    const o = (raw ?? {}) as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.amount_usd !== 'number') return [];
    const conf = o.conference && typeof o.conference === 'object' ? o.conference as Record<string, unknown> : null;
    return [{
      id: o.id,
      amount_usd: o.amount_usd,
      title: str(o.title) ?? 'Conference voucher',
      status: STATUSES.includes(o.status as PrizeVoucherStatus) ? (o.status as PrizeVoucherStatus) : 'ready',
      requested_at: str(o.requested_at),
      used_at: str(o.used_at),
      expires_at: str(o.expires_at),
      created_at: str(o.created_at),
      already_paid: typeof o.already_paid === 'boolean' ? o.already_paid : null,
      conference: conf && typeof conf.name === 'string'
        ? { name: conf.name, acronym: str(conf.acronym), slug: str(conf.slug), logo_url: str(conf.logo_url) }
        : null,
    }];
  });
}

export async function fetchVoucherConferences(): Promise<VoucherConference[]> {
  const data = await call('prize_voucher_conferences', undefined, 'Could not load your conferences. Try again.');
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw): VoucherConference[] => {
    const o = (raw ?? {}) as Record<string, unknown>;
    if (typeof o.application_id !== 'string' || typeof o.name !== 'string') return [];
    return [{
      application_id: o.application_id,
      role: str(o.role) ?? 'delegate',
      status: str(o.status) ?? '',
      name: o.name,
      acronym: str(o.acronym),
      slug: str(o.slug),
      logo_url: str(o.logo_url),
      start_date: str(o.start_date),
      end_date: str(o.end_date),
      city: str(o.city),
      country: str(o.country),
    }];
  });
}

const REASONS: Record<string, string> = {
  already_used: 'This voucher has already been used.',
  expired: 'This voucher has expired.',
  not_eligible: "This conference can't take the voucher. Pick another one.",
};
const REQUEST_FAILED = 'Could not send your request. Please try again.';

export async function requestPrizeVoucher(voucherId: string, applicationId: string, alreadyPaid: boolean, message: string): Promise<void> {
  const data = await call('request_prize_voucher', {
    p_voucher: voucherId, p_application: applicationId, p_already_paid: alreadyPaid, p_message: message,
  }, REQUEST_FAILED);
  const o = (data ?? {}) as { ok?: unknown; reason?: unknown };
  if (o.ok === true) return;
  throw new UserFacingError(REASONS[typeof o.reason === 'string' ? o.reason : ''] ?? REQUEST_FAILED);
}
