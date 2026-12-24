'use client';

/**
 * Imported people (Peter, 23 Dec 2026): one big number of people who have not joined yet, one
 * button that invites them again, and the full list one press away. An import has no marker of
 * its own: an application with an invited email is one that was imported.
 *
 * "Not joined" never counts anyone rejected, withdrawn or not attending, the same rule as the
 * invites themselves (NOT_COMING in page.tsx).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { Conference } from '@/app/manage/[slug]/layout';
import type { ConfirmModalConfig, ConfirmModalResult } from '@/components/ConfirmModal';
import CrispButton from '@/components/CrispButton';
import PersonFace from '@/components/PersonFace';
import ProfileLink from '@/components/ProfileLink';
import { getAuthedClient } from '@/lib/supabase-auth';
import { queueImportJoinInviteEmails } from '@/lib/emailEvents';
import { friendlyError } from '@/lib/friendlyError';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { notifyErr } from '@/lib/appNotify';
import { asciiEmailSuggestion } from '@/lib/emailAscii';
import { AMBER, FOREST, GREEN, INK, INK_SOFT, OUTFIT, RED, roleLabel } from './importView';

interface Row {
  id: string;
  invited_name: string | null;
  invited_email: string;
  role: string;
  status: string;
  user_id: string | null;
  assigned_country_code: string | null;
  /** The account's CURRENT name and photo once the invite is claimed. */
  profiles?: { display_name: string | null; avatar_url: string | null } | null;
}

type Group = 'waiting' | 'joined' | 'out';

const STATUS_LABEL: Record<string, string> = {
  accepted: 'Accepted', assigned: 'Allocated', rejected: 'Rejected', withdrawn: 'Withdrawn',
  'not-attending': 'Not attending', waitlisted: 'Waitlisted', submitted: 'Submitted',
};
const OUT = new Set(['rejected', 'withdrawn', 'not-attending']);

