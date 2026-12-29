'use client';

// Gift 23 of the advent calendar (Christian, 22 Dec 2026): the one-word guessing game. Design canvas "Advent Gifts
// 8 to 20", boards Gift23CrisisWaitlist (intro), Gift23Play and Gift23Reveal. Three screens in one card: the intro,
// the game, and the reveal that announces Gavelling Crisis. The rules and the saved guesses are in src/lib/munWordle.ts.
//
// uid null (a preview) reads and writes nothing: the guesses stay in memory. The answer is never hinted at before the
// game is over; the intro's coloured board is a fixed example scored against GAVELS.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from '@/app/conferences/IntentLink';
import { Delete } from 'lucide-react';
import type { AdventDraw } from '@/lib/advent';
import {
  CRISIS_OUT_AT, MAX_TRIES, MUN_WORDLE_NAME, WORD_LENGTH, isGameOver, isKnownWord, isSolved, keyStates, loadGuesses, loadWords,
  saveGuesses, scoreGuess, type LetterState,
} from '@/lib/munWordle';

const EXAMPLE = ['MOTION', 'CHAIRS', 'LEVELS', 'GAVELS'];
const EXAMPLE_ANSWER = 'GAVELS';
const KEY_ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
const STATE_WORDS: Record<LetterState, string> = { right: 'right place', 'wrong-place': 'wrong place', absent: 'not in the word' };

const FLIP_STEP_MS = 120;
const FLIP_MS = 420;
const FLIP_TOTAL_MS = FLIP_STEP_MS * (WORD_LENGTH - 1) + FLIP_MS;
const REVEAL_WAIT_MS = 700;

const DOTS = Array.from({ length: 40 }, (_, i) => ({
  left: (i * 61 + 7) % 100,
  top: (i * 37 + 11) % 100,
  size: 2 + (i % 3),
  color: ['#E0B43A', '#F6EEE3', '#7FD1A0'][i % 3],
  delay: -((i * 0.9) % 6),
}));
const CONFETTI = Array.from({ length: 46 }, (_, i) => ({
  left: (i * 43 + 5) % 100,
  color: ['#E0B43A', '#7FD1A0', '#F6EEE3'][i % 3],
  dur: 3.6 + ((i * 7) % 20) / 10,
  delay: ((i * 13) % 30) / 10,
  size: 6 + (i % 3) * 2,
}));

