'use client';

// Premium applicants: one row per person with the answers laid out to read,
// and Accept / Reject (admin_job_premium_decide, no email).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Check, CircleCheck, CircleX, Clock, Mail, X } from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import { CircleFlag } from '@/components/CircleFlag';
import Loader from '@/components/Loader';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { NUM, RED, fmtDate } from '../staffBits';
import { rpc, SoftButton, writeError, type AdminListing } from './shared';

interface Applicant {
  apply_id: string;
  status: string;
  answers: { id: string; answer: string }[] | Record<string, string> | null;
  applied_at: string | null;
  user_id: string;
  name: string | null;
  email: string | null;
  avatar_url: string | null;
}

function answerList(a: Applicant['answers']): { id: string; answer: string }[] {
  if (!a) return [];
  if (Array.isArray(a)) return a.map(x => ({ id: String(x?.id ?? ''), answer: String(x?.answer ?? '') }));
  if (typeof a === 'object') return Object.entries(a).map(([id, answer]) => ({ id, answer: String(answer ?? '') }));
  return [];
}

function statusLook(status: string) {
  if (status === 'accepted') return { Icon: CircleCheck, word: 'Accepted', color: NEU.forest };
  if (status === 'rejected') return { Icon: CircleX, word: 'Rejected', color: RED };
  return { Icon: Clock, word: 'Waiting', color: '#8A5A1F' };
}

export default function ApplicantsPanel({ listing }: { listing: AdminListing }) {
  const [rows, setRows] = useState<Applicant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const apply = useCallback((r: { data: { ok: boolean; applicants?: Applicant[] } | null; error: string | null }) => {
    if (r.error) { setError(r.error); setRows([]); return; }
    if (!r.data?.ok) { setError('Not authorised.'); setRows([]); return; }
    setError(null);
    setRows(r.data.applicants ?? []);
  }, []);
  const fetchApplicants = useCallback(
    () => rpc<{ ok: boolean; applicants?: Applicant[] }>('admin_job_premium_applicants', { p_id: listing.id }),
    [listing.id],
  );
  const load = useCallback(async () => { apply(await fetchApplicants()); }, [apply, fetchApplicants]);

  useEffect(() => {
    let cancelled = false;
    void fetchApplicants().then(r => { if (!cancelled) apply(r); });
    return () => { cancelled = true; };
  }, [fetchApplicants, apply]);

  const questionText = useMemo(() => {
    const m: Record<string, string> = {};
    for (const qq of listing.questions ?? []) m[qq.id] = qq.text;
    return m;
  }, [listing.questions]);

  const decide = async (a: Applicant, status: 'accepted' | 'rejected') => {
    if (busyId) return;
    setBusyId(a.apply_id);
    const r = await rpc('admin_job_premium_decide', { p_apply: a.apply_id, p_status: status });
    setBusyId(null);
    const e = writeError(r);
    if (e) { notifyErr(e); return; }
    notifyOk(status === 'accepted' ? 'Accepted' : 'Rejected');
    void load();
  };

  return (
    <div className="mt-4 pt-4 flex flex-col gap-3" style={{ borderTop: '1px solid color-mix(in srgb, var(--gv-main) 10%, transparent)' }}>
      <div className="flex items-baseline gap-2 flex-wrap">
        <p style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: NEU.ink }}>Applicants</p>
        <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>Accepting or rejecting sends no email</p>
      </div>
      {error && <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: RED }}>{error}</p>}
      {rows === null ? (
        <div className="py-4 flex justify-center"><Loader /></div>
      ) : rows.length === 0 ? (
        <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>No applicants yet.</p>
      ) : rows.map(a => {
        const st = statusLook(a.status);
        const answers = answerList(a.answers);
        const busy = busyId === a.apply_id;
        return (
          <div key={a.apply_id} style={{ background: '#FFFFFF', borderRadius: 14, border: '1px solid color-mix(in srgb, var(--gv-main) 10%, transparent)', padding: '12px 16px' }}>
            <div className="flex items-center gap-3 flex-wrap">
              <CircleFlag logoUrl={a.avatar_url} label={a.name || a.email || 'Applicant'} size={38} decorative />
              <div className="flex-1" style={{ minWidth: 220 }}>
                <p style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: NEU.ink, overflowWrap: 'anywhere' }}>{a.name || 'No name'}</p>
                <div className="flex items-center gap-x-4 gap-y-1 flex-wrap" style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft }}>
                  <span className="inline-flex items-center gap-1.5" style={{ overflowWrap: 'anywhere' }}>
                    <Mail size={13} strokeWidth={1.5} aria-hidden />{a.email ?? 'No email'}
                  </span>
                  <span className="inline-flex items-center gap-1.5" style={NUM}>
                    <Calendar size={13} strokeWidth={1.5} aria-hidden />Applied {fmtDate(a.applied_at)}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: st.color }}>
                <st.Icon size={15} strokeWidth={1.5} aria-hidden />{st.word}
              </span>
              <div className="flex gap-2">
                <SoftButton icon={Check} onClick={() => void decide(a, 'accepted')} busy={busy} disabled={!!busyId || a.status === 'accepted'}>Accept</SoftButton>
                <SoftButton icon={X} onClick={() => void decide(a, 'rejected')} busy={busy} disabled={!!busyId || a.status === 'rejected'} danger>Reject</SoftButton>
              </div>
            </div>
            {answers.length > 0 && (
              <dl className="mt-3 grid gap-x-6 gap-y-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                {answers.map((x, i) => (
                  <div key={`${x.id}-${i}`}>
                    <dt style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{questionText[x.id] ?? x.id}</dt>
                    <dd style={{ fontFamily: OUTFIT, fontSize: 13.5, color: NEU.ink, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', marginTop: 2 }}>{x.answer || 'No answer'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        );
      })}
    </div>
  );
}
