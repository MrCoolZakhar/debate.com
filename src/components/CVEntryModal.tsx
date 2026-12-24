'use client';

/**
 * CVEntryModal — the shared "add / edit a MUN CV entry" modal.
 *
 * Extracted from src/app/account/cv/page.tsx so the SAME add-entry experience
 * can be reused by (everything on one screen, photos at the side: Peter's pick,
 * 23 Dec 2026; no description and no level are asked on the CV):
 *   - the profile MUN CV page (src/app/account/cv/page.tsx), and
 *   - the auth onboarding "add past conferences" step (/auth/onboarding).
 *
 * Both writes go to `mun_cv_entries` identically (source: 'manual'). Session is
 * read from useAuth() — the root layout wraps the whole app (including /auth)
 * in AuthProvider, so this works in both contexts.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Camera, ImagePlus, X, Check, User, UserRound, Gavel, Hammer, Briefcase, ClipboardList, Sparkles, Users } from 'lucide-react';
import AwardMedal from '@/components/AwardMedal';
import CrispButton from '@/components/CrispButton';
import PopupCard from '@/components/PopupCard';
import { useAuth } from '@/components/AuthProvider';
import { MAX_BYTES, MAX_SIDE, ONE_YEAR_CACHE, TOO_BIG_MESSAGE, shrinkImage } from '@/lib/shrinkImage';
import { getAuthedClient } from '@/lib/supabase-auth';
import { supabase as anonClient } from '@/lib/supabase';
import { UN_COUNTRIES, getCountryByName, getFlagUrl, countryMatchRank } from '@/lib/countries';
import { CONFERENCE_COMMITTEE_PRESETS } from '@/components/ConferenceRosterPicker';
import { LogoDisc } from '@/components/LogoDisc';
import Portal from '@/components/Portal';
import GSelect from '@/components/GSelect';
import { friendlyError } from '@/lib/friendlyError';
import { viewBox, useReposition } from '@/lib/visualViewport';
import {
  AWARD_LIST, CHAIR_AWARD_LIST, DAIS_POSITIONS, isCustomAward,
  monogramFor, OUTFIT, MONO,
} from '@/app/account/accountUi';

export type EntryType = 'delegate' | 'chair' | 'faculty-advisor' | 'secretariat' | 'other';

export interface CVEntry {
  id: string;
  entry_type: EntryType;
  conference_name: string;
  committee: string;
  allocation: string;
  expertise_level: string | null;
  award: string;
  awards: string[];
  photos: string[];
  description: string | null;
  logo_url: string | null;
  conference_id: string | null;
  event_date: string | null;
  /** gavelling_verified = an award Gavelling published (blue seal);
   *  gavelling_attended = a seat Gavelling recorded at a finished conference
   *  ("Gavelling record", no seal); manual = self-reported. */
  source: 'gavelling_verified' | 'gavelling_attended' | 'manual';
  created_at: string;
  /** Hidden from the public CV (/cv/[id]). The owner and organisers of a
   *  conference the owner applied to still read it (RLS cv_entry_visible). */
  is_private?: boolean;
}

/** One item in applications.experience_entries (chair/secretariat MUN
 *  experience step). A snapshot taken at application time — not a
 *  mun_cv_entries row. `source_cv_entry_id` is the CV row this was imported
 *  from, or null when typed by hand on the application; it is what lets a
 *  later "already on your CV" check work without re-matching on content. */
export interface ExperienceEntry {
  id: string;
  source_cv_entry_id: string | null;
  entry_type: EntryType;
  conference_name: string;
  committee: string;
  allocation: string;
  event_date: string | null;
  awards: string[];
  description: string | null;
  /** The conference logo, carried over when the entry is imported from the MUN CV (31 Oct 2026). */
  logo_url?: string | null;
}

// ── Entry-type config ────────────────────────────────────────────────────────
// Each experience type has its own accent, corner-badge glyph, card border and
// role chip, so the timeline reads by role at a glance (delegate=forest,
// chair=gold, secretariat=plum, other=muted parchment).

export const ENTRY_TYPES: {
  key: EntryType;
  label: string;
  Icon: typeof Gavel;   // lucide fallback for the 3D emoji
  emoji: string;        // Fluent 3D emoji asset name (job-board icon language)
  bleedIcon: typeof Gavel; // faded, blended background silhouette (behind card)
  bleedRotate: number;  // slight tilt so the bleed reads as texture
  accent: string;     // icon / accent colour
  border: string;     // card border tint
  discBg: string;     // corner disc — soft tinted seat for the 3D emoji
  discGlyph: string;  // fallback glyph colour on the disc
  chipInk: string;    // readable role-chip text on the soft neu pill
  chipBg: string;     // solid role chip fill (legacy, retained for reference)
  chipText: string;   // role chip text colour
  chipBorder: string; // role chip border
}[] = [
  { key: 'delegate',    label: 'Delegate',    Icon: User,      emoji: 'Busts in silhouette', bleedIcon: UserRound,      bleedRotate: -6, accent: '#2A5A3C', border: '#C8BEA8',               discBg: 'linear-gradient(145deg, #2F6242 0%, #1B3828 100%)',              discGlyph: '#EED98A', chipInk: '#245234', chipBg: '#1B3828', chipText: '#EED98A', chipBorder: 'rgba(238,217,138,0.4)' },
  { key: 'chair',       label: 'Chair',       Icon: Gavel,     emoji: 'Hammer',              bleedIcon: Hammer,         bleedRotate: -10, accent: '#B6871F', border: 'rgba(182,135,31,0.6)',  discBg: 'linear-gradient(145deg, #F3E3A1 0%, #EED98A 45%, #C99A2A 100%)', discGlyph: '#4A3410', chipInk: '#7A5A20', chipBg: '#EED98A', chipText: '#5A4210', chipBorder: 'rgba(182,135,31,0.55)' },
  { key: 'faculty-advisor', label: 'Faculty Advisor', Icon: Users, emoji: 'Busts in silhouette', bleedIcon: Users, bleedRotate: -6, accent: '#3B7C86', border: 'rgba(59,124,134,0.55)', discBg: 'linear-gradient(145deg, #5EA0AA 0%, #2C5E67 100%)', discGlyph: '#FAF8F3', chipInk: '#2C5E67', chipBg: '#3B7C86', chipText: '#FAF8F3', chipBorder: 'rgba(59,124,134,0.55)' },
  { key: 'secretariat', label: 'Secretariat', Icon: Briefcase, emoji: 'Clipboard',           bleedIcon: ClipboardList,  bleedRotate: -6, accent: '#8A6BA0', border: 'rgba(108,74,120,0.55)', discBg: 'linear-gradient(145deg, #9E7FB4 0%, #6C4A78 100%)',              discGlyph: '#FAF8F3', chipInk: '#5F4470', chipBg: '#8A6BA0', chipText: '#FAF8F3', chipBorder: 'rgba(108,74,120,0.55)' },
  { key: 'other',       label: 'Other',       Icon: Sparkles,  emoji: 'Sparkles',            bleedIcon: Sparkles,       bleedRotate: 0,  accent: '#6E5F4E', border: 'rgba(154,138,120,0.55)', discBg: 'linear-gradient(145deg, #A89880 0%, #7C6C58 100%)',             discGlyph: '#FAF8F3', chipInk: '#5C5140', chipBg: '#DDD4C0', chipText: '#5C5140', chipBorder: 'rgba(154,138,120,0.5)' },
];

