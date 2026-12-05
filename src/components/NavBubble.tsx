import { Press_Start_2P } from 'next/font/google';
import type { CSSProperties } from 'react';

// A small pixel bubble over a nav item (owner, 27 Nov 2026): "Daily" over Games in MUNillion's
// font, "Black Friday" over the Store while the sale runs. Not preloaded, so pages that never
// show the desktop pill pay nothing for the font until it draws.
const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });

export type NavBubbleTone = 'daily' | 'sale' | 'xmas' | 'discount';

const TONES: Record<NavBubbleTone, CSSProperties> = {
  daily: { background: '#EED98A', color: '#1C1410', borderColor: '#1C1410' },
  sale: { background: '#0E0F0D', color: '#EED98A', borderColor: '#EED98A' },
  xmas: {},
  // The person's Christmas discount (advent gift 6): a small red tag with a cream ring.
  discount: { background: '#B3242B', color: '#FFF8EE', borderColor: '#FFF8EE' },
};

// The Store's Santa hat while Motion to Gift runs (prompt 19, owner Christian, 2 Dec 2026), in place of a text bubble.
const HAT = [
  '..........WW..',
  '.........WWWW.',
  '.......RRDWW..',
  '.....RRRRD....',
  '....RRRRRRD...',
  '...RRRRRRRRD..',
  '..RRRRRRRRRRD.',
  '.WWWWWWWWWWWW.',
  '.WSWWSWWWSWWW.',
];
const HAT_COLOURS: Record<string, string> = { R: '#C8343A', D: '#8E1F24', W: '#FFF8EE', S: '#E3D9C4' };

function SantaHat({ style, className }: { style?: CSSProperties; className?: string }) {
  const cells: { x: number; y: number; c: string }[] = [];
  HAT.forEach((row, y) => { for (let x = 0; x < row.length; x += 1) { const c = HAT_COLOURS[row[x]]; if (c) cells.push({ x, y, c }); } });
  return (
    <svg
      aria-hidden
      focusable="false"
      className={className}
      width={28}
      height={18}
      viewBox="0 0 14 9"
      shapeRendering="crispEdges"
      style={{ filter: 'drop-shadow(2px 2px 0 #1C1410)', pointerEvents: 'none', ...style }}
    >
      {cells.map((p) => <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={1} height={1} fill={p.c} />)}
    </svg>
  );
}

const CSS = `
@keyframes gv-navbubble-bob { 0%, 100% { transform: translate(-50%, 0); } 50% { transform: translate(-50%, -2px); } }
.gv-navbubble { animation: gv-navbubble-bob 1.6s steps(2, end) infinite; }
@media (prefers-reduced-motion: reduce) { .gv-navbubble { animation: none; } }
`;

/** `floating`: sits over the top edge of a desktop pill item. Otherwise it follows the label inline (the phone menu). */
export default function NavBubble({ text, tone, floating = false }: { text: string; tone: NavBubbleTone; floating?: boolean }) {
  if (tone === 'xmas') {
    if (floating) {
      return (
        <>
          <style dangerouslySetInnerHTML={{ __html: CSS }} />
          <SantaHat className="gv-navbubble" style={{ position: 'absolute', top: -12, left: '50%', transform: 'translate(-50%, 0)', zIndex: 1 }} />
        </>
      );
    }
    return <SantaHat style={{ display: 'inline-block', marginInlineStart: 10, verticalAlign: 'middle' }} />;
  }
  const base: CSSProperties = {
    ...TONES[tone],
    fontFamily: pixel.style.fontFamily,
    fontWeight: 400,
    // the pill's columns are about 78px at 1024 and 105px at 1440, so the floating bubble scales with the screen
    fontSize: floating ? 'clamp(5px, 0.46vw, 6.5px)' : 8,
    lineHeight: 1,
    letterSpacing: '0.02em',
    textTransform: 'uppercase',
    whiteSpace: 'nowrap',
    padding: floating ? '3px 4px 2px' : '4px 6px 3px',
    borderWidth: 2,
    borderStyle: 'solid',
    boxShadow: '2px 2px 0 #1C1410',
    pointerEvents: 'none',
    ...(tone === 'discount' ? { borderWidth: 1.5, borderRadius: 5, boxShadow: 'none' } : null),
  };
  if (floating) {
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <span
          aria-hidden
          className="gv-navbubble"
          style={{ ...base, position: 'absolute', top: -11, left: '50%', transform: 'translate(-50%, 0)', zIndex: 1 }}
        >
          {text}
        </span>
      </>
    );
  }
  return <span aria-hidden style={{ ...base, display: 'inline-block', marginInlineStart: 10 }}>{text}</span>;
}
