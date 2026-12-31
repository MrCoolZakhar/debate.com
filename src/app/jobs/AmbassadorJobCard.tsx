'use client';

// The Ambassador applications card pinned first on the Job Board (gift 12, 6 Dec 2026), for everyone while
// ambassador_program().open: it obeys no filter and is not a job_listings row. Read once per page (anon).

import { useEffect, useState } from 'react';
import Link from '@/app/conferences/IntentLink';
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

// A crowd of today's ambassadors (Peter, 28 Dec 2026: "stacked pictures of our current ambassadors"), two rows
// of small copies made from public/ambassador-photos, cut closer to the face. Someone who leaves the programme
// (src/app/about/ambassadors.ts) comes out of here too; a new face needs its 144px copy in small/.
const CROWD = [
  ['diego', 'farah', 'petru', 'noelia', 'andrew', 'celine', 'paolo', 'isabella', 'alejandro', 'manuela', 'tyler'],
  ['sophia', 'victor', 'eva', 'felix', 'ridhi', 'hasan', 'anna', 'farhan', 'sriharsha', 'reem'],
];

const CSS = `
.gv-amb-card{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,46%);align-items:center;margin:0 0 14px;border-radius:18px;overflow:hidden;color:#FFF8EE;
  background:radial-gradient(90% 85% at 25% 60%,#C2413F 0%,#9E2A2B 45%,#4E1314 100%);box-shadow:0 18px 36px -24px rgba(78,19,20,.75)}
.gv-amb-body{padding:13px 0 13px 22px;min-width:0}
.gv-amb-body h3{margin:0;font-size:20px;font-weight:800;line-height:1.2;letter-spacing:-.01em;text-wrap:balance}
.gv-amb-body p{margin:5px 0 0;font-size:14px;line-height:1.45;color:#F9E3DD}
.gv-amb-foot{display:flex;align-items:center;gap:16px;margin-top:9px}
.gv-amb-foot small{font-size:13px;font-weight:700;color:#EED98A}
.gv-amb-crowd{order:2;display:flex;flex-direction:column;align-items:center;overflow:hidden;padding:9px 0}
.gv-amb-crowd span{display:flex;flex:none}.gv-amb-crowd span+span{margin-top:-8px}
.gv-amb-crowd img{width:54px;height:54px;flex:none;border-radius:9999px;border:2.5px solid #FFF8EE;object-fit:cover;background:#7A2021;box-shadow:0 4px 10px rgba(40,6,8,.35)}
.gv-amb-crowd img+img{margin-left:-12px}
.gv-amb-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 20px;border-radius:12px;background:#EED98A;color:#1C1410;font-size:15px;font-weight:700;text-decoration:none;box-shadow:inset 0 1px 0 rgba(255,255,255,0.6),inset 0 -1px 0 rgba(120,88,10,0.22),0 1px 2px rgba(90,66,10,0.28);transition:background-color 150ms ease}
.gv-amb-btn::after{content:"";position:absolute;inset:0;border-radius:18px}
.gv-amb-card:hover .gv-amb-btn{background:#F3E3A1}
.gv-amb-btn:focus{outline:none}
.gv-amb-btn:focus-visible::after{outline:3px solid #EED98A;outline-offset:-3px}
.gv-amb-card.is-compact{display:block;margin:0 -4px 6px;border-radius:16px}
.gv-amb-card.is-compact .gv-amb-crowd{padding:14px 0 0}
.gv-amb-card.is-compact .gv-amb-crowd img{width:52px;height:52px}
.gv-amb-card.is-compact .gv-amb-body{padding:12px 14px 14px}
.gv-amb-card.is-compact h3{font-size:17px}.gv-amb-card.is-compact p{margin-top:3px;font-size:13.5px;line-height:1.4}
.gv-amb-card.is-compact .gv-amb-foot{flex-direction:row-reverse;justify-content:space-between;margin-top:10px}
.gv-amb-card.is-compact .gv-amb-btn{min-height:38px;padding:0 15px;font-size:14px;border-radius:11px}
@media (max-width:719px){
  .gv-amb-card{display:block}.gv-amb-crowd{padding:12px 0 0}.gv-amb-btn{min-height:44px}.gv-amb-body{padding:14px 18px 18px}.gv-amb-foot{flex-direction:row-reverse;justify-content:space-between}
}
`;

/** `compact` is the same card for a narrow column (Explore's open roles, Christian, 27 Dec 2026). */
export default function AmbassadorJobCard({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`gv-amb-card${compact ? ' is-compact' : ''}`} role="note" aria-label="Gavelling Ambassador Applications">
      <style>{CSS}</style>
      <div className="gv-amb-crowd" aria-hidden>
        {CROWD.map((row, i) => (
          <span key={i}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {row.map((n) => <img key={n} src={`/ambassador-photos/small/${n}.webp`} alt="" width={60} height={60} decoding="async" />)}
          </span>
        ))}
      </div>
      <div className="gv-amb-body">
        <h3>Gavelling Ambassador Applications</h3>
        <p>{compact ? 'Free Unlimited, merch and a network from over 70 countries' : 'Help MUNers in your part of the world find, run and enjoy conferences on Gavelling. Free Unlimited, merch and a network from over 70 countries.'}</p>
        <div className="gv-amb-foot">
          <Link href="/ambassadors/apply" className="gv-amb-btn">Apply<ArrowRight size={16} strokeWidth={2} aria-hidden /></Link>
          <small>Closes 15 January</small>
        </div>
      </div>
    </div>
  );
}