export const ENTRY_TYPE_MAP: Record<EntryType, typeof ENTRY_TYPES[number]> =
  Object.fromEntries(ENTRY_TYPES.map((t) => [t.key, t])) as Record<EntryType, typeof ENTRY_TYPES[number]>;

// Committee suggestions — the SAME fuller list the conference committee picker
// offers (CONFERENCE_COMMITTEE_PRESETS), so the CV autocomplete surfaces DISEC,
// SPECPOL, SOCHUM, UNICEF, ICC, ICJ, FIFA, House of Commons, etc. — not just the
// short standalone-session list.
export const COMMITTEE_SUGGESTIONS = CONFERENCE_COMMITTEE_PRESETS.map((p) => ({ name: p.name, acronym: p.acronym, logoPath: p.logoPath }));

interface ConferenceSuggestion {
  kind: 'gavelling' | 'community';
  name: string;
  acronym: string | null;
  logoUrl: string | null;
  conferenceId: string | null;
  city: string | null;
  country: string | null;
}

const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

// A flat, warm field. Shared by every input in the pop-up.
const inputStyle: React.CSSProperties = {
  border: 'none',
  backgroundColor: '#F5F0E5',
  color: '#1C1410',
  fontFamily: OUTFIT,
};

// ── Anchored dropdown (portaled, never clipped) ──────────────────────────────
// The Add/Edit modal is a scrollable overflow-y:auto box, so an in-flow
// `absolute` typeahead would be clipped by it. Every autocomplete here renders
// its menu through a Portal at fixed viewport coordinates measured from the
// trigger, repositioning on scroll/resize and flipping above the anchor when
// there isn't room below. (Mirrors ConferenceRosterPicker's useAnchoredDropdown.)
function useAnchoredDropdown<T extends HTMLElement>(
  open: boolean,
  anchorRef: React.RefObject<T | null>,
  estHeight = 280,
) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number; up: boolean } | null>(null);
  const place = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // The VISIBLE band, not the window. These menus hang off focused text
    // fields, so on a phone the keyboard is up and `window.innerHeight` is
    // describing a screen half of which the reader cannot see.
    const v = viewBox();
    const margin = 8;
    const below = v.bottom - margin - (r.bottom + 6);
    const above = (r.top - 6) - (v.top + margin);
    // Flip up whenever below cannot hold the menu and above is roomier. The
    // old test demanded the FULL estimated height on BOTH sides, so on a phone,
    // where neither side holds 280px, it always opened downwards and ran off
    // the bottom of the screen.
    const up = below < estHeight && above > below;
    const room = Math.max(96, Math.min(estHeight, up ? above : below));
    setPos({
      // Flipped, the menu is pinned to the trigger's top edge and pulled up by
      // its OWN height with `translateY(-100%)` at the render site; offsetting
      // by `room` would park a two-row menu 280px above its field.
      top: up ? r.top - 6 : r.bottom + 6,
      left: Math.max(v.left + margin, Math.min(r.left, v.right - margin - r.width)),
      width: r.width,
      maxHeight: room,
      up,
    });
  }, [anchorRef, estHeight]);
  // Closing forgets the position during render (the "previous value in
  // state" pattern), so a reopen never draws at the old spot; opening measures
  // on the next frame, from a callback rather than the effect body.
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (!open) setPos(null);
  }
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, [open, place]);
  useReposition(open, place);
  return pos;
}

// ── Labelled field wrapper ───────────────────────────────────────────────────

function Field({ label, optional, children }: { label: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <b className="cve-label" style={{ marginBottom: 7 }}>
        {label}
        {optional && <span style={{ marginLeft: 7, fontWeight: 400, color: '#5C5248' }}>optional</span>}
      </b>
      {children}
    </div>
  );
}

// ── Committee autocomplete (shares COMMITTEE_PRESETS with setup) ──────────────

function CommitteeAutocomplete({
  value, onChange, disabled, placeholder = 'e.g. UN Security Council',
}: { value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLInputElement>(null);
  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return [];
    return COMMITTEE_SUGGESTIONS.filter((p) => p.name.toLowerCase().includes(q) || p.acronym.toLowerCase().includes(q)).slice(0, 6);
  }, [value]);
  const menuOpen = open && matches.length > 0;
  const pos = useAnchoredDropdown(menuOpen, anchorRef, 280);

  return (
    <div className="relative">
      <input
        ref={anchorRef}
        type="text"
        required
        disabled={disabled}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        placeholder={placeholder}
        className="cve-in"
        style={{ ...inputStyle, opacity: disabled ? 0.55 : 1, cursor: disabled ? 'not-allowed' : 'text' }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {menuOpen && pos && (
        <Portal>
          <div
            className="rounded-xl overflow-y-auto"
            style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, transform: pos.up ? 'translateY(-100%)' : undefined, maxHeight: pos.maxHeight, overscrollBehavior: 'contain', zIndex: 9999, backgroundColor: 'rgba(250,248,243,0.98)', border: '1px solid #DDD4C0', boxShadow: '0 16px 40px rgba(27,56,40,0.16)' }}
          >
            {matches.map((p) => (
              <button
                key={p.name}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(p.name); setOpen(false); }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left focus:outline-none"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.logoPath} alt="" width={20} height={20} className="rounded-sm shrink-0 object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                <span className="flex-1 min-w-0 [overflow-wrap:anywhere] text-sm" style={{ color: '#1C1410', fontFamily: OUTFIT, fontWeight: 500 }}>{p.name}</span>
                <span style={{ color: '#1B3828', fontFamily: MONO, fontSize: '10px', fontWeight: 700 }}>{p.acronym}</span>
              </button>
            ))}
          </div>
        </Portal>
      )}
    </div>
  );
}

