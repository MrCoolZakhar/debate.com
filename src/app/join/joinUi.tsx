'use client';

// joinUi: the visual kit for /join. Presentational only: no data, no routing.
// One white card (Peter, 29 Dec 2026). Before a code: title, one big field, the button and
// the whole delegate phone. Once a room is found: the room, the roles and the countries.
// From lg the page is one screen (JOIN_CARD_CSS); phones scroll as an ordinary page.
// /create and committeeSetupKit import C, OUTFIT, SHADOW and PageBackdrop: keep them.

import { useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Clock3, Flag, Gavel, Pause, Radio } from 'lucide-react';
import { CircleFlag } from '@/components/CircleFlag';
import CrispButton from '@/components/CrispButton';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';

export const OUTFIT = "var(--font-brand), sans-serif";

/** The palette from CLAUDE.md §8. `muted` is decorative only: never body text. */
export const C = {
  page: '#EDE7D8',
  surface: '#FAF8F3',
  surfaceAlt: '#F0EBDD',
  forest: '#1B3828',
  forestLift: '#2A5A3C',
  moss: '#3D7A52',
  gold: '#EED98A',
  goldDeep: '#B6871F',
  amber: '#B8844A',
  ink: '#1C1410',
  inkSoft: '#544B3E',
  muted: '#8A7C6B',
  danger: '#8B2020',
  line: 'rgba(27,56,40,0.12)',
} as const;

/** Forest-tinted, never neutral (CLAUDE.md §8). */
export const SHADOW = {
  card: '0 1px 2px rgba(27,56,40,0.06), 0 14px 36px rgba(27,56,40,0.10)',
  inset: 'inset 0 1px 2px rgba(27,56,40,0.07)',
  panel: '0 2px 6px rgba(27,56,40,0.10), 0 24px 60px rgba(27,56,40,0.20)',
} as const;

/** The page and card colours of the new pages (Peter, 29 Dec 2026). */
export const PAGE_BG = '#E9E1D1';
export const INK_LINE = 'inset 0 0 0 1.5px rgba(28,20,16,0.16)';
/** Chosen = a gold edge on pale gold, everywhere on this page. */
export const CHOSEN = { backgroundColor: '#FBF3D9', boxShadow: 'inset 0 0 0 2px #B6871F' } as const;
const CARD_SHADOW = '0 1px 2px rgba(90,67,32,0.08), 0 24px 54px -18px rgba(90,67,32,0.34)';

