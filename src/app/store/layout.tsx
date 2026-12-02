import type { ReactNode } from 'react';
import { unstable_cache } from 'next/cache';
import { supabase } from '@/lib/supabase';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { GotAQuestion, StoreStyles } from '@/components/store/storeKit';
import StoreShell from '@/components/store/StoreShell';

// ── The Store shell (prompt 85, 27 Nov 2026) ────────────────────────────────
// Black edge to edge (Christmas red while Motion to Gift runs, StoreShell) (the owner's exception to the ivory page rule, CLAUDE.md
// section 8): the site nav in its overlay tone on a black band, the page, the
// Got a question box, then the site footer (the crawl path every public page
// carries). Each page mounts its own sticky StoreBar, because on /store it
// sits under the sale hero.

// The running sale, read on the server with the same anon read /api/store-sale uses,
// shared for 60 seconds, so the sale look paints on the first frame (prompt 17).
// A failed read is null: the browser read then decides, as before.
const readRunningSale = unstable_cache(
  async (): Promise<unknown> => {
    const { data, error } = await supabase.rpc('store_sale_now');
    if (error) throw error;
    return data ?? null;
  },
  ['store-sale-now'],
  { revalidate: 60 },
);

export const revalidate = 60;

export default async function StoreLayout({ children }: { children: ReactNode }) {
  let initialSale: unknown = null;
  try { initialSale = await readRunningSale(); } catch { initialSale = null; }
  return (
    // StoreShell is the root div (overflow-x clip; gv-xmas while Motion to Gift runs).
    <StoreShell initialSale={initialSale}>
      <StoreStyles />
      <div className="gv-s-navband">
        <SiteNav overlay />
      </div>
      <main style={{ flex: '1 1 auto', minWidth: 0 }}>{children}</main>
      <GotAQuestion />
      <SiteFooter />
    </StoreShell>
  );
}