// ── Country / allocation autocomplete (UN_COUNTRIES) ──────────────────────────

function AllocationAutocomplete({
  value, onChange, disabled,
}: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLInputElement>(null);
  const allocCountry = getCountryByName(value);
  const allocFlag = allocCountry ? getFlagUrl(allocCountry.code) : null;
  // Accent-folded + alias-aware ranking — see THE FOLDING RULE in countries.ts.
  // A raw `.includes()` could not find "Türkiye" from "Tu"; with only 8 rows
  // shown, the rank is what keeps the intended country inside the cut.
  const matches = useMemo(() => {
    const q = value.trim();
    if (!q) return [];
    return UN_COUNTRIES
      .map((c) => ({ c, rank: countryMatchRank(c.name, q, 'en') }))
      .filter((x): x is { c: typeof UN_COUNTRIES[number]; rank: number } => x.rank !== null)
      .sort((a, b) => a.rank - b.rank || a.c.name.localeCompare(b.c.name))
      .slice(0, 8)
      .map((x) => x.c);
  }, [value]);
  const menuOpen = open && matches.length > 0;
  const pos = useAnchoredDropdown(menuOpen, anchorRef, 240);

  return (
    <div className="relative">
      {allocFlag && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={allocFlag}
          alt={value}
          className="absolute pointer-events-none z-10"
          style={{ left: '14px', top: '50%', transform: 'translateY(-50%)', width: '22px', height: '15px', objectFit: 'cover', borderRadius: '2.5px', boxShadow: '0 1px 3px rgba(27,56,40,0.25)' }}
        />
      )}
      <input
        ref={anchorRef}
        type="text"
        required
        disabled={disabled}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        placeholder="e.g. China, EU Observer"
        className="cve-in"
        style={{ ...inputStyle, paddingLeft: allocFlag ? '46px' : '16px', paddingRight: '16px', opacity: disabled ? 0.55 : 1, cursor: disabled ? 'not-allowed' : 'text' }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {menuOpen && pos && (
        <Portal>
          <div
            className="rounded-xl overflow-y-auto"
            style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, transform: pos.up ? 'translateY(-100%)' : undefined, zIndex: 9999, maxHeight: Math.min(224, pos.maxHeight), overscrollBehavior: 'contain', backgroundColor: 'rgba(250,248,243,0.98)', border: '1px solid #DDD4C0', boxShadow: '0 16px 40px rgba(27,56,40,0.16)' }}
          >
            {matches.map((c) => (
              <button
                key={c.code}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(c.name); setOpen(false); }}
                className="w-full flex items-center gap-2.5 px-4 py-2 text-left text-sm focus:outline-none"
                style={{ background: 'none', border: 'none', color: '#1C1410', fontFamily: OUTFIT, cursor: 'pointer' }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={getFlagUrl(c.code)} alt="" style={{ width: '20px', height: '14px', objectFit: 'cover', borderRadius: '2px', flexShrink: 0 }} />
                {c.name}
              </button>
            ))}
          </div>
        </Portal>
      )}
    </div>
  );
}

// ── Month + Year picker (replaces the native date input) ──────────────────────

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function MonthYearPicker({ value, onChange }: { value: string; onChange: (isoDate: string) => void }) {
  // value is an ISO date string (YYYY-MM-DD) or ''. We edit month + year.
  const now = new Date();
  const currentYear = now.getFullYear();
  const selMonth = value ? Number(value.slice(5, 7)) - 1 : -1; // 0-based
  const selYear = value ? Number(value.slice(0, 4)) : -1;
  const years: number[] = [];
  for (let y = currentYear; y >= currentYear - 30; y--) years.push(y);

  function emit(monthIdx: number, year: number) {
    if (monthIdx < 0 || year < 0) { onChange(''); return; }
    const mm = String(monthIdx + 1).padStart(2, '0');
    onChange(`${year}-${mm}-01`); // store the 1st of the chosen month
  }

  const selectStyle: React.CSSProperties = {
    ...inputStyle,
    width: '100%',
    height: 50,
    borderRadius: 12,
    padding: '0 14px',
    fontSize: 16,
    fontWeight: 600,
  };

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <GSelect
        aria-label="Month"
        value={String(selMonth)}
        onChange={(v) => emit(Number(v), selYear >= 0 ? selYear : currentYear)}
        className="text-base"
        style={selectStyle}
        options={[{ value: '-1', label: 'Month' }, ...MONTHS.map((m, i) => ({ value: String(i), label: m }))]}
      />
      <GSelect
        aria-label="Year"
        value={String(selYear)}
        onChange={(v) => emit(selMonth >= 0 ? selMonth : 0, Number(v))}
        className="text-base"
        style={selectStyle}
        searchable={false}
        options={[{ value: '-1', label: 'Year' }, ...years.map((y) => ({ value: String(y), label: String(y) }))]}
      />
    </div>
  );
}

// ── Description textarea (LinkedIn-style short blurb) ──────────────────────────

const DESCRIPTION_MAX = 400;

function DescriptionField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <Field label="Description" optional>
      <textarea
        value={value} onChange={(e) => onChange(e.target.value.slice(0, DESCRIPTION_MAX))} rows={3} placeholder={placeholder}
        aria-label="Description" className="cve-in resize-none" style={{ ...inputStyle, height: 'auto', padding: '12px 16px', lineHeight: 1.5, fontWeight: 400 }}
      />
    </Field>
  );
}

// ── Add / Edit modal ───────────────────────────────────────────────────────

