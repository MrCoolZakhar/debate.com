// The /crisis hero picture: Crisis Command (src/app/crisis/components/command/CommandPage.tsx) redrawn in HTML and CSS with the
// demo crisis's own names, emblems, map and numbers. A drawing, never a screenshot; aria-hidden as a whole (the page's text says
// what it shows). Every size is in canvas units (--u, a 1280-unit wide canvas, landing.module.css), so it scales with its width.
// Server component: the tilt around it is TiltStage.

/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from 'react';
import {
  Bell, BarChart3, CalendarClock, Clock, Contact, Eye, Hourglass, LayoutGrid, Map as MapIcon,
  MessagesSquare, Newspaper, Pause, Pencil, Plane, Rocket, ScrollText, Settings, Ship, ThumbsUp, Users, Waves, Boxes,
  Landmark, Shield, Flag, FileText,
} from 'lucide-react';
import { crisisDisplay } from '../displayFont';
import WorldArt from './WorldArt';
import { Changing, CountDown, CrisisClock, RunningBar } from './Live';
import styles from './landing.module.css';
import {
  C, CASTRO_PIN, CRISIS_EMBLEM, EXCOMM, EXCOMM_LOGO, MAP_SVG, PRESIDIUM, PRESIDIUM_LOGO, UNITS, face,
} from './demo';

/** n canvas units. */
export const u = (n: number) => `calc(var(--u) * ${n})`;

const CARD: CSSProperties = { background: C.card, borderRadius: u(22), boxShadow: C.shadow, minWidth: 0 };

export function Disc({ src, size, ring, style }: { src: string; size: number; ring?: string; style?: CSSProperties }) {
  return (
    <img src={src} alt="" draggable={false}
      style={{ width: u(size), height: u(size), borderRadius: '50%', objectFit: 'cover', objectPosition: '50% 22%', background: '#FDFCF9', flex: 'none', display: 'block',
        border: ring ? `${u(2.5)} solid ${ring}` : `${u(0.5)} solid rgba(221,212,192,0.6)`, boxShadow: '0 3px 9px rgba(27,56,40,0.18)', ...style }} />
  );
}

function CardHead({ icon, title, right }: { icon: ReactNode; title: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: u(8), marginBottom: u(12) }}>
      <span style={{ color: C.red, lineHeight: 0 }}>{icon}</span>
      <b style={{ fontSize: u(16), fontWeight: 800, flex: 1, whiteSpace: 'nowrap', letterSpacing: '-0.015em' }}>{title}</b>
      {right}
    </div>
  );
}

const ic = (n = 17) => ({ size: 24, strokeWidth: 1.5, style: { width: u(n), height: u(n) } as CSSProperties });

function Ghost({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(6), padding: `${u(6)} ${u(12)}`, borderRadius: u(10), background: C.card,
      boxShadow: `inset 0 0 0 ${u(1)} ${C.hair}`, fontSize: u(13), fontWeight: 700, color: C.forest, whiteSpace: 'nowrap' }}>
      {icon}{children}
    </span>
  );
}

/** A directive in the "Waiting for a Reply" column: the cabinet emblem over the corner, the stamp, the title first. */
export function Directive({ color, logo, cabinet, stamp, title, author, wait }: {
  color: string; logo: string; cabinet: string; stamp: string; title: string; author: string; wait: string;
}) {
  return (
    <div style={{ position: 'relative', marginTop: u(16), borderRadius: u(16), background: `color-mix(in srgb, ${color} 4%, #fff)`,
      boxShadow: `0 0 0 ${u(2)} ${color}, 0 ${u(4)} ${u(12)} rgba(27,56,40,0.12)`, padding: `${u(16)} ${u(14)} ${u(12)}` }}>
      <Disc src={logo} size={34} style={{ position: 'absolute', top: u(-14), left: u(12) }} />
      <span className={crisisDisplay.className} style={{ position: 'absolute', top: u(-10), left: u(54), transform: 'rotate(-6deg)', fontSize: u(10), letterSpacing: '0.1em',
        padding: `${u(2)} ${u(5)} ${u(1)}`, borderRadius: u(5), border: `${u(1.5)} solid ${C.danger}`, color: C.danger, background: '#fff', lineHeight: 1.1 }}>{stamp}</span>
      <Disc src={face(author)} size={30} style={{ position: 'absolute', top: u(-12), right: u(12) }} />
      <span style={{ display: 'block', fontSize: u(12.5), fontWeight: 800, color, marginTop: u(4) }}>{cabinet}</span>
      <b style={{ display: 'block', marginTop: u(3), fontSize: u(15.5), lineHeight: 1.25, fontWeight: 800 }}>{title}</b>
      <span style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: u(4), marginTop: u(6), fontSize: u(12.5), fontWeight: 800, color: C.danger }}>
        <Clock {...ic(13)} />{wait}
      </span>
    </div>
  );
}