const CSS = `
.mw{--right:#2E8B57;--wrong:#E0B43A;--absent:#3E4A45;position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;margin-top:12px;border-radius:20px;overflow:hidden;color:#F6EEE3;
  background:radial-gradient(70% 70% at 75% 20%,rgba(224,180,58,.16) 0%,transparent 55%),radial-gradient(90% 90% at 20% 90%,#0E3B2A 0%,#0A2A1E 50%,#06180F 100%);box-shadow:0 20px 44px rgba(0,0,0,.5)}
.mw-deco{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.mw-dot{position:absolute;border-radius:50%;opacity:.5;animation:mwTwinkle 6s ease-in-out infinite}
@keyframes mwTwinkle{0%,100%{opacity:.15}50%{opacity:.8}}
.mw-scroll{position:relative;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;padding:24px 36px;scrollbar-width:thin;scrollbar-color:rgba(246,238,227,.35) transparent}
.mw-scroll::-webkit-scrollbar{width:6px}
.mw-scroll::-webkit-scrollbar-thumb{background:rgba(246,238,227,.35);border-radius:3px}
.mw-two{margin:auto;display:grid;grid-template-columns:auto minmax(0,460px);gap:44px;align-items:center;justify-content:center}
.mw-text{display:flex;flex-direction:column;gap:14px;min-width:0}
.mw-text p,.mw-text h2{margin:0}
.mw-eyebrow{font-size:13px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#E0B43A}
.mw-title{font-size:64px;font-weight:900;letter-spacing:-.03em;line-height:1.02;outline:none}
.mw-title.end{font-size:56px}
.mw-p{font-size:18px;line-height:1.5}
.mw-p.end{font-size:17px}
.mw-legend{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px;font-size:15px}
.mw-legend li{display:flex;align-items:center;gap:10px}
.mw-legend i{width:20px;height:20px;border-radius:5px;flex:none}
.mw-btn{display:flex;align-items:center;justify-content:center;width:100%;height:56px;border:0;border-radius:12px;background:#E0B43A;color:#0A2A1E;font:800 18px var(--font-brand),Inter,sans-serif;text-decoration:none;cursor:pointer}
.mw-btn:hover{background:#EBC454}
.mw-btn.line{height:50px;background:transparent;color:#F6EEE3;font-size:16px;box-shadow:inset 0 0 0 2px rgba(246,238,227,.4)}
.mw-btn.line:hover{background:rgba(246,238,227,.08)}

.mw-board{display:flex;flex-direction:column;gap:7px;width:max-content;margin:0 auto;outline:none}
.mw-row{display:flex;gap:7px}
.mw-row.shake{animation:mwShake .4s ease-in-out}
@keyframes mwShake{0%,100%{transform:none}20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
.mw-tile{box-sizing:border-box;width:var(--t);height:var(--t);display:grid;place-items:center;border-radius:9px;font-size:calc(var(--t)*.5);font-weight:900;line-height:1;color:#FFFFFF;
  background:rgba(246,238,227,.04);border:2px solid rgba(246,238,227,.22)}
.mw-tile.typed{border-color:rgba(246,238,227,.55)}
.mw-tile.right,.mw-tile.wrong-place,.mw-tile.absent{background:var(--bg);border-color:var(--bg);box-shadow:0 3px 0 rgba(0,0,0,.25)}
.mw .right{--bg:var(--right)}
.mw .wrong-place{--bg:var(--wrong)}
.mw .absent{--bg:var(--absent)}
.mw-tile.flip{animation:mwFlip ${FLIP_MS}ms ease-in-out backwards}
@keyframes mwFlip{
  0%{transform:rotateX(0);background:rgba(246,238,227,.04);border-color:rgba(246,238,227,.55);box-shadow:none}
  49.9%{transform:rotateX(90deg);background:rgba(246,238,227,.04);border-color:rgba(246,238,227,.55);box-shadow:none}
  50%{transform:rotateX(90deg);background:var(--bg);border-color:var(--bg)}
  100%{transform:rotateX(0);background:var(--bg);border-color:var(--bg)}
}

.mw-scroll.play{padding:18px 20px}
.mw-play{margin:auto;width:100%;max-width:520px;display:flex;flex-direction:column;align-items:center;gap:10px}
.mw-bar{display:flex;align-items:baseline;justify-content:center;gap:14px;line-height:24px}
.mw-bar h2{margin:0;font-size:22px;font-weight:900;letter-spacing:-.02em}
.mw-bar span{font-size:14px;font-weight:600;color:rgba(246,238,227,.75)}
.mw-msg{margin:0;height:20px;font-size:14px;line-height:20px;font-weight:600;color:#F6EEE3}
.mw-keys{width:100%;display:flex;flex-direction:column;gap:7px}
.mw-krow{display:flex;justify-content:center;gap:6px}
.mw-key{flex:0 1 44px;min-width:36px;height:46px;padding:0;border:0;border-radius:7px;display:grid;place-items:center;background:rgba(246,238,227,.14);color:#F6EEE3;font:800 16px var(--font-brand),Inter,sans-serif;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.mw-key:hover{filter:brightness(1.15)}
.mw-key.wide{flex-basis:66px;font-size:14px}
.mw-key.absent{background:#26302B;color:rgba(246,238,227,.6)}
.mw-key.right,.mw-key.wrong-place{background:var(--bg);color:#FFFFFF}

.mw-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.mw-fact{background:rgba(6,24,15,.55);border:1px solid rgba(246,238,227,.16);border-radius:14px;padding:16px}
.mw-fact b{display:block;font-size:10.5px;font-weight:800;letter-spacing:.06em;line-height:1.35;text-transform:uppercase}
.mw-fact span{display:block;margin-top:8px;font-size:14px;line-height:1.4}
.mw-next{font-size:15px;font-weight:700}
.mw-more{font-size:14px;line-height:1.45;color:rgba(246,238,227,.75)}
.mw-conf{position:absolute;top:-16px;opacity:0;animation:mwFall linear 3 both}
@keyframes mwFall{0%{opacity:1;transform:translateY(0) rotate(0)}85%{opacity:1}100%{opacity:0;transform:translateY(720px) rotate(620deg)}}

/* The tiles: the board's sizes, smaller only when the window is too short for the board and the keyboard together. */
.mw-intro{--t:52px}
.mw-play{--t:clamp(34px,calc((100dvh - 446px)/6),50px)}
.mw-end{--t:48px}
@media (max-width:759px){
  .mw-scroll{padding:18px 12px}
  .mw-scroll.play{padding:12px}
  .mw-two{width:100%;grid-template-columns:minmax(0,1fr);gap:18px}
  .mw-text{gap:12px;padding:0 4px}
  .mw-title,.mw-title.end{font-size:36px}
  .mw-p,.mw-p.end{font-size:16px}
  .mw-facts{grid-template-columns:minmax(0,1fr)}
  /* 104px: the dialog's and the card's own padding and the five gaps. */
  .mw-intro{--t:min(40px,calc((100vw - 104px)/6))}
  .mw-end{--t:min(52px,13vw,calc((100vw - 104px)/6))}
  .mw-play{--t:clamp(30px,min(calc((100vw - 104px)/6),calc((100dvh - 392px)/6)),50px);gap:8px}
  .mw-keys{gap:6px}
  .mw-krow{gap:4px}
  .mw-key{flex:1 1 0;min-width:0}
  .mw-key.wide{flex:1.6 1 0;font-size:13px}
  .mw-krow.short{padding:0 5%}
}
@media (prefers-reduced-motion:reduce){
  .mw-dot,.mw-row.shake,.mw-tile.flip{animation:none}
  .mw-conf{display:none}
}
`;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Board({ rows, answer, typed = '', flipping = null, shake = 0, label }: {
  rows: string[];
  /** Only the intro's example gives one. */
  answer?: string;
  typed?: string;
  flipping?: number | null;
  /** Changes on every refused guess, so the row shakes again. */
  shake?: number;
  label: string;
}) {
  return (
    <div className="mw-board" role="group" aria-label={label} tabIndex={-1}>
      {Array.from({ length: MAX_TRIES }, (_, r) => {
        const guess = rows[r];
        const current = r === rows.length;
        const states = guess ? scoreGuess(guess, answer) : null;
        return (
          <div key={current ? `now-${shake}` : r} className={`mw-row${current && shake > 0 ? ' shake' : ''}`}>
            {Array.from({ length: WORD_LENGTH }, (_, c) => {
              const letter = guess?.[c] ?? (current ? typed[c] : undefined);
              const st = states?.[c];
              return (
                <span
                  key={c}
                  className={`mw-tile${st ? ` ${st}` : letter ? ' typed' : ''}${flipping === r ? ' flip' : ''}`}
                  style={flipping === r ? { animationDelay: `${c * FLIP_STEP_MS}ms` } : undefined}
                  role={letter ? 'img' : undefined}
                  aria-label={letter ? (st ? `${letter}, ${STATE_WORDS[st]}` : letter) : undefined}
                  aria-hidden={letter ? undefined : true}
                >
                  {letter}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

const FACTS = [
  { label: 'Live directives', color: '#E0B43A', text: 'Every directive sent, reviewed and answered live' },
  { label: 'Connected rooms', color: '#F6EEE3', text: 'The backroom and every front room, connected in real time' },
  { label: 'Live map and updates', color: '#7FD1A0', text: 'The map and the crisis news change for everyone as it happens' },
];

type Screen = 'intro' | 'play' | 'reveal';

export default function MunWordleDoorCard({ draw, uid, onClose }: { draw: AdventDraw; uid: string | null; onClose: () => void }) {
  const [guesses, setGuesses] = useState<string[]>(() => (uid ? loadGuesses(uid) : []));
  const [screen, setScreen] = useState<Screen>(() => (guesses.length === 0 ? 'intro' : isGameOver(guesses) ? 'reveal' : 'play'));
  const [typed, setTyped] = useState('');
  const [message, setMessage] = useState('');
  const [shake, setShake] = useState(0);
  const [flipping, setFlipping] = useState<number | null>(null);
  const [crisisOut, setCrisisOut] = useState(() => Date.now() >= CRISIS_OUT_AT);
  // True while a guess is checked, flips or ends the game, so a double Enter can never use two tries.
  const lockedRef = useRef(false);
  const mountedRef = useRef(true);
  const timersRef = useRef<number[]>([]);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  // A card left open over the launch stops saying "tomorrow".
  useEffect(() => {
    if (crisisOut) return undefined;
    const id = window.setTimeout(() => setCrisisOut(true), Math.max(0, CRISIS_OUT_AT - Date.now()));
    return () => window.clearTimeout(id);
  }, [crisisOut]);

  // The dialog puts the focus on "Back to the calendar" (80 ms), where Enter would leave the game: move it to the board.
  useEffect(() => {
    if (screen !== 'play') return undefined;
    void loadWords().catch(() => { /* tried again at the first guess */ });
    const id = window.setTimeout(() => cardRef.current?.querySelector<HTMLElement>('.mw-board')?.focus({ preventScroll: true }), 140);
    return () => window.clearTimeout(id);
  }, [screen]);

  const later = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  const refuse = useCallback((text: string) => {
    setMessage(text);
    setShake((n) => n + 1);
  }, []);

  const submit = useCallback(async () => {
    if (typed.length < WORD_LENGTH) { refuse(`Type ${WORD_LENGTH} letters`); return; }
    lockedRef.current = true;
    const known = await isKnownWord(typed);
    if (!mountedRef.current) return;
    if (!known) {
      lockedRef.current = false;
      refuse('That word is not in our list');
      return;
    }
    const next = [...guesses, typed];
    if (uid) saveGuesses(uid, next);
    setGuesses(next);
    setTyped('');
    setShake(0);
    setFlipping(next.length - 1);
    later(() => {
      setFlipping(null);
      if (!isGameOver(next)) { lockedRef.current = false; return; }
      later(() => {
        setScreen('reveal');
        later(() => titleRef.current?.focus({ preventScroll: true }), 50);
      }, REVEAL_WAIT_MS);
    }, reducedMotion() ? 0 : FLIP_TOTAL_MS);
  }, [typed, guesses, uid, refuse, later]);

  const press = useCallback((key: string) => {
    if (lockedRef.current) return;
    setMessage('');
    if (key === 'Enter') { void submit(); return; }
    if (key === 'Backspace') { setTyped((t) => t.slice(0, -1)); return; }
    setTyped((t) => (t.length < WORD_LENGTH ? t + key : t));
  }, [submit]);

  // The computer keyboard. Escape and Tab stay with the dialog.
  useEffect(() => {
    if (screen !== 'play') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === 'Enter') {
        // Enter on a focused button or link presses that one, as always.
        if (e.repeat || (e.target instanceof Element && e.target.closest('button, a'))) return;
        e.preventDefault();
        press('Enter');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        press('Backspace');
      } else if (/^[a-zA-Z]$/.test(e.key)) {
        press(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, press]);

  const solved = isSolved(guesses);
  // The keyboard learns a guess only once its tiles have flipped.
  const settled = flipping === null ? guesses : guesses.slice(0, flipping);
  const keys = keyStates(settled);
  const last = settled[settled.length - 1];
  const spoken = last ? `${last}: ${scoreGuess(last).map((s, i) => `${last[i]} ${STATE_WORDS[s]}`).join(', ')}` : '';

  return (
    <div className="mw" ref={cardRef}>
      <style>{CSS}</style>
      <div className="mw-deco" aria-hidden>
        {DOTS.map((d, i) => (
          <span key={i} className="mw-dot" style={{ left: `${d.left}%`, top: `${d.top}%`, width: d.size, height: d.size, background: d.color, animationDelay: `${d.delay}s` }} />
        ))}
      </div>

      {screen === 'intro' && (
        <div className="mw-scroll">
          <div className="mw-two mw-intro">
            <Board rows={EXAMPLE} answer={EXAMPLE_ANSWER} label="An example game" />
            <div className="mw-text">
              <p className="mw-eyebrow">Gift {draw.day} · Play today</p>
              <h2 className="mw-title">{MUN_WORDLE_NAME}</h2>
              <p className="mw-p">Guess today&apos;s MUN word. It has {WORD_LENGTH} letters and you get {MAX_TRIES} tries to do it.</p>
              <ul className="mw-legend">
                <li><i style={{ background: 'var(--right)' }} aria-hidden />Right letter, right place</li>
                <li><i style={{ background: 'var(--wrong)' }} aria-hidden />In the word, wrong place</li>
                <li><i style={{ background: 'var(--absent)' }} aria-hidden />Not in the word</li>
              </ul>
              <button type="button" className="mw-btn" onClick={() => setScreen('play')}>Play now</button>
              <Link className="mw-btn line" href="/munillion" onClick={onClose}>Explore other games</Link>
            </div>
          </div>
        </div>
      )}

      {screen === 'play' && (
        <div className="mw-scroll play">
          <div className="mw-play">
            <div className="mw-bar">
              <h2>{MUN_WORDLE_NAME}</h2>
              <span>Try {Math.min(settled.length + 1, MAX_TRIES)} of {MAX_TRIES}</span>
            </div>
            <Board rows={guesses} typed={typed} flipping={flipping} shake={shake} label="Your guesses" />
            <p className="mw-msg" aria-live="polite">{message}</p>
            <p className="sr-only" aria-live="polite">{spoken}</p>
            <div className="mw-keys">
              {KEY_ROWS.map((row, r) => (
                <div key={row} className={`mw-krow${r === 1 ? ' short' : ''}`}>
                  {r === 2 && <Key className="wide" onPress={() => press('Enter')}>Enter</Key>}
                  {row.split('').map((l) => (
                    <Key key={l} className={keys[l]} label={keys[l] ? `${l}, ${STATE_WORDS[keys[l]]}` : l} onPress={() => press(l)}>{l}</Key>
                  ))}
                  {r === 2 && <Key className="wide" label="Delete letter" onPress={() => press('Backspace')}><Delete size={20} strokeWidth={1.5} aria-hidden /></Key>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === 'reveal' && (
        <>
          <div className="mw-scroll">
            <div className="mw-two mw-end">
              <Board rows={guesses} label="Your finished game" />
              <div className="mw-text">
                <p className="mw-eyebrow">The word was Crisis</p>
                <h2 className="mw-title end" ref={titleRef} tabIndex={-1}>{crisisOut ? 'Gavelling Crisis Is Here' : 'Crisis Is Coming Tomorrow'}</h2>
                <p className="mw-p end">
                  {crisisOut
                    ? 'Gavelling Crisis is out now: crisis committees run right on Gavelling.'
                    : 'Tomorrow we launch Gavelling Crisis: crisis committees run right on Gavelling.'}
                </p>
                <div className="mw-facts">
                  {FACTS.map((f) => (
                    <div key={f.label} className="mw-fact"><b style={{ color: f.color }}>{f.label}</b><span>{f.text}</span></div>
                  ))}
                </div>
                <p className="mw-next">{crisisOut ? 'Open gift 24 to try it.' : 'Open gift 24 tomorrow to see it first.'}</p>
                <p className="mw-more">{crisisOut ? '' : `${MUN_WORDLE_NAME} is here for one day. `}More games may be on the way.</p>
              </div>
            </div>
          </div>
          {solved && (
            <div className="mw-deco" aria-hidden>
              {CONFETTI.map((c, i) => (
                <span key={i} className="mw-conf" style={{ left: `${c.left}%`, width: c.size, height: c.size * 1.5, background: c.color, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` } as CSSProperties} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** A key on the screen. It never takes the focus from the board on a press, so the computer's Enter still enters the word. */
function Key({ className, label, onPress, children }: { className?: string; label?: string; onPress: () => void; children: ReactNode }) {
  return (
    <button type="button" className={`mw-key${className ? ` ${className}` : ''}`} aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onPress}>
      {children}
    </button>
  );
}
