// The one heading of every organiser page (Peter, 23 Dec 2026: "just Allocations,
// that's it, and move everything up"): the page's name, its actions on the same
// line, nothing above it and nothing under it. The conference's name is already
// in the top bar. Pages sit in `gv-page` (CHROME_CSS in layout.tsx).

import type { ReactNode } from 'react';

export default function PageTitle({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="gv-title">
      <h1>{title}</h1>
      {children && <div className="gv-title-side">{children}</div>}
    </header>
  );
}
