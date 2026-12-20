// How It Works on /crisis (owner, 15 Dec 2026): the four things a crisis runs on, each drawn as product pieces that pop out of the
// frame and overlap: the directive queue, the map with troop movements, meetings, and the live alerts. Demo names and pictures;
// aria-hidden drawings (the text beside each says what it shows), sizes in canvas units like the other redraws. Server component.

 
import type { CSSProperties, ReactNode } from 'react';
import {
  ArrowRight, Bell, CalendarClock, Check, CheckCircle2, Hourglass, MapPin, Newspaper, Ship, TrendingDown, X,
} from 'lucide-react';
import { Mini } from './Minis';
import { Directive, Disc, u } from './CommandRedraw';
import WorldArt from './WorldArt';
import { C, EXCOMM, EXCOMM_LOGO, PRESIDIUM, PRESIDIUM_LOGO, face } from './demo';

const ic = (n = 16, extra?: CSSProperties) => ({ size: 24, strokeWidth: 1.6, style: { width: u(n), height: u(n), flex: 'none', ...extra } as CSSProperties });
const POP_SHADOW = `0 0 0 ${u(1)} rgba(142,36,36,0.1), 0 ${u(26)} ${u(50)} ${u(-10)} rgba(142,36,36,0.38), 0 ${u(4)} ${u(10)} rgba(110,26,26,0.1)`;
const CARD: CSSProperties = { background: C.card, borderRadius: u(20), boxShadow: POP_SHADOW, minWidth: 0 };

function At({ style, children }: { style: CSSProperties; children: ReactNode }) {
  return <div style={{ position: 'absolute', ...style }}>{children}</div>;
}

function Head({ icon, title, right }: { icon: ReactNode; title: string; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: u(8) }}>
      <span style={{ color: C.red, lineHeight: 0 }}>{icon}</span>
      <b style={{ fontSize: u(17), fontWeight: 800, flex: 1 }}>{title}</b>
      {right}
    </div>
  );
}

