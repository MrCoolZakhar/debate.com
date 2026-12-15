'use client';

// Doors 4 and 16 of the advent calendar (owners, 3 and 15 Dec 2026): not a scratch card but Competitive
// MUNillion, game 8 (live from 4 Dec 06:00 UTC to 5 Dec 06:00 UTC) and game 20, round 2 (16 Dec 06:00 UTC
// to 17 Dec 06:00 UTC). The card's date is the door's own day. Drawn inside AdventDialog's card stage under
// "Back to the calendar" (design canvas "Advent Door 4: Competitive MUNillion", Main board). The game
// number, the seconds and the prizes come from the database (advent_open_day's special); nothing
// about the game is typed here. The pixel labels use the dialog's av-px class (Press Start 2P).

import { useRouter } from 'next/navigation';
import { EyeOff, ListChecks, Play, Timer, UserRound, type LucideIcon } from 'lucide-react';
import { ADVENT_TERMS_PATH, type AdventDraw } from '@/lib/advent';
import DoorCountdown from './DoorCountdown';

const CSS = `
.av-cd{display:flex;flex-direction:column;min-height:0;flex:1 1 auto}
.av-cd-panels{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px;padding-top:14px;align-items:stretch}
.av-cd-game{display:flex;flex-direction:column;gap:14px;border-radius:18px;border:3px solid #EED98A;padding:24px 26px;color:#F4EEDC;
  background:radial-gradient(#EED98A 1.2px,transparent 1.6px) 0 0/22px 22px,#16213A;box-shadow:0 8px 0 #070B14}
.av-cd-top{display:flex;justify-content:space-between;gap:10px;font-size:10px;color:#EED98A;margin:0}
.av-cd-plate{background:#0E1626;border-radius:14px;border:2px solid #2B3A5C;padding:16px 12px 14px;text-align:center}
.av-cd-word{margin:0;font-size:clamp(22px,2.6vw,30px);color:#EED98A;text-shadow:0 4px 0 #6B5A1E;line-height:1.2}
.av-cd-badge{display:inline-block;margin-top:10px;font-size:11px;color:#FFFFFF;background:#C21E2C;letter-spacing:3px;padding:6px 14px;border-radius:6px;box-shadow:0 3px 0 #6E0F17}
.av-cd-rules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0;padding:0;list-style:none}
.av-cd-rule{display:flex;align-items:center;gap:12px;background:#0E1626;border-radius:12px;padding:12px 14px;min-width:0}
.av-cd-rule svg{flex:none;color:#EED98A}
.av-cd-rule b{display:block;font-size:20px;font-weight:800;line-height:1.15;color:#F4EEDC}
.av-cd-rule small{display:block;margin-top:2px;font-size:12.5px;line-height:1.35;color:#C9C2AE}
.av-cd-tie{margin-top:auto;padding-top:12px;border-top:2px dashed #3A4A70;display:flex;align-items:center;justify-content:space-between;gap:12px}
.av-cd-tie p{margin:0;font-size:15px;font-weight:700;line-height:1.4;color:#F4EEDC}
.av-cd-tie span{flex:none;font-size:10px;color:#EED98A}
.av-cd-prizes{display:flex;flex-direction:column;background:#FBF7EC;color:#1C1410;border-radius:18px;border:3px solid #EED98A;padding:22px 24px}
.av-cd-prizes h3{margin:0;font-size:22px;font-weight:800;line-height:1.15}
.av-cd-prizes .lead{margin:4px 0 12px;font-size:14px;line-height:1.4;color:#5C5045}
.av-cd-prizes ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
.av-cd-prize{display:flex;align-items:center;gap:14px;background:#FFFFFF;border-radius:14px;padding:14px 16px;box-shadow:0 2px 0 #E4DCCB}
.av-cd-place{flex:none;width:52px;height:52px;border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:10px;line-height:1.3}
.av-cd-prize b{display:block;font-size:18px;font-weight:800;line-height:1.2}
.av-cd-prize small{display:block;margin-top:2px;font-size:13px;line-height:1.35;color:#5C5045}
.av-cd-foot{margin:12px 0 0;font-size:13px;line-height:1.5;color:#5C5045}
.av-cd-foot b{color:#1C1410;font-weight:800}
.av-cd-foot a{font-weight:700;text-decoration:underline;text-underline-offset:3px;color:#1C1410}
.av-cd-play{margin-top:auto;width:100%;display:flex;align-items:center;justify-content:center;gap:10px;border:0;cursor:pointer;background:#EED98A;color:#2A2205;border-radius:12px;padding:15px;
  font:800 17px var(--font-brand),Inter,sans-serif;box-shadow:0 4px 0 #B9A24B}
.av-cd-play:hover{background:#F3E29E}
.av-cd-play:active{transform:translateY(2px);box-shadow:0 2px 0 #B9A24B}
.av-cd-bottom{margin-top:auto;padding-top:18px}
@media (max-width:719px){
  .av-cd-panels{grid-template-columns:1fr;gap:18px}
  .av-cd-game{padding:18px 16px}
  .av-cd-prizes{padding:18px 16px}
  .av-cd-rule b{font-size:17px}
}
@media (prefers-reduced-motion:reduce){.av-cd-play:active{transform:none}}
`;

