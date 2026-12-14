// The /crisis hero picture: Crisis Command (src/app/crisis/components/command/CommandPage.tsx) redrawn in HTML and CSS with the
// demo crisis's own names, emblems, map and numbers. A drawing, never a screenshot; aria-hidden as a whole (the page's text says
// what it shows). Every size is in canvas units (--u, a 1280-unit wide canvas, landing.module.css), so it scales with its width.
// Server component: the tilt around it is TiltStage.

/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from 'react';
import {
  Bell, BarChart3, CalendarClock, Clock, Contact, Eye, FileSpreadsheet, Hourglass, LayoutGrid, Map as MapIcon,
  MessagesSquare, Newspaper, Pause, Pencil, Plane, Rocket, ScrollText, Settings, Ship, ThumbsUp, Users, Waves, Boxes, BellRing,
  Landmark,
} from 'lucide-react';
import { crisisDisplay } from '../displayFont';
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
      <b style={{ fontSize: u(16), fontWeight: 800, flex: 1 }}>{title}</b>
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
function Directive({ color, logo, cabinet, stamp, title, author, wait }: {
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

function Token({ kind, strength, color, x, y }: { kind: string; strength: number; color: string; x: number; y: number }) {
  const Icon = kind === 'missile' ? Rocket : kind === 'navy' ? Ship : kind === 'air' ? Plane : Waves;
  return (
    <span style={{ position: 'absolute', left: `${(x / 440) * 100}%`, top: `${(y / 190) * 100}%`, width: u(30), height: u(30), margin: `${u(-15)} 0 0 ${u(-15)}`,
      borderRadius: '50%', background: color, border: `${u(2.5)} solid #fff`, display: 'grid', placeItems: 'center', boxShadow: '0 3px 8px rgba(27,56,40,0.42)', color: '#fff' }}>
      <Icon size={24} strokeWidth={1.7} style={{ width: u(15), height: u(15) }} />
      <b style={{ position: 'absolute', top: u(-9), right: u(-14), minWidth: u(20), height: u(17), padding: `0 ${u(4)}`, borderRadius: u(9), background: '#fff',
        border: `${u(1.5)} solid ${color}`, color, fontSize: u(11), lineHeight: u(14), fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{strength}</b>
    </span>
  );
}

/** The demo's map: land, sea, borders and cabinet tints (public/crisis/auth-map.svg), four units, Castro at Havana and the quarantine arc. */
export function MapArt({ radius = 13, tokens = true }: { radius?: number; tokens?: boolean }) {
  return (
    <div style={{ position: 'relative', aspectRatio: '440 / 190', borderRadius: u(radius), overflow: 'hidden', background: '#DCE4DA' }}>
      <img src={MAP_SVG} alt="" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      {tokens && UNITS.map((t) => <Token key={t.name} {...t} />)}
      {tokens && (
        <span style={{ position: 'absolute', left: `${(CASTRO_PIN.x / 440) * 100}%`, top: `${(CASTRO_PIN.y / 190) * 100}%`, margin: `${u(-17)} 0 0 ${u(-17)}`,
          display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Disc src={face('castro')} size={34} ring={C.danger} />
          <i style={{ fontStyle: 'normal', fontSize: u(11), fontWeight: 800, textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 0 5px #fff' }}>Castro</i>
        </span>
      )}
      <span style={{ position: 'absolute', right: u(10), top: u(8), fontSize: u(11.5), fontWeight: 800, color: C.red, textShadow: '0 0 3px #fff, 0 0 3px #fff' }}>Quarantine line</span>
    </div>
  );
}

function FrontRoom({ logo, name, label, who, file, clock }: { logo: string; name: string; label: string; who: string; file: string; clock: string }) {
  return (
    <div style={{ position: 'relative', marginTop: u(18), borderRadius: u(20), background: C.redWash, boxShadow: C.shadow, border: `${u(1)} solid rgba(27,56,40,0.14)`,
      padding: `${u(10)} ${u(14)} ${u(14)}` }}>
      <Disc src={logo} size={44} style={{ position: 'absolute', top: u(-15), left: u(14) }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: u(8), paddingLeft: u(54), minHeight: u(26) }}>
        <b style={{ fontSize: u(18), fontWeight: 800, flex: 1 }}>{name}</b>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(5), fontSize: u(11.5), fontWeight: 800, color: C.ok }}>
          <i style={{ width: u(7), height: u(7), borderRadius: '50%', background: C.ok, display: 'block' }} />Live
        </span>
        <MessagesSquare {...ic(16)} color={C.inkSoft} />
      </div>
      <div style={{ marginTop: u(10), padding: `${u(10)} ${u(12)}`, borderRadius: u(14), background: 'rgba(255,255,255,0.7)', boxShadow: `inset 0 0 0 ${u(1)} ${C.hair}` }}>
        <span style={{ display: 'block', fontSize: u(11.5), fontWeight: 800, color: C.red }}>{label}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(10), marginTop: u(6) }}>
          <Disc src={face(file)} size={38} />
          <b style={{ fontSize: u(17), fontWeight: 800, flex: 1 }}>{who}</b>
          <b style={{ fontSize: u(17), fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: C.forest }}>{clock}</b>
        </span>
      </div>
    </div>
  );
}

function Res({ icon, n, delta, up }: { icon: ReactNode; n: string; delta?: string; up?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(6), padding: `${u(5)} ${u(9)}`, borderRadius: u(999), background: '#fff',
      boxShadow: `0 0 0 ${u(1)} ${C.hair}`, fontSize: u(14.5), fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
      <span style={{ color: C.forest, lineHeight: 0 }}>{icon}</span>{n}
      {delta && <small style={{ fontSize: u(10.5), fontWeight: 800, color: up ? C.ok : C.danger }}>{up ? '↑' : '↓'}{delta}</small>}
    </span>
  );
}

const RAIL = [LayoutGrid, MapIcon, null, ScrollText, MessagesSquare, Newspaper, CalendarClock, null, Contact, Boxes, null, Users, Settings, FileSpreadsheet] as const;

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
                { k: 'Date', v: 'Wed 24 Oct 1962, 19:40', b: <><Pencil {...ic(11)} />Edit</>, wide: true },
                { k: 'Directives', v: 'Open', b: <><Pause {...ic(11)} />Pause</>, dot: true },
                { k: 'Online', v: '24 of 26' },
              ].map((s, i) => (
                <div key={s.k} className={s.wide ? styles.dWide : undefined} style={{ flexDirection: 'column', display: 'flex', gap: u(3), padding: `${u(9)} ${u(16)}`,
                  borderLeft: i ? `${u(1)} solid rgba(255,240,226,0.16)` : undefined }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: u(5), fontSize: u(11.5), fontWeight: 700, color: 'rgba(255,240,226,0.75)' }}>
                    {s.dot && <i style={{ width: u(7), height: u(7), borderRadius: '50%', background: '#5DBB7A', display: 'block' }} />}{s.k}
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
            <div className={styles.dColA} style={{ display: 'flex', flexDirection: 'column', gap: u(14) }}>
              <div style={{ ...CARD, padding: `${u(14)} ${u(14)} ${u(14)}` }}>
                <CardHead icon={<Hourglass {...ic(17)} />} title="Waiting for a Reply"
                  right={<span style={{ fontSize: u(13), color: C.inkSoft, fontWeight: 600 }}><b style={{ fontSize: u(22), color: C.ink, fontWeight: 800 }}>7</b> open</span>} />
                <Directive color={PRESIDIUM} logo={PRESIDIUM_LOGO} cabinet="Soviet Presidium" stamp="CABINET" author="khrushchev"
                  title="14: Hold the Ships at the Quarantine Line" wait="12 min" />
                <Directive color={EXCOMM} logo={EXCOMM_LOGO} cabinet="ExComm" stamp="PERSONAL" author="stevenson"
                  title="12: Show the U-2 Photos at the Security Council" wait="26 min" />
                <Directive color={PRESIDIUM} logo={PRESIDIUM_LOGO} cabinet="Soviet Presidium" stamp="JOINT" author="gromyko"
                  title="9: Ask Dobrynin to Meet Robert Kennedy" wait="41 min" />
                <span style={{ display: 'block', marginTop: u(14), textAlign: 'center', padding: `${u(7)} 0`, borderRadius: u(10), boxShadow: `inset 0 0 0 ${u(1)} ${C.hair}`,
                  fontSize: u(13), fontWeight: 700 }}>See all in Directives</span>
              </div>
              <div style={{ ...CARD, padding: u(14) }}>
                <CardHead icon={<BellRing {...ic(17)} />} title="Needs Your Approval" />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(6), padding: `${u(6)} ${u(12)}`, borderRadius: u(9), background: C.redBtn, color: C.cream,
                  fontSize: u(12.5), fontWeight: 700 }}><Newspaper {...ic(13)} />Crisis news</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: u(10), marginTop: u(12) }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: u(11.5), fontWeight: 800, color: C.red }}>Crisis news · TASS</span>
                    <b style={{ display: 'block', fontSize: u(14), lineHeight: 1.3 }}>Soviet Ships Slow Near the Quarantine Line</b>
                  </span>
                  <span style={{ padding: `${u(6)} ${u(10)}`, borderRadius: u(9), background: C.greenBtn, color: '#fff', fontSize: u(12), fontWeight: 700, whiteSpace: 'nowrap' }}>Publish</span>
                </div>
              </div>
            </div>

            {/* The map and Needs Attention */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: u(14), minWidth: 0 }}>
              <div style={{ ...CARD, padding: `${u(12)} ${u(14)} ${u(14)}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: u(10), marginBottom: u(10) }}>
                  <span style={{ color: C.red, lineHeight: 0 }}><MapIcon {...ic(17)} /></span>
                  <b style={{ fontSize: u(16), fontWeight: 800 }}>Map</b>
                  <span style={{ width: u(32), height: u(32), borderRadius: '50%', display: 'grid', placeItems: 'center', boxShadow: `0 0 0 ${u(2)} ${C.ink}`, marginLeft: u(4) }}><Users {...ic(15)} /></span>
                  <Disc src={EXCOMM_LOGO} size={26} />
                  <Disc src={PRESIDIUM_LOGO} size={26} />
                  <span style={{ flex: 1 }} />
                  <Ghost>Open the full map</Ghost>
                </div>
                <MapArt />
                <div style={{ display: 'flex', gap: u(8), marginTop: u(10) }}>
                  {[['ExComm', EXCOMM], ['Soviet Presidium', PRESIDIUM]].map(([n, c]) => (
                    <span key={n} style={{ display: 'inline-flex', alignItems: 'center', gap: u(6), padding: `${u(3)} ${u(10)}`, borderRadius: u(999), background: '#fff',
                      boxShadow: `0 0 0 ${u(1)} ${C.hair}`, fontSize: u(12), fontWeight: 600 }}>
                      <i style={{ width: u(9), height: u(9), borderRadius: '50%', background: c, display: 'block' }} />{n}
                    </span>
                  ))}
                </div>
              </div>
              <div style={{ ...CARD, padding: u(16) }}>
                <CardHead icon={<BellRing {...ic(17)} />} title="Needs Attention" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(14) }}>
                  <div>
                    <span style={{ display: 'flex', alignItems: 'baseline', gap: u(8) }}><Clock {...ic(16)} color={C.inkSoft} /><b style={{ fontSize: u(26), fontWeight: 800 }}>3</b><span style={{ fontSize: u(14), fontWeight: 600 }}>Waiting long</span></span>
                    <span style={{ display: 'block', marginTop: u(4), fontSize: u(13), color: C.inkSoft }}>Oldest, No. 9, 41 min</span>
                  </div>
                  <div>
                    <span style={{ display: 'flex', alignItems: 'baseline', gap: u(8) }}><CalendarClock {...ic(16)} color={C.inkSoft} /><b style={{ fontSize: u(26), fontWeight: 800 }}>2</b><span style={{ fontSize: u(14), fontWeight: 600 }}>Meeting requests</span></span>
                    <span style={{ display: 'block', marginTop: u(4), fontSize: u(13), color: C.inkSoft }}>Robert F. Kennedy and Dobrynin</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Front rooms and Cabinet Resources */}
            <div className={styles.dColC} style={{ display: 'flex', flexDirection: 'column', gap: u(14) }}>
              <div style={{ ...CARD, padding: `${u(4)} ${u(14)} ${u(16)}`, background: 'linear-gradient(180deg, #F8EEE8, #FFFFFF 200px)' }}>
                <FrontRoom logo={EXCOMM_LOGO} name="ExComm" label="General Speakers' List" who="Dean Rusk" file="rusk" clock="1:12" />
                <FrontRoom logo={PRESIDIUM_LOGO} name="Presidium" label="Moderated caucus" who="Andrei Gromyko" file="gromyko" clock="0:48" />
              </div>
              <div style={{ ...CARD, padding: u(14) }}>
                <CardHead icon={<Landmark {...ic(17)} />} title="Cabinet Resources" right={<Ghost>See all</Ghost>} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(8) }}>
                  <div style={{ borderRadius: u(14), background: 'rgba(61,122,82,0.08)', padding: u(9), display: 'flex', flexDirection: 'column', gap: u(6), alignItems: 'flex-start' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: u(6), fontSize: u(12.5), fontWeight: 800, color: EXCOMM }}><Disc src={EXCOMM_LOGO} size={18} />ExComm</span>
                    <Res icon={<Ship {...ic(14)} />} n="233" delta="30" up />
                    <Res icon={<Plane {...ic(14)} />} n="1,290" />
                    <Res icon={<ThumbsUp {...ic(14)} />} n="60" delta="10" up />
                  </div>
                  <div style={{ borderRadius: u(14), background: 'rgba(142,36,36,0.07)', padding: u(9), display: 'flex', flexDirection: 'column', gap: u(6), alignItems: 'flex-start' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: u(6), fontSize: u(12.5), fontWeight: 800, color: PRESIDIUM }}><Disc src={PRESIDIUM_LOGO} size={18} />Presidium</span>
                    <Res icon={<Ship {...ic(14)} />} n="14" delta="4" />
                    <Res icon={<Rocket {...ic(14)} />} n="42" />
                    <Res icon={<ThumbsUp {...ic(14)} />} n="74" delta="2" up />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

