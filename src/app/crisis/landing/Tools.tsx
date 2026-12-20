// /crisis, right under the hero (owner, 15 Dec 2026): how a crisis is run today, across a spreadsheet, a map app, a form and a
// group chat, drawn as a pile of tilted app windows each stamped REPLACED, and the one Gavelling Crisis card that does all of it.
// The app names are only named (no logos); every window is a plain drawing. aria-hidden drawing beside a real heading and list.

import type { CSSProperties, ReactNode } from 'react';
import { ArrowRight, Check, ClipboardList, Landmark, Map as MapIcon, MessagesSquare, Mic } from 'lucide-react';
import { crisisDisplay } from '../displayFont';
import { Mini } from './Minis';
import { u } from './CommandRedraw';
import { C, CRISIS_EMBLEM } from './demo';
import styles from './landing.module.css';

const ic = (n = 16, extra?: CSSProperties) => ({ size: 24, strokeWidth: 1.6, style: { width: u(n), height: u(n), flex: 'none', ...extra } as CSSProperties });
const SHADOW = `0 0 0 ${u(1)} rgba(28,20,16,0.1), 0 ${u(24)} ${u(46)} ${u(-12)} rgba(110,26,26,0.4)`;

function Win({ title, app, tint, style, children }: { title: string; app: string; tint: string; style: CSSProperties; children: ReactNode }) {
  return (
    <div style={{ position: 'absolute', background: '#fff', borderRadius: u(12), boxShadow: SHADOW, overflow: 'hidden', ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: u(6), padding: `${u(7)} ${u(10)}`, background: '#F3F1EC', borderBottom: `${u(1)} solid rgba(28,20,16,0.08)` }}>
        {['#E2655B', '#E9B949', '#67B26B'].map((c) => <i key={c} style={{ width: u(8), height: u(8), borderRadius: '50%', background: c, display: 'block' }} />)}
        <span style={{ marginLeft: u(6), fontSize: u(11.5), fontWeight: 700, color: '#5B544B', whiteSpace: 'nowrap' }}>{title}</span>
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: u(10.5), fontWeight: 800, color: tint, whiteSpace: 'nowrap' }}>{app}</span>
      </div>
      <div style={{ position: 'relative' }}>{children}</div>
    </div>
  );
}

function Stamp({ style }: { style?: CSSProperties }) {
  return (
    <span className={crisisDisplay.className} style={{ position: 'absolute', zIndex: 3, fontSize: u(17), letterSpacing: '0.12em', padding: `${u(3)} ${u(9)} ${u(2)}`,
      borderRadius: u(6), border: `${u(2.5)} solid ${C.danger}`, color: C.danger, background: 'rgba(255,255,255,0.9)', lineHeight: 1.1, ...style }}>REPLACED</span>
  );
}

function Sheet() {
  const rows = [['Cabinet', 'Ships', 'Planes', 'Support'], ['ExComm', '229', '1,290', '50'], ['Presidium', '18', '?', '72'], ['ExComm', '233 (ask Sam)', '', ''], ['', '', '', '']];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `${u(26)} repeat(4, 1fr)`, fontSize: u(11), color: '#3A342D' }}>
      {rows.map((r, i) => [
        <span key={`n${i}`} style={{ padding: `${u(5)} ${u(4)}`, background: '#F3F1EC', borderRight: `${u(1)} solid #E4E0D7`, borderBottom: `${u(1)} solid #E4E0D7`, textAlign: 'center', color: '#8A8275' }}>{i + 1}</span>,
        ...r.map((c, j) => <span key={`${i}-${j}`} style={{ padding: `${u(5)} ${u(6)}`, borderRight: `${u(1)} solid #E4E0D7`, borderBottom: `${u(1)} solid #E4E0D7`, fontWeight: i === 0 ? 800 : 500,
          background: i === 3 && j === 1 ? '#FFF2B8' : '#fff', whiteSpace: 'nowrap' }}>{c}</span>),
      ])}
    </div>
  );
}

