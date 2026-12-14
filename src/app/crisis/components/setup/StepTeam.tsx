'use client';
// Gavelling Crisis, set-up step 5: the team, in order of rank. A Crisis Director is the one thing required; assistant
// directors and backroomers are optional, and chairs come from Manage, Committees, shown one group per cabinet with its emblem.
// Press is not added here: it is the conference's own press committee (the database brings its seat holders and chairs into the
// crisis, docs/crisis/sql/064), so this step only says where it comes from. "Make me the Crisis Director"
// adds the signed-in account as a director (crisis_add_member); "Add person" is the existing Staff dialog (it adds
// someone or sends an email invite). A pending invite shows as "Invite sent".

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, Gavel, Inbox, Landmark, Mail, Newspaper, UserRoundPlus, UsersRound } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { addMember, crisisError, listStaffInvites, syncRoster, type StaffInviteRow } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive } from '@/lib/crisis/live';
import type { Member } from '@/lib/crisis/types';
import { Avatar, Btn, CK } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { AddPersonDialog } from '../command/StaffPage';
import { Panel, StepHeading } from './setupFlowKit';

const KEY = 'crisis-setup';
type MemberRole = Member['role'];

interface Group { role: MemberRole; title: string; line: string; icon: ReactNode; optional: boolean; canAdd: boolean }

/** Press committees of the conference: undefined while loading. */
function usePressCommittees(conf: string, crisis: string, conferenceId: string): number | undefined {
  const [n, setN] = useState<number | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const client = await getCrisisClient(conf, crisis);
        const r = await client.from('conference_committees').select('id').eq('conference_id', conferenceId).eq('committee_type', 'press');
        if (!cancelled) setN(r.error ? undefined : (r.data ?? []).length);
      } catch { /* the line just stays out */ }
    })();
    return () => { cancelled = true; };
  }, [conf, crisis, conferenceId]);
  return n;
}

const GROUPS: Group[] = [
  { role: 'assistant_director', title: 'Assistant Directors', line: 'They share the director’s work.', icon: <Landmark size={17} strokeWidth={1.5} aria-hidden />, optional: true, canAdd: true },
  { role: 'backroomer', title: 'Backroomers', line: 'They answer the delegates’ directives.', icon: <Inbox size={17} strokeWidth={1.5} aria-hidden />, optional: true, canAdd: true },
];

