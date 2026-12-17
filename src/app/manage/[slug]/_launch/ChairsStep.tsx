'use client';

/**
 * Launch track step 6: chairs, secretariat and staff (Option C, Peter,
 * 4 Dec 2026). Three views in one step: ask (do you have your chairs?),
 * invite (as many chairs as you like: a row each with an email, a name and a
 * committee, then ONE confirmation in place before any email goes out, since
 * every invite sends one; 17 Dec 2026) and recruit (the Job Board). Chair
 * invites go through the same sendChairInvite as the committee pop-up;
 * nothing here writes a table directly.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Briefcase, Plus, Send, Sparkles, Users, X } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { sendChairInvite } from '@/lib/chairInvites';
import { readPanel, type OrgListing } from '@/app/manage/[slug]/jobs/jobsApi';
import { GoButton, MarkDisc, NextStepButton, LT } from './launchKit';
import type { LaunchData } from './launchTypes';

const SCOPE = 'launch-chairs';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type View = 'ask' | 'invite' | 'recruit';

/** One chair to invite: an email, an optional name and the committee. */
interface InviteRow { id: number; email: string; name: string; committeeId: string; error?: string }

export const CHAIRS_CSS = `
.lt-ch2{display:grid;grid-template-columns:repeat(2,minmax(0,440px));gap:20px;justify-content:center;margin-top:10px}
@media (max-width:960px){.lt-ch2{grid-template-columns:minmax(0,440px)}}
.lt-chc{border-radius:18px;background:#FAF8F3;box-shadow:var(--lt-outSm),0 0 0 1px rgba(27,56,40,.08);padding:22px;min-height:210px;cursor:pointer;display:flex;flex-direction:column;gap:6px;position:relative;text-align:left;border:0;font-family:inherit;color:#1C1410;transition:box-shadow .2s,transform .2s}
.lt-chc:hover{box-shadow:0 0 0 2px #1B3828,var(--lt-outSm);transform:translateY(-2px)}
.lt-chc:focus{outline:none}
.lt-chc:focus-visible{outline:3px solid #B6871F;outline-offset:2px}
.lt-chc>svg{width:34px;height:34px;color:#1B3828}
.lt-chc b{font-size:17px;font-weight:800;margin-top:4px}
.lt-chc .lt-cd{font-size:12.5px;color:var(--lt-soft);line-height:1.45}
.lt-chc em{font-style:normal;margin-top:6px;font-size:12px;font-weight:700;color:#1B3828;display:flex;align-items:center;gap:6px}
.lt-chc em svg{width:14px;height:14px}
.lt-inv{display:grid;gap:8px}
.lt-inv .r{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr) 32px;gap:10px;align-items:start;padding:8px 10px;border-radius:14px;background:#FAF8F3;box-shadow:var(--lt-outSm)}
@media (max-width:900px){.lt-inv .r{grid-template-columns:minmax(0,1fr) 32px}.lt-inv .r>*:nth-child(-n+3){grid-column:1}.lt-inv .r>.lt-rm{grid-column:2;grid-row:1}}
.lt-inv .lt-input{height:40px;font-size:13px;padding:0 11px}
.lt-inv .lt-gs{min-width:0}
.lt-inv .lt-rm{width:32px;height:32px;margin-top:4px;border-radius:50%;border:0;background:transparent;display:grid;place-items:center;color:#7A6E5E;cursor:pointer}
.lt-inv .lt-rm:hover{background:#EDE7D8;color:#1C1410}
.lt-inv .lt-rm:focus{outline:none}
.lt-inv .lt-rm:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-inv .lt-rm svg{width:16px;height:16px}
.lt-inv .lt-er{grid-column:1/-1;font-size:12px;font-weight:600;color:#8B2020;margin-top:-2px}
.lt-add{display:inline-flex;align-items:center;gap:7px;margin-top:10px;height:38px;padding:0 14px;border-radius:10px;border:1.5px dashed rgba(27,56,40,.35);background:transparent;font:600 13px var(--font-brand),sans-serif;color:#1B3828;cursor:pointer}
.lt-add svg{width:15px;height:15px}
.lt-add:focus{outline:none}
.lt-add:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cfm{border-radius:16px;background:#FFF8DE;box-shadow:0 0 0 2px #EED98A;padding:14px 16px;margin-top:12px}
.lt-cfm b{display:block;font-size:15px;font-weight:800;margin-bottom:6px}
.lt-cfm ul{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:3px;font-size:13px}
.lt-cfm li{overflow-wrap:anywhere}
.lt-cfm li span{color:var(--lt-soft)}
.lt-cfm .f{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.lt-jbl{display:grid;gap:8px;margin-bottom:12px}
.lt-jbl .r{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:#FAF8F3;box-shadow:var(--lt-outSm);font-size:13px;font-weight:700}
.lt-jbl .r .t{min-width:0;overflow-wrap:anywhere}
.lt-jbl .r small{display:block;font-weight:500;color:var(--lt-soft);font-size:11px}
.lt-jbl .r .dr{margin-left:auto;flex:none;font-size:11px;font-weight:700;color:#8A6614;background:#FFF6E0;border-radius:99px;padding:3px 9px}
.lt-jbl .r .dr.live{color:#1d6b3c;background:#E4F2E8}
`;