// ── Page backdrop ────────────────────────────────────────────────────────────
// Grain (the same fractal-noise tile the rest of the sessions side uses) plus
// two very soft colour fields, so the ivory is not a flat sheet of beige.
const GRAIN =
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`;

export function PageBackdrop() {
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(900px 520px at 12% -6%, rgba(61,122,82,0.16) 0%, rgba(61,122,82,0) 62%),' +
            'radial-gradient(760px 480px at 96% 4%, rgba(238,217,138,0.30) 0%, rgba(238,217,138,0) 60%),' +
            'radial-gradient(1000px 620px at 50% 108%, rgba(27,56,40,0.10) 0%, rgba(27,56,40,0) 60%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage: GRAIN,
          backgroundRepeat: 'repeat',
          backgroundSize: '300px 300px',
          mixBlendMode: 'multiply',
          opacity: 0.16,
        }}
      />
    </>
  );
}

// ── Small type ───────────────────────────────────────────────────────────────
const LABEL = { fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: C.ink, marginBottom: 8 } as const;
export function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return <label htmlFor={htmlFor} className="block" style={LABEL}>{children}</label>;
}

// ── The message rail ─────────────────────────────────────────────────────────
// The line under the code field. It always occupies its box, so an error, a spinner
// or the resting hint never push the card around.
export function MessageRail({ tone = 'hint', icon, children, action }: {
  tone?: 'hint' | 'error' | 'busy' | 'good';
  icon?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const color = tone === 'error' ? C.danger : tone === 'good' ? '#1F5333' : tone === 'busy' ? C.forest : C.inkSoft;
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className="flex items-center gap-2"
      style={{ minHeight: 44, fontFamily: OUTFIT, fontSize: 15, fontWeight: tone === 'hint' ? 500 : 600, color, textWrap: 'pretty', lineHeight: 1.4 }}
    >
      {icon && <span className="flex flex-shrink-0 items-center">{icon}</span>}
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  );
}

// ── Role tile ────────────────────────────────────────────────────────────────
export function RoleTile({ icon, label, desc, active, onClick }: {
  icon: GavelIconName;
  label: string;
  desc: string;
  active: boolean;
  onClick: () => void;
}) {
  // A long word ("Председатель") is drawn smaller so three tiles still fit a phone.
  const longWord = label.split(' ').some((w) => w.length > 9);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="flex h-full w-full flex-col items-center gap-1.5 px-1 py-2.5 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 active:scale-[0.97] sm:flex-row sm:gap-3 sm:px-2.5 sm:text-start"
      style={{
        cursor: 'pointer', borderRadius: 16,
        ...(active ? CHOSEN : { backgroundColor: '#FFFFFF', boxShadow: INK_LINE }),
        transitionProperty: 'background-color, box-shadow, transform', transitionDuration: '160ms',
      }}
    >
      <GavelIcon name={icon} size={38} />
      <span className="min-w-0">
        <span className="block" style={{ fontFamily: OUTFIT, fontSize: longWord ? 'clamp(11px, 3vw, 16px)' : 'clamp(13.5px, 3.7vw, 16px)', fontWeight: 800, color: C.ink, lineHeight: 1.2, textWrap: 'balance' }}>
          {label}
        </span>
        <span className="mt-0.5 hidden sm:block" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 500, lineHeight: 1.3, color: C.inkSoft, textWrap: 'pretty' }}>
          {desc}
        </span>
      </span>
    </button>
  );
}

// ── The phone ────────────────────────────────────────────────────────────────
// What a delegate sees after joining: the whole phone, never cropped (Peter, 29 Dec 2026).
// The picture shows no room code on purpose, so nobody types that one.
export function PhonePreview({ label }: { label: string }) {
  return (
    <figure className="gv-join-pic">
      <figcaption className="lg:hidden" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 700, color: C.ink, textAlign: 'center', textWrap: 'balance' }}>{label}</figcaption>
      <span className="gv-join-phone">
        <Image src="/sessions/hero-phone-2026-12.webp" alt="" width={660} height={1141} priority sizes="(min-width: 1024px) 24vw, 200px" />
      </span>
    </figure>
  );
}

// ── The room ─────────────────────────────────────────────────────────────────
export interface BrandRoom {
  acronym: string;
  /** The spelled-out name, only when it differs from the acronym. */
  spelled: string | null;
  topic: string | null;
  emblemUrl: string | null;
  /** Conference rooms only: "LIMUN 2027 · London International Model United Nations". */
  conference: { label: string; logoUrl: string | null } | null;
  state: { label: string; tone: 'live' | 'waiting' | 'paused' | 'ended' };
  present: { count: number; ofLabel: string; seats: { country: string; logoUrl: string | null }[] };
  dais: { label: string; names: string } | null;
}

const STATE_ICON: Record<BrandRoom['state']['tone'], { icon: ReactNode; fg: string }> = {
  live: { icon: <Radio size={18} strokeWidth={2.5} />, fg: C.moss },
  waiting: { icon: <Clock3 size={18} strokeWidth={2.5} />, fg: '#8A6414' },
  paused: { icon: <Pause size={18} strokeWidth={2.5} fill="currentColor" />, fg: '#8A4A16' },
  ended: { icon: <Flag size={18} strokeWidth={2.5} />, fg: C.inkSoft },
};

function RoomEmblem({ url, acronym, size }: { url: string | null; acronym: string; size: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const src = url && failed !== url ? url : null;
  return (
    <span
      className="flex flex-shrink-0 items-center justify-center overflow-hidden rounded-full"
      style={{
        width: size, height: size,
        backgroundColor: src ? '#FFFFFF' : C.forest,
        boxShadow: '0 1px 2px rgba(60,44,20,0.12), 0 8px 20px -6px rgba(60,44,20,0.38)',
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" onError={() => setFailed(src)} style={{ width: '68%', height: '68%', objectFit: 'contain' }} />
      ) : (
        <span style={{ fontFamily: OUTFIT, fontSize: size * (acronym.length > 4 ? 0.2 : 0.26), fontWeight: 900, color: '#FFFFFF', letterSpacing: '0.02em' }}>
          {acronym.slice(0, 6).toUpperCase()}
        </span>
      )}
    </span>
  );
}

const FLAGS_SHOWN = 7;

export function RoomHead({ room }: { room: BrandRoom }) {
  const extra = room.present.seats.length - FLAGS_SHOWN;
  const st = STATE_ICON[room.state.tone];
  return (
    <div style={{ fontFamily: OUTFIT }}>
      {room.conference && (
        <div className="mb-3 flex min-w-0 items-center gap-2.5 lg:mb-4">
          {room.conference.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={room.conference.logoUrl} alt="" className="h-7 w-7 flex-shrink-0 rounded-full bg-white object-contain p-0.5" style={{ boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.12)' }} />
          )}
          <p className="min-w-0 [overflow-wrap:anywhere]" style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35, color: C.inkSoft, textWrap: 'balance' }}>
            {room.conference.label}
          </p>
        </div>
      )}

      {/* The emblem beside the name: the acronym large, the full name small beneath. */}
      <div className="flex items-center gap-4">
        <span className="lg:hidden"><RoomEmblem url={room.emblemUrl} acronym={room.acronym} size={58} /></span>
        <span className="hidden lg:block"><RoomEmblem url={room.emblemUrl} acronym={room.acronym} size={76} /></span>
        <div className="min-w-0">
          <h1
            className="[overflow-wrap:anywhere]"
            style={{
              fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, margin: 0, color: C.ink,
              fontSize: room.acronym.length > 8 ? 'clamp(24px, 6vw, 30px)' : 'clamp(32px, 8vw, 44px)',
            }}
          >
            {room.acronym}
          </h1>
          {room.spelled && (
            <p className="mt-1 [overflow-wrap:anywhere]" style={{ fontSize: 14, lineHeight: 1.35, color: C.inkSoft, textWrap: 'balance' }}>{room.spelled}</p>
          )}
        </div>
      </div>

      {room.topic && (
        <p className="mt-3 line-clamp-2 lg:mt-4 lg:line-clamp-4" title={room.topic} style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.4, color: C.ink, textWrap: 'pretty' }}>
          {room.topic}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 lg:mt-4">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="flex flex-shrink-0" style={{ color: st.fg }}>{st.icon}</span>
          <span style={{ fontSize: 15, fontWeight: 700, color: C.ink }}>{room.state.label}</span>
        </span>
        {/* The count: a big number with the words beside it. */}
        <span className="inline-flex items-baseline gap-1.5" style={{ color: C.inkSoft, fontSize: 15 }}>
          <span className="text-[24px] lg:text-[32px]" style={{ fontWeight: 800, color: C.ink, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>
            {room.present.count}
          </span>
          <span>{room.present.ofLabel}</span>
        </span>
      </div>

      {room.present.seats.length > 0 && (
        <div className="mt-3 hidden items-center lg:flex">
          {room.present.seats.slice(0, FLAGS_SHOWN).map((s, i) => (
            <CircleFlag
              key={s.country}
              country={s.country}
              logoUrl={s.logoUrl}
              size={32}
              title={s.country}
              decorative
              style={{ marginInlineStart: i === 0 ? 0 : -8, boxShadow: '0 0 0 2px #FFFFFF' }}
            />
          ))}
          {extra > 0 && (
            <span className="ms-2" style={{ fontSize: 14, fontWeight: 700, color: C.inkSoft, fontVariantNumeric: 'tabular-nums' }}>+{extra}</span>
          )}
        </div>
      )}

      {room.dais && (
        <p className="mt-4 hidden items-start gap-2 lg:flex" style={{ fontSize: 15, lineHeight: 1.4 }}>
          <Gavel aria-hidden size={18} strokeWidth={2.3} color={C.forest} fill="rgba(238,217,138,0.9)" className="mt-0.5 flex-shrink-0" />
          <span className="sr-only">{room.dais.label}: </span>
          <span className="min-w-0 [overflow-wrap:anywhere]" style={{ color: C.ink, fontWeight: 600 }}>{room.dais.names}</span>
        </p>
      )}
    </div>
  );
}

// ── The card ─────────────────────────────────────────────────────────────────
// The parts keep their order in the DOM in both states, so the code field stays mounted
// (and focused) when a room is found; from lg the grid only moves them.
//
// The Join bar sticks to the bottom of a phone's screen: on the tab bar (62px + the safe
// area), or above the on-screen keyboard (--join-kb, from the visual viewport).
// From lg a found room is one screen: the seat list takes the height that is left (200px
// at least) and a taller step scrolls inside the stage. dvh, never vh.
const JOIN_CARD_CSS = `
.gv-join-main { display: flex; flex-direction: column; }
.gv-join-card { position: relative; width: 100%; margin-inline: auto; background: #fff; border-radius: 20px; box-shadow: ${CARD_SHADOW}; padding: 26px 20px 24px; font-family: ${OUTFIT}; }
.gv-join-title { margin: 0 0 18px; text-align: center; font-size: clamp(32px, 9.4vw, 40px); font-weight: 800; letter-spacing: -0.035em; line-height: 1.05; color: ${C.ink}; text-wrap: balance; }
.gv-join-code { height: 74px; border-radius: 16px; background: #FBF8F1; box-shadow: ${INK_LINE}; transition: box-shadow 160ms; }
.gv-join-code:focus { box-shadow: inset 0 0 0 2.5px ${C.forest}; }
.gv-join-card[data-found="true"] .gv-join-code { height: 58px; background: #fff; }
.gv-join-code[data-status="found"] { box-shadow: inset 0 0 0 2px ${C.moss}; }
.gv-join-code[data-status="error"] { box-shadow: inset 0 0 0 2.5px ${C.danger}; }
.gv-join-card[data-found="false"] .gv-join-rail { text-align: center; }
.join-action-bar { position: sticky; bottom: max(var(--join-kb, 0px), calc(62px + env(safe-area-inset-bottom, 0px))); z-index: 20; margin: 8px -20px 0; padding: 12px 20px; background: #fff; }
.gv-join-card[data-found="true"] .join-action-bar { box-shadow: 0 -12px 20px -16px rgba(60,44,20,0.4); }
.gv-join-pic { margin: 12px 0 0; }
.gv-join-phone { position: relative; display: block; width: min(50vw, 200px); margin: 14px auto 0; }
.gv-join-phone img { display: block; width: 100%; height: auto; filter: drop-shadow(0 18px 20px rgba(40,30,12,0.30)); }
@media (min-width: 640px) {
  .gv-join-card { padding: 32px 32px 28px; }
  .gv-join-card[data-found="false"] { max-width: 620px; }
  .join-action-bar { margin-inline: -32px; padding-inline: 32px; }
}
@media (min-width: 1024px) {
  .gv-join-main { min-height: calc(100dvh - 64px); }
  .gv-join-main:has(> [data-found="false"]) { justify-content: center; }
  .gv-join-card { display: grid; }
  .join-action-bar { position: static; margin: 0; padding: 0; background: none; }
  .gv-join-card[data-found="true"] .join-action-bar { box-shadow: none; }

  .gv-join-card[data-found="false"] {
    max-width: 1120px; padding: 0 96px 0 80px; column-gap: 72px;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: minmax(40px, 1fr) auto auto auto auto minmax(40px, 1fr);
    grid-template-areas: ". pic" "title pic" "code pic" "rail pic" "bar pic" ". pic";
  }
  .gv-join-title { grid-area: title; margin-bottom: 26px; text-align: start; font-size: clamp(44px, 4.4vw, 60px); }
  .gv-join-codebox { grid-area: code; }
  .gv-join-card[data-found="false"] .gv-join-code { height: 100px; border-radius: 18px; }
  .gv-join-rail { grid-area: rail; }
  .gv-join-card[data-found="false"] .gv-join-rail { text-align: start; }
  .gv-join-bar { grid-area: bar; }
  .gv-join-card[data-found="false"] .gv-join-bar { margin-top: 14px; }
  .gv-join-pic { grid-area: pic; align-self: center; margin: -34px 0; }
  .gv-join-phone { width: calc(clamp(400px, 100dvh - 300px, 600px) * 0.5784); margin: 0; }

  .gv-join-card[data-found="true"] {
    height: calc(100dvh - 92px - var(--join-note, 0px)); min-height: 460px; max-height: 600px;
    padding: 28px 28px 28px 32px; column-gap: 40px;
    grid-template-columns: minmax(0, 320px) minmax(0, 1fr);
    grid-template-rows: minmax(0, max-content) auto auto minmax(0, 1fr) auto;
    grid-template-areas: "room stage" "code stage" "rail stage" "foot stage" "foot bar";
  }
  /* Only the country list uses a tall card: the other steps would leave it half empty. */
  .gv-join-card[data-found="true"]:has(.gv-join-seatstep) { max-height: 800px; }
  .gv-join-card[data-found="true"]:dir(rtl) { padding: 28px 32px 28px 28px; }
  .gv-join-room { grid-area: room; min-height: 0; overflow-y: auto; scrollbar-width: none; margin: -28px -32px 0; padding: 28px 32px 20px; }
  .gv-join-foot { grid-area: foot; align-self: end; }
  .gv-join-stage {
    grid-area: stage; display: flex; flex-direction: column; min-height: 0;
    overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
    margin-inline: -6px; padding: 2px 6px;
  }
  .gv-join-card[data-found="true"] .gv-join-bar { padding-top: 16px; }
  /* The list grows into what is left, never under 200px; a taller step scrolls the stage. */
  .gv-join-steps, .gv-join-seatstep, .gv-join-picker { display: flex; flex-direction: column; flex: 1 0 auto; }
  .gv-join-steps > *, .gv-join-picker > * { flex-shrink: 0; }
  .gv-join-picker > .gv-join-picker-list { flex: 1 0 200px; height: 200px; min-height: 0; }
}
`;

export function JoinCard({ found, children }: { found: boolean; children: ReactNode }) {
  return (
    <section className="gv-join-card" data-found={found}>
      <style dangerouslySetInnerHTML={{ __html: JOIN_CARD_CSS }} />
      {children}
    </section>
  );
}

// ── Actions ──────────────────────────────────────────────────────────────────
// Long names wrap inside a button instead of running out of it.
const WRAP = { height: 'auto', whiteSpace: 'normal', textAlign: 'center' } as const;

export function PrimaryAction({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <CrispButton large onClick={onClick} disabled={disabled} className="w-full" style={{ ...WRAP, minHeight: 60, padding: '8px 20px', ...(disabled ? { boxShadow: 'none' } : null) }}>
      {children}
    </CrispButton>
  );
}

/** The quiet button: sign in, retry, switch account. */
export function GhostAction({ children, onClick, icon }: { children: ReactNode; onClick: () => void; icon?: ReactNode }) {
  return (
    <CrispButton tone="line" onClick={onClick} style={{ ...WRAP, minHeight: 44, padding: '8px 16px' }}>
      {icon}
      {children}
    </CrispButton>
  );
}
