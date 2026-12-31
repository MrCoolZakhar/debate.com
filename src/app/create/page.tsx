import type { Metadata } from 'next';
import Image from 'next/image';
import { pageMetadata } from '@/lib/seo';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import CrispButton from '@/components/CrispButton';

// ── /create: what are you creating? ─────────────────────────────────────────
// The CREATE item in the nav lands here. Two doors: a committee (one live session
// room, free, no account, /create/sessions) and a conference (/conferences/new).
// Server-rendered, so the h1 and both links are in the raw HTML.
//
// Look (Peter's pick, 23 Dec 2026): the two people from the homepage, each behind what
// they use: the laptop and the phone for a committee, the dashboard for a conference.
// Every size inside a card is a share of the card's width (cqw), so a phone gets the
// same picture, smaller.

export const metadata: Metadata = pageMetadata({
  title: 'Create on Gavelling',
  description:
    'Create a Model UN committee room in under a minute, free and with no account, or list a whole conference: applications, payments and every committee, free for organisers.',
  path: '/create',
  keywords: ['create MUN committee', 'run a MUN session', 'list a MUN conference', 'free MUN software'],
});

const INK = '#1C1410';
const SOFT = '#5C5248';

const CSS = `
.gv-cr{flex:1 1 auto;width:100%;max-width:1360px;margin:0 auto;padding:10px 16px 44px}
.gv-cr h1{margin:0;text-align:center;font-size:clamp(32px,4.4vw,60px);font-weight:800;letter-spacing:-0.035em;line-height:1.04}
.gv-cr-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:50px;margin-top:52px}
.gv-cr-door{container-type:inline-size;position:relative}
.gv-cr-card{position:relative;height:89cqw;border-radius:20px;background:#fff;box-shadow:0 1px 2px rgba(90,67,32,0.08),0 14px 34px -16px rgba(90,67,32,0.28);transition:transform 220ms cubic-bezier(.22,1,.36,1)}
.gv-cr-door:hover .gv-cr-card{transform:translateY(-4px)}
/* Above the people, so the words and the button are never covered. */
.gv-cr-in{position:absolute;inset:0;z-index:2;padding:6.4cqw 0 0 5.6cqw}
.gv-cr-in h2{margin:0;font-size:max(25px,6cqw);font-weight:800;letter-spacing:-0.03em;line-height:1.05;white-space:nowrap}
.gv-cr-in p{margin:max(6px,1.7cqw) 0 0;font-size:max(15px,3.1cqw);line-height:1.35;color:${SOFT}}
.gv-cr-go{margin-top:max(14px,4cqw);height:max(46px,9.6cqw)!important;padding:0 max(18px,4.6cqw)!important;font-size:max(15.5px,3.1cqw)!important;border-radius:max(13px,2.7cqw)!important}
.gv-cr-stage{position:absolute;inset:-9cqw 0 0;overflow:hidden;border-radius:0 0 20px 20px;pointer-events:none}
.gv-cr-stage img{position:absolute;height:auto}
.gv-cr-chair{right:2cqw;top:0;width:58cqw}
.gv-cr-org{right:0;top:0;width:63cqw}
.gv-cr-laptop{left:2.5cqw;bottom:3.5cqw;width:71cqw;filter:drop-shadow(0 18px 20px rgba(40,30,12,0.32))}
.gv-cr-phone{right:4cqw;bottom:4cqw;width:23cqw;filter:drop-shadow(0 16px 18px rgba(40,30,12,0.38))}
.gv-cr-dash{left:4.5cqw;bottom:5cqw;width:80cqw;border-radius:1.8cqw;box-shadow:0 0 0 1px rgba(28,20,16,0.10),0 24px 40px -18px rgba(28,20,16,0.55)}
/* The whole card is the door; the words' button is the one link in it. */
.gv-cr-go::after{content:"";position:absolute;inset:0;z-index:3;border-radius:20px}
/* A pressed button must not shrink: that would pull the card-wide link in with it. */
.gv-cr-go:active{transform:none!important;scale:none!important}
@media (max-width:899px){
  .gv-cr-card{height:101cqw}
  .gv-cr-chair{right:0;top:20cqw;width:53cqw}
  .gv-cr-org{right:-1cqw;top:26cqw;width:55cqw}
  .gv-cr-grid{gap:22px;margin-top:26px}
}
@media (min-width:900px){
  .gv-cr{padding:16px 40px 56px}
  .gv-cr-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:24px;margin-top:clamp(64px,6.4vw,92px)}
  .gv-cr-card{height:min(89cqw,max(430px,calc(100svh - 300px)))}
}
@media (prefers-reduced-motion:reduce){.gv-cr-card{transition:none}.gv-cr-door:hover .gv-cr-card{transform:none}}
`;

export default function CreateChooserPage() {
  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: '#E9E1D1', fontFamily: 'var(--font-brand), sans-serif', color: INK }}>
      <style>{CSS}</style>
      <SiteNav />
      <main className="gv-cr">
        <h1>What Are You Running?</h1>
        <div className="gv-cr-grid">
          <section className="gv-cr-door">
            <div className="gv-cr-card">
              <div className="gv-cr-stage" aria-hidden>
                <Image src="/landing/chair-gavel.webp" alt="" width={620} height={1062} priority sizes="(min-width: 900px) 29vw, 56vw" className="gv-cr-chair" />
                <Image src="/sessions/hero-laptop-2026-12.webp" alt="" width={1000} height={610} priority sizes="(min-width: 900px) 35vw, 68vw" className="gv-cr-laptop" />
                <Image src="/sessions/hero-phone-2026-12.webp" alt="" width={660} height={1141} priority sizes="(min-width: 900px) 12vw, 22vw" className="gv-cr-phone" />
              </div>
              <div className="gv-cr-in">
                <h2>A committee</h2>
                <p>Free, starts in a minute</p>
                <CrispButton tone="forest" size={56} href="/create/sessions" className="gv-cr-go">Start a committee</CrispButton>
              </div>
            </div>
          </section>
          <section className="gv-cr-door">
            <div className="gv-cr-card">
              <div className="gv-cr-stage" aria-hidden>
                <Image src="/landing/organiser-laptop.webp" alt="" width={620} height={980} priority sizes="(min-width: 900px) 30vw, 58vw" className="gv-cr-org" />
                <Image src="/landing/organiser-dashboard.webp" alt="" width={1280} height={800} priority sizes="(min-width: 900px) 40vw, 76vw" className="gv-cr-dash" />
              </div>
              <div className="gv-cr-in">
                <h2>A conference</h2>
                <p>Free for organisers</p>
                <CrispButton size={56} href="/conferences/new" className="gv-cr-go">List a conference</CrispButton>
              </div>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
