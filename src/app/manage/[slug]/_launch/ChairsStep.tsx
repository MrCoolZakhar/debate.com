'use client';

/**
 * Launch track step 6: chairs, secretariat and staff (Option C, Peter,
 * 4 Dec 2026). Two views in one step: invite (it opens straight on it: one
 * pre-built row per committee, "Another chair" for more, then ONE confirmation
 * in place before any email goes out, since every invite sends one; 17 Dec
 * 2026) and recruit ("I still need to recruit": the Open chair applications
 * switch, which drafts the Job Board listings, and those listings). Chair
 * invites go through the same sendChairInvite as the committee pop-up. The
 * only write made here is the chair role's own switch
 * (application_role_configs.is_enabled, a counted update like Settings'), and
 * nothing here leaves the dashboard: the Job Board and Team open in a new tab.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ExternalLink, FileText, Globe, Plus, Send, Sparkles, X } from 'lucide-react';
import { GavelIcon } from '@/components/GavelIcon';
import { MonogramMedallion } from '@/components/MonogramMedallion';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { matchPresetEmblem } from '@/lib/presetNames';
import { friendlyError } from '@/lib/friendlyError';
import { sendChairInvite } from '@/lib/chairInvites';
import { readPanel, type OrgListing } from '@/app/manage/[slug]/jobs/jobsApi';
import { GoButton, MarkDisc, NextStepButton, SectionTitle, LT } from './launchKit';
import { LtSwitch } from './PageStep';
import type { LaunchData } from './launchTypes';

const SCOPE = 'launch-chairs';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type View = 'invite' | 'recruit';

/** One chair to invite: the committee it belongs to, an email and an optional name. */
interface InviteRow { id: number; email: string; name: string; committeeId: string; error?: string }

export const CHAIRS_CSS = `
.lt-inv{display:grid;gap:10px}
.lt-cg{display:grid;grid-template-columns:190px minmax(0,1fr);gap:14px;align-items:start;padding:12px 14px;border-radius:15px;background:#fff;box-shadow:0 1px 2px rgba(60,44,20,.12)}
@media (max-width:760px){.lt-cg{grid-template-columns:1fr}}
.lt-cg .id{display:flex;align-items:center;gap:10px;min-width:0}
.lt-cg .id .d{width:44px;height:44px;flex:none;display:grid;place-items:center}
.lt-cg .id .d img{width:44px;height:44px;object-fit:contain;filter:drop-shadow(0 4px 8px rgba(27,56,40,.22))}
.lt-cg .id b{display:block;font-size:16px;font-weight:800;line-height:1.2;overflow-wrap:anywhere}
.lt-cg .id small{display:block;font-size:13px;font-weight:500;color:#5C5248;line-height:1.3;overflow-wrap:anywhere}
@media (min-width:1101px) and (max-width:1399px){.lt-duo:has(.lt-cg){grid-template-columns:minmax(0,1fr) 210px}.lt-cg{grid-template-columns:136px minmax(0,1fr);gap:8px;padding-inline:12px}.lt-fact .lt-link{text-align:start}.lt-cg .r{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 32px;gap:8px}}
.lt-cg .rows{display:grid;gap:8px;min-width:0}
.lt-cg .r{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) 32px;gap:10px;align-items:start}
@media (min-width:1400px){.lt-cg .r:not(:has(.lt-rm)){grid-template-columns:minmax(0,1.15fr) minmax(0,1fr)}.lt-cg .r:not(:has(.lt-rm))>span{display:none}}
@media (max-width:900px){.lt-cg .r{grid-template-columns:minmax(0,1fr) 32px}.lt-cg .r>*:nth-child(2){grid-column:1}.lt-cg .r>.lt-rm{grid-column:2;grid-row:1}}
.lt-cg .lt-input{height:42px;font-size:15px;padding:0 11px}
.lt-cg .lt-rm{width:32px;height:32px;margin-top:4px;border-radius:50%;border:0;background:transparent;display:grid;place-items:center;color:#7A6E5E;cursor:pointer}
.lt-cg .lt-rm:hover{background:#EDE7D8;color:#1C1410}
.lt-cg .lt-rm:focus{outline:none}
.lt-cg .lt-rm:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cg .lt-rm svg{width:16px;height:16px}
.lt-cg .lt-er{grid-column:1/-1;font-size:12px;font-weight:600;color:#8B2020;margin-top:-2px}
.lt-cg .lt-more{justify-self:start;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 12px 0 9px;border-radius:99px;border:0;background:#FAE6A6;font:700 14px var(--font-brand),sans-serif;color:#1B3828;cursor:pointer}
.lt-cg .lt-more svg{width:14px;height:14px}
.lt-cg .lt-more:focus{outline:none}
.lt-cg .lt-more:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cg .lt-more[disabled]{opacity:.5;cursor:default}
.lt-cfm{border-radius:16px;background:#FFF8DE;box-shadow:0 0 0 2px #EED98A;padding:14px 16px;margin-top:12px}
.lt-cfm b{display:block;font-size:15px;font-weight:800;margin-bottom:6px}
.lt-cfm ul{list-style:none;margin:0 0 12px;padding:0;display:grid;gap:3px;font-size:13px}
.lt-cfm li{overflow-wrap:anywhere}
.lt-cfm li span{color:var(--lt-soft)}
.lt-cfm .f{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.lt-jbl{display:grid;gap:8px;margin-bottom:12px}
.lt-jbl .r{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:14px;background:#fff;box-shadow:inset 0 0 0 1px rgba(28,20,16,.12);font-size:15px;font-weight:700}
.lt-jbl .r .t{min-width:0;overflow-wrap:anywhere}
.lt-jbl .r small{display:block;font-weight:500;color:var(--lt-soft);font-size:11px}
.lt-jbl .r .dr{margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#8A6614}
.lt-jbl .r .dr svg{width:14px;height:14px}
.lt-jbl .r .dr.live{color:#1d6b3c}
.lt-chsw{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:18px 20px;border-radius:20px;background:#F9D5C0;box-shadow:0 1px 2px rgba(60,44,20,.12),0 14px 26px -16px rgba(60,44,20,.42);margin-bottom:12px;font-size:18px;font-weight:800}
.lt-chsw small{display:block;font-size:15px;font-weight:500;color:#3A2E24;margin-top:2px}
.lt-ext{display:inline-flex;align-items:center;gap:4px}
.lt-ext svg{width:13px;height:13px}
`;

