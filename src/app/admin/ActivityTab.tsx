'use client';

// Staff activity feed. Everything that happened on the platform, newest first,
// one row per event, grouped by day.
//
// THERE IS NO AUDIT TABLE. Verified against the live schema: no audit_log, no
// events, no activity table of any kind exists. So this feed is a UNION over the
// real tables, keyed on whatever timestamp each of them actually records. That
// has two consequences worth knowing before trusting a row:
//   • only events that left a timestamped row can appear at all, and
//   • a few kinds are APPROXIMATIONS — see the "how complete is this" hint in
//     the header, and APPROXIMATE_KINDS below.
//
// SECURITY: admin_activity_feed() is SECURITY DEFINER and raises 'not
// authorised' unless is_platform_admin(), exactly like admin_conference_overview.
//
// PAGINATION: keyset, not offset. The cursor is the last row's
// (occurred_at, event_id) pair — the feed grows without bound and must never be
// loaded whole.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  UserPlus, CalendarPlus, Globe, Layers, FileText, RotateCcw, Gavel, LogIn,
  Wallet, MessageSquare, Star, Award, Megaphone, Mail, ArrowUpRight,
} from 'lucide-react';
// The shared avatar (src/components/Avatar.tsx) instead of a local copy.
import Avatar from '@/components/Avatar';
import Loader from '@/components/Loader';
import { HoverHint, InfoHint } from '@/components/HoverHint';
import { NEU, OUTFIT } from '@/components/neu';
import { UserDrawer } from './UsersTab';
import { NUM, RED, WHITE_CARD } from './staffBits';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';

const PAGE_SIZE = 60;

interface Event {
  event_id: string;
  occurred_at: string;
  kind: string;
  actor_id: string | null;
  actor_name: string;
  actor_avatar: string | null;
  subject: string;
  detail: string;
  link_href: string | null;
}

type LucideGlyph = React.ComponentType<{ size?: number; style?: React.CSSProperties; strokeWidth?: number }>;

// The colour of a kind's icon, from the shared tokens: forest for people and
// applications, gold for set-up, green for outcomes and money, red for inbound.
type Tone = 'forest' | 'gold' | 'green' | 'red';
const TONE: Record<Tone, string> = { forest: NEU.forest, gold: NEU.deepGold, green: NEU.green, red: RED };

interface KindDef { key: string; label: string; icon: LucideGlyph; tone: Tone }

// Order here is the order of the filters. Grouped: people, conferences,
// applications, money, inbound.
const KINDS: KindDef[] = [
  { key: 'signup', label: 'Sign-ups', icon: UserPlus, tone: 'forest' },
  { key: 'cv_entry', label: 'CV entries', icon: Award, tone: 'forest' },
  { key: 'conference_created', label: 'Conference created', icon: CalendarPlus, tone: 'gold' },
  { key: 'conference_published', label: 'Published', icon: Globe, tone: 'green' },
  { key: 'committee_added', label: 'Committee added', icon: Layers, tone: 'gold' },
  { key: 'application_submitted', label: 'Applications', icon: FileText, tone: 'forest' },
  { key: 'application_resubmitted', label: 'Resubmitted', icon: RotateCcw, tone: 'gold' },
  { key: 'application_decision', label: 'Decisions', icon: Gavel, tone: 'green' },
  { key: 'application_checkin', label: 'Check-ins', icon: LogIn, tone: 'green' },
  { key: 'payment', label: 'Payments', icon: Wallet, tone: 'green' },
  { key: 'conference_request', label: 'Participant requests', icon: MessageSquare, tone: 'forest' },
  { key: 'review', label: 'Reviews', icon: Star, tone: 'gold' },
  { key: 'enquiry', label: 'Enquiries', icon: Mail, tone: 'red' },
  { key: 'ambassador', label: 'Ambassador applications', icon: Megaphone, tone: 'red' },
];

const KIND_BY_KEY: Record<string, KindDef> = Object.fromEntries(KINDS.map(k => [k.key, k]));

/** Kinds whose timestamp is the best available proxy, not the moment the thing
 *  actually happened. Surfaced honestly in the UI rather than quietly fudged. */
const APPROXIMATE_KINDS = new Set(['application_decision', 'committee_added']);

