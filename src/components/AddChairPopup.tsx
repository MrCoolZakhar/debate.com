'use client';

// ── THE ONE WAY TO ADD A CHAIR (Peter, 23 Dec 2026, option B) ────────────────
// One box: type a name and the accepted chairs show, type an email and it becomes an invite.
// Committees, Team and Allocations open `AddChairPopup`; the committee editor, already a
// pop-up, draws the same `AddChairPanel` in place. A chair who is added gets the same
// `chair_assigned` email from every one of them.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PersonFace from '@/components/PersonFace';
import PopupCard, { POPUP_INNER_RADIUS } from '@/components/PopupCard';
import CrispButton from '@/components/CrispButton';
import ProfileLink from '@/components/ProfileLink';
import { ChairTitleChips } from '@/components/conferences/ChairTitlePicker';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { findChairInviteRoleConflict, sendChairInvite, type ChairInviteRoleConflict } from '@/lib/chairInvites';
import { heldUnresolvedMessage, notifyIfNeeded, queueEventEmail } from '@/lib/emailEvents';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import type { ChairTitle } from '@/lib/chairTitles';

export interface AddChairCommittee { id: string; name: string; abbreviation: string | null }

interface Row {
  id: string;
  user_id: string | null;
  status: string;
  invited_name: string | null;
  invited_email: string | null;
  profiles: { display_name: string; email: string; avatar_url: string | null } | null;
}
interface Dais { id: string; name: string; abbreviation: string | null; chair_user_ids: string[] | null }

