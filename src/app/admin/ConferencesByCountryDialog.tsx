'use client';

// Gavelling staff → Data → Conferences → "See all countries". The same frame as
// the people pop-up: countries on the left, the conferences in the selected
// country on the right.
//
// Data: admin_conference_overview() (platform admins only, no Gavelling
// listings) plus conferences.logo_url / organizer_id for the logos and the
// organiser link, read once when the pop-up opens, the same pattern
// AdminClient.load() uses. Raw errors are fine here (admin console).
//
// Clicking an organiser swaps this pop-up's content for their account in place
// (a pop-up never opens another pop-up) and Back returns to the table.

import { useEffect, useRef, useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import GSelect from '@/components/GSelect';
import { LogoDisc } from '@/components/LogoDisc';
import { HoverHint } from '@/components/HoverHint';
import { useAuth } from '@/components/AuthProvider';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NEU, OUTFIT } from '@/components/neu';
import type { AdminConferenceRow } from './ConferencesTab';
import { UserRecordView } from './UserDetailDialog';
import { isPastConference } from './conferenceDates';
import { int, NUM } from './staffBits';
import {
  DialogFrame, DialogHeader, DialogSearch, CountryList, PrimaryButton, SkeletonRows,
  type CountryEntry,
} from './PeopleByCountryDialog';

const RED = '#8B2020';
const PAGE = 100;
const NO_COUNTRY = '__none__';

type SortKey = 'upcoming' | 'newest' | 'applications' | 'name';
const SORTS = [
  { value: 'upcoming', label: 'Upcoming first' },
  { value: 'newest', label: 'Newest' },
  { value: 'applications', label: 'Most applications' },
  { value: 'name', label: 'Name' },
] as const satisfies readonly { value: SortKey; label: string }[];

function shortDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function datesText(r: AdminConferenceRow): string {
  if (r.dates_tbd || !r.start_date) return 'Dates to be decided';
  const a = shortDate(r.start_date);
  const b = r.end_date && r.end_date !== r.start_date ? shortDate(r.end_date) : '';
  return b ? `${a} to ${b}` : a;
}

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Upcoming and running first (soonest first), then no dates, then past (latest first). */
function upcomingRank(r: AdminConferenceRow, today: string): [number, number] {
  const start = (r.start_date ?? '').slice(0, 10);
  const stamp = start ? Date.parse(`${start}T00:00:00Z`) : 0;
  if (r.dates_tbd || !start) return [1, 0];
  if (isPastConference(r, today)) return [2, -stamp];
  return [0, stamp];
}

const TH: React.CSSProperties = {
  position: 'sticky', top: 0, zIndex: 1, backgroundColor: NEU.surface, textAlign: 'start',
  fontSize: 12, fontWeight: 700, color: NEU.inkSoft, padding: '8px 10px', borderBottom: NEU.hairline,
};
const TD: React.CSSProperties = { padding: '9px 10px', verticalAlign: 'top', fontSize: 12.5, color: NEU.ink, borderBottom: '1px solid rgba(27,56,40,0.07)' };
const LINK: React.CSSProperties = { fontSize: 12, fontWeight: 800, color: NEU.forest, textDecoration: 'underline', whiteSpace: 'nowrap' };