function PersonLine({ name, sub, picture, invited }: { name: string; sub?: string | null; picture?: string | null; invited?: boolean }) {
  return (
    <li className="flex items-center" style={{ gap: 10, padding: '7px 0' }}>
      {invited
        ? <span aria-hidden style={{ width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', background: CK.well, color: CK.red, flex: 'none' }}><Mail size={16} strokeWidth={1.5} /></span>
        : <Avatar name={name} src={picture} size={34} color={CK.red} />}
      <span style={{ minWidth: 0, flex: 1 }}>
        <b style={{ display: 'block', fontSize: 14, fontWeight: 700, color: CK.ink, overflowWrap: 'anywhere' }}>{name}</b>
        {(sub || invited) && <span style={{ display: 'block', fontSize: 12, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{invited ? `Invite sent${sub ? ` to ${sub}` : ''}` : sub}</span>}
      </span>
    </li>
  );
}

export default function StepTeam() {
  const { ref, core, conference, role, displayName, reloadCore } = useCrisis();
  const { user, profile } = useAuth();
  const [invites, setInvites] = useState<StaffInviteRow[]>([]);
  const [adding, setAdding] = useState<MemberRole | null>(null);
  const [busy, setBusy] = useState(false);

  const loadInvites = useCallback(async () => {
    try { setInvites(await listStaffInvites(ref)); } catch { /* the people list still shows; invites just stay as they were */ }
  }, [ref]);
  useEffect(() => {
    const t = window.setTimeout(() => { void loadInvites(); }, 0);
    return () => window.clearTimeout(t);
  }, [loadInvites]);
  useCrisisLive(ref.id, ['crisis_staff_invites', 'crisis_members'], () => { void loadInvites(); });

  const pressCommittees = usePressCommittees(ref.conf, ref.crisis, conference.id);
  // One refresh when the step opens: press seat holders and press chairs of the conference who are not in the crisis yet come in.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await syncRoster(ref) as { press_added?: number; members_added?: number };
        if (!cancelled && ((r.press_added ?? 0) > 0 || (r.members_added ?? 0) > 0)) await reloadCore();
      } catch { /* the people list still shows what it has */ }
    })();
    return () => { cancelled = true; };
    // Runs once, when the step opens.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const byRole = useMemo(() => {
    const m = new Map<MemberRole, Member[]>();
    for (const p of core.members) m.set(p.role, [...(m.get(p.role) ?? []), p]);
    return m;
  }, [core.members]);
  const invitesFor = (r: MemberRole) => invites.filter((i) => i.role === r && !i.member_id);

  const chairs = byRole.get('chair') ?? [];
  const cabinetIds = new Set(core.cabinets.map((c) => c.id));
  const looseChairs = chairs.filter((m) => !m.cabinet_id || !cabinetIds.has(m.cabinet_id));
  const pressCount = (byRole.get('press') ?? []).length;
  const directors = byRole.get('director') ?? [];
  const directorInvites = invitesFor('director');
  const myEmail = user?.email ?? profile?.email ?? null;
  const myName = (profile?.display_name || displayName || (myEmail ? myEmail.split('@')[0] : '')).trim();

  const makeMe = async () => {
    if (busy || !myEmail || !myName) return;
    setBusy(true);
    try {
      await addMember(ref, { role: 'director', name: myName, email: myEmail });
      await reloadCore();
      notifyOk('You are the Crisis Director', KEY);
    } catch (e) {
      notifyErr(crisisError(e, 'Could not make you the Crisis Director.'), KEY);
    } finally { setBusy(false); }
  };

  const manageHref = `/manage/${conference.slug}/committees`;

  return (
    <div>
      <StepHeading title="Your Team" line="Every crisis needs a Crisis Director. Everyone else is optional, and you can add them any time." />

      <Panel style={{ marginBottom: 14, background: directors.length ? CK.card : CK.redWash }}>
        <div className="flex items-start justify-between flex-wrap" style={{ gap: '10px 16px' }}>
          <div style={{ minWidth: 0, flex: '1 1 280px' }}>
            <h2 className="flex items-center flex-wrap" style={{ gap: 9, margin: 0, fontSize: 18, fontWeight: 800, color: CK.ink }}>
              <span aria-hidden style={{ color: CK.red, lineHeight: 0 }}><Landmark size={19} strokeWidth={1.5} /></span>
              Crisis Director
              {directors.length > 0
                ? <span className="inline-flex items-center" style={{ gap: 4, fontSize: 12.5, fontWeight: 700, color: CK.ok }}><Check size={14} strokeWidth={2} aria-hidden />Named</span>
                : <span style={{ fontSize: 12.5, fontWeight: 700, color: CK.red }}>Required</span>}
            </h2>
            {(directors.length > 0 || directorInvites.length > 0) && (
              <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                {directors.map((m) => <PersonLine key={m.id} name={m.display_name} sub={m.email} picture={m.picture_url} />)}
                {directorInvites.map((i) => <PersonLine key={i.id} name={i.invited_name || i.email} sub={i.invited_name ? i.email : null} invited />)}
              </ul>
            )}
          </div>
          <div className="flex items-center flex-wrap" style={{ gap: 8 }}>
            {directors.length === 0 && myEmail && myName && (
              <Btn tone="red" icon={<Gavel size={15} strokeWidth={1.5} aria-hidden />} disabled={busy} onClick={() => { void makeMe(); }}>
                {busy ? 'Adding you' : 'Make me the Crisis Director'}
              </Btn>
            )}
            <Btn tone="ghost" icon={<UserRoundPlus size={15} strokeWidth={1.5} aria-hidden />} onClick={() => setAdding('director')}>
              {directors.length > 0 ? 'Add another' : 'Invite someone'}
            </Btn>
          </div>
        </div>
        {directors.length === 0 && role === 'organiser' && (
          <p style={{ margin: '10px 0 0', fontSize: 13, color: CK.inkSoft }}>Until then you run the crisis as the organiser.</p>
        )}
      </Panel>

      <div className="grid" style={{ gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {GROUPS.map((g) => {
          const people = byRole.get(g.role) ?? [];
          const pending = invitesFor(g.role);
          return (
            <Panel key={g.role}>
              <div className="flex items-start justify-between" style={{ gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <h2 className="flex items-center" style={{ gap: 8, margin: 0, fontSize: 16, fontWeight: 800, color: CK.ink }}>
                    <span aria-hidden style={{ color: CK.red, lineHeight: 0 }}>{g.icon}</span>
                    {g.title}
                    <span style={{ fontSize: 12, fontWeight: 600, color: CK.muted }}>Optional</span>
                  </h2>
                </div>
                {g.canAdd && <Btn size="sm" tone="ghost" icon={<UserRoundPlus size={14} strokeWidth={1.5} aria-hidden />} onClick={() => setAdding(g.role)}>Add person</Btn>}
              </div>
              {people.length === 0 && pending.length === 0 ? (
                <p style={{ margin: '10px 0 0', fontSize: 13.5, color: CK.muted }}>{`No ${g.title.toLowerCase()} yet.`}</p>
              ) : (
                <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
                  {people.map((m) => <PersonLine key={m.id} name={m.display_name} sub={m.email} picture={m.picture_url} />)}
                  {pending.map((i) => <PersonLine key={i.id} name={i.invited_name || i.email} sub={i.invited_name ? i.email : null} invited />)}
                </ul>
              )}
            </Panel>
          );
        })}
      </div>

      <Panel style={{ marginTop: 14 }}>
        <div className="flex items-start justify-between" style={{ gap: 10 }}>
          <h2 className="flex items-center" style={{ gap: 8, margin: 0, fontSize: 16, fontWeight: 800, color: CK.ink }}>
            <span aria-hidden style={{ color: CK.red, lineHeight: 0 }}><Gavel size={17} strokeWidth={1.5} /></span>
            Chairs
            <span style={{ fontSize: 12, fontWeight: 600, color: CK.muted }}>Optional</span>
          </h2>
          {role === 'organiser' && <Link href={manageHref} style={{ fontSize: 13, fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Manage, Committees</Link>}
        </div>
        <div className="grid" style={{ gap: '10px 18px', marginTop: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
          {core.cabinets.map((cab) => {
            const list = chairs.filter((m) => m.cabinet_id === cab.id);
            return (
              <div key={cab.id} style={{ minWidth: 0 }}>
                <h3 className="flex items-center" style={{ gap: 8, margin: 0, fontSize: 14, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>
                  <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={26} color={cab.color} />
                  {cab.name}
                </h3>
                {list.length === 0
                  ? <p style={{ margin: '4px 0 0 34px', fontSize: 13, color: CK.muted }}>No chair yet.</p>
                  : <ul style={{ listStyle: 'none', margin: '2px 0 0', padding: 0 }}>{list.map((m) => <PersonLine key={m.id} name={m.display_name} sub={m.email} picture={m.picture_url} />)}</ul>}
              </div>
            );
          })}
          {looseChairs.length > 0 && (
            <div style={{ minWidth: 0 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 800, color: CK.ink }}>No cabinet</h3>
              <ul style={{ listStyle: 'none', margin: '2px 0 0', padding: 0 }}>{looseChairs.map((m) => <PersonLine key={m.id} name={m.display_name} sub={m.email} picture={m.picture_url} />)}</ul>
            </div>
          )}
        </div>
      </Panel>

      <p className="flex items-center flex-wrap" style={{ gap: 7, margin: '14px 2px 0', fontSize: 13, color: CK.inkSoft }}>
        <Newspaper size={15} strokeWidth={1.5} aria-hidden />
        {pressCommittees === 0
          ? <>Your conference has no press committee, so this crisis has no press until you add one{role === 'organiser' ? <> in <Link href={manageHref} style={{ fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Manage, Committees</Link></> : ' in Manage, Committees'}.</>
          : <>Press comes from your conference’s press committee{pressCount > 0 ? `: ${pressCount} so far` : ''}.</>}
      </p>
      <p className="flex items-center" style={{ gap: 7, margin: '6px 2px 0', fontSize: 13, color: CK.inkSoft }}>
        <UsersRound size={15} strokeWidth={1.5} aria-hidden />
        Delegates are put on their characters later, from Staff and access.
      </p>

      {adding && <AddPersonDialog initialRole={adding} onDone={() => setAdding(null)} onAdded={reloadCore} onInvited={loadInvites} />}
    </div>
  );
}