export function CVEntryModal({
  existing,
  onClose,
  onSaved,
  onDelete,
  userId,
  onPersist,
}: {
  existing: CVEntry | null;
  onClose: () => void;
  /**
   * Called after a successful save. On a NEW entry (an add, not an edit) it
   * receives the freshly-inserted row so the parent can celebrate it (see the
   * Spotify-Wrapped ShareAchievementModal). On an edit it is called with no
   * argument. Existing `() => void` callers keep working unchanged.
   */
  onSaved: (added?: CVEntry) => void;
  /** Resolve false when nothing was deleted: the pop-up stays open and says so. */
  onDelete: (id: string) => Promise<void | boolean>;
  userId: string;
  /**
   * When supplied, the modal composes a CVEntry from its fields and hands it
   * here INSTEAD of touching mun_cv_entries — its own insert and update paths
   * are skipped entirely, `onSaved` is not called, and no network write
   * happens. Used by the apply flow's chair/secretariat MUN experience step,
   * where an entry lives on the application (a snapshot), not the CV. The
   * photo uploader and the internal Delete button are both hidden in this
   * mode: photos would orphan storage files for a CV row that may never
   * exist, and Delete would otherwise call `onDelete` against a real CV row
   * id, which this caller must never touch — removal from the application is
   * handled entirely outside this modal.
   */
  onPersist?: (entry: CVEntry) => void;
}) {
  const { session } = useAuth();
  const isVerified = existing?.source === 'gavelling_verified';
  // Anything Gavelling wrote (the blue seal, or the attended record) certifies
  // its conference, committee, allocation and awards: the database keeps those
  // columns as they are, so they are not editable here either. Only a verified
  // award entry is undeletable; an attended record can be removed.
  const isLocked = !!existing && existing.source !== 'manual';
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  async function handleDelete() {
    if (!existing || isVerified || deleting) return;
    setDeleting(true);
    setDeleteError('');
    if ((await onDelete(existing.id)) === false) {
      setDeleting(false);
      setDeleteError('Could not delete this entry. Please try again');
      return;
    }
    onClose();
  }

  const [entryType, setEntryType]           = useState<EntryType>(existing?.entry_type ?? 'delegate');
  const [conferenceName, setConferenceName] = useState(existing?.conference_name ?? '');
  const [committee, setCommittee]           = useState(existing?.committee ?? '');
  const [allocation, setAllocation]         = useState(existing?.allocation ?? '');
  const [roleTitle, setRoleTitle]           = useState(
    // Secretariat/other/faculty-advisor store their free-text title in the
    // `allocation` column (delegate=country, chair=n/a). For a faculty advisor
    // that title is the delegation / school they represent. Seed from allocation
    // for those types.
    (existing && (existing.entry_type === 'secretariat' || existing.entry_type === 'other' || existing.entry_type === 'faculty-advisor')) ? existing.allocation : '',
  );
  // A chair entry's dais position (Chair, Vice Chair, ...), optional, also
  // stored in the `allocation` column (unused for chairs before).
  const [daisPosition, setDaisPosition]     = useState(
    existing && existing.entry_type === 'chair' ? existing.allocation : '',
  );
  // Not asked any more; an old entry keeps its level.
  const expertiseLevel = existing?.expertise_level ?? '';
  const [eventDate, setEventDate]           = useState(existing?.event_date ?? '');
  const [awards, setAwards]                 = useState<string[]>(existing?.awards ?? []);
  const [specialDraft, setSpecialDraft]     = useState('');
  const [photos, setPhotos]                 = useState<string[]>(existing?.photos ?? []);
  const [description, setDescription]       = useState(existing?.description ?? '');
  const [logoUrl, setLogoUrl]               = useState<string | null>(existing?.logo_url ?? null);
  const [conferenceId, setConferenceId]     = useState<string | null>(existing?.conference_id ?? null);
  const [submitting, setSubmitting]         = useState(false);
  const [uploading, setUploading]           = useState(false);
  const [uploadingLogo, setUploadingLogo]   = useState(false);
  const [error, setError]                   = useState('');

  const showCommittee  = entryType === 'delegate' || entryType === 'chair';
  const showAllocation = entryType === 'delegate';
  // Faculty advisors record DELEGATION awards — the awards section shows, but
  // scoped to custom free-text honours only (no individual-delegate presets).
  const isDelegationAwards = entryType === 'faculty-advisor';
  // Delegates and chairs pick from presets (their own lists) plus custom
  // honours; faculty advisors add custom delegation awards only.
  const isChairAwards  = entryType === 'chair';
  const showPresetAwards = entryType === 'delegate' || isChairAwards;
  const presetAwards: readonly string[] = isChairAwards ? CHAIR_AWARD_LIST : AWARD_LIST;
  const showAwards     = entryType === 'delegate' || entryType === 'faculty-advisor' || isChairAwards;
  const showExpertise  = entryType === 'delegate';
  const showRoleTitle  = entryType === 'secretariat' || entryType === 'other' || entryType === 'faculty-advisor';

  // Conference suggestions
  const [suggestions, setSuggestions]       = useState<ConferenceSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen]       = useState(false);
  const suppressSuggest = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const suggestAnchorRef = useRef<HTMLDivElement>(null);
  const suggestMenuOpen = suggestOpen && suggestions.length > 0;
  const suggestPos = useAnchoredDropdown(suggestMenuOpen, suggestAnchorRef, 320);

  useEffect(() => {
    const q = conferenceName.trim();
    if (isLocked || suppressSuggest.current || q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const like = `%${q.replace(/[%_,()]/g, '')}%`;
        const [confRes, cvRes] = await Promise.all([
          anonClient
            .from('conferences')
            .select('id, full_name, acronym, logo_url, city, country')
            .eq('is_public', true)
            .or(`full_name.ilike.${like},acronym.ilike.${like}`)
            .limit(5),
          // Names first through a trigram index, only entries a signed-out visitor could see
          // (prompt 98: the RLS read ran cv_entry_visible() on every entry, about 0.4 s a lookup).
          anonClient.rpc('cv_name_suggestions', { p_q: q, p_exclude: userId || null, p_limit: 20 }),
        ]);

        const results: ConferenceSuggestion[] = [];
        const seen = new Set<string>();

        for (const c of (confRes.data ?? []) as { id: string; full_name: string; acronym: string | null; logo_url: string | null; city: string | null; country: string | null }[]) {
          const key = c.full_name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          results.push({ kind: 'gavelling', name: c.full_name, acronym: c.acronym, logoUrl: c.logo_url, conferenceId: c.id, city: c.city, country: c.country });
        }
        for (const r of (cvRes.data ?? []) as { conference_name: string; logo_url: string | null }[]) {
          const key = r.conference_name.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          results.push({ kind: 'community', name: r.conference_name, acronym: null, logoUrl: r.logo_url, conferenceId: null, city: null, country: null });
          if (results.length >= 8) break;
        }
        setSuggestions(results);
        setSuggestOpen(results.length > 0);
      } catch {
        setSuggestions([]);
      }
    }, 250);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conferenceName, isLocked, userId]);

  function pickSuggestion(s: ConferenceSuggestion) {
    suppressSuggest.current = true;
    setConferenceName(s.name);
    // Import the matched conference's logo as THIS entry's conference image.
    setLogoUrl(s.logoUrl);
    setConferenceId(s.conferenceId);
    setSuggestions([]);
    setSuggestOpen(false);
  }

  /**
   * When the user typed a name (and optionally a location in the committee /
   * allocation fields) that matches an existing Gavelling conference or a
   * community CV entry, resolve and import that conference's logo automatically.
   * Any conference matching the same name gets the same logo as the current
   * edition. Only fills in a logo when one is not already set.
   */
  async function resolveConferenceLogo(): Promise<string | null> {
    if (logoUrl || isLocked) return logoUrl;
    const name = conferenceName.trim();
    if (name.length < 2) return null;
    // Strip a trailing edition year / ordinal so "LIMUN 2023" resolves against
    // the LIMUN series and inherits whatever edition currently has a logo on
    // Gavelling (e.g. LIMUN 2027). The base is what identifies the conference
    // across editions; the year only picks an instance.
    const base = name
      .replace(/\b(19|20)\d{2}\b/g, '')
      .replace(/\b(x+|\d+(st|nd|rd|th))\b/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim() || name;
    const clean = (s: string) => s.replace(/[%_,()]/g, '');
    try {
      const like = `%${clean(base)}%`;
      const { data: confs } = await anonClient
        .from('conferences')
        .select('full_name, acronym, logo_url, city, country, start_date')
        .eq('is_public', true)
        .or(`full_name.ilike.${like},acronym.ilike.${like}`)
        .not('logo_url', 'is', null)
        .order('start_date', { ascending: false }) // newest edition's logo first
        .limit(12);
      const loc = `${committee} ${allocation}`.toLowerCase();
      const baseLc = base.toLowerCase();
      const rows = (confs ?? []) as { full_name: string; acronym: string | null; logo_url: string | null; city: string | null; country: string | null }[];
      // Prefer: same acronym → row located by city/country → newest match.
      const acronymMatch = rows.find((c) => c.acronym && baseLc.includes(c.acronym.toLowerCase()));
      const located = rows.find((c) =>
        (c.city && loc.includes(c.city.toLowerCase())) ||
        (c.country && loc.includes(c.country.toLowerCase())),
      );
      const pick = acronymMatch ?? located ?? rows[0];
      if (pick?.logo_url) return pick.logo_url;
      // Fall back to a matching community CV entry's logo.
      const { data: cv } = await anonClient
        .rpc('cv_name_suggestions', { p_q: base, p_exclude: userId || null, p_with_logo: true, p_limit: 1 });
      const cvRow = (cv ?? [])[0] as { logo_url: string | null } | undefined;
      return cvRow?.logo_url ?? null;
    } catch {
      return null;
    }
  }

  function toggleAward(name: string) {
    setAwards((prev) => (prev.includes(name) ? prev.filter((a) => a !== name) : [...prev, name]));
  }

  // The custom, free-text "special" honours the delegate typed in (anything not
  // in the AWARD_LIST presets). They live in the same `awards` array and render
  // in the green special tier.
  const customAwards = awards.filter((a) => isCustomAward(a, presetAwards));

  function addSpecialAward() {
    const name = specialDraft.trim();
    if (!name) return;
    setAwards((prev) => (prev.some((a) => a.toLowerCase() === name.toLowerCase()) ? prev : [...prev, name]));
    setSpecialDraft('');
  }

  async function handlePhotoFiles(files: FileList | null) {
    if (!files || files.length === 0 || !session) return;
    setError('');
    const room = MAX_PHOTOS - photos.length;
    const selected = Array.from(files).slice(0, room);
    if (selected.length === 0) return;

    for (const file of selected) {
      if (!file.type.startsWith('image/')) {
        setError('Only image files can be attached.');
        return;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setError('Photos must be under 5 MB each.');
        return;
      }
    }

    setUploading(true);
    const supabase = getAuthedClient(session.access_token);
    const uploaded: string[] = [];
    for (const file of selected) {
      const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.photo, maxBytes: MAX_BYTES.photo });
      // Only this photo is left out; the rest still go up.
      if (shrunk.tooBig) { setError(TOO_BIG_MESSAGE); continue; }
      const path = `cv/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${shrunk.ext}`;
      const { error: upErr } = await supabase.storage
        .from('conference-assets')
        .upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: false, cacheControl: ONE_YEAR_CACHE });
      if (upErr) {
        setError('A photo could not be uploaded. Please try again.');
        continue;
      }
      const { data } = supabase.storage.from('conference-assets').getPublicUrl(path);
      if (data?.publicUrl) uploaded.push(data.publicUrl);
    }
    setPhotos((prev) => [...prev, ...uploaded].slice(0, MAX_PHOTOS));
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  // Upload a custom conference logo for this entry (independent of the
  // name-match auto-import). Lets a delegate add or change the logo directly.
  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !session) return;
    if (!file.type.startsWith('image/')) { setError('Logo must be an image.'); return; }
    if (file.size > MAX_PHOTO_BYTES) { setError('Logo must be under 5 MB.'); return; }
    setUploadingLogo(true);
    setError('');
    const supabase = getAuthedClient(session.access_token);
    const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.logo, maxBytes: MAX_BYTES.logo });
    if (shrunk.tooBig) {
      setError(TOO_BIG_MESSAGE);
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
      return;
    }
    const path = `cv-logos/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${shrunk.ext}`;
    const { error: upErr } = await supabase.storage
      .from('conference-assets')
      .upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: false, cacheControl: ONE_YEAR_CACHE });
    if (upErr) {
      setError('The logo could not be uploaded. Please try again.');
    } else {
      const { data } = supabase.storage.from('conference-assets').getPublicUrl(path);
      if (data?.publicUrl) setLogoUrl(data.publicUrl);
    }
    setUploadingLogo(false);
    if (logoInputRef.current) logoInputRef.current.value = '';
  }

  function removePhoto(url: string) {
    setPhotos((prev) => prev.filter((p) => p !== url));
  }

  /** Best-effort storage cleanup, only after a save: until then the entry still points at the file. */
  function deleteStoredPhoto(url: string) {
    if (!session) return;
    // Only files under this user's cv/ prefix.
    const marker = '/conference-assets/';
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      const path = decodeURIComponent(url.slice(idx + marker.length));
      if (path.startsWith(`cv/${userId}/`)) {
        getAuthedClient(session.access_token).storage.from('conference-assets').remove([path]).then(() => {});
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Required fields vary by type. `committee` / `allocation` are NOT NULL in
    // the DB, so we always send at least an empty string for types that omit
    // them (the free-text role title reuses the `allocation` column).
    if (!conferenceName.trim()) {
      setError('Please add the conference name.');
      return;
    }
    if (showCommittee && !committee.trim()) {
      setError(entryType === 'chair' ? 'Please add the committee you chaired.' : 'Please add the committee.');
      return;
    }
    if (showAllocation && !allocation.trim()) {
      setError('Please add your country / allocation.');
      return;
    }
    if (showRoleTitle && !roleTitle.trim()) {
      setError(
        entryType === 'secretariat' ? 'Please add your Secretariat position.' :
        entryType === 'faculty-advisor' ? 'Please add the delegation you advised.' :
        'Please add your role title.',
      );
      return;
    }
    if (!session) return;
    setSubmitting(true);
    setError('');
    const supabase = getAuthedClient(session.access_token);

    // Auto-import a matching conference logo if the user typed a name without
    // picking a suggestion.
    const resolvedLogo = await resolveConferenceLogo();

    // Map per-type fields onto the shared columns.
    const committeeVal  = showCommittee ? committee : '';
    const allocationVal = showAllocation ? allocation
      : showRoleTitle ? roleTitle
      : entryType === 'chair' ? daisPosition.trim()
      : '';
    const awardsVal     = showAwards ? awards : [];

    const payload = {
      entry_type:      entryType,
      conference_name: conferenceName,
      committee:       committeeVal,
      allocation:      allocationVal,
      expertise_level: showExpertise ? (expertiseLevel || null) : null,
      event_date:      eventDate || null,
      awards:          awardsVal,
      award:           awardsVal[0] ?? 'None', // keep legacy column in sync for compat
      photos,
      description:     description.trim() || null,
      logo_url:        resolvedLogo,
      conference_id:   conferenceId,
    };

    if (onPersist) {
      // No mun_cv_entries write at all: compose the same shape an insert
      // would have produced and hand it to the caller. `id` is either the
      // entry being edited (its identity on the application never changes)
      // or a fresh client-side id for a brand-new one.
      const composed: CVEntry = {
        id: existing?.id ?? crypto.randomUUID(),
        ...payload,
        source: 'manual',
        created_at: existing?.created_at ?? new Date().toISOString(),
      };
      setSubmitting(false);
      onPersist(composed);
      onClose();
      return;
    }

    let dbErr;
    // On a NEW entry we read the inserted row back so the parent can celebrate
    // it (the ShareAchievementModal). Edits report no added row.
    let addedRow: CVEntry | undefined;
    if (existing) {
      const updateRes = await supabase.from('mun_cv_entries').update(payload).eq('id', existing.id).select('id');
      dbErr = updateRes.error;
      // A refused update answers with no error and no rows.
      if (!dbErr && !updateRes.data?.length) {
        setSubmitting(false);
        setError("Couldn't save this entry. Please try again.");
        return;
      }
    } else {
      const insertRes = await supabase
        .from('mun_cv_entries')
        .insert({ ...payload, user_id: userId, source: 'manual' })
        .select('id, entry_type, conference_name, committee, allocation, expertise_level, award, awards, photos, description, logo_url, conference_id, event_date, source, created_at')
        .single();
      dbErr = insertRes.error;
      if (insertRes.data) {
        const r = insertRes.data as CVEntry;
        addedRow = { ...r, entry_type: r.entry_type ?? 'delegate', awards: r.awards ?? [], photos: r.photos ?? [] };
      }
    }
    setSubmitting(false);
    if (dbErr) {
      setError(friendlyError(dbErr, "Couldn't save this entry. Please try again."));
      return;
    }
    (existing?.photos ?? []).filter((p) => !photos.includes(p)).forEach(deleteStoredPhoto);
    onSaved(addedRow);
    onClose();
  }

  const main = !onPersist;
  const saving = submitting || uploading;
  return (
    <PopupCard
      title={existing ? 'Edit This Entry' : 'Add a Conference'}
      onClose={onClose}
      width={main ? 1040 : 660}
      footer={<>
        {/* Only for entries the person wrote. Never for an application's copy: `onDelete` is a real CV row. */}
        {existing && !isVerified && main && (
          <span className="cve-del">
            {deleteError && <span role="alert" className="cve-err">{deleteError}</span>}
            <button type="button" className="cve-link" style={{ color: '#8B2020' }} disabled={deleting} onClick={() => (confirmingDelete ? handleDelete() : setConfirmingDelete(true))}>
              {deleting ? 'Deleting…' : confirmingDelete ? 'Yes, delete it' : 'Delete this entry'}
            </button>
            {confirmingDelete && !deleting && (
              <button type="button" className="cve-link" onClick={() => { setConfirmingDelete(false); setDeleteError(''); }}>Keep it</button>
            )}
          </span>
        )}
        <CrispButton type="submit" form="cve-form" size={54} disabled={saving}>
          {submitting ? 'Saving…' : existing ? 'Save changes' : main ? 'Add to my CV' : 'Add it'}
        </CrispButton>
      </>}
    >
      <style>{CSS}</style>
      <form id="cve-form" onSubmit={handleSubmit} className={main ? 'cve cve-two' : 'cve'}>
        <div className="cve-main">
          {error && <p role="alert" className="cve-err">{error}</p>}

          <div className="cve-grid">
            <Field label="Conference">
            <div ref={suggestAnchorRef} className="flex items-center gap-2.5">
              {isLocked ? (
                logoUrl && <LogoDisc src={logoUrl} size={40} fallbackText={monogramFor(conferenceName)} />
              ) : (
                <>
                  <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    title={logoUrl ? 'Change logo' : 'Add a logo'}
                    aria-label={logoUrl ? 'Change conference logo' : 'Add a conference logo'}
                    className="relative flex-shrink-0 rounded-full focus:outline-none"
                    style={{ width: 40, height: 40, padding: 0, border: 'none', background: 'none', cursor: uploadingLogo ? 'wait' : 'pointer', lineHeight: 0 }}
                  >
                    <LogoDisc src={logoUrl} size={40} fallbackText={monogramFor(conferenceName)} />
                    <span
                      className="absolute flex items-center justify-center rounded-full"
                      style={{
                        right: -3, bottom: -3, width: 19, height: 19,
                        background: 'radial-gradient(120% 120% at 30% 25%, #2A5A3C 0%, #1B3828 70%)',
                        color: '#EED98A', border: '1.5px solid #FAF8F3', boxShadow: '0 2px 6px rgba(27,56,40,0.3)',
                      }}
                    >
                      {uploadingLogo
                        ? <span className="rounded-full animate-spin" style={{ width: 9, height: 9, border: '1.5px solid #EED98A', borderTopColor: 'transparent' }} />
                        : <ImagePlus size={11} strokeWidth={2.4} />}
                    </span>
                  </button>
                </>
              )}
              <input
                type="text"
                required
                disabled={isLocked}
                value={conferenceName}
                onChange={(e) => {
                  suppressSuggest.current = false;
                  setConferenceName(e.target.value);
                  setConferenceId(null);
                }}
                onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
                placeholder="e.g. Example MUN 2026"
                className="cve-in"
                style={inputStyle}
              />
            </div>
            {suggestMenuOpen && suggestPos && (
              <Portal>
                <div
                  className="rounded-xl overflow-y-auto"
                  style={{
                    position: 'fixed', top: suggestPos.top, left: suggestPos.left, width: suggestPos.width, zIndex: 9999,
                    transform: suggestPos.up ? 'translateY(-100%)' : undefined,
                    maxHeight: suggestPos.maxHeight, overscrollBehavior: 'contain',
                    backgroundColor: 'rgba(250,248,243,0.98)',
                    border: '1px solid #DDD4C0',
                    boxShadow: '0 16px 40px rgba(27,56,40,0.16)',
                  }}
                >
                  {suggestions.map((s) => (
                    <button
                      key={`${s.kind}-${s.name}`}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickSuggestion(s)}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left focus:outline-none"
                      style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                    >
                      {s.logoUrl ? (
                        <LogoDisc src={s.logoUrl} size={26} fallbackText={monogramFor(s.name)} />
                      ) : (
                        <span
                          className="flex items-center justify-center flex-shrink-0"
                          style={{ width: '26px', height: '26px', borderRadius: '7px', backgroundColor: '#1B3828', color: '#EED98A', fontFamily: OUTFIT, fontWeight: 800, fontSize: '10px' }}
                        >
                          {monogramFor(s.name)}
                        </span>
                      )}
                      <span className="flex-1 min-w-0 [overflow-wrap:anywhere] text-sm" style={{ color: '#1C1410', fontFamily: OUTFIT, fontWeight: 500 }}>
                        {s.name}
                        {s.acronym && (
                          <span style={{ color: '#9A8A78', fontFamily: MONO, fontSize: '10px', marginLeft: '8px' }}>{s.acronym}</span>
                        )}
                      </span>
                      <span className="flex-shrink-0 text-[13px]" style={{ color: '#5C5248', fontFamily: OUTFIT }}>{s.kind === 'gavelling' ? 'On Gavelling' : 'Community'}</span>
                    </button>
                  ))}
                </div>
              </Portal>
            )}
            </Field>

            <Field label="I was a">
              <GSelect
                aria-label="I was a"
                value={entryType}
                disabled={isLocked}
                onChange={(v) => setEntryType(v)}
                searchable={false}
                style={{ ...inputStyle, width: '100%', height: 50, borderRadius: 12, padding: '0 14px', fontSize: 16, fontWeight: 600 }}
                options={ENTRY_TYPES.map((t) => ({ value: t.key, label: t.label }))}
              />
            </Field>

            {showCommittee && (
              <Field label="Committee">
                <CommitteeAutocomplete value={committee} onChange={setCommittee} disabled={isLocked} />
              </Field>
            )}

            {showAllocation && (
              <Field label="Country">
                <AllocationAutocomplete value={allocation} onChange={setAllocation} disabled={isLocked} />
              </Field>
            )}

            {entryType === 'chair' && (
              <Field label="Your place on the dais" optional>
                <input
                  type="text" list="cve-dais" disabled={isLocked} value={daisPosition} maxLength={60}
                  onChange={(e) => setDaisPosition(e.target.value)} placeholder="e.g. Vice Chair" className="cve-in" style={inputStyle}
                />
                <datalist id="cve-dais">{DAIS_POSITIONS.map((d) => <option key={d} value={d} />)}</datalist>
              </Field>
            )}

            {/* Secretariat, advisor and other: a free-text title, kept in the allocation column. */}
            {showRoleTitle && (
              <Field label={entryType === 'secretariat' ? 'Your position' : entryType === 'faculty-advisor' ? 'Your school or delegation' : 'What you did'}>
                <input
                  type="text" required disabled={isLocked} value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)}
                  placeholder={entryType === 'secretariat' ? 'e.g. Secretary-General' : entryType === 'faculty-advisor' ? 'e.g. Springfield High School' : 'e.g. Photographer'}
                  className="cve-in" style={inputStyle}
                />
              </Field>
            )}

            {/* The month orders the CV. */}
            <Field label="When" optional><MonthYearPicker value={eventDate} onChange={setEventDate} /></Field>
          </div>

          {isLocked && <p className="cve-note">Gavelling wrote this from a conference you attended, so it cannot be edited</p>}

          {showAwards && (!isLocked || awards.length > 0) && (
            <div>
              <b className="cve-label">{isDelegationAwards ? 'Delegation awards' : 'Awards'}</b>
              <div className="cve-awards">
                {(showPresetAwards ? [...presetAwards, ...customAwards] : customAwards)
                  .filter((name) => !isLocked || awards.includes(name))
                  .map((name) => {
                    const on = awards.includes(name);
                    return (
                      <button key={name} type="button" className="cve-award" aria-pressed={on} disabled={isLocked} onClick={() => toggleAward(name)}>
                        <AwardMedal award={name} size={36} />
                        <span>{name}</span>
                        {on && !isLocked && <Check size={15} strokeWidth={3.4} aria-hidden className="cve-tick" />}
                      </button>
                    );
                  })}
              </div>
              {!isLocked && (
                <div className="flex gap-2.5" style={{ marginTop: customAwards.length || showPresetAwards ? 10 : 0 }}>
                  <input
                    type="text"
                    value={specialDraft}
                    onChange={(e) => setSpecialDraft(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSpecialAward(); } }}
                    aria-label="Another award"
                    placeholder={isDelegationAwards ? 'Best Delegation' : 'Another award'}
                    className="cve-in"
                    style={inputStyle}
                  />
                  <CrispButton tone="line" size={50} onClick={addSpecialAward} disabled={!specialDraft.trim()}>Add</CrispButton>
                </div>
              )}
            </div>
          )}

          {/* On an application the organisers read this; on the CV it is gone (Peter, 23 Dec 2026).
              An old entry keeps the description it has. */}
          {!main && (
            <DescriptionField
              value={description}
              onChange={setDescription}
              placeholder={entryType === 'chair' ? 'What did your committee debate?' : entryType === 'secretariat' ? 'What did you organise?' : 'What did you do?'}
            />
          )}
        </div>

        {/* Photos live in storage beside a real CV row, so an application's copy has none. */}
        {main && (
          <div className="cve-side">
            <b className="cve-label" style={{ fontSize: 19, letterSpacing: '-0.015em' }}>Photos</b>
            <div className="cve-photos" data-n={photos.length}>
              {photos.map((url) => (
                <div key={url} className="cve-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="A photo from this conference" />
                  <button type="button" onClick={() => removePhoto(url)} aria-label="Remove photo"><X size={16} strokeWidth={2.8} aria-hidden /></button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <button type="button" className="cve-add" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  <Camera size={30} strokeWidth={1.8} aria-hidden />
                  {uploading ? 'Adding…' : photos.length ? 'Add more' : 'Add photos'}
                </button>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => handlePhotoFiles(e.target.files)} />
          </div>
        )}
      </form>
    </PopupCard>
  );
}

