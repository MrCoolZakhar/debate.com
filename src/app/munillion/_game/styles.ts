// The /munillion look (owner, 26 Nov 2026): a pixel-art UN General Assembly hall
// behind everything, the site's top bar floating over it, and the whole game
// on ONE screen on any device (100dvh, nothing to scroll). A delegate's hand
// sits behind the panels, dimmed, and grows (fast, then slowing, swaying and
// twisting) as the score climbs. Press Start 2P for labels and numbers, VT323
// for prompts and text; both have one weight, so weights are pinned to 400.

export const MUNILLION_CSS = `
.mn-page { background: #0E141B; color: #F3EEDF; overflow-x: clip; }
.mn-page .mn-px, .mn-page .mn-tx { font-weight: 400 !important; font-synthesis: none; }
.mn-px { font-family: var(--font-pixel), monospace; letter-spacing: .02em; line-height: 1.55; }
.mn-tx { font-family: var(--font-pixel-body), monospace; line-height: 1.15; }

.mn-shell { position: relative; }
.mn-stage {
  position: relative; overflow: hidden; isolation: isolate;
  /* the Motion to Save bar (SaleBar, 40px, --gv-sale-bar-offset) sits above the page while a sale runs */
  height: calc(100vh - var(--gv-sale-bar-offset, 0px)); height: calc(100dvh - var(--gv-sale-bar-offset, 0px)); min-height: 480px;
  display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; grid-template-columns: minmax(0, 1fr); gap: clamp(6px, 1.2vh, 12px);
  padding: 76px clamp(12px, 2vw, 24px) clamp(10px, 1.8vh, 18px);
}
/* below 1024px the site's bottom tab bar (62px, MobileTabBar) takes the bottom of the screen */
@media (max-width: 1023px) {
  .mn-stage { padding-top: 70px; height: calc(100vh - 62px - var(--gv-sale-bar-offset, 0px)); height: calc(100dvh - 62px - env(safe-area-inset-bottom, 0px) - var(--gv-sale-bar-offset, 0px)); min-height: 420px; }
}
.mn-bg { position: absolute; inset: -2%; z-index: -4; background: #1A2230 url('/games/munillion-hall.webp') center 35% / cover no-repeat;
  image-rendering: pixelated; animation: mn-drift 40s ease-in-out infinite alternate; }
@keyframes mn-drift { from { transform: scale(1.04) translate(0, 0); } to { transform: scale(1.09) translate(-1.5%, 1%); } }
.mn-shade { position: absolute; inset: 0; z-index: -3; background:
  linear-gradient(180deg, rgba(8,11,16,.78) 0%, rgba(8,11,16,.35) 22%, rgba(8,11,16,.3) 55%, rgba(8,11,16,.85) 100%); }
.mn-scan { position: absolute; inset: 0; z-index: 3; pointer-events: none; opacity: .12;
  background: repeating-linear-gradient(180deg, rgba(0,0,0,.7) 0 1px, transparent 1px 3px); }
.mn-motes { position: absolute; inset: 0; z-index: -2; pointer-events: none; overflow: hidden; }
.mn-mote { position: absolute; bottom: -12px; width: 4px; height: 4px; background: #EED98A; opacity: 0;
  animation: mn-rise var(--d, 14s) steps(28, end) infinite; animation-delay: var(--delay, 0s); }
.mn-mote.is-paper { width: 6px; height: 4px; background: #F3EEDF; }
@keyframes mn-rise { 0% { transform: translate(0, 0); opacity: 0; } 10% { opacity: .8; }
  50% { transform: translate(var(--x, 18px), -50vh); } 90% { opacity: .6; } 100% { transform: translate(0, -100vh); opacity: 0; } }

/* the growing hand: behind every panel, dimmed */
.mn-handlayer { position: absolute; inset: 0; z-index: -1; pointer-events: none; display: flex; justify-content: center; align-items: flex-end; }
.mn-grower { transform-origin: 50% 100%; will-change: transform; margin-bottom: 9vh; }
.mn-bob { display: flex; flex-direction: column; align-items: center; animation: mn-bob 2.4s ease-in-out infinite; transform-origin: 50% 100%; }
@keyframes mn-bob { 0%, 100% { transform: translateY(0) rotate(-1.2deg); } 50% { transform: translateY(-1.4vh) rotate(1.2deg); } }
.mn-hand-fig { filter: brightness(.68) saturate(.85) drop-shadow(0 0 24px rgba(238,217,138,.18)); opacity: .9; display: flex; flex-direction: column; align-items: center; }
.mn-placard { min-width: 20vh; max-width: min(70vw, 52vh); padding: 1vh 2vh .8vh; text-align: center; background: #FBF7EC; color: #1C1410;
  border: .6vh solid #1C1410; box-shadow: inset 0 -.8vh 0 #D8CFB8; font-size: clamp(18px, 3.4vh, 34px); overflow-wrap: anywhere; line-height: 1.05; }
.mn-placard small { display: block; color: #1B3828; font-size: clamp(7px, 1.1vh, 10px); margin-bottom: .5vh; }
.mn-placard.is-empty { color: #A99E86; }
.mn-arm { margin-top: -.9vh; line-height: 0; }
.mn-arm svg { width: 11vh !important; height: auto !important; }
.mn-dim { position: absolute; inset: 0; z-index: -1; pointer-events: none;
  background: radial-gradient(ellipse 55% 45% at 50% 42%, transparent 0%, rgba(8,11,16,.15) 60%, rgba(8,11,16,.5) 100%); }
.mn-halo { position: absolute; left: 50%; bottom: 30%; width: 70vh; height: 70vh; transform: translateX(-50%); z-index: -1; pointer-events: none; opacity: 0;
  background: conic-gradient(from 0deg, rgba(238,217,138,.0), rgba(238,217,138,.22), rgba(238,217,138,0) 12%, rgba(238,217,138,.22) 25%, rgba(238,217,138,0) 37%,
    rgba(238,217,138,.22) 50%, rgba(238,217,138,0) 62%, rgba(238,217,138,.22) 75%, rgba(238,217,138,0) 87%);
  border-radius: 50%; -webkit-mask: radial-gradient(closest-side, #000 30%, transparent); mask: radial-gradient(closest-side, #000 30%, transparent);
  animation: mn-spin 12s linear infinite; transition: opacity .6s; }
.mn-halo.is-on { opacity: 1; }
@keyframes mn-spin { to { transform: translateX(-50%) rotate(360deg); } }

/* the climb: a ladder of the five awards and a marker that climbs it after each answer */
.mn-climb { position: absolute; left: clamp(8px, 3.5vw, 56px); top: 20%; bottom: 18%; width: 200px; z-index: 2; pointer-events: none; }
.mn-climb-rail { position: absolute; left: 14px; top: 0; bottom: 0; width: 10px; border: 3px solid #0B0E13; background: rgba(12,16,23,.85); box-shadow: 0 0 0 2px rgba(238,217,138,.4); }
.mn-climb-fill { position: absolute; left: 0; right: 0; bottom: 0; height: 0; background: linear-gradient(0deg, #C9A84A, #EED98A); }
.mn-climb-rung { position: absolute; left: 0; display: flex; align-items: center; gap: 10px; transform: translateY(50%); }
.mn-climb-icon { width: 38px; height: 38px; display: flex; align-items: center; justify-content: center; background: rgba(12,16,23,.92); border: 3px solid rgba(238,217,138,.35);
  filter: grayscale(.85) brightness(.75); transition: filter .15s steps(2, end), border-color .15s steps(2, end); }
.mn-climb-name { color: rgba(243,238,223,.45); font-size: 8px; white-space: nowrap; text-shadow: 1px 1px 0 #0B0E13; }
.mn-climb-rung.is-lit .mn-climb-icon { filter: none; border-color: #EED98A; box-shadow: 0 0 14px rgba(238,217,138,.55); }
.mn-climb-rung.is-lit .mn-climb-name { color: #EED98A; }
.mn-climb-rung.is-pop .mn-climb-icon { animation: mn-pop .38s steps(4, end) 1; }
.mn-climb-marker { position: absolute; left: 4px; bottom: 0; width: 30px; height: 22px; transform: translateY(50%); }
.mn-climb-marker span { position: absolute; inset: 0; background: #FBF7EC; border: 3px solid #0B0E13; box-shadow: 0 0 0 2px #EED98A, 0 0 16px rgba(238,217,138,.7); }
.mn-climb-marker span::after { content: ''; position: absolute; left: 50%; bottom: -12px; width: 4px; height: 9px; margin-left: -2px; background: #0B0E13; }
@keyframes mn-spin-y { to { transform: rotateY(360deg); } }
.mn-spin-once { animation: mn-spin-y .9s steps(9, end) 1; }
@media (max-width: 760px) {
  /* below the answer and result cards, which fill the top half on a phone */
  .mn-climb { width: 46px; left: 6px; top: 47%; bottom: 13%; }
  .mn-climb-name { display: none; }
  .mn-climb-rail { left: 15px; }
  .mn-climb-icon { width: 32px; height: 32px; }
}

/* bursts and flashes */
.mn-burst { position: absolute; left: 50%; top: 46%; z-index: 4; pointer-events: none; }
.mn-bit { position: absolute; width: 8px; height: 8px; background: var(--c, #EED98A); animation: mn-bit 1.3s cubic-bezier(.15,.8,.3,1) forwards; }
@keyframes mn-bit { 0% { transform: translate(0, 0) rotate(0); opacity: 1; } 100% { transform: translate(var(--bx), var(--by)) rotate(var(--br)); opacity: 0; } }
.mn-flash { position: absolute; inset: 0; z-index: 5; pointer-events: none; background: #FFF6D0; animation: mn-flash .7s ease-out forwards; }
@keyframes mn-flash { from { opacity: .75; } to { opacity: 0; } }
.mn-shakeit { animation: mn-quake .5s steps(6, end) 1; }
@keyframes mn-quake { 0%, 100% { transform: translate(0, 0); } 20% { transform: translate(-6px, 3px); } 40% { transform: translate(5px, -4px); } 60% { transform: translate(-4px, 2px); } 80% { transform: translate(3px, -1px); } }

.mn-title-row { text-align: center; }
/* never wider than the screen: Press Start 2P is 1em a letter, so 9 letters fit in 9.6vw each */
.mn-stage > * { min-width: 0; }
.mn-title { margin: 0; color: #EED98A; font-size: clamp(24px, min(6.4vh, 9.6vw), 66px); line-height: 1.15;
  text-shadow: 3px 3px 0 #1B3828, -2px 0 0 rgba(255,90,120,.35), 2px 0 0 rgba(90,200,255,.35); }
.mn-tagline { margin: .8vh auto 0; color: #E6DFCC; font-size: clamp(13px, min(2.5vh, 2.5vw), 23px); white-space: nowrap; }
.mn-tag-short { display: none; }
@media (max-width: 760px) { .mn-tag-long { display: none; } .mn-tag-short { display: inline; } .mn-tagline { font-size: clamp(11px, 3.6vw, 18px); } }

.mn-panel { background: rgba(12,16,23,.88); border: 3px solid #EED98A; box-shadow: 0 0 0 3px #0B0E13, 5px 5px 0 3px rgba(0,0,0,.45); }
.mn-hud { width: min(100%, 1180px); justify-self: center; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; }
.mn-box { padding: .7vh 12px; min-width: 88px; }
.mn-box-label { color: #B9B09A; font-size: 8px; }
.mn-box-value { color: #EED98A; font-size: clamp(14px, 2.4vh, 20px); line-height: 1.3; }
.mn-progress { display: flex; flex-direction: column; align-items: center; gap: 5px; }
.mn-dots { display: flex; gap: 5px; }
.mn-dot { width: 13px; height: 13px; border: 2px solid #EED98A; background: rgba(14,18,26,.7); }
.mn-dot.is-done { background: #EED98A; }
.mn-dot.is-zero { background: #5C5547; border-color: #8D846F; }
.mn-dot.is-now { background: #7BC9A0; }
.mn-progress-label { color: #E6DFCC; font-size: 8px; text-align: center; }
.mn-progress-label em { font-style: normal; color: #1C1410; background: #EED98A; padding: 1px 5px; margin-left: 6px; }
.mn-sound { justify-self: end; }

.mn-main { width: 100%; min-height: 0; position: relative; display: grid; grid-template-columns: minmax(0, 1fr); }
.mn-centre { min-height: 0; display: flex; flex-direction: column; align-items: center; }
.mn-card { width: min(100%, 640px); padding: clamp(12px, 2.2vh, 24px) clamp(14px, 2vw, 24px); }
.mn-kicker { color: #FF8FA3; font-size: 9px; }
.mn-prompt { margin: 1vh 0 .4vh; color: #F3EEDF; font-size: clamp(24px, 4.4vh, 40px); text-wrap: balance; }
.mn-hint { margin: 0; color: #B9B09A; font-size: clamp(16px, 2.4vh, 20px); }
.mn-h2 { margin: 0; color: #EED98A; font-size: clamp(11px, min(2vh, 3.8vw), 17px); line-height: 1.6; overflow-wrap: anywhere; }
.mn-p { margin: 1vh 0 0; color: #E6DFCC; font-size: clamp(17px, 2.6vh, 21px); }

.mn-result { text-align: center; }
.mn-result-icon { display: flex; justify-content: center; animation: mn-pop .5s steps(5, end) 1; }
@keyframes mn-pop { 0% { transform: scale(.3); } 70% { transform: scale(1.18); } 100% { transform: scale(1); } }
.mn-tier-name { margin-top: .8vh; color: #EED98A; font-size: clamp(12px, min(2.4vh, 5vw), 22px); text-shadow: 2px 2px 0 #0B0E13; }
.mn-points { display: inline-block; margin-top: .8vh; padding: 4px 12px; background: #EED98A; color: #1C1410; font-size: clamp(12px, 2vh, 16px); border: 3px solid #0B0E13; }
.mn-points.is-zero { background: #8D846F; }
.mn-line { margin: .8vh 0 0; color: #E6DFCC; font-size: clamp(17px, 2.5vh, 21px); }
.mn-line a, .mn-answers a, .mn-link { color: #EED98A; text-decoration: underline; text-underline-offset: 3px; }

/* the compact right panel: today's seven and the scores */
.mn-side { display: none; position: absolute; top: 0; right: 0; width: min(370px, calc((100vw - 700px) / 2 - 44px)); max-height: 100%; flex-direction: column; gap: 10px; }
@media (min-width: 1340px) { .mn-side { display: flex; } .mn-board-btn { display: none !important; } }
.mn-side .mn-panel { padding: 10px 12px; }
.mn-side h2 { margin: 0 0 8px; color: #EED98A; font-size: 9px; }
.mn-mini { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; }
.mn-mini li { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 7px; align-items: center; color: #E6DFCC; font-size: 16px; }
.mn-mini li span { overflow-wrap: anywhere; }
.mn-mini .mn-px { color: #EED98A; font-size: 8px; }
.mn-mini .mn-num { width: 20px; height: 20px; border: 2px solid rgba(238,217,138,.6); display: flex; align-items: center; justify-content: center; font-size: 8px; color: #E6DFCC; }
.mn-mini .mn-num.is-now { background: #7BC9A0; color: #0B0E13; border-color: #7BC9A0; }
.mn-mini .is-muted { color: #8D846F; }

/* where a question's answers come from: an "i" on the result card and in the reveal */
.mn-source { display: flex; align-items: flex-start; justify-content: center; gap: 8px; margin: .8vh 0 0; color: #B9B09A; font-size: 17px; text-align: left; }
.mn-result .mn-source { align-items: center; }
.mn-info { flex: none; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center; border: 2px solid #EED98A; background: rgba(14,18,26,.8);
  color: #EED98A; font-size: 9px; line-height: 1; cursor: pointer; padding: 0; }

.mn-flag { display: inline-block; vertical-align: -3px; margin-right: 6px; object-fit: contain; image-rendering: auto; }
.mn-round-a .mn-flag, .mn-a .mn-flag { vertical-align: -2px; }

/* the answer bar */
.mn-bar-zone { width: min(100%, 720px); justify-self: center; position: relative; z-index: 2; }
.mn-answer-row { display: flex; gap: 8px; align-items: stretch; }
.mn-timer { width: 54px; height: 54px; flex: none; border-radius: 50%; border: 3px solid rgba(238,217,138,.35); background: rgba(12,16,23,.92);
  display: flex; align-items: center; justify-content: center; color: #EED98A; font-size: 13px; position: relative; }
/* the ring sits exactly on the circle's 3px border at any size (r 28.5 in a 60 box = the border's middle) */
.mn-timer svg { position: absolute; top: -3px; left: -3px; width: calc(100% + 6px); height: calc(100% + 6px); transform: rotate(-90deg); overflow: visible; }
.mn-timer.is-low { color: #FF8FA3; animation: mn-blink 1s steps(2, end) infinite; }
@keyframes mn-blink { 50% { opacity: .55; } }
.mn-input { flex: 1; min-width: 0; height: 54px; padding: 0 14px; border: 3px solid #EED98A; border-radius: 0; outline: none;
  background: rgba(12,16,23,.94); color: #F3EEDF; font-size: 26px; }
.mn-input::placeholder { color: #8D846F; }
.mn-input:focus { box-shadow: 0 0 0 3px rgba(238,217,138,.35); }
.mn-bubble { position: absolute; left: 50%; bottom: calc(100% + 8px); transform: translateX(-50%); width: max-content; max-width: 100%; padding: 7px 14px; text-align: center; animation: mn-pop .3s steps(3, end) 1; }
.mn-bubble .mn-tx { font-size: 21px; color: #F3EEDF; }
.mn-bubble .mn-tx b { color: #7BC9A0; font-weight: 400; }
.mn-bubble .mn-px { font-size: 8px; color: #B9B09A; margin-top: 3px; }
.mn-msg { position: absolute; left: 0; right: 0; bottom: calc(100% + 6px); margin: 0; text-align: center; color: #FF8FA3; font-size: 20px; text-shadow: 1px 1px 0 #0B0E13; }
@keyframes mn-shake { 0%, 100% { transform: translateX(0); } 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
.mn-shake { animation: mn-shake 240ms steps(4, end) 1; }
.mn-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-top: 8px; }
.mn-row.is-center { justify-content: center; }

.mn-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 0 16px; min-height: 48px;
  background: #FF8FA3; color: #1C1410; border: 3px solid #0B0E13; box-shadow: 4px 4px 0 #0B0E13; border-radius: 0; outline: none;
  cursor: pointer; font-size: 10px; text-decoration: none; transition: transform 80ms steps(2, end), box-shadow 80ms steps(2, end); }
.mn-btn:active { transform: translate(3px, 3px); box-shadow: 1px 1px 0 #0B0E13; }
.mn-btn:focus-visible { box-shadow: 0 0 0 3px #EED98A, 4px 4px 0 #0B0E13; }
.mn-btn:disabled { opacity: .5; cursor: default; }
.mn-btn.is-gold { background: #EED98A; }
.mn-btn.is-ghost { background: rgba(12,16,23,.9); color: #F3EEDF; border-color: #EED98A; }
.mn-btn.is-small { min-height: 34px; font-size: 8px; padding: 0 10px; box-shadow: 3px 3px 0 #0B0E13; }
.mn-btn.is-wide { width: 100%; min-height: 54px; font-size: 12px; }
.mn-btn.is-icon { min-height: 34px; width: 38px; padding: 0; font-size: 10px; }

/* summary: fills the middle and scrolls inside, so the page itself never scrolls */
.mn-summary { width: min(100%, 760px); height: 100%; overflow-y: auto; padding: clamp(14px, 2.4vh, 26px); text-align: center; overscroll-behavior: contain; }
/* beside the side scoreboard the end screen is a little narrower, so the two never touch */
@media (min-width: 1340px) { .mn-summary { width: min(100%, 700px); } }
.mn-total { color: #EED98A; font-size: clamp(26px, min(6vh, 11vw), 56px); line-height: 1.2; margin-top: 1vh; }
.mn-total small { color: #B9B09A; font-size: .3em; }
.mn-icons { display: flex; justify-content: center; gap: 10px; flex-wrap: wrap; margin: 1.6vh 0 4px; }
.mn-icons figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; }
.mn-icons figcaption { color: #B9B09A; font-size: 8px; }
.mn-countdown { margin-top: 1.4vh; color: #7BC9A0; font-size: 9px; }
.mn-answers { text-align: left; margin-top: 2.4vh; }
.mn-answers-head { display: flex; align-items: baseline; gap: 10px; color: #B9B09A; font-size: 8px; padding-bottom: 8px; border-bottom: 2px dashed rgba(238,217,138,.3); }
.mn-answers-head b { color: #EED98A; font-weight: 400; }
.mn-round { border-bottom: 2px dashed rgba(238,217,138,.18); }
.mn-round-btn { width: 100%; display: grid; grid-template-columns: 20px 30px minmax(0, 1fr) auto 14px; gap: 10px; align-items: center;
  padding: 10px 4px; background: none; border: 0; outline: none; cursor: pointer; text-align: left; color: inherit; }
.mn-round-btn:focus-visible { box-shadow: inset 0 0 0 2px #EED98A; }
.mn-round-n { color: #8D846F; font-size: 8px; }
.mn-round-q { display: block; color: #B9B09A; font-size: 16px; overflow-wrap: anywhere; }
.mn-round-a { display: block; color: #F3EEDF; font-size: 22px; overflow-wrap: anywhere; }
.mn-round-pts { color: #EED98A; font-size: 9px; }
.mn-round-chev { color: #EED98A; font-size: 9px; transition: transform .2s steps(2, end); }
.mn-round.is-open .mn-round-chev { transform: rotate(90deg); }
.mn-round-body { padding: 0 4px 12px 30px; }
.mn-filters { display: flex; gap: 6px; flex-wrap: wrap; }
.mn-filter { padding: 6px 9px; border: 2px solid rgba(238,217,138,.45); background: rgba(14,18,26,.7); color: #E6DFCC; font-size: 7px; cursor: pointer; outline: none; border-radius: 0; }
.mn-filter.is-on { border-color: #EED98A; background: #EED98A; color: #1C1410; }
.mn-filter:focus-visible { box-shadow: 0 0 0 2px #7BC9A0; }
.mn-search { width: 100%; margin-top: 10px; height: 40px; padding: 0 12px; border: 2px solid rgba(238,217,138,.45); border-radius: 0; outline: none;
  background: rgba(10,14,20,.9); color: #F3EEDF; font-size: 21px; }
.mn-search:focus { border-color: #EED98A; }
.mn-list { list-style: none; margin: 10px 0 0; padding: 0 6px 0 0; max-height: 300px; overflow-y: auto; }
.mn-list li { display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; gap: 10px; align-items: start; padding: 6px 0; border-bottom: 1px solid rgba(238,217,138,.1); }
.mn-list li.is-mine { background: rgba(238,217,138,.14); }
.mn-list .mn-a { color: #F3EEDF; font-size: 20px; overflow-wrap: anywhere; }
.mn-list .mn-note { display: block; color: #B9B09A; font-size: 16px; overflow-wrap: anywhere; }
.mn-list .mn-px { color: #EED98A; font-size: 8px; padding-top: 4px; }
.mn-list-foot { display: flex; justify-content: space-between; gap: 10px; margin-top: 8px; color: #8D846F; font-size: 7px; }

/* while the placard grows: the answer shows, the score doesn't */
.mn-growing { text-align: center; }
.mn-grow-answer { margin: 1.2vh 0 0; color: #F3EEDF; font-size: clamp(28px, 5vh, 44px); overflow-wrap: anywhere; }
.mn-grow-dots { margin-top: .6vh; color: #EED98A; font-size: 22px; letter-spacing: .4em; }
.mn-grow-dots span { animation: mn-dot 1.2s steps(2, end) infinite; }
.mn-grow-dots span:nth-child(2) { animation-delay: .2s; }
.mn-grow-dots span:nth-child(3) { animation-delay: .4s; }
@keyframes mn-dot { 0%, 100% { opacity: .2; } 50% { opacity: 1; } }
.mn-btn.is-waiting { cursor: default; background: repeating-linear-gradient(45deg, #EED98A 0 12px, #E2CB74 12px 24px); background-size: 34px 34px; animation: mn-stripes .8s linear infinite; }
@keyframes mn-stripes { to { background-position: 34px 0; } }

/* the "add it to Gavelling?" pop-up after naming a conference that isn't listed */
.mn-modal-back { position: absolute; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(5,8,12,.62); }
.mn-modal { position: relative; width: min(100%, 470px); padding: 30px 22px 22px; text-align: center; animation: mn-pop .35s steps(4, end) 1; }
.mn-modal-x { position: absolute; top: -16px; right: -16px; width: 36px; height: 36px; border: 3px solid #0B0E13; background: #EED98A; color: #1C1410; font-size: 11px; cursor: pointer; outline: none; box-shadow: 3px 3px 0 #0B0E13; }
.mn-modal-x:focus-visible { box-shadow: 0 0 0 3px #7BC9A0; }
.mn-modal-plus { position: absolute; top: -34px; left: 50%; transform: translateX(-50%); width: 60px; height: 60px; display: flex; align-items: center; justify-content: center;
  background: #7BC9A0; color: #0B0E13; border: 3px solid #0B0E13; box-shadow: 4px 4px 0 #0B0E13; font-family: var(--font-pixel), monospace; font-size: 30px; line-height: 1; animation: mn-throb 1.4s steps(2, end) infinite; }
@keyframes mn-throb { 50% { transform: translateX(-50%) scale(1.12); } }
.mn-gold { color: #EED98A; font-weight: 400; }

/* today's scoreboard (Leaderboard.tsx): on the side of the hall on wide screens, a pop-up on phones */
.mn-board-side { display: flex; flex-direction: column; min-height: 0; max-height: 100%; padding: 0 !important; overflow: hidden;
  animation: mn-board-glow 2.4s ease-in-out infinite; }
@keyframes mn-board-glow { 50% { box-shadow: 0 0 0 3px #0B0E13, 5px 5px 0 3px rgba(0,0,0,.45), 0 0 26px 2px rgba(238,217,138,.38); } }
.mn-board-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 14px 11px; background: #EED98A; color: #1C1410; }
.mn-board-head h2 { margin: 0; display: flex; align-items: center; gap: 9px; font-size: 14px; color: #1C1410; }
.mn-board-head span { font-size: 10px; color: #5C4A1E; }
.mn-board-side > .mn-board-list, .mn-board-side > .mn-board-note, .mn-board-side > .mn-board-cta, .mn-board-side > .mn-board-me { margin-left: 10px; margin-right: 10px; }
.mn-board-list { list-style: none; margin: 8px 0 0; padding: 0 4px 0 0; overflow-y: auto; overscroll-behavior: contain; min-height: 0; max-height: 300px;
  scrollbar-width: thin; scrollbar-color: #EED98A transparent; }
.mn-board-list.is-tall { max-height: none; flex: 1; }
.mn-board-list.is-locked { overflow: hidden; filter: blur(1.5px); opacity: .7; }
.mn-board-row { display: grid; grid-template-columns: minmax(38px, auto) minmax(0, 1fr) auto; gap: 8px; align-items: center; padding: 8px 6px; border-bottom: 2px dashed rgba(238,217,138,.16); }
.mn-board-row.is-gold { background: linear-gradient(90deg, rgba(238,217,138,.22), rgba(238,217,138,0)); }
.mn-board-row.is-silver { background: linear-gradient(90deg, rgba(201,209,219,.16), rgba(201,209,219,0)); }
.mn-board-row.is-bronze { background: linear-gradient(90deg, rgba(214,154,106,.18), rgba(214,154,106,0)); }
.mn-board-row.is-me { background: rgba(123,201,160,.2); box-shadow: inset 3px 0 0 #7BC9A0; }
.mn-board-row.is-flash { animation: mn-board-flash 1.2s steps(6, end) 1; }
@keyframes mn-board-flash { 0%, 40% { background: rgba(123,201,160,.6); } }
.mn-board-row.is-skeleton span { display: block; height: 14px; background: rgba(238,217,138,.12); }
.mn-board-place { min-width: 34px; height: 34px; padding: 0 3px; display: flex; align-items: center; justify-content: center; color: #E6DFCC; font-size: 12px; }
.mn-board-place.is-gold { background: #EED98A; color: #1C1410; border: 2px solid #0B0E13; box-shadow: 2px 2px 0 #0B0E13; }
.mn-board-place.is-silver { background: #C9D1DB; color: #1C1410; border: 2px solid #0B0E13; box-shadow: 2px 2px 0 #0B0E13; }
.mn-board-place.is-bronze { background: #D69A6A; color: #1C1410; border: 2px solid #0B0E13; box-shadow: 2px 2px 0 #0B0E13; }
.mn-board-who { display: grid; grid-template-columns: 36px minmax(0, 1fr); gap: 9px; align-items: center; min-width: 0; color: inherit; text-decoration: none; text-align: left; }
.mn-board-av { width: 36px; height: 36px; border: 2px solid #0B0E13; background: #2A2F38; object-fit: cover; display: flex; align-items: center; justify-content: center; color: #EED98A; font-size: 11px; }
.mn-board-name { display: block; color: #FFFFFF; font-size: 21px; line-height: 1.05; overflow-wrap: anywhere; }
.mn-board-from { display: flex; gap: 6px; align-items: center; color: #D8D0BC; font-size: 16px; overflow-wrap: anywhere; margin-top: 2px; }
.mn-board-pts { color: #EED98A; font-size: 14px; }
.mn-board-ghost { display: block; height: 12px; background: rgba(238,217,138,.18); }
.mn-board-note { margin: 12px 0 14px; text-align: center; color: #E6DFCC; font-size: 20px; }
.mn-board-cta { margin: 12px 0 14px; text-align: center; color: #E6DFCC; font-size: 20px; }
.mn-board-cta p { margin: 0 0 8px; }
.mn-board-me { margin: 8px 0 10px; padding-top: 8px; border-top: 3px solid #EED98A; }
.mn-board-me-label { color: #E6DFCC; font-size: 10px; line-height: 1.6; margin: 0 0 8px 2px; }
.mn-board-row.is-pinned { width: 100%; border: 0; cursor: pointer; font: inherit; color: inherit; }
.mn-board-row.is-pinned:disabled { cursor: default; }
.mn-board-row.is-pinned:focus-visible { box-shadow: inset 3px 0 0 #7BC9A0, 0 0 0 2px #EED98A; }
.mn-modal.is-board { width: min(100%, 560px); max-height: calc(100% - 40px); display: flex; flex-direction: column; text-align: left; padding: 0; overflow: visible; }
.mn-modal.is-board > .mn-board-head { margin: 0; padding-right: 30px; }
@media (max-width: 1023px) { .mn-modal.is-board { margin-top: 64px; max-height: calc(100% - 100px); } }
.mn-modal.is-board > .mn-board-list, .mn-modal.is-board > .mn-board-note, .mn-modal.is-board > .mn-board-cta, .mn-modal.is-board > .mn-board-me { margin-left: 12px; margin-right: 12px; }
@media (prefers-reduced-motion: reduce) { .mn-board-side, .mn-board-row.is-flash { animation: none; } }

.mn-modal-trophy { position: absolute; top: -34px; left: 50%; transform: translateX(-50%); width: 60px; height: 60px; display: flex; align-items: center; justify-content: center;
  background: #EED98A; color: #1C1410; border: 3px solid #0B0E13; box-shadow: 4px 4px 0 #0B0E13; }
.mn-place-of { margin: 8px 0 0; color: #EED98A; font-size: 10px; }

/* "Add <name>" on the end screen */
.mn-add-cta { margin: 4px 0 10px 30px; display: flex; flex-wrap: wrap; gap: 8px; }
.mn-add-big { display: inline-flex; align-items: center; gap: 10px; padding: 8px 14px 8px 8px; background: #7BC9A0; color: #0B0E13; border: 3px solid #0B0E13; box-shadow: 4px 4px 0 #0B0E13;
  cursor: pointer; outline: none; font-size: 20px; text-align: left; }
.mn-add-big:active { transform: translate(3px, 3px); box-shadow: 1px 1px 0 #0B0E13; }
.mn-add-big:focus-visible { box-shadow: 0 0 0 3px #EED98A, 4px 4px 0 #0B0E13; }
.mn-add-big .mn-add-plus { width: 34px; height: 34px; flex: none; display: flex; align-items: center; justify-content: center; background: #0B0E13; color: #7BC9A0; font-family: var(--font-pixel), monospace; font-size: 18px; }

@media (max-width: 640px) {
  .mn-hud { grid-template-columns: auto 1fr auto; gap: 6px; }
  .mn-box { min-width: 64px; padding: 4px 8px; }
  .mn-dot { width: 10px; height: 10px; }
  .mn-timer { width: 48px; height: 48px; }
  .mn-input { height: 48px; font-size: 22px; }
  .mn-btn.is-wide { min-height: 48px; }
}
/* the short guide under the game (for new players and search engines; below the one-screen game) */
.mn-about { background: #0E141B; border-top: 3px solid rgba(238,217,138,.35); padding: clamp(32px, 5vw, 64px) clamp(16px, 4vw, 48px); }
.mn-about-inner { max-width: 1100px; margin: 0 auto; display: grid; gap: 14px; }
.mn-about h2 { margin: 18px 0 4px; color: #EED98A; font-size: clamp(13px, 1.6vw, 17px); line-height: 1.6; }
.mn-about p, .mn-about li, .mn-about dd { color: #E6DFCC; font-size: 21px; line-height: 1.3; margin: 0; }
.mn-about-tiers { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); }
.mn-about-tiers b { display: inline-block; min-width: 44px; color: #EED98A; font-size: 11px; font-weight: 400; }
.mn-about-faq { margin: 0; display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
.mn-about-faq dt { color: #F3EEDF; font-size: 23px; margin-bottom: 4px; }
.mn-about-faq dd { margin: 0; color: #B9B09A; }
.mn-about-links { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px 24px; }
.mn-about-links a { color: #EED98A; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
/* "MUN Conferences Near You" at the bottom of the page (owner, 7 Dec 2026) */
.mn-near-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); }
.mn-near-card { display: flex; gap: 12px; align-items: flex-start; min-height: 92px; padding: 12px; background: #161E28; color: #E6DFCC;
  border: 3px solid #0B0E13; box-shadow: 4px 4px 0 #0B0E13; text-decoration: none; outline: none; }
.mn-near-card:hover { background: #1C2633; }
.mn-near-card:active { transform: translate(3px, 3px); box-shadow: 1px 1px 0 #0B0E13; }
.mn-near-card:focus-visible { box-shadow: 0 0 0 3px #EED98A, 4px 4px 0 #0B0E13; }
.mn-near-card.is-skeleton { background: #161E28; opacity: .55; }
.mn-near-logo { width: 48px; height: 48px; flex: none; display: flex; align-items: center; justify-content: center; background: #F3EEDF; color: #0B0E13; border-radius: 50%; overflow: hidden; font-size: 12px; }
.mn-near-logo img { width: 100%; height: 100%; object-fit: contain; }
.mn-near-text { display: grid; gap: 2px; min-width: 0; }
.mn-near-name { color: #F3EEDF; font-size: 23px; line-height: 1.1; overflow-wrap: anywhere; }
.mn-near-full { color: #B9B09A; font-size: 17px; line-height: 1.15; overflow-wrap: anywhere; }
.mn-near-meta { display: flex; align-items: center; gap: 6px; color: #B9B09A; font-size: 17px; line-height: 1.2; }

/* "Conferences for You" on the end screen (ForYouConferences.tsx): a column left of the end screen on wide
   screens, mirroring the scoreboard on the right, and inside the end screen where there is no room for it */
.mn-fy h2 { margin: 0 0 10px; color: #EED98A; font-size: 9px; line-height: 1.6; }
.mn-fy-list { display: grid; gap: 12px; grid-template-columns: minmax(0, 1fr); }
.mn-fy .mn-near-card { min-height: 0; padding: 10px; gap: 10px; }
.mn-fy .mn-near-card.is-skeleton { min-height: 92px; }
.mn-fy .mn-flag { flex: none; margin-right: 0; }
.mn-fy.is-inline { margin-top: 2.4vh; text-align: left; }
.mn-fy.is-inline h2 { text-align: center; }
.mn-fy.is-side { position: absolute; top: 0; left: 0; width: min(370px, calc((100vw - 700px) / 2 - 44px)); max-height: 100%; overflow-y: auto; overscroll-behavior: contain;
  padding: 12px 14px 16px 12px; scrollbar-width: thin; scrollbar-color: #EED98A transparent; }
@media (min-width: 720px) and (max-width: 1339px) {
  .mn-fy.is-inline .mn-fy-list { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .mn-fy.is-inline .mn-near-card { flex-direction: column; align-items: center; text-align: center; }
  .mn-fy.is-inline .mn-near-text { justify-items: center; }
}

/* phones: while a game is in play the site's bars step aside and the game takes the whole screen */
@media (max-width: 1023px) {
  html.mn-playing .mn-nav, html.mn-playing .gv-salebar { display: none !important; }
  html.mn-playing body { padding-bottom: 0 !important; }
  html.mn-playing .mn-stage { padding-top: max(14px, env(safe-area-inset-top, 0px)); height: 100vh; height: 100dvh; padding-bottom: max(12px, env(safe-area-inset-bottom, 0px)); }
}
/* phones, end screen (owner, 30 Nov 2026: scrolling felt strange and laggy): ONE scroll, the end screen itself, so an
   answer list never catches the finger as a second scroll box; and the hall holds still behind it, so scrolling only
   moves the panel (paused, not removed, so nothing jumps) */
@media (max-width: 1023px) {
  .mn-list { max-height: none; overflow: visible; }
  .mn-stage.is-done .mn-bg, .mn-stage.is-done .mn-mote, .mn-stage.is-done .mn-bob, .mn-stage.is-done .mn-halo { animation-play-state: paused; }
}
/* phones, keyboard up (MunillionGame sets is-keyboard from the visual viewport): the stage covers exactly the screen
   above the keys, so the browser has nothing to scroll and the hall never slides while typing */
.mn-stage.is-keyboard { position: fixed; left: 0; right: 0; top: var(--mn-kb-top, 0px); z-index: 40;
  height: var(--mn-kb-h, 100dvh) !important; min-height: 0 !important; padding-top: 10px !important; padding-bottom: 8px !important; }
.mn-stage.is-keyboard .mn-prompt { font-size: clamp(20px, 3.6vh, 32px); }
.mn-stage.is-keyboard .mn-card { padding-top: 10px; padding-bottom: 10px; }
/* phones: less on the first screen (owner, 27 Nov 2026: "quite crammed on the phone") */
.mn-phone-only { display: none; }
@media (max-width: 760px) {
  .mn-wide-only { display: none; }
  .mn-phone-only { display: inline; }
  .mn-title { font-size: clamp(22px, 8.4vw, 40px); }
  .mn-card { padding: 14px 16px; }
  .mn-stage.is-quiet-hud > .mn-hud { visibility: hidden; height: 0; overflow: hidden; }
}
/* phones, before the game starts (Peter, 22 Dec 2026, Round 4: "I love the MUNillion game page"): the hall is a
   rounded picture like the homepage's, one plain title and one gold button, real conferences under it. The game itself,
   from the first question on, is the same full pixel screen as always. */
.mn-real { display: none; }
@media (max-width: 639px) {
  .mn-page { background: #FAF8F3; }
  .mn-shell:has(.mn-stage.is-door) { padding: 8px 8px 0; }
  .mn-shell:has(.mn-stage.is-door) .mn-nav { position: absolute; top: 8px; left: 8px; right: 8px; z-index: 30; }
  .mn-stage.is-door { height: auto; min-height: clamp(430px, calc(100svh - 62px - 296px), 540px); border-radius: 32px; padding: 100px 22px 20px; grid-template-rows: auto 1fr auto; gap: 0; }
  .mn-stage.is-door .mn-handlayer, .mn-stage.is-door .mn-dim, .mn-stage.is-door .mn-halo, .mn-stage.is-door .mn-scan, .mn-stage.is-door .mn-motes,
  .mn-stage.is-door > .mn-hud, .mn-stage.is-door > div:empty:not(.mn-bg):not(.mn-shade), .mn-stage.is-door .mn-intro-kicker, .mn-stage.is-door .mn-tagline { display: none; }
  .mn-stage.is-door .mn-bg { animation: none; inset: 0; background-position: center 22%; }
  .mn-stage.is-door .mn-shade { background: linear-gradient(180deg, rgba(8,11,16,.62) 0%, rgba(8,11,16,.3) 34%, rgba(8,11,16,.5) 56%, rgba(8,11,16,.92) 100%); }
  .mn-stage.is-door .mn-title { font-size: clamp(26px, 8.9vw, 38px); }
  .mn-stage.is-door .mn-main { align-content: end; }
  .mn-stage.is-door .mn-centre { align-items: stretch; }
  .mn-stage.is-door .mn-panel.mn-card { width: 100%; min-height: 0 !important; background: none; border: 0; box-shadow: none; padding: 28px 0 0; display: flex !important; flex-wrap: wrap; align-items: center; gap: 0 20px; }
  .mn-stage.is-door .mn-card > * { flex: 1 1 100%; }
  .mn-page .mn-stage.is-door .mn-card .mn-px, .mn-page .mn-stage.is-door .mn-card .mn-tx, .mn-page .mn-stage.is-door .mn-bar-zone .mn-px { font-family: var(--font-brand), sans-serif; letter-spacing: 0; font-weight: 500 !important; }
  .mn-page .mn-stage.is-door .mn-card .mn-h2 { color: #FFFFFF; font-size: 27px; font-weight: 800 !important; letter-spacing: -.03em; line-height: 1.12; margin: 0 !important; }
  .mn-page .mn-stage.is-door .mn-card .mn-p { color: #FFFFFF; font-size: 16.5px; line-height: 1.36; margin-top: 6px; }
  .mn-page .mn-stage.is-door .mn-card .mn-intro-sign { flex: 0 1 auto; font-size: 15px; margin-top: 14px; }
  .mn-page .mn-stage.is-door .mn-card .mn-intro-sign .mn-link { color: #FFFFFF; font-weight: 700 !important; text-decoration-thickness: 2px; text-underline-offset: 4px; }
  .mn-stage.is-door .mn-card .mn-row { flex: 0 0 auto; margin-top: 14px; }
  .mn-page .mn-stage.is-door .mn-card .mn-board-btn { min-height: 0; padding: 0; background: none; border: 0; box-shadow: none; color: #FFFFFF; font-size: 15px; font-weight: 700 !important; text-decoration: underline 2px; text-underline-offset: 4px; }
  .mn-stage.is-door .mn-board-btn svg { display: none; }
  .mn-page .mn-stage.is-door .mn-bar-zone { margin-top: 18px; }
  .mn-page .mn-stage.is-door .mn-bar-zone .mn-btn { width: 100%; min-height: 56px; border: 0; border-radius: 16px; background: #EED98A; color: #1C1410; font-size: 18px; font-weight: 700 !important;
    box-shadow: inset 0 1px 0 rgba(255,255,255,.6), inset 0 -1px 0 rgba(120,88,10,.22), 0 1px 2px rgba(90,66,10,.28); transition: transform .15s; }
  .mn-page .mn-stage.is-door .mn-bar-zone .mn-btn:active { transform: scale(.97); }
  .mn-page .mn-stage.is-door button:focus-visible { outline: 3px solid #FFFFFF; outline-offset: 3px; }

  .mn-real { display: block; padding: 22px 16px 10px; font-family: var(--font-brand), sans-serif; color: #1C1410; }
  .mn-real-h { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 0 4px 12px; }
  .mn-real-h h2 { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -.025em; line-height: 1.2; }
  .mn-real-h a { font-size: 15px; font-weight: 700; color: #1C1410; text-decoration: none; box-shadow: 0 2px 0 #1C1410; white-space: nowrap; }
  .mn-real-l { display: grid; gap: 11px; }

  /* the guide and the conferences near you, on the light page */
  .mn-page .mn-about { background: none; border-top: 0; padding: 28px 20px 8px; }
  .mn-page .mn-about .mn-px, .mn-page .mn-about .mn-tx, .mn-page .mn-about h2 { font-family: var(--font-brand), sans-serif; letter-spacing: 0; }
  .mn-page .mn-about h2 { color: #1C1410; font-size: 21px; font-weight: 800 !important; letter-spacing: -.025em; line-height: 1.2; margin: 14px 0 0; }
  .mn-page .mn-about p, .mn-page .mn-about li, .mn-page .mn-about dd { color: #5C5248; font-size: 16px; line-height: 1.5; }
  .mn-page .mn-about-tiers b { color: #8A6614; font-size: 18px; font-weight: 800 !important; }
  .mn-page .mn-about-faq { grid-template-columns: minmax(0, 1fr); }
  .mn-page .mn-about-faq dt { color: #1C1410; font-size: 17px; font-weight: 700; }
  .mn-page .mn-about-links a { color: #1C1410; }
  .mn-page .mn-near { padding-bottom: 32px; }
  .mn-page .mn-near-grid { grid-template-columns: minmax(0, 1fr); gap: 11px; }
  .mn-page .mn-near-card { background: #FFFFFF; border: 0; border-radius: 20px; box-shadow: 0 1px 2px rgba(60,44,20,.10), 0 8px 20px -12px rgba(60,44,20,.24); font-family: var(--font-brand), sans-serif; }
  .mn-page .mn-near-card.is-skeleton { background: #EFE9DB; }
  .mn-page .mn-near-name { color: #1C1410; font-size: 18px; font-weight: 800; letter-spacing: -.015em; line-height: 1.15; }
  .mn-page .mn-near-full { color: #5C5248; font-size: 14px; line-height: 1.3; }
  .mn-page .mn-near-meta { color: #5C5248; font-size: 14px; line-height: 1.3; }
}
@media (max-height: 640px) {
  .mn-tagline { display: none; }
  .mn-hint { display: none; }
}
.mn-loading { margin: 0; font-size: clamp(11px, 1.6vh, 14px); letter-spacing: .06em; animation: mn-pulse 1.2s steps(2) infinite; }
.mn-wait { position: fixed; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 60;
  padding: 12px 16px; background: rgba(8,10,9,.92); border: 2px solid #E6DFCC; color: #E6DFCC; font-size: 11px; letter-spacing: .06em; white-space: nowrap; }
.mn-wait-dots::after { content: ''; display: inline-block; width: 3ch; text-align: left; animation: mn-wait-dots 1.2s steps(4) infinite; }
@keyframes mn-wait-dots { 0% { content: ''; } 25% { content: '.'; } 50% { content: '..'; } 75% { content: '...'; } }
@keyframes mn-pulse { 50% { opacity: .45; } }
@media (prefers-reduced-motion: reduce) {
  .mn-mote, .mn-bob, .mn-timer.is-low, .mn-shake, .mn-bg, .mn-halo, .mn-shakeit, .mn-bit { animation: none; }
}
`;
