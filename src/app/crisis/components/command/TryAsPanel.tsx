'use client';
// "Try it as": one click into the crisis as any person in it, or into the live room as a chair,
// a delegate's room view or the faculty advisor board. For directors and organisers (through
// their own account). "View as" adds a test token (2 hours) for THIS TAB only; "Back to my account" in the
// top bar (or the Trying-as banner) removes it. Nobody is signed out by it. Used on /crisis and on the Command page.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, X } from 'lucide-react';
import Portal from '@/components/Portal';
import { useAuth } from '@/components/AuthProvider';
import { notifyErr } from '@/lib/appNotify';
import { clearCrisisToken, getCrisisClient, keepViewTokenInThisTab, peekDeviceToken } from '@/lib/crisis/client';
import { crisisError, loadDemoTryAs, viewAs, type CrisisRef } from '@/lib/crisis/api';
import { MEMBER_COLUMNS, ROLE_LABEL, type Cabinet, type Character, type Member } from '@/lib/crisis/types';
import { Avatar, Btn, CK, Card, CardTitle, Skeleton, useScrollLock } from '../../crisisKit';

interface Loaded {
  members: Member[];
  characters: Character[];
  cabinets: Cabinet[];
  rooms: Map<string, { code: string; chairPassword: string | null }>; // cabinet id -> live room
  selfUserId: string | null; // the signed-in account, to tell which member is you
}

/** The shared demo (part 48): anyone signed in, through one database call that leaves out emails, codes and account people. */
async function loadDemo(crisisId: string): Promise<Loaded> {
  const d = await loadDemoTryAs(crisisId);
  const rooms = new Map<string, { code: string; chairPassword: string | null }>();
  for (const r of d.rooms) rooms.set(r.cabinet_id, { code: r.code, chairPassword: r.chair_password });
  return { members: d.members, characters: d.characters as Character[], cabinets: d.cabinets as Cabinet[], rooms, selfUserId: null };
}