/** 1. Directives: the Waiting for a Reply queue, fanned out, with the reply landing on the top one. */
export function FeatureDirectives() {
  return (
    <Mini w={640} max={820}>
      <div style={{ position: 'relative', height: u(470) }}>
        <At style={{ ...CARD, left: u(20), top: u(10), width: u(380), padding: `${u(18)} ${u(18)} ${u(22)}` }}>
          <Head icon={<Hourglass {...ic(18)} />} title="Waiting for a Reply"
            right={<span style={{ display: 'flex', alignItems: 'baseline', gap: u(5) }}><b style={{ fontSize: u(26), fontWeight: 800 }}>7</b><span style={{ fontSize: u(13), color: C.muted, fontWeight: 700 }}>open</span></span>} />
          <Directive color={PRESIDIUM} logo={PRESIDIUM_LOGO} cabinet="Soviet Presidium" stamp="CABINET" title="14: Hold the Ships at the Quarantine Line" author="khrushchev" wait="12 min" />
          <Directive color={EXCOMM} logo={EXCOMM_LOGO} cabinet="ExComm" stamp="PERSONAL" title="12: Show the U-2 Photos at the Security Council" author="stevenson" wait="26 min" />
          <Directive color={PRESIDIUM} logo={PRESIDIUM_LOGO} cabinet="Soviet Presidium" stamp="JOINT" title="9: Ask Dobrynin to Meet Robert Kennedy" author="gromyko" wait="41 min" />
        </At>
        <At style={{ ...CARD, right: u(6), top: u(150), width: u(270), padding: u(16), transform: 'rotate(2.5deg)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(9) }}>
            <Disc src={face('khrushchev')} size={40} ring={PRESIDIUM} />
            <span>
              <b style={{ display: 'block', fontSize: u(14.5), fontWeight: 800 }}>Directive 14</b>
              <span style={{ fontSize: u(12.5), color: C.muted, fontWeight: 700 }}>Nikita Khrushchev</span>
            </span>
          </span>
          <span style={{ display: 'flex', gap: u(8), alignItems: 'flex-start', marginTop: u(12), fontSize: u(14), lineHeight: 1.4, fontWeight: 700, color: '#2F6143' }}>
            <CheckCircle2 {...ic(18, { color: C.ok, marginTop: u(1) })} />Approved. Four ships turn back before the line.
          </span>
        </At>
        <At style={{ ...CARD, right: u(40), top: u(330), padding: `${u(12)} ${u(16)}`, display: 'flex', alignItems: 'center', gap: u(10), transform: 'rotate(-2deg)' }}>
          <Disc src={face('stevenson')} size={34} ring={EXCOMM} />
          <span>
            <b style={{ display: 'block', fontSize: u(14), fontWeight: 800 }}>New directive sent</b>
            <span style={{ fontSize: u(12.5), color: C.muted, fontWeight: 700 }}>Adlai Stevenson · just now</span>
          </span>
        </At>
      </div>
    </Mini>
  );
}

/** 2. The map: every unit tracked, a troop movement drawn on it and the resource change that came with the reply. */
export function FeatureMap() {
  return (
    <Mini w={640} max={860}>
      <div style={{ position: 'relative', height: u(560) }}>
        <At style={{ ...CARD, left: u(10), right: u(10), top: 0, padding: u(10) }}>
          <WorldArt />
        </At>
        <At style={{ ...CARD, left: u(-10), top: u(360), width: u(300), padding: u(16), transform: 'rotate(-2deg)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(7), fontSize: u(12.5), fontWeight: 800, color: EXCOMM }}><MapPin {...ic(15)} />Troop movement</span>
          <b style={{ display: 'block', marginTop: u(6), fontSize: u(17), lineHeight: 1.25, fontWeight: 800 }}>Carrier Enterprise moves to the quarantine line</b>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(6), marginTop: u(8), fontSize: u(13), fontWeight: 700, color: C.inkSoft }}>
            <Ship {...ic(15)} />12 ships<ArrowRight {...ic(14, { color: C.muted })} />Quarantine line
          </span>
        </At>
        <At style={{ ...CARD, right: u(-6), top: u(330), width: u(230), padding: u(16), transform: 'rotate(2.5deg)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(8) }}>
            <Disc src={PRESIDIUM_LOGO} size={30} />
            <b style={{ fontSize: u(13.5) }}>Naval vessels</b>
          </span>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: u(9), marginTop: u(6) }}>
            <span style={{ fontSize: u(22), fontWeight: 800, color: 'rgba(163,65,47,0.4)', textDecoration: 'line-through' }}>18</span>
            <ArrowRight {...ic(18, { color: C.danger, alignSelf: 'center' })} />
            <b style={{ fontSize: u(44), lineHeight: 1, fontWeight: 800, letterSpacing: '-0.02em' }}>14</b>
            <TrendingDown {...ic(18, { color: C.danger, alignSelf: 'center' })} />
          </span>
        </At>
        <At style={{ ...CARD, left: u(300), top: u(-18), padding: `${u(9)} ${u(14)}`, display: 'flex', alignItems: 'center', gap: u(8), transform: 'rotate(-1.5deg)', fontSize: u(13), fontWeight: 800 }}>
          <span style={{ width: u(22), height: u(22), borderRadius: u(6), background: 'repeating-linear-gradient(45deg, rgba(46,28,24,0.55) 0 3px, rgba(46,28,24,0.2) 3px 6px)' }} />
          Fog of war: you see what your units see
        </At>
      </div>
    </Mini>
  );
}

/** 3. Meetings: a request between two characters, then the confirmation both sides see. */
export function FeatureMeetings() {
  return (
    <Mini w={640} max={820}>
      <div style={{ position: 'relative', height: u(440) }}>
        <At style={{ ...CARD, left: u(40), top: u(20), width: u(400), padding: u(20) }}>
          <Head icon={<CalendarClock {...ic(18)} />} title="Meeting Request" right={<span style={{ fontSize: u(12.5), fontWeight: 800, color: C.danger }}>Waiting</span>} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: u(14), margin: `${u(20)} 0 ${u(14)}` }}>
            <span style={{ textAlign: 'center' }}>
              <Disc src={face('rfk')} size={74} ring={EXCOMM} style={{ margin: '0 auto' }} />
              <b style={{ display: 'block', marginTop: u(7), fontSize: u(14) }}>Robert F. Kennedy</b>
              <span style={{ fontSize: u(12), color: C.muted, fontWeight: 700 }}>ExComm</span>
            </span>
            <span style={{ width: u(46), borderTop: `${u(2)} dashed ${C.red}`, marginBottom: u(40) }} />
            <span style={{ textAlign: 'center' }}>
              <Disc src={face('dobrynin')} size={74} ring={PRESIDIUM} style={{ margin: '0 auto' }} />
              <b style={{ display: 'block', marginTop: u(7), fontSize: u(14) }}>Anatoly Dobrynin</b>
              <span style={{ fontSize: u(12), color: C.muted, fontWeight: 700 }}>Soviet Presidium</span>
            </span>
          </div>
          <div style={{ borderRadius: u(14), background: C.well, padding: `${u(10)} ${u(12)}`, fontSize: u(13.5), lineHeight: 1.45, color: C.inkSoft }}>
            <b style={{ color: C.ink }}>21:00, 20 minutes.</b> A private channel on the missiles in Turkey.
          </div>
          <div style={{ display: 'flex', gap: u(8), marginTop: u(14) }}>
            <span style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: u(6), padding: `${u(9)} 0`, borderRadius: u(11), background: C.greenBtn, color: '#fff', fontSize: u(13.5), fontWeight: 700 }}><Check {...ic(15)} />Accept</span>
            <span style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: u(6), padding: `${u(9)} 0`, borderRadius: u(11), boxShadow: `inset 0 0 0 ${u(1)} ${C.hair}`, color: C.forest, fontSize: u(13.5), fontWeight: 700 }}><X {...ic(15)} />Decline</span>
          </div>
        </At>
        <At style={{ ...CARD, right: u(4), top: u(250), width: u(250), padding: u(16), transform: 'rotate(3deg)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(7), fontSize: u(12.5), fontWeight: 800, color: C.ok }}><CheckCircle2 {...ic(15)} />Meeting approved</span>
          <b style={{ display: 'block', marginTop: u(6), fontSize: u(16), lineHeight: 1.25, fontWeight: 800 }}>Kennedy and Dobrynin, tonight at 21:00</b>
        </At>
      </div>
    </Mini>
  );
}