function ConferencesBody({
  initialCountry, onClose, escapeRef,
}: {
  initialCountry: string | null;
  onClose: () => void;
  escapeRef: React.MutableRefObject<(() => boolean) | null>;
}) {
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? null;
  const [country, setCountry] = useState<string | null>(initialCountry);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('upcoming');
  const [shown, setShown] = useState(PAGE);
  const [personId, setPersonId] = useState<string | null>(null);

  const [rows, setRows] = useState<AdminConferenceRow[] | null>(null);
  const [logos, setLogos] = useState<Record<string, string | null>>({});
  const [organizers, setOrganizers] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);

  const tableRef = useRef<HTMLDivElement | null>(null);
  const savedScroll = useRef(0);

  // One read when the pop-up opens.
  useEffect(() => {
    if (!viewerId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      const [ov, conf] = await Promise.all([
        supabase.rpc('admin_conference_overview'),
        supabase.from('conferences').select('id, logo_url, organizer_id').eq('listed_by', 'organiser'),
      ]);
      if (!alive) return;
      if (ov.error) { setError(ov.error.message); return; }
      setRows((ov.data ?? []) as AdminConferenceRow[]);
      const lm: Record<string, string | null> = {};
      const om: Record<string, string | null> = {};
      for (const c of (conf.data ?? []) as { id: string; logo_url: string | null; organizer_id: string | null }[]) {
        lm[c.id] = c.logo_url;
        om[c.id] = c.organizer_id;
      }
      setLogos(lm);
      setOrganizers(om);
    })();
    return () => { alive = false; };
  }, [viewerId]);

  useEffect(() => {
    escapeRef.current = () => {
      if (personId) { setPersonId(null); return true; }
      return false;
    };
    return () => { escapeRef.current = null; };
  }, [escapeRef, personId]);

  useEffect(() => {
    if (personId !== null) return;
    const raf = requestAnimationFrame(() => {
      if (tableRef.current) tableRef.current.scrollTop = savedScroll.current;
    });
    return () => cancelAnimationFrame(raf);
  }, [personId]);

  const openPerson = (id: string) => {
    savedScroll.current = tableRef.current?.scrollTop ?? 0;
    setPersonId(id);
  };

  // Countries from the rows themselves, biggest first.
  const byCountry = new Map<string, number>();
  let none = 0;
  for (const r of rows ?? []) {
    const c = r.country?.trim();
    if (c) byCountry.set(c, (byCountry.get(c) ?? 0) + 1);
    else none++;
  }
  const items: CountryEntry[] = [...byCountry.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, n]) => ({ key: name, label: name, flag: name, n }));
  const top: CountryEntry[] = [{ key: '__all__', label: 'All conferences', n: rows?.length ?? 0 }];
  const bottom: CountryEntry[] = none > 0 ? [{ key: NO_COUNTRY, label: 'No country', n: none }] : [];

  const needle = q.trim().toLowerCase();
  const today = todayIso();
  const list = (rows ?? [])
    .filter(r => {
      if (country === NO_COUNTRY) { if (r.country?.trim()) return false; }
      else if (country !== null && r.country?.trim() !== country) return false;
      if (!needle) return true;
      return [r.acronym, r.full_name, r.city, r.organizer_name, r.organizer_email]
        .some(v => (v ?? '').toLowerCase().includes(needle));
    })
    .sort((a, b) => {
      if (sort === 'newest') return Date.parse(b.created_at) - Date.parse(a.created_at);
      if (sort === 'applications') return b.applications - a.applications;
      if (sort === 'name') return (a.acronym || a.full_name).localeCompare(b.acronym || b.full_name);
      const [ga, sa] = upcomingRank(a, today);
      const [gb, sb] = upcomingRank(b, today);
      return ga - gb || sa - sb;
    });
  const visible = list.slice(0, shown);

  return (
    <>
      <div style={personId ? { display: 'none' } : { display: 'contents' }}>
        <DialogHeader
          title="Conferences by Country"
          subtitle="Every conference an organiser created, grouped by the country it is held in. Gavelling listings are left out."
          onClose={onClose}
        />
        <div
          className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)]"
          style={{ borderTop: NEU.hairline }}
        >
          <div className="flex flex-col min-h-0" style={{ paddingTop: 12 }}>
            <CountryList
              top={top} items={items} bottom={bottom} selected={country}
              onSelect={c => { setCountry(c); setShown(PAGE); }}
              placeholder="Search countries" loading={!rows && !error}
            />
          </div>

          <div className="flex flex-col min-h-0 min-w-0" style={{ paddingTop: 12 }}>
            <div className="flex items-center gap-3 flex-wrap" style={{ padding: '0 16px 10px' }}>
              <div className="flex-1" style={{ minWidth: 200 }}>
                <DialogSearch value={q} onChange={v => { setQ(v); setShown(PAGE); }} placeholder="Search name, city or organiser" />
              </div>
              <div style={{ width: 180 }}>
                <GSelect<SortKey> value={sort} onChange={setSort} options={SORTS} size="sm" aria-label="Sort conferences" />
              </div>
              <p style={{ fontSize: 13, color: NEU.inkSoft, ...NUM }}>
                <strong style={{ fontSize: 16, fontWeight: 900, color: NEU.ink }}>{int(list.length)}</strong> conferences
              </p>
            </div>

            <div ref={tableRef} className="flex-1 min-h-0 overflow-auto" style={{ padding: '0 16px 16px' }}>
              {error && <p style={{ fontSize: 13, color: RED, padding: '8px 0' }}>{error}</p>}
              {!rows && !error && <SkeletonRows rows={10} />}
              {rows && list.length === 0 && (
                <p style={{ fontSize: 13.5, color: NEU.inkSoft, padding: '24px 4px' }}>No conference matches.</p>
              )}
              {rows && list.length > 0 && (
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, minWidth: 860 }}>
                  <thead>
                    <tr>
                      <th style={TH}>Conference</th>
                      <th style={TH}>City</th>
                      <th style={TH}>Dates</th>
                      <th style={TH}>Status</th>
                      <th style={{ ...TH, textAlign: 'end' }}>Applications</th>
                      <th style={{ ...TH, textAlign: 'end' }}>Committees</th>
                      <th style={TH}>Organiser</th>
                      <th style={TH}>Open</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(r => {
                      const orgId = organizers[r.id] ?? null;
                      return (
                        <tr key={r.id}>
                          <td style={TD}>
                            <div className="flex items-start gap-2.5">
                              <span className="flex-shrink-0">
                                <LogoDisc src={logos[r.id] ?? null} alt="" size={36} fallbackText={(r.acronym || r.full_name).slice(0, 3)} />
                              </span>
                              <span className="min-w-0">
                                <span style={{ display: 'block', fontSize: 14, fontWeight: 900, color: NEU.ink, overflowWrap: 'anywhere' }}>{r.acronym || r.full_name}</span>
                                {r.acronym && (
                                  <span style={{ display: 'block', fontSize: 11.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{r.full_name}</span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td style={{ ...TD, overflowWrap: 'anywhere' }}>{r.city || <span style={{ color: NEU.inkSoft }}>None</span>}</td>
                          <td style={{ ...TD, ...NUM }}>{datesText(r)}</td>
                          <td style={TD}>
                            <span className="inline-flex items-center gap-1.5" style={{ fontWeight: 700 }}>
                              {r.is_public ? 'Public' : 'Draft'}
                              {r.is_verified && (
                                <HoverHint text="Verified: all seven set-up steps are done" side="bottom">
                                  <span style={{ lineHeight: 0, color: NEU.forest }}><BadgeCheck size={16} strokeWidth={1.5} aria-label="Verified" /></span>
                                </HoverHint>
                              )}
                            </span>
                          </td>
                          <td style={{ ...TD, textAlign: 'end', fontWeight: 800, ...NUM }}>{int(r.applications)}</td>
                          <td style={{ ...TD, textAlign: 'end', fontWeight: 800, ...NUM }}>{int(r.committees)}</td>
                          <td style={TD}>
                            {orgId ? (
                              <button
                                type="button"
                                onClick={() => openPerson(orgId)}
                                className="text-left focus:outline-none focus-visible:ring-2"
                                style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: OUTFIT }}
                              >
                                <span style={{ display: 'block', fontSize: 12.5, fontWeight: 800, color: NEU.forest, textDecoration: 'underline', overflowWrap: 'anywhere' }}>
                                  {r.organizer_name || r.organizer_email || 'Organiser'}
                                </span>
                                {r.organizer_name && r.organizer_email && (
                                  <span style={{ display: 'block', fontSize: 11.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{r.organizer_email}</span>
                                )}
                              </button>
                            ) : (
                              <span style={{ overflowWrap: 'anywhere' }}>{r.organizer_name || r.organizer_email || 'Unknown'}</span>
                            )}
                          </td>
                          <td style={TD}>
                            <div className="flex flex-col" style={{ gap: 4 }}>
                              <a href={`/manage/${r.slug}`} target="_blank" rel="noopener noreferrer" style={LINK}>Open dashboard</a>
                              {r.is_public && (
                                <a href={`/conferences/${r.slug}`} target="_blank" rel="noopener noreferrer" style={LINK}>Public page</a>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {list.length > shown && (
                <div className="flex justify-center" style={{ paddingTop: 14 }}>
                  <PrimaryButton onClick={() => setShown(n => n + PAGE)}>Show {PAGE} more</PrimaryButton>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {personId && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <UserRecordView userId={personId} onClose={onClose} onBack={() => setPersonId(null)} />
        </div>
      )}
    </>
  );
}

export default function ConferencesByCountryDialog({
  onClose, initialCountry = null,
}: { onClose: () => void; initialCountry?: string | null }) {
  const escapeRef = useRef<(() => boolean) | null>(null);
  return (
    <DialogFrame ariaLabel="Conferences by country" onClose={onClose} escapeRef={escapeRef}>
      {requestClose => <ConferencesBody initialCountry={initialCountry} onClose={requestClose} escapeRef={escapeRef} />}
    </DialogFrame>
  );
}