export function ChairsStep({ data, slug, onDone, renderFooter }: {
  data: LaunchData;
  slug: string;
  /** Moves on (the dashboard's "Next step"). */
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const router = useRouter();
  const confId = data.conference.id;
  const [view, setView] = useState<View>('ask');
  const nextId = useRef(2);
  const [rows, setRows] = useState<InviteRow[]>([{ id: 1, email: '', name: '', committeeId: '' }]);
  const [confirming, setConfirming] = useState(false);
  const [sentTotal, setSentTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [listings, setListings] = useState<OrgListing[] | null>(null);
  const [panelFailed, setPanelFailed] = useState(false);

  useEffect(() => {
    if (view !== 'recruit') return;
    let cancelled = false;
    setListings(null);
    setPanelFailed(false);
    void readPanel(confId).then(r => {
      if (cancelled) return;
      if (r.ok) setListings(r.listings);
      else setPanelFailed(true);
    });
    return () => { cancelled = true; };
  }, [view, confId]);

  const options = useMemo(() => data.committees.map(c => ({
    value: c.id,
    label: c.abbreviation || c.name,
    hint: c.abbreviation && c.abbreviation !== c.name ? c.name : undefined,
  })), [data.committees]);
  const fallbackCommittee = data.committees[0]?.id ?? '';
  const committeeOf = (r: InviteRow) => r.committeeId || fallbackCommittee;
  const labelOf = (id: string) => { const c = data.committees.find(x => x.id === id); return c ? (c.abbreviation || c.name) : ''; };

  const patch = (id: number, p: Partial<InviteRow>) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...p, error: undefined } : r)));
  const addRow = () => setRows(rs => [...rs, { id: nextId.current++, email: '', name: '', committeeId: rs[rs.length - 1]?.committeeId ?? '' }]);
  const removeRow = (id: number) => setRows(rs => (rs.length <= 1 ? [{ id: nextId.current++, email: '', name: '', committeeId: '' }] : rs.filter(r => r.id !== id)));

  const filled = rows.filter(r => r.email.trim());

  /** Check the rows, then ask once in place; nothing is sent yet. */
  function review() {
    if (busy) return;
    if (filled.length === 0) { notifyErr("Add at least one chair's email", SCOPE); return; }
    const seen = new Set<string>();
    let problem = false;
    const checked = rows.map(r => {
      const email = r.email.trim();
      if (!email) return r;
      const key = `${email.toLowerCase()}|${committeeOf(r)}`;
      let error: string | undefined;
      if (!EMAIL_RE.test(email)) error = 'Check this email address';
      else if (seen.has(key)) error = 'This chair is already in the list for that committee';
      seen.add(key);
      if (error) problem = true;
      return { ...r, error };
    });
    setRows(checked);
    if (problem) return;
    setConfirming(true);
  }

  async function sendInvites() {
    if (busy) return;
    setBusy(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has ended. Sign in again to continue.', SCOPE); return; }
      let sent = 0;
      const left: InviteRow[] = [];
      for (const r of rows) {
        if (!r.email.trim()) continue;
        const committee = data.committees.find(c => c.id === committeeOf(r));
        if (!committee) { left.push({ ...r, error: 'Pick a committee' }); continue; }
        try {
          const res = await sendChairInvite(client, {
            conferenceId: confId, committeeId: committee.id, committeeName: committee.name, email: r.email.trim(), name: r.name.trim() || undefined,
          });
          if (res.ok) sent += 1;
          else left.push({ ...r, error: res.error ?? 'Could not invite that chair.' });
        } catch (e) {
          left.push({ ...r, error: friendlyError(e, 'Could not invite that chair.') });
        }
      }
      setConfirming(false);
      setRows(left.length > 0 ? left : [{ id: nextId.current++, email: '', name: '', committeeId: '' }]);
      if (sent > 0) {
        setSentTotal(n => n + sent);
        notifyOk(`${sent} invite${sent === 1 ? '' : 's'} sent`, SCOPE);
        data.reload();
      }
      if (left.length > 0) notifyErr(left.length === 1 ? left[0].error ?? 'One invite could not be sent.' : `${left.length} invites could not be sent. They are still in the list.`, SCOPE);
    } finally {
      setBusy(false);
    }
  }

  function openBoard() {
    onDone();
    router.push(`/manage/${slug}/team?tab=jobs`);
  }

  const nextBtn = <NextStepButton onClick={onDone} />;

  if (view === 'ask') {
    return (
      <>
        <div className="lt-ch2">
          <button type="button" className="lt-chc" onClick={() => setView('invite')}>
            <Users aria-hidden strokeWidth={1.4} />
            <b>I have my chairs</b>
            <span className="lt-cd">Invite them into the committees you already set up. They get an email and land on their committee.</span>
            <em><Send aria-hidden strokeWidth={1.5} />Invite by email</em>
          </button>
          <button type="button" className="lt-chc" onClick={() => setView('recruit')}>
            <Briefcase aria-hidden strokeWidth={1.4} />
            <b>I still need to recruit</b>
            <span className="lt-cd">Post chair, secretariat and staff positions on the Job Board. People apply and you pick in Team Applications.</span>
            <em><Sparkles aria-hidden strokeWidth={1.5} />Chairs find you on the Job Board</em>
          </button>
        </div>
        {renderFooter(nextBtn)}
      </>
    );
  }

  const back = (
    <button type="button" className="lt-link" onClick={() => { setView('ask'); setConfirming(false); }} style={{ marginBottom: 10 }}>Back</button>
  );

  if (view === 'invite') {
    const none = data.committees.length === 0;
    const toSend = filled.length;
    return (
      <>
        {back}
        {none ? (
          <div className="lt-soft" style={{ fontSize: 13.5 }}>Add a committee first, then invite its chairs.</div>
        ) : (
          <>
            {sentTotal > 0 && (
              <div className="lt-stat" style={{ marginBottom: 10 }}>
                <Send aria-hidden strokeWidth={1.5} size={16} style={{ color: LT.forest, flex: 'none' }} />
                <span><b>{sentTotal} {sentTotal === 1 ? 'chair' : 'chairs'} invited.</b> Add more below, or go on.</span>
              </div>
            )}
            <div className="lt-inv">
              {rows.map((r, i) => (
                <div className="r" key={r.id}>
                  <input
                    className="lt-input" type="email" autoComplete="off" placeholder="Chair's email" aria-label={`Chair ${i + 1} email`}
                    value={r.email} disabled={confirming || busy} onChange={e => patch(r.id, { email: e.target.value })}
                  />
                  <input
                    className="lt-input" type="text" autoComplete="off" placeholder="Name (optional)" aria-label={`Chair ${i + 1} name`}
                    value={r.name} disabled={confirming || busy} onChange={e => patch(r.id, { name: e.target.value })}
                  />
                  <GSelect
                    className="lt-gs" aria-label={`Chair ${i + 1} committee`} options={options}
                    value={committeeOf(r)} disabled={confirming || busy} onChange={v => patch(r.id, { committeeId: v })}
                  />
                  <button type="button" className="lt-rm" aria-label={`Remove chair ${i + 1}`} disabled={confirming || busy} onClick={() => removeRow(r.id)}>
                    <X aria-hidden strokeWidth={1.6} />
                  </button>
                  {r.error && <div className="lt-er" role="alert">{r.error}</div>}
                </div>
              ))}
            </div>
            {!confirming && (
              <button type="button" className="lt-add" onClick={addRow}><Plus aria-hidden strokeWidth={1.8} />Add another chair</button>
            )}
          </>
        )}
        {confirming && (
          <div className="lt-cfm" role="group" aria-label="Confirm the invites">
            <b>Send {toSend} {toSend === 1 ? 'invite' : 'invites'} now?</b>
            <ul>
              {filled.map(r => (
                <li key={r.id}>{r.email.trim()} <span>to {labelOf(committeeOf(r))}</span></li>
              ))}
            </ul>
            <div className="f">
              <GoButton onClick={() => void sendInvites()} disabled={busy} aria-disabled={busy}><Send aria-hidden strokeWidth={1.8} />{busy ? 'Sending' : `Send ${toSend === 1 ? 'the invite' : `${toSend} invites`}`}</GoButton>
              <button type="button" className="lt-link" onClick={() => setConfirming(false)} disabled={busy}>Not yet, go back</button>
            </div>
          </div>
        )}
        <div className="lt-soft" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginTop: 12 }}>
          <Users aria-hidden strokeWidth={1.5} size={16} style={{ color: LT.forest, flex: 'none' }} />
          <span>Secretariat and staff are added in Team Members. <Link href={`/manage/${slug}/team`} className="lt-link">Open Team</Link></span>
        </div>
        {renderFooter(
          toSend > 0 && !confirming
            ? <GoButton onClick={review} disabled={busy} aria-disabled={busy}><Send aria-hidden strokeWidth={1.8} />{toSend === 1 ? 'Send invite' : `Send ${toSend} invites`}</GoButton>
            : nextBtn,
          <>
            {toSend > 0 && !confirming && <button type="button" className="lt-link" onClick={onDone}>Next step without sending</button>}
            <button type="button" className="lt-link" onClick={() => setView('recruit')}>Post the rest on the Job Board</button>
          </>,
        )}
      </>
    );
  }

  const chairListings = (listings ?? []).filter(l => l.role === 'chair' && (l.shown === 'draft' || l.shown === 'live'));
  return (
    <>
      {back}
      {chairListings.length > 0 ? (
        <div className="lt-jbl">
          {chairListings.map(l => {
            const cm = data.committees.find(c => c.id === l.committee_id);
            const short = cm?.abbreviation || cm?.name || l.committee || 'Chair';
            const live = l.shown === 'live';
            return (
              <div className="r" key={l.id}>
                <MarkDisc src={cm?.logo_url} label={short} size={30} />
                <span className="t">{l.title}</span>
                <span className={`dr${live ? ' live' : ''}`}>{live ? 'Live' : 'Draft, ready'}</span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="lt-soft" style={{ fontSize: 13.5, marginBottom: 12 }}>
          {listings === null && !panelFailed ? 'Loading your listings' : 'Your chair listings are drafted for you when chair applications open.'}
        </div>
      )}
      <div className="lt-stat">
        <Sparkles aria-hidden strokeWidth={1.5} size={18} style={{ color: LT.goldDeep, flex: 'none' }} />
        <span>Chairs, secretariat and staff apply on the Job Board, and you pick them in <b>Team Applications</b>.</span>
      </div>
      {renderFooter(
        nextBtn,
        <button type="button" className="lt-link" onClick={openBoard}>Open the Job Board</button>,
      )}
    </>
  );
}
