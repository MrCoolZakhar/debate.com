// /crisis: "Act Straight From the Reply" (Peter, 22 Dec 2026: highlight that the actions happen directly from the directive). The
// backroom's reply in the middle with the six actions it really offers (components/directives/EffectsPanel.tsx), and what they
// change flying out of it: a ship on the map, the resources, a character and the crisis news. Drawings are aria-hidden.

/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from 'react';
import { ArrowRight, CheckCircle2, Coins, Flag, Lock, MapPin, Newspaper, Send, Ship, TrendingDown } from 'lucide-react';
import { Mini } from './Minis';
import { Disc, u } from './CommandRedraw';
import { C, EXCOMM, MAP_SVG, NEWS_BANNER, PRESIDIUM, PRESIDIUM_LOGO, face } from './demo';
import styles from './landing.module.css';

const ic = (n = 16, extra?: CSSProperties) => ({ size: 24, strokeWidth: 1.6, style: { width: u(n), height: u(n), flex: 'none', ...extra } as CSSProperties });
const CARD: CSSProperties = { position: 'absolute', background: '#fff', color: C.ink, borderRadius: u(20), textAlign: 'left', boxShadow: `0 0 0 ${u(1)} rgba(255,255,255,0.12), 0 ${u(30)} ${u(60)} rgba(0,0,0,0.5)` };

const ACTIONS = [
  { label: 'Resources', Icon: Coins }, { label: 'Move a unit', Icon: Ship }, { label: 'Change a border', Icon: Flag },
  { label: 'Move a character', Icon: MapPin }, { label: 'Character status', Icon: Lock }, { label: 'Newsflash', Icon: Newspaper },
];

function Reply({ style }: { style: CSSProperties }) {
  return (
    <div style={{ ...CARD, padding: `${u(24)} ${u(24)} ${u(24)}`, boxShadow: `0 0 0 ${u(3)} rgba(255,120,110,0.55), 0 0 ${u(90)} rgba(226,52,52,0.55), 0 ${u(40)} ${u(80)} rgba(0,0,0,0.6)`, ...style }}>
      <Disc src={face('khrushchev')} size={92} ring={PRESIDIUM} style={{ position: 'absolute', top: u(-40), left: u(22) }} />
      <span style={{ display: 'flex', alignItems: 'center', gap: u(6), marginLeft: u(106), fontSize: u(13.5), fontWeight: 700, color: C.inkSoft }}><Disc src={PRESIDIUM_LOGO} size={22} />Nikita Khrushchev</span>
      <b style={{ display: 'block', marginTop: u(22), fontSize: u(23), lineHeight: 1.18, fontWeight: 800, letterSpacing: '-0.02em' }}>14: Hold the Ships at the Quarantine Line</b>
      <span style={{ display: 'flex', gap: u(8), marginTop: u(14), fontSize: u(15), lineHeight: 1.4, fontWeight: 700, color: '#2F6143' }}><CheckCircle2 {...ic(20, { color: C.ok })} />Approved. Four ships turn back before the line.</span>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(9), marginTop: u(18) }}>
        {ACTIONS.map(({ label, Icon }) => (
          <span key={label} style={{ display: 'flex', alignItems: 'center', gap: u(8), padding: `${u(13)} ${u(12)}`, borderRadius: u(12), background: 'linear-gradient(180deg, #FBEDE7, #F7E0D8)', boxShadow: C.shadowSm, fontSize: u(14.5), fontWeight: 800, whiteSpace: 'nowrap' }}>
            <Icon {...ic(18, { color: C.red })} />{label}
          </span>
        ))}
      </div>
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: u(8), marginTop: u(16), padding: `${u(14)} 0`, borderRadius: u(12), background: C.redBtn, color: C.cream, fontSize: u(16), fontWeight: 700 }}><Send {...ic(17)} />Send the answer</span>
    </div>
  );
}

function Unit({ x, y, color, faded }: { x: number; y: number; color: string; faded?: boolean }) {
  return <span style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', width: u(34), height: u(34), borderRadius: '50%', display: 'grid', placeItems: 'center', background: color, color: '#fff', border: `${u(2.5)} solid #fff`, opacity: faded ? 0.4 : 1, boxShadow: '0 3px 8px rgba(0,0,0,0.3)' }}><Ship {...ic(18)} /></span>;
}

