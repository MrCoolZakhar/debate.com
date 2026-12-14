'use client';
// Gavelling Crisis, set-up step 5: the team, built like the Staff page (round 2, owner, 14 Dec 2026): the same pictures, the same
// groups and the same person pop-up (the components come from command/StaffPage). A Crisis Director is the one thing required;
// assistant directors and backroomers are optional, and each cabinet shows its chairs (they come from Manage, Committees) as small
// pictures in its header. Press is not added here: it is the conference's own press committee (the database brings its seat holders
// and chairs into the crisis, docs/crisis/sql/064), so this step only says where it comes from. "Make me the Crisis Director"
// adds the signed-in account as a director (crisis_add_member); "Add person" is the existing Staff dialog (it adds
// someone or sends an email invite). A pending invite shows as a dashed picture.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Gavel, Inbox, Landmark, Newspaper, UserRoundPlus, UsersRound } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { addMember, crisisError, listStaffInvites, syncRoster, type StaffInviteRow } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive } from '@/lib/crisis/live';
import { serverNow } from '@/lib/serverClock';
import type { Member } from '@/lib/crisis/types';
import { Btn, CK } from '../../crisisKit';
import { useCrisis, usePresencePoll } from '../../[conference]/[crisis]/CrisisContext';
import { AddPersonDialog, CabinetHead, InviteTile, PendingDialog, PersonDialog, PersonTile, Section } from '../command/StaffPage';
import { StepHeading } from './setupFlowKit';

const KEY = 'crisis-setup';
type MemberRole = Member['role'];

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

export default function StepTeam() {
  const { ref, core, conference, role, displayName, memberId, reloadCore } = useCrisis();
  const { user, profile } = useAuth();
  usePresencePoll();
  const [invites, setInvites] = useState<StaffInviteRow[]>([]);
  const [adding, setAdding] = useState<MemberRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => serverNow());
  // The person (or pending invite) whose pop-up is open. Never two pop-ups at once.
  const [person, setPerson] = useState<string | null>(null);
  const [inviteId, setInviteId] = useState<string | null>(null);
  useEffect(() => { const t = window.setInterval(() => setNow(serverNow()), 30_000); return () => window.clearInterval(t); }, []);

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
  const cabinetColor = useMemo(() => new Map(core.cabinets.map((c) => [c.id, c.color])), [core.cabinets]);
  const charById = useMemo(() => new Map(core.characters.map((c) => [c.id, c])), [core.characters]);
  const seatInvite = useMemo(() => new Map(invites.filter((i) => i.member_id).map((i) => [i.member_id as string, i])), [invites]);
  const pending = invites.filter((i) => !i.member_id);

  const tile = (m: Member) => (
    <PersonTile
      key={m.id}
      m={m}
      now={now}
      isMe={m.id === memberId}
      character={m.character_id ? charById.get(m.character_id) : undefined}
      color={m.cabinet_id ? cabinetColor.get(m.cabinet_id) : undefined}
      invite={seatInvite.get(m.id)}
      onOpen={() => { setInviteId(null); setPerson(m.id); }}
    />
  );

  const chairs = byRole.get('chair') ?? [];
  const cabinetIds = new Set(core.cabinets.map((c) => c.id));
  const looseChairs = chairs.filter((m) => !m.cabinet_id || !cabinetIds.has(m.cabinet_id));
  const pressCount = (byRole.get('press') ?? []).length;
  const directors = [...(byRole.get('director') ?? []), ...(byRole.get('assistant_director') ?? [])];
  const backroomers = byRole.get('backroomer') ?? [];
  const hasDirector = (byRole.get('director') ?? []).length > 0;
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
  const card = { background: CK.card, borderRadius: 22, boxShadow: CK.shadow, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' } as const;
  const openChair = (id: string) => { setInviteId(null); setPerson(id); };

  return (
    <div>
      <StepHeading title="Your Team" line="Every crisis needs a Crisis Director. Everyone else is optional, and you can add them any time." />

      <div className="flex flex-wrap" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div style={{ ...card, flex: '1 1 300px', maxWidth: 460, padding: '14px 16px', background: hasDirector ? CK.card : CK.redWash }}>
          <div className="flex flex-col" style={{ gap: 18 }}>
            <Section
              icon={<Landmark size={16} strokeWidth={1.5} />}
              title="Directors"
              count={directors.length}
              onAdd={() => setAdding(hasDirector ? 'assistant_director' : 'director')}
              addHint={hasDirector ? 'Add an assistant director' : 'Invite the Crisis Director'}
              empty={<span style={{ color: CK.red, fontWeight: 700 }}>A Crisis Director is required.</span>}
            >
              {directors.map(tile)}
            </Section>
            {!hasDirector && (
              <div className="flex items-center flex-wrap" style={{ gap: 8 }}>
                {myEmail && myName && (
                  <Btn tone="red" icon={<Gavel size={15} strokeWidth={1.5} aria-hidden />} disabled={busy} onClick={() => { void makeMe(); }}>
                    {busy ? 'Adding you' : 'Make me the Crisis Director'}
                  </Btn>
                )}
                {role === 'organiser' && <span style={{ fontSize: 13, color: CK.inkSoft }}>Until then you run the crisis as the organiser.</span>}
              </div>
            )}
            <Section icon={<Inbox size={16} strokeWidth={1.5} />} title="Backroomers" count={backroomers.length} onAdd={() => setAdding('backroomer')} addHint="Add a backroomer" empty="No backroomers yet. They answer the directives.">
              {backroomers.map(tile)}
            </Section>
            {pending.length > 0 && (
              <Section icon={<UserRoundPlus size={16} strokeWidth={1.5} />} title="Invited" count={pending.length}>
                {pending.map((i) => <InviteTile key={i.id} invite={i} now={now} onOpen={() => { setPerson(null); setInviteId(i.id); }} />)}
              </Section>
            )}
          </div>
        </div>

        {core.cabinets.map((cab) => (
          <div key={cab.id} style={{ ...card, flex: '1 1 300px', borderTop: `4px solid ${cab.color}` }}>
            <CabinetHead cab={cab} chairs={chairs.filter((m) => m.cabinet_id === cab.id)} manageHref={manageHref} onOpenChair={openChair} />
          </div>
        ))}

        {looseChairs.length > 0 && (
          <div style={{ ...card, flex: '1 1 300px', padding: '14px 16px' }}>
            <Section icon={<Gavel size={16} strokeWidth={1.5} />} title="Chairs, No Cabinet" count={looseChairs.length}>{looseChairs.map(tile)}</Section>
          </div>
        )}
      </div>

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
      {person && <PersonDialog memberId={person} invite={seatInvite.get(person)} now={now} onInvited={loadInvites} onClose={() => setPerson(null)} />}
      {inviteId && pending.some((i) => i.id === inviteId) && (
        <PendingDialog invite={pending.find((i) => i.id === inviteId) as StaffInviteRow} now={now} onChanged={loadInvites} onClose={() => setInviteId(null)} />
      )}
    </div>
  );
}