/** The hero map shows more of the demo's units than the sign-in panel (positions on the same 440 x 190 drawing). */
const HERO_UNITS = [
  ...UNITS,
  { kind: 'troops', name: 'Soviet forces in Cuba', strength: 42, color: PRESIDIUM, x: 196, y: 128 },
  { kind: 'base', name: 'Guantanamo Bay', strength: 8, color: EXCOMM, x: 252, y: 163 },
  { kind: 'navy', name: 'Carrier Enterprise', strength: 12, color: EXCOMM, x: 330, y: 92 },
  { kind: 'navy', name: 'Freighter Poltava', strength: 2, color: PRESIDIUM, x: 404, y: 62 },
  { kind: 'recon', name: 'U-2 flight', strength: 1, color: EXCOMM, x: 186, y: 78 },
] as const;

function UnitGlyph({ kind, px }: { kind: string; px: number }) {
  const p = { size: 24, strokeWidth: 1.7, style: { width: u(px), height: u(px) } as CSSProperties };
  if (kind === 'missile') return <Rocket {...p} />;
  if (kind === 'navy') return <Ship {...p} />;
  if (kind === 'air') return <Plane {...p} />;
  if (kind === 'troops') return <Shield {...p} />;
  if (kind === 'base') return <Flag {...p} />;
  if (kind === 'recon') return <Eye {...p} />;
  return <Waves {...p} />;
}