function MapApp() {
  return (
    <div style={{ height: u(150), background: 'linear-gradient(180deg, #E8EEE6, #DCE6DE)', position: 'relative', overflow: 'hidden' }}>
      <svg viewBox="0 0 300 150" preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <path d="M0 40 C 60 30, 90 60, 150 50 S 260 30, 300 45 L300 0 L0 0 Z" fill="#F2EEE3" />
        <path d="M40 110 C 80 96, 120 100, 170 104 C 200 106, 220 98, 250 100 L 250 108 C 220 108, 200 116, 170 114 C 120 110, 80 108, 40 118 Z" fill="#F2EEE3" />
        <path d="M0 80 L300 70 M120 0 L140 150 M220 0 L200 150" stroke="#fff" strokeWidth="3" />
      </svg>
      {[[34, 46], [62, 72], [80, 40]].map(([x, y]) => (
        <span key={x} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: u(16), height: u(16), borderRadius: '50% 50% 50% 0', transform: 'rotate(-45deg)', background: '#D9443A', boxShadow: '0 2px 4px rgba(0,0,0,0.25)' }} />
      ))}
      <span style={{ position: 'absolute', left: u(8), bottom: u(8), padding: `${u(4)} ${u(8)}`, borderRadius: u(8), background: '#fff', fontSize: u(10.5), fontWeight: 700, color: '#5B544B', boxShadow: '0 1px 3px rgba(0,0,0,0.15)' }}>Where are the ships now?</span>
    </div>
  );
}

function Form() {
  return (
    <div style={{ padding: u(12), background: '#F4F1FA' }}>
      <div style={{ background: '#fff', borderRadius: u(8), borderTop: `${u(5)} solid #7A5CC0`, padding: u(10) }}>
        <b style={{ display: 'block', fontSize: u(14) }}>Directive submission</b>
        {['Your character', 'Directive text', 'Personal or joint?'].map((l) => (
          <span key={l} style={{ display: 'block', marginTop: u(8) }}>
            <span style={{ display: 'block', fontSize: u(10.5), fontWeight: 700, color: '#5B544B' }}>{l}</span>
            <i style={{ display: 'block', height: u(1.5), marginTop: u(8), background: '#D9D3E6' }} />
          </span>
        ))}
      </div>
    </div>
  );
}

function Chat() {
  const msgs: Array<[string, boolean]> = [['did anyone answer directive 12??', false], ['which sheet has the ships', false], ['update goes out in 5, hold the map', true], ['wait who is moving the submarine', false]];
  return (
    <div style={{ padding: u(10), background: '#ECE5DA', display: 'flex', flexDirection: 'column', gap: u(6) }}>
      {msgs.map(([t, me]) => (
        <span key={t} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '80%', padding: `${u(6)} ${u(9)}`, borderRadius: u(9), background: me ? '#D9F2C7' : '#fff',
          fontSize: u(11.5), lineHeight: 1.3, color: '#2C2620', boxShadow: '0 1px 1px rgba(0,0,0,0.08)' }}>{t}</span>
      ))}
    </div>
  );
}

export const TOOL_ROWS: Array<{ icon: ReactNode; what: string; was: string }> = [
  { icon: <Mic {...ic(17)} />, what: 'The front room', was: 'Gavelling, as today' },
  { icon: <Landmark {...ic(17)} />, what: 'The backroom and every resource', was: 'instead of Google Sheets' },
  { icon: <MapIcon {...ic(17)} />, what: 'The map, troops and fog of war', was: 'instead of Google Maps or a printed map' },
  { icon: <ClipboardList {...ic(17)} />, what: 'Directives and their answers', was: 'instead of Google Forms or Discord' },
  { icon: <MessagesSquare {...ic(17)} />, what: 'Chat, crisis updates and meetings', was: 'instead of a WhatsApp group' },
];

