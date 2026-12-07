'use client';

// Gavelling staff → Data → Ambassador Applications (gift 15, 6 Dec 2026).
// Every application sent through /ambassadors/apply (submit_ambassador_application) waits here: the team
// reads the answers and the MUN CV snapshot taken when it was sent, then shortlists, accepts or declines,
// with an optional note. Reads admin_ambassador_applications, writes admin_set_ambassador_application;
// platform admins only, enforced by the functions. Raw errors are fine here (admin).

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import { NEU, NEU_GRADIENTS, OUTFIT, NeuCard, NeuIconDisc } from '@/components/neu';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { CvAvatar } from '@/app/conferences/[slug]/participant/delegation/leaderKit';

type AmbStatus = 'submitted' | 'shortlisted' | 'accepted' | 'declined';

interface CvCard {
  id?: string;
  conference_name?: string | null;
  entry_type?: string | null;
  committee?: string | null;
  allocation?: string | null;
  event_date?: string | null;
  awards?: unknown;
}

interface AmbApplication {
  id: string;
  user_id: string | null;
  name: string | null;
  email: string | null;
  nationality: string | null;
  date_of_birth: string | null;
  avatar_url: string | null;
  answers: Record<string, string>;
  cv_snapshot: CvCard[];
  status: AmbStatus;
  admin_note: string | null;
  created_at: string;
  updated_at: string | null;
}

const TABS: { key: AmbStatus | null; label: string }[] = [
  { key: 'submitted', label: 'New' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'declined', label: 'Declined' },
  { key: null, label: 'All' },
];

const STATUS_WORDS: Record<AmbStatus, string> = { submitted: 'New', shortlisted: 'Shortlisted', accepted: 'Accepted', declined: 'Declined' };

const QUESTIONS: { key: string; label: string }[] = [
  { key: 'used_gavelling', label: 'Have you used Gavelling?' },
  { key: 'next_12_months', label: 'Your next 12 months of MUN' },
  { key: 'why', label: 'Why do you want to be a Gavelling Ambassador?' },
  { key: 'how', label: 'How would you bring Gavelling to MUNers and conferences around you?' },
  { key: 'intro', label: 'A conference you organise or could introduce us to' },
];

const BTN: CSSProperties = {
  fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, padding: '6px 12px', borderRadius: 10, cursor: 'pointer',
};
const FOREST_BTN: CSSProperties = { ...BTN, border: 'none', color: '#FFFFFF', background: 'linear-gradient(90deg,#1B3828,#2A5A3C)' };

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function ageFrom(dob: string | null): number | null {
  if (!dob) return null;
  const b = new Date(dob);
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a -= 1;
  return a;
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}

function awardsText(v: unknown): string {
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string' && x.trim()).join(', ');
  return typeof v === 'string' ? v : '';
}

