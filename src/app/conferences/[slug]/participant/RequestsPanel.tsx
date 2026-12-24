'use client';

// Ask the organisers, never gated (Peter, 23 Dec 2026: "just a box"): write a question,
// send it, and the old ones are folded below. The list holds the participant's own
// conference_requests threads across every kind (question / swap_request /
// swap_notice), plus a delegation leader's society-wide swap threads (any leader
// sees the same state, not just whoever sent it: RLS permits this). Only 'question'
// threads take a reply; swap threads are read-only here.

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { notifyOrganizersOfRequest } from '@/lib/emailEvents';
import { notifyErr } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { conferenceImageSrc } from '@/lib/listingImage';
import { MONTHS_SHORT } from '@/lib/conferenceDates';
import { LogoDisc, discLetters } from '@/components/LogoDisc';
import CrispButton from '@/components/CrispButton';
import { DashCard } from './dashboardKit';
import type { ParticipantApplication } from './types';

interface SwapMetadata {
  society_id?: string;
  app_a?: string;
  app_b?: string;
  member_a?: string;
  member_b?: string;
  /** A seat change (Request Reshuffling, 5 Nov 2026) carries strings and one member. */
  before?: { a?: string; b?: string } | string;
  after?: { a?: string; b?: string } | string;
  action?: 'place' | 'unplace';
  member?: string;
}

/** One side of an old swap's before / after. */
function swapSide(v: SwapMetadata['before'], side: 'a' | 'b'): string | undefined {
  return v && typeof v === 'object' ? v[side] : undefined;
}

interface RequestRow {
  id: string;
  kind: string;
  subject: string;
  status: string;
  last_message_at: string;
  created_at: string;
  user_id: string;
  metadata: SwapMetadata;
  participant_seen_at: string | null;
}

interface RequestMessageRow {
  id: string;
  request_id: string;
  sender_user_id: string;
  is_organizer: boolean;
  body: string;
  created_at: string;
}

// Last activity = the greater of the thread's own created_at and its newest
// message's created_at — a new message from either side bumps a thread to
// the top; a status-only change (no message) never moves it. Computed
// client-side off the actually-loaded messages rather than trusted from
// last_message_at, which isn't bumped on every insert path.
function lastActivityOf(r: RequestRow, msgMap: Map<string, RequestMessageRow[]>): string {
  const msgs = msgMap.get(r.id);
  const latest = msgs && msgs.length > 0 ? msgs[msgs.length - 1].created_at : null;
  return latest && latest > r.created_at ? latest : r.created_at;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}
function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** The thread's subject, which the organisers' inbox lists: the first line of the question, cut at a word. */
const SUBJECT_MAX = 80;
function subjectOf(text: string): string {
  const line = text.trim().split('\n')[0].replace(/\s+/g, ' ').trim();
  if (line.length <= SUBJECT_MAX) return line;
  const cut = line.slice(0, SUBJECT_MAX);
  const space = cut.lastIndexOf(' ');
  return `${(space > 40 ? cut.slice(0, space) : cut).replace(/[,;:.]$/, '')}…`;
}

const isSwap = (r: RequestRow) => r.kind === 'swap_request' || r.kind === 'swap_notice';

const INK = '#1C1410';
const SOFT = '#55483C';
const FIELD = 'w-full rounded-xl bg-[#FAF8F3] px-4 text-[16px] leading-[1.45] text-[#1C1410] placeholder:text-[#6B5F52] '
  + 'shadow-[inset_0_0_0_1px_rgba(28,20,16,0.18)] border-0 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--gv-main)]';
// The page wears the conference's colours, so its buttons do too.
const THEMED: React.CSSProperties = { background: 'var(--gv-main)', color: 'var(--gv-on-main, #FFFFFF)' };