const RULE_ICON = { size: 26, strokeWidth: 1.6, 'aria-hidden': true } as const;

/** The place badge: "1st" is one line, "4th to 10th" two. */
function placeLines(places: string): string[] {
  return places.split(/\s+(?:and|to)\s+/i).map((p) => p.trim().toUpperCase()).filter(Boolean).slice(0, 2);
}

const PLACE_LOOK = [
  { bg: '#EED98A', ink: '#3A2E05' },
  { bg: '#DCE3EE', ink: '#1E2B45' },
  { bg: '#E7D3BE', ink: '#4A2E14' },
  { bg: '#E4EEE6', ink: '#1B3828' },
];

export default function CompetitiveDoorCard({ draw, closed, onClose }: {
  draw: AdventDraw;
  /** Opened after its day (5 December or later for gift 4, 17 December or later for gift 16): the game has closed. */
  closed: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const special = draw.special;
  if (!special) return null;
  const rules: { Icon: LucideIcon; big: string; small?: string }[] = [
    { Icon: Timer, big: `${special.seconds} seconds`, small: 'per question' },
    { Icon: ListChecks, big: '7 questions' },
    { Icon: UserRound, big: 'One play', small: 'signed in, no replays' },
    { Icon: EyeOff, big: 'Answers hidden', small: 'you only see your own' },
  ];
  const play = () => {
    onClose();
    router.push(special.playUrl);
  };

  return (
    <div className="av-cd">
      <style>{CSS}</style>
      <div className="av-banner">
        <p className="av-px">GIFT {draw.day} · TODAY ONLY</p>
        <h2>Competitive MUNillion</h2>
      </div>
      <div className="av-cd-panels">
        <section className="av-cd-game" aria-label="The game">
          <p className="av-px av-cd-top"><span>GAVELLING</span><span>GAME {special.game} · {draw.day} DEC 2026</span></p>
          <div className="av-cd-plate">
            <p className="av-px av-cd-word">MUNillion</p>
            <span className="av-px av-cd-badge">COMPETITIVE</span>
          </div>
          <ul className="av-cd-rules">
            {rules.map(({ Icon, big, small }) => (
              <li key={big} className="av-cd-rule">
                <Icon {...RULE_ICON} />
                <span><b>{big}</b>{small ? <small>{small}</small> : null}</span>
              </li>
            ))}
          </ul>
          <div className="av-cd-tie">
            <p>Highest score wins. Same score: the faster player.</p>
            <span className="av-px">GIFT {draw.day}</span>
          </div>
        </section>
        <aside className="av-cd-prizes" aria-label="Today's prizes">
          <h3>Today&apos;s Prizes</h3>
          <p className="lead">The top 10 on today&apos;s leaderboard win.</p>
          <ul>
            {special.prizes.map((p, i) => {
              const look = PLACE_LOOK[Math.min(i, PLACE_LOOK.length - 1)];
              const voucher = /voucher/i.test(p.prize);
              return (
                <li key={p.places} className="av-cd-prize">
                  <span className="av-px av-cd-place" style={{ background: look.bg, color: look.ink }} aria-label={p.places}>
                    {placeLines(p.places).map((l) => <span key={l} aria-hidden>{l}</span>)}
                  </span>
                  <span>
                    <b>{p.prize.replace(/Gavelling Unlimited/g, 'Unlimited')}</b>
                    <small>{voucher ? 'Off the delegate fee of any conference on Gavelling' : 'Free, added to your account'}</small>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="av-cd-foot">
            {closed ? 'This game has closed. Winners hear from us by pop-up and email.' : (
              <>Winners are announced when the game closes, in <b><DoorCountdown prefix="" /></b>.</>
            )}{' '}
            <a href={`${ADVENT_TERMS_PATH}#competitive-munillion`} target="_blank" rel="noopener">Terms</a>
          </p>
        </aside>
      </div>
      <div className="av-cd-bottom">
        <button type="button" className="av-cd-play" onClick={play}>
          <Play size={18} fill="currentColor" strokeWidth={1.6} aria-hidden />
          Play today&apos;s MUNillion
        </button>
      </div>
    </div>
  );
}