const CSS = `
.cve{display:block;font-family:${OUTFIT};color:#1C1410}
.cve-main{display:flex;flex-direction:column;gap:20px;min-width:0;padding:2px 2px 0}
.cve-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}
.cve-label{display:block;margin:0 0 9px;font-size:15px;font-weight:700}
.cve-in{width:100%;min-width:0;height:50px;box-sizing:border-box;border-radius:12px;padding:0 16px;font-size:16px;font-weight:600}
.cve-in::placeholder{font-weight:400;color:#6B5F52;opacity:1}
.cve-in:focus{outline:2px solid #1B3828;outline-offset:0}
.cve-in:disabled{opacity:.6;cursor:not-allowed}
.cve-err{margin:0;padding:11px 14px;border-radius:12px;background:#F8E9E7;color:#8B2020;font-size:15px;font-weight:600}
.cve-note{margin:0;font-size:14px;line-height:1.45;color:#5C5248}
.cve-awards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.cve-award{position:relative;display:flex;align-items:center;gap:6px;min-height:60px;padding:8px;border:0;border-radius:12px;background:#F5F0E5;color:inherit;font:700 14px/1.18 ${OUTFIT};text-align:left;cursor:pointer;transition:background-color 140ms ease}
.cve-award span{min-width:0;overflow-wrap:anywhere}
.cve-award:hover:not(:disabled){background:#EFE8D8}
.cve-award[aria-pressed=true]{background:#FBF3D9;box-shadow:inset 0 0 0 2.5px #1B3828}
.cve-award:disabled{cursor:default}
.cve-tick{position:absolute;top:6px;right:7px;color:#1B3828}
.cve-del{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 20px;margin-right:auto;padding-left:8px}
.cve-link{min-height:44px;padding:0 4px;border:0;background:none;color:#1C1410;font:700 15px ${OUTFIT};text-decoration:underline;text-underline-offset:4px;cursor:pointer}
.cve-award:focus,.cve-link:focus,.cve-add:focus,.cve-photo button:focus{outline:none}
.cve-award:focus-visible,.cve-link:focus-visible,.cve-add:focus-visible,.cve-photo button:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.cve-side{margin-top:20px;padding:16px;border-radius:12px;background:#F5F0E5}
.cve-photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.cve-photo{position:relative;height:128px}
.cve-photo img{width:100%;height:100%;object-fit:cover;border-radius:10px;display:block}
.cve-photo button{position:absolute;top:8px;right:8px;width:32px;height:32px;display:grid;place-items:center;border:0;border-radius:99px;background:#fff;color:#1C1410;cursor:pointer;box-shadow:0 2px 8px rgba(28,20,16,.35)}
.cve-photo button::after{content:"";position:absolute;inset:-7px}
.cve-add{height:128px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;border:0;border-radius:10px;background:#fff;color:#1C1410;font:700 15px ${OUTFIT};cursor:pointer}
.cve-photos[data-n="0"] .cve-add{grid-column:1/-1}
.cve-photos>:first-child{grid-column:1/-1}
.cve-photos[data-n="3"]>:first-child,.cve-photos[data-n="2"]>:first-child{height:190px}
.cve-photos[data-n="1"] .cve-add{grid-column:1/-1}
@media (min-width:640px){.cve-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cve-awards{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-width:900px){
  .cve-two{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:24px}
  .cve-two .cve-main{padding:2px 0 6px 8px}
  .cve-side{margin:0;padding:20px}
  .cve-photos>:first-child{height:214px}
  .cve-photos[data-n="0"] .cve-add{height:300px}
}
`;
