'use client';

// Gavelling staff → Data → Users → "See all countries". A large pop-up: every
// country on the left, the people in the selected country on the right.
//
// Data: admin_people_by_country (platform admins only, demo accounts already
// excluded). Confirmed = the nationality the person set; estimated = the
// country they applied to most. Estimates live in this pop-up only and are never
// written to a profile. Raw errors are fine here (admin console).
//
// A pop-up never opens another pop-up: clicking a person swaps this pop-up's
// content for their account (UserRecordView) in place, and Back returns to the
// table at the same scroll position. The table stays mounted while it is hidden.
//
// DialogFrame, CountryList, DialogSearch and PrimaryButton are exported so the
// conferences-by-country pop-up is the same frame with different content.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Globe2, Search, X } from 'lucide-react';
import Portal from '@/components/Portal';
import GrowDialog from '@/components/GrowDialog';
import GSelect from '@/components/GSelect';
import Avatar from '@/components/Avatar';
import { CircleFlag } from '@/components/CircleFlag';
import { HoverHint } from '@/components/HoverHint';
import { useAuth } from '@/components/AuthProvider';
import { getAuthedClient, getFreshAuthedClient } from '@/lib/supabase-auth';
import { ageAt } from '@/lib/age';
import { useScrollLock } from '@/hooks/useScrollLock';
import { NEU, NEU_GRADIENTS, OUTFIT } from '@/components/neu';
import { UserRecordView } from './UserDetailDialog';
import { int, NUM, timeAgo } from './staffBits';

const RED = '#8B2020';
const PAGE = 200;

// ── Shared frame ───────────────────────────────────────────────────────────

/** The pop-up shell: portal, grow animation, scroll lock and an Escape that
 *  first steps back out of an open account (escapeRef returns true when it
 *  handled the key) and only then closes. */
export function DialogFrame({
  ariaLabel, onClose, escapeRef, children,
}: {
  ariaLabel: string;
  onClose: () => void;
  escapeRef?: React.MutableRefObject<(() => boolean) | null>;
  children: (requestClose: () => void) => React.ReactNode;
}) {
  const closeRef = useRef<(() => void) | null>(null);
  useScrollLock(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // A dropdown that is open owns this Escape.
      if (document.querySelector('.gv-gsel-panel')) return;
      e.preventDefault();
      e.stopPropagation();
      if (escapeRef?.current?.()) return;
      (closeRef.current ?? onClose)();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, escapeRef]);

  return (
    <Portal>
      <GrowDialog
        onClose={onClose}
        closeRef={closeRef}
        ariaLabel={ariaLabel}
        panelClassName="w-full max-w-6xl overflow-hidden"
        panelStyle={{
          height: '85vh', maxHeight: '85vh', display: 'flex', flexDirection: 'column',
          backgroundColor: NEU.surface, borderRadius: 26, fontFamily: OUTFIT,
          border: NEU.hairline, boxShadow: '0 28px 70px rgba(27,56,40,0.32)',
        }}
        backdropStyle={{ background: 'rgba(16,28,20,0.5)' }}
      >
        {children}
      </GrowDialog>
    </Portal>
  );
}

export function DialogHeader({
  title, subtitle, onClose,
}: { title: string; subtitle: string; onClose: () => void }) {
  return (
    <div className="flex items-start gap-4" style={{ padding: '20px 24px 14px' }}>
      <div className="flex-1 min-w-0">
        <h2 style={{ fontSize: 22, fontWeight: 900, color: NEU.ink, letterSpacing: '-0.02em', lineHeight: 1.15 }}>{title}</h2>
        <p style={{ fontSize: 12.5, color: NEU.inkSoft, marginTop: 4 }}>{subtitle}</p>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="focus:outline-none focus-visible:ring-2 flex-shrink-0"
        style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 6, color: NEU.ink, lineHeight: 0 }}
      >
        <X size={20} strokeWidth={1.5} />
      </button>
    </div>
  );
}

