// Small redraws of real Gavelling Crisis screens for How It Works and the role cards: Manage's committee card, the set-up flow,
// Staff and Access, a directive with its reply, the Export page, Command's status strip, the backroom reply, the chair's room
// card and the delegate home. Demo names and pictures; aria-hidden, the text beside each says what it shows. Server components.

/* eslint-disable @next/next/no-img-element */
import type { CSSProperties, ReactNode } from 'react';
import {
  ArrowRight, Check, CheckCircle2, Clock, FileSpreadsheet, Hourglass, Map as MapIcon, MoveRight, Newspaper, Plane, Plus, RefreshCw,
  Send, Ship, ShieldAlert, ThumbsUp, TrendingDown, Users,
} from 'lucide-react';
import { crisisDisplay } from '../displayFont';
import styles from './landing.module.css';
import { u, Disc } from './CommandRedraw';
import { C, CRISIS_EMBLEM, EXCOMM, EXCOMM_LOGO, PRESIDIUM, PRESIDIUM_LOGO, face } from './demo';

const ic = (n = 16, extra?: CSSProperties) => ({ size: 24, strokeWidth: 1.5, style: { width: u(n), height: u(n), flex: 'none', ...extra } as CSSProperties });
const CARD: CSSProperties = { background: C.card, borderRadius: u(20), boxShadow: C.shadow, minWidth: 0 };

/** A redraw at most `w` px wide that scales down with its column. */
export function Mini({ w, max, children }: { w: number; max?: number; children: ReactNode }) {
  return (
    <div className={styles.miniBox} style={{ maxWidth: max ?? w }} aria-hidden="true">
      <div className={styles.miniCanvas} style={{ '--w': w } as CSSProperties}>{children}</div>
    </div>
  );
}

function Btn({ children, tone = 'green', icon }: { children: ReactNode; tone?: 'green' | 'red' | 'ghost'; icon?: ReactNode }) {
  const bg = tone === 'green' ? C.greenBtn : tone === 'red' ? C.redBtn : C.card;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: u(6), padding: `${u(8)} ${u(14)}`, borderRadius: u(11), background: bg,
      color: tone === 'ghost' ? C.forest : '#fff', boxShadow: tone === 'ghost' ? `inset 0 0 0 ${u(1)} ${C.hair}` : C.shadowSm, fontSize: u(13.5), fontWeight: 700, whiteSpace: 'nowrap' }}>
      {icon}{children}
    </span>
  );
}