const COVERAGE_TEXT =
  'There is no audit log. This feed is reconstructed from timestamps on the real tables, so it can only show events that left a dated row. '
  + 'Exact: sign-ups, applications, resubmissions, check-ins, payments, conferences created and published, enquiries, ambassador applications, participant requests, reviews, CV entries. '
  + "Approximate: decisions (accepted, rejected, withdrawn) carry the row's last-updated time, not the moment of the decision, and only the current status is knowable, so earlier decisions on the same application are lost. "
  + 'Set-up progress is represented by committees being added, conferences created and published; the other set-up steps are computed state, never events. '
  + 'Rows marked with a tilde use an approximate time.';

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function dayKey(iso: string): string {
  return new Date(iso).toDateString();
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yest = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yest.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export default function ActivityTab() {
  const { session, loading: authLoading } = useAuth();
  const userId = session?.user?.id ?? null;
  const [events, setEvents] = useState<Event[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<Set<string>>(new Set());
  /** The actor opened from a feed row (the shared account pop-up). */
  const [openPerson, setOpenPerson] = useState<string | null>(null);

  const load = useCallback(async (cursor: { at: string; id: string } | null) => {
    if (!userId) { setError('Not signed in.'); setEvents([]); return; }
    if (cursor) setMore(true); else setLoading(true);
    setError(null);
    const supabase = await getFreshAuthedClient();
    if (!supabase) { setLoading(false); setMore(false); setError('Not signed in.'); return; }
    const { data, error: e } = await supabase.rpc('admin_activity_feed', {
      p_kinds: active.size ? Array.from(active) : null,
      p_before: cursor?.at ?? null,
      p_before_id: cursor?.id ?? null,
      p_limit: PAGE_SIZE,
    });
    setLoading(false);
    setMore(false);
    if (e) {
      // 'not authorised' → not staff. Anything else (most likely the RPC not
      // being deployed yet) is shown verbatim rather than silently blanking.
      setError(e.message);
      if (!cursor) setEvents([]);
      return;
    }
    const page = (data ?? []) as Event[];
    setDone(page.length < PAGE_SIZE);
    setEvents(prev => (cursor && prev ? [...prev, ...page] : page));
  }, [userId, active]);

  useEffect(() => {
    if (authLoading) return;
    // A microtask later, so no state is set synchronously in the effect.
    void Promise.resolve().then(() => { setDone(false); return load(null); });
  }, [authLoading, load]);

  function toggle(key: string) {
    setActive(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  const last = events && events.length > 0 ? events[events.length - 1] : null;

  // Day buckets, computed inline so appended pages keep their grouping.
  const groups: { key: string; label: string; rows: Event[] }[] = [];
  for (const ev of events ?? []) {
    const k = dayKey(ev.occurred_at);
    const tail = groups[groups.length - 1];
    if (tail && tail.key === k) tail.rows.push(ev);
    else groups.push({ key: k, label: dayLabel(ev.occurred_at), rows: [ev] });
  }

  return (
    <div>
      {/* Filters: one compact row, every kind still a toggle */}
      <div className="flex items-center gap-1 flex-wrap mb-4">
        <FilterChip on={active.size === 0} onClick={() => setActive(new Set())}>Everything</FilterChip>
        {KINDS.map(k => {
          const on = active.has(k.key);
          const Icon = k.icon;
          return (
            <FilterChip key={k.key} on={on} onClick={() => toggle(k.key)}>
              <Icon size={14} strokeWidth={1.5} style={{ color: on ? '#FFFFFF' : TONE[k.tone] }} />
              {k.label}
            </FilterChip>
          );
        })}
        <span className="inline-flex items-center gap-1 ms-auto" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 600, color: NEU.inkSoft }}>
          How complete is this
          <InfoHint label="How complete is this feed" text={COVERAGE_TEXT} side="bottom" />
        </span>
      </div>

      {loading && <div className="flex items-center justify-center py-16"><Loader /></div>}

      {!loading && error && (
        <div className="rounded-2xl px-4 py-5 text-center" style={{ ...WHITE_CARD, border: '1px solid rgba(139,32,32,0.3)' }}>
          <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: RED }}>Could not load activity</p>
          <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{error}</p>
        </div>
      )}

      {!loading && !error && events && events.length === 0 && (
        <p className="py-12 text-center" style={{ color: NEU.inkSoft, fontFamily: OUTFIT, fontSize: 14 }}>
          {active.size ? 'Nothing of that kind yet.' : 'Nothing has happened yet.'}
        </p>
      )}

      {!loading && !error && groups.map(g => (
        <section key={g.key} className="mb-5">
          <h3 className="px-1 mb-2" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, color: NEU.ink }}>{g.label}</h3>

          <div style={{ ...WHITE_CARD, overflow: 'hidden' }}>
            {g.rows.map((ev, i) => {
              const def = KIND_BY_KEY[ev.kind];
              const Icon = def?.icon ?? FileText;
              const tone = def ? TONE[def.tone] : NEU.inkSoft;
              const approx = APPROXIMATE_KINDS.has(ev.kind);
              const timeText = `${approx ? '~' : ''}${fmtTime(ev.occurred_at)}`;
              const row = (
                <div
                  className="flex items-start gap-3 px-4 py-3 hover:bg-black/[0.025]"
                  style={{ borderTop: i === 0 ? 'none' : '1px solid rgba(27,56,40,0.08)', transition: 'background-color 140ms ease' }}
                >
                  <span className="flex-shrink-0" style={{ paddingTop: 5 }}>
                    <Icon size={16} strokeWidth={1.5} style={{ color: tone }} />
                  </span>

                  {ev.actor_id ? (
                    // Inside a row that may itself be a link: stop both, so a
                    // click on the person opens their account and nothing else.
                    <HoverHint text="Open this account">
                      <button
                        type="button"
                        aria-label={`Open the account of ${ev.actor_name}`}
                        onClick={e => { e.preventDefault(); e.stopPropagation(); setOpenPerson(ev.actor_id); }}
                        className="flex-shrink-0 focus:outline-none focus-visible:ring-2"
                        style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', borderRadius: 10, lineHeight: 0 }}
                      >
                        <Avatar url={ev.actor_avatar} name={ev.actor_name} size={30} />
                      </button>
                    </HoverHint>
                  ) : (
                    <span className="flex-shrink-0" style={{ lineHeight: 0 }}>
                      <Avatar url={ev.actor_avatar} name={ev.actor_name} size={30} />
                    </span>
                  )}

                  <div className="flex-1 min-w-0" style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                    <p>
                      <span style={{ fontWeight: 800, color: NEU.ink }}>{ev.actor_name}</span>
                      <span style={{ color: NEU.inkSoft }}>{' · '}{def?.label ?? ev.kind}{' · '}</span>
                      <span style={{ fontWeight: 700, color: NEU.ink }}>{ev.subject}</span>
                    </p>
                    {ev.detail && <p style={{ fontSize: 13, color: NEU.inkSoft, marginTop: 1 }}>{ev.detail}</p>}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0" style={{ paddingTop: 3 }}>
                    {approx ? (
                      <HoverHint text="Approximate time. See How complete is this.">
                        <span tabIndex={0} style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, ...NUM }}>{timeText}</span>
                      </HoverHint>
                    ) : (
                      <span style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft, ...NUM }}>{timeText}</span>
                    )}
                    <ArrowUpRight size={15} strokeWidth={1.5} style={{ color: NEU.inkSoft, opacity: ev.link_href ? 1 : 0 }} aria-hidden />
                  </div>
                </div>
              );
              return ev.link_href ? (
                <Link key={ev.event_id} href={ev.link_href} style={{ textDecoration: 'none', display: 'block', color: 'inherit' }}>{row}</Link>
              ) : (
                <div key={ev.event_id}>{row}</div>
              );
            })}
          </div>
        </section>
      ))}

      {!loading && !error && events && events.length > 0 && (
        done ? (
          <p className="text-center py-4" style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>
            That is the beginning of the record
          </p>
        ) : (
          <button
            onClick={() => last && load({ at: last.occurred_at, id: last.event_id })}
            disabled={more}
            className="w-full py-3 focus:outline-none focus-visible:ring-2"
            style={{ ...WHITE_CARD, color: NEU.forest, fontFamily: OUTFIT, fontSize: 14, fontWeight: 800, border: 'none', cursor: more ? 'default' : 'pointer', opacity: more ? 0.6 : 1 }}
          >
            {more ? 'Loading' : 'Load older'}
          </button>
        )
      )}
      {openPerson && <UserDrawer userId={openPerson} onClose={() => setOpenPerson(null)} />}
    </div>
  );
}

/** A compact toggle for the filter row: sentence case, forest when on. */
function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="inline-flex items-center gap-1.5 focus:outline-none focus-visible:ring-2"
      style={{
        fontFamily: OUTFIT, fontSize: 13, fontWeight: on ? 800 : 600, padding: '6px 11px', borderRadius: 10, border: 'none', cursor: 'pointer',
        backgroundColor: on ? NEU.forest : 'transparent', color: on ? '#FFFFFF' : NEU.ink,
        transition: 'background-color 140ms ease',
      }}
    >
      {children}
    </button>
  );
}
