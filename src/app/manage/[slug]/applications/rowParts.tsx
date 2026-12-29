'use client';

// The pieces of Applications (Peter, 29 Dec 2026): the number cards on top, the People and
// Delegations switch, the level badge that fills the whole height of a row, and the drafts.
// Presentational only: every handler and every count comes from ApplicationsView.

import { useMemo } from 'react';
import { Send, UserRound, UsersRound } from 'lucide-react';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';
import CrispButton from '@/components/CrispButton';
import { HoverHint } from '@/components/HoverHint';
import PersonFace from '@/components/PersonFace';
import ProfileLink from '@/components/ProfileLink';
import { OUTFIT } from '@/components/neu';
import { LevelInsignia } from '@/app/account/accountUi';

export const CARD_SHADOW = '0 1px 2px rgba(60,44,20,0.06), 0 12px 26px -16px rgba(60,44,20,0.42)';
export const INK = '#1C1410';
export const SOFT = '#5C5048';

/** An email that, when it must wrap, wraps before the @ (never "example.co / m"). */
export function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf('@');
  if (at < 1) return <span className="[overflow-wrap:anywhere] min-w-0">{email}</span>;
  return <span className="[overflow-wrap:break-word] min-w-0">{email.slice(0, at)}<wbr />{email.slice(at)}</span>;
}

// ── The level, as tall as the row ────────────────────────────────────────────

const LEVEL_LOOK: Record<string, { bg: string; ink: string }> = {
  beginner: { bg: '#DCE8F2', ink: '#2C5873' },
  intermediate: { bg: '#D9EBDC', ink: '#1F5434' },
  advanced: { bg: '#F8E3CB', ink: '#84500F' },
  expert: { bg: '#F6EAB8', ink: '#6F5208' },
};

