import type { ReactNode } from 'react';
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

export default function StoreLayout({ children }: { children: ReactNode }) {
  return (
    // StoreShell is the root div (overflow-x clip; gv-xmas while Motion to Gift runs).
    <StoreShell>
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
