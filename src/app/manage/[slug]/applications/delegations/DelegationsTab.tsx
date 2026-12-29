'use client';

// The Delegations tab inside Applications (taste board 2B, 19 Oct 2026; owner
// 21 Oct 2026): full-width ROWS, one delegation per line, all the same height
// (the card grid was too small). Each row leads with the delegation: a big
// round crest, the name bold, "City, Country" small on ONE line with the round
// flag (short names for long countries: UK, USA, UAE); then, using the width,
// its leaders (avatar and name), how many members, and the allocations given
// (meter, given and filled), then the next step. Expected / Joined / Paid stay
// in the pop-up's quiet row. A rail holds the totals and how delegations get
// allocations. The whole row opens the delegation pop-up (a small chevron says
// so; "Give allocations" sits under the allocations meter when some are still
// to give). Under 900px a row stacks. Names split on two rows
// (DelegationNameLines); members big with the expected size small beneath.
// Decisions: docs/conferences/delegations.md.
//
// Owner, 22 Oct 2026: each row shows the delegation's COUNTRY clearly (its
// round flag and short name, the city after it; a delegation with no country
// on file falls back to where most members are from, said so on hover), the
// allocations column leads with "N delegate spots paid" (the number
// allocations are given against), and a Sort control sits over the list:
// A to Z (the default), Needs allocations, Most members, Newest.
//
// Where every number comes from (useDelegationsData.ts, delegationRows.ts):
//   Expected      src/lib/delegationExpected.ts (owner, 22 Oct 2026): the biggest
//                 of delegate spots paid, delegates and head delegates joined, and
//                 the leaders' pledged delegate tickets (advisors never added).
//                 It is also the allocation TARGET: "N to give", the meter and
//                 "Give allocations" count against it
//   Joined        members coming or applying (any role, attending)
//   Paid          DELEGATE spots paid (advisor tickets never count), from
//                 the ledger: settled delegation spots of live leaders plus delegates
//                 who paid their own ticket or were waived (paidSpotsBySociety, the twin
//                 of _society_paid_delegate_spots; the allocation page uses the same)
//   Seats given   allocations carrying the delegation (block seats) or one of its
//                 members; a double delegation counts as 2
//   Filled        of those, seats with a person on them
//
// Writes: "Leaders can reshuffle their seats" is conferences.allocation_swap_mode
// ('self_serve' on, 'request' off), the same verified update Settings → Delegations
// makes (saveSwapMode in settings/page.tsx: .select('id'), exactly one row, then
// refreshConferenceQuiet). The seat limit and the "Until" date are behind
// DELEGATIONS_V2_DB (v2.ts).

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { GavelIcon } from '@/components/GavelIcon';
import { DatePicker } from '@/components/DatePicker';
import GSelect from '@/components/GSelect';
import { CircleFlag } from '@/components/CircleFlag';
import { getCountryByCode } from '@/lib/countries';
import { countryShortName } from '@/app/manage/[slug]/allocations/displayNames';
import DelegationCrest from '@/components/DelegationCrest';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { similarPairs } from '@/lib/similarDelegations';
import { memberName, type DelegationMemberLite } from '../delegationRows';
import { useDelegationsData, type DelegationView } from './useDelegationsData';
import DelegationPopup, { leadersOf, type DelegationTab } from './DelegationPopup';
import { DELEGATIONS_V2_DB, SEAT_LIMIT_OPTIONS, readDelegationSettings, writeDelegationSetting, type SeatLimit } from './v2';
import {
  BTN_CLASS, DelegationNameLines, FONT, FOREST, HAIRLINE, INK, INK_SOFT, ROW_LINE, RoundAvatar, STROKE, SeatMeter, SkeletonRows,
  cardStyle, linkStyle,
} from './kit';

/** Delegation | Leaders | Members | Allocations | chevron. Every column but the
 *  counts shrinks (minmax 0) and wraps, so nothing is pushed past the card at
 *  1280 (owner, 21 Oct 2026: the Open button was cut off and the row was mostly
 *  blank). The whole row opens the pop-up; the chevron says so. */
const ROW_COLUMNS = 'minmax(0, 1.4fr) minmax(0, 1fr) max-content minmax(150px, 1.25fr) 20px';

