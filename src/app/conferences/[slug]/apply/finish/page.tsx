'use client';

// /conferences/[slug]/apply/finish — Pay to Send Your Application (prompt 7,
// 1 Dec 2026). The last step of applying to a role whose payment_timing is
// 'with_application': the application is saved as payment_pending and reaches
// the organizers only once it is paid or a proof is uploaded (the database
// turns it into 'submitted'). Same shell as apply/confirmation: the
// conference's own theme, SiteNav, noindex through NOINDEX_ROUTES
// (/conferences/:slug/apply/:path*).

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from '@/app/conferences/IntentLink';
import SiteNav from '@/components/SiteNav';
import Loader from '@/components/Loader';
import { supabase as anonClient } from '@/lib/supabase';
import { themeCssVars, type ConferenceTheme } from '@/lib/theme';
import FinishPayment, { type FinishConference } from './FinishPayment';

const OUTFIT = "var(--font-brand), sans-serif";

export default function FinishPage() {
  const { slug } = useParams() as { slug: string };
  const [conference, setConference] = useState<(FinishConference & { theme: ConferenceTheme | null }) | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await anonClient
          .from('conferences')
          .select('id, slug, full_name, acronym, credits_sponsored, theme')
          .eq('slug', slug)
          .maybeSingle();
        if (cancelled) return;
        if (error || !data) { setMissing(true); return; }
        setConference(data as unknown as FinishConference & { theme: ConferenceTheme | null });
      } catch {
        if (!cancelled) setMissing(true);
      }
    })();
    return () => { cancelled = true; };
  }, [slug]);

  if (!conference) {
    if (missing) {
      return (
        <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--gv-bg)' }}>
          <SiteNav />
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <h1 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 28, color: 'var(--gv-on-bg)' }}>
              We Could Not Load This Conference
            </h1>
            <p className="mt-2 text-sm" style={{ fontFamily: OUTFIT, color: 'var(--gv-muted)' }}>
              Your application is saved. You can pay from your conferences.
            </p>
            <Link
              href="/account/conferences"
              className="mt-6 focus:outline-none"
              style={{ fontFamily: OUTFIT, fontWeight: 700, fontSize: 13, backgroundColor: 'var(--gv-main)', color: 'var(--gv-on-main)', padding: '12px 24px', borderRadius: 12, textDecoration: 'none' }}
            >
              My conferences
            </Link>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: 'var(--gv-bg)' }}>
        <Loader size={64} label="Loading" />
      </div>
    );
  }

  const shell = { ...themeCssVars(conference.theme ?? {}), backgroundColor: 'var(--gv-bg)' } as React.CSSProperties;
  return (
    <div className="min-h-screen flex flex-col" style={shell}>
      <SiteNav />
      <Suspense fallback={<div className="flex-1 flex items-center justify-center"><Loader size={64} label="Loading" /></div>}>
        <FinishPayment conference={conference} />
      </Suspense>
    </div>
  );
}