const EMAIL = /[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/;
const EXPIRED = 'Your session has expired. Please sign in again.';
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const nameOf = (r: Row) => r.profiles?.display_name || r.invited_name || r.invited_email || 'No name yet';
const emailOf = (r: Row) => r.profiles?.email || r.invited_email || '';
const shortOf = (c: { name: string; abbreviation: string | null }) => (c.abbreviation ?? '').trim() || c.name;

const CSS = `
.gv-ac{font-family:var(--font-brand),sans-serif;color:#1C1410}
.gv-ac input{display:block;width:100%;height:48px;padding:0 14px;border:0;border-radius:${POPUP_INNER_RADIUS}px;background:#FAF8F3;box-shadow:inset 0 0 0 1.5px #D8CDB6;font:600 16px var(--font-brand),sans-serif;color:#1C1410;outline:none}
.gv-ac input:focus{box-shadow:inset 0 0 0 2px #1B3828}
.gv-ac input::placeholder{color:#6B5F52;font-weight:500}
.gv-ac ul{list-style:none;margin:10px 0 0;padding:0 2px;max-height:min(46dvh,360px);overflow-y:auto;overscroll-behavior:contain}
.gv-ac-row{display:flex;align-items:center;gap:12px;min-height:58px;padding:7px 4px}
.gv-ac-w{flex:1;min-width:0}
.gv-ac-w b{display:block;font-size:16px;font-weight:800;letter-spacing:-.01em;line-height:1.2;overflow-wrap:anywhere}
.gv-ac-w span{display:block;margin-top:2px;font-size:13.5px;line-height:1.3;color:#5C5248;overflow-wrap:anywhere}
.gv-ac p{margin:12px 4px 2px;font-size:14px;line-height:1.45;color:#5C5248}
.gv-ac-title{margin:2px 4px 6px}
.gv-ac-title b{display:block;margin-bottom:7px;font-size:13.5px;font-weight:700}
.gv-ac-err{color:#8B2020!important;font-weight:700}
.gv-ac-err button{border:0;background:none;padding:0;font:inherit;color:#1C1410;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.gv-ac-err button:focus{outline:none}.gv-ac-err button:focus-visible{outline:2px solid #B6871F;outline-offset:3px;border-radius:4px}
.gv-ac-bone{display:block;height:44px;margin:12px 4px 0;border-radius:12px;background:#F0EADB}
`;

type Conflict = ChairInviteRoleConflict & { email: string; name: string };

export interface AddChairProps {
  conferenceId: string;
  committee: AddChairCommittee;
  /** The page's "this email has no copy of its own" notice (useDraftNotices). */
  pushDraftNotice?: (eventKey: string, outcome: 'unconfigured' | 'sent-default') => void;
  /** A chair was added or invited: read the committee again. */
  onDone: () => void;
}

function useAddChair({ conferenceId, committee, pushDraftNotice, onDone }: AddChairProps) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [daises, setDaises] = useState<Dais[]>([]);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [title, setTitle] = useState<ChairTitle | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const supabase = await getFreshAuthedClient();
      if (!supabase) { setFailed(true); return; }
      const [apps, cms] = await Promise.all([
        fetchAllRows<Row>((from, to) => supabase.from('applications')
          .select('id, user_id, status, invited_name, invited_email, profiles (display_name, email, avatar_url)')
          .eq('conference_id', conferenceId).eq('role', 'chair').in('status', ['accepted', 'assigned'])
          .order('id').range(from, to) as unknown as PromiseLike<{ data: Row[] | null; error: unknown }>),
        supabase.from('conference_committees').select('id, name, abbreviation, chair_user_ids').eq('conference_id', conferenceId),
      ]);
      if (apps.error || cms.error) { setFailed(true); return; }
      setDaises((cms.data ?? []) as Dais[]);
      setRows(apps.data);
    } catch {
      setFailed(true);
    }
  }, [conferenceId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const people = useMemo(() => {
    const here = new Set(daises.find(d => d.id === committee.id)?.chair_user_ids ?? []);
    return (rows ?? [])
      .filter(r => !r.user_id || !here.has(r.user_id))
      .map(r => ({ row: r, chairs: r.user_id ? daises.filter(d => (d.chair_user_ids ?? []).includes(r.user_id as string)).map(shortOf) : [] }))
      .sort((a, b) => a.chairs.length - b.chairs.length || nameOf(a.row).localeCompare(nameOf(b.row)));
  }, [rows, daises, committee.id]);

  const email = text.match(EMAIL)?.[0] ?? null;
  // "Jane Doe jane@school.org": the words around the email are the person's name.
  const typedName = email ? text.replace(email, ' ').replace(/[<>,;"()]/g, ' ').replace(/\s+/g, ' ').trim() : '';
  const needle = fold(email ?? text);
  const shown = needle ? people.filter(p => fold(`${nameOf(p.row)} ${emailOf(p.row)}`).includes(needle)) : people;

  function begin(key: string): boolean {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key); setError('');
    return true;
  }
  function end() { busyRef.current = false; setBusy(null); }

  async function add(r: Row) {
    if (!begin(r.id)) return;
    try {
      const supabase = await getFreshAuthedClient();
      if (!supabase) { setError(EXPIRED); return; }
      const { data, error: rpcError } = await supabase.rpc('accept_chair_application', { p_application_id: r.id, p_committee_id: committee.id });
      if (rpcError) { setError(friendlyError(rpcError, `${nameOf(r)} could not be added. Try again.`)); return; }
      const res = (data ?? null) as { ok?: boolean; message?: string } | null;
      if (!res?.ok) { setError(res?.message || `${nameOf(r)} could not be added. Try again.`); return; }
      notifyOk(`${nameOf(r)} now chairs ${shortOf(committee)}`, 'add-chair');
      try {
        const sent = await queueEventEmail(supabase, conferenceId, 'chair_assigned', [r.id], undefined, { committeeId: committee.id });
        if (pushDraftNotice) notifyIfNeeded(sent, pushDraftNotice);
        const held = heldUnresolvedMessage(sent);
        if (held) notifyErr(held, 'email-held');
      } catch {
        notifyErr(`${nameOf(r)} was added, but their email did not go out`, 'email-held');
      }
      onDone();
    } catch (e) {
      setError(friendlyError(e, `${nameOf(r)} could not be added. Try again.`));
    } finally {
      end();
    }
  }

  async function invite(sure?: Conflict) {
    const to = sure?.email ?? email;
    if (!to || !begin('invite')) return;
    const name = sure?.name ?? typedName;
    try {
      const supabase = await getFreshAuthedClient();
      if (!supabase) { setError(EXPIRED); return; }
      if (!sure) {
        const found = await findChairInviteRoleConflict(supabase, conferenceId, to);
        if (found === 'unchecked') { setError('Could not check their other applications. Try again.'); return; }
        if (found) { setConflict({ ...found, email: to, name }); return; }
      }
      const res = await sendChairInvite(supabase, { conferenceId, committeeId: committee.id, committeeName: committee.name, email: to, name, title });
      if (!res.ok) { setError(res.error ?? 'Could not invite that chair. Try again.'); return; }
      notifyOk(`Invite sent to ${res.invitedName ?? to}`, 'add-chair');
      onDone();
    } catch (e) {
      setError(friendlyError(e, 'Could not invite that chair. Try again.'));
    } finally {
      end();
    }
  }

  return { rows, failed, load, text, setText, title, setTitle, busy, error, setError, conflict, setConflict, email, typedName, shown, people, add, invite };
}

type State = ReturnType<typeof useAddChair>;

function Conflicted({ s }: { s: State }) {
  if (!s.conflict) return null;
  return (
    <div className="gv-ac">
      <p style={{ marginTop: 0 }}>
        <b style={{ color: '#1C1410' }}>{s.conflict.displayName}</b>{' '}already has an active {s.conflict.role.replace(/-/g, ' ')} application at this conference. Accepting this invite gives them two roles.
      </p>
      {s.error && <p className="gv-ac-err" role="alert">{s.error}</p>}
    </div>
  );
}

function ConflictButtons({ s }: { s: State }) {
  return (
    <>
      <CrispButton tone="line" onClick={() => { s.setConflict(null); s.setError(''); }} disabled={!!s.busy}>Cancel</CrispButton>
      <CrispButton onClick={() => { void s.invite(s.conflict ?? undefined); }} disabled={!!s.busy}>{s.busy ? 'Sending' : 'Invite anyway'}</CrispButton>
    </>
  );
}

function Picker({ s, autoFocus }: { s: State; autoFocus: boolean }) {
  const { email, shown, people, busy } = s;
  // An accepted chair with an account is added, never invited again.
  const canInvite = !!email && !people.some(p => p.row.user_id && emailOf(p.row).toLowerCase() === email.toLowerCase());
  return (
    <div className="gv-ac">
      <style>{CSS}</style>
      <input
        type="text"
        value={s.text}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="A name or an email"
        placeholder="Type a name or an email"
        onChange={e => { s.setText(e.target.value); if (s.error) s.setError(''); }}
        onKeyDown={e => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (canInvite) void s.invite();
        }}
      />
      {s.error && <p className="gv-ac-err" role="alert">{s.error}</p>}
      {s.failed && <p className="gv-ac-err" role="alert">Your accepted chairs could not load.{' '}<button type="button" onClick={() => { void s.load(); }}>Try again</button></p>}
      {!s.rows && !s.failed && <><span className="gv-ac-bone" aria-hidden /><span className="gv-ac-bone" aria-hidden /></>}
      {(shown.length > 0 || canInvite) && (
        <ul>
          {shown.map(({ row, chairs }) => (
            <li key={row.id} className="gv-ac-row">
              <ProfileLink userId={row.user_id} name={nameOf(row)} newTab style={{ flexShrink: 0, lineHeight: 0 }}>
                <PersonFace name={nameOf(row)} url={row.profiles?.avatar_url} size={42} />
              </ProfileLink>
              <span className="gv-ac-w">
                <b>{nameOf(row)}</b>
                <span>{!row.user_id ? 'Accepted, has not joined Gavelling yet' : chairs.length ? `Chairs ${chairs.join(', ')}` : 'Accepted, no committee yet'}</span>
              </span>
              {row.user_id && <CrispButton size={38} onClick={() => { void s.add(row); }} disabled={!!busy} ariaLabel={`Add ${nameOf(row)}`}>{busy === row.id ? 'Adding' : 'Add'}</CrispButton>}
            </li>
          ))}
          {canInvite && (
            <li className="gv-ac-row">
              <PersonFace name={s.typedName || (email ?? '')} url={null} size={42} />
              <span className="gv-ac-w">
                <b>{s.typedName || email}</b>
                {s.typedName && <span>{email}</span>}
              </span>
              <CrispButton size={38} onClick={() => { void s.invite(); }} disabled={!!busy}>{busy === 'invite' ? 'Sending' : 'Invite'}</CrispButton>
            </li>
          )}
        </ul>
      )}
      {canInvite ? (
        <div className="gv-ac-title">
          <b>Their title, if you want one</b>
          <ChairTitleChips value={s.title} onChange={s.setTitle} disabled={!!busy} />
        </div>
      ) : s.rows && (
        <p>{people.length === 0 ? 'No accepted chairs to add. Type an email to invite one' : 'Not on the list? Type their email to invite them'}</p>
      )}
    </div>
  );
}

export default function AddChairPopup({ onClose, ...props }: AddChairProps & { onClose: () => void }) {
  const s = useAddChair({ ...props, onDone: () => { props.onDone(); onClose(); } });
  return (
    <PopupCard
      title={s.conflict ? 'This Person Already Holds a Role' : `Add a Chair to ${shortOf(props.committee)}`}
      onClose={onClose}
      onBack={s.conflict ? () => { s.setConflict(null); s.setError(''); } : undefined}
      footer={s.conflict ? <ConflictButtons s={s} /> : undefined}
    >
      {s.conflict && <style>{CSS}</style>}
      {s.conflict ? <Conflicted s={s} /> : <Picker s={s} autoFocus />}
    </PopupCard>
  );
}

/** The same box inside a pop-up that is already open (the committee editor). */
export function AddChairPanel(props: AddChairProps) {
  const s = useAddChair(props);
  if (!s.conflict) return <Picker s={s} autoFocus={false} />;
  return (
    <div>
      <style>{CSS}</style>
      <Conflicted s={s} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}><ConflictButtons s={s} /></div>
    </div>
  );
}