/** The people this device tried last in a crisis, newest first (localStorage, ids only). */
const TRIED_KEY = (crisisId: string) => `gavelling-crisis-tried:${crisisId}`;
function recentTried(crisisId: string): string[] {
  try { const v = JSON.parse(window.localStorage.getItem(TRIED_KEY(crisisId)) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; }
  catch { return []; }
}
function rememberTried(crisisId: string, memberId: string) {
  try { window.localStorage.setItem(TRIED_KEY(crisisId), JSON.stringify([memberId, ...recentTried(crisisId).filter((x) => x !== memberId)].slice(0, 12))); }
  catch { /* private mode: nothing remembered */ }
}

async function loadTryAs(crisisId: string): Promise<Loaded> {
  const client = await getCrisisClient('', ''); // always the account, never a stored token
  const [m, ch, cb] = await Promise.all([
    client.from('crisis_members').select(MEMBER_COLUMNS).eq('crisis_id', crisisId).order('display_name'),
    client.from('crisis_characters').select('*').eq('crisis_id', crisisId),
    client.from('crisis_cabinets').select('*').eq('crisis_id', crisisId).order('sort'),
  ]);
  if (m.error || ch.error || cb.error) throw m.error || ch.error || cb.error;
  const selfUserId = (await client.auth.getSession()).data.session?.user.id ?? null;
  const cabinets = (cb.data ?? []) as Cabinet[];
  const rooms = new Map<string, { code: string; chairPassword: string | null }>();
  const ccIds = cabinets.map((c) => c.conference_committee_id).filter((x): x is string => !!x);
  if (ccIds.length) {
    const cc = await client.from('conference_committees').select('id, session_id, session_code').in('id', ccIds);
    const rows = (cc.data ?? []) as Array<{ id: string; session_id: string | null; session_code: string | null }>;
    const sids = rows.map((r) => r.session_id).filter((x): x is string => !!x);
    const cm = sids.length ? await client.from('committees').select('id, code, settings').in('id', sids) : { data: [] };
    const bySid = new Map(((cm.data ?? []) as Array<{ id: string; code: string; settings: { chairJoinSuffix?: string } | null }>).map((r) => [r.id, r]));
    for (const cab of cabinets) {
      const row = rows.find((r) => r.id === cab.conference_committee_id);
      const room = row?.session_id ? bySid.get(row.session_id) : undefined;
      const code = room?.code ?? row?.session_code ?? null;
      if (code) rooms.set(cab.id, { code, chairPassword: room?.settings?.chairJoinSuffix || null });
    }
  }
  return { members: (m.data ?? []) as unknown as Member[], characters: (ch.data ?? []) as Character[], cabinets, rooms, selfUserId };
}

/** Opens the crisis as one member, in THIS TAB only: the person's own session, their other tabs and any code sign-in on this device are
 *  untouched, and closing the tab or "Back to my account" ends it. A full load, so every part of the page re-reads as the new person. */
export async function enterAsMember(cref: CrisisRef, memberId: string): Promise<void> {
  rememberTried(cref.id, memberId);
  const before = peekDeviceToken(cref.conf, cref.crisis);
  await viewAs(cref, memberId);
  if (!keepViewTokenInThisTab(cref.conf, cref.crisis, before)) throw new Error('view token not kept');
  window.location.assign(`/crisis/${cref.conf}/${cref.crisis}`);
}

function Chip({ onClick, href, icon, children, tone = 'plain', busy }: {
  onClick?: () => void; href?: string; icon: React.ReactNode; children: React.ReactNode; tone?: 'plain' | 'red'; busy?: boolean;
}) {
  const style: React.CSSProperties = {
    display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px 6px 8px', borderRadius: 999, fontSize: 12.5, fontWeight: 700,
    background: tone === 'red' ? 'rgba(142,36,36,0.08)' : CK.well, color: tone === 'red' ? CK.red2 : CK.ink, border: 0, cursor: 'pointer',
    textDecoration: 'none', fontFamily: CK.font, opacity: busy ? 0.6 : 1, overflowWrap: 'anywhere', textAlign: 'left',
  };
  const cls = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform';
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={cls} style={style}>{icon}{children}</a>;
  return <button type="button" onClick={onClick} disabled={busy} className={cls} style={style}>{icon}{children}</button>;
}

export default function TryAsPanel({ cref, compact, demo }: { cref: CrisisRef; compact?: boolean; demo?: boolean }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // "View as" needs the director's own Gavelling account: someone signed in with a personal code has none.
  const { user, loading: authLoading } = useAuth();
  const noAccount = !authLoading && !user;

  useEffect(() => {
    if (noAccount || authLoading) return;
    let cancelled = false;
    (demo ? loadDemo(cref.id) : loadTryAs(cref.id)).then((d) => { if (!cancelled) setData(d); }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [cref.id, noAccount, authLoading, demo]);

  const charName = useMemo(() => new Map((data?.characters ?? []).map((c) => [c.id, c.name])), [data]);
  const charPicture = useMemo(() => new Map((data?.characters ?? []).map((c) => [c.id, c.picture_url])), [data]);
  const face = (m: Member, color: string) => <Avatar name={m.display_name} src={m.character_id ? charPicture.get(m.character_id) ?? null : null} size={22} color={color} />;

  const enter = async (m: Member) => {
    if (busy) return;
    setBusy(m.id);
    try {
      if (data?.selfUserId && m.user_id === data.selfUserId) {
        // That is you: drop the stored token and open the crisis as your own account.
        clearCrisisToken(cref.conf, cref.crisis);
        window.location.assign(`/crisis/${cref.conf}/${cref.crisis}`);
        return;
      }
      await enterAsMember(cref, m.id);
    } catch (e) {
      notifyErr(crisisError(e, 'Could not open the crisis as this person.'));
      setBusy(null);
    }
  };

  // One of each (owner, 3 Dec 2026): one director, one assistant director, one backroomer, one press, one chair per cabinet and two
  // delegates per cabinet. Who is picked: the people tried last on this device first, then you, then whoever was online last.
  const tried = recentTried(cref.id);
  const isYou = (m: Member) => !!data?.selfUserId && m.user_id === data.selfUserId;
  const rank = (m: Member) => {
    const i = tried.indexOf(m.id);
    return [i < 0 ? 999 : i, isYou(m) ? 0 : 1, -(m.last_seen_at ? new Date(m.last_seen_at).getTime() : 0)];
  };
  const best = (list: Member[], n: number) => [...list].sort((a, b) => {
    const ra = rank(a); const rb = rank(b);
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2] || a.display_name.localeCompare(b.display_name);
  }).slice(0, n);
  const all = data?.members ?? [];
  const ofRole = (r: string) => all.filter((m) => m.role === r);
  const staff = [...best(ofRole('director'), 1), ...best(ofRole('assistant_director'), 1), ...best(ofRole('backroomer'), 1)];
  const cabinetName = (id: string | null) => data?.cabinets.find((c) => c.id === id)?.name ?? null;
  const cabinetColor = (id: string | null) => data?.cabinets.find((c) => c.id === id)?.color ?? CK.forest2;
  const chairs = (data?.cabinets ?? []).flatMap((cab) => best(ofRole('chair').filter((m) => m.cabinet_id === cab.id), 1));
  const press = best(ofRole('press'), 1);
  const delegates = ofRole('delegate');

  return (
    <Card>
      <CardTitle icon={<Eye size={17} strokeWidth={1.5} />} sub={demo
        ? 'Pick anyone to see the crisis as they do. Change person at the top brings you back here.'
        : 'Look around as someone else in this tab, for testing. Nothing you do signs them out. Use Back to my account at the top to return.'}>
        Try It As
      </CardTitle>
      {noAccount && <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>Try it as works when you are signed in with your Gavelling account.</p>}
      {!noAccount && failed && <p style={{ margin: 0, fontSize: 13, color: CK.danger }}>Could not load the people in this crisis.</p>}
      {!noAccount && !data && !failed && <div className="grid" style={{ gap: 8 }}><Skeleton h={30} /><Skeleton h={30} /></div>}
      {!noAccount && data && (
        <div className="grid" style={{ gap: compact ? 10 : 14 }}>
          {staff.length > 0 && (
            <div>
              <p style={{ margin: '0 0 6px', fontSize: 11.5, fontWeight: 800, color: CK.muted }}>Crisis team</p>
              <div className="flex flex-wrap" style={{ gap: 6 }}>
                {staff.map((m) => (
                  <Chip key={m.id} busy={busy === m.id} onClick={() => enter(m)} icon={face(m, CK.forest2)}>
                    {ROLE_LABEL[m.role]} · {m.display_name}{isYou(m) ? ' (you)' : ''}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          {chairs.length > 0 && (
            <div>
              <p style={{ margin: '0 0 6px', fontSize: 11.5, fontWeight: 800, color: CK.muted }}>Chairs (the committee room)</p>
              <div className="flex flex-wrap" style={{ gap: 6 }}>
                {chairs.map((m) => {
                  const cn = cabinetName(m.cabinet_id);
                  return (
                    <Chip key={m.id} busy={busy === m.id} onClick={() => enter(m)} icon={face(m, cabinetColor(m.cabinet_id))}>
                      Chair · {m.display_name}{cn ? ` · ${cn}` : ''}{isYou(m) ? ' (you)' : ''}
                    </Chip>
                  );
                })}
              </div>
            </div>
          )}
          {false && press.length > 0 && (
            <div>
              <p style={{ margin: '0 0 6px', fontSize: 11.5, fontWeight: 800, color: CK.muted }}>Press</p>
              <div className="flex flex-wrap" style={{ gap: 6 }}>
                {press.map((m) => (
                  <Chip key={m.id} busy={busy === m.id} onClick={() => enter(m)} icon={face(m, CK.forest2)}>
                    Press · {m.display_name}{isYou(m) ? ' (you)' : ''}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          {data.cabinets.map((cab) => {
            const dels = delegates.filter((m) => m.cabinet_id === cab.id);
            return (
              <div key={cab.id}>
                <p style={{ margin: '0 0 6px', fontSize: 11.5, fontWeight: 800, color: cab.color, overflowWrap: 'anywhere' }}>{cab.name}</p>
                <div className="flex flex-wrap" style={{ gap: 6 }}>
                  {best(dels, 2).map((m) => (
                    <Chip key={m.id} busy={busy === m.id} onClick={() => enter(m)} icon={face(m, cab.color)}>
                      Delegate · {m.character_id ? charName.get(m.character_id) ?? m.display_name : m.display_name}
                    </Chip>
                  ))}
                  {!dels.length && <span style={{ fontSize: 12.5, color: CK.inkSoft }}>No delegates here yet.</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/** The compact header button: "Try it as" opens the panel in a scrollable pop-up (loaded only when opened). */
export function TryAsButton({ cref }: { cref: CrisisRef }) {
  const [open, setOpen] = useState(false);
  useScrollLock(open);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    closeRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <Btn tone="ghost" size="sm" icon={<Eye size={14} strokeWidth={1.5} aria-hidden />} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        Try it as
      </Btn>
      {open && (
        <Portal>
          <div style={{ position: 'fixed', inset: 0, zIndex: 250, display: 'grid', placeItems: 'center', padding: 12, fontFamily: CK.font }}>
            <div aria-hidden onMouseDown={() => setOpen(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(58,14,15,0.42)' }} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Try it as"
              style={{ position: 'relative', width: 'min(760px, 100%)', maxHeight: 'calc(100dvh - 48px)', overflowY: 'auto', borderRadius: 24, background: CK.surface, boxShadow: '0 24px 60px rgba(58,14,15,0.35)' }}
            >
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                style={{ position: 'absolute', top: 12, right: 12, zIndex: 1, border: 0, background: CK.card, borderRadius: 10, width: 34, height: 34, cursor: 'pointer', color: CK.forest, boxShadow: CK.shadowSm, display: 'grid', placeItems: 'center' }}
              >
                <X size={18} strokeWidth={1.6} />
              </button>
              <TryAsPanel cref={cref} compact />
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
