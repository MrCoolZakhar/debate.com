'use client';

/**
 * Settings, with the sections as tabs across the top (12 Oct 2026; owner: "I
 * think the tab should be up at the very top between switching in tabs in
 * settings"). It replaced the sticky left rail of 11 Oct 2026.
 *
 * The page header ("Conference Settings", the conference's name beneath), then
 * one row of tabs, each a Fluent 3D emoji with its word, sticky under the
 * manage top bar while the page scrolls. The active tab is a raised white pill
 * with a forest underline. Under the tabs, one section at a time across the
 * full width; every change is saved where it is made.
 *
 *   General        what the conference is: name, dates, place, about,
 *                  pictures, visibility (public on Explore, what the page
 *                  shows; its own tab until 12 Oct 2026), colours, contact,
 *                  editions, delete
 *   Applications   who can apply, the rules for every role, each role's form
 *   Delegations    how schools and societies run themselves
 *   Partners       linked conferences and sponsor companies
 *   Team           who runs it with you
 *   Payments       a door to Financials, where the money settings live
 *   Awards         set-up, then review and publish (awardsUi.tsx)
 *
 * The sticky bar has no tint of its own: it is drawn on the manage page's own
 * ivory ground (bled to the edges, so it is invisible at rest) and fades out at
 * its lower edge, so cards scroll under it without a rectangle appearing
 * (CLAUDE.md §8, "No random rectangles"). On a narrow screen the row scrolls
 * sideways with a fade on the edge that has more; labels are never cut.
 *
 * Presentation only. Nothing here reads or writes the database.
 */

import {  useLayoutEffect, useRef, type ReactNode } from 'react';
import {
  Building2, ClipboardList, School, CreditCard, Trophy, Handshake, type LucideIcon,
} from 'lucide-react';
import { STORE_CSS } from '../store/storeKit';
import { DASH_CSS } from '../financials/dashboardKit';
import { F, INK,  FOREST, ROW_CSS, TINT_GOLD_BG, TINT_GREEN_BG,   FixBadge, slatesWaitingLabel } from './panelKit';

/** The sections, in tab order. The key is also the ?tab= value written. */
// 'team' left Settings for its own page, Team (owner, 14 Nov 2026).
export type ShellSection = 'general' | 'applications' | 'delegations' | 'partners' | 'payments' | 'awards';

/** Each section's Fluent 3D emoji (`emoji`) with the Lucide glyph it falls
 *  back to (`icon`) if the image cannot load. */
export const SHELL_SECTIONS: { key: ShellSection; label: string; emoji: string; icon: LucideIcon; tint: string }[] = [
  { key: 'general',      label: 'General',      emoji: 'Classical building',          icon: Building2,     tint: TINT_GOLD_BG },
  { key: 'applications', label: 'Applications', emoji: 'Inbox tray',                  icon: ClipboardList, tint: TINT_GOLD_BG },
  { key: 'delegations',  label: 'Delegations',  emoji: 'School',                      icon: School,        tint: TINT_GREEN_BG },
  { key: 'partners',     label: 'Partners',     emoji: 'Handshake',                   icon: Handshake,     tint: TINT_GREEN_BG },
  { key: 'payments',     label: 'Payments',     emoji: 'Credit card',                 icon: CreditCard,    tint: TINT_GOLD_BG },
  { key: 'awards',       label: 'Awards',       emoji: 'Trophy',                      icon: Trophy,        tint: TINT_GOLD_BG },
];

export function shellMeta(key: ShellSection) {
  return SHELL_SECTIONS.find(s => s.key === key) ?? SHELL_SECTIONS[0];
}

/** The tabs stick right under the manage layout's top bar (CHROME_CSS in layout.tsx sets it). */
const MANAGE_BAR = 'var(--gv-mtop)';
const GROUND = '#E9E1D1';

