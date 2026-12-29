// A still preview of a MUNillion question, for the top of the game's blog posts
// (owner, 1 Dec 2026: "a preview with an image of how it looks", then a button).
// Drawn with the game's own hall picture, pixel typefaces and colours from
// src/app/munillion/_game/styles.ts, so it looks like the real screen; the whole
// picture links to /munillion. Static: nothing is fetched and nothing moves.

import { Press_Start_2P, VT323 } from 'next/font/google';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { ArmSprite } from '@/components/munillion/PixelArt';

const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });
const pixelBody = VT323({ subsets: ['latin'], weight: '400', display: 'swap' });

// Two classes on every rule so `.gv-prose a` (0,1,1) never restyles the links.
const CSS = `
.mnp { margin: 0 0 1.75rem; }
.mnp .mnp-screen { position: relative; isolation: isolate; overflow: hidden; display: grid; grid-template-rows: auto auto 1fr auto;
  gap: 12px; padding: 14px; aspect-ratio: 16 / 11; border: 3px solid #0B0E13; box-shadow: 0 14px 36px rgba(27,56,40,.22);
  text-decoration: none; color: #F3EEDF; background: #1A2230; }
.mnp .mnp-screen:focus-visible { outline: 3px solid #EED98A; outline-offset: 3px; }
.mnp .mnp-bg { position: absolute; inset: 0; z-index: -3; background: url('/games/munillion-hall.webp') center 35% / cover no-repeat; background-image: image-set(url('/games/munillion-hall.avif') type('image/avif'), url('/games/munillion-hall.webp') type('image/webp'));
  image-rendering: pixelated; transition: transform 600ms ease; }
.mnp .mnp-screen:hover .mnp-bg { transform: scale(1.03); }
.mnp .mnp-shade { position: absolute; inset: 0; z-index: -2;
  background: linear-gradient(180deg, rgba(8,11,16,.78) 0%, rgba(8,11,16,.35) 24%, rgba(8,11,16,.3) 55%, rgba(8,11,16,.86) 100%); }
.mnp .mnp-scan { position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: .12;
  background: repeating-linear-gradient(180deg, rgba(0,0,0,.7) 0 1px, transparent 1px 3px); }
.mnp .mnp-panel { background: rgba(12,16,23,.88); border: 3px solid #EED98A; box-shadow: 0 0 0 3px #0B0E13, 5px 5px 0 3px rgba(0,0,0,.45); }
.mnp .mnp-hud { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; }
.mnp .mnp-box { padding: 5px 10px; min-width: 64px; }
.mnp .mnp-label { color: #B9B09A; font-size: 7px; line-height: 1.6; }
.mnp .mnp-value { color: #EED98A; font-size: 14px; line-height: 1.4; }
.mnp .mnp-progress { display: flex; flex-direction: column; align-items: center; gap: 6px; }
.mnp .mnp-dots { display: flex; gap: 4px; }
.mnp .mnp-dot { width: 10px; height: 10px; border: 2px solid #EED98A; background: rgba(14,18,26,.7); }
.mnp .mnp-dot.is-now { background: #7BC9A0; }
.mnp .mnp-step { color: #E6DFCC; font-size: 7px; }
.mnp .mnp-card { justify-self: center; width: min(100%, 460px); padding: 12px 16px; }
.mnp .mnp-kicker { color: #FF8FA3; font-size: 8px; }
.mnp .mnp-prompt { margin: 6px 0 0; color: #F3EEDF; font-size: clamp(22px, 4.4vw, 32px); line-height: 1.05; }
.mnp .mnp-hand { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-height: 0;
  filter: brightness(.72) saturate(.85); }
.mnp .mnp-placard { padding: 6px 16px 5px; text-align: center; background: #FBF7EC; color: #1C1410; border: 4px solid #1C1410;
  box-shadow: inset 0 -5px 0 #D8CFB8; font-size: clamp(20px, 3.6vw, 28px); line-height: 1.05; }
.mnp .mnp-placard small { display: block; color: #1B3828; font-size: 7px; margin-bottom: 3px; }
.mnp .mnp-arm { margin-top: -5px; line-height: 0; }
.mnp .mnp-arm svg { width: 58px !important; height: auto !important; }
.mnp .mnp-answer { display: flex; gap: 8px; align-items: stretch; width: min(100%, 560px); justify-self: center; }
.mnp .mnp-timer { position: relative; width: 46px; height: 46px; flex: none; border-radius: 50%; border: 3px solid rgba(238,217,138,.35);
  background: rgba(12,16,23,.92); display: flex; align-items: center; justify-content: center; color: #EED98A; font-size: 11px; }
.mnp .mnp-timer svg { position: absolute; top: -3px; left: -3px; width: calc(100% + 6px); height: calc(100% + 6px); transform: rotate(-90deg); overflow: visible; }
.mnp .mnp-input { flex: 1; min-width: 0; display: flex; align-items: center; height: 46px; padding: 0 12px; border: 3px solid #EED98A;
  background: rgba(12,16,23,.94); color: #F3EEDF; font-size: 24px; box-shadow: 0 0 0 3px rgba(238,217,138,.35); }
.mnp .mnp-caret { display: inline-block; width: 10px; height: 22px; margin-left: 2px; background: #EED98A; }
.mnp .mnp-raise { display: inline-flex; align-items: center; padding: 0 14px; background: #FF8FA3; color: #1C1410; border: 3px solid #0B0E13;
  box-shadow: 4px 4px 0 #0B0E13; font-size: 9px; }
.mnp .mnp-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin-top: 14px; }
.mnp .mnp-play { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 0 22px; border-radius: 12px;
  background: linear-gradient(180deg, #24503A 0%, #1B3828 100%); color: #FFFFFF; font-weight: 700; font-size: 16px; text-decoration: none;
  box-shadow: 0 6px 16px rgba(27,56,40,.25); transition: transform 120ms ease, box-shadow 120ms ease; }
.mnp .mnp-play:hover { color: #FFFFFF; transform: translateY(-1px); box-shadow: 0 9px 20px rgba(27,56,40,.3); }
.mnp .mnp-play:active { transform: scale(.97); }
.mnp .mnp-play:focus-visible { outline: 3px solid #EED98A; outline-offset: 2px; }
.mnp .mnp-note { color: #55483C; font-size: 14.5px; line-height: 1.45; }
@media (max-width: 560px) {
  .mnp .mnp-screen { aspect-ratio: 4 / 5; padding: 10px; }
  .mnp .mnp-box { min-width: 0; padding: 4px 7px; }
  .mnp .mnp-step { display: none; }
}
`;