function Initials({ name, color = C.forest, size = 36 }: { name: string; color?: string; size?: number }) {
  const ini = name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('');
  return (
    <span style={{ width: u(size), height: u(size), borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', color: '#FFF4E6', fontWeight: 800,
      fontSize: u(size * 0.36), background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 68%, #000))`, boxShadow: '0 3px 9px rgba(27,56,40,0.15)' }}>{ini}</span>
  );
}

// ─────────── How It Works ───────────

/** 1. Manage > Committees: a committee of the type Crisis, with "Set up the crisis". */
export function MiniCommittee() {
  return (
    <Mini w={500}>
      <div style={{ ...CARD, position: 'relative', marginTop: u(26), padding: `${u(46)} ${u(22)} ${u(20)}`, textAlign: 'center' }}>
        <img src={CRISIS_EMBLEM} alt="" style={{ position: 'absolute', top: u(-30), left: '50%', transform: 'translateX(-50%)', width: u(64), height: u(64), borderRadius: '50%',
          boxShadow: '0 6px 16px rgba(58,14,15,0.3)' }} />
        <b style={{ display: 'block', fontSize: u(24), fontWeight: 800, letterSpacing: '-0.02em' }}>ExComm</b>
        <span style={{ display: 'block', marginTop: u(2), fontSize: u(13.5), color: C.inkSoft }}>Executive Committee of the National Security Council</span>
        <div style={{ display: 'flex', justifyContent: 'center', gap: u(6), marginTop: u(16), flexWrap: 'wrap' }}>
          {['General Assembly', 'Specialised', 'Crisis'].map((t) => (
            <span key={t} style={{ padding: `${u(6)} ${u(12)}`, borderRadius: u(999), fontSize: u(13), fontWeight: 700,
              background: t === 'Crisis' ? C.redBtn : '#fff', color: t === 'Crisis' ? C.cream : C.inkSoft, boxShadow: t === 'Crisis' ? C.shadowSm : `inset 0 0 0 ${u(1)} ${C.hair}` }}>{t}</span>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: u(16), marginTop: u(18), fontSize: u(13.5), color: C.inkSoft, fontWeight: 600 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(6) }}><Users {...ic(15)} /><b style={{ color: C.ink, fontSize: u(18) }}>12</b> seats</span>
          <Btn icon={<ShieldAlert {...ic(15)} />}>Set up the crisis</Btn>
        </div>
      </div>
    </Mini>
  );
}

const STEPS = ['Name and Date', 'Map', 'Characters', 'Resources', 'Team'];

/** 2. The set-up flow: five steps, the Characters step open on ExComm. */
export function MiniSetup() {
  return (
    <Mini w={580}>
      <div style={{ display: 'grid', gridTemplateColumns: `${u(170)} minmax(0, 1fr)`, gap: u(14), alignItems: 'start' }}>
        <div style={{ ...CARD, padding: u(12), display: 'flex', flexDirection: 'column', gap: u(4) }}>
          {STEPS.map((s, i) => (
            <span key={s} style={{ display: 'flex', alignItems: 'center', gap: u(9), padding: `${u(8)} ${u(8)}`, borderRadius: u(11), fontSize: u(13.5), fontWeight: i === 2 ? 800 : 600,
              background: i === 2 ? C.well : 'transparent', color: i > 2 ? C.muted : C.ink }}>
              <span style={{ width: u(22), height: u(22), borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', fontSize: u(11.5), fontWeight: 800,
                background: i < 2 ? C.ok : i === 2 ? C.redGrad : '#fff', color: i <= 2 ? '#fff' : C.muted, boxShadow: i > 2 ? `inset 0 0 0 ${u(1)} ${C.hair}` : undefined }}>
                {i < 2 ? <Check size={24} strokeWidth={2.2} style={{ width: u(13), height: u(13) }} /> : i + 1}
              </span>
              {s}
            </span>
          ))}
        </div>
        <div style={{ ...CARD, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: u(10), padding: `${u(12)} ${u(14)}`, background: 'rgba(61,122,82,0.09)', borderBottom: `${u(2.5)} solid ${EXCOMM}` }}>
            <Disc src={EXCOMM_LOGO} size={32} />
            <b style={{ fontSize: u(17), fontWeight: 800, flex: 1 }}>ExComm</b>
            <Btn tone="ghost" icon={<Plus {...ic(13)} />}>Add character</Btn>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: `${u(14)} ${u(8)}`, padding: `${u(16)} ${u(10)} ${u(16)}` }}>
            {[['John F. Kennedy', 'jfk', 'President'], ['Robert F. Kennedy', 'rfk', 'Attorney General'], ['Robert McNamara', 'mcnamara', 'Secretary of Defense'],
              ['Dean Rusk', 'rusk', 'Secretary of State'], ['McGeorge Bundy', 'bundy', 'National Security Advisor'], ['Adlai Stevenson', 'stevenson', 'Ambassador to the UN']].map(([n, f, t]) => (
              <span key={f} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: u(5) }}>
                <Disc src={face(f)} size={58} />
                <b style={{ fontSize: u(12.5), lineHeight: 1.2 }}>{n}</b>
                <span style={{ fontSize: u(11), lineHeight: 1.25, color: C.inkSoft, marginTop: u(-3) }}>{t}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </Mini>
  );
}

/** 3. Delegates from the allocations, each on a character (Staff and Access). Made-up delegate names. */
export function MiniRoster() {
  const rows: Array<[string, string, string, string, string]> = [
    ['Lena Ortiz', 'mcnamara', 'Robert McNamara', 'Secretary of Defense', EXCOMM],
    ['Tomás Varga', 'gromyko', 'Andrei Gromyko', 'Foreign Minister', PRESIDIUM],
    ['Aisha Rahman', 'stevenson', 'Adlai Stevenson', 'Ambassador to the UN', EXCOMM],
  ];
  return (
    <Mini w={540}>
      <div style={{ ...CARD, padding: u(16) }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: u(8), marginBottom: u(12) }}>
          <Users {...ic(17, { color: C.red })} />
          <b style={{ fontSize: u(16), fontWeight: 800, flex: 1 }}>Delegates</b>
          <Btn tone="ghost" icon={<RefreshCw {...ic(13)} />}>Refresh seats and delegates</Btn>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: u(8) }}>
          {rows.map(([p, f, n, t, col]) => (
            <div key={f} style={{ display: 'grid', gridTemplateColumns: `minmax(0, 1fr) ${u(22)} minmax(0, 1.25fr)`, alignItems: 'center', gap: u(10), padding: `${u(9)} ${u(12)}`,
              borderRadius: u(14), background: C.well }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: u(9), minWidth: 0 }}>
                <Initials name={p} size={34} />
                <span style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: u(13.5), lineHeight: 1.2 }}>{p}</b>
                  <span style={{ display: 'block', fontSize: u(11.5), color: C.inkSoft }}>Delegate</span>
                </span>
              </span>
              <MoveRight {...ic(18, { color: C.red })} />
              <span style={{ display: 'flex', alignItems: 'center', gap: u(9), minWidth: 0 }}>
                <Disc src={face(f)} size={38} ring={col} />
                <span style={{ minWidth: 0 }}>
                  <b style={{ display: 'block', fontSize: u(13.5), lineHeight: 1.2 }}>{n}</b>
                  <span style={{ display: 'block', fontSize: u(11.5), color: C.inkSoft }}>{t}</span>
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </Mini>
  );
}

