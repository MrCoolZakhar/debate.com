'use client';

/**
 * Shell for every route under /manage/[slug]/financials (1 Oct 2026, prompt 92).
 * The tabs are gone: the dashboard (the base route) draws its own header with
 * the key numbers and the display-currency picker, and History, Invoices and
 * Settings are reached from its cards (Financial aid too, since 9 Oct 2026). Those get a back
 * button, the title and the same picker here. The display currency
 * lives in FinancialsCurrencyProvider (shared.tsx) for all of them.
 */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { FinancialsCurrencyProvider } from './shared';
import ConferenceCurrencyChip from './ConferenceCurrencyChip';

// Each sub-page names itself, one line and nothing under it (Peter, 23 Dec 2026). `noCurrency`
// hides the display-currency picker on a page that shows no money of its own (Financial aid).
const SUB_PAGES: Record<string, { title: string; noCurrency?: boolean }> = {
  invoices: { title: 'Invoices' },
  history: { title: 'Transactions' },
  receipts: { title: 'Receipts' },
  aid: { title: 'Financial Aid', noCurrency: true },
};

function SubPageHeader({ slug, section }: { slug: string; section: string }) {
  const sub = SUB_PAGES[section] ?? { title: 'Financials' };
  return (
    <div className="gv-title">
      <div className="flex items-center min-w-0" style={{ gap: 12 }}>
        <Link
          href={`/manage/${slug}/financials`}
          aria-label="Back to Financials"
          className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-white text-[#1C1410] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
        >
          <ArrowLeft size={19} strokeWidth={2.4} aria-hidden />
        </Link>
        <h1>{sub.title}</h1>
      </div>
      {!sub.noCurrency && <ConferenceCurrencyChip />}
    </div>
  );
}

export default function FinancialsLayout({ children }: { children: React.ReactNode }) {
  const { conference } = useManage();
  const pathname = usePathname();
  if (!conference) return null;
  const base = `/manage/${conference.slug}/financials`;
  const isDashboard = pathname === base || pathname === `${base}/`;
  const section = (pathname ?? '').slice(base.length + 1).split('/')[0] ?? '';

  return (
    <FinancialsCurrencyProvider conference={conference}>
      <div className="gv-page">
        {/* Full width of the manage content area, like the Store (owner, 8 Oct 2026). */}
        <div>
          {!isDashboard && <SubPageHeader slug={conference.slug} section={section} />}
          {children}
        </div>
      </div>
    </FinancialsCurrencyProvider>
  );
}