// Same rule as applicantImport.ts's EMAIL_PATTERN and Postgres is_sendable_email(). Plain
// ASCII only: Resend refuses an address with accents, so it shows here as one to fix.
const SENDABLE_EMAIL = /^(?=[\x21-\x7E]+$)[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$/;

const CARD: React.CSSProperties = { backgroundColor: '#FFFFFF', borderRadius: 20, boxShadow: '0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)', fontFamily: OUTFIT };
const LINK = 'inline-flex items-center gap-2 min-h-[44px] p-0 border-0 bg-transparent cursor-pointer text-[15px] font-bold text-[#1B3828] underline underline-offset-4 rounded focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6871F]';

const nameOf = (r: Row) => r.profiles?.display_name?.trim() || r.invited_name || r.invited_email;
const groupOf = (r: Row): Group => (r.user_id ? 'joined' : OUT.has(r.status) ? 'out' : 'waiting');
const people = (n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'person' : 'people'}`;

export default function ImportedPeople({ conference, session, confirm, fixApplicationId, onInviteAll, inviting, invitedCount }: {
  conference: Conference;
  session: { access_token: string } | null;
  confirm: (config: ConfirmModalConfig) => Promise<ConfirmModalResult>;
  /** From "Fix it now" on a failed email: opens the list on that person's address. */
  fixApplicationId?: string | null;
  onInviteAll: (count: number) => void;
  inviting: boolean;
  /** How many invites the last press sent, or null. */
  invitedCount: number | null;
}) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [list, setList] = useState<Group | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [resentIds, setResentIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftEmail, setDraftEmail] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const autoFixedRef = useRef(false);

  // The token string, never the session object, which changes on every auth event.
  const accessToken = session?.access_token;

  const load = useCallback(async () => {
    if (!accessToken) return;
    const supabase = getAuthedClient(accessToken);
    const { data, error } = await fetchAllRows((from, to) => supabase
      .from('applications')
      .select('id, invited_name, invited_email, role, status, user_id, assigned_country_code, profiles (display_name, avatar_url)')
      .eq('conference_id', conference.id)
      .not('invited_email', 'is', null)
      .order('user_id', { ascending: true, nullsFirst: true })
      .order('invited_name', { ascending: true })
      .order('id')
      .range(from, to));
    setFailed(!!error);
    if (error) { notifyErr('The imported people could not be loaded. Try again in a moment.', 'import-list'); return; }
    setRows((data ?? []) as unknown as Row[]);
  }, [conference.id, accessToken]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (autoFixedRef.current || !fixApplicationId || !rows) return;
    const target = rows.find(r => r.id === fixApplicationId);
    if (!target) return;
    autoFixedRef.current = true;
    setList(groupOf(target));
    if (!target.user_id) {
      setEditingId(target.id);
      setDraftEmail(asciiEmailSuggestion(target.invited_email) ?? target.invited_email);
    }
    // Two frames: the list is drawn in the first one.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById(`imported-row-${target.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
  }, [fixApplicationId, rows]);

  async function handleSaveEmail(row: Row) {
    if (!session || savingId) return;
    const next = draftEmail.trim();
    if (next.toLowerCase() === row.invited_email.toLowerCase()) { setEditingId(null); return; }
    setSavingId(row.id);
    setRowError(null);
    try {
      const { data, error } = await getAuthedClient(session.access_token).rpc('fix_imported_applicant_email', {
        p_application_id: row.id,
        p_email: next,
      });
      const result = (data ?? null) as { ok: boolean; message?: string; requeued?: number } | null;
      if (error || !result?.ok) {
        setRowError({ id: row.id, message: result?.message ?? friendlyError(error, 'Could not save that email address.') });
        return;
      }
      setEditingId(null);
      await load();
    } finally {
      setSavingId(null);
    }
  }

  async function handleResend(row: Row) {
    if (!session || resendingId || groupOf(row) !== 'waiting') return;
    const { confirmed } = await confirm({
      title: 'Send the Invite Again?',
      body: `${row.invited_name || row.invited_email} gets another email with their personal invitation link.`,
      confirmLabel: 'Send again',
    });
    if (!confirmed) return;
    setResendingId(row.id);
    try {
      const { queued } = await queueImportJoinInviteEmails(getAuthedClient(session.access_token), conference.id, [{
        applicationId: row.id, invitedEmail: row.invited_email, invitedName: row.invited_name ?? '',
      }]);
      if (queued === 0) { notifyErr('The invite was not sent. Try again in a moment.', 'import-resend'); return; }
      setResentIds(prev => new Set(prev).add(row.id));
    } catch (e) {
      notifyErr(friendlyError(e, 'The invite was not sent. Try again in a moment.'), 'import-resend');
    } finally {
      setResendingId(null);
    }
  }

  if (rows === null) {
    if (failed) {
      return (
        <div className="flex flex-col items-start gap-4" style={{ ...CARD, padding: 28 }}>
          <p style={{ margin: 0, fontSize: 16, color: INK }}>The imported people could not be loaded.</p>
          <CrispButton tone="line" onClick={() => { void load(); }}>Try again</CrispButton>
        </div>
      );
    }
    return (
      <div className="grid gap-4 lg:grid-cols-[minmax(320px,5fr)_7fr] animate-pulse" aria-busy="true">
        {[0, 1].map(i => <div key={i} style={{ height: 320, borderRadius: 20, backgroundColor: '#E8E6E1' }} />)}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div style={{ ...CARD, padding: 28 }}>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 800, letterSpacing: '-0.03em', color: INK }}>Nobody Imported Yet</h2>
        <p style={{ margin: '4px 0 0', fontSize: 15, color: INK_SOFT }}>People you bring in from a file show up here.</p>
      </div>
    );
  }

  const groups: Record<Group, Row[]> = { waiting: [], joined: [], out: [] };
  for (const r of rows) groups[groupOf(r)].push(r);
  const { waiting, joined, out } = groups;
  const unsendable = waiting.filter(r => !SENDABLE_EMAIL.test(r.invited_email));

  const personCard = (r: Row) => {
    const group = groupOf(r);
    const name = nameOf(r);
    const editing = editingId === r.id;
    const bad = !r.user_id && !SENDABLE_EMAIL.test(r.invited_email);
    // A custom allocation has a crest or no code: only a real country has a flag here.
    const flag = /^[A-Za-z]{2}$/.test(r.assigned_country_code ?? '') ? r.assigned_country_code : null;
    return (
      <li id={`imported-row-${r.id}`} key={r.id} className="flex items-start gap-3" style={{ ...CARD, padding: 16, ...(r.id === fixApplicationId ? { backgroundColor: '#FBF4DC' } : null) }}>
        <PersonFace url={r.profiles?.avatar_url} name={name} country={flag} size={44} />
        <div className="min-w-0 flex-1">
          <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 16, fontWeight: 700, lineHeight: 1.3, color: INK }}>
            <ProfileLink userId={r.user_id} name={name}>{name}</ProfileLink>
          </p>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: INK_SOFT }}>{roleLabel(r.role)}, {(STATUS_LABEL[r.status] ?? r.status).toLowerCase()}</p>
          {editing ? (
            <form className="flex flex-wrap gap-2 mt-2" onSubmit={e => { e.preventDefault(); void handleSaveEmail(r); }}>
              <input
                type="email" value={draftEmail} autoFocus disabled={savingId === r.id} aria-label={`Email of ${name}`}
                onChange={e => setDraftEmail(e.target.value)}
                onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); setEditingId(null); setRowError(null); } }}
                className="flex-1 min-w-[180px] border-0 bg-white shadow-[inset_0_0_0_1px_rgba(28,20,16,0.28)] focus:outline-none focus:shadow-[inset_0_0_0_2px_#1B3828]"
                style={{ height: 44, padding: '0 12px', borderRadius: 12, fontSize: 16, color: INK, fontFamily: OUTFIT }}
              />
              <CrispButton type="submit" tone="forest" disabled={savingId === r.id}>{savingId === r.id ? 'Saving…' : 'Save'}</CrispButton>
              <CrispButton tone="line" disabled={savingId === r.id} onClick={() => { setEditingId(null); setRowError(null); }}>Cancel</CrispButton>
            </form>
          ) : (
            <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontSize: 14, lineHeight: 1.45, color: bad ? RED : INK_SOFT }}>
              {r.invited_email}{bad && ', cannot receive email'}
            </p>
          )}
          {rowError?.id === r.id && <p role="alert" style={{ margin: '6px 0 0', fontSize: 14, color: RED }}>{rowError.message}</p>}
          {!editing && !r.user_id && (
            <div className="flex flex-wrap items-center gap-x-5">
              {group === 'waiting' && (resentIds.has(r.id)
                ? <span className="inline-flex items-center min-h-[44px]" style={{ fontSize: 15, fontWeight: 700, color: GREEN }}>Invite sent</span>
                : <button type="button" className={LINK} disabled={resendingId === r.id} onClick={() => { void handleResend(r); }}>{resendingId === r.id ? 'Sending…' : 'Send again'}</button>)}
              <button
                type="button" className={LINK} aria-label={`Change the email of ${name}`}
                onClick={() => { setEditingId(r.id); setDraftEmail(asciiEmailSuggestion(r.invited_email) ?? r.invited_email); setRowError(null); }}
              >
                Change email
              </button>
            </div>
          )}
        </div>
      </li>
    );
  };

  if (list) {
    const tabs: { key: Group; label: string }[] = [
      { key: 'waiting', label: 'Not joined yet' }, { key: 'joined', label: 'Joined' }, { key: 'out', label: 'Not coming' },
    ];
    // People whose address cannot receive mail come first: they are the ones to fix.
    const shown = list === 'waiting' ? [...unsendable, ...waiting.filter(r => SENDABLE_EMAIL.test(r.invited_email))] : groups[list];
    return (
      <>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 mb-3" style={{ fontFamily: OUTFIT }}>
          <button type="button" className={LINK} onClick={() => setList(null)}><ArrowLeft size={16} aria-hidden /> Back</button>
          {tabs.filter(t => groups[t.key].length > 0 || t.key === list).map(t => (
            <button
              key={t.key} type="button" aria-pressed={list === t.key} onClick={() => setList(t.key)}
              className="min-h-[44px] p-0 border-0 bg-transparent cursor-pointer rounded focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6871F]"
              style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: list === t.key ? 800 : 600, color: list === t.key ? INK : INK_SOFT, fontVariantNumeric: 'tabular-nums' }}
            >
              {t.label} {groups[t.key].length.toLocaleString('en-GB')}
            </button>
          ))}
        </div>
        {shown.length === 0
          ? <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 15, color: INK_SOFT }}>Nobody here</p>
          : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" style={{ listStyle: 'none', margin: 0, padding: 0 }}>{shown.map(personCard)}</ul>}
      </>
    );
  }

  const everyone = waiting.length === 0;
  const first = [...unsendable, ...waiting.filter(r => SENDABLE_EMAIL.test(r.invited_email))].slice(0, 6);
  return (
    <div className={everyone ? undefined : 'grid items-start gap-4 lg:grid-cols-[minmax(320px,5fr)_7fr]'}>
      <section className="flex flex-col items-start" style={{ ...CARD, padding: 28 }}>
        <p style={{ margin: 0, fontSize: 'clamp(72px, 9vw, 112px)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 0.95, color: everyone ? FOREST : AMBER, fontVariantNumeric: 'tabular-nums' }}>
          {(everyone ? joined.length : waiting.length).toLocaleString('en-GB')}
        </p>
        <h2 style={{ margin: '10px 0 0', fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>
          {everyone ? 'Everyone Has Joined' : waiting.length === 1 ? 'Has Not Joined Yet' : 'Have Not Joined Yet'}
        </h2>
        {!everyone && (
          <p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.45, color: INK_SOFT }}>
            {people(joined.length)} joined{out.length > 0 ? `, ${people(out.length)} not coming` : ''}
          </p>
        )}
        {unsendable.length > 0 && (
          <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.45, fontWeight: 600, color: RED }}>
            {people(unsendable.length)} {unsendable.length === 1 ? 'has' : 'have'} an address that cannot receive email. Correct it and their emails go out by themselves.
          </p>
        )}
        {!everyone && (
          <CrispButton large className="mt-6 max-sm:w-full" disabled={inviting} onClick={() => onInviteAll(waiting.length)}>
            {inviting ? 'Sending…' : waiting.length === 1 ? 'Invite them again' : 'Invite them all again'}
          </CrispButton>
        )}
        {invitedCount !== null && invitedCount > 0 && <p role="status" style={{ margin: '12px 0 0', fontSize: 15, fontWeight: 700, color: GREEN }}>Invites sent to {people(invitedCount)}</p>}
        <button type="button" className={`${LINK} mt-2`} onClick={() => setList(everyone ? 'joined' : 'waiting')}>
          See all {rows.length.toLocaleString('en-GB')} imported
        </button>
      </section>
      {!everyone && <ul className="grid gap-3 sm:grid-cols-2" style={{ listStyle: 'none', margin: 0, padding: 0 }}>{first.map(personCard)}</ul>}
    </div>
  );
}