const SHELL_CSS = `
.gvsh { container-type: inline-size; }
/* Buttons and segments a size down across Settings (owner, 12 Oct 2026: "some
   buttons are way too big in there and makes the section unnecessarily too
   big"): 38px buttons, 40px segments, less padding. */
.gvsh .gv-st-btn { min-height: 38px; padding: 0 14px; font-size: 14px; border-radius: 11px; gap: 7px; }
.gvsh .gv-fd-seg button { min-height: 40px; }
/* One line, like the bar above it (Peter, 23 Dec 2026): the title, then the
   sections in a white pill. It sticks under the top bar on the page's ground. */
.gvsh-bar { position: sticky; top: ${MANAGE_BAR}; z-index: 20; display: flex; align-items: center; gap: 10px 22px; flex-wrap: wrap; margin: 0 0 14px; padding: 0 0 10px; }
.gvsh-bar::before { content: ""; position: absolute; z-index: -1; inset: -6px -14px 0; pointer-events: none; background: ${GROUND}; }
.gvsh-bar h1 { margin: 0; padding-left: 4px; font-family: ${F}; font-size: 32px; font-weight: 800; letter-spacing: -0.035em; line-height: 1.1; color: ${INK}; }
.gvsh-tabs { display: flex; gap: 2px; min-width: 0; max-width: 100%; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 5px; border-radius: 18px; background: #FFFFFF;
  box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 8px 22px -10px rgba(60,44,20,0.22); }
.gvsh-tabs::-webkit-scrollbar { display: none; }
.gvsh-tab { position: relative; display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; min-height: 40px; padding: 0 16px;
  border-radius: 13px; border: none; cursor: pointer; white-space: nowrap; font-family: ${F}; font-size: 15px; font-weight: 700;
  color: ${INK}; background: transparent; transition: background-color 140ms ease; }
.gvsh-tab:hover { background: #F3EEE2; }
.gvsh-tab:focus { outline: none; }
.gvsh-tab:focus-visible { outline: 2px solid #B6871F; outline-offset: -2px; }
.gvsh-tab[aria-current="page"] { background: ${FOREST}; color: #FFFFFF; }
@media (max-width: 767px) { .gvsh-bar h1 { flex: 1 0 100%; font-size: 28px; } .gvsh-tabs { border-radius: 16px; } }
@media (prefers-reduced-motion: reduce) { .gvsh-tab { transition: none; } }
`;

export function SettingsShell({ active, onOpen, fixes, children, bare = false }: {
  /** Team > Team Members: the same styles around the Team section, no header and no tabs. */
  bare?: boolean;
  active: ShellSection;
  /** Things to fix per tab: Applications (roleSetupProblems), Awards (slates waiting). */
  fixes?: Partial<Record<ShellSection, number>>;
  onOpen: (key: ShellSection) => void;
  /** The conference's name, the small line under the page title. */
  children: ReactNode;
}) {
  const tabsRef = useRef<HTMLDivElement | null>(null);

  // Keep the active tab in view on a narrow screen (a deep link to Awards on a
  // phone). Scrolls the tab row only, never the page.
  useLayoutEffect(() => {
    const el = tabsRef.current;
    const tab = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !tab) return;
    const left = tab.offsetLeft - el.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < el.scrollLeft + 8) el.scrollLeft = Math.max(0, left - 24);
    else if (right > el.scrollLeft + el.clientWidth - 8) el.scrollLeft = right - el.clientWidth + 24;
  }, [active]);

  if (bare) {
    return (
      <div className="gvsh gv-st">
        <style>{STORE_CSS}</style>
        <style>{DASH_CSS}</style>
        <style>{ROW_CSS}</style>
        <style>{SHELL_CSS}</style>
        <div className="min-w-0">{children}</div>
      </div>
    );
  }

  return (
    <div className="gvsh gv-st">
      <style>{STORE_CSS}</style>
      <style>{DASH_CSS}</style>
      <style>{ROW_CSS}</style>
      <style>{SHELL_CSS}</style>
      <div className="gvsh-bar">
        <h1>Settings</h1>
        <nav aria-label="Settings sections" className="gvsh-tabs" ref={tabsRef}>
          {SHELL_SECTIONS.map(s => {
            const on = s.key === active;
            return (
              <button
                key={s.key}
                type="button"
                className="gvsh-tab"
                aria-current={on ? 'page' : undefined}
                onClick={() => onOpen(s.key)}
              >
                {s.label}
                <FixBadge n={fixes?.[s.key] ?? 0} size={20} label={s.key === 'awards' ? slatesWaitingLabel : undefined} />
              </button>
            );
          })}
        </nav>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
