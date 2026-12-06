'use client';

// Gift 18 of the advent calendar (Christian, 6 Dec 2026): Free Guides Day. From 06:00 UTC 18 Dec to 06:00
// UTC 19 Dec every premium guide is open to every signed-in person (guide_access answers can_read with
// free_today). This card tells the person and sends them to /guides. The four guides on the fan are real
// guides (src/lib/premiumGuides, which is server-only, so their short names are written here). Design canvas
// "Advent Gifts 8 to 20", gift 18 boards. Never odds, limits or counts.

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, LockOpen } from 'lucide-react';
import type { AdventDraw } from '@/lib/advent';
import { GiftCountdown, GiftFrame, TermsLine } from './giftCardFrame';

const SKY = '#7FC8F8';

const GUIDES = [
  { name: 'The Best Delegate Playbook', line: 'How award winners actually win' },
  { name: 'The Clause Bank', line: 'Resolution clauses by topic' },
  { name: 'The Chairing Playbook', line: 'Chairing so the room loves you' },
  { name: 'The Sponsorship Playbook', line: 'Funding your conference' },
];
const FAN = [{ r: -14, x: -108 }, { r: -5, x: -36 }, { r: 5, x: 36 }, { r: 14, x: 108 }];

const CSS = `
.gf18-fan{position:relative;width:470px;max-width:100%;height:300px}
.gf18-card{position:absolute;left:50%;top:20px;width:200px;height:250px;margin-left:-100px;border-radius:12px;overflow:hidden;box-shadow:0 16px 30px rgba(0,0,0,.4);display:flex;flex-direction:column}
.gf18-cover{height:96px;display:grid;place-items:center;background:linear-gradient(160deg,#2E4566,#141E2E)}
.gf18-in{flex:1;display:flex;flex-direction:column;gap:5px;padding:10px 12px 12px}
.gf18-chip{margin-top:auto;align-self:flex-start;display:inline-flex;align-items:center;gap:5px;background:#141E2E;color:${SKY};border-radius:999px;padding:4px 10px;font-size:11px;font-weight:800}
@media (max-width:759px){.gf18-fan{height:220px;transform:scale(.7);transform-origin:50% 30%;margin-bottom:-60px}}
/* The opening moment: the four guides fly in from the right one after another, each spinning once around
   its vertical axis like flipping through a shelf, slowing as they fan into place. */
.gf18-in-wrap{position:absolute;left:50%;bottom:6%;width:470px;height:300px;margin-left:-235px;perspective:900px}
.gf18-in-wrap .gf18-card{animation:gf18Fly 800ms cubic-bezier(.15,.8,.25,1) both}
@keyframes gf18Fly{from{opacity:0;transform:translateX(calc(var(--x) + 640px)) rotateY(0deg) rotate(var(--r))}20%{opacity:1}to{opacity:1;transform:translateX(var(--x)) rotateY(360deg) rotate(var(--r))}}
@media (max-width:759px){.gf18-in-wrap{transform:scale(.7);transform-origin:50% 100%}}
`;

function Fan({ opening = false }: { opening?: boolean }) {
  return (
    <div className={opening ? 'gf18-in-wrap' : 'gf18-fan gf-float'} aria-hidden>
      <style>{CSS}</style>
      {GUIDES.map((g, i) => (
        <div
          key={g.name}
          className="gf18-card"
          style={{
            transform: `translateX(${FAN[i].x}px) rotate(${FAN[i].r}deg)`, background: i % 2 ? '#E9F4FC' : '#FFFDF6', zIndex: i,
            ...(opening ? { ['--x' as string]: `${FAN[i].x}px`, ['--r' as string]: `${FAN[i].r}deg`, animationDelay: `${i * 150}ms` } : null),
          } as CSSProperties}
        >
          <div className="gf18-cover"><BookOpen size={38} strokeWidth={1.5} color={SKY} /></div>
          <div className="gf18-in">
            <span className="av-px" style={{ fontSize: 9, color: '#2F6FA0' }}>PREMIUM GUIDE</span>
            <span style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.2, color: '#141E2E' }}>{g.name}</span>
            <span style={{ fontSize: 12, lineHeight: 1.35, color: '#4A5568' }}>{g.line}</span>
            <span className="gf18-chip"><LockOpen size={12} strokeWidth={1.8} />Unlocked</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function FreeGuidesDoorCard({ draw, onClose, intro = false }: { draw: AdventDraw; onClose: () => void; intro?: boolean }) {
  const w = draw.window ?? { startsAt: '2026-12-18T06:00:00Z', endsAt: '2026-12-19T06:00:00Z' };
  return (
    <GiftFrame
      background="radial-gradient(85% 75% at 28% 45%, #2E4566 0%, #24364F 45%, #141E2E 100%)"
      ink="#F3F7FC"
      eyebrow="GIFT 18 · FREE GUIDES DAY"
      eyebrowColor={SKY}
      title="Guides for"
      accent="Free"
      accentColor={SKY}
      intro={intro ? <Fan opening /> : null}
      introName={{ eyebrow: 'GIFT 18', name: 'Free Guides' }}
      visual={<Fan />}
      panelStyle={{ background: '#24364F' }}
    >
      <p className="av-px" style={{ color: SKY }}>EVERY GUIDE, FREE</p>
      <h3 className="gf-h">Unlock all guides for free today</h3>
      <p className="gf-p" style={{ color: '#C9D6E6' }}>
        Read any guide on Gavelling with no Unlimited or credits needed. Learn how to improve your position papers, speeches, crisis, chairing and organising.
      </p>
      <GiftCountdown window={w} accent={SKY} box="rgba(0,0,0,.25)" ring="rgba(127,200,248,.35)" ink="#F3F7FC" />
      <div className="gf-btns">
        <Link className="gf-btn" href="/guides" onClick={onClose} style={{ background: SKY, color: '#0F1A2A', boxShadow: '0 4px 0 #3C84B4' }}>
          Read the guides
          <ArrowRight size={18} strokeWidth={1.8} aria-hidden />
        </Link>
      </div>
      <TermsLine id="free-guides-day" />
    </GiftFrame>
  );
}
