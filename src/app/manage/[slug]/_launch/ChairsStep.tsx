'use client';

/**
 * Launch track step 6: chairs, secretariat and staff (Option C, Peter,
 * 4 Dec 2026). Three views in one step: ask (do you have your chairs?),
 * invite (an email per committee) and recruit (the Job Board). Chair invites
 * go through the same sendChairInvite as the committee pop-up; nothing here
 * writes a table directly.
 */

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Briefcase, Send, Sparkles, Users } from 'lucide-react';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { sendChairInvite } from '@/lib/chairInvites';
import { readPanel, type OrgListing } from '@/app/manage/[slug]/jobs/jobsApi';
import { GoButton, MarkDisc, LT } from './launchKit';
import type { LaunchData } from './launchTypes';

const SCOPE = 'launch-chairs';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type View = 'ask' | 'invite' | 'recruit';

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
.lt-inv .r{display:grid;grid-template-columns:minmax(0,250px) minmax(0,1fr) minmax(0,1fr);gap:10px;align-items:center;padding:8px 10px;border-radius:14px;background:#FAF8F3;box-shadow:var(--lt-outSm)}
@media (max-width:820px){.lt-inv .r{grid-template-columns:minmax(0,1fr)}}
.lt-inv .nm{display:flex;align-items:center;gap:9px;font-size:13px;font-weight:700;line-height:1.2;min-width:0}
.lt-inv .nm span{min-width:0;overflow-wrap:anywhere}
.lt-inv .nm small{display:block;font-weight:500;color:var(--lt-soft);font-size:11px}
.lt-inv .lt-input{height:36px;font-size:12.5px;padding:0 11px}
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
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const router = useRouter();
  const confId = data.conference.id;
  const [view, setView] = useState<View>('ask');
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [names, setNames] = useState<Record<string, string>>({});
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

  async function sendInvites() {
    if (busy) return;
    const rows = data.committees
      .map(c => ({ c, email: (emails[c.id] ?? '').trim(), name: (names[c.id] ?? '').trim() }))
      .filter(r => r.email);
    if (rows.length === 0) { notifyErr("Add at least one chair's email", SCOPE); return; }
    const bad = rows.find(r => !EMAIL_RE.test(r.email));
    if (bad) { notifyErr(`Check the email for ${bad.c.abbreviation || bad.c.name}`, SCOPE); return; }
    setBusy(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has ended. Sign in again to continue.', SCOPE); return; }
      let sent = 0;
      const failures: string[] = [];
      for (const r of rows) {
        try {
          const res = await sendChairInvite(client, {
            conferenceId: confId, committeeId: r.c.id, committeeName: r.c.name, email: r.email, name: r.name || undefined,
          });
          if (res.ok) {
            sent += 1;
            setEmails(e => ({ ...e, [r.c.id]: '' }));
            setNames(n => ({ ...n, [r.c.id]: '' }));
          } else {
            failures.push(`${r.c.abbreviation || r.c.name}: ${res.error}`);
          }
        } catch (e) {
          failures.push(`${r.c.abbreviation || r.c.name}: ${friendlyError(e, 'Could not invite that chair.')}`);
        }
      }
      if (failures.length > 0) {
        notifyErr(failures.length === 1 ? failures[0] : `${failures.length} invites could not be sent. ${failures[0]}`, SCOPE);
      }
      if (sent > 0) {
        notifyOk(`${sent} invite${sent === 1 ? '' : 's'} sent`, SCOPE);
        data.reload();
        onDone();
      }
    } finally {
      setBusy(false);
    }
  }

  function openBoard() {
    onDone();
    router.push(`/manage/${slug}/team?tab=jobs`);
  }

  const back = (
    <button type="button" className="lt-link" onClick={() => setView('ask')} style={{ marginBottom: 10 }}>Back</button>
  );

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
        {renderFooter(
          <GoButton onClick={() => setView('invite')}><Users aria-hidden strokeWidth={1.8} />I have my chairs</GoButton>,
          <button type="button" className="lt-link" onClick={() => setView('recruit')}>I still need to recruit</button>,
        )}
      </>
    );
  }

  if (view === 'invite') {
    const none = data.committees.length === 0;
    return (
      <>
        {back}
        {none ? (
          <div className="lt-soft" style={{ fontSize: 13.5 }}>Add a committee first, then invite its chairs.</div>
        ) : (
          <div className="lt-inv">
            {data.committees.map(c => {
              const short = c.abbreviation || c.name;
              return (
                <div className="r" key={c.id}>
                  <div className="nm">
                    <MarkDisc src={c.logo_url} label={short} size={30} />
                    <span>
                      {short}
                      {c.abbreviation && c.abbreviation !== c.name && <small>{c.name}</small>}
                    </span>
                  </div>
                  <input
                    className="lt-input" type="email" autoComplete="off" placeholder="Chair's email" aria-label={`Chair's email for ${short}`}
                    value={emails[c.id] ?? ''} onChange={e => setEmails(m => ({ ...m, [c.id]: e.target.value }))}
                  />
                  <input
                    className="lt-input" type="text" autoComplete="off" placeholder="Name (optional)" aria-label={`Chair's name for ${short}`}
                    value={names[c.id] ?? ''} onChange={e => setNames(m => ({ ...m, [c.id]: e.target.value }))}
                  />
                </div>
              );
            })}
          </div>
        )}
        <div className="lt-soft" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginTop: 12 }}>
          <Users aria-hidden strokeWidth={1.5} size={16} style={{ color: LT.forest, flex: 'none' }} />
          <span>Secretariat and staff are added in Team Members. <Link href={`/manage/${slug}/team`} className="lt-link">Open Team</Link></span>
        </div>
        {renderFooter(
          <GoButton onClick={sendInvites} disabled={busy || none} aria-disabled={busy || none}><Send aria-hidden strokeWidth={1.8} />Send invites</GoButton>,
          <button type="button" className="lt-link" onClick={() => setView('recruit')}>Post the rest on the Job Board</button>,
        )}
      </>
    );
  }

  const chairListings = (listings ?? []).filter(l => l.role === 'chair' && (l.shown === 'draft' || l.shown === 'live'));
  return (
    <>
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
        <GoButton onClick={openBoard}><Briefcase aria-hidden strokeWidth={1.8} />Open the Job Board</GoButton>,
        <button type="button" className="lt-link" onClick={() => setView('ask')}>Back</button>,
      )}
    </>
  );
}
