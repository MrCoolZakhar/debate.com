'use client';

// The Ambassador applications card pinned first on the Job Board (gift 12, 6 Dec 2026), for everyone while
// ambassador_program().open: it obeys no filter and is not a job_listings row. Read once per page (anon).

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';

/** True while ambassador applications are open (ambassador_program(), anyone may read it). */
export function useAmbassadorProgramOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve(supabase.rpc('ambassador_program')).then(({ data, error }) => {
      if (cancelled || error || !data || typeof data !== 'object') return;
      setOpen((data as { open?: unknown }).open === true);
    }, () => { /* closed as far as the page knows */ });
    return () => { cancelled = true; };
  }, []);
  return open;
}

const CSS = `
.gv-amb-card{position:relative;display:flex;align-items:center;gap:18px 24px;flex-wrap:wrap;margin:0 0 14px;padding:20px 22px;border-radius:18px;color:#FFF8EE;
  background:radial-gradient(90% 85% at 25% 60%,#C2413F 0%,#9E2A2B 45%,#4E1314 100%);box-shadow:0 18px 36px -24px rgba(78,19,20,.75)}
.gv-amb-card img{height:26px;width:auto;filter:brightness(0) invert(1);flex:none}
.gv-amb-txt{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:4px}
.gv-amb-txt h3{margin:0;font-size:19px;font-weight:800;line-height:1.25}
.gv-amb-txt p{margin:0;font-size:14px;line-height:1.5;color:#F4D9D2}
.gv-amb-txt small{font-size:12.5px;font-weight:700;color:#EED98A}
.gv-amb-card.is-compact{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px 12px;margin:0 -4px 6px;padding:14px;border-radius:16px}
.gv-amb-card.is-compact img{height:20px;align-self:center}
.gv-amb-card.is-compact .gv-amb-txt{grid-column:1/-1;grid-row:2;gap:3px}
.gv-amb-card.is-compact h3{font-size:16px}.gv-amb-card.is-compact p{font-size:13.5px;line-height:1.4}
.gv-amb-card.is-compact .gv-amb-btn{grid-column:2;grid-row:1;min-height:38px;padding:0 15px;font-size:14px;border-radius:11px}
.gv-amb-btn{flex:none;display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 22px;border-radius:13px;background:#EED98A;color:#1C1410;font-size:15px;font-weight:700;text-decoration:none;box-shadow:inset 0 1px 0 rgba(255,255,255,0.6),inset 0 -1px 0 rgba(120,88,10,0.22),0 1px 2px rgba(90,66,10,0.28)}
.gv-amb-btn:focus{outline:none}
.gv-amb-btn:focus-visible{outline:2px solid #FFF8EE;outline-offset:3px}
`;

/** `compact` is the same card for a narrow column (Explore's open roles, Christian, 27 Dec 2026). */
export default function AmbassadorJobCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`gv-amb-card${compact ? ' is-compact' : ''}`} role="note" aria-label="Gavelling Ambassador Applications">
      <style>{CSS}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/gavelling-lockup.webp" alt="Gavelling" />
      <div className="gv-amb-txt">
        <h3>{compact ? 'Ambassador Applications' : 'Gavelling Ambassador Applications'}</h3>
        <p>{compact ? 'Free Unlimited, merch and a network from over 70 countries' : 'Help MUNers in your part of the world find, run and enjoy conferences on Gavelling. Free Unlimited, merch and a network from over 70 countries.'}</p>
        <small>Closes 15 January</small>
      </div>
      <Link href="/ambassadors/apply" className="gv-amb-btn">Apply<ArrowRight size={16} strokeWidth={2} aria-hidden /></Link>
    </div>
  );
}