/** What a swap or a move changes, one line per person. */
function SwapLines({ meta }: { meta: SwapMetadata }) {
  const lines = typeof meta.action === 'string'
    ? [[meta.member ?? 'Member', typeof meta.before === 'string' ? meta.before : 'None', typeof meta.after === 'string' ? meta.after : 'None']]
    : (['a', 'b'] as const).map(k => [
        (k === 'a' ? meta.member_a : meta.member_b) ?? `Member ${k.toUpperCase()}`,
        swapSide(meta.before, k) ?? 'None',
        swapSide(meta.after, k) ?? 'None',
      ]);
  return (
    <ul className="m-0 mb-4 list-none p-0 text-[15.5px] leading-[1.55]" style={{ color: INK }}>
      {lines.map(([who, from, to], i) => (
        <li key={i} className="[overflow-wrap:anywhere]"><b>{who}</b>: {from} → {to}</li>
      ))}
    </ul>
  );
}

export default function RequestsPanel({ conferenceId, applicationId, myApplications, activeRole }: {
  conferenceId: string;
  applicationId: string | null;
  myApplications: ParticipantApplication[];
  /** The role of the currently active application in ParticipantView's role
   *  switcher. Society swap threads (leader-only under RLS) only belong in
   *  this panel while that active view is itself a leader role — a dual-role
   *  account viewing as Delegate must not see them just because one of their
   *  OTHER applications happens to be a leader. */
  activeRole: string;
}) {
  const { user, session } = useAuth();
  const userId = user?.id ?? null;

  const leaderSocietyId = useMemo(() => {
    if (activeRole !== 'head-delegate' && activeRole !== 'faculty-advisor') return null;
    const activeApp = myApplications.find(a => a.id === applicationId);
    if (!activeApp || activeApp.status === 'rejected' || activeApp.status === 'withdrawn' || !activeApp.society_id) return null;
    return activeApp.society_id;
  }, [myApplications, applicationId, activeRole]);

  const [conf, setConf] = useState<{ acronym: string | null; slug: string; logo_url: string | null; listed_by: string | null } | null>(null);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [messagesByRequest, setMessagesByRequest] = useState<Map<string, RequestMessageRow[]>>(new Map());
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [question, setQuestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  // null = not touched: open by itself while an answer is waiting to be read.
  const [listOpen, setListOpen] = useState<boolean | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  // The team's name and logo on the card. Without them it says "Ask the Organisers".
  useEffect(() => {
    let live = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return;
      const { data } = await supabase.from('conferences').select('acronym, slug, logo_url, listed_by').eq('id', conferenceId).maybeSingle();
      if (live && data) setConf(data as { acronym: string | null; slug: string; logo_url: string | null; listed_by: string | null });
    })();
    return () => { live = false; };
  }, [conferenceId]);

  const loadRequests = useCallback(async () => {
    if (!userId) return;
    const supabase = await getFreshAuthedClient();
    if (!supabase) { setLoadState('failed'); return; }
    const SELECT = 'id, kind, subject, status, last_message_at, created_at, user_id, metadata, participant_seen_at';

    const [own, society] = await Promise.all([
      supabase
        .from('conference_requests')
        .select(SELECT)
        .eq('conference_id', conferenceId)
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      leaderSocietyId
        ? supabase
            .from('conference_requests')
            .select(SELECT)
            .eq('conference_id', conferenceId)
            .in('kind', ['swap_request', 'swap_notice'])
            .eq('metadata->>society_id', leaderSocietyId)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [] as RequestRow[], error: null }),
    ]);
    if (own.error || society.error) {
      friendlyError(own.error ?? society.error);
      setLoadState('failed');
      return;
    }

    // "Own threads" is filtered by user_id alone, so a dual-role account's
    // OWN swap_request/swap_notice (created while acting as a leader on a
    // DIFFERENT application) would otherwise leak into a non-leader active
    // view — leaderSocietyId being null here means this view isn't a leader
    // view, so drop swap-kind rows even from the user's own results.
    const merged = new Map<string, RequestRow>();
    for (const row of ((own.data ?? []) as unknown as RequestRow[])) {
      if (leaderSocietyId || !isSwap(row)) merged.set(row.id, row);
    }
    for (const row of ((society.data ?? []) as unknown as RequestRow[])) merged.set(row.id, row);
    const rows = Array.from(merged.values());

    // Every message per thread, not just the latest: the open thread, the new
    // answers and the order of the list all come from it.
    const map = new Map<string, RequestMessageRow[]>();
    if (rows.length > 0) {
      const { data: msgData, error: msgError } = await supabase
        .from('conference_request_messages')
        .select('id, request_id, sender_user_id, is_organizer, body, created_at')
        .in('request_id', rows.map(r => r.id))
        .order('created_at', { ascending: true });
      if (msgError) {
        friendlyError(msgError);
        setLoadState('failed');
        return;
      }
      for (const m of ((msgData ?? []) as RequestMessageRow[])) {
        const list = map.get(m.request_id) ?? [];
        list.push(m);
        map.set(m.request_id, list);
      }
    }
    setMessagesByRequest(map);
    // Last-activity-wins: a new message (either side) bumps the thread to
    // the top; a status-only change with no message never moves it.
    setRequests(rows.sort((a, b) => lastActivityOf(b, map).localeCompare(lastActivityOf(a, map))));
    setLoadState('ready');
  }, [conferenceId, userId, leaderSocietyId]);

  // Started a microtask later so no state is set synchronously in the effect.
  useEffect(() => { void Promise.resolve().then(() => loadRequests()); }, [loadRequests]);

  // A swap request from the delegation page and a question from the box both land
  // in this same table, so a new thread shows without waiting for the next visit.
  useEffect(() => {
    function onRequestsChanged() { void loadRequests(); }
    window.addEventListener('gv-requests-changed', onRequestsChanged);
    return () => window.removeEventListener('gv-requests-changed', onRequestsChanged);
  }, [loadRequests]);

  // Unread = organizer messages newer than participant_seen_at; every
  // message counts when the stamp is null (never opened).
  function unreadCountOf(r: RequestRow): number {
    const msgs = messagesByRequest.get(r.id) ?? [];
    return msgs.filter(m => m.is_organizer && (!r.participant_seen_at || m.created_at > r.participant_seen_at)).length;
  }

  function toggleThread(id: string) {
    setReplyText('');
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    setListOpen(true);
    // Read at once on screen; the stamp is saved behind it. A failed stamp means
    // "New answer" comes back on the next visit, worth logging.
    setRequests(prev => prev.map(r => (r.id === id ? { ...r, participant_seen_at: new Date().toISOString() } : r)));
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return;
      const { error } = await supabase.rpc('mark_request_seen', { p_request_id: id });
      if (error) console.error('[RequestsPanel] mark_request_seen failed:', error);
      // Then the thread as it is now, for a page that has been open a while.
      else await loadRequests();
    })();
  }

  // A thread whose first message failed: the retry writes into it, not into a second one.
  const unsentThread = useRef<{ id: string; subject: string } | null>(null);

  async function handleCreate() {
    if (!session || !user || !question.trim() || submitting) return;
    setSubmitting(true);
    setSent(false);
    const supabase = getAuthedClient(session.access_token);
    const subject = subjectOf(question);
    let threadId = unsentThread.current?.subject === subject ? unsentThread.current.id : null;
    if (!threadId) {
      const { data: reqRow, error } = await supabase
        .from('conference_requests')
        .insert({
          conference_id: conferenceId,
          user_id: user.id,
          application_id: applicationId,
          subject,
          kind: 'question',
        })
        .select('id')
        .single();
      if (error || !reqRow) {
        notifyErr(friendlyError(error, "Your question wasn't sent. Please try again."), 'requests');
        setSubmitting(false);
        return;
      }
      threadId = (reqRow as { id: string }).id;
      unsentThread.current = { id: threadId, subject };
    }
    const { error: messageError } = await supabase.from('conference_request_messages').insert({
      request_id: threadId,
      sender_user_id: user.id,
      is_organizer: false,
      body: question.trim(),
    });
    if (messageError) {
      notifyErr(friendlyError(messageError, "Your question wasn't sent. Please try again."), 'requests');
      setSubmitting(false);
      return;
    }
    unsentThread.current = null;
    // Secondary effect, deliberately not awaited and never able to fail the
    // thread that was already created: tell the organizing team a question
    // is waiting. email_outbox is organizer-write-only, so this goes through
    // the participant queue route rather than straight to the DB.
    void notifyOrganizersOfRequest(session.access_token, conferenceId, threadId);
    setSubmitting(false);
    setQuestion('');
    setSent(true);
    window.dispatchEvent(new CustomEvent('gv-requests-changed'));
  }

  async function handleReply() {
    if (!session || !user || !openId || !replyText.trim() || replying) return;
    setReplying(true);
    const supabase = getAuthedClient(session.access_token);
    const { error: messageError } = await supabase.from('conference_request_messages').insert({
      request_id: openId,
      sender_user_id: user.id,
      is_organizer: false,
      body: replyText.trim(),
    });
    if (messageError) {
      notifyErr(friendlyError(messageError, "Your reply wasn't sent. Please try again."), 'requests');
      setReplying(false);
      return;
    }
    // The reply is saved by now: a failed thread stamp is logged, never shown as a lost reply.
    const { data: stamped, error: stampError } = await supabase.from('conference_requests').update({
      last_message_at: new Date().toISOString(),
      seen_by_organizer: false,
    }).eq('id', openId).select('id');
    if (stampError || !stamped?.length) console.error('[RequestsPanel] thread stamp not saved:', stampError);
    setReplyText('');
    setReplying(false);
    await loadRequests();
  }

  const acronym = conf?.acronym?.trim();
  const unreadThreads = requests.filter(r => unreadCountOf(r) > 0).length;
  const showList = listOpen ?? unreadThreads > 0;
  const noun = requests.some(isSwap) ? 'questions and requests' : requests.length === 1 ? 'question' : 'questions';
  const listLabel = showList
    ? `Hide your ${noun}`
    : unreadThreads > 0
      ? `${unreadThreads} new ${unreadThreads === 1 ? 'answer' : 'answers'}`
      : `See your ${requests.length === 1 ? '' : `${requests.length} `}${noun}`;

  return (
    <div className="pt-9">
      <DashCard className="relative">
        <LogoDisc
          src={conf ? conferenceImageSrc(conf, 'logo', conf.logo_url) : null}
          size={76}
          fallbackText={discLetters(acronym)}
          className="mx-auto"
          style={{ marginTop: -58, boxShadow: '0 0 0 4px #FFFFFF, 0 6px 16px -6px rgba(60,44,20,0.4)' }}
        />
        <h3 className="m-0 mt-3 text-center text-[24px] font-extrabold leading-[1.18] tracking-[-0.02em] [overflow-wrap:anywhere] [text-wrap:balance]" style={{ color: INK }}>
          {acronym ? `Ask the ${acronym} Team` : 'Ask the Organisers'}
        </h3>

        <textarea
          value={question}
          onChange={e => { setQuestion(e.target.value); if (sent) setSent(false); }}
          placeholder="What would you like to know?"
          aria-label="Your question"
          rows={4}
          className={`${FIELD} mt-5 block resize-y py-3`}
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {requests.length > 0 ? (
            <button
              type="button"
              onClick={() => setListOpen(!showList)}
              aria-expanded={showList}
              className="min-h-[44px] cursor-pointer rounded-lg border-0 bg-transparent p-0 text-left text-[15.5px] font-bold underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
              style={{ color: INK }}
            >
              {listLabel}
            </button>
          ) : <span />}
          <CrispButton tone="forest" size={48} onClick={() => { void handleCreate(); }} disabled={submitting || !question.trim()} className="min-w-[130px]" style={THEMED}>
            {submitting ? 'Sending…' : 'Send'}
          </CrispButton>
        </div>
        {sent && <p role="status" className="m-0 mt-3 text-[15.5px] font-semibold" style={{ color: '#1F5B37' }}>Sent. Their answer will show here.</p>}

        {loadState === 'failed' && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[15.5px]" style={{ color: '#8B2020' }}>Your earlier questions could not be loaded.</p>
            <CrispButton tone="line" onClick={() => { setLoadState('loading'); void loadRequests(); }}>Try again</CrispButton>
          </div>
        )}

        {showList && requests.length > 0 && (
          <ul className="m-0 mt-5 flex list-none flex-col gap-2.5 p-0">
            {requests.map(r => {
              const msgs = messagesByRequest.get(r.id) ?? [];
              const last = msgs[msgs.length - 1];
              const unread = unreadCountOf(r) > 0;
              const open = openId === r.id;
              return (
                <li key={r.id} className="overflow-hidden rounded-2xl" style={{ background: '#F5F0E4' }}>
                  <button
                    type="button"
                    onClick={() => toggleThread(r.id)}
                    aria-expanded={open}
                    className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border-0 bg-transparent px-4 py-3.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#B6871F]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] font-bold leading-[1.35] [overflow-wrap:anywhere]" style={{ color: INK }}>{r.subject}</span>
                      {!open && (
                        <span className="mt-1 block text-[14.5px] leading-[1.45]" style={{ color: SOFT }}>
                          {unread
                            ? <b style={{ color: '#7A5812' }}>New answer</b>
                            : last?.is_organizer
                              ? <span className="line-clamp-2 [overflow-wrap:anywhere]">{last.body}</span>
                              : r.status === 'closed' ? 'Closed' : 'Waiting for the organisers'}
                        </span>
                      )}
                    </span>
                    <ChevronDown size={20} strokeWidth={2.2} aria-hidden className="mt-0.5 shrink-0 transition-transform duration-150" style={{ color: SOFT, transform: open ? 'rotate(180deg)' : undefined }} />
                  </button>

                  {open && (
                    <div className="px-4 pb-4">
                      {isSwap(r) && <SwapLines meta={r.metadata ?? {}} />}
                      {r.kind === 'swap_request' && r.status === 'open' && (
                        <p className="m-0 mb-4 text-[15px] font-semibold" style={{ color: '#7A5812' }}>Waiting for the organisers</p>
                      )}
                      <div className="flex flex-col gap-3" style={{ maxHeight: 'min(420px, 50dvh)', overflowY: 'auto' }}>
                        {msgs.map(m => {
                          const mine = m.sender_user_id === userId && !m.is_organizer;
                          return (
                            <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                              <p
                                className="m-0 max-w-[84%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15.5px] leading-[1.5] [overflow-wrap:anywhere]"
                                style={mine ? THEMED : { background: '#FFFFFF', color: INK }}
                              >
                                {m.body}
                              </p>
                              <span className="mt-1 text-[13px]" style={{ color: SOFT }}>
                                {mine ? '' : `${m.is_organizer ? 'Organisers' : 'Your delegation'}, `}{fmtDate(m.created_at)}, {fmtTime(m.created_at)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {/* Only question threads take a reply: a swap is decided by the
                          organisers or on the delegation page, not here. */}
                      {r.kind === 'question' && (
                        <form className="mt-4 flex gap-2.5" onSubmit={e => { e.preventDefault(); void handleReply(); }}>
                          <input
                            value={replyText}
                            onChange={e => setReplyText(e.target.value)}
                            placeholder="Write a reply"
                            aria-label="Your reply"
                            className={`${FIELD} h-12 min-w-0 flex-1`}
                            style={{ background: '#FFFFFF' }}
                          />
                          <CrispButton tone="forest" size={48} type="submit" disabled={replying || !replyText.trim()} style={THEMED}>
                            {replying ? 'Sending…' : 'Reply'}
                          </CrispButton>
                        </form>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DashCard>
    </div>
  );
}
