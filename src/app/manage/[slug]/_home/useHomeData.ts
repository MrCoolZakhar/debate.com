'use client';

// The finished dashboard's own reads, asked once per visit and only when that
// dashboard shows (never while the set-up steps are on screen): four head
// counts of invoices, where allocations sit, the visits summary and the prices
// of what the Store sells. No timers.

import { countryShortName } from '../allocations/displayNames';
import { useEffect, useState } from 'react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { fetchMarketingCatalog, salePrice, type MarketingCatalog } from '@/lib/marketing';
import type { TrafficSummary } from '@/components/conferences/TrafficSourcesCard';

/** null while reading; 'none' when this person may not see it or it failed. */
export type Loaded<T> = T | null | 'none';

export interface HomeOffer {
  key: string;
  name: string;
  line: string;
  img: string;
  position?: string;
  /** Credits now, and the full price when a sale is on. null = free. */
  price: number | null;
  full: number | null;
  href: string;
  external?: boolean;
}

export interface HomeReads {
  /** Delegate places paid for, and still to pay. */
  bills: Loaded<{ paid: number; open: number }>;
  /** Allocations per committee id. */
  given: Loaded<Record<string, number>>;
  traffic: Loaded<TrafficSummary>;
  offers: Loaded<HomeOffer[]>;
}

const EMPTY: HomeReads = { bills: null, given: null, traffic: null, offers: null };

// The same sheet the Store and the set-up card open.
const SPONSOR_LIST_URL = 'https://docs.google.com/spreadsheets/d/1KxwXAq_OheccHdwEhF4fu0X_4aLBQndssaDhOmhp1iM/edit?usp=drivesdk';

type Price = { placement: string; day_price: number; week_price: number };

function offersOf(slug: string, prices: Price[], catalog: MarketingCatalog | null): HomeOffer[] {
  const store = `/manage/${slug}/store`;
  const out: HomeOffer[] = [];
  const explore = prices.find(p => p.placement === 'explore');
  if (explore) {
    out.push({
      key: 'explore', name: '1 week on Explore', line: 'First in the list', img: '/onboarding/globe-01.webp', position: '50% 55%',
      price: salePrice(explore.week_price, catalog?.sale), full: explore.week_price, href: `${store}?open=spotlight:explore`,
    });
  }
  const story = catalog?.social.find(s => s.package === 'story');
  if (story) out.push({ key: 'story', name: '1 Instagram story', line: 'We design it with you', img: '/store/instagram-packs.jpg', price: story.price, full: story.credits, href: `${store}?open=instagram` });
  const mail = catalog?.email.find(e => e.scope === 'country' && e.available) ?? catalog?.email.find(e => e.available);
  if (mail) {
    out.push({
      key: 'email', name: mail.scope === 'world' || !mail.target ? 'Email to all MUNers' : `Email to all ${mail.scope === 'country' ? countryShortName(mail.target) : mail.target} delegates`, line: 'To people who go to MUNs', img: '/store/email-packs.jpg',
      price: mail.price, full: mail.credits, href: `${store}?open=email`,
    });
  }
  out.push({ key: 'sponsors', name: 'List of 300 MUN sponsors', line: 'Who gives money, and how to ask', img: '/onboarding/handshake-01.webp', price: null, full: null, href: SPONSOR_LIST_URL, external: true });
  return out;
}

export function useHomeData(conferenceId: string, slug: string, on: boolean): HomeReads {
  const [reads, setReads] = useState<HomeReads>(EMPTY);

  useEffect(() => {
    if (!on) return;
    let alive = true;
    const put = (part: Partial<HomeReads>) => { if (alive) setReads(prev => ({ ...prev, ...part })); };
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || !alive) return;

      // Places paid for, from the invoices themselves (never payment_status). A delegate's own
      // fee is one place; a delegation's spot is one place; "covered by" lines are those same
      // spots seen from the delegate's side, so they are left out.
      const own = (status: string[]) => client
        .from('invoices')
        .select('id, applications!invoices_application_id_fkey!inner(role, status)', { count: 'exact', head: true })
        .eq('conference_id', conferenceId).eq('kind', 'role_fee').in('status', status)
        .or('label.is.null,label.not.ilike."covered by*"')
        .in('applications.role', ['delegate', 'head-delegate'])
        // An open fee is a delegate coming only once they are accepted: never someone still
        // under review or waiting for their payment (GMC 4.0, 23 Dec 2026).
        .in('applications.status', status.includes('open') ? ['accepted', 'assigned', 'checked-in'] : ['submitted', 'accepted', 'assigned', 'checked-in']);
      const spots = (status: string) => client
        .from('invoices').select('id', { count: 'exact', head: true })
        .eq('conference_id', conferenceId).eq('kind', 'pledge_spot').eq('status', status);
      void Promise.all([own(['settled', 'waived']), spots('settled'), own(['open']), spots('open')]).then(r => {
        if (r.some(x => x.error)) { put({ bills: 'none' }); return; }
        put({ bills: { paid: (r[0].count ?? 0) + (r[1].count ?? 0), open: (r[2].count ?? 0) + (r[3].count ?? 0) } });
      });

      void fetchAllRows<{ conference_committee_id: string | null }>((from, to) => client
        .from('conference_allocations').select('conference_committee_id')
        .eq('conference_id', conferenceId).order('id', { ascending: true }).range(from, to),
      ).then(r => {
        if (r.error) { put({ given: 'none' }); return; }
        const by: Record<string, number> = {};
        for (const a of r.data ?? []) if (a.conference_committee_id) by[a.conference_committee_id] = (by[a.conference_committee_id] ?? 0) + 1;
        put({ given: by });
      });

      void Promise.resolve(client.rpc('conference_traffic_summary', { p_conference: conferenceId })).then(({ data, error }) => {
        const d = data as ({ ok: boolean } & TrafficSummary) | null;
        put({ traffic: error || !d?.ok ? 'none' : d });
      });

      void Promise.all([
        client.from('spotlight_placements').select('placement, day_price, week_price'),
        fetchMarketingCatalog(conferenceId).catch(() => null),
      ]).then(([p, catalog]) => put({ offers: offersOf(slug, (p.data ?? []) as Price[], catalog) }));
    })();
    return () => { alive = false; };
  }, [conferenceId, slug, on]);

  return reads;
}
