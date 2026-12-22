'use client';
// The demo's first screen after signing in ("Try it now" on /crisis; Peter, 22 Dec 2026: walk a new visitor in and take out what is
// unclear). Five big choices, each with a face and the one thing you do as them: two delegates, a chair, a backroomer, the Crisis
// Director. "Someone else" opens the full list (TryAsPanel). Entering is the same as Try it as: a two-hour token for this tab only.

import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Gavel, MessageCircle, Radar, ScrollText, type LucideIcon } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisError, loadDemoTryAs, type CrisisRef } from '@/lib/crisis/api';
import type { Cabinet, Character, Member } from '@/lib/crisis/types';
import { Avatar, Btn, CK, Skeleton } from '../../crisisKit';
import TryAsPanel, { enterAsMember } from './TryAsPanel';

interface Choice { member: Member; name: string; what: string; face: string | null; color: string; Icon: LucideIcon }

/** The leaders a newcomer knows, first; any delegate of the cabinet when they are gone. */
const LEADERS = ['John F. Kennedy', 'Nikita Khrushchev'];

export default function DemoPicker({ cref }: { cref: CrisisRef }) {
  const [data, setData] = useState<{ members: Member[]; characters: Character[]; cabinets: Cabinet[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadDemoTryAs(cref.id)
      .then((d) => { if (!cancelled) { setData({ members: d.members, characters: d.characters as Character[], cabinets: d.cabinets as Cabinet[] }); setFailed(false); } })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [cref.id, tick]);

  const choices = useMemo<Choice[]>(() => {
    if (!data) return [];
    const charOf = (m: Member) => data.characters.find((c) => c.id === m.character_id);
    const out: Choice[] = [];
    const delegates = data.members.filter((m) => m.role === 'delegate' && !!charOf(m));
    const taken = new Set<string>();
    data.cabinets.slice(0, 2).forEach((cab) => {
      const mine = delegates.filter((m) => m.cabinet_id === cab.id);
      const m = mine.find((x) => LEADERS.includes(charOf(x)?.name ?? '')) ?? mine[0];
      const ch = m ? charOf(m) : undefined;
      if (!m || !ch || taken.has(m.id)) return;
      taken.add(m.id);
      out.push({ member: m, name: ch.name, what: 'Play as a delegate and send secret directives', face: ch.picture_url ?? null, color: cab.color ?? CK.red, Icon: ScrollText });
    });
    const one = (role: string) => data.members.find((m) => m.role === role);
    const chair = one('chair'); const back = one('backroomer'); const dir = one('director');
    if (back) out.push({ member: back, name: 'Backroomer', what: 'Answer directives and change the world', face: null, color: CK.red, Icon: MessageCircle });
    if (dir) out.push({ member: dir, name: 'Crisis Director', what: 'Run the whole crisis from one screen', face: null, color: CK.red, Icon: Radar });
    if (chair) out.push({ member: chair, name: 'Chair', what: 'Run a cabinet and approve what it sends', face: null, color: CK.forest, Icon: Gavel });
    return out;
  }, [data]);

  const enter = async (m: Member) => {
    if (busy) return;
    setBusy(m.id);
    try { await enterAsMember(cref, m.id); }
    catch (e) { notifyErr(crisisError(e, 'Could not open the demo. Try again.')); setBusy(null); }
  };

  return (
    <div style={{ width: '100%', maxWidth: 900, fontFamily: CK.font, color: CK.ink }}>
      <div className="flex flex-col items-center text-center" style={{ marginBottom: 22 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/committee-emblems/crisis.svg" alt="" width={56} height={56} />
        <h1 style={{ margin: '12px 0 0', fontSize: 'clamp(28px, 4vw, 42px)', fontWeight: 900, lineHeight: 1.08 }}>Who Do You Want to Be?</h1>
        <p style={{ margin: '8px 0 0', fontSize: 15.5, color: CK.inkSoft }}>The Cuban Missile Crisis, October 1962. Other visitors see what you write.</p>
      </div>
      {failed ? (
        <div className="flex flex-col items-center" style={{ gap: 12 }}>
          <p style={{ margin: 0, fontSize: 15, color: CK.danger }}>Could not load the demo.</p>
          <Btn onClick={() => setTick((n) => n + 1)}>Try again</Btn>
        </div>
      ) : !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2" style={{ gap: 12 }}><Skeleton h={104} /><Skeleton h={104} /><Skeleton h={104} /><Skeleton h={104} /></div>
      ) : (<>
        <div className="grid grid-cols-1 sm:grid-cols-6" style={{ gap: 12 }}>
          {choices.map((c, i) => (
            <button key={c.member.id} type="button" onClick={() => void enter(c.member)} disabled={!!busy}
              className={`${i < 2 ? 'sm:col-span-3' : 'sm:col-span-2'} flex items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.98] transition-transform`}
              style={{ gap: 14, border: 0, borderRadius: 20, background: CK.card, padding: i < 2 ? '18px 18px' : '14px 16px', cursor: busy ? 'default' : 'pointer', boxShadow: `inset 0 -4px 0 ${c.color}, ${CK.shadow}`, opacity: busy && busy !== c.member.id ? 0.55 : 1, fontFamily: CK.font, color: CK.ink }}>
              {c.face
                ? <Avatar name={c.name} src={c.face} size={76} color={c.color} />
                : <c.Icon size={34} strokeWidth={1.4} aria-hidden style={{ color: c.color, flex: 'none' }} />}
              <span style={{ flex: 1, minWidth: 0 }}>
                <b style={{ display: 'block', fontSize: i < 2 ? 20 : 17, fontWeight: 800, lineHeight: 1.15, overflowWrap: 'anywhere' }}>{c.name}</b>
                <span style={{ display: 'block', marginTop: 3, fontSize: 14, lineHeight: 1.35, color: CK.inkSoft }}>{busy === c.member.id ? 'Opening' : c.what}</span>
              </span>
              {i < 2 && <ArrowRight size={20} strokeWidth={1.6} aria-hidden style={{ color: c.color, flex: 'none' }} />}
            </button>
          ))}
        </div>
        <div className="flex justify-center" style={{ marginTop: 18 }}>
          <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ border: 0, background: 'transparent', cursor: 'pointer', fontFamily: CK.font, fontSize: 15, fontWeight: 800, textDecoration: 'underline', color: CK.forest, padding: 8 }}>
            Someone else
          </button>
        </div>
        {all && <div style={{ marginTop: 8 }}><TryAsPanel demo compact cref={cref} /></div>}
      </>)}
    </div>
  );
}