export function ChairsStep({ data, slug, onDone, onAddCommittee, onProgress, renderFooter }: {
  data: LaunchData;
  slug: string;
  /** Moves on (the dashboard's "Next step"). */
  onDone: () => void;
  /** Opens the committees step (there is nobody to invite chairs to yet). */
  onAddCommittee: () => void;
  /** Called after invites were sent successfully (the dashboard counts it as progress). */
  onProgress?: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const confId = data.conference.id;
  const [view, setView] = useState<View>('invite');
  const nextId = useRef(data.committees.length + 1);
  // One empty row per committee to start with (one chair each by default).
  const [rows, setRows] = useState<InviteRow[]>(() => data.committees.map((c, i) => ({ id: i + 1, email: '', name: '', committeeId: c.id })));
  const [confirming, setConfirming] = useState(false);
  const [sentTotal, setSentTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [listings, setListings] = useState<OrgListing[] | null>(null);
  const [panelFailed, setPanelFailed] = useState(false);
  const [listingsTick, setListingsTick] = useState(0);
  // Chair applications: is the chair role open, and is a switch write running.
  const chairRow = data.roles.find(r => r.role === 'chair');
  const [chairOpen, setChairOpen] = useState<boolean>(!!chairRow?.is_enabled);
  const [switching, setSwitching] = useState(false);
  const [closedNote, setClosedNote] = useState(false);
  useEffect(() => { setChairOpen(!!chairRow?.is_enabled); }, [chairRow?.is_enabled]);

  useEffect(() => {
    if (view !== 'recruit') return;
    let cancelled = false;
    if (listingsTick === 0) setListings(null);
    setPanelFailed(false);
    void readPanel(confId).then(r => {
      if (cancelled) return;
      if (r.ok) setListings(r.listings);
      else setPanelFailed(true);
    });
    return () => { cancelled = true; };
  }, [view, confId, listingsTick]);

  // A committee added meanwhile gets its row too; one that is gone loses its empty ones.
  useEffect(() => {
    setRows(rs => {
      const have = new Set(rs.map(r => r.committeeId));
      const live = new Set(data.committees.map(c => c.id));
      const kept = rs.filter(r => live.has(r.committeeId));
      const missing = data.committees.filter(c => !have.has(c.id)).map(c => ({ id: nextId.current++, email: '', name: '', committeeId: c.id }));
      return missing.length === 0 && kept.length === rs.length ? rs : [...kept, ...missing];
    });
  }, [data.committees]);

  const committeeOf = (r: InviteRow) => r.committeeId;
  const labelOf = (id: string) => { const c = data.committees.find(x => x.id === id); return c ? (c.abbreviation || c.name) : ''; };

  const patch = (id: number, p: Partial<InviteRow>) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...p, error: undefined } : r)));
  const addRow = (committeeId: string) => setRows(rs => {
    // The new row sits right after the committee's last one.
    let at = -1;
    rs.forEach((r, i) => { if (r.committeeId === committeeId) at = i; });
    const row: InviteRow = { id: nextId.current++, email: '', name: '', committeeId };
    return at < 0 ? [...rs, row] : [...rs.slice(0, at + 1), row, ...rs.slice(at + 1)];
  });
  const removeRow = (id: number) => setRows(rs => {
    const gone = rs.find(r => r.id === id);
    if (!gone) return rs;
    // A committee always keeps one row: the last one is only emptied.
    if (rs.filter(r => r.committeeId === gone.committeeId).length <= 1) return rs.map(r => (r.id === id ? { ...r, email: '', name: '', error: undefined } : r));
    return rs.filter(r => r.id !== id);
  });

  const filled = rows.filter(r => r.email.trim());

  /** Check the rows, then ask once in place; nothing is sent yet. */
  function review() {
    if (busy) return;
    if (filled.length === 0) { notifyErr("Add at least one chair's email", SCOPE); return; }
    const seen = new Set<string>();
    let problem = false;
    const checked = rows.map(r => {
      const email = r.email.trim();
      if (!email) {
        if (r.name.trim()) { problem = true; return { ...r, error: "Add this chair's email, or clear the name" }; }
        return r;
      }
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
        if (!committee) { left.push({ ...r, error: 'This committee is no longer here' }); continue; }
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
      // Sent rows go; failed ones stay with their error; every committee gets an empty row back.
      setRows(rs => {
        const failed = new Set(left.map(l => l.id));
        const keep = rs.filter(r => !r.email.trim() || failed.has(r.id)).map(r => left.find(l => l.id === r.id) ?? r);
        const have = new Set(keep.map(r => r.committeeId));
        const blanks = data.committees.filter(c => !have.has(c.id)).map(c => ({ id: nextId.current++, email: '', name: '', committeeId: c.id }));
        return [...keep, ...blanks];
      });
      if (sent > 0) {
        setSentTotal(n => n + sent);
        notifyOk(`${sent} invite${sent === 1 ? '' : 's'} sent`, SCOPE);
        data.reload();
        onProgress?.();
      }
      if (left.length > 0) notifyErr(left.length === 1 ? left[0].error ?? 'One invite could not be sent.' : `${left.length} invites could not be sent. They are still in the list.`, SCOPE);
    } finally {
      setBusy(false);
    }
  }

  /** The chair role's switch, a counted update like Settings' (the trigger drafts the listings). */
  async function setChairApplications(next: boolean) {
    if (switching) return;
    setSwitching(true);
    setClosedNote(false);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has expired, please refresh and sign in again.', SCOPE); return; }
      let stored: boolean | null = null;
      if (chairRow) {
        const { data: rows, error } = await client
          .from('application_role_configs')
          .update({ is_enabled: next })
          .eq('conference_id', confId)
          .eq('role', 'chair')
          .select('id, is_enabled');
        if (error || !rows || rows.length !== 1) { notifyErr(friendlyError(error, "Couldn't save that. Please try again."), SCOPE); return; }
        stored = (rows[0] as { is_enabled: boolean }).is_enabled;
      } else {
        // No chair row yet: the same defaults as Settings' ensureRoleConfigs, with the switch as asked.
        const { data: rows, error } = await client
          .from('application_role_configs')
          .insert({
            conference_id: confId, role: 'chair', is_enabled: next, fee_amount: 0, fee_currency: data.conference.fee_currency,
            auto_accept: false, payment_timing: 'anytime', hide_dashboard_until_paid: false, custom_questions: [],
          })
          .select('id, is_enabled');
        if (error || !rows || rows.length !== 1) { notifyErr(friendlyError(error, "Couldn't save that. Please try again."), SCOPE); return; }
        stored = (rows[0] as { is_enabled: boolean }).is_enabled;
      }
      setChairOpen(stored);
      if (next && !stored) { setClosedNote(true); return; }
      notifyOk(next ? 'Chair applications are open' : 'Chair applications are closed', SCOPE);
      data.reload();
      setListingsTick(n => n + 1);
    } catch (e) {
      notifyErr(friendlyError(e, "Couldn't save that. Please try again."), SCOPE);
    } finally {
      setSwitching(false);
    }
  }

  const boardHref = `/manage/${slug}/team?tab=jobs`;

  const nextBtn = <NextStepButton onClick={onDone} />;

  const back = (
    <button type="button" className="lt-link" onClick={() => { setView('invite'); setConfirming(false); }} style={{ marginBottom: 10 }}>Back to the invites</button>
  );

  if (view === 'invite') {
    const none = data.committees.length === 0;
    const toSend = filled.length;
    return (
      <>
        {none ? (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '14px 20px', padding: '18px 0 10px' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logos/un.svg" alt="" width={72} height={72} style={{ borderRadius: '50%', background: '#fff', padding: 8, boxShadow: '0 0 0 1px rgba(27,56,40,.10),0 8px 18px -8px rgba(60,44,20,.35)' }} />
            <span style={{ flex: '1 1 220px', minWidth: 0 }}>
              <b style={{ display: 'block', fontSize: 18, fontWeight: 800, marginBottom: 10 }}>Chairs are invited to a committee</b>
              <GoButton onClick={onAddCommittee}><Plus aria-hidden strokeWidth={2} />Add a committee</GoButton>
            </span>
          </div>
        ) : (
          <div className="lt-duo"><div>
            {sentTotal > 0 && (
              <div className="lt-stat" style={{ marginBottom: 10 }}>
                <Send aria-hidden strokeWidth={1.5} size={16} style={{ color: LT.forest, flex: 'none' }} />
                <span><b>{sentTotal} {sentTotal === 1 ? 'chair' : 'chairs'} invited.</b> Add more below, or go on.</span>
              </div>
            )}
            <div className="lt-box" data-tone="sage">
            <SectionTitle art="gavel" title="Invite Your Chairs" />
            <div className="lt-inv">
              {data.committees.map(cm => {
                const mine = rows.filter(r => r.committeeId === cm.id);
                const short = cm.abbreviation || cm.name;
                const showFull = !!cm.abbreviation && cm.abbreviation.toLowerCase().replace(/[^a-z0-9]+/g, '') !== cm.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
                return (
                  <div className="lt-cg" key={cm.id}>
                    <div className="id">
                      <span className="d">
                        {cm.logo_url || matchPresetEmblem(cm.name, cm.abbreviation)
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={cm.logo_url || matchPresetEmblem(cm.name, cm.abbreviation)!} alt="" />
                          : <MonogramMedallion text={short} size={44} />}
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <b>{short}</b>
                        {showFull && <small>{cm.name}</small>}
                      </span>
                    </div>
                    <div className="rows">
                      {mine.map((r, i) => (
                        <div className="r" key={r.id}>
                          <input
                            className="lt-input" type="email" autoComplete="off" placeholder="Chair's email" aria-label={`${short} chair ${i + 1} email`}
                            value={r.email} disabled={confirming || busy} onChange={e => patch(r.id, { email: e.target.value })}
                          />
                          <input
                            className="lt-input" type="text" autoComplete="off" placeholder="Name (optional)" aria-label={`${short} chair ${i + 1} name`}
                            value={r.name} disabled={confirming || busy} onChange={e => patch(r.id, { name: e.target.value })}
                          />
                          {mine.length > 1
                            ? (
                              <button type="button" className="lt-rm" aria-label={`Remove ${short} chair ${i + 1}`} disabled={confirming || busy} onClick={() => removeRow(r.id)}>
                                <X aria-hidden strokeWidth={1.6} />
                              </button>
                            )
                            : <span aria-hidden />}
                          {r.error && <div className="lt-er" role="alert">{r.error}</div>}
                        </div>
                      ))}
                      {!confirming && (
                        <button type="button" className="lt-more" disabled={busy} aria-label={`Add another chair to ${short}`} onClick={() => addRow(cm.id)}>
                          <Plus aria-hidden strokeWidth={1.8} />Another chair
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize: 14.5, color: '#3A2E24', margin: '12px 0 0' }} aria-live="polite">
              {toSend === 0
                ? 'Rows you leave empty are skipped.'
                : `${toSend} ${toSend === 1 ? 'invite' : 'invites'} will be sent. Rows you leave empty are skipped.`}
            </p>
            </div>
          </div>
          <div className="lt-aside">
            <div className="lt-box lt-fact" data-tone="clay"><GavelIcon name="megaphone" size={58} /><span><b>Still looking for chairs?</b><button type="button" className="lt-link" style={{ fontSize: 15 }} onClick={() => setView('recruit')}>Post it on the Job Board</button></span></div>
            <div className="lt-box lt-fact" data-tone="sky"><GavelIcon name="briefcase" size={58} /><span><b>Secretariat and staff</b><a href={`/manage/${slug}/team`} target="_blank" rel="noopener noreferrer" className="lt-link lt-ext" style={{ fontSize: 15 }}>Add them in Team<ExternalLink aria-hidden strokeWidth={1.8} /></a></span></div>
          </div></div>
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
        {renderFooter(
          toSend > 0 && !confirming
            ? <GoButton onClick={review} disabled={busy} aria-disabled={busy}><Send aria-hidden strokeWidth={1.8} />{toSend === 1 ? 'Send invite' : `Send ${toSend} invites`}</GoButton>
            : nextBtn,
          <>
            {toSend > 0 && !confirming && <button type="button" className="lt-link" onClick={onDone}>Next step without sending</button>}
            {none && <button type="button" className="lt-link" onClick={() => setView('recruit')}>I still need to recruit</button>}
          </>,
        )}
      </>
    );
  }

  const chairListings = (listings ?? []).filter(l => l.role === 'chair' && (l.shown === 'draft' || l.shown === 'live'));
  return (
    <>
      {back}
      <div className="lt-chsw">
        <span>
          Open chair applications
          <small>{chairOpen ? 'Open. Your chair listings are drafted for the Job Board.' : 'Switch this on and your chair listings are drafted for the Job Board.'}</small>
        </span>
        <LtSwitch on={chairOpen} onChange={v => void setChairApplications(v)} label="Open chair applications" />
      </div>
      {closedNote && (
        <p className="lt-soft" style={{ fontSize: 12.5, margin: '-4px 0 12px' }} role="alert">
          Chair applications could not be opened, their closing date has passed.{' '}
          <a href={`/manage/${slug}/settings?tab=applications`} target="_blank" rel="noopener noreferrer" className="lt-link lt-ext">Move the date in Settings<ExternalLink aria-hidden strokeWidth={1.8} /></a>
        </p>
      )}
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
                <span className={`dr${live ? ' live' : ''}`}>
                  {live ? <Globe aria-hidden strokeWidth={1.6} /> : <FileText aria-hidden strokeWidth={1.6} />}
                  {live ? 'Live' : 'Draft, ready'}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="lt-soft" style={{ fontSize: 13.5, marginBottom: 12 }}>
          {listings === null && !panelFailed
            ? 'Loading your listings'
            : chairOpen
              ? <>Your chair listings are being drafted. <button type="button" className="lt-link" onClick={() => setListingsTick(n => n + 1)}>Check again</button></>
              : 'Your chair listings are drafted for you when chair applications open.'}
        </div>
      )}
      <div className="lt-stat">
        <Sparkles aria-hidden strokeWidth={1.5} size={18} style={{ color: LT.goldDeep, flex: 'none' }} />
        <span>Chairs, secretariat and staff apply on the Job Board, and you pick them in <b>Team Applications</b>.</span>
      </div>
      {renderFooter(
        nextBtn,
        <a href={boardHref} target="_blank" rel="noopener noreferrer" className="lt-link lt-ext">Open the Job Board<ExternalLink aria-hidden strokeWidth={1.8} /></a>,
      )}
    </>
  );
}
