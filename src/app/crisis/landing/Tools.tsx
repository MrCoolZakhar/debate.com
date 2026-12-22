// /crisis, right under the hero (reworked by Peter, 22 Dec 2026): the four apps a crisis is run on today, drawn like the real
// ones (a sheet, a map, a form, a group chat) with their own icons, tucked behind the one browser tab that does all of it.
// Two arrangements of the same pieces, one for wide screens and one for phones. aria-hidden drawings beside a real heading and list.

/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from 'react';
import { Check, ChevronDown, Menu, MoveRight, Plus, Search, Send, Smile, Star, X } from 'lucide-react';
import { Mini } from './Minis';
import { u } from './CommandRedraw';
import { C, CRISIS_EMBLEM } from './demo';
import { FormsIcon, MapsIcon, SheetsIcon, WhatsAppIcon } from './AppIcons';
import styles from './landing.module.css';

const ic = (n = 16, extra?: CSSProperties) => ({ size: 24, strokeWidth: 1.7, style: { width: u(n), height: u(n), flex: 'none', ...extra } as CSSProperties });
const px = (n: number): CSSProperties => ({ width: u(n), height: u(n), flex: 'none', display: 'block' });
const APP_FONT = 'Roboto, Arial, sans-serif';
const SHADOW = `0 0 0 ${u(1)} rgba(28,20,16,0.09), 0 ${u(26)} ${u(48)} ${u(-14)} rgba(60,20,14,0.42)`;
const row: CSSProperties = { display: 'flex', alignItems: 'center' };

/** One app window with its icon hanging over the corner. */
function App({ icon, side = 'left', style, children }: { icon: ReactNode; side?: 'left' | 'right'; style: CSSProperties; children: ReactNode }) {
  return (
    <div style={{ position: 'absolute', ...style }}>
      <div style={{ background: '#fff', borderRadius: u(12), overflow: 'hidden', boxShadow: SHADOW, fontFamily: APP_FONT, color: '#202124' }}>{children}</div>
      <span style={{ position: 'absolute', top: u(-30), [side]: u(-16), filter: 'drop-shadow(0 6px 10px rgba(28,20,16,0.28))' }}>{icon}</span>
    </div>
  );
}

const SHEET = [['Cabinet', 'Ships', 'Planes', 'Support'], ['ExComm', '229', '1,290', '50'], ['Presidium', '18', '?', '72'], ['ExComm', '233 (ask Sam)', '', ''], ['Presidium', '14 or 18??', '', '#REF!'], ['', '', '', '']];

function Sheet() {
  const cell: CSSProperties = { padding: `${u(5)} ${u(6)}`, borderRight: `${u(1)} solid #E1E3E6`, borderBottom: `${u(1)} solid #E1E3E6`, whiteSpace: 'nowrap', minHeight: u(25) };
  const head: CSSProperties = { ...cell, background: '#F8F9FA', color: '#5F6368', textAlign: 'center', fontSize: u(10.5) };
  return (
    <>
      <div style={{ padding: `${u(10)} ${u(12)} ${u(6)} ${u(52)}` }}>
        <span style={{ ...row, gap: u(6), fontSize: u(15) }}>Resources FINAL v3 (do not edit)<Star {...ic(13, { color: '#5F6368' })} /></span>
        <span style={{ ...row, gap: u(10), marginTop: u(4), fontSize: u(11), color: '#444746' }}>{['File', 'Edit', 'View', 'Insert', 'Format', 'Data', 'Tools'].map((m) => <span key={m}>{m}</span>)}</span>
      </div>
      <div style={{ ...row, gap: u(10), margin: `0 ${u(8)} ${u(6)}`, padding: `${u(5)} ${u(12)}`, borderRadius: u(20), background: '#EDF2FA', fontSize: u(11), color: '#444746' }}>
        <span>100%</span><ChevronDown {...ic(11)} /><span>Arial</span><span>10</span><b>B</b><i>I</i><s>S</s><span style={{ borderBottom: `${u(2)} solid #202124`, lineHeight: 1 }}>A</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `${u(30)} 1.1fr 1.35fr 1fr 1fr`, fontSize: u(12), borderTop: `${u(1)} solid #E1E3E6` }}>
        {['', 'A', 'B', 'C', 'D'].map((c) => <span key={`h${c}`} style={head}>{c}</span>)}
        {SHEET.map((r, i) => [
          <span key={`n${i}`} style={head}>{i + 1}</span>,
          ...r.map((c, j) => <span key={`${i}-${j}`} style={{ ...cell, fontWeight: i === 0 ? 700 : 400, color: c === '#REF!' ? '#D93025' : undefined,
            background: i === 4 && j === 1 ? '#FFF2CC' : undefined, boxShadow: i === 3 && j === 1 ? `inset 0 0 0 ${u(2)} #1A73E8` : undefined }}>{c}</span>),
        ])}
      </div>
      <div style={{ ...row, gap: u(4), padding: `0 ${u(10)}`, background: '#F8F9FA', fontSize: u(11), color: '#444746' }}>
        <Plus {...ic(13)} /><Menu {...ic(12, { margin: `0 ${u(6)}` })} />
        <b style={{ padding: `${u(7)} ${u(10)}`, background: '#E1E9F7', color: '#188038' }}>Ships</b><span style={{ padding: `${u(7)} ${u(10)}` }}>Ships (old)</span>
      </div>
    </>
  );
}