export function DialogSearch({
  value, onChange, placeholder,
}: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label
      className="flex items-center gap-2"
      style={{ padding: '0 12px', height: 36, borderRadius: 10, backgroundColor: '#FFFFFF', border: '1px solid rgba(27,56,40,0.18)', color: NEU.inkSoft }}
    >
      <Search size={15} strokeWidth={1.5} aria-hidden />
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="flex-1 min-w-0 focus:outline-none"
        style={{ border: 'none', background: 'transparent', fontFamily: OUTFIT, fontSize: 13, color: NEU.ink }}
      />
    </label>
  );
}

export function PrimaryButton({
  children, onClick, disabled,
}: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="focus:outline-none focus-visible:ring-2"
      style={{
        border: 'none', cursor: disabled ? 'default' : 'pointer', borderRadius: 12, padding: '9px 18px',
        background: `linear-gradient(135deg, ${NEU_GRADIENTS.forest[0]}, ${NEU_GRADIENTS.forest[1]})`,
        color: '#FFFFFF', fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, opacity: disabled ? 0.6 : 1,
      }}
    >
      {children}
    </button>
  );
}

export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <div className="flex flex-col" style={{ gap: 10, padding: 4 }} aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ height: 38, borderRadius: 10, backgroundColor: 'rgba(27,56,40,0.07)' }} />
      ))}
    </div>
  );
}

export interface CountryEntry {
  key: string;
  label: string;
  /** A country name to draw a round flag for; omit for the globe. */
  flag?: string | null;
  n: number;
  /** Lighter extra count shown after the solid one. */
  extra?: number;
}

function CountryButton({ e, selected, onSelect }: { e: CountryEntry; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="flex items-center gap-2.5 w-full text-left focus:outline-none focus-visible:ring-2"
      style={{
        padding: '7px 10px', borderRadius: 10, border: 'none', cursor: 'pointer',
        backgroundColor: selected ? 'rgba(27,56,40,0.10)' : 'transparent',
      }}
    >
      <span className="flex-shrink-0 inline-flex items-center justify-center" style={{ width: 24, lineHeight: 0 }}>
        {e.flag ? <CircleFlag country={e.flag} size={22} decorative /> : <Globe2 size={18} strokeWidth={1.5} style={{ color: NEU.ink }} />}
      </span>
      <span className="flex-1 min-w-0" style={{ fontSize: 13, fontWeight: selected ? 800 : 600, color: NEU.ink, overflowWrap: 'anywhere' }}>
        {e.label}
      </span>
      <span style={{ fontSize: 13, fontWeight: 800, color: NEU.ink, flexShrink: 0, ...NUM }}>
        {int(e.n)}
        {!!e.extra && <span style={{ fontWeight: 500, color: NEU.inkSoft }}> +{int(e.extra)}</span>}
      </span>
    </button>
  );
}

/** The left column: search, pinned entries on top, the filterable list, pinned
 *  entries at the bottom. Each column scrolls on its own. */