/** 4. Running it live: a cabinet directive and its answer, the resource change it made, and the crisis update it caused. */
export function MiniLive() {
  return (
    <Mini w={640}>
      <div style={{ position: 'relative', height: u(420) }}>
        <div style={{ position: 'absolute', right: 0, top: 0, width: u(380), padding: `${u(16)} ${u(20)} ${u(18)}`, borderRadius: u(20), background: C.redGrad, color: C.cream,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), 0 24px 50px rgba(58,14,15,0.35)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(10), fontSize: u(12.5), fontWeight: 800, color: C.gold }}>
            <span style={{ padding: `${u(3)} ${u(10)}`, borderRadius: u(999), background: 'rgba(255,244,230,0.14)', color: C.cream }}>TASS</span>October 23
          </span>
          <b style={{ display: 'block', margin: `${u(10)} 0 0`, fontSize: u(22), lineHeight: 1.18, fontWeight: 800, letterSpacing: '-0.015em' }}>Moscow Calls the U.S. Quarantine Piracy</b>
        </div>
        <div style={{ position: 'absolute', left: 0, top: u(118), width: u(370), borderRadius: u(18), background: `color-mix(in srgb, ${EXCOMM} 4%, #fff)`,
          boxShadow: `0 0 0 ${u(2)} ${EXCOMM}, 0 24px 50px rgba(27,56,40,0.22)` }}>
          <Disc src={EXCOMM_LOGO} size={50} style={{ position: 'absolute', top: u(-24), left: u(16) }} />
          <Disc src={face('jfk')} size={38} style={{ position: 'absolute', top: u(-18), right: u(16) }} />
          <span className={crisisDisplay.className} style={{ position: 'absolute', top: u(-11), left: u(76), transform: 'rotate(-8deg)', fontSize: u(11), letterSpacing: '0.1em',
            padding: `${u(2)} ${u(6)} ${u(1)}`, borderRadius: u(5), border: `${u(2)} solid ${C.danger}`, color: C.danger, background: '#fff', lineHeight: 1.1 }}>CABINET</span>
          <div style={{ padding: `${u(32)} ${u(18)} ${u(16)}`, display: 'flex', flexDirection: 'column', gap: u(6) }}>
            <b style={{ fontSize: u(13.5), fontWeight: 800, color: EXCOMM }}>ExComm</b>
            <b style={{ fontSize: u(19), lineHeight: 1.22, fontWeight: 800, letterSpacing: '-0.01em' }}>3: Order a Naval Quarantine Around Cuba</b>
            <span style={{ fontSize: u(13), lineHeight: 1.45, color: C.inkSoft }}>To Admiral Anderson. Following the vote in ExComm this afternoon, I direct the Navy to establish a quarantine.</span>
            <span style={{ display: 'flex', gap: u(7), alignItems: 'flex-start', marginTop: u(4), fontSize: u(12.5), lineHeight: 1.4, fontWeight: 700, color: '#2F6143' }}>
              <CheckCircle2 {...ic(16, { color: C.ok, marginTop: u(1) })} />Approved. The quarantine order has gone out on the fleet net as of 20:10.
            </span>
          </div>
        </div>
        <div style={{ ...CARD, position: 'absolute', right: u(14), top: u(214), width: u(250), padding: `${u(14)} ${u(16)}`, display: 'flex', flexDirection: 'column', gap: u(9),
          boxShadow: `${C.shadow}, 0 24px 50px rgba(27,56,40,0.2)` }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: u(10) }}>
            <Disc src={PRESIDIUM_LOGO} size={34} />
            <span>
              <b style={{ display: 'block', fontSize: u(13.5) }}>Soviet Presidium</b>
              <span style={{ display: 'flex', alignItems: 'center', gap: u(5), fontSize: u(12), fontWeight: 700, color: C.inkSoft }}><Ship {...ic(13)} />Naval vessels</span>
            </span>
          </span>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: u(9) }}>
            <span style={{ fontSize: u(22), fontWeight: 800, color: 'rgba(163,65,47,0.4)', textDecoration: 'line-through' }}>18</span>
            <ArrowRight {...ic(18, { color: C.danger, alignSelf: 'center' })} />
            <b style={{ fontSize: u(48), lineHeight: 1, fontWeight: 800, letterSpacing: '-0.02em' }}>14</b>
            <span style={{ fontSize: u(14), fontWeight: 600, color: C.inkSoft }}>ships</span>
          </span>
          <span style={{ display: 'flex', gap: u(7), alignItems: 'flex-start', fontSize: u(12.5), lineHeight: 1.4, color: C.inkSoft }}>
            <TrendingDown {...ic(15, { color: C.danger, marginTop: u(1) })} /><span><b style={{ color: C.danger }}>−4</b>, turned back at the quarantine line</span>
          </span>
        </div>
      </div>
    </Mini>
  );
}

