'use client';

// Job Board > Applications > one Gavelling Ambassador application (prompt 51, artboard AmbassadorReview).
// A GrowDialog, 1100 wide and at most 840 tall: the header and footer stay, the body scrolls. The answers
// in three parts (About, the MUN CV snapshot, Plans) and the team's notes. Turn down, Shortlist and Accept
// call admin_set_ambassador_application with the note typed so far; they only sort the list (nobody is
// emailed). Turn down asks in place first. Platform admins only, enforced by the function.

import { useState } from 'react';
import { Bookmark, Flag, NotebookPen, X } from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import { OUTFIT } from '@/components/neu';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import {
  adminSetAmbassadorApplication, type AdminAmbassadorApplication, type AmbassadorCvEntry, type AmbassadorStatus,
} from '@/lib/ambassadorProgram';
import { CvAvatar } from '@/app/conferences/[slug]/participant/delegation/leaderKit';
import { BTN, BTN2, BUSY, EDGE, FOREST, INK, INK_SOFT, IVORY, LINE, WINE, errText, shortDate } from '../reviewKit';

export const AMB_STATUS: Record<AmbassadorStatus, { word: string; color: string; weight: number }> = {
  submitted: { word: 'New', color: '#8A5A00', weight: 600 },
  shortlisted: { word: 'Shortlisted', color: FOREST, weight: 600 },
  accepted: { word: 'Accepted', color: FOREST, weight: 800 },
  declined: { word: 'Turned down', color: INK_SOFT, weight: 600 },
};

export function ageFrom(dob: string | null): number | null {
  if (!dob) return null;
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a -= 1;
  return a;
}

