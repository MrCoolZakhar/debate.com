'use client';
// Gavelling Crisis: Staff and Access (Crisis Director). Everyone in the crisis as pictures grouped by role: the director and assistants,
// backroomers, press, then each cabinet's chairs and delegates, and the delegates still waiting for a character. A press on a picture
// opens that person: change their role, cabinet or character, make a personal code and password, send an invite, remove them. A
// hover says how they get in and when they were last seen. The Assign a backroomer row of each cabinet sets the responsible
// backroomer for the whole cabinet at once. One screen: the columns scroll inside their own cards.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Copy, Gavel, Hourglass, Inbox, KeyRound, Landmark, Mail, Newspaper, Plus, Skull, UserRoundPlus, UsersRound, X } from 'lucide-react';
import GSelect, { type GSelectOption } from '@/components/GSelect';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { addMember, cancelStaffInvite, crisisError, inviteStaff, issueCode, listStaffInvites, removeMember, saveCharacter, saveMember, setMemberEmail, type StaffInviteRole, type StaffInviteRow } from '@/lib/crisis/api';
import { useCrisisLive, useSingleFlight } from '@/lib/crisis/live';
import { ROLE_LABEL, type Cabinet, type Character, type Member } from '@/lib/crisis/types';
import SpareOffer, { AssignSpareDelegate, freeCharacters, isGoneStatus, isSpareDelegate } from '../character/SpareOffer';
import { delegateLabel, nameIsCharacter } from '../character/delegateName';
import { SWAP_DELEGATES_DB, swapDelegateCharacters } from '@/lib/crisis/placeDelegate';
import { STATUS_WORD } from '../character/characterStatus';
import { Avatar, Btn, CK, cabinetTint, fieldStyle, agoLabel } from '../../crisisKit';
import { useCrisis, usePresencePoll } from '../../[conference]/[crisis]/CrisisContext';
import { ConfirmInline, copyText, DirectorOnlyCard, Labelled, responsibleMembers } from './setupKit';
import PageTitle from './crisisPageTitle';
import CrisisDialog from '../delegate/CrisisDialog';
import { serverNow } from '@/lib/serverClock';

type MemberRole = Member['role'];
const ROLE_OPTIONS: GSelectOption<MemberRole>[] = (['director', 'assistant_director', 'backroomer', 'chair', 'press', 'delegate'] as MemberRole[])
  .map((r) => ({ value: r, label: ROLE_LABEL[r] }));
// Press comes from the conference's press committee (SQL 064), so nobody is added as press by hand.
const ADD_ROLE_OPTIONS = ROLE_OPTIONS.filter((o) => o.value !== 'press');

export default function StaffPage() {
  const v = useCrisis();
  if (!v.director) return <DirectorOnlyCard title="Staff and Access" />;
  return <StaffBody />;
}

interface Issued { code: string; password: string }

/** One row of the page's columns: a small title with an icon, a plus to add someone, and the pictures. */
function Section({ icon, title, count, onAdd, addHint, children, empty }: {
  icon: ReactNode; title: string; count?: number; onAdd?: () => void; addHint?: string; children?: ReactNode; empty?: ReactNode;
}) {
  return (
    <section style={{ minWidth: 0 }}>
      <div className="flex items-center" style={{ gap: 7, margin: '0 0 8px', color: CK.inkSoft }}>
        <span aria-hidden style={{ color: CK.red, lineHeight: 0 }}>{icon}</span>
        <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: CK.ink }}>{title}</h3>
        {count !== undefined && <b style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums', color: CK.inkSoft }}>{count}</b>}
        <span className="flex-1" />
        {onAdd && (
          <HoverHint text={addHint ?? 'Add a person'}>
            <button
              type="button"
              onClick={onAdd}
              aria-label={addHint ?? 'Add a person'}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.94] transition-transform"
              style={{ border: 0, cursor: 'pointer', width: 28, height: 28, borderRadius: 9, display: 'grid', placeItems: 'center', background: CK.card, color: CK.forest, boxShadow: CK.shadowSm }}
            >
              <Plus size={15} strokeWidth={1.5} aria-hidden />
            </button>
          </HoverHint>
        )}
      </div>
      {count === 0 && empty ? <p style={{ margin: 0, fontSize: 13, color: CK.inkSoft }}>{empty}</p> : <div style={{ display: 'grid', gap: '12px 4px', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))' }}>{children}</div>}
    </section>
  );
}