const SHEETS = ['Directives', 'Crisis updates', 'Map changes', 'Troop movements', 'Resource changes', 'Resources now', 'Meetings'];

/** 5. The Export page. */
export function MiniExport() {
  return (
    <Mini w={520}>
      <div style={{ ...CARD, padding: `${u(22)} ${u(22)}` }}>
        <b style={{ display: 'block', fontSize: u(22), fontWeight: 800, letterSpacing: '-0.02em', marginBottom: u(14) }}>Export</b>
        <div style={{ display: 'flex', alignItems: 'center', gap: u(12), flexWrap: 'wrap' }}>
          <FileSpreadsheet {...ic(30, { color: C.forest })} />
          <Btn>Export everything</Btn>
          <Btn tone="ghost">Download for delegates</Btn>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${u(8)} ${u(8)}`, marginTop: u(18) }}>
          {SHEETS.map((s) => (
            <span key={s} style={{ padding: `${u(6)} ${u(12)}`, borderRadius: u(999), background: '#FDFCF9', boxShadow: `0 0 0 ${u(1)} ${C.hair}`, fontSize: u(13), fontWeight: 600 }}>{s}</span>
          ))}
        </div>
      </div>
    </Mini>
  );
}

// ─────────── Roles ───────────

/** Crisis Director: Command's status strip and the waiting queue. */
export function MiniDirector() {
  return (
    <Mini w={320}>
      <div style={{ borderRadius: u(16), background: C.redGrad, color: C.cream, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 14px 30px rgba(58,14,15,0.3)',
        display: 'grid', gridTemplateColumns: '1.35fr 1fr' }}>
        {[['Date', 'Wed 24 Oct 1962'], ['Directives', 'Open']].map(([k, v], i) => (
          <span key={k} style={{ display: 'flex', flexDirection: 'column', gap: u(3), padding: `${u(10)} ${u(14)}`, borderLeft: i ? `${u(1)} solid rgba(255,240,226,0.16)` : undefined }}>
            <span style={{ fontSize: u(11.5), fontWeight: 700, color: 'rgba(255,240,226,0.75)' }}>{k}</span>
            <b style={{ fontSize: u(15), whiteSpace: 'nowrap' }}>{v}</b>
          </span>
        ))}
      </div>
      <div style={{ ...CARD, marginTop: u(14), padding: u(14) }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(8) }}>
          <Hourglass {...ic(17, { color: C.red })} /><b style={{ fontSize: u(15), flex: 1 }}>Waiting for a Reply</b>
          <b style={{ fontSize: u(24), fontWeight: 800 }}>7</b>
        </span>
        <span style={{ display: 'flex', marginTop: u(12) }}>
          {['khrushchev', 'stevenson', 'gromyko', 'castro', 'bundy'].map((f, i) => (
            <Disc key={f} src={face(f)} size={40} style={{ marginLeft: i ? u(-10) : 0, border: `${u(2.5)} solid #fff` }} />
          ))}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(6), marginTop: u(12), fontSize: u(12.5), fontWeight: 700, color: C.danger }}>
          <Clock {...ic(13)} />Oldest, No. 9, 41 min
        </span>
      </div>
    </Mini>
  );
}

