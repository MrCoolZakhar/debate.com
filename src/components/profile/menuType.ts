import type { CSSProperties } from 'react';

// The profile menu's letters (Christian, 30 Dec 2026: "different fonts, it's not one font"). It had grown to
// seven sizes, the pixel font of the nav bubbles and nine text colours. Everything in it now takes one of these
// two, in the site's font. Colour only where it says something: gold waits, green is good, red is owed or leaves.

const FONT = 'var(--font-brand), sans-serif';

/** Anything you can press or read as a name: the rows, the conferences, a notice's title. */
export const MENU_ROW: CSSProperties = { fontFamily: FONT, fontSize: 14, fontWeight: 700, lineHeight: 1.3, color: '#1C1410' };

/** Everything beside or under a row: email, credits, plan, your role, section names, a notice's detail. */
export const MENU_SMALL: CSSProperties = { fontFamily: FONT, fontSize: 12, fontWeight: 600, lineHeight: 1.35, color: '#6B5F52' };