const ALERTS: Array<{ icon: ReactNode; who?: string; logo?: string; title: string; line: string; tone: string }> = [
  { icon: <Newspaper {...ic(16)} />, title: 'Crisis update · TASS', line: 'Moscow Calls the U.S. Quarantine Piracy', tone: C.red },
  { icon: <CheckCircle2 {...ic(16)} />, who: 'mcnamara', title: 'Your directive was answered', line: '8: Move the Second Fleet Closer to Cuba', tone: C.ok },
  { icon: <Ship {...ic(16)} />, who: 'khrushchev', title: 'Troops on the move', line: 'Submarine B-59 nears the quarantine line', tone: C.red },
];

/** 4. Live alerts: the bell with its count and the alerts as they land on every screen. */
export function FeatureAlerts() {
  return (
    <Mini w={640} max={860}>
      <div style={{ position: 'relative', height: u(640) }}>
        <At style={{ ...CARD, left: u(30), right: u(10), top: u(232), padding: u(10), transform: 'rotate(0.8deg)' }}>
          <WorldArt moving fog={false} />
        </At>
        <At style={{ left: u(-6), top: u(14), width: u(176), height: u(176), borderRadius: '50%', background: C.redGrad, color: C.cream, display: 'grid', placeItems: 'center',
          boxShadow: `0 ${u(30)} ${u(60)} ${u(-10)} rgba(142,36,36,0.6)`, transform: 'rotate(-12deg)' }}>
          <Bell {...ic(84)} />
          <b style={{ position: 'absolute', top: u(8), right: u(6), minWidth: u(50), height: u(50), borderRadius: u(25), background: C.gold, color: C.redDeep,
            display: 'grid', placeItems: 'center', fontSize: u(24), fontWeight: 800, boxShadow: `0 0 0 ${u(5)} #fff` }}>3</b>
        </At>
        {ALERTS.map((a, i) => (
          <At key={a.title} style={{ ...CARD, left: u(200 + i * 18), top: u(i * 84), width: u(430), padding: `${u(12)} ${u(16)}`, display: 'flex', alignItems: 'center', gap: u(12),
            transform: `rotate(${[-1.5, 1.2, -0.8][i]}deg)` }}>
            {a.who
              ? <Disc src={face(a.who)} size={42} ring={a.tone} />
              : <span style={{ width: u(42), height: u(42), borderRadius: '50%', background: C.redGrad, color: C.cream, display: 'grid', placeItems: 'center', flex: 'none' }}>{a.icon}</span>}
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: u(6), fontSize: u(12.5), fontWeight: 800, color: a.tone }}>{a.who && a.icon}{a.title}</span>
              <b style={{ display: 'block', marginTop: u(3), fontSize: u(15.5), lineHeight: 1.25, fontWeight: 800 }}>{a.line}</b>
            </span>
          </At>
        ))}
      </div>
    </Mini>
  );
}