/** Backroom: the reply with the character in focus and the actions the "+" adds. */
export function MiniBackroom() {
  return (
    <Mini w={320}>
      <div style={{ ...CARD, padding: u(16) }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(12) }}>
          <Disc src={face('khrushchev')} size={56} ring={PRESIDIUM} />
          <span style={{ minWidth: 0 }}>
            <b style={{ display: 'block', fontSize: u(17), lineHeight: 1.2 }}>Nikita Khrushchev</b>
            <span style={{ display: 'flex', alignItems: 'center', gap: u(5), fontSize: u(12), color: C.inkSoft, fontWeight: 600 }}><Disc src={PRESIDIUM_LOGO} size={16} />Soviet Presidium</span>
          </span>
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: u(6), marginTop: u(14) }}>
          {['Approved', 'Partly works', 'Denied'].map((o, i) => (
            <span key={o} style={{ padding: `${u(5)} ${u(11)}`, borderRadius: u(999), fontSize: u(12.5), fontWeight: 700,
              background: i === 1 ? 'rgba(182,135,31,0.14)' : '#fff', color: i === 1 ? C.goldDeep : C.inkSoft, boxShadow: `inset 0 0 0 ${u(1)} ${i === 1 ? 'rgba(182,135,31,0.5)' : C.hair}` }}>{o}</span>
          ))}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: u(6), marginTop: u(12) }}>
          {[[<Ship key="s" {...ic(14)} />, 'Ships at sea', '−4'], [<MapIcon key="m" {...ic(14)} />, 'Move B-59 north', ''], [<Newspaper key="n" {...ic(14)} />, 'Crisis news', '']].map(([icon, t, d]) => (
            <span key={t as string} style={{ display: 'flex', alignItems: 'center', gap: u(8), padding: `${u(7)} ${u(10)}`, borderRadius: u(11), background: C.well, fontSize: u(13), fontWeight: 700 }}>
              <span style={{ color: C.red, lineHeight: 0 }}>{icon}</span><span style={{ flex: 1 }}>{t}</span>{d && <b style={{ color: C.danger }}>{d}</b>}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', marginTop: u(14) }}><Btn icon={<Send {...ic(14)} />}>Send the answer</Btn></div>
      </div>
    </Mini>
  );
}

/** Chair: a cabinet directive comes up in the room. */
export function MiniChair() {
  return (
    <Mini w={320}>
      <div style={{ ...CARD, position: 'relative', marginTop: u(16), padding: `${u(36)} ${u(16)} ${u(16)}`, background: C.redWash }}>
        <Disc src={EXCOMM_LOGO} size={46} style={{ position: 'absolute', top: u(-18), left: u(16) }} />
        <span style={{ display: 'block', fontSize: u(12), fontWeight: 800, color: C.red }}>Cabinet directive waiting</span>
        <b style={{ display: 'block', marginTop: u(4), fontSize: u(17), lineHeight: 1.25, fontWeight: 800 }}>3: Order a Naval Quarantine Around Cuba</b>
        <span style={{ display: 'flex', alignItems: 'center', gap: u(6), marginTop: u(8), fontSize: u(12.5), color: C.inkSoft, fontWeight: 600 }}>
          <Disc src={face('jfk')} size={22} />John F. Kennedy
        </span>
        <div style={{ display: 'flex', gap: u(6), marginTop: u(14), flexWrap: 'wrap' }}>
          <Btn>Approve</Btn>
          <Btn tone="ghost">Request changes</Btn>
          <Btn tone="ghost">Reject</Btn>
        </div>
      </div>
    </Mini>
  );
}

/** Delegate: the character, Send a directive and the cabinet's resources. */
export function MiniDelegate() {
  return (
    <Mini w={300}>
      <div style={{ ...CARD, position: 'relative', marginTop: u(34), padding: `${u(50)} ${u(16)} ${u(14)}`, textAlign: 'center', background: C.redWash }}>
        <Disc src={face('mcnamara')} size={78} style={{ position: 'absolute', top: u(-34), left: '50%', transform: 'translateX(-50%)' }} />
        <b style={{ display: 'block', fontSize: u(18), fontWeight: 800 }}>Robert McNamara</b>
        <span style={{ display: 'block', fontSize: u(13), color: C.inkSoft }}>Secretary of Defense</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: u(6), marginTop: u(6), fontSize: u(12.5), fontWeight: 700 }}><Disc src={EXCOMM_LOGO} size={18} />ExComm</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: u(8), marginTop: u(12), padding: `${u(12)} 0`, borderRadius: u(14), background: C.redBtn,
        color: C.cream, fontSize: u(15), fontWeight: 700, boxShadow: C.shadowSm }}>
        <Send {...ic(16)} />Send a directive
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: u(8), marginTop: u(12) }}>
        {[[<ThumbsUp key="a" {...ic(16)} />, '60', 'Approval rating'], [<Plane key="b" {...ic(16)} />, '1,290', 'Aircraft ready'], [<Ship key="c" {...ic(16)} />, '233', 'Ships at sea'], [<ThumbsUp key="d" {...ic(16)} />, '67', 'Public standing']].map(([icon, n, t]) => (
          <span key={t as string} style={{ ...CARD, borderRadius: u(14), padding: `${u(9)} ${u(11)}`, textAlign: 'left' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: u(6) }}><span style={{ color: C.forest, lineHeight: 0 }}>{icon}</span><b style={{ fontSize: u(19), fontWeight: 800 }}>{n}</b></span>
            <span style={{ display: 'block', fontSize: u(11.5), color: C.inkSoft, marginTop: u(2) }}>{t}</span>
          </span>
        ))}
      </div>
    </Mini>
  );
}
