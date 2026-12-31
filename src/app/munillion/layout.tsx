import type { ReactNode } from 'react';
import { Press_Start_2P, VT323 } from 'next/font/google';

// /munillion carries its own pixel typefaces (owner, 26 Nov 2026: MUNillion takes
// Krillion's pixel feel). Press Start 2P for labels, numbers and buttons; VT323
// for prompts, answers and text. Loaded here only, so the rest of the site stays Inter.
// Not preloaded: the top bar's bubble uses the same face without a preload, and two settings made the browser
// download the file twice (Vercel cost, 29 Dec 2026). Keep every Press_Start_2P in the app at preload: false.
const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', variable: '--font-pixel', display: 'swap', preload: false });
const pixelBody = VT323({ subsets: ['latin'], weight: '400', variable: '--font-pixel-body', display: 'swap' });

export default function GamesLayout({ children }: { children: ReactNode }) {
  return <div className={`${pixel.variable} ${pixelBody.variable}`}>{children}</div>;
}