export function CountryList({
  top, items, bottom, selected, onSelect, placeholder, loading,
}: {
  top: CountryEntry[];
  items: CountryEntry[];
  bottom: CountryEntry[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  placeholder: string;
  loading?: boolean;
}) {
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = needle ? items.filter(i => i.label.toLowerCase().includes(needle)) : items;
  return (
    <div className="flex flex-col flex-1 min-h-0" style={{ borderInlineEnd: NEU.hairline }}>
      <div style={{ padding: '0 12px 10px' }}>
        <DialogSearch value={q} onChange={setQ} placeholder={placeholder} />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto" style={{ padding: '0 8px 12px' }}>
        {loading ? <SkeletonRows /> : (
          <>
            {top.map(e => <CountryButton key={e.key} e={e} selected={selected === e.key || (selected === null && e.key === '__all__')} onSelect={() => onSelect(e.key === '__all__' ? null : e.key)} />)}
            <div style={{ height: 1, backgroundColor: 'rgba(27,56,40,0.09)', margin: '6px 8px' }} />
            {shown.length === 0 && <p style={{ fontSize: 12.5, color: NEU.inkSoft, padding: '8px 10px' }}>No country matches.</p>}
            {shown.map(e => <CountryButton key={e.key} e={e} selected={selected === e.key} onSelect={() => onSelect(e.key)} />)}
            {bottom.length > 0 && <div style={{ height: 1, backgroundColor: 'rgba(27,56,40,0.09)', margin: '6px 8px' }} />}
            {bottom.map(e => <CountryButton key={e.key} e={e} selected={selected === e.key} onSelect={() => onSelect(e.key)} />)}
          </>
        )}
      </div>
    </div>
  );
}

// ── People by country ──────────────────────────────────────────────────────

interface PersonRow {
  id: string; name: string | null; email: string | null; avatar_url: string | null;
  country: string | null; confirmed: boolean; date_of_birth: string | null;
  created_at: string; last_seen: string | null; applications: number; organises: number;
}
interface PeopleResult {
  total: number; everyone: number; unknown: number;
  countries: { country: string; confirmed: number; estimated: number }[];
  rows: PersonRow[];
}

type SortKey = 'country' | 'name' | 'newest' | 'oldest' | 'age';
const SORTS = [
  { value: 'country', label: 'Country' },
  { value: 'name', label: 'Name' },
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'age', label: 'Age' },
] as const satisfies readonly { value: SortKey; label: string }[];

const UNKNOWN = '__unknown__';

function bornText(dob: string | null): string {
  if (!dob) return 'Not given';
  const d = new Date(`${dob}T00:00:00`);
  if (isNaN(d.getTime())) return 'Not given';
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const age = ageAt(dob);
  return age !== null && age >= 0 && age < 120 ? `${date} · ${age}` : date;
}