export default function MunillionPreview({
  prompt = 'Name a UN member state',
  answer = 'Tuvalu',
}: {
  prompt?: string;
  answer?: string;
}) {
  return (
    <figure className="mnp">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <Link href="/munillion" className="mnp-screen focus:outline-none" aria-label="Play today's MUNillion game">
        <span className="mnp-bg" aria-hidden />
        <span className="mnp-shade" aria-hidden />
        <span className="mnp-scan" aria-hidden />

        <span className="mnp-hud" aria-hidden>
          <span className="mnp-panel mnp-box">
            <span className={`mnp-label ${pixel.className}`} style={{ display: 'block' }}>Points</span>
            <span className={`mnp-value ${pixel.className}`} style={{ display: 'block' }}>0</span>
          </span>
          <span className="mnp-progress">
            <span className="mnp-dots">
              {Array.from({ length: 7 }, (_, i) => <span key={i} className={`mnp-dot${i === 0 ? ' is-now' : ''}`} />)}
            </span>
            <span className={`mnp-step ${pixel.className}`}>Question 1 of 7</span>
          </span>
          <span className="mnp-panel mnp-box" style={{ textAlign: 'right' }}>
            <span className={`mnp-label ${pixel.className}`} style={{ display: 'block' }}>Streak</span>
            <span className={`mnp-value ${pixel.className}`} style={{ display: 'block' }}>3</span>
          </span>
        </span>

        <span className="mnp-panel mnp-card">
          <span className={`mnp-kicker ${pixel.className}`} style={{ display: 'block' }}>Question 1 of 7</span>
          <span className={`mnp-prompt ${pixelBody.className}`} style={{ display: 'block' }}>{prompt}</span>
        </span>

        <span className="mnp-hand" aria-hidden>
          <span className={`mnp-placard ${pixelBody.className}`}>
            <small className={pixel.className}>Question 1</small>
            {answer}
          </span>
          <span className="mnp-arm"><ArmSprite size={58} /></span>
        </span>

        <span className="mnp-answer" aria-hidden>
          <span className={`mnp-timer ${pixel.className}`}>
            <svg viewBox="0 0 60 60">
              <circle cx="30" cy="30" r="28.33" fill="none" stroke="#EED98A" strokeWidth="3.34" pathLength={100} strokeDasharray="70 100" />
            </svg>
            21
          </span>
          <span className={`mnp-input ${pixelBody.className}`}>
            {answer}
            <span className="mnp-caret" />
          </span>
          <span className={`mnp-raise ${pixel.className}`}>Raise</span>
        </span>
      </Link>
      <figcaption className="mnp-foot">
        <Link href="/munillion" className="mnp-play focus:outline-none">Play today&apos;s game</Link>
        <span className="mnp-note">Free, no sign-up. Seven questions, and a new game every day at 06:00 UTC</span>
      </figcaption>
    </figure>
  );
}
