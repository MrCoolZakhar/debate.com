'use client';

// The rail of a conference that is over (owner, 22 Dec 2026): it says so and gives ONE button, to
// the next edition when there is one (src/lib/nextEdition.ts). The server works that out so the link
// is in the page's HTML; the browser asks again, because that HTML can be a day old and adding the
// next edition does not refresh the old edition's page.

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
import { ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { findNextEdition, type EditionSource, type NextEdition } from '@/lib/nextEdition';

const FONT = 'var(--font-brand), sans-serif';

export default function EndedEdition({ conference, initialNext, children }: {
  conference: EditionSource;
  initialNext: NextEdition | null;
  /** What to offer when there is no next edition (a listing's own website). */
  children?: React.ReactNode;
}) {
  const [next, setNext] = useState<NextEdition | null>(initialNext);
  const { id, full_name, acronym, city, country, start_date, end_date, dates_tbd } = conference;

  useEffect(() => {
    let cancelled = false;
    void findNextEdition(supabase, { id, full_name, acronym, city, country, start_date, end_date, dates_tbd }).then((found) => {
      if (!cancelled && found !== undefined) setNext(found);
    });
    return () => { cancelled = true; };
  }, [id, full_name, acronym, city, country, start_date, end_date, dates_tbd]);

  if (!next && children) return <>{children}</>;
  return (
    <div
      className="rounded-[20px] p-6"
      style={{ backgroundColor: '#FFFFFF', boxShadow: '0 1px 2px rgba(90,67,32,0.08), 0 14px 34px -16px rgba(90,67,32,0.32)' }}
    >
      <p className="font-bold" style={{ color: '#1C1410', fontFamily: FONT, margin: 0, fontSize: 19, lineHeight: 1.2 }}>
        This Edition Has Ended
      </p>
      {next && (
        <Link
          href={`/conferences/${next.slug}`}
          className="mt-4 flex items-center justify-center gap-2 w-full rounded-xl py-3.5 font-bold text-[15px] transition-[filter,transform] hover:brightness-105 active:scale-[0.98] focus:outline-none focus-visible:ring-2"
          style={{ backgroundColor: 'var(--gv-accent-light)', color: '#1C1410', fontFamily: FONT, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 1px 2px rgba(60,44,10,0.25)', textDecoration: 'none' }}
        >
          See the {next.year ?? 'next'} edition
          <ArrowRight size={18} strokeWidth={1.5} aria-hidden />
        </Link>
      )}
    </div>
  );
}
