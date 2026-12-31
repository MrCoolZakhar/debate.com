'use client';

// /contact (Peter, 29 Dec 2026: "Otter at the desk"): the title and the otter on the phone, his desk running
// behind the white form card, then email, Instagram and a call as three cards, then the founders and the help
// center. No site footer here (27 Sep 2026).

import Image from 'next/image';
import Link from '@/app/conferences/IntentLink';
import SiteNav from '@/components/SiteNav';
import ContactSection from './ContactSection';
import ContactWays from './ContactWays';

// `face` is where the face sits in the square photo, as fractions, so the circle can zoom in on it.
const FOUNDERS = [
  { name: 'Peter Zakhar', src: '/PeterPic.webp', face: { x: 0.6375, y: 0.35 } },
  { name: 'Christian Galindo', src: '/Christian.webp', face: { x: 0.6, y: 0.375 } },
] as const;

const ZOOM = 240;

const CSS = `
body{background-color:#E9E1D1}
.gv-ct{width:100%;max-width:1248px;margin:0 auto;padding:0 16px 40px}
.gv-ct-otter{position:relative;z-index:2;height:49vw;margin:0 -16px -22px;overflow:hidden;pointer-events:none}
.gv-ct-otter img{position:absolute;bottom:0;left:50%;width:112vw;max-width:none;margin-left:-56vw;display:block}
.gv-ct-card{position:relative;z-index:1;background:#FFFFFF;border-radius:20px;padding:42px 18px 24px;box-shadow:0 1px 2px rgba(60,44,20,.12),0 18px 40px -16px rgba(60,44,20,.34)}
.gv-ct-title{margin:0;color:#1C1410;font-weight:800;letter-spacing:-0.035em;line-height:1.05;font-size:34px}
.gv-ct-lead{margin:8px 0 0;color:#1C1410;font-size:17px;line-height:1.4}
.gv-ct-big{display:none}
.gv-ct-link{color:#1C1410;font-size:16px;font-weight:700;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:2px;border-radius:4px}
.gv-ct-link:hover{color:#2A5A3C}
.gv-ct-link:focus{outline:none}
.gv-ct-link:focus-visible{outline:2px solid #B6871F;outline-offset:3px}
@media (min-width:700px) and (max-width:999px){.gv-ct{padding-inline:24px}.gv-ct-otter{margin-inline:-24px;height:48vw}.gv-ct-card{padding:44px 32px 32px}}
@media (min-width:1000px){
  .gv-ct{padding:20px 24px 32px}
  .gv-ct-top{display:grid;grid-template-columns:minmax(330px,430px) minmax(0,1fr);gap:34px;position:relative}
  .gv-ct-big{display:block;padding-top:34px}
  .gv-ct-big .gv-ct-title{font-size:clamp(50px,4.7vw,68px)}
  .gv-ct-big .gv-ct-lead{font-size:20px;margin-top:14px}
  .gv-ct-small{display:none}
  .gv-ct-left{position:relative}
  /* The desk starts at the edge of the window and ends behind the card. */
  .gv-ct-otter{position:absolute;z-index:0;right:-160px;bottom:0;margin:0;height:auto;overflow:visible;width:clamp(740px,calc(50vw + 70px),820px);filter:drop-shadow(0 12px 14px rgba(60,44,20,.2))}
  .gv-ct-otter img{position:static;width:100%;margin:0}
  .gv-ct-card{padding:32px 40px;min-height:560px;display:flex;flex-direction:column;justify-content:center}
}
/* On a wider window the bare desk goes on to its edge. */
@media (min-width:1500px){
  .gv-ct{max-width:1328px}
  .gv-ct-card{min-height:600px}
  .gv-ct-otter::before{content:"";position:absolute;z-index:1;right:93.5%;bottom:0;width:100vw;height:21.8%;background:url(/contact/desk-tile.webp) right bottom/auto 100% repeat-x}
}
`;

function Founder({ founder }: { founder: (typeof FOUNDERS)[number] }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2.5 sm:gap-3">
      <span className="relative block shrink-0 overflow-hidden rounded-full w-12 h-12 sm:w-14 sm:h-14" style={{ boxShadow: '0 0 0 3px #FFFFFF, 0 6px 16px -4px rgba(60,44,20,.5)' }}>
        <span
          className="absolute"
          style={{ width: `${ZOOM}%`, height: `${ZOOM}%`, left: `${50 - founder.face.x * ZOOM}%`, top: `${50 - founder.face.y * ZOOM}%` }}
        >
          <Image src={founder.src} alt="" fill sizes="140px" style={{ objectFit: 'cover' }} />
        </span>
      </span>
      <b style={{ fontSize: 15.5, color: '#1C1410', lineHeight: 1.25 }}>{founder.name}</b>
    </span>
  );
}

const LEAD = 'A person answers within 48 hours';

export default function ContactClient({ questions }: { questions: Record<string, string> }) {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#E9E1D1', overflowX: 'clip', fontFamily: 'var(--font-brand), sans-serif' }}>
      <style>{CSS}</style>
      <SiteNav />
      <main className="gv-ct">
        <div className="gv-ct-top">
          <div className="gv-ct-left">
            <div className="gv-ct-big">
              <h1 className="gv-ct-title">Talk to us</h1>
              <p className="gv-ct-lead">{LEAD}</p>
            </div>
            <div className="gv-ct-otter">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/contact/otter-desk.webp" alt="" width={1366} height={569} />
            </div>
          </div>
          <section id="contact" className="gv-ct-card" aria-label="Talk to us">
            <div className="gv-ct-small" style={{ marginBottom: 22 }}>
              <h1 className="gv-ct-title">Talk to us</h1>
              <p className="gv-ct-lead">{LEAD}</p>
            </div>
            <ContactSection questions={questions} />
          </section>
        </div>
        <ContactWays />
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5" style={{ marginTop: 22 }}>
          <section aria-label="Who makes Gavelling" className="flex items-center gap-x-4 sm:gap-x-6">
            {FOUNDERS.map((f) => <Founder key={f.name} founder={f} />)}
          </section>
          <Link className="gv-ct-link" href="/help">Look in the Help Center first</Link>
        </div>
      </main>
    </div>
  );
}