/** Fills whatever cell it is put in: the badge, the level, then how many conferences. */
export function LevelPanel({ level, count, size = 34, style, className = '' }: {
  level: string; count?: number | null; size?: number; style?: React.CSSProperties; className?: string;
}) {
  const key = (level ?? '').toLowerCase();
  const look = LEVEL_LOOK[key] ?? { bg: '#ECE7DD', ink: '#4A4037' };
  const label = key ? key.charAt(0).toUpperCase() + key.slice(1) : 'No level';
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${className}`}
      title={count == null ? undefined : `${count} conference${count === 1 ? '' : 's'} on their MUN CV`}
      style={{ background: look.bg, color: look.ink, fontFamily: OUTFIT, padding: '10px 8px', ...style }}
    >
      <LevelInsignia level={key} size={size} />
      <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.15, marginTop: 4 }}>{label}</span>
      {count != null && (
        <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.25, marginTop: 3, letterSpacing: '-0.01em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {`${count} conference${count === 1 ? '' : 's'}`}
        </span>
      )}
    </div>
  );
}

// ── The number cards ─────────────────────────────────────────────────────────

export interface NumberCard {
  key: string;
  label: string;
  value: number;
  icon: GavelIconName;
  bg: string;
  ink: string;
  hint: string;
  active: boolean;
  onClick: () => void;
  /** Drafts and Not sent: people who have not reached the organiser yet. */
  small?: boolean;
}

export function NumberCards({ items }: { items: NumberCard[] }) {
  const small = items.filter(i => i.small).length;
  const big = items.length - small;
  return (
    <div className="apTiles" style={{ '--ap-tiles': `repeat(${big}, minmax(0,1fr)) repeat(${small}, 112px)` } as React.CSSProperties}>
      <style>{`
        .apTiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:26px 10px;margin:32px 0 16px}
        .apTile{position:relative;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start;width:100%;height:84px;padding:12px;border:none;border-radius:18px;cursor:pointer;text-align:start;font-family:${OUTFIT};transition:transform 160ms ease,box-shadow 160ms ease}
        .apTile img{position:absolute;top:-17px;right:5px;width:44px;height:44px;object-fit:contain}
        .apTile.s img{width:36px;height:36px}
        .apTile b{font-size:28px;font-weight:800;letter-spacing:-0.04em;line-height:1;color:${INK};font-variant-numeric:tabular-nums}
        .apTile.s b{font-size:22px}
        .apTile span{font-size:13.5px;font-weight:700;line-height:1.15;margin-top:5px;white-space:nowrap}
        .apTile:focus-visible{outline:2.5px solid #B6871F;outline-offset:2px}
        @media (hover:hover){.apTile:hover{transform:translateY(-2px)}}
        @media (min-width:900px){
          .apTiles{grid-template-columns:var(--ap-tiles);gap:12px;margin:36px 0 12px}
          .apTile{height:96px;padding:14px 18px;border-radius:20px}
          .apTile.s{padding:14px 14px}
          .apTile img{top:-22px;right:14px;width:64px;height:64px}
          .apTile.s img{top:-15px;right:8px;width:42px;height:42px}
          .apTile b{font-size:37px}.apTile.s b{font-size:29px}
          .apTile span{font-size:15.5px}.apTile.s span{font-size:14.5px}
        }
        @media (prefers-reduced-motion:reduce){.apTile{transition:none}.apTile:hover{transform:none}}
      `}</style>
      {items.map(i => (
        <HoverHint key={i.key} text={i.hint} block>
          <button
            type="button"
            onClick={i.onClick}
            aria-pressed={i.active}
            className={`apTile focus:outline-none${i.small ? ' s' : ''}`}
            style={{ background: i.bg, boxShadow: i.active ? `inset 0 0 0 2.5px ${i.ink}` : '0 12px 22px -16px rgba(60,44,20,0.55)' }}
          >
            <GavelIcon name={i.icon} size={64} style={{ width: undefined, height: undefined, filter: 'drop-shadow(0 6px 6px rgba(60,44,20,0.22))' }} />
            <b>{i.value}</b>
            <span style={{ color: i.ink }}>{i.label}</span>
          </button>
        </HoverHint>
      ))}
    </div>
  );
}

// ── People or Delegations ────────────────────────────────────────────────────

export function PeopleDelegationsSwitch({ view, onChange, applications }: {
  view: 'people' | 'delegations';
  onChange: (v: 'people' | 'delegations') => void;
  applications: { status: string; attending: boolean; society_id: string | null }[];
}) {
  // Delegations with somebody still waiting for an answer.
  const waiting = useMemo(() => {
    const ids = new Set<string>();
    for (const a of applications) if (a.society_id && a.status === 'submitted' && a.attending) ids.add(a.society_id);
    return ids.size;
  }, [applications]);
  const opts = [
    { v: 'people' as const, label: 'People', icon: UserRound },
    { v: 'delegations' as const, label: 'Delegations', icon: UsersRound },
  ];
  return (
    <div role="tablist" aria-label="Show applications by" className="inline-flex flex-shrink-0" style={{ gap: 2, padding: 4, borderRadius: 14, background: '#FFFFFF', boxShadow: CARD_SHADOW }}>
      {opts.map(o => {
        const on = view === o.v;
        const Icon = o.icon;
        return (
          <button
            key={o.v}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.v)}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-[11px] sm:px-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
            style={{
              height: 40, borderRadius: 11, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
              fontFamily: OUTFIT, fontSize: 15, fontWeight: 700,
              background: on ? '#1B3828' : 'transparent', color: on ? '#FFFFFF' : INK, transition: 'background-color 160ms, color 160ms',
            }}
          >
            <Icon size={17} strokeWidth={2.2} aria-hidden className="hidden sm:block" />
            {o.label}
            {o.v === 'delegations' && waiting > 0 && (
              <span title={`${waiting} ${waiting === 1 ? 'delegation' : 'delegations'} with members waiting for an answer`} style={{ color: on ? '#EED98A' : '#8A5A12', fontVariantNumeric: 'tabular-nums' }}>{waiting}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Drafts ───────────────────────────────────────────────────────────────────
// Who is still writing an application, and one reminder each. Nothing they typed is ever shown,
// and there is no "remind everyone": one press that mails forty people gets a domain blocked.

export interface DraftCard {
  id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  /** Two-letter code of a real country, for the flag on the face. */
  countryCode: string | null;
  nationality: string | null;
  role: string;
  societyId: string | null;
  societyName: string | null;
  edited: string;
  editedFull: string;
  sent: number;
  optOut: boolean;
  /** Hours until the next reminder may go, 0 when it may go now. */
  waitHours: number;
  sending: boolean;
}

/** Can this person be reminded right now? */
export const canRemind = (d: DraftCard) => !d.optOut && d.sent < 10 && d.waitHours === 0;

export function DraftsGrid({ drafts, onRemind }: { drafts: DraftCard[]; onRemind: (id: string) => void }) {
  if (drafts.length === 0) {
    return (
      <div className="flex items-center" style={{ gap: 18, padding: '22px 26px', borderRadius: 20, background: '#FFFFFF', boxShadow: CARD_SHADOW }}>
        <GavelIcon name="clipboard" size={72} />
        <p style={{ fontFamily: OUTFIT, fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>No drafts right now</p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2" style={{ gap: 10 }}>
      {drafts.map(d => {
        const name = d.name ?? 'Unknown applicant';
        const state = d.sending ? 'Sending' : d.optOut ? 'Reminders off' : d.sent >= 10 ? 'No more reminders' : d.waitHours > 0 ? `Remind again in ${d.waitHours}h` : null;
        return (
          <article key={d.id} className="flex items-center min-w-0" style={{ gap: 14, padding: '12px 14px 12px 16px', borderRadius: 20, background: '#FFFFFF', boxShadow: CARD_SHADOW, fontFamily: OUTFIT }}>
            {/* The one link allowed: their public MUN CV, in a new tab. */}
            <ProfileLink userId={d.user_id} name={d.name} newTab style={{ display: 'block', flexShrink: 0, lineHeight: 0 }}>
              <PersonFace name={name} url={d.avatarUrl} size={50} country={d.countryCode} />
            </ProfileLink>
            <div className="min-w-0 flex-1" style={{ lineHeight: 1.35 }}>
              <ProfileLink userId={d.user_id} name={d.name} newTab style={{ display: 'block', minWidth: 0 }}>
                <span className="[overflow-wrap:anywhere]" style={{ fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>{name}</span>
              </ProfileLink>
              <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 14.5, color: INK }}>
                {d.role}
                {d.societyName && (
                  <HoverHint text={d.societyId ? `They picked the delegation ${d.societyName}.` : `They typed "${d.societyName}". It is not matched to a delegation here yet.`}>
                    <span style={{ fontWeight: d.societyId ? 700 : 500 }}>, {d.societyName}{d.societyId ? '' : ' (typed)'}</span>
                  </HoverHint>
                )}
              </p>
              <p className="flex flex-wrap" style={{ margin: 0, gap: '0 12px', fontSize: 13.5, color: SOFT }}>
                {d.email && <EmailText email={d.email} />}
                {d.nationality && <span>{d.nationality}</span>}
              </p>
              <p title={`Last edited ${d.editedFull}`} style={{ margin: 0, fontSize: 13.5, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>
                Last edited {d.edited}{d.sent > 0 && !d.optOut ? `, ${d.sent} ${d.sent === 1 ? 'reminder' : 'reminders'} sent` : ''}
              </p>
            </div>
            {state ? (
              <span className="flex-shrink-0 text-right" style={{ maxWidth: 104, fontSize: 14, lineHeight: 1.3, color: SOFT, fontVariantNumeric: 'tabular-nums' }}>{state}</span>
            ) : (
              <CrispButton tone="line" size={42} onClick={() => onRemind(d.id)} className="flex-shrink-0">
                <Send size={16} strokeWidth={2.2} aria-hidden />Remind
              </CrispButton>
            )}
          </article>
        );
      })}
    </div>
  );
}