/** A person as their picture with the name beneath. A green dot says they are online; a skull, that their character is gone. */
function PersonTile({ m, now, isMe, character, color, invite, onOpen }: {
  m: Member; now: number; isMe: boolean; character?: Character; color?: string; invite?: StaffInviteRow; onOpen: () => void;
}) {
  const delegate = m.role === 'delegate';
  const online = !!m.last_seen_at && now - new Date(m.last_seen_at).getTime() < 3 * 60_000;
  const gone = delegate && !!character && isGoneStatus(character.status);
  const noWay = !m.user_id && !m.access_code && !invite;
  const unnamed = delegate && !!character && nameIsCharacter(m, character);
  const seen = online ? 'Online now' : m.last_seen_at ? `Last seen ${agoLabel(m.last_seen_at, now)}` : 'Never seen';
  const access = m.user_id ? 'Gets in with a Gavelling account' : m.access_code ? 'Gets in with a personal code' : invite ? 'Invite sent' : 'No way in yet';
  const sub = delegate ? (character ? character.name : 'Waiting for a character') : m.role === 'assistant_director' ? 'Assistant' : isMe ? 'You' : '';
  const hint = [unnamed ? 'Name not set' : m.display_name, ROLE_LABEL[m.role], gone && character ? STATUS_WORD[character.status] : '', access, seen].filter(Boolean).join('. ');
  return (
    <HoverHint text={hint}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${m.display_name}, ${ROLE_LABEL[m.role]}. Open`}
        className="flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform hover:-translate-y-px"
        style={{ gap: 5, border: 0, background: 'transparent', cursor: 'pointer', padding: 2, borderRadius: 14, fontFamily: CK.font, color: CK.ink, minWidth: 0, width: '100%' }}
      >
        <span style={{ position: 'relative', lineHeight: 0, display: 'inline-block', filter: gone ? 'grayscale(0.7)' : undefined }}>
          <Avatar name={m.display_name} src={delegate ? character?.picture_url ?? null : m.picture_url} size={60} color={color ?? CK.forest2} />
          {online && <span aria-hidden style={{ position: 'absolute', right: 1, bottom: 1, width: 13, height: 13, borderRadius: '50%', background: CK.ok, boxShadow: '0 0 0 2px #FFFFFF' }} />}
          {gone && (
            <span aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: 60, height: 60, display: 'grid', placeItems: 'center', color: '#FFFFFF' }}>
              <span style={{ width: 30, height: 30, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'rgba(28,20,16,0.62)' }}><Skull size={17} strokeWidth={1.5} /></span>
            </span>
          )}
        </span>
        <b style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'anywhere', color: unnamed ? CK.red : CK.ink }}>{unnamed ? 'Name not set' : m.display_name}</b>
        {sub && <span style={{ fontSize: 11.5, lineHeight: 1.2, textAlign: 'center', color: CK.inkSoft, overflowWrap: 'anywhere' }}>{sub}</span>}
        {noWay && <span style={{ fontSize: 11.5, fontWeight: 700, lineHeight: 1.2, color: CK.red }}>No way in</span>}
      </button>
    </HoverHint>
  );
}

/** Someone invited by email who has not accepted yet: a dashed picture. */
function InviteTile({ invite, now, onOpen }: { invite: StaffInviteRow; now: number; onOpen: () => void }) {
  const name = invite.invited_name || invite.email;
  const sent = agoLabel(invite.created_at, now);
  return (
    <HoverHint text={`${name}. ${invite.role === 'assistant_director' ? 'Assistant Crisis Director' : ROLE_LABEL[invite.role as MemberRole] ?? 'Invited'}. Invite sent${sent ? ` ${sent}` : ''}`}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}, invited. Open`}
        className="flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform hover:-translate-y-px"
        style={{ gap: 5, border: 0, background: 'transparent', cursor: 'pointer', padding: 2, borderRadius: 14, fontFamily: CK.font, color: CK.ink, minWidth: 0, width: '100%' }}
      >
        <span aria-hidden style={{ width: 60, height: 60, borderRadius: '50%', display: 'grid', placeItems: 'center', border: `1.5px dashed ${CK.muted}`, color: CK.muted, background: CK.card }}>
          <Mail size={22} strokeWidth={1.5} />
        </span>
        <b style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.2, textAlign: 'center', overflowWrap: 'anywhere' }}>{name}</b>
        <span style={{ fontSize: 11.5, lineHeight: 1.2, textAlign: 'center', color: CK.inkSoft }}>{ROLE_LABEL[invite.role as MemberRole] ?? 'Invited'}</span>
      </button>
    </HoverHint>
  );
}