function Pin({ x, y }: { x: number; y: number }) {
  return (
    <svg viewBox="0 0 24 34" style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: u(20), height: u(28), transform: 'translate(-50%, -100%)', filter: 'drop-shadow(0 2px 2px rgba(0,0,0,0.3))' }}>
      <path d="M12 1C5.900 1 1 5.800 1 11.800 1 19.500 9.700 24 12 33c2.300-9 11-13.500 11-21.200C23 5.800 18.100 1 12 1Z" fill="#EA4335" stroke="#B31412" strokeWidth="0.8" /><circle cx="12" cy="11.800" r="4" fill="#B31412" />
    </svg>
  );
}

function MapWindow() {
  return (
    <div style={{ position: 'relative', height: u(262), overflow: 'hidden', background: '#90DAEE' }}>
      <img src="/crisis/landing-cuba.svg" alt="" style={{ position: 'absolute', left: 0, top: 0, width: '144%', height: '100%', maxWidth: 'none', objectFit: 'cover' }} />
      <span style={{ position: 'absolute', left: '53%', top: '63%', fontSize: u(15), fontWeight: 500, color: '#3C4043', textShadow: '0 0 3px #fff, 0 0 3px #fff' }}>Cuba</span>
      <span style={{ position: 'absolute', left: '64%', top: '30%', fontSize: u(11), fontStyle: 'italic', color: '#2C7A97' }}>Atlantic Ocean</span>
      <Pin x={33} y={55} /><Pin x={62} y={57} /><Pin x={80} y={76} /><Pin x={44} y={36} />
      <span style={{ ...row, position: 'absolute', left: u(12), right: u(70), top: u(12), gap: u(10), padding: `${u(10)} ${u(14)}`, borderRadius: u(24), background: '#fff', boxShadow: '0 2px 4px rgba(0,0,0,0.2)', fontSize: u(13.5), color: '#3C4043' }}>
        <span style={{ flex: 1, whiteSpace: 'nowrap' }}>where are the ships now</span><Search {...ic(16, { color: '#5F6368' })} /><X {...ic(16, { color: '#5F6368' })} />
      </span>
      <span style={{ position: 'absolute', right: u(12), bottom: u(24), display: 'grid', borderRadius: u(8), background: '#fff', boxShadow: '0 1px 4px rgba(0,0,0,0.3)', fontSize: u(20), lineHeight: 1, color: '#5F6368', textAlign: 'center' }}>
        <span style={{ padding: `${u(6)} ${u(10)}`, borderBottom: `${u(1)} solid #E1E3E6` }}>+</span><span style={{ padding: `${u(6)} ${u(10)}` }}>−</span>
      </span>
      <span style={{ position: 'absolute', right: 0, bottom: 0, padding: `${u(2)} ${u(8)}`, background: 'rgba(255,255,255,0.75)', fontSize: u(9.5), color: '#3C4043' }}>100 km</span>
    </div>
  );
}