function Token({ kind, strength, color, x, y }: { kind: string; strength: number; color: string; x: number; y: number }) {
  return (
    <span style={{ position: 'absolute', left: `${(x / 440) * 100}%`, top: `${(y / 190) * 100}%`, width: u(30), height: u(30), margin: `${u(-15)} 0 0 ${u(-15)}`,
      borderRadius: '50%', background: color, border: `${u(2.5)} solid #fff`, display: 'grid', placeItems: 'center', boxShadow: '0 3px 8px rgba(27,56,40,0.42)', color: '#fff' }}>
      <UnitGlyph kind={kind} px={15} />
      <b style={{ position: 'absolute', top: u(-9), right: u(-14), minWidth: u(20), height: u(17), padding: `0 ${u(4)}`, borderRadius: u(9), background: '#fff',
        border: `${u(1.5)} solid ${color}`, color, fontSize: u(11), lineHeight: u(14), fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{strength}</b>
    </span>
  );
}

/** The demo's map: land, sea, borders and cabinet tints (public/crisis/auth-map.svg), four units, Castro at Havana and the quarantine arc. */
export function MapArt({ radius = 13, tokens = true, all = false, children }: { radius?: number; tokens?: boolean; all?: boolean; children?: ReactNode }) {
  return (
    <div style={{ position: 'relative', aspectRatio: '440 / 190', borderRadius: u(radius), overflow: 'hidden', background: '#DCE4DA' }}>
      <img src={MAP_SVG} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      {tokens && (all ? HERO_UNITS : UNITS).map((t) => <Token key={t.name} {...t} />)}
      {tokens && (
        <span style={{ position: 'absolute', left: `${(CASTRO_PIN.x / 440) * 100}%`, top: `${(CASTRO_PIN.y / 190) * 100}%`, margin: `${u(-17)} 0 0 ${u(-17)}`,
          display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Disc src={face('castro')} size={34} ring={C.danger} />
          <i style={{ fontStyle: 'normal', fontSize: u(11), fontWeight: 800, textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 0 5px #fff' }}>Castro</i>
        </span>
      )}
      <span style={{ position: 'absolute', right: u(10), top: u(8), fontSize: u(11.5), fontWeight: 800, color: C.red, textShadow: '0 0 3px #fff, 0 0 3px #fff' }}>Quarantine line</span>
      {children}
    </div>
  );
}

/** One Front Rooms card as Command draws it (components/command/commandRoomCard.tsx): the emblem over the top edge, the status
 *  rail and word, the tinted Now Playing panel (portrait, stage in capitals, the speaker, the scrubber and its captions, who is
 *  waiting) and the facts row. */
function FrontRoom({ logo, name, context, topic, who, file, left, right, pct, present, wps, drs, chair }: {
  logo: string; name: string; context: string; topic?: string; who: string; file: string; left: string; right: ReactNode; pct: number | null;
  next?: { label: string; files: string[] }; present: string; wps: number; drs: number; chair: string;
}) {
  const GREEN_INK = '#2F6143';
  const SOFT = '#6B6255';
  return (
    <div style={{ position: 'relative', marginTop: u(15), background: '#FFFDF8', borderRadius: u(20), border: `${u(1)} solid rgba(27,56,40,0.12)`,
      boxShadow: '0 1px 2px rgba(27,56,40,0.06), 0 8px 22px -10px rgba(27,56,40,0.28)' }}>
      <Disc src={logo} size={44} style={{ position: 'absolute', top: u(-15), left: u(16), zIndex: 2 }} />
      <div style={{ position: 'relative', overflow: 'hidden', borderRadius: u(19) }}>
        <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: u(4), background: '#3D7A52' }} />
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: u(8), padding: `${u(7)} ${u(12)} 0 ${u(16)}`, marginLeft: u(50) }}>
          <b style={{ fontSize: u(17), lineHeight: 1.15, letterSpacing: '-0.015em' }}>{name}</b>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(6), paddingTop: u(2) }}>
            <span style={{ fontSize: u(11), fontWeight: 800, letterSpacing: '0.09em', textTransform: 'uppercase', color: GREEN_INK }}>Live</span>
            <span style={{ display: 'inline-flex', borderRadius: u(9), padding: `${u(3)} ${u(6)}`, background: 'rgba(27,56,40,0.07)', color: C.forest, lineHeight: 0 }}><MessagesSquare {...ic(15)} /></span>
          </span>
        </div>
        <div style={{ margin: `${u(6)} ${u(6)} 0`, display: 'flex', flexDirection: 'column', gap: u(6), background: 'rgba(27,56,40,0.045)',
          boxShadow: `inset 0 0 0 ${u(1)} rgba(27,56,40,0.08)`, borderRadius: u(14), padding: `${u(8)} ${u(10)}` }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: u(10) }}>
            <Disc src={face(file)} size={40} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <span style={{ display: 'block', fontSize: u(10.5), fontWeight: 800, letterSpacing: '0.075em', textTransform: 'uppercase', lineHeight: 1.25, color: GREEN_INK }}>{context}</span>
              {topic && <span style={{ display: 'block', fontSize: u(10.5), fontWeight: 600, lineHeight: 1.3, color: SOFT }}>{topic}</span>}
              <b style={{ display: 'block', marginTop: u(3), fontSize: u(18), fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.012em' }}>{who}</b>
            </div>
          </div>
          <div>
            <div style={{ height: u(6), borderRadius: u(6), overflow: 'hidden', background: 'rgba(27,56,40,0.08)', boxShadow: `inset 0 0 0 ${u(1)} rgba(27,56,40,0.06)`, opacity: pct === null ? 0.55 : 1 }}>
              {pct !== null && <RunningBar start={pct} seconds={250} height="100%" radius={u(6)} />}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: u(10), marginTop: u(4) }}>
              <span style={{ fontSize: u(11), fontWeight: 600, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>{left}</span>
              <b style={{ fontSize: u(12), fontVariantNumeric: 'tabular-nums' }}>{right}</b>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: u(14), padding: `${u(6)} ${u(14)} ${u(7)} ${u(16)}`, fontSize: u(12), fontWeight: 700, color: SOFT, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(5) }}><Users {...ic(12)} /><b style={{ color: C.ink }}>{present.split('/')[0]}</b>/{present.split('/')[1]}</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(5) }}><FileText {...ic(12)} /><b style={{ color: C.ink }}>{wps}</b> WP</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(5) }}><ScrollText {...ic(12)} /><b style={{ color: C.ink }}>{drs}</b> DR</span>
          <span>Chair: {chair}</span>
        </div>
      </div>
    </div>
  );
}