export default function Tools() {
  return (
    <section className={`${styles.wrap} ${styles.toolsSection}`} aria-labelledby="crisis-tools">
      <div className={styles.sectionHead}>
        <h2 id="crisis-tools" className={`${styles.h2} ${styles.h2Big}`}>Four Apps Today. One Tab on Gavelling.</h2>
      </div>
      <Mini w={1160} max={1240}>
        <div style={{ position: 'relative', height: u(500) }}>
          <Win title="Resources (do not edit!!)" app="Google Sheets" tint="#1E8E3E" style={{ left: u(0), top: u(10), width: u(360), transform: 'rotate(-4deg)' }}>
            <Sheet /><Stamp style={{ right: u(14), bottom: u(-6), transform: 'rotate(-8deg)' }} />
          </Win>
          <Win title="Crisis map" app="Google Maps" tint="#1A73E8" style={{ left: u(300), top: u(40), width: u(300), transform: 'rotate(3deg)' }}>
            <MapApp /><Stamp style={{ left: u(16), top: u(14), transform: 'rotate(6deg)' }} />
          </Win>
          <Win title="Directives (responses)" app="Google Forms" tint="#7A5CC0" style={{ left: u(40), top: u(236), width: u(300), transform: 'rotate(2.5deg)' }}>
            <Form /><Stamp style={{ right: u(18), top: u(40), transform: 'rotate(-6deg)' }} />
          </Win>
          <Win title="JCC Backroom" app="WhatsApp" tint="#1FA855" style={{ left: u(330), top: u(240), width: u(300), transform: 'rotate(-2.5deg)' }}>
            <Chat /><Stamp style={{ left: u(20), bottom: u(10), transform: 'rotate(5deg)' }} />
          </Win>

          <span style={{ position: 'absolute', left: u(652), top: u(214), width: u(64), height: u(64), borderRadius: '50%', background: C.redGrad, color: C.cream, display: 'grid', placeItems: 'center',
            boxShadow: `0 ${u(14)} ${u(30)} ${u(-6)} rgba(142,36,36,0.6)` }}><ArrowRight {...ic(30)} /></span>

          <div style={{ position: 'absolute', left: u(740), top: u(30), width: u(420), background: '#fff', borderRadius: u(24), boxShadow: `0 0 0 ${u(2)} ${C.red}, ${SHADOW}`, padding: `${u(30)} ${u(22)} ${u(20)}` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={CRISIS_EMBLEM} alt="" style={{ position: 'absolute', top: u(-30), left: u(22), width: u(60), height: u(60) }} />
            <b style={{ display: 'block', marginTop: u(10), fontSize: u(22), fontWeight: 800, letterSpacing: '-0.02em' }}>Gavelling Crisis</b>
            <span style={{ display: 'block', fontSize: u(13.5), color: C.muted, fontWeight: 600 }}>One tab for everyone in the crisis</span>
            {TOOL_ROWS.map((r) => (
              <div key={r.what} style={{ display: 'flex', alignItems: 'center', gap: u(12), marginTop: u(12), padding: `${u(10)} ${u(12)}`, borderRadius: u(14), background: C.well }}>
                <span style={{ color: C.red, lineHeight: 0 }}>{r.icon}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: u(15), fontWeight: 800 }}>{r.what}</b>
                  <span style={{ display: 'block', fontSize: u(12), color: C.muted, fontWeight: 600 }}>{r.was}</span>
                </span>
                <span style={{ width: u(24), height: u(24), borderRadius: '50%', background: C.ok, color: '#fff', display: 'grid', placeItems: 'center', flex: 'none' }}><Check {...ic(14)} /></span>
              </div>
            ))}
          </div>
        </div>
      </Mini>
      <ul className="sr-only">
        {TOOL_ROWS.map((r) => <li key={r.what}>{r.what}, {r.was}</li>)}
      </ul>
    </section>
  );
}