function Form() {
  const card: CSSProperties = { background: '#fff', borderRadius: u(8), border: `${u(1)} solid #DADCE0`, padding: `${u(12)} ${u(16)}` };
  return (
    <div style={{ padding: u(14), background: '#F0EBF8', display: 'grid', gap: u(9) }}>
      <div style={{ ...card, borderTop: `${u(8)} solid #673AB7` }}>
        <span style={{ display: 'block', fontSize: u(21) }}>Directive Submission</span>
        <span style={{ display: 'block', marginTop: u(4), fontSize: u(11), color: '#D93025' }}>* Indicates required question</span>
      </div>
      <div style={card}>
        <span style={{ fontSize: u(13) }}>Your character <span style={{ color: '#D93025' }}>*</span></span>
        <span style={{ display: 'block', width: '55%', marginTop: u(10), paddingBottom: u(4), borderBottom: `${u(1)} solid #BDC1C6`, fontSize: u(12), color: '#70757A' }}>Your answer</span>
      </div>
      <div style={card}>
        <span style={{ fontSize: u(13) }}>Personal or joint? <span style={{ color: '#D93025' }}>*</span></span>
        {['Personal', 'Joint'].map((o, i) => (
          <span key={o} style={{ ...row, gap: u(9), marginTop: u(8), fontSize: u(12) }}>
            <i style={{ ...px(14), borderRadius: '50%', border: `${u(2)} solid ${i ? '#5F6368' : '#673AB7'}`, boxShadow: i ? undefined : `inset 0 0 0 ${u(2)} #fff, inset 0 0 0 ${u(8)} #673AB7` }} />{o}
          </span>
        ))}
      </div>
      <span style={{ justifySelf: 'start', padding: `${u(7)} ${u(18)}`, borderRadius: u(4), background: '#673AB7', color: '#fff', fontSize: u(12.5), fontWeight: 500 }}>Submit</span>
    </div>
  );
}

function Chat() {
  const msgs: Array<{ who?: string; tint?: string; text: string; at: string }> = [
    { who: 'Sam', tint: '#C4532D', text: 'did anyone answer directive 12??', at: '14:02' },
    { who: 'Lena', tint: '#1F7AEC', text: 'which sheet has the ships', at: '14:03' },
    { text: 'update goes out in 5, hold the map', at: '14:03' },
    { who: 'Sam', tint: '#C4532D', text: 'wait who is moving the submarine', at: '14:04' },
  ];
  return (
    <>
      <div style={{ ...row, gap: u(10), padding: `${u(9)} ${u(14)} ${u(9)} ${u(20)}`, background: '#F0F2F5' }}>
        <span style={{ ...px(34), borderRadius: '50%', background: '#DFE5E7', display: 'grid', placeItems: 'center', fontSize: u(16) }}><img src={CRISIS_EMBLEM} alt="" style={px(34)} /></span>
        <span><span style={{ display: 'block', fontSize: u(14.5) }}>JCC Backroom</span><span style={{ display: 'block', fontSize: u(11), color: '#667781' }}>Lena, Sam, Tomás, You</span></span>
        <b style={{ marginLeft: 'auto', marginRight: u(40), padding: `${u(2)} ${u(7)}`, borderRadius: u(12), background: '#25D366', color: '#fff', fontSize: u(11) }}>47</b>
      </div>
      <div style={{ padding: `${u(12)} ${u(14)}`, background: '#EFEAE2', display: 'flex', flexDirection: 'column', gap: u(5) }}>
        {msgs.map((m) => (
          <span key={m.text} style={{ alignSelf: m.who ? 'flex-start' : 'flex-end', padding: `${u(5)} ${u(9)}`, borderRadius: u(8), background: m.who ? '#fff' : '#D9FDD3', fontSize: u(12.5), lineHeight: 1.35, boxShadow: '0 1px 1px rgba(11,20,26,0.13)' }}>
            {m.who && <span style={{ display: 'block', fontSize: u(11), fontWeight: 600, color: m.tint }}>{m.who}</span>}
            {m.text}<span style={{ marginLeft: u(8), fontSize: u(9.5), color: '#667781' }}>{m.at}{!m.who && <span style={{ color: '#53BDEB' }}> ✓✓</span>}</span>
          </span>
        ))}
      </div>
      <div style={{ ...row, gap: u(10), padding: `${u(8)} ${u(12)}`, background: '#F0F2F5', color: '#54656F' }}>
        <Smile {...ic(18)} /><span style={{ flex: 1, padding: `${u(7)} ${u(12)}`, borderRadius: u(8), background: '#fff', fontSize: u(12), color: '#667781' }}>Type a message</span><Send {...ic(17)} />
      </div>
    </>
  );
}

const ROWS = [
  { what: 'Every cabinet’s resources', was: 'Google Sheets', Icon: SheetsIcon },
  { what: 'The map, troops and fog of war', was: 'Google Maps', Icon: MapsIcon },
  { what: 'Directives and their answers', was: 'Google Forms', Icon: FormsIcon },
  { what: 'Chat, crisis news and meetings', was: 'WhatsApp', Icon: WhatsAppIcon },
];