const RAIL = [LayoutGrid, MapIcon, ScrollText, MessagesSquare, Newspaper, CalendarClock, Contact, Boxes, Users, Settings] as const;

const HEADLINES: Array<[string, string]> = [
  ['TASS', 'Soviet Ships Slow Near the Quarantine Line'],
  ['Radio Havana', 'Cuba on Full Alert as Reservists Are Called Up'],
  ['The New York Times', 'Navy Takes Station Around Cuba'],
];

/** The newest crisis update, floating in front of the dashboard (TiltStage gives it its depth). */
export function NewsFloat() {
  return (
    <div className={`${styles.canvas} ${styles.newsFloat}`} aria-hidden="true">
      <span style={{ width: u(46), height: u(46), borderRadius: u(12), background: C.redBtn, color: C.cream, display: 'grid', placeItems: 'center', flex: 'none' }}><Newspaper {...ic(22)} /></span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <Changing every={5600} values={HEADLINES.map(([from, line]) => (
          <span key={from}>
            <span style={{ display: 'block', fontSize: u(12.5), fontWeight: 800, color: C.red }}>{from}</span>
            <b style={{ display: 'block', fontSize: u(16), lineHeight: 1.25, letterSpacing: '-0.01em' }}>{line}</b>
          </span>
        ))} />
      </span>
    </div>
  );
}