type SortKey = 'az' | 'needs' | 'members' | 'newest';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'az', label: 'A to Z' },
  { value: 'needs', label: 'Needs allocations' },
  { value: 'members', label: 'Most members' },
  { value: 'newest', label: 'Newest' },
];

const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

function sortRows<R extends DelegationView>(rows: R[], key: SortKey): R[] {
  const az = (a: R, b: R) => byName.compare(a.name, b.name);
  return rows.slice().sort((a, b) => {
    if (key === 'needs') return b.needSeats - a.needSeats || az(a, b);
    if (key === 'members') return b.registered - a.registered || az(a, b);
    if (key === 'newest') return (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || az(a, b);
    return az(a, b);
  });
}

/** The delegation's country, clearly: its round flag and short name (UK, USA),
 *  the city after it. With no country on file, where most members are from. */
function CountryLine({ row }: { row: DelegationView }) {
  const code = row.countryCode?.trim().toUpperCase() || '';
  const city = row.city?.trim() || '';
  const full = code ? (getCountryByCode(code)?.name ?? code) : '';
  const short = full ? countryShortName(full, code) : '';
  if (!short && !row.country && !city) return null;
  if (!short && row.country) {
    return (
      <span className="flex items-center gap-1.5 min-w-0" title={`Most members are from ${row.country}`} style={{ fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>
        <CircleFlag country={row.country} size={18} decorative />
        <span className="[overflow-wrap:anywhere]">{countryShortName(row.country)}{city ? `, ${city}` : ''}</span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 min-w-0" title={[city, full].filter(Boolean).join(', ') || undefined} style={{ fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>
      {code && <CircleFlag code={code} size={18} decorative />}
      <span className="[overflow-wrap:anywhere]">
        {short && <span style={{ fontWeight: 600, color: INK }}>{short}</span>}
        {short && city ? ', ' : ''}{city}
      </span>
    </span>
  );
}

export interface DelegationsTabProps<M extends DelegationMemberLite> {
  conference: { id: string; slug: string; fee_currency: string };
  /** Every application the page loaded (all statuses). */
  applications: M[];
  /** Open drafts; those naming a delegation count as still applying. */
  drafts: { society_id: string | null }[];
  /** The page's debounced, lower-cased search term. */
  search: string;
  /** Open this delegation's pop-up when the value changes (?delegation=, a person row's delegation link). */
  focusId: string | null;
  /** People or Delegations, drawn by the page, at the right of the first line. */
  switcher?: React.ReactNode;
  /** A write changed applications: the page re-reads them silently. */
  onChanged: () => void;
}

export default function DelegationsTab<M extends DelegationMemberLite>(props: DelegationsTabProps<M>) {
  const { conference, applications, drafts, search, focusId, switcher, onChanged } = props;
  const { conference: managed, refreshConferenceQuiet } = useManage();
  const data = useDelegationsData<M>({ conferenceId: conference.id, currency: conference.fee_currency, applications, drafts });

  const [open, setOpen] = useState<{ id: string; tab: DelegationTab } | null>(focusId ? { id: focusId, tab: 'people' } : null);
  // A delegation handed in by the page opens its pop-up. Adjusted during render, not in an effect.
  const [seenFocus, setSeenFocus] = useState(focusId);
  if (focusId !== seenFocus) {
    setSeenFocus(focusId);
    if (focusId) setOpen({ id: focusId, tab: 'people' });
  }

  const [sort, setSort] = useState<SortKey>('az');
  const visible = useMemo(() => sortRows(data.rows.filter(r => {
    if (!search) return true;
    const code = r.countryCode?.trim().toUpperCase() || '';
    const countryName = code ? (getCountryByCode(code)?.name ?? '') : (r.country ?? '');
    const hay = [r.name, r.city ?? '', countryName, ...r.members.map(m => `${memberName(m)} ${m.profiles?.email ?? m.invited_email ?? ''}`)]
      .join(' ').toLowerCase();
    return hay.includes(search);
  }), sort), [data.rows, search, sort]);

  const totals = useMemo(() => data.rows.reduce((t, r) => ({
    expected: t.expected + (r.expected ?? 0),
    paid: t.paid + r.paid,
    given: t.given + r.seatsGiven,
    filled: t.filled + r.seatsFilled,
    need: t.need + r.needSeats,
  }), { expected: 0, paid: 0, given: 0, filled: 0, need: 0 }), [data.rows]);

  // Two names that look like one school, both with people in them (Christian, 23 Dec 2026).
  const twins = useMemo(() => similarPairs(data.rows.filter(r => r.members.length > 0)), [data.rows]);

  // ── Settings card ─────────────────────────────────────────────────────
  const swapMode = managed?.allocation_swap_mode ?? 'request';
  const [swapSaving, setSwapSaving] = useState(false);
  const [limit, setLimit] = useState<SeatLimit>('none');
  const [until, setUntil] = useState<string>('');
  const [v2Saving, setV2Saving] = useState(false);
  const v2Loaded = useRef(false);

  useEffect(() => {
    if (!DELEGATIONS_V2_DB || v2Loaded.current) return;
    v2Loaded.current = true;
    let cancelled = false;
    void readDelegationSettings(conference.id).then(s => {
      if (cancelled || !s) return;
      setLimit(s.limit);
      setUntil(s.until ?? '');
    });
    return () => { cancelled = true; };
  }, [conference.id]);

  async function saveSwap(on: boolean) {
    if (swapSaving) return;
    // Off goes back to the default 'request' (leaders ask, the team moves seats), never 'off'.
    const mode = on ? 'self_serve' : 'request';
    setSwapSaving(true);
    try {
      const supabase = await getFreshAuthedClient();
      if (!supabase) { notifyErr('Your session has expired, please refresh and sign in again.', 'applications'); return; }
      const { data: rows, error } = await supabase.from('conferences')
        .update({ allocation_swap_mode: mode })
        .eq('id', conference.id)
        .select('id');
      if (error || !rows || rows.length !== 1) { notifyErr(friendlyError(error, 'That setting was not saved. Try again.'), 'applications'); return; }
      await refreshConferenceQuiet();
      notifyOk(on ? 'Leaders can reshuffle their own allocations.' : 'Only your team moves allocations now.', 'applications');
    } catch (e) {
      notifyErr(friendlyError(e, 'That setting was not saved. Try again.'), 'applications');
    } finally {
      setSwapSaving(false);
    }
  }

  async function saveV2(patch: { delegation_seat_limit?: SeatLimit; delegation_reshuffle_until?: string | null }, undo: () => void) {
    setV2Saving(true);
    const r = await writeDelegationSetting(conference.id, patch);
    setV2Saving(false);
    if (!r.ok) { undo(); notifyErr(r.error, 'applications'); return; }
    notifyOk('Saved', 'applications');
  }

  function openRow(id: string, tab: DelegationTab) {
    setOpen({ id, tab });
  }

  const reshuffleOn = swapMode === 'self_serve';

  return (
    <>
    {/* How many and in what order on the left, People or Delegations on the right. */}
    <div className="flex items-center justify-between flex-wrap" style={{ gap: 12, minHeight: 48, marginBottom: 10 }}>
      {data.rows.length > 0 ? (
        <span className="inline-flex items-center flex-wrap" style={{ gap: '8px 16px', paddingInlineStart: 4 }}>
          <span style={{ fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', color: INK, fontVariantNumeric: 'tabular-nums' }}>
            {visible.length === 1 ? '1 delegation' : `${visible.length} delegations`}
          </span>
          <GSelect<SortKey> aria-label="Sort" value={sort} onChange={setSort} options={SORT_OPTIONS} size="sm" style={{ width: 'auto', minWidth: 176 }} />
        </span>
      ) : <span />}
      {switcher}
    </div>
    <div className="flex flex-col xl:flex-row items-stretch xl:items-start" style={{ gap: 20 }}>
      {/* ── The cards ── */}
      <div className="flex-1 min-w-0 flex flex-col" style={{ gap: 12 }}>
        {data.loading && <div style={{ ...cardStyle, padding: '16px 20px' }}><SkeletonRows rows={4} height={64} /></div>}

        {data.loadFailed && (
          <div style={{ ...cardStyle, padding: '22px 24px' }}>
            <p style={{ fontFamily: FONT, fontSize: 14, color: INK }}>The delegations could not be loaded.</p>
            <button type="button" onClick={() => { void data.reload(); }} className={BTN_CLASS} style={{ ...linkStyle, marginTop: 6 }}>Try again</button>
          </div>
        )}

        {!data.loading && !data.loadFailed && data.rows.length === 0 && (
          <div style={{ ...cardStyle, padding: '32px 24px', textAlign: 'center' }}>
            <GavelIcon name="badges" size={84} style={{ margin: '0 auto 12px' }} />
            <p style={{ fontFamily: FONT, fontSize: 18, fontWeight: 700, color: INK }}>No delegations yet</p>
            <p style={{ fontFamily: FONT, fontSize: 14, color: INK_SOFT, marginTop: 4 }}>A head delegate or a faculty advisor creates one when they apply.</p>
          </div>
        )}

        {twins.map(({ a, b }) => (
          <p key={`${a.id}|${b.id}`} className="[overflow-wrap:anywhere]" style={{ margin: 0, padding: '10px 16px', borderRadius: 14, background: 'rgba(238,217,138,0.22)', fontFamily: FONT, fontSize: 14, lineHeight: 1.5, color: '#5A4210' }}>
            <button type="button" className={BTN_CLASS} style={{ ...linkStyle, display: 'inline' }} onClick={() => openRow(a.id, 'people')}>{a.name}</button>
            {' and '}
            <button type="button" className={BTN_CLASS} style={{ ...linkStyle, display: 'inline' }} onClick={() => openRow(b.id, 'people')}>{b.name}</button>
            {' look like the same delegation'}
          </p>
        ))}

        {!data.loading && data.rows.length > 0 && visible.length === 0 && (
          <p style={{ ...cardStyle, padding: '22px 24px', fontFamily: FONT, fontSize: 14, color: INK_SOFT }}>No delegation matches that search.</p>
        )}

        {visible.length > 0 && (
          <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
            <div className="dlgV2Head" style={{ gridTemplateColumns: ROW_COLUMNS, gap: 18, padding: '12px 20px', borderBottom: `1px solid ${ROW_LINE}` }}>
              {['Delegation', 'Leaders', 'Members', 'Allocations', ''].map((h, i) => (
                <span key={i} style={{ fontFamily: FONT, fontSize: 13.5, fontWeight: 600, color: INK_SOFT }}>{h}</span>
              ))}
            </div>
            {visible.map((r, i) => {
              const giveSeats = r.seatsGiven < r.target;
              const { shown, total } = leadersOf(r);
              const more = Math.max(0, total - shown.length);
              return (
                <div
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Open ${r.name}`}
                  onClick={() => openRow(r.id, 'people')}
                  onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openRow(r.id, 'people'); } }}
                  className="dlgV2Row focus:outline-none"
                  style={{ gridTemplateColumns: ROW_COLUMNS, gap: 18, padding: '14px 20px', borderTop: i === 0 ? 'none' : `1px solid ${ROW_LINE}`, cursor: 'pointer' }}
                >
                  <div className="flex items-center min-w-0" style={{ gap: 12 }}>
                    <DelegationCrest name={r.name} logoUrl={r.logoUrl} size={60} />
                    <div className="flex flex-col min-w-0" style={{ gap: 4 }}>
                      <DelegationNameLines name={r.name} size={17} restSize={12.5} />
                      <CountryLine row={r} />
                    </div>
                  </div>

                  <div className="flex flex-col min-w-0" style={{ gap: 6 }}>
                    {shown.length === 0 ? (
                      <span style={{ fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>No leader accepted yet</span>
                    ) : shown.map(l => (
                      <span key={l.id} className="flex items-center gap-2 min-w-0" title={l.role}>
                        <RoundAvatar name={l.name} url={l.avatarUrl} size={32} seed={l.id} />
                        <span className="flex flex-col min-w-0" style={{ lineHeight: 1.2 }}>
                          <span className="[overflow-wrap:anywhere]" style={{ fontFamily: FONT, fontSize: 14.5, fontWeight: 700, color: INK }}>{l.name}</span>
                          <span style={{ fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>{l.role}</span>
                        </span>
                      </span>
                    ))}
                    {more > 0 && (
                      <span style={{ fontFamily: FONT, fontSize: 12, color: INK_SOFT, paddingLeft: 34 }}>+{more} more</span>
                    )}
                  </div>

                  {/* Members big, the expected size small beneath (owner, 21 Oct 2026). */}
                  <div className="flex flex-col" style={{ gap: 2, minWidth: 84 }}>
                    <span className="inline-flex items-baseline" style={{ gap: 5 }}>
                      <span style={{ fontFamily: FONT, fontSize: 28, fontWeight: 800, letterSpacing: '-0.035em', color: INK, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>{r.registered}</span>
                      <span style={{ fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>{r.registered === 1 ? 'member' : 'members'}</span>
                    </span>
                    {r.expected != null && (
                      <span style={{ fontFamily: FONT, fontSize: 14, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}><b style={{ color: INK, fontWeight: 700 }}>{r.expected}</b> expected</span>
                    )}
                  </div>

                  <div className="flex flex-col min-w-0" style={{ gap: 6 }}>
                    {/* Paid DELEGATE spots lead: allocations are given against them
                        (owner, 22 Oct 2026). Advisor tickets never count here. */}
                    <span className="inline-flex items-baseline" title="Delegate tickets paid (advisor tickets not counted)" style={{ gap: 5, fontFamily: FONT, fontVariantNumeric: 'tabular-nums' }}>
                      <span style={{ fontSize: 18, fontWeight: 800, color: INK, lineHeight: 1.1 }}>{r.paid}</span>
                      <span style={{ fontSize: 14, color: INK_SOFT }}>{r.paid === 1 ? 'ticket' : 'tickets'} paid</span>
                    </span>
                    <SeatMeter given={r.seatsGiven} filled={r.seatsFilled} target={r.target} height={8} />
                    <span style={{ fontFamily: FONT, fontSize: 13.5, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>
                      <b style={{ color: INK, fontWeight: 600 }}>{r.seatsGiven}</b>{r.target > 0 ? ` of ${r.target}` : ''} given · <b style={{ color: INK, fontWeight: 600 }}>{r.seatsFilled}</b> filled
                      {r.needSeats > 0 && <> · <b style={{ color: INK, fontWeight: 600 }}>{r.needSeats}</b> to give</>}
                    </span>
                    {giveSeats && (
                      <Link href={`/manage/${conference.slug}/allocations?mode=delegation-seats&society=${encodeURIComponent(r.id)}`}
                        className={`${BTN_CLASS} self-start`} style={{ ...linkStyle, fontSize: 13 }}
                        onClick={e => e.stopPropagation()}>
                        Give allocations
                      </Link>
                    )}
                  </div>

                  <span aria-hidden className="dlgV2Chevron flex items-center justify-end" style={{ color: INK_SOFT }}>
                    <ChevronRight size={18} strokeWidth={STROKE} />
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {data.seatsUnavailable && (
          <p style={{ padding: '4px 4px', fontFamily: FONT, fontSize: 13, color: INK_SOFT }}>The allocations could not be read just now, so allocation counts may be out of date.</p>
        )}
      </div>

      {/* ── The rail ── */}
      <div className="flex flex-col w-full xl:w-[330px] xl:flex-none" style={{ gap: 20 }}>
        <div className="flex flex-col" style={{ ...cardStyle, padding: 22, gap: 14 }}>
          <div className="flex items-center justify-between gap-3">
            <span style={{ fontFamily: FONT, lineHeight: 1.2 }}>
              <span className="block" style={{ fontSize: 46, fontWeight: 800, letterSpacing: '-0.045em', color: INK, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{totals.need}</span>
              <span className="block" style={{ marginTop: 4, fontSize: 15.5, fontWeight: 600, color: INK }}>{totals.need === 1 ? 'allocation' : 'allocations'} still to give</span>
            </span>
            <GavelIcon name="pin" size={84} style={{ margin: '-16px -4px -6px 0', flexShrink: 0 }} />
          </div>
          <div className="flex flex-col" style={{ gap: 8, fontFamily: FONT, fontSize: 14 }}>
            {[
              ['Expected', totals.expected],
              ['Tickets paid', totals.paid],
              ['Allocations given', totals.given],
              ['Allocations filled by a person', totals.filled],
            ].map(([label, n]) => (
              <div key={label as string} className="flex justify-between gap-3">
                <span style={{ color: INK_SOFT }}>{label}</span>
                <b style={{ color: INK, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{n}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col" style={{ ...cardStyle, padding: 22, gap: 12 }}>
          {DELEGATIONS_V2_DB && (
            <>
              <span style={{ fontFamily: FONT, fontSize: 17, fontWeight: 800, letterSpacing: '-0.02em', color: INK }}>How many allocations a delegation can get</span>
              <div role="radiogroup" aria-label="How many allocations a delegation can get" className="flex flex-col" style={{ gap: 8 }}>
                {SEAT_LIMIT_OPTIONS.map(o => {
                  const active = limit === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={v2Saving}
                      onClick={() => {
                        if (active) return;
                        const prev = limit;
                        setLimit(o.value);
                        void saveV2({ delegation_seat_limit: o.value }, () => setLimit(prev));
                      }}
                      className={`${BTN_CLASS} flex items-center text-left`}
                      style={{
                        gap: 10, padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontFamily: FONT, fontSize: 14, color: INK,
                        border: 'none', boxShadow: active ? 'inset 0 0 0 2px #B6871F' : 'inset 0 0 0 1px rgba(28,20,16,0.14)', background: active ? '#FBF3D9' : '#FFFFFF', fontWeight: active ? 700 : 500,
                      }}
                    >
                      <span aria-hidden style={{ width: 16, height: 16, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: active ? `5px solid ${FOREST}` : '1.5px solid rgba(27,56,40,0.35)' }} />
                      {o.label}
                    </button>
                  );
                })}
              </div>
              <div aria-hidden style={{ height: 1, background: HAIRLINE, margin: '4px 0' }} />
            </>
          )}

          <div className="flex items-center justify-between" style={{ gap: 12 }}>
            <span id="dlg-reshuffle" style={{ fontFamily: FONT, fontSize: 14, color: INK }}>Leaders can reshuffle their allocations</span>
            <button
              type="button"
              role="switch"
              aria-checked={reshuffleOn}
              aria-labelledby="dlg-reshuffle"
              disabled={swapSaving || !managed}
              onClick={() => { void saveSwap(!reshuffleOn); }}
              className={BTN_CLASS}
              style={{
                width: 40, height: 24, borderRadius: 99, border: 'none', position: 'relative', flexShrink: 0, cursor: swapSaving ? 'wait' : 'pointer',
                background: reshuffleOn ? FOREST : 'rgba(27,56,40,0.22)', opacity: swapSaving ? 0.7 : 1, transition: 'background-color 160ms',
              }}
            >
              <span aria-hidden style={{ position: 'absolute', top: 3, left: reshuffleOn ? 19 : 3, width: 18, height: 18, borderRadius: '50%', background: '#FFFFFF', transition: 'left 160ms cubic-bezier(0.22,1,0.36,1)' }} />
            </button>
          </div>

          {DELEGATIONS_V2_DB && (
            <div className="flex items-center justify-between" style={{ gap: 12, fontFamily: FONT, fontSize: 14 }}>
              <span style={{ color: INK_SOFT }}>Until</span>
              <div style={{ width: 170 }}>
                <DatePicker
                  futureOnly
                  value={until}
                  disabled={!reshuffleOn || v2Saving}
                  placeholder="No end date"
                  clearable
                  onChange={iso => {
                    const prev = until;
                    setUntil(iso);
                    void saveV2({ delegation_reshuffle_until: iso || null }, () => setUntil(prev));
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      <style>{`
        .dlgV2Head { display: none; }
        .dlgV2Row { display: flex; flex-direction: column; align-items: stretch; transition: background-color 140ms; }
        .dlgV2Chevron { display: none !important; }
        @media (min-width: 900px) {
          .dlgV2Head { display: grid; align-items: center; }
          .dlgV2Row { display: grid; align-items: center; }
          .dlgV2Chevron { display: flex !important; }
        }
        .dlgV2Chevron { transition: transform 160ms cubic-bezier(0.22,1,0.36,1); }
        @media (hover: hover) { .dlgV2Row:hover .dlgV2Chevron { transform: translateX(2px); color: ${FOREST}; } }
        @media (hover: hover) { .dlgV2Row:hover { background: #FBF9F4; } }
        .dlgV2Row:focus-visible { outline: 2px solid #B6871F !important; outline-offset: -2px; }
      `}</style>

      {open && (
        <DelegationPopup<M>
          conference={conference}
          key={`${open.id}:${open.tab}`}
          societyId={open.id}
          initialTab={open.tab}
          data={data}
          onChanged={onChanged}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
    </>
  );
}