function cap(s: string): string {
  const t = s.replace(/[_-]/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

function monthYear(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

function awardsOf(v: unknown): string {
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string' && x.trim()).join(', ');
  return typeof v === 'string' ? v : '';
}

export interface AmbQueuePos { pos: number; total: number }

export default function AmbassadorReviewPopup({ app, roundWord, queue, onClose, onAfter }: {
  app: AdminAmbassadorApplication;
  /** "December 2026" */
  roundWord: string;
  queue: AmbQueuePos | null;
  onClose: () => void;
  /** Called after a write (move: a status was set, so walk on to the next new one); resolves true when it moved. */
  onAfter: (move: boolean) => Promise<boolean>;
}) {
  return (
    <GrowDialog
      onClose={onClose}
      ariaLabel={`Ambassador application from ${app.name || 'someone'}`}
      panelClassName="w-full flex flex-col"
      panelStyle={{ maxWidth: 1100, height: 'min(840px, 90vh)', background: '#FFFFFF', borderRadius: 24, fontFamily: OUTFIT, color: INK, boxShadow: '0 28px 70px rgba(27,56,40,0.32)', overflow: 'hidden' }}
      backdropStyle={{ background: 'rgba(28,20,16,.45)' }}
    >
      {(requestClose) => <Body key={app.id} app={app} roundWord={roundWord} queue={queue} requestClose={requestClose} onAfter={onAfter} />}
    </GrowDialog>
  );
}

function Body({ app, roundWord, queue, requestClose, onAfter }: {
  app: AdminAmbassadorApplication;
  roundWord: string;
  queue: AmbQueuePos | null;
  requestClose: () => void;
  onAfter: (move: boolean) => Promise<boolean>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<null | AmbassadorStatus | 'note'>(null);
  const [askDecline, setAskDecline] = useState(false);

  const name = app.name || 'Someone';
  const first = name.split(/\s+/)[0] || name;
  const a = app.answers;
  const age = ageFrom(app.date_of_birth);
  const st = AMB_STATUS[app.status];

  /** The function replaces the saved note, so a new note is added under the saved one. */
  const combinedNote = (): string | null => {
    const add = note.trim();
    if (!add) return null;
    return app.admin_note ? `${app.admin_note}\n\n${add}` : add;
  };

  async function save(status: AmbassadorStatus, which: AmbassadorStatus | 'note') {
    if (busy) return;
    setBusy(which);
    try {
      const r = await adminSetAmbassadorApplication(app.id, status, combinedNote());
      if (!r.ok) { notifyErr(r.message || 'That did not work. Try again.'); setBusy(null); return; }
      notifyOk(which === 'note' ? 'Note saved' : `${AMB_STATUS[status].word}`);
      setNote('');
      setAskDecline(false);
      await onAfter(which !== 'note');
    } catch (e) {
      notifyErr(errText(e));
    }
    setBusy(null);
  }

  const cv = app.cv_snapshot;
  const about: [string, string][] = [
    ['Where are you based?', [a.city, a.country].filter(Boolean).join(', ')],
    ['Your school or university, and your year', [a.school, a.year].filter(Boolean).join(', ')],
    ['Have you used Gavelling?', a.used_gavelling ?? ''],
  ];
  const plans: [string, string][] = [
    ['Your next 12 months of MUN', a.next_12_months ?? ''],
    ['Why do you want to be a Gavelling Ambassador?', a.why ?? ''],
    ['How would you bring Gavelling to MUNers and conferences around you?', a.how ?? ''],
    ['Is there a conference you organise, or could introduce us to?', a.intro ?? ''],
  ];
  const personal = [app.nationality, age !== null ? `${age} years old` : null].filter(Boolean).join(', ');

  return (
    <>
      <div className="flex items-center gap-4 flex-none" style={{ padding: '24px 32px 18px', borderBottom: `1px solid ${LINE}` }}>
        <CvAvatar userId={app.user_id || null} name={name} url={app.avatar_url} size={52} />
        <div className="flex-1 min-w-0">
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, overflowWrap: 'anywhere' }}>{name}</h2>
          <p style={{ margin: 0, fontSize: 13, color: INK_SOFT, overflowWrap: 'anywhere' }}>
            {[`Ambassador, round of ${roundWord}`, `sent ${shortDate(app.created_at)}`, app.email].filter(Boolean).join(' · ')}
          </p>
        </div>
        {queue
          ? <span style={{ fontSize: 13, color: INK_SOFT, whiteSpace: 'nowrap' }}>{queue.pos} of {queue.total} new</span>
          : <span style={{ fontSize: 13, fontWeight: st.weight, color: st.color, whiteSpace: 'nowrap' }}>{st.word}</span>}
        <button type="button" aria-label="Close" onClick={requestClose} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, width: 44, padding: 0 }}>
          <X size={18} strokeWidth={1.5} aria-hidden />
        </button>
      </div>

      <div className="flex gap-7 flex-wrap" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '22px 32px', overscrollBehavior: 'contain' }}>
        <div className="flex flex-col gap-[22px]" style={{ flex: '1 1 420px', minWidth: 0, paddingRight: 8 }}>
          <Part label="ABOUT">
            {about.map(([qq, v]) => <QA key={qq} q={qq} a={v} />)}
            <QA q="Nationality and age" a={personal} />
          </Part>

          <Part label={`MUN CV, ${cv.length} ${cv.length === 1 ? 'CONFERENCE' : 'CONFERENCES'}`}>
            {cv.length === 0 ? <p style={{ margin: 0, fontSize: 14, color: INK_SOFT }}>Not given</p> : cv.map((e: AmbassadorCvEntry, i) => {
              const role = e.allocation || (e.entry_type ? cap(e.entry_type) : '');
              const line = [[role, e.committee].filter(Boolean).join(', '), monthYear(e.event_date)].filter(Boolean).join(' · ');
              const awards = awardsOf(e.awards);
              return (
                <div key={i} className="flex items-start gap-3" style={{ padding: '10px 12px', borderRadius: 12, background: '#F7F3EA' }}>
                  <Flag size={18} strokeWidth={1.5} aria-hidden style={{ marginTop: 2, flex: 'none' }} />
                  <div className="min-w-0">
                    <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{e.conference_name || 'A conference'}</div>
                    {line && <div style={{ fontSize: 12, color: INK_SOFT, overflowWrap: 'anywhere' }}>{line}</div>}
                    {awards && <div style={{ fontSize: 12, fontWeight: 600, color: FOREST, marginTop: 2, overflowWrap: 'anywhere' }}>{awards}</div>}
                  </div>
                </div>
              );
            })}
          </Part>

          <Part label="PLANS">
            {plans.map(([qq, v]) => <QA key={qq} q={qq} a={v} />)}
          </Part>
        </div>

        <aside className="flex flex-col gap-3" style={{ width: 300, flex: 'none' }}>
          <div className="flex items-center gap-2">
            <NotebookPen size={18} strokeWidth={1.5} aria-hidden />
            <span style={{ fontSize: 14, fontWeight: 700 }}>Notes</span>
            <span style={{ fontSize: 12, color: INK_SOFT, marginLeft: 'auto' }}>Only admins</span>
          </div>
          {app.admin_note && (
            <div style={{ padding: 12, borderRadius: 12, background: IVORY, fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{app.admin_note}</div>
          )}
          <textarea
            aria-label="Add a note"
            placeholder="Add a note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="focus:outline-none focus-visible:ring-2"
            style={{ height: 120, border: `1px solid ${EDGE}`, borderRadius: 12, padding: '10px 12px', fontFamily: OUTFIT, fontSize: 13, lineHeight: 1.5, resize: 'none', color: INK }}
          />
          <button
            type="button"
            onClick={() => void save(app.status, 'note')}
            disabled={!!busy || !note.trim()}
            aria-busy={busy === 'note'}
            className="focus:outline-none focus-visible:ring-2"
            style={{ ...BTN2, alignSelf: 'flex-start', ...(busy === 'note' ? BUSY : null), ...(!note.trim() ? { opacity: 0.5, cursor: 'default' } : null) }}
          >
            {busy === 'note' ? 'Saving' : 'Save note'}
          </button>
        </aside>
      </div>

      <div className="flex items-center gap-3 flex-wrap flex-none" style={{ padding: '18px 32px 24px', borderTop: `1px solid ${LINE}` }}>
        {askDecline ? (<>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>Turn down {first}? This only sorts the list.</span>
          <button type="button" onClick={() => setAskDecline(false)} disabled={!!busy} className="focus:outline-none focus-visible:ring-2" style={BTN2}>Keep</button>
          <button type="button" onClick={() => void save('declined', 'declined')} disabled={!!busy} aria-busy={busy === 'declined'} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN, background: WINE, ...(busy === 'declined' ? BUSY : null) }}>
            {busy === 'declined' ? 'Saving' : 'Turn down'}
          </button>
        </>) : (<>
          <span style={{ flex: 1, fontSize: 13, color: INK_SOFT }}>These only sort the list. Email {first} yourself.</span>
          <button type="button" onClick={() => setAskDecline(true)} disabled={!!busy} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, color: WINE }}>Turn down</button>
          <button type="button" onClick={() => void save('shortlisted', 'shortlisted')} disabled={!!busy} aria-busy={busy === 'shortlisted'} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN2, ...(busy === 'shortlisted' ? BUSY : null) }}>
            <Bookmark size={16} strokeWidth={1.5} aria-hidden /> {busy === 'shortlisted' ? 'Saving' : 'Shortlist'}
          </button>
          <button type="button" onClick={() => void save('accepted', 'accepted')} disabled={!!busy} aria-busy={busy === 'accepted'} className="focus:outline-none focus-visible:ring-2" style={{ ...BTN, ...(busy === 'accepted' ? BUSY : null) }}>
            {busy === 'accepted' ? 'Saving' : 'Accept'}
          </button>
        </>)}
      </div>
    </>
  );
}

function Part({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.02em', color: FOREST }}>{label}</div>
      {children}
    </section>
  );
}

function QA({ q, a }: { q: string; a: string }) {
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 700 }}>{q}</div>
      <div style={{ fontSize: 14, lineHeight: 1.55, marginTop: 3, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: a.trim() ? INK : INK_SOFT }}>
        {a.trim() || 'Not given'}
      </div>
    </div>
  );
}