function joinedText(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? 'Unknown' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

const TH: React.CSSProperties = {
  position: 'sticky', top: 0, zIndex: 1, backgroundColor: NEU.surface, textAlign: 'start',
  fontSize: 12, fontWeight: 700, color: NEU.inkSoft, padding: '8px 10px', borderBottom: NEU.hairline,
};
const TD: React.CSSProperties = { padding: '9px 10px', verticalAlign: 'top', fontSize: 12.5, color: NEU.ink, borderBottom: '1px solid rgba(27,56,40,0.07)' };

function PeopleBody({
  initialCountry, onClose, escapeRef,
}: {
  initialCountry: string | null;
  onClose: () => void;
  escapeRef: React.MutableRefObject<(() => boolean) | null>;
}) {
  const { session } = useAuth();
  const viewerId = session?.user?.id ?? null;
  const [country, setCountry] = useState<string | null>(initialCountry);
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('country');
  const [personId, setPersonId] = useState<string | null>(null);

  const [res, setRes] = useState<{ key: string; data: PeopleResult } | null>(null);
  const [failed, setFailed] = useState<{ key: string; msg: string } | null>(null);
  const [more, setMore] = useState<{ key: string; rows: PersonRow[] } | null>(null);
  const [moreBusy, setMoreBusy] = useState(false);

  const tableRef = useRef<HTMLDivElement | null>(null);
  const savedScroll = useRef(0);

  const key = `${country ?? ''}|${q}|${sort}`;

  // Search is debounced so typing never fires a read per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQ(qInput.trim()), 250);
    return () => clearTimeout(t);
  }, [qInput]);

  useEffect(() => {
    if (!viewerId) return;
    let alive = true;
    void (async () => {
      const supabase = await getFreshAuthedClient();
      if (!alive || !supabase) return;
      const { data, error } = await supabase.rpc('admin_people_by_country', {
        p_country: country, p_search: q || null, p_sort: sort, p_limit: PAGE, p_offset: 0,
      });
      if (!alive) return;
      if (error) { setFailed({ key, msg: error.message }); return; }
      setFailed(null);
      setMore(null);
      setRes({ key, data: data as PeopleResult });
    })();
    return () => { alive = false; };
  }, [viewerId, country, q, sort, key]);

  const loadMore = useCallback(async () => {
    if (!session || !res) return;
    const have = res.data.rows.length + (more && more.key === res.key ? more.rows.length : 0);
    setMoreBusy(true);
    const supabase = getAuthedClient(session.access_token);
    const { data, error } = await supabase.rpc('admin_people_by_country', {
      p_country: country, p_search: q || null, p_sort: sort, p_limit: PAGE, p_offset: have,
    });
    setMoreBusy(false);
    if (error) { setFailed({ key: res.key, msg: error.message }); return; }
    const next = (data as PeopleResult).rows;
    setMore(prev => ({ key: res.key, rows: [...(prev && prev.key === res.key ? prev.rows : []), ...next] }));
  }, [session, res, more, country, q, sort]);

  // Escape steps back out of an open account before it closes the pop-up.
  useEffect(() => {
    escapeRef.current = () => {
      if (personId) { setPersonId(null); return true; }
      return false;
    };
    return () => { escapeRef.current = null; };
  }, [escapeRef, personId]);

  // The table is only hidden while an account shows, but a hidden box can lose
  // its scroll offset, so it is written back when the table returns.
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

  const data = res?.data ?? null;
  const rows = data ? [...data.rows, ...(more && res && more.key === res.key ? more.rows : [])] : [];
  const loading = !res || res.key !== key;
  const err = failed && failed.key === key ? failed.msg : null;
  const hasMore = !!data && rows.length < data.total;

  const items: CountryEntry[] = (data?.countries ?? []).map(c => ({
    key: c.country, label: c.country, flag: c.country, n: c.confirmed, extra: c.estimated,
  }));
  const top: CountryEntry[] = [{ key: '__all__', label: 'Everyone', n: data?.everyone ?? 0 }];
  const bottom: CountryEntry[] = [{ key: UNKNOWN, label: 'Not known', n: data?.unknown ?? 0 }];

  return (
    <>
      <div style={personId ? { display: 'none' } : { display: 'contents' }}>
        <DialogHeader
          title="People by Country"
          subtitle="Confirmed is the nationality they set. The lighter number is estimated from the conferences they applied to. Demo accounts are left out."
          onClose={onClose}
        />
        <div
          className="grid flex-1 min-h-0 grid-cols-1 md:grid-cols-[300px_minmax(0,1fr)]"
          style={{ borderTop: NEU.hairline }}
        >
          <div className="flex flex-col min-h-0" style={{ paddingTop: 12 }}>
            <CountryList
              top={top} items={items} bottom={bottom} selected={country}
              onSelect={setCountry} placeholder="Search countries" loading={!data}
            />
          </div>

          <div className="flex flex-col min-h-0 min-w-0" style={{ paddingTop: 12 }}>
            <div className="flex items-center gap-3 flex-wrap" style={{ padding: '0 16px 10px' }}>
              <div className="flex-1" style={{ minWidth: 200 }}>
                <DialogSearch value={qInput} onChange={setQInput} placeholder="Search name or email" />
              </div>
              <div style={{ width: 150 }}>
                <GSelect<SortKey> value={sort} onChange={setSort} options={SORTS} size="sm" aria-label="Sort people" />
              </div>
              <p style={{ fontSize: 13, color: NEU.inkSoft, ...NUM }}>
                <strong style={{ fontSize: 16, fontWeight: 900, color: NEU.ink }}>{int(rows.length)}</strong>
                {data ? ` of ${int(data.total)} people` : ' people'}
              </p>
            </div>

            <div
              ref={tableRef}
              className="flex-1 min-h-0 overflow-auto"
              style={{ padding: '0 16px 16px', opacity: loading && data ? 0.55 : 1, transition: 'opacity 160ms' }}
            >
              {err && <p style={{ fontSize: 13, color: RED, padding: '8px 0' }}>{err}</p>}
              {!data && !err && <SkeletonRows rows={10} />}
              {data && rows.length === 0 && !err && (
                <p style={{ fontSize: 13.5, color: NEU.inkSoft, padding: '24px 4px' }}>Nobody matches.</p>
              )}
              {data && rows.length > 0 && (
                <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th style={TH}>Person</th>
                      <th style={TH}>Country</th>
                      <th style={TH}>Born</th>
                      <th style={TH}>Joined</th>
                      <th style={TH}>Last seen</th>
                      <th style={{ ...TH, textAlign: 'end' }}>Applications</th>
                      <th style={{ ...TH, textAlign: 'end' }}>Organises</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.id} onClick={() => openPerson(r.id)} style={{ cursor: 'pointer' }}>
                        <td style={TD}>
                          <button
                            type="button"
                            onClick={e => { e.stopPropagation(); openPerson(r.id); }}
                            className="flex items-start gap-2.5 text-left focus:outline-none focus-visible:ring-2"
                            style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: OUTFIT }}
                          >
                            <span className="flex-shrink-0"><Avatar url={r.avatar_url} name={r.name ?? '?'} size={30} rounded /></span>
                            <span className="min-w-0">
                              <span style={{ display: 'block', fontSize: 13, fontWeight: 800, color: NEU.ink, overflowWrap: 'anywhere' }}>{r.name || 'No name yet'}</span>
                              <span style={{ display: 'block', fontSize: 11.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>{r.email}</span>
                            </span>
                          </button>
                        </td>
                        <td style={TD}>
                          {r.country ? (
                            <span className="flex items-start gap-2">
                              <span className="flex-shrink-0" style={{ lineHeight: 0, marginTop: 1 }}><CircleFlag country={r.country} size={18} decorative /></span>
                              <span style={{ overflowWrap: 'anywhere' }}>
                                {r.country}
                                {!r.confirmed && (
                                  <HoverHint text="Not set on their profile. Estimated from the conferences they applied to." side="bottom">
                                    <span style={{ display: 'block', fontSize: 11, color: NEU.inkSoft, fontStyle: 'italic' }}>estimated</span>
                                  </HoverHint>
                                )}
                              </span>
                            </span>
                          ) : <span style={{ color: NEU.inkSoft }}>Not known</span>}
                        </td>
                        <td style={{ ...TD, ...NUM }}>{bornText(r.date_of_birth)}</td>
                        <td style={{ ...TD, ...NUM }}>{joinedText(r.created_at)}</td>
                        <td style={{ ...TD, ...NUM }}>{r.last_seen ? timeAgo(r.last_seen) : 'Never'}</td>
                        <td style={{ ...TD, textAlign: 'end', fontWeight: 800, ...NUM }}>{int(r.applications)}</td>
                        <td style={{ ...TD, textAlign: 'end', fontWeight: 800, ...NUM }}>{int(r.organises)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {hasMore && (
                <div className="flex justify-center" style={{ paddingTop: 14 }}>
                  <PrimaryButton onClick={() => void loadMore()} disabled={moreBusy}>
                    {moreBusy ? 'Loading' : `Load ${PAGE} more`}
                  </PrimaryButton>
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

export default function PeopleByCountryDialog({
  onClose, initialCountry = null,
}: { onClose: () => void; initialCountry?: string | null }) {
  const escapeRef = useRef<(() => boolean) | null>(null);
  return (
    <DialogFrame ariaLabel="People by country" onClose={onClose} escapeRef={escapeRef}>
      {requestClose => <PeopleBody initialCountry={initialCountry} onClose={requestClose} escapeRef={escapeRef} />}
    </DialogFrame>
  );
}