function StaffBody() {
  const { ref, core, memberId, reloadCore, conference } = useCrisis();
  usePresencePoll(); // the online dots: a heartbeat no longer pings the live channel
  const [invites, setInvites] = useState<StaffInviteRow[]>([]);
  const readInvites = useCallback(async () => {
    try {
      setInvites(await listStaffInvites(ref));
    } catch (e) {
      // A failed read keeps the list on screen and says so once.
      notifyErr(crisisError(e, 'Could not load the pending invites.'), 'crisis-staff-invites');
    }
  }, [ref]);
  const loadInvites = useSingleFlight(readInvites);
  useEffect(() => {
    const t = window.setTimeout(() => { void loadInvites(); }, 0);
    return () => window.clearTimeout(t);
  }, [loadInvites]);
  // The same live channel the page already uses: an invite sent, cancelled or accepted pings crisis_staff_invites (and crisis_members).
  useCrisisLive(ref.id, ['crisis_staff_invites', 'crisis_members'], () => { void loadInvites(); });
  const [now, setNow] = useState(() => serverNow());
  const [showAdd, setShowAdd] = useState(false);
  // The role the Add person pop-up opens on (a section's own plus picks its role).
  const [addRole, setAddRole] = useState<MemberRole>('backroomer');
  const [showAddSpare, setShowAddSpare] = useState(false);
  const [issued, setIssued] = useState<Record<string, Issued>>({});
  // The person (or pending invite) whose pop-up is open. Never two pop-ups at once.
  const [person, setPerson] = useState<string | null>(null);
  const [inviteId, setInviteId] = useState<string | null>(null);
  useEffect(() => { const t = window.setInterval(() => setNow(serverNow()), 30_000); return () => window.clearInterval(t); }, []);

  const cabinetColor = useMemo(() => new Map(core.cabinets.map((c) => [c.id, c.color])), [core.cabinets]);
  const charById = useMemo(() => new Map(core.characters.map((c) => [c.id, c])), [core.characters]);
  // A seat's own invite (part 46): shown on that person's dialog, never as a separate pending picture.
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
  const add = (role: MemberRole) => { setAddRole(role); setShowAdd(true); };

  const byRole = (...roles: MemberRole[]) => core.members.filter((m) => roles.includes(m.role));
  const directors = byRole('director', 'assistant_director');
  const backroomers = byRole('backroomer');
  const press = byRole('press');
  const spareDelegates = core.members.filter(isSpareDelegate);
  const cabinetIds = new Set(core.cabinets.map((c) => c.id));
  // Chairs and delegates whose cabinet is not one of this crisis's: kept in a column of their own so nobody is lost.
  const looseChairs = byRole('chair').filter((m) => !m.cabinet_id || !cabinetIds.has(m.cabinet_id));
  const looseDelegates = byRole('delegate').filter((m) => !isSpareDelegate(m) && (!m.cabinet_id || !cabinetIds.has(m.cabinet_id)));
  const colMax = 'calc(100dvh - 150px)';
  const card = { background: CK.card, borderRadius: 22, boxShadow: CK.shadow, minWidth: 0, maxHeight: colMax, display: 'flex', flexDirection: 'column', overflow: 'hidden' } as const;
  const chairsEmpty = (
    <>No chairs yet. Add them in <Link href={`/manage/${conference.slug}/committees`} style={{ fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Manage, Committees</Link>.</>
  );

  return (
    <div style={{ fontFamily: CK.font }}>
      <PageTitle title="Staff and Access" right={<Btn icon={<UserRoundPlus size={15} strokeWidth={1.5} />} onClick={() => add('backroomer')}>Add person</Btn>} />

      {showAdd && <AddPersonDialog initialRole={addRole} onDone={() => { setShowAdd(false); }} onAdded={reloadCore} onInvited={loadInvites} />}
      {person && (
        <PersonDialog
          memberId={person}
          invite={seatInvite.get(person)}
          issued={issued[person]}
          now={now}
          onInvited={loadInvites}
          onIssued={(i) => setIssued((p) => ({ ...p, [person]: i }))}
          onClearIssued={() => setIssued((p) => { const n = { ...p }; delete n[person]; return n; })}
          onClose={() => setPerson(null)}
        />
      )}
      {inviteId && pending.some((i) => i.id === inviteId) && (
        <PendingDialog invite={pending.find((i) => i.id === inviteId) as StaffInviteRow} now={now} onChanged={loadInvites} onClose={() => setInviteId(null)} />
      )}

      <div className="flex flex-wrap" style={{ gap: 12, alignItems: 'flex-start' }}>
        <div style={{ ...card, flex: '1 1 300px', maxWidth: 460, padding: '14px 16px' }}>
          <div className="flex flex-col" style={{ gap: 18, overflowY: 'auto', minHeight: 0 }}>
            <Section icon={<Landmark size={16} strokeWidth={1.5} />} title="Directors" count={directors.length} onAdd={() => add('assistant_director')} addHint="Add an assistant director" empty="No directors yet.">
              {directors.map(tile)}
            </Section>
            <Section icon={<Inbox size={16} strokeWidth={1.5} />} title="Backroomers" count={backroomers.length} onAdd={() => add('backroomer')} addHint="Add a backroomer" empty="No backroomers yet. They answer the directives.">
              {backroomers.map(tile)}
            </Section>
            {press.length > 0 && (
              <Section icon={<Newspaper size={16} strokeWidth={1.5} />} title="Press" count={press.length}>
                {press.map(tile)}
              </Section>
            )}
            {pending.length > 0 && (
              <Section icon={<Mail size={16} strokeWidth={1.5} />} title="Invited" count={pending.length}>
                {pending.map((i) => <InviteTile key={i.id} invite={i} now={now} onOpen={() => { setPerson(null); setInviteId(i.id); }} />)}
              </Section>
            )}
            <Section
              icon={<Hourglass size={16} strokeWidth={1.5} />}
              title="Spare Delegates"
              count={spareDelegates.length}
              onAdd={() => setShowAddSpare((x) => !x)}
              addHint={showAddSpare ? 'Close' : 'Add a spare delegate'}
              empty="Delegates with no character yet. Add a few so a character can be filled in a moment."
            >
              {spareDelegates.map(tile)}
            </Section>
            {showAddSpare && <AddSpareDelegate onDone={() => setShowAddSpare(false)} onAdded={reloadCore} />}
            {spareDelegates.length > 0 && <CharactersNobodyPlays />}
          </div>
        </div>

        {core.cabinets.map((cab) => {
          const chairs = byRole('chair').filter((m) => m.cabinet_id === cab.id);
          const delegates = byRole('delegate').filter((m) => !isSpareDelegate(m) && m.cabinet_id === cab.id);
          return (
            <div key={cab.id} style={{ ...card, flex: '1 1 340px', borderTop: `4px solid ${cab.color}` }}>
              <div className="flex items-center" style={{ gap: 10, padding: '10px 14px', background: cabinetTint(cab.color, 0.08), flex: 'none' }}>
                <Avatar name={cab.short_name || cab.name} src={cab.logo_url} size={38} color={cab.color} />
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere', minWidth: 0 }}>{cab.name}</h2>
              </div>
              <div className="flex flex-col" style={{ gap: 18, padding: '14px 16px', overflowY: 'auto', minHeight: 0 }}>
                <Section icon={<Gavel size={16} strokeWidth={1.5} />} title="Chairs" count={chairs.length} empty={chairsEmpty}>
                  {chairs.map(tile)}
                </Section>
                <Section icon={<UsersRound size={16} strokeWidth={1.5} />} title="Delegates" count={delegates.length} onAdd={() => add('delegate')} addHint="Add a delegate" empty="No delegates with a character yet. Bring them in from Characters, or add them here.">
                  {delegates.map(tile)}
                </Section>
                <AssignBackroomerRow cab={cab} />
              </div>
            </div>
          );
        })}

        {(looseChairs.length > 0 || looseDelegates.length > 0) && (
          <div style={{ ...card, flex: '1 1 300px', padding: '14px 16px' }}>
            <div className="flex flex-col" style={{ gap: 18, overflowY: 'auto', minHeight: 0 }}>
              {looseChairs.length > 0 && <Section icon={<Gavel size={16} strokeWidth={1.5} />} title="Chairs, No Cabinet" count={looseChairs.length}>{looseChairs.map(tile)}</Section>}
              {looseDelegates.length > 0 && <Section icon={<UsersRound size={16} strokeWidth={1.5} />} title="Delegates, No Cabinet" count={looseDelegates.length}>{looseDelegates.map(tile)}</Section>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────── One person, in a pop-up ───────────

function PersonDialog({ memberId, invite, issued, now, onInvited, onIssued, onClearIssued, onClose }: {
  memberId: string; invite?: StaffInviteRow; issued?: Issued; now: number; onInvited: () => Promise<void>; onIssued: (i: Issued) => void; onClearIssued: () => void; onClose: () => void;
}) {
  const { core, memberId: me } = useCrisis();
  const m = core.members.find((x) => x.id === memberId) ?? null;
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  // Removed (here or elsewhere): the pop-up has nobody to show.
  useEffect(() => { if (!m) closeRef.current(); }, [m]);
  const [spareOpen, setSpareOpen] = useState(false);
  if (!m) return null;
  const delegate = m.role === 'delegate';
  const character = m.character_id ? core.characters.find((c) => c.id === m.character_id) : undefined;
  const cab = core.cabinets.find((c) => c.id === m.cabinet_id);
  const needsSpare = delegate && !!character && isGoneStatus(character.status);
  const spare = isSpareDelegate(m);
  const online = !!m.last_seen_at && now - new Date(m.last_seen_at).getTime() < 3 * 60_000;
  const seen = online ? null : m.last_seen_at ? agoLabel(m.last_seen_at, now) : 'Never';
  return (
    <CrisisDialog title={m.display_name} onClose={onClose} width={640}>
      <div className="flex flex-col" style={{ gap: 12, fontFamily: CK.font }}>
        <div className="flex items-center" style={{ gap: 14 }}>
          <Avatar name={m.display_name} src={delegate ? character?.picture_url ?? null : m.picture_url} size={64} color={cab?.color ?? CK.forest2} />
          <div style={{ minWidth: 0, flex: 1, display: 'grid', gap: 2, fontSize: 13.5, color: CK.inkSoft }}>
            <b style={{ fontSize: 14.5, color: CK.ink }}>{ROLE_LABEL[m.role]}{cab ? `, ${cab.name}` : ''}{character ? `, ${character.name}` : ''}</b>
            <span>{accessText(m, invite)}</span>
            <span>
              {online ? (
                <span className="inline-flex items-center gap-1.5" style={{ fontWeight: 700, color: CK.ok }}><span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: CK.ok }} />Online</span>
              ) : `Last seen: ${seen}`}
            </span>
            {needsSpare && character && <b style={{ color: CK.danger }}>{character.name}: {STATUS_WORD[character.status]}</b>}
          </div>
          {needsSpare && <Btn tone="ghost" size="sm" icon={<UserRoundPlus size={13} strokeWidth={1.5} />} onClick={() => setSpareOpen((x) => !x)} aria-expanded={spareOpen}>{spareOpen ? 'Close' : 'Give a spare'}</Btn>}
          {spare && <Btn size="sm" icon={<UserRoundPlus size={13} strokeWidth={1.5} />} onClick={() => setSpareOpen((x) => !x)} aria-expanded={spareOpen}>{spareOpen ? 'Close' : 'Give a character'}</Btn>}
        </div>
        {spareOpen && needsSpare && character && <SpareOffer delegate={m} char={character} onDone={() => setSpareOpen(false)} onNotNow={() => setSpareOpen(false)} />}
        {spareOpen && spare && <SpareOffer delegate={m} onDone={() => setSpareOpen(false)} onNotNow={() => setSpareOpen(false)} />}
        <PersonPanel m={m} isMe={m.id === me} issued={issued} invite={invite} onInvited={onInvited} onIssued={onIssued} onClearIssued={onClearIssued} onClose={onClose} />
      </div>
    </CrisisDialog>
  );
}

// ─────────── A pending invite, in a pop-up ───────────

/** Someone invited by email who has not accepted yet: Resend and Cancel. */
function PendingDialog({ invite, now, onChanged, onClose }: { invite: StaffInviteRow; now: number; onChanged: () => Promise<void>; onClose: () => void }) {
  const { ref } = useCrisis();
  const [busy, setBusy] = useState<'resend' | 'cancel' | null>(null);
  const [ask, setAsk] = useState(false);
  const name = invite.invited_name || invite.email;
  const sent = agoLabel(invite.created_at, now);

  const resend = async () => {
    if (busy) return;
    setBusy('resend');
    try {
      const r = await inviteStaff(ref, { role: invite.role as StaffInviteRole, email: invite.email, name: invite.invited_name });
      if (!r.ok) {
        notifyErr(r.reason === 'already_member' ? `${invite.email} is already in this crisis.` : 'That does not look like an email address.', 'crisis-staff');
      } else notifyOk('Invite sent again', 'crisis-staff');
      await onChanged();
    } catch (e) { notifyErr(crisisError(e, 'Could not send the invite again.'), 'crisis-staff'); }
    finally { setBusy(null); }
  };

  const cancel = async () => {
    if (busy) return;
    setBusy('cancel');
    try {
      await cancelStaffInvite(ref, invite.id);
      notifyOk('Invite cancelled', 'crisis-staff');
      await onChanged();
      onClose();
    } catch (e) { notifyErr(crisisError(e, 'Could not cancel this invite.'), 'crisis-staff'); setBusy(null); setAsk(false); }
  };

  return (
    <CrisisDialog title={name} onClose={onClose} width={520}>
      <div className="flex flex-col" style={{ gap: 12, fontFamily: CK.font }}>
        <div className="flex items-center" style={{ gap: 14 }}>
          <span aria-hidden style={{ width: 64, height: 64, borderRadius: '50%', display: 'grid', placeItems: 'center', border: `1.5px dashed ${CK.muted}`, color: CK.muted, background: CK.card, flex: 'none' }}><Mail size={26} strokeWidth={1.5} /></span>
          <p style={{ margin: 0, fontSize: 13.5, color: CK.ink, lineHeight: 1.45 }}>
            {ROLE_LABEL[invite.role as MemberRole] ?? 'Invited'}. Invite sent to <b style={{ overflowWrap: 'anywhere' }}>{invite.email}</b>{sent ? `, ${sent}` : ''}. They join on their Gavelling account once they accept.
          </p>
        </div>
        {ask && (
          <ConfirmInline
            text={`Cancel the invite for ${name}? The link in their email stops working.`}
            confirmLabel="Yes"
            keepLabel="No"
            busy={busy === 'cancel'}
            onConfirm={() => void cancel()}
            onCancel={() => setAsk(false)}
          />
        )}
        <div className="flex items-center flex-wrap gap-2">
          <Btn size="sm" icon={<Mail size={14} strokeWidth={1.5} />} onClick={() => void resend()} disabled={busy !== null}>{busy === 'resend' ? 'Sending' : 'Resend invite'}</Btn>
          <Btn tone="danger" size="sm" icon={<X size={14} strokeWidth={1.5} />} onClick={() => setAsk(true)} disabled={busy !== null || ask}>Cancel invite</Btn>
          <span className="flex-1" />
          <Btn tone="ghost" size="sm" onClick={onClose}>Done</Btn>
        </div>
      </div>
    </CrisisDialog>
  );
}

/** Characters with nobody playing them: each can be given to a spare delegate in place. Folded until opened (there can be many). */
function CharactersNobodyPlays() {
  const { core } = useCrisis();
  const [open, setOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const free = useMemo(() => freeCharacters(core.characters, core.members), [core.characters, core.members]);
  if (free.length === 0) return null;
  return (
    <section style={{ minWidth: 0 }}>
      <button
        type="button"
        onClick={() => setOpen((x) => !x)}
        aria-expanded={open}
        className="flex items-center w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
        style={{ gap: 7, border: 0, background: 'transparent', cursor: 'pointer', padding: 0, fontFamily: CK.font, textAlign: 'left' }}
      >
        <span aria-hidden style={{ color: CK.red, lineHeight: 0 }}><UsersRound size={16} strokeWidth={1.5} /></span>
        <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 800, color: CK.ink }}>Characters Nobody Plays</h3>
        <b style={{ fontSize: 13, fontVariantNumeric: 'tabular-nums', color: CK.inkSoft }}>{free.length}</b>
        <span className="flex-1" />
        <ChevronDown size={15} strokeWidth={1.5} aria-hidden style={{ transform: open ? 'rotate(180deg)' : undefined, color: CK.inkSoft }} />
      </button>
      {open && (
        <div style={{ marginTop: 6 }}>
          {free.map((c) => {
            const cab = core.cabinets.find((x) => x.id === c.cabinet_id);
            return (
              <div key={c.id} style={{ borderTop: `1px solid ${CK.hair}`, padding: '8px 0' }}>
                <div className="flex items-center" style={{ gap: 10 }}>
                  <Avatar name={c.name} src={c.picture_url} size={38} color={cab?.color ?? CK.red} />
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <b style={{ display: 'block', fontSize: 13.5, fontWeight: 800, overflowWrap: 'anywhere' }}>{c.name}</b>
                    <span style={{ fontSize: 12, color: CK.inkSoft }}>{[cab?.name, c.status === 'spare' ? 'Spare' : null].filter(Boolean).join(', ')}</span>
                  </span>
                  <Btn tone="ghost" size="sm" onClick={() => setOpenId(openId === c.id ? null : c.id)} aria-expanded={openId === c.id}>
                    {openId === c.id ? 'Close' : 'Assign'}
                  </Btn>
                </div>
                {openId === c.id && (
                  <div style={{ marginTop: 8 }}>
                    <AssignSpareDelegate character={c} onDone={() => setOpenId(null)} onBack={() => setOpenId(null)} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** The cabinet taken from the chosen character: shown, not editable. Clear the character to choose a cabinet by hand. */
function CabinetFromCharacter({ cabinet }: { cabinet: Cabinet | undefined }) {
  return (
    <Labelled label="Cabinet" hint="Taken from the character. Clear the character to pick a cabinet by hand.">
      <div className="flex items-center" style={{ ...fieldStyle, gap: 8, background: CK.well, cursor: 'default' }} aria-label="Cabinet, from the character">
        <i aria-hidden style={{ width: 10, height: 10, borderRadius: 3, background: cabinet?.color ?? CK.muted, display: 'inline-block', flex: 'none' }} />
        <span style={{ overflowWrap: 'anywhere', fontWeight: 600 }}>{cabinet?.name ?? 'Not set'}</span>
      </div>
    </Labelled>
  );
}

// ─────────── Add a person ───────────

export function AddPersonDialog({ initialRole = 'backroomer', onDone, onAdded, onInvited }: { initialRole?: MemberRole; onDone: () => void; onAdded: () => Promise<void>; onInvited: () => Promise<void> }) {
  const { ref, core } = useCrisis();
  const [name, setName] = useState('');
  const [role, setRole] = useState<MemberRole>(initialRole);
  const [email, setEmail] = useState('');
  const [cabinet, setCabinet] = useState(core.cabinets.length === 1 ? core.cabinets[0].id : '');
  const [character, setCharacter] = useState('');
  const [busy, setBusy] = useState(false);

  // A new backroomer is invited by email and joins on their Gavelling account: no cabinet here (Assign backroomers sets that), no personal code.
  // Directors and assistants too (part 53): they take the role when they accept with their account.
  const invite = role === 'backroomer' || role === 'director' || role === 'assistant_director';
  const needsCabinet = role !== 'director' && role !== 'assistant_director' && !invite;
  // A delegate's cabinet follows their character (the database keeps them equal): with a character picked it is read only.
  const pickedChar = role === 'delegate' && character ? core.characters.find((c) => c.id === character) : undefined;
  const effectiveCabinet = pickedChar ? pickedChar.cabinet_id ?? '' : cabinet;
  const charOptions: GSelectOption[] = [
    { value: '', label: 'No character yet' },
    ...core.characters
      .filter((c) => c.status !== 'spare' && (!cabinet || c.cabinet_id === cabinet))
      .map((c) => {
        const taken = core.members.find((m) => m.character_id === c.id);
        return { value: c.id, label: c.name, hint: taken ? `Played by ${taken.display_name}` : undefined };
      }),
  ];

  const sendInvite = async (n: string) => {
    const e = email.trim();
    if (!e) { notifyErr('Add their email so we can send the invite.', 'crisis-staff'); return; }
    setBusy(true);
    try {
      const r = await inviteStaff(ref, { role: role as StaffInviteRole, email: e, name: n });
      if (!r.ok) {
        notifyErr(
          r.reason === 'already_member' ? `${e} is already in this crisis as ${ROLE_LABEL[(r.role as MemberRole) ?? 'backroomer'] ?? 'staff'}.`
            : r.reason === 'bad_email' ? 'That does not look like an email address.'
            : 'Pick a role for this person.',
          'crisis-staff',
        );
        return;
      }
      notifyOk('Invite sent', 'crisis-staff');
      await onInvited();
      onDone();
    } catch (err) { notifyErr(crisisError(err, 'Could not send the invite.'), 'crisis-staff'); }
    finally { setBusy(false); }
  };

  const submit = async () => {
    const n = name.trim();
    if (!n || busy) return;
    if (invite) { await sendInvite(n); return; }
    if (role === 'delegate' && core.cabinets.length > 0 && !effectiveCabinet) { notifyErr('Pick a cabinet for the delegate.', 'crisis-staff'); return; }
    setBusy(true);
    try {
      await addMember(ref, {
        role, name: n, email: email.trim() || null,
        cabinetId: needsCabinet && effectiveCabinet ? effectiveCabinet : null,
        characterId: role === 'delegate' && character ? character : null,
      });
      notifyOk(`Added ${n}`, 'crisis-staff');
      await onAdded();
      onDone();
    } catch (e) { notifyErr(crisisError(e, 'Could not add this person.'), 'crisis-staff'); }
    finally { setBusy(false); }
  };

  return (
    <CrisisDialog title="Add Person" onClose={() => { if (!busy) onDone(); }} width={560}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
        <Labelled label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} style={fieldStyle} maxLength={120} aria-label="Name" autoFocus />
        </Labelled>
        <Labelled label="Role">
          <GSelect value={role} onChange={(r) => { setRole(r as MemberRole); if (r !== 'delegate') setCharacter(''); }} options={ADD_ROLE_OPTIONS} aria-label="Role" />
        </Labelled>
        <Labelled
          label={invite ? 'Email' : 'Email (optional)'}
          hint={invite ? 'They get an email invite and join on their Gavelling account.' : 'An email that matches a Gavelling account links that account. Without one, make a personal code afterwards.'}
        >
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" style={fieldStyle} aria-label="Email" required={invite} />
        </Labelled>
        {needsCabinet && core.cabinets.length > 0 && (pickedChar ? (
          <CabinetFromCharacter cabinet={core.cabinets.find((c) => c.id === effectiveCabinet)} />
        ) : (
          <Labelled label="Cabinet">
            <GSelect
              value={cabinet}
              onChange={(c) => { setCabinet(c); setCharacter(''); }}
              options={[...(role === 'delegate' ? [] : [{ value: '', label: 'No cabinet' }]), ...core.cabinets.map((c) => ({ value: c.id, label: c.name }))]}
              placeholder="Pick a cabinet"
              aria-label="Cabinet"
            />
          </Labelled>
        ))}
        {role === 'delegate' && (
          <Labelled label="Character">
            <GSelect value={character} onChange={setCharacter} options={charOptions} aria-label="Character" />
          </Labelled>
        )}
        <div className="flex items-end gap-2" style={{ gridColumn: '1 / -1' }}>
          <Btn
            type="submit"
            disabled={!name.trim() || busy || (invite && !email.trim()) || (role === 'delegate' && core.cabinets.length > 0 && !effectiveCabinet)}
            icon={invite ? <Mail size={15} strokeWidth={1.5} /> : <Plus size={15} strokeWidth={1.5} />}
          >
            {invite ? 'Send invite' : 'Add person'}
          </Btn>
          <Btn type="button" tone="ghost" onClick={onDone} disabled={busy}>Cancel</Btn>
        </div>
      </form>
    </CrisisDialog>
  );
}

// ─────────── Add a spare delegate ───────────

/** A delegate with no character: name, an optional email, a cabinet. They can sign in and wait. */
function AddSpareDelegate({ onDone, onAdded }: { onDone: () => void; onAdded: () => Promise<void> }) {
  const { ref, core } = useCrisis();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [cabinet, setCabinet] = useState(core.cabinets.length === 1 ? core.cabinets[0].id : '');
  const [busy, setBusy] = useState(false);
  const needCabinet = core.cabinets.length > 0 && !cabinet;

  const submit = async () => {
    const n = name.trim();
    if (!n || busy || needCabinet) return;
    setBusy(true);
    try {
      await addMember(ref, { role: 'delegate', name: n, email: email.trim() || null, cabinetId: cabinet || null, characterId: null });
      notifyOk(`Added ${n} as a spare delegate`, 'crisis-staff');
      await onAdded();
      onDone();
    } catch (e) { notifyErr(crisisError(e, 'Could not add this spare delegate.'), 'crisis-staff'); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }} style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', background: CK.well, borderRadius: 16, padding: 12, marginBottom: 12 }}>
      <Labelled label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} style={fieldStyle} maxLength={120} aria-label="Name" autoFocus />
      </Labelled>
      <Labelled label="Email (optional)" hint="An email that matches a Gavelling account links that account. Without one, make a personal code afterwards.">
        <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" style={fieldStyle} aria-label="Email" />
      </Labelled>
      {core.cabinets.length > 0 && (
        <Labelled label="Cabinet" hint="Changes to the character's cabinet once they have one.">
          <GSelect value={cabinet} onChange={setCabinet} options={core.cabinets.map((c) => ({ value: c.id, label: c.name }))} placeholder="Pick a cabinet" aria-label="Cabinet" />
        </Labelled>
      )}
      <div className="flex items-end gap-2" style={{ gridColumn: '1 / -1' }}>
        <Btn type="submit" disabled={!name.trim() || busy || needCabinet} icon={<Plus size={15} strokeWidth={1.5} />}>Add spare delegate</Btn>
        <Btn type="button" tone="ghost" onClick={onDone} disabled={busy}>Cancel</Btn>
      </div>
    </form>
  );
}

// ─────────── Assign a backroomer to a whole cabinet ───────────

/** One compact row at the foot of a cabinet's column: pick a backroomer and give them every character of the cabinet. */
function AssignBackroomerRow({ cab }: { cab: Cabinet }) {
  const { ref, core, reloadCore } = useCrisis();
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const options: GSelectOption[] = responsibleMembers(core.members).map((m) => ({ value: m.id, label: m.display_name, hint: m.role === 'backroomer' ? 'Backroomer' : 'Crisis Director' }));
  const list = core.characters.filter((c) => c.cabinet_id === cab.id);

  const assign = async () => {
    const owner = core.members.find((m) => m.id === pick);
    if (!owner || busy || list.length === 0) return;
    setBusy(true);
    try {
      for (let i = 0; i < list.length; i += 8) {
        await Promise.all(list.slice(i, i + 8).map((c) => saveCharacter(ref, { id: c.id, owner_member_id: owner.id })));
      }
      notifyOk(`${owner.display_name} now answers for ${list.length} ${list.length === 1 ? 'character' : 'characters'}`, 'crisis-staff');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not assign the backroomer.'), 'crisis-staff'); }
    finally { setBusy(false); }
  };

  if (options.length === 0 || list.length === 0) return null;
  return (
    <div className="flex items-center flex-wrap" style={{ gap: 8, background: CK.well, borderRadius: 14, padding: '8px 10px' }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: CK.ink }}>Backroomer for all</span>
      <div style={{ flex: '1 1 150px', minWidth: 0 }}>
        <GSelect value={pick} onChange={setPick} options={options} placeholder="Pick a backroomer" aria-label={`Backroomer for ${cab.name}`} />
      </div>
      <Btn size="sm" onClick={() => { void assign(); }} disabled={!pick || busy}>{busy ? 'Assigning' : `Assign to ${list.length}`}</Btn>
    </div>
  );
}

// ─────────── One person ───────────

function accessText(m: Member, invite?: StaffInviteRow): ReactNode {
  const account = !!m.user_id;
  if (account && m.access_code) return <>Gavelling account and personal code <b style={{ letterSpacing: '0.06em' }}>{m.access_code}</b></>;
  if (account) return 'Gavelling account';
  const invited = invite && (
    <span className="inline-flex items-center gap-1.5" style={{ display: m.access_code ? 'flex' : undefined, fontSize: m.access_code ? 12 : undefined, fontWeight: 700, color: CK.inkSoft }}>
      <Mail size={14} strokeWidth={1.5} aria-hidden />
      Invite sent
    </span>
  );
  if (m.access_code) return <>Personal code <b style={{ letterSpacing: '0.06em' }}>{m.access_code}</b>{invited}</>;
  if (invited) return invited;
  return <span style={{ color: CK.red, fontWeight: 700 }}>No way in yet</span>;
}

function PersonPanel({ m, isMe, issued, invite, onInvited, onIssued, onClearIssued, onClose }: {
  m: Member; isMe: boolean; issued?: Issued; invite?: StaffInviteRow; onInvited: () => Promise<void>; onIssued: (i: Issued) => void; onClearIssued: () => void; onClose: () => void;
}) {
  const { ref, core, reloadCore } = useCrisis();
  const [name, setName] = useState(m.display_name);
  const [role, setRole] = useState<MemberRole>(m.role);
  const [cabinet, setCabinet] = useState(m.cabinet_id ?? '');
  const [character, setCharacter] = useState(m.character_id ?? '');
  const [busy, setBusy] = useState<'save' | 'code' | 'remove' | null>(null);
  const [ask, setAsk] = useState<'remove' | 'reissue' | null>(null);
  const credEl = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const needsCabinet = role !== 'director' && role !== 'assistant_director';
  const pickedChar = role === 'delegate' && character ? core.characters.find((c) => c.id === character) : undefined;
  const effectiveCabinet = pickedChar ? pickedChar.cabinet_id ?? '' : cabinet;
  // A delegate can move to ANY character in ANY cabinet (HultMUN, 23 Nov 2026: characters die and delegates swap often). Their cabinet
  // follows the character (database trigger), so they leave the old cabinet by being given the new character. A character another
  // delegate plays can be picked only while swapping is switched on (SWAP_DELEGATES_DB): then the two delegates trade characters.
  const cabIndex = new Map(core.cabinets.map((c, i) => [c.id, i]));
  const charOptions: GSelectOption[] = [
    { value: '', label: 'No character yet' },
    ...core.characters
      .filter((c) => c.status !== 'spare')
      .sort((a, b) => (cabIndex.get(a.cabinet_id ?? '') ?? 99) - (cabIndex.get(b.cabinet_id ?? '') ?? 99) || a.sort - b.sort || a.name.localeCompare(b.name))
      .map((c) => {
        const taken = core.members.find((x) => x.character_id === c.id && x.id !== m.id && x.role === 'delegate');
        const cabName = core.cabinets.find((x) => x.id === c.cabinet_id)?.name;
        const played = taken ? `Played by ${delegateLabel(taken, c) ?? 'another delegate'}${SWAP_DELEGATES_DB ? ', swap' : ''}` : 'Free';
        return { value: c.id, label: c.name, hint: [cabName, played].filter(Boolean).join(' · '), disabled: !!taken && !SWAP_DELEGATES_DB };
      }),
  ];

  const dirty = name.trim() !== m.display_name || role !== m.role || effectiveCabinet !== (m.cabinet_id ?? '') || character !== (m.character_id ?? '');

  const save = async () => {
    if (busy || !name.trim() || !dirty) return;
    // Someone else plays the character picked: trade characters with them, in one database call (only while swapping is on).
    const occupant = role === 'delegate' && character && character !== m.character_id
      ? core.members.find((x) => x.character_id === character && x.id !== m.id && x.role === 'delegate') ?? null : null;
    if (occupant && !SWAP_DELEGATES_DB) { notifyErr('Someone else plays that character. Pick a free character.', 'crisis-staff'); return; }
    setBusy('save');
    try {
      if (occupant) {
        if (name.trim() !== m.display_name) await saveMember(ref, m.id, { display_name: name.trim() });
        const r = await swapDelegateCharacters(ref, m.id, occupant.id);
        if (!r.ok) { notifyErr('The characters changed while you were choosing. Try again.', 'crisis-staff'); await reloadCore(); return; }
        notifyOk(`${name.trim()} and ${delegateLabel(occupant, null) ?? 'the other delegate'} swapped characters`, 'crisis-staff');
        await reloadCore();
        return;
      }
      await saveMember(ref, m.id, {
        display_name: name.trim(), role, cabinet_id: needsCabinet ? effectiveCabinet || null : null, character_id: role === 'delegate' ? character || null : null,
      });
      notifyOk(role === 'delegate' && character && character !== m.character_id ? `${name.trim()} now plays ${core.characters.find((c) => c.id === character)?.name ?? 'the character'}` : 'Saved', 'crisis-staff');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not save this person.'), 'crisis-staff'); }
    finally { setBusy(null); }
  };

  const makeCode = async () => {
    if (busy) return;
    setAsk(null);
    setBusy('code');
    try {
      const r = await issueCode(ref, m.id);
      onIssued(r);
      notifyOk(m.access_code ? 'New password made' : 'Personal code made', 'crisis-staff');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not make a code for this person.'), 'crisis-staff'); }
    finally { setBusy(null); }
  };

  const remove = async () => {
    if (busy) return;
    setBusy('remove');
    try {
      await removeMember(ref, m.id);
      notifyOk(`Removed ${m.display_name}`, 'crisis-staff');
      await reloadCore();
    } catch (e) { notifyErr(crisisError(e, 'Could not remove this person.'), 'crisis-staff'); setBusy(null); }
  };

  const copyBoth = async () => {
    if (!issued) return;
    const ok = await copyText(`Code: ${issued.code}\nPassword: ${issued.password}`, credEl.current);
    if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 2500); notifyOk('Copied', 'crisis-staff'); }
    else notifyErr('Could not copy. The text is selected, press Cmd or Ctrl C.', 'crisis-staff');
  };

  return (
    <div className="flex flex-col" style={{ gap: 12, marginTop: 10, padding: 12, background: CK.well, borderRadius: 16 }}>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <Labelled label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} style={fieldStyle} maxLength={120} aria-label="Name" />
        </Labelled>
        <Labelled label="Role">
          <GSelect value={role} onChange={(r) => { setRole(r as MemberRole); if (r !== 'delegate') setCharacter(''); }} options={ROLE_OPTIONS} aria-label="Role" disabled={isMe} />
        </Labelled>
        {needsCabinet && core.cabinets.length > 0 && (pickedChar ? (
          <CabinetFromCharacter cabinet={core.cabinets.find((c) => c.id === effectiveCabinet)} />
        ) : (
          <Labelled label="Cabinet">
            <GSelect
              value={cabinet}
              onChange={(c) => { setCabinet(c); setCharacter(''); }}
              options={[...(role === 'delegate' ? [] : [{ value: '', label: 'No cabinet' }]), ...core.cabinets.map((c) => ({ value: c.id, label: c.name }))]}
              placeholder="Pick a cabinet"
              aria-label="Cabinet"
            />
          </Labelled>
        ))}
        {role === 'delegate' && (
          <Labelled label="Character">
            <GSelect value={character} onChange={setCharacter} options={charOptions} aria-label="Character" />
          </Labelled>
        )}
      </div>

      {issued && (
        <div style={{ background: CK.card, borderRadius: 14, padding: 12, boxShadow: `inset 0 0 0 1px ${CK.hair}` }}>
          <div className="flex items-center flex-wrap gap-x-8 gap-y-2">
            <div ref={credEl} className="flex flex-wrap gap-x-8 gap-y-2">
            <div>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: CK.muted }}>Code</p>
              <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: '0.14em', fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{issued.code}</span>
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: CK.muted }}>Password</p>
              <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: '0.14em', fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{issued.password}</span>
            </div>
            </div>
            <Btn tone="ghost" size="sm" icon={copied ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />} onClick={copyBoth}>{copied ? 'Copied' : 'Copy both'}</Btn>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700, color: CK.red }}>Write this down now. The password will not be shown again.</p>
          <p style={{ margin: '4px 0 0', fontSize: 12.5, color: CK.inkSoft }}>They can also enter with their committee&apos;s room code and this password, at gavelling.com/crisis or through /join.</p>
        </div>
      )}

      {ask === 'reissue' && (
        <ConfirmInline
          text={`Make a new password for ${m.display_name}? The old password stops working and they are signed out.`}
          confirmLabel="Make a new password"
          keepLabel="Keep the old one"
          onConfirm={makeCode}
          onCancel={() => setAsk(null)}
        />
      )}
      {ask === 'remove' && (
        <ConfirmInline
          text={`Remove ${m.display_name} from this crisis? Their directives stay, but they can no longer get in.`}
          confirmLabel="Remove"
          busy={busy === 'remove'}
          onConfirm={remove}
          onCancel={() => setAsk(null)}
        />
      )}

      {!m.user_id && m.role !== 'director' && <EmailInvite m={m} invite={invite} onInvited={onInvited} />}

      <div className="flex items-center flex-wrap gap-2">
        <Btn size="sm" onClick={save} disabled={!dirty || !name.trim() || busy !== null}>Save</Btn>
        {/* A backroomer who joined by invite is account-only: no personal code is made for them. Backroomers with a code keep "Make a new password". */}
        {!(m.role === 'backroomer' && !m.access_code && !issued) && (
          <Btn
            tone="ghost"
            size="sm"
            icon={<KeyRound size={14} strokeWidth={1.5} />}
            onClick={() => (m.access_code && !issued ? setAsk('reissue') : void makeCode())}
            disabled={busy !== null}
          >
            {m.access_code ? 'Make a new password' : 'Make a personal code'}
          </Btn>
        )}
        {!isMe && <Btn tone="danger" size="sm" icon={<X size={14} strokeWidth={1.5} />} onClick={() => setAsk('remove')} disabled={busy !== null}>Remove</Btn>}
        <span className="flex-1" />
        <Btn tone="ghost" size="sm" onClick={() => { onClearIssued(); onClose(); }}>Done</Btn>
      </div>
    </div>
  );
}

// ─────────── Email and invite (part 46) ───────────

/** Someone not yet on a Gavelling account: add or change their email and send them an invite to this seat. */
function EmailInvite({ m, invite, onInvited }: { m: Member; invite?: StaffInviteRow; onInvited: () => Promise<void> }) {
  const { ref, reloadCore } = useCrisis();
  const [email, setEmail] = useState(m.email ?? '');
  const [busy, setBusy] = useState<'send' | 'remove' | null>(null);
  const [ask, setAsk] = useState(false);
  const typed = email.trim().toLowerCase();
  const same = !!m.email && typed === m.email.toLowerCase();
  const sent = invite ? agoLabel(invite.created_at, serverNow()) : null;

  const run = async (value: string | null) => {
    if (busy) return;
    setBusy(value ? 'send' : 'remove');
    setAsk(false);
    try {
      const r = await setMemberEmail(ref, m.id, value);
      if (!r.ok) {
        notifyErr(
          r.reason === 'bad_email' ? 'That does not look like an email address.'
            : r.reason === 'already_member' ? `${r.name ?? 'Someone else'} already uses that email in this crisis.`
            : r.reason === 'has_account' ? `${m.display_name} already joined on their Gavelling account.`
            : 'Directors join on their own Gavelling account.',
          'crisis-staff',
        );
        return;
      }
      notifyOk(!r.invited ? 'Email removed' : same && invite ? 'Invite sent again' : 'Invite sent', 'crisis-staff');
      if (!value) setEmail('');
      await Promise.all([onInvited(), reloadCore()]);
    } catch (e) { notifyErr(crisisError(e, 'Could not save the email.'), 'crisis-staff'); }
    finally { setBusy(null); }
  };

  return (
    <div className="flex flex-col" style={{ gap: 10, background: CK.card, borderRadius: 14, padding: 12, boxShadow: `inset 0 0 0 1px ${CK.hair}` }}>
      <form
        onSubmit={(e) => { e.preventDefault(); if (typed) void run(email.trim()); }}
        className="flex items-end flex-wrap gap-2"
      >
        <span style={{ flex: '1 1 240px', minWidth: 0 }}>
          <Labelled label="Email" hint="We email them an invite. Accepting it on their Gavelling account links the account to this seat.">
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" style={fieldStyle} aria-label="Email" maxLength={320} />
          </Labelled>
        </span>
        <Btn type="submit" size="sm" icon={<Mail size={14} strokeWidth={1.5} />} disabled={!typed || busy !== null}>
          {busy === 'send' ? 'Sending' : same && invite ? 'Resend invite' : 'Send invite'}
        </Btn>
        {m.email && <Btn type="button" tone="ghost" size="sm" onClick={() => setAsk(true)} disabled={busy !== null || ask}>Remove email</Btn>}
      </form>
      {invite && (
        <p style={{ margin: 0, fontSize: 13, color: CK.inkSoft, lineHeight: 1.45 }}>
          Invite sent to <b style={{ overflowWrap: 'anywhere', color: CK.ink }}>{invite.email}</b>{sent ? ` ${sent}` : ''}. Sending to a new email stops the old link working.
        </p>
      )}
      {ask && (
        <ConfirmInline
          text={invite ? `Remove the email for ${m.display_name}? The invite link stops working.` : `Remove the email for ${m.display_name}?`}
          confirmLabel="Remove"
          busy={busy === 'remove'}
          onConfirm={() => void run(null)}
          onCancel={() => setAsk(false)}
        />
      )}
    </div>
  );
}