function MapResult({ style }: { style: CSSProperties }) {
  return (
    <div style={{ ...CARD, padding: u(8), ...style }}>
      <div style={{ position: 'relative', borderRadius: u(14), overflow: 'hidden' }}>
        <img src={MAP_SVG} alt="" style={{ display: 'block', width: '100%' }} />
        <svg viewBox="0 0 440 190" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}><path d="M300 98 Q 345 88 376 52" fill="none" stroke={PRESIDIUM} strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" /></svg>
        <Unit x={66} y={53} color={PRESIDIUM} faded /><Unit x={88} y={21} color={PRESIDIUM} /><Unit x={57} y={72} color={EXCOMM} />
      </div>
      <b style={{ display: 'flex', alignItems: 'center', gap: u(7), padding: `${u(10)} ${u(8)} ${u(5)}`, fontSize: u(16), fontWeight: 800 }}><Ship {...ic(18, { color: C.red })} />Four ships turn back</b>
    </div>
  );
}

function ResourceResult({ style }: { style: CSSProperties }) {
  return (
    <div style={{ ...CARD, padding: `${u(14)} ${u(20)}`, ...style }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: u(8), fontSize: u(14.5), fontWeight: 800 }}><Disc src={PRESIDIUM_LOGO} size={26} />Naval vessels</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: u(10), marginTop: u(4) }}>
        <s style={{ fontSize: u(28), fontWeight: 800, color: 'rgba(163,65,47,0.45)' }}>18</s><ArrowRight {...ic(20, { color: C.danger })} /><b style={{ fontSize: u(54), lineHeight: 1, fontWeight: 800, letterSpacing: '-0.03em' }}>14</b><TrendingDown {...ic(24, { color: C.danger })} />
      </span>
    </div>
  );
}

function CharacterResult({ style }: { style: CSSProperties }) {
  return (
    <div style={{ ...CARD, display: 'flex', alignItems: 'center', gap: u(14), padding: `${u(14)} ${u(22)} ${u(14)} ${u(14)}`, ...style }}>
      <Disc src={face('guevara')} size={74} ring={C.goldDeep} style={{ filter: 'grayscale(1)' }} />
      <span><b style={{ display: 'block', fontSize: u(19), fontWeight: 800, letterSpacing: '-0.015em', whiteSpace: 'nowrap' }}>Che Guevara</b>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(6), marginTop: u(4), fontSize: u(16), fontWeight: 800, color: C.goldDeep }}><Lock {...ic(17)} />Arrested</span></span>
    </div>
  );
}

function NewsResult({ style }: { style: CSSProperties }) {
  return (
    <div style={{ ...CARD, overflow: 'hidden', ...style }}>
      <img src={NEWS_BANNER} alt="" style={{ display: 'block', width: '100%', height: u(140), objectFit: 'cover' }} />
      <div style={{ padding: `${u(12)} ${u(18)} ${u(18)}` }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(7), fontSize: u(14), fontWeight: 800, color: C.red }}><Newspaper {...ic(17)} />Newsflash</span>
        <b style={{ display: 'block', marginTop: u(5), fontSize: u(20), lineHeight: 1.18, fontWeight: 800, letterSpacing: '-0.02em' }}>Soviet Ships Turn Back From Cuba</b>
      </div>
    </div>
  );
}

export default function ActOnReply() {
  return (
    <section className={styles.act} aria-labelledby="crisis-act">
      <div className={styles.wrap}>
        <h2 id="crisis-act" className={styles.actTitle}>Act Straight From the Reply</h2>
        <p className={styles.actLine}>Move a ship, change a border, take resources, arrest someone and break the news, all without leaving the directive.</p>
        <div className={styles.onWide}>
          <Mini w={1240} max={1392}>
            <div style={{ position: 'relative', height: u(600) }}>
              <MapResult style={{ left: u(0), top: u(50), width: u(410), transform: 'rotate(-3deg)' }} />
              <ResourceResult style={{ left: u(110), top: u(370), width: u(290), transform: 'rotate(2.5deg)' }} />
              <NewsResult style={{ right: u(2), top: u(40), width: u(382), transform: 'rotate(3deg)' }} />
              <CharacterResult style={{ right: u(80), top: u(390), transform: 'rotate(-2.5deg)' }} />
              <Reply style={{ left: u(400), top: u(80), width: u(440) }} />
            </div>
          </Mini>
        </div>
        <div className={styles.onPhone}>
          <Mini w={440} max={560}>
            <div style={{ position: 'relative', height: u(1030) }}>
              <MapResult style={{ left: u(6), top: u(452), width: u(400), transform: 'rotate(-2.5deg)' }} />
              <NewsResult style={{ right: u(4), top: u(672), width: u(330), transform: 'rotate(2.5deg)' }} />
              <ResourceResult style={{ left: u(4), top: u(912), transform: 'rotate(-3deg)' }} />
              <Reply style={{ left: u(8), right: u(8), top: u(44) }} />
            </div>
          </Mini>
        </div>
      </div>
    </section>
  );
}