function readRow(x: unknown): AmbApplication {
  const o = (x ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const answers = o.answers && typeof o.answers === 'object' ? o.answers as Record<string, string> : {};
  return {
    id: str(o.id) ?? '',
    user_id: str(o.user_id),
    name: str(o.name),
    email: str(o.email),
    nationality: str(o.nationality),
    date_of_birth: str(o.date_of_birth),
    avatar_url: str(o.avatar_url),
    answers,
    cv_snapshot: Array.isArray(o.cv_snapshot) ? o.cv_snapshot as CvCard[] : [],
    status: (['submitted', 'shortlisted', 'accepted', 'declined'] as AmbStatus[]).includes(o.status as AmbStatus) ? o.status as AmbStatus : 'submitted',
    admin_note: str(o.admin_note),
    created_at: str(o.created_at) ?? '',
    updated_at: str(o.updated_at),
  };
}

async function fetchList(status: AmbStatus | null): Promise<AmbApplication[]> {
  const c = await getFreshAuthedClient();
  if (!c) throw new Error('Your session has expired. Refresh the page.');
  const { data, error } = await c.rpc('admin_ambassador_applications', { p_status: status });
  if (error) throw error;
  return Array.isArray(data) ? data.map(readRow) : [];
}

export default function AmbassadorApplicationsCard() {
  const [tab, setTab] = useState<AmbStatus | null>('submitted');
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [items, setItems] = useState<AmbApplication[]>([]);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [list, fresh] = await Promise.all([
        fetchList(tab),
        tab === 'submitted' ? Promise.resolve(null) : fetchList('submitted'),
      ]);
      setItems(list);
      setWaiting(tab === 'submitted' ? list.length : (fresh?.length ?? null));
      setState('ready');
    } catch (e) {
      setMsg(errText(e));
      setState('error');
    }
  }, [tab]);

  useEffect(() => { void load(); }, [load]);

  async function setStatus(a: AmbApplication, status: AmbStatus) {
    if (busyId) return;
    setBusyId(a.id);
    setMsg('');
    try {
      const c = await getFreshAuthedClient();
      if (!c) throw new Error('Your session has expired. Refresh the page.');
      const { data, error } = await c.rpc('admin_set_ambassador_application', { p_id: a.id, p_status: status, p_note: (notes[a.id] ?? '').trim() || null });
      if (error) throw error;
      const ans = (data ?? {}) as { ok?: boolean; message?: string };
      if (ans.ok === false) setMsg(ans.message ?? 'That did not work. Try again.');
      else if (ans.message) setMsg(ans.message);
      setConfirmId(null);
      setNotes((n) => ({ ...n, [a.id]: '' }));
      await load();
    } catch (e) {
      setMsg(errText(e));
    } finally {
      setBusyId(null);
    }
  }

  const text = (s: CSSProperties = {}): CSSProperties => ({ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, overflowWrap: 'anywhere', ...s });

  return (
    <NeuCard className="p-5">
      <div className="flex items-center gap-3 mb-4">
        <NeuIconDisc gradient={NEU_GRADIENTS.gold} icon={Users} size={40} />
        <div>
          <h3 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 18, color: NEU.ink }}>
            Ambassador Applications{waiting !== null ? <span style={{ fontWeight: 600, color: NEU.inkSoft }}> · {waiting} waiting</span> : null}
          </h3>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Read each application and its MUN CV, then shortlist, accept or decline. A note is saved with the decision.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {TABS.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => { setTab(t.key); setConfirmId(null); setOpenId(null); }}
            className="focus:outline-none"
            style={{ ...BTN, border: 'none', backgroundColor: tab === t.key ? '#1B3828' : 'rgba(27,56,40,0.07)', color: tab === t.key ? '#FFFFFF' : NEU.ink }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && <p style={text({ marginBottom: 10 })}>{msg}</p>}

      {state === 'loading' && <p style={text({ color: NEU.inkSoft })}>Loading…</p>}
      {state === 'error' && <p style={text({ color: '#8B2020' })}>Could not load the applications.</p>}
      {state === 'ready' && items.length === 0 && <p style={text({ color: NEU.inkSoft })}>Nothing here.</p>}

      {state === 'ready' && items.length > 0 && (
        <div className="flex flex-col gap-3">
          {items.map((a) => {
            const open = openId === a.id;
            const busy = busyId === a.id;
            const name = a.name || 'Someone';
            const age = ageFrom(a.date_of_birth);
            const place = [a.answers.city, a.answers.country].filter(Boolean).join(', ');
            const school = [a.answers.school, a.answers.year].filter(Boolean).join(' · ');
            return (
              <div key={a.id} className="rounded-xl p-4" style={{ backgroundColor: '#FFFFFF', boxShadow: NEU.ring }}>
                <div className="flex items-start gap-3">
                  <CvAvatar userId={a.user_id} name={name} url={a.avatar_url} size={44} />
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : a.id)}
                    aria-expanded={open}
                    className="focus:outline-none flex-1 min-w-0 text-left"
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: OUTFIT, fontWeight: 800, fontSize: 16, color: NEU.ink, overflowWrap: 'anywhere' }}>
                      {name}
                      <ChevronDown size={16} strokeWidth={1.75} aria-hidden style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 150ms ease' }} />
                    </span>
                    <span style={{ display: 'block', ...text({ fontSize: 12.5, color: NEU.inkSoft, marginTop: 2 }) }}>
                      {[a.nationality, age !== null ? `${age} years old` : null, place || null, fmtDate(a.created_at), STATUS_WORDS[a.status]].filter(Boolean).join(' · ')}
                    </span>
                  </button>
                </div>
                {a.email ? (
                  <p style={text({ marginTop: 6 })}>
                    <a href={`mailto:${a.email}`} style={{ fontWeight: 700, color: NEU.ink, textDecoration: 'underline', textUnderlineOffset: 3 }}>{a.email}</a>
                  </p>
                ) : null}

                {open && (
                  <div className="mt-3 flex flex-col gap-3">
                    <div>
                      <p style={text({ fontWeight: 700, fontSize: 12.5, color: NEU.inkSoft })}>Where are you based?</p>
                      <p style={text({ fontSize: 13.5, whiteSpace: 'pre-wrap' })}>{place || 'Not given'}</p>
                    </div>
                    <div>
                      <p style={text({ fontWeight: 700, fontSize: 12.5, color: NEU.inkSoft })}>School or university and year</p>
                      <p style={text({ fontSize: 13.5, whiteSpace: 'pre-wrap' })}>{school || 'Not given'}</p>
                    </div>
                    {QUESTIONS.map((q) => (
                      <div key={q.key}>
                        <p style={text({ fontWeight: 700, fontSize: 12.5, color: NEU.inkSoft })}>{q.label}</p>
                        <p style={text({ fontSize: 13.5, whiteSpace: 'pre-wrap' })}>{a.answers[q.key] || 'Not given'}</p>
                      </div>
                    ))}
                    <div>
                      <p style={text({ fontWeight: 700, fontSize: 12.5, color: NEU.inkSoft, marginBottom: 6 })}>MUN CV when they applied</p>
                      {a.cv_snapshot.length === 0 ? (
                        <p style={text({ color: NEU.inkSoft })}>No conferences</p>
                      ) : (
                        <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))' }}>
                          {a.cv_snapshot.map((e, ix) => {
                            const awards = awardsText(e.awards);
                            return (
                              <div key={e.id ?? ix} className="rounded-lg p-3" style={{ background: '#FAF8F3', boxShadow: 'inset 0 0 0 1px rgba(27,56,40,0.1)' }}>
                                <p style={text({ fontWeight: 800, fontSize: 13.5 })}>{e.conference_name || 'A conference'}</p>
                                <p style={text({ fontSize: 12.5, color: NEU.inkSoft })}>
                                  {[e.entry_type ? (() => { const t = e.entry_type.replace(/[_-]/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); })() : null, e.committee, e.allocation, fmtDate(e.event_date)].filter(Boolean).join(' · ')}
                                </p>
                                {awards ? <p style={text({ fontSize: 12.5, fontWeight: 700, marginTop: 2 })}>{awards}</p> : null}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {a.admin_note ? <p style={text({ fontSize: 12.5, color: NEU.inkSoft })}>Note: {a.admin_note}</p> : null}

                    <div>
                      <label htmlFor={`amb-note-${a.id}`} style={text({ fontWeight: 700, fontSize: 12.5, color: NEU.inkSoft, display: 'block', marginBottom: 4 })}>Note (optional)</label>
                      <textarea
                        id={`amb-note-${a.id}`}
                        rows={2}
                        value={notes[a.id] ?? ''}
                        onChange={(ev) => setNotes((n) => ({ ...n, [a.id]: ev.target.value }))}
                        className="focus:outline-none"
                        style={{ width: '100%', fontFamily: OUTFIT, fontSize: 13.5, padding: '8px 10px', borderRadius: 10, border: '1.5px solid rgba(27,56,40,0.2)', resize: 'vertical' }}
                      />
                    </div>

                    {confirmId === a.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span style={text({ fontWeight: 700, color: '#8B2020' })}>Decline this application?</span>
                        <button type="button" disabled={busy} onClick={() => void setStatus(a, 'declined')} className="focus:outline-none" style={{ ...BTN, border: 'none', color: '#FFFFFF', background: '#8B2020' }}>{busy ? 'Declining' : 'Yes'}</button>
                        <button type="button" disabled={busy} onClick={() => setConfirmId(null)} className="focus:outline-none" style={{ ...BTN, border: '1.5px solid #1C1410', background: '#FFFFFF', color: NEU.ink }}>Keep it</button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {a.status !== 'shortlisted' && (
                          <button type="button" disabled={busy} onClick={() => void setStatus(a, 'shortlisted')} className="focus:outline-none" style={{ ...BTN, border: '1.5px solid #1B3828', background: '#FFFFFF', color: NEU.ink }}>Shortlist</button>
                        )}
                        {a.status !== 'accepted' && (
                          <button type="button" disabled={busy} onClick={() => void setStatus(a, 'accepted')} className="focus:outline-none" style={FOREST_BTN}>Accept</button>
                        )}
                        {a.status !== 'declined' && (
                          <button type="button" disabled={busy} onClick={() => setConfirmId(a.id)} className="focus:outline-none" style={{ ...BTN, border: '1.5px solid #8B2020', color: '#8B2020', background: '#FFFFFF' }}>Decline</button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </NeuCard>
  );
}