export default function CommandRedraw() {
  return (
    <div className={styles.canvas} aria-hidden="true">
      {/* The top bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: u(16), height: u(56), padding: `0 ${u(20)}` }}>
        <img src="/gavelling-lockup.webp" alt="" draggable={false} style={{ height: u(24), width: 'auto', display: 'block' }} />
        <span style={{ fontSize: u(14), fontWeight: 600, color: C.inkSoft }}>GTMUN <span style={{ opacity: 0.5 }}>/</span> <b style={{ color: C.ink }}>Gavelling Crisis</b></span>
        <span style={{ flex: 1 }} />
        <span className={styles.dWide} style={{ fontSize: u(13.5), color: C.inkSoft, fontWeight: 600 }}>Crisis Director</span>
        <span style={{ position: 'relative', lineHeight: 0, color: C.ink }}>
          <Bell {...ic(20)} />
          <b style={{ position: 'absolute', top: u(-8), right: u(-9), minWidth: u(18), height: u(18), borderRadius: u(9), background: '#C62F2F', color: '#fff', fontSize: u(10.5),
            fontWeight: 800, display: 'grid', placeItems: 'center', boxShadow: `0 0 0 ${u(2)} #EFE3DA` }}>3</b>
        </span>
      </div>

      <div style={{ display: 'flex', gap: u(16), padding: `${u(4)} ${u(18)} ${u(20)} ${u(14)}` }}>
        {/* The red rail */}
        <div style={{ width: u(66), flex: 'none', borderRadius: u(24), background: 'linear-gradient(180deg, #A83030 0%, #6E1A1A 55%, #3A0E0F 100%)',
          boxShadow: C.shadow, padding: `${u(12)} 0 ${u(20)}`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: u(6), alignSelf: 'stretch' }}>
          <img src={CRISIS_EMBLEM} alt="" style={{ width: u(44), height: u(44), borderRadius: '50%', display: 'block', marginBottom: u(10) }} />
          {RAIL.map((Icon, i) => Icon ? (
            <span key={i} style={{ width: u(42), height: u(40), borderRadius: u(12), display: 'grid', placeItems: 'center',
              background: i === 0 ? '#fff' : 'transparent', color: i === 0 ? C.red : 'rgba(255,240,226,0.85)', boxShadow: i === 0 ? C.shadowSm : undefined }}>
              <Icon {...ic(19)} />
            </span>
          ) : <span key={i} style={{ height: u(14) }} />)}
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* The title row and the status strip */}
          <div style={{ display: 'flex', alignItems: 'center', gap: u(12), rowGap: u(10), marginBottom: u(14), flexWrap: 'wrap' }}>
            <img src={CRISIS_EMBLEM} alt="" style={{ width: u(44), height: u(44), borderRadius: '50%', display: 'block', flex: 'none' }} />
            <b style={{ fontSize: u(31), fontWeight: 800, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
              The Cuban Missile <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontStyle: 'italic', fontWeight: 500, color: '#B6871F' }}>Crisis</span>
            </b>
            <span style={{ flex: 1 }} />
            <span className={styles.dWide} style={{ gap: u(8) }}>
              <Ghost icon={<BarChart3 {...ic(14)} />}>Statistics</Ghost>
              <Ghost icon={<Eye {...ic(14)} />}>Try it as</Ghost>
            </span>
            <div style={{ display: 'flex', background: C.redGrad, color: C.cream, borderRadius: u(16), boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 10px 24px rgba(58,14,15,0.25)', flex: 'none' }}>
              {[
                { k: 'Date', v: <CrisisClock />, b: <><Pencil {...ic(11)} />Edit</>, wide: true },
                { k: 'Directives', v: 'Open', b: <><Pause {...ic(11)} />Pause</> },
                { k: 'Online', v: '24 of 26' },
              ].map((s, i) => (
                <div key={s.k} className={s.wide ? styles.dWide : undefined} style={{ flexDirection: 'column', display: 'flex', gap: u(3), padding: `${u(9)} ${u(16)}`,
                  borderLeft: i ? `${u(1)} solid rgba(255,240,226,0.16)` : undefined }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: u(5), fontSize: u(11.5), fontWeight: 700, color: 'rgba(255,240,226,0.75)' }}>
                    {s.k}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: u(8), fontSize: u(15), fontWeight: 800, whiteSpace: 'nowrap' }}>
                    {s.v}
                    {s.b && <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(4), padding: `${u(2)} ${u(8)}`, borderRadius: u(7), background: 'rgba(255,244,230,0.14)', fontSize: u(11.5), fontWeight: 700 }}>{s.b}</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.dGrid}>
            {/* Waiting for a Reply */}
            <div className={styles.dColA} style={{ ...CARD, padding: u(14), alignSelf: 'stretch' }}>
              <CardHead icon={<Hourglass {...ic(17)} />} title="Waiting for a Reply"
                right={<span style={{ fontSize: u(13), color: C.inkSoft, fontWeight: 600, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}><b style={{ fontSize: u(22), color: C.ink, fontWeight: 800 }}><Changing values={[7, 8, 7, 6]} every={5200} /></b> open</span>} />
              <Directive color={PRESIDIUM} logo={PRESIDIUM_LOGO} cabinet="Soviet Presidium" stamp="CABINET" author="khrushchev"
                title="14: Hold the Ships at the Quarantine Line" wait="12 min" />
              <Directive color={EXCOMM} logo={EXCOMM_LOGO} cabinet="ExComm" stamp="PERSONAL" author="stevenson"
                title="12: Show the U-2 Photos at the Security Council" wait="26 min" />
              <Directive color={PRESIDIUM} logo={PRESIDIUM_LOGO} cabinet="Soviet Presidium" stamp="JOINT" author="gromyko"
                title="9: Ask Dobrynin to Meet Robert Kennedy" wait="41 min" />
            </div>

            {/* The map, filling the column: the world as ExComm sees it, fog of war and the last movements */}
            <div style={{ ...CARD, padding: `${u(12)} ${u(14)} ${u(14)}`, alignSelf: 'stretch', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: u(10), marginBottom: u(10) }}>
                <span style={{ color: C.red, lineHeight: 0 }}><MapIcon {...ic(17)} /></span>
                <b style={{ fontSize: u(16), fontWeight: 800 }}>Map</b>
                <Disc src={EXCOMM_LOGO} size={26} />
                <Disc src={PRESIDIUM_LOGO} size={26} />
                <span style={{ flex: 1 }} />
                <Ghost>Open the full map</Ghost>
              </div>
              <div className={styles.dMap} style={{ position: 'relative', flex: 1, borderRadius: u(14), overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: 0 }}><WorldArt fill moving dur={16} radius={0} view="110 230 440 330" /></div>
              </div>
            </div>

            {/* The front rooms and Cabinet Resources */}
            <div className={styles.dColC} style={{ display: 'flex', flexDirection: 'column', alignSelf: 'stretch' }}>
              <FrontRoom logo={EXCOMM_LOGO} name="ExComm" context="General Speakers' List" who="Dean Rusk" file="rusk" left="" right={<CountDown from={72} />} pct={null}
                next={{ label: "Speakers' list", files: ['mcnamara', 'bundy', 'stevenson'] }} present="6/6" wps={2} drs={1} chair="Lena" />
              <FrontRoom logo={PRESIDIUM_LOGO} name="Presidium" context="Moderated caucus" topic="Ships at the quarantine line" who="Andrei Gromyko" file="gromyko"
                left="2 in the caucus queue" right={<CountDown from={250} />} pct={58} next={{ label: 'Caucus queue', files: ['khrushchev', 'dobrynin'] }} present="5/5" wps={1} drs={0} chair="Tomás" />
              <div style={{ ...CARD, padding: u(14), flex: 1, marginTop: u(12) }}>
                <CardHead icon={<Landmark {...ic(17)} />} title="Cabinet Resources" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(8) }}>
                  {[
                    { name: 'ExComm', logo: EXCOMM_LOGO, color: EXCOMM, tint: 'rgba(61,122,82,0.08)', res: [[<Ship key="s" {...ic(14)} />, 'Ships', <Changing key="v" values={['233', '236', '234']} every={4300} />, '30', true], [<Plane key="p" {...ic(14)} />, 'Aircraft', '1,290'], [<ThumbsUp key="t" {...ic(14)} />, 'Support', <Changing key="v" values={['60', '61', '63']} every={6100} />, '10', true]] },
                    { name: 'Presidium', logo: PRESIDIUM_LOGO, color: PRESIDIUM, tint: 'rgba(142,36,36,0.07)', res: [[<Ship key="s" {...ic(14)} />, 'Ships', <Changing key="v" values={['14', '13', '14']} every={7300} />, '4', false], [<Rocket key="r" {...ic(14)} />, 'Missiles', '42'], [<ThumbsUp key="t" {...ic(14)} />, 'Support', '74', '2', true]] },
                  ].map((cab) => (
                    <div key={cab.name} style={{ borderRadius: u(14), background: cab.tint, padding: `${u(9)} ${u(10)}` }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: u(6), fontSize: u(13), fontWeight: 800, color: cab.color, marginBottom: u(6) }}><Disc src={cab.logo} size={20} />{cab.name}</span>
                      {cab.res.map(([icon, label, n, delta, up], k) => (
                        <span key={k} style={{ display: 'flex', alignItems: 'center', gap: u(6), marginTop: u(4), fontSize: u(12), color: C.inkSoft, fontWeight: 600 }}>
                          <span style={{ lineHeight: 0 }}>{icon as ReactNode}</span>
                          <span style={{ flex: 1 }}>{label as string}</span>
                          <b style={{ color: C.ink, fontSize: u(14), fontVariantNumeric: 'tabular-nums' }}>{n as ReactNode}</b>
                          {delta && <small style={{ fontSize: u(10.5), fontWeight: 800, color: up ? C.ok : C.danger }}>{up ? '↑' : '↓'}{delta as string}</small>}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