function OneTab({ style }: { style: CSSProperties }) {
  return (
    <div style={{ position: 'absolute', borderRadius: u(18), overflow: 'hidden', background: '#fff', boxShadow: `0 0 0 ${u(1)} rgba(58,14,15,0.4), 0 ${u(50)} ${u(90)} ${u(-20)} rgba(110,26,26,0.7), 0 ${u(10)} ${u(24)} rgba(58,14,15,0.25)`, ...style }}>
      <div style={{ ...row, gap: u(7), padding: `${u(9)} ${u(14)} 0`, background: C.redGrad }}>
        {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => <i key={c} style={{ ...px(11), borderRadius: '50%', background: c }} />)}
        <span style={{ ...row, gap: u(8), marginLeft: u(10), padding: `${u(10)} ${u(14)}`, borderRadius: `${u(11)} ${u(11)} 0 0`, background: '#fff', fontSize: u(13.5), fontWeight: 700, whiteSpace: 'nowrap' }}>
          <img src={CRISIS_EMBLEM} alt="" style={px(18)} />Gavelling Crisis<X {...ic(13, { color: C.muted, marginLeft: u(18) })} />
        </span>
        <Plus {...ic(17, { color: C.cream, marginLeft: u(4) })} />
      </div>
      <div style={{ margin: `${u(10)} ${u(14)} 0`, padding: `${u(8)} ${u(16)}`, borderRadius: u(20), background: '#F4EEE8', fontSize: u(13), color: C.inkSoft }}>gavelling.com/crisis</div>
      <div style={{ padding: `${u(12)} ${u(26)} ${u(20)}` }}>
        {ROWS.map(({ what, was, Icon }, i) => (
          <div key={was} style={{ ...row, gap: u(14), padding: `${u(16)} 0`, borderTop: i ? `${u(1)} solid ${C.hair}` : undefined }}>
            <Icon style={{ ...px(38), opacity: 0.95 }} />
            <MoveRight {...ic(20, { color: C.red })} />
            <b style={{ flex: 1, fontSize: u(18), lineHeight: 1.2, fontWeight: 800, letterSpacing: '-0.015em' }}>{what}</b>
            <span style={{ ...px(26), borderRadius: '50%', background: C.ok, color: '#fff', display: 'grid', placeItems: 'center' }}><Check {...ic(16, { strokeWidth: 2.4 })} /></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Apps({ at }: { at: Record<'sheet' | 'map' | 'form' | 'chat', CSSProperties> }) {
  return (
    <>
      <App icon={<SheetsIcon style={px(66)} />} style={at.sheet}><Sheet /></App>
      <App icon={<MapsIcon style={px(66)} />} side="right" style={at.map}><MapWindow /></App>
      <App icon={<FormsIcon style={px(66)} />} style={at.form}><Form /></App>
      <App icon={<WhatsAppIcon style={px(58)} />} side="right" style={at.chat}><Chat /></App>
    </>
  );
}

export default function Tools() {
  return (
    <section className={`${styles.wrap} ${styles.toolsSection}`} aria-labelledby="crisis-tools">
      <div className={`${styles.sectionHead} ${styles.sectionHeadBig}`}>
        <h2 id="crisis-tools" className={`${styles.h2} ${styles.h2Big}`}>One Tab for All Crisis</h2>
      </div>
      <div className={styles.onWide}>
        <Mini w={1260} max={1392}>
          <div style={{ position: 'relative', height: u(690) }}>
            <Apps at={{
              sheet: { left: u(24), top: u(44), width: u(420), transform: 'rotate(-3deg)' },
              map: { right: u(24), top: u(38), width: u(420), transform: 'rotate(3deg)' },
              form: { left: u(56), top: u(346), width: u(370), transform: 'rotate(2.5deg)' },
              chat: { right: u(30), top: u(372), width: u(385), transform: 'rotate(-2.5deg)' },
            }} />
            <OneTab style={{ left: u(412), top: u(110), width: u(440) }} />
          </div>
        </Mini>
      </div>
      <div className={styles.onPhone}>
        <Mini w={660} max={660}>
          <div style={{ position: 'relative', height: u(560) }}>
            <Apps at={{
              sheet: { left: u(18), top: u(34), width: u(400), transform: 'rotate(-3deg)' },
              map: { right: u(14), top: u(150), width: u(340), transform: 'rotate(3deg)' },
              form: { left: u(26), top: u(300), width: u(330), transform: 'rotate(2deg)' },
              chat: { right: u(16), top: u(380), width: u(350), transform: 'rotate(-2deg)' },
            }} />
          </div>
        </Mini>
        <Mini w={440} max={600}>
          <div style={{ position: 'relative', height: u(410) }}><OneTab style={{ left: u(8), right: u(8), top: 0 }} /></div>
        </Mini>
      </div>
      <ul className="sr-only">
        {ROWS.map((r) => <li key={r.was}>{r.what}, instead of {r.was}</li>)}
      </ul>
    </section>
  );
}
