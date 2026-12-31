'use client';

// ─────────────────────────────────────────────────────────────────────────────
// committeeSetupKit — the visual kit for CONFERENCE committee set-up, written to
// match the sessions /create build screen (23 Sep 2026, owner: "copy how
// committee set-up is done in Gavelling Sessions now, since that has been
// updated. Some features are special to the conference committee set-up, so
// adapt those").
//
// Made short on 30 Dec 2026 (Peter, after watching Horizon MUN set up committees on a phone:
// "too scrollable and there's too much details"). The emblem sits in the pop-up's own heading,
// the name and the short name share one line, the topic is written once, and every instruction is
// behind an "i". The big live preview, the step numbers and the second paste box are gone.
//
// Presentational only: no data, no routing, no writes. Palette and shadows come
// from joinUi so /join, /create and the organiser editor stay one family.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ImagePlus, RotateCcw, Loader2, Lock, X, Landmark, Minus, Plus, ChevronDown, Check, Languages } from 'lucide-react';
import Portal from '@/components/Portal';
import CrispButton from '@/components/CrispButton';
import { InfoHint } from '@/components/HoverHint';
import { ParliamentChips } from '@/components/parliamentSetup';
import { CircleFlag } from '@/components/CircleFlag';
import { viewBox, useReposition } from '@/lib/visualViewport';
import { C, OUTFIT, SHADOW } from '@/app/join/joinUi';
import {
  EMBLEM_PICKS,
  matchPresetEmblem,
  deriveCommitteeAcronym,
  committeeDisplayName,
} from '@/lib/presetNames';
import { MonogramMedallion, type MedallionTone } from '@/components/MonogramMedallion';
import {
  ConferenceRosterPicker,
  ConferenceRosterSelected,
  ConferenceCommitteeNameInput,
  entry,
  type RosterEntry,
} from '@/components/ConferenceRosterPicker';
import { effectiveSlotArt, addPresetGroups, parliamentForName, type ParliamentPreset, type SlotGroup } from '@/lib/slotGroups';
import { getCountryByName } from '@/lib/countries';
import { LevelInsignia, LEVEL_ACCENT } from '@/app/account/accountUi';
import {
  COMMITTEE_LANGUAGES,
  COMMITTEE_LANGUAGE_MAX,
  DEFAULT_COMMITTEE_LANGUAGE,
  committeeLanguageFlag,
  isListedCommitteeLanguage,
  normaliseCommitteeLanguage,
} from '@/lib/committeeLanguage';

export { C, OUTFIT, SHADOW };

/** One input look for every field in the editor. 16px on phones so iOS never zooms. */
export const SETUP_INPUT_CLS =
  'w-full rounded-[14px] bg-white/80 px-3.5 py-2.5 text-base sm:text-[15px] text-[#1C1410] placeholder-[#8A7C6B] ' +
  'shadow-[inset_0_0_0_1px_rgba(27,56,40,0.16)] focus:outline-none ' +
  'focus:shadow-[inset_0_0_0_2px_#1B3828,0_0_0_4px_rgba(27,56,40,0.08)] transition-[box-shadow] duration-150 ' +
  'disabled:opacity-55';

/** Small label above a field. */
export function SetupLabel({ children, htmlFor, aside, hint }: { children: ReactNode; htmlFor?: string; aside?: ReactNode; /** The instructions, behind an "i". */ hint?: string }) {
  const style = { fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: C.inkSoft } as const;
  return (
    <div className="mb-1 flex min-h-[22px] items-center gap-1.5">
      {htmlFor
        ? <label htmlFor={htmlFor} className="block " style={style}>{children}</label>
        : <span className="block " style={style}>{children}</span>}
      {hint && <span className="-m-1 inline-flex scale-[0.86]"><InfoHint text={hint} label="How this works" /></span>}
      {aside && <span className="min-w-0 flex-1 truncate" style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600, color: C.muted }}>{aside}</span>}
    </div>
  );
}

/** A section's heading inside the pop-up, with its instructions behind an "i". */
export function SetupHeading({ title, id, hint, aside }: { title: string; id?: string; hint?: string; aside?: ReactNode }) {
  return (
    <header className="mb-2 flex min-h-[28px] items-center gap-1.5">
      <h3 id={id} style={{ margin: 0, fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.2, color: C.ink }}>{title}</h3>
      {hint && <InfoHint text={hint} label={`About ${title.toLowerCase()}`} />}
      {aside && <span className="ms-auto flex items-center">{aside}</span>}
    </header>
  );
}

// ── The emblem picker ────────────────────────────────────────────────────────
// (23 Sep 2026, owner: "provide a few preset emblems for organisers to choose
// from: 6 presets, or upload your own".) Six swatches in a row, then the upload
// tile; the seventh control is "Back to automatic", offered only once the
// organiser has made a choice of their own. The big preview lives in the
// identity row above, so nothing here has to be large.
export function EmblemPicker({ value, onPick, onUpload, onReset, uploading, canReset, tone, monogramText }: {
  value: string | null;
  onPick: (logo: string) => void;
  /** Omitted → no Upload tile (a caller with nowhere to put the file). */
  onUpload?: () => void;
  onReset: () => void;
  uploading: boolean;
  canReset: boolean;
  tone: MedallionTone;
  monogramText: string;
}) {
  return (
    <div className="flex flex-wrap items-start gap-2">
      {EMBLEM_PICKS.map((p) => {
        const active = value === p.logo;
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => onPick(p.logo)}
            aria-pressed={active}
            title={p.title}
            aria-label={p.title}
            className="flex flex-col items-center gap-1 rounded-[14px] px-1.5 pb-1 pt-1.5 transition-[background-color,transform,box-shadow] duration-150 hover:bg-[#1B3828]/[0.05] active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
            style={{ width: 56, backgroundColor: active ? 'rgba(238,217,138,0.38)' : undefined }}
          >
            <span
              className="relative flex items-center justify-center rounded-full bg-white"
              style={{
                width: 38, height: 38,
                boxShadow: active
                  ? '0 0 0 2px #1B3828, 0 2px 6px rgba(27,56,40,0.18)'
                  : '0 1px 2px rgba(27,56,40,0.10), inset 0 0 0 1px rgba(0,0,0,0.07)',
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.logo} alt="" draggable={false} decoding="async" className="block h-full w-full object-contain" style={{ padding: 5 }} />
            </span>
            <span className="max-w-full text-center [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, color: active ? C.forest : C.inkSoft }}>
              {p.label}
            </span>
          </button>
        );
      })}

      {/* Upload your own. Same footprint as a swatch, so the row reads as one set. */}
      {onUpload && (
      <button
        type="button"
        onClick={() => { if (!uploading) onUpload(); }}
        disabled={uploading}
        title="Upload your own emblem"
        aria-label="Upload your own emblem"
        className="flex flex-col items-center gap-1 rounded-[14px] px-1.5 pb-1 pt-1.5 transition-[background-color,transform] duration-150 enabled:hover:bg-[#1B3828]/[0.05] enabled:active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
        style={{ width: 56 }}
      >
        <span
          className="flex items-center justify-center rounded-full"
          style={{ width: 38, height: 38, color: C.forest, boxShadow: 'inset 0 0 0 1.5px rgba(27,56,40,0.22)' }}
        >
          {uploading ? <Loader2 size={16} strokeWidth={2.4} className="animate-spin" /> : <ImagePlus size={16} strokeWidth={2.2} />}
        </span>
        <span style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, color: C.inkSoft }}>
          {uploading ? 'Wait' : 'Upload'}
        </span>
      </button>
      )}

      {/* The current emblem, and the way back to the automatic one. */}
      {canReset && (
        <button
          type="button"
          onClick={onReset}
          title="Go back to the emblem Gavelling picks from the committee name"
          className="flex flex-col items-center gap-1 rounded-[14px] px-1.5 pb-1 pt-1.5 transition-[background-color,transform] duration-150 hover:bg-[#1B3828]/[0.05] active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
          style={{ width: 56 }}
        >
          <span className="flex items-center justify-center rounded-full" style={{ width: 38, height: 38, color: C.inkSoft, boxShadow: 'inset 0 0 0 1.5px rgba(27,56,40,0.16)' }}>
            <RotateCcw size={15} strokeWidth={2.2} />
          </span>
          <span style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, color: C.inkSoft }}>Auto</span>
        </button>
      )}

      {/* No emblem at all: the type-toned seal the committee would ship with. */}
      {!value && !uploading && (
        <span className="flex items-center gap-2 self-center ps-1" style={{ fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600, color: C.muted }}>
          <MonogramMedallion text={monogramText} tone={tone} size={26} />
          Initials, until you pick one
        </span>
      )}
    </div>
  );
}

// ── The primary action ───────────────────────────────────────────────────────
// The one flat forest button, with a sub line that says what is MISSING. Blocked but
// still focusable (aria-disabled), so a press can take the organiser to the
// missing field instead of doing nothing.
export function SetupPrimaryButton({ label, sub, state, onClick }: {
  label: string;
  sub: string | null;
  state: 'ready' | 'blocked' | 'saving';
  onClick: () => void;
}) {
  const ready = state === 'ready';
  const saving = state === 'saving';
  const blocked = state === 'blocked';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-disabled={!ready || undefined}
      aria-busy={saving || undefined}
      disabled={saving}
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden px-5 text-center transition-[transform,box-shadow,background-color] duration-150 focus:outline-none focus-visible:shadow-[0_0_0_3px_#FAF8F3,0_0_0_5px_#1B3828] ${ready ? 'hover:brightness-125 active:scale-[0.96]' : ''}`}
      style={{
        minHeight: 52, borderRadius: 15,
        backgroundColor: blocked ? 'rgba(27,56,40,0.06)' : C.forest,
        boxShadow: blocked
          ? 'inset 0 0 0 1.5px rgba(27,56,40,0.14)'
          : 'inset 0 1px 0 rgba(255,255,255,0.16), 0 1px 2px rgba(16,34,24,0.4)',
        cursor: blocked ? 'not-allowed' : saving ? 'progress' : 'pointer',
      }}
    >
      <span className="relative flex max-w-full items-center justify-center gap-2 py-2">
        {saving && <Loader2 size={16} strokeWidth={2.6} className="shrink-0 animate-spin" style={{ color: '#FFFFFF' }} aria-hidden />}
        {blocked && <Lock size={14} strokeWidth={2.4} className="shrink-0" style={{ color: C.muted }} aria-hidden />}
        <span className="flex min-w-0 flex-col items-center">
          <span className="max-w-full [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 16.5, fontWeight: 700, lineHeight: 1.2, color: blocked ? C.forest : '#FFFFFF' }}>
            {label}
          </span>
          {sub && (
            <span className="max-w-full [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 12, fontWeight: 600, lineHeight: 1.3, marginTop: 1, color: blocked ? C.inkSoft : 'rgba(255,255,255,0.78)' }}>
              {sub}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}

/** The quiet companion to SetupPrimaryButton (Cancel). */
export function SetupGhostButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <CrispButton tone="line" size={52} onClick={onClick}>
      {label}
    </CrispButton>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// THE SHARED COMMITTEE SET-UP SURFACE
// ═════════════════════════════════════════════════════════════════════════════
// (23 Sep 2026, owner: "In the actual initial conference set-up flow, literally
// add the exact same committee set-up. It should always match.")
//
// ONE implementation of the set-up body, used by BOTH:
//   • CommitteeEditorModal — /manage/[slug]/committees, writes straight to the
//     database;
//   • the creation wizard's step 7 — /conferences/new, which has no conference
//     row yet and collects drafts that `handleCreate` writes after the review
//     screen.
//
// The two callers differ ONLY in the shell around it (a modal with a docked
// rail vs an inline panel in the wizard) and in what they do with the answer.
// Everything an organiser sees and touches is here, so the two can never drift.
//
// WHAT IS DELIBERATELY *NOT* IN HERE: chair assignment. `ChairsDock` needs a
// committee id to seat or invite anyone against, and in the wizard the
// committee does not exist yet, so it stays in the editor's rail and the wizard
// step keeps saying chairs come later. That is unchanged from today.

/** The committee type. Governs rostering: MUN ('general-assembly') and the
 *  legacy 'specialised' roster by country slots; Crisis rosters free-text
 *  character names; Custom is the parliamentary type (free-text seats plus
 *  seat GROUPS with their own crests).
 *
 *  'specialised' is no longer offered (owner, 12 Oct 2026: merged into
 *  Custom). Rows already stored with it are never rewritten: they keep their
 *  stored type and their country roster, and are LABELLED Custom everywhere. */
export type CommitteeType = 'general-assembly' | 'specialised' | 'crisis' | 'custom' | 'press';

export const COMMITTEE_TYPE_LABEL: Record<string, string> = {
  'general-assembly': 'MUN',
  specialised: 'Custom',
  crisis: 'Crisis',
  custom: 'Custom',
  press: 'Press',
};

/** Declared in the order the editor's type picker offers them, rather than read
 *  off COMMITTEE_TYPE_LABEL's key order, so nothing can silently reshuffle. */
export const COMMITTEE_TYPES: CommitteeType[] = ['general-assembly', 'crisis', 'custom', 'press'];

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Everything the set-up surface collects. The editor keeps these as its own
 *  useStates and assembles this view of them; the wizard stores one per draft
 *  committee. Every field maps onto a `conference_committees` column or onto
 *  `committee_country_slots`. */
export type DelegationSize = 1 | 2 | 3;

/** The delegates per seat a draft means, reading drafts saved before triple
 *  delegations (they carry `doubleDelegation: true`, meaning 2). */
export function draftDelegationSize(d: { delegationSize?: number | null; doubleDelegation?: boolean | null }): DelegationSize {
  const n = d.delegationSize;
  if (n === 1 || n === 2 || n === 3) return n;
  return d.doubleDelegation ? 2 : 1;
}

export interface CommitteeSetupDraft {
  name: string;
  /** `conference_committees.abbreviation`. '' means "none": saved as NULL, and
   *  every reader derives the suggestion again. */
  abbreviation: string;
  topics: string[];
  difficulty: string;
  roster: RosterEntry[];
  /** `conference_committees.groups`, custom (parliamentary) committees only. */
  groups: SlotGroup[];
  /** `delegation_size`: delegates per seat, 1, 2 or 3. */
  delegationSize: DelegationSize;
  /** LEGACY: drafts saved before triple delegations carry this boolean (true =
   *  2). Never written any more; read only through `draftDelegationSize`. */
  doubleDelegation?: boolean;
  /** The organiser's OWN emblem, or null. Never the derived one — see
   *  `effectiveEmblem`. */
  logoUrl: string | null;
  /** True once they picked, uploaded or kept an emblem of their own. False puts
   *  the emblem back under `matchPresetEmblem`. */
  emblemManuallySet: boolean;
  /** A selected preset can force the roster path (ICC/ICJ/Crisis/HoC/Senate/
   *  Press roster free-text seats even under a non-crisis type). Null → the
   *  committee type's own default. */
  presetRosterMode: 'country' | 'character' | null;
  /** `conference_committees.working_language`: a display name. New drafts start
   *  on English (the column default); null still means "not set". Optional:
   *  the picker shows only where the caller passes `showLanguage`. */
  workingLanguage?: string | null;
}

/** THE emblem a committee ships with, DERIVED, never stored in two places:
 *  the organiser's own choice when they made one, otherwise whatever the name
 *  and acronym resolve to. Both callers write exactly this to `logo_url`.
 *
 *  It is a pure derivation on purpose. It used to be an effect in the editor
 *  that wrote `logoUrl` on every name keystroke, which is a cascading-render
 *  setState-in-effect and could disagree with what was about to be saved. */
export function effectiveEmblem(draft: CommitteeSetupDraft): string | null {
  return draft.emblemManuallySet ? draft.logoUrl : matchPresetEmblem(draft.name, draft.abbreviation);
}

/** Which roster a draft is building: countries, or free-text characters/members. */
export function rosterModeOf(draft: CommitteeSetupDraft, type: CommitteeType): 'country' | 'character' {
  return draft.presetRosterMode ?? ((type === 'crisis' || type === 'custom' || type === 'press') ? 'character' : 'country');
}

/** What one row of the roster is called in copy. */
export function seatNounsOf(type: CommitteeType, isCharacterRoster: boolean): { noun: string; plural: string } {
  if (type === 'custom') return { noun: 'member', plural: 'members' };
  // Press seats are outlets ("BBC") or journalists' names.
  if (type === 'press') return { noun: 'outlet', plural: 'outlets' };
  return isCharacterRoster ? { noun: 'character', plural: 'characters' } : { noun: 'country', plural: 'countries' };
}

export function committeeTypeAccent(type: CommitteeType): string {
  return type === 'crisis' ? '#8B2020' : (type === 'custom' || type === 'specialised') ? '#7A5416' : type === 'press' ? '#2F6076' : '#1B3828';
}

/** Exactly what the chair masthead and every conference card will show for this
 *  draft (the AGENTS.md UI RULE: acronym big, full name small beneath), plus the
 *  emblem and the acronym suggestion behind the SHORT NAME chip. ONE derivation,
 *  so the editor, the wizard and the saved row cannot disagree. */
export function committeeSetupPreview(draft: CommitteeSetupDraft) {
  const trimmedName = draft.name.trim();
  // The AUTOMATIC answer only: `deriveCommitteeAcronym` is called WITHOUT the
  // abbreviation on purpose, because passing it would just hand back what the
  // organiser already typed and the chip would have nothing to suggest.
  const suggestion = deriveCommitteeAcronym(trimmedName);
  const acronym = draft.abbreviation.trim() || suggestion;
  const primary = trimmedName ? committeeDisplayName(trimmedName, acronym) : '';
  return {
    trimmedName,
    suggestion,
    acronym,
    primary,
    secondary: primary && primary !== trimmedName ? trimmedName : null,
    emblem: effectiveEmblem(draft),
  };
}

// ── The set-up fields: step 1 (Committee) and step 2 (the seats) ─────────────
// ── Delegates per seat ───────────────────────────────────────────────────────
// (23 Sep 2026, owner: "I don't like the single/double delegation slider".) A
// stepper that states the answer as a number and a plain sentence: "[−] 2 [+]
// delegates per country". It stores exactly what it always did: the draft's
// `delegationSize`, written as delegation_size 1, 2 or 3 (triple delegations,
// 3 Dec 2026; the database never accepts more).
export function DelegationSizeStepper({ value, onChange, noun }: {
  value: DelegationSize;
  onChange: (next: DelegationSize) => void;
  /** "country", "character", "member". */
  noun: string;
}) {
  const btn = (dir: -1 | 1) => {
    const next = (value + dir) as DelegationSize;
    const can = next === 1 || next === 2 || next === 3;
    const Icon = dir < 0 ? Minus : Plus;
    return (
      <button
        type="button"
        onClick={() => { if (can) onChange(next); }}
        disabled={!can}
        aria-label={dir < 0 ? 'Fewer delegates per place' : 'More delegates per place'}
        title={
          next === 1 ? `Single delegation: one delegate per ${noun}`
            : next === 2 ? `Double delegation: two delegates share each ${noun}`
            : next === 3 ? `Triple delegation: three delegates share each ${noun}`
            : undefined
        }
        className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-white transition-[background-color,color,transform,opacity] duration-150 enabled:hover:bg-[#1B3828] enabled:hover:text-[#EED98A] enabled:active:scale-[0.94] disabled:opacity-35 focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
        style={{ color: C.forest, boxShadow: '0 1px 2px rgba(27,56,40,0.14), inset 0 0 0 1px rgba(27,56,40,0.12)' }}
      >
        <Icon size={13} strokeWidth={2.6} />
      </button>
    );
  };
  return (
    <div role="group" aria-label="Delegates per place" className="inline-flex flex-shrink-0 items-center gap-2">
      <span className="inline-flex items-center gap-2 rounded-full p-1" style={{ backgroundColor: '#EFE9DB', boxShadow: 'inset 0 1px 2px rgba(27,56,40,0.10)' }}>
        {btn(-1)}
        <span aria-live="polite" className="tabular-nums" style={{ minWidth: 14, textAlign: 'center', fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, color: C.forest }}>
          {value}
        </span>
        {btn(1)}
      </span>
      <span title={`${value} ${value === 1 ? 'delegate' : 'delegates'} per ${noun}`} style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: C.inkSoft, whiteSpace: 'nowrap' }}>
        per {noun}
      </span>
    </div>
  );
}

// ── The working language ─────────────────────────────────────────────────────
// (23 Sep 2026, owner: "Language selection by default should be English; use
// flags for it as well.") A listbox, not a native select, because an <option>
// cannot draw a flag: each listed language wears its round flag (CircleFlag,
// `committeeLanguageFlag`), "Other" the Languages glyph and a free-text field.
// The list renders through Portal at fixed coordinates, flipped above near the
// bottom, so the editor's overflow can never clip it (UI RULES).
function LanguageArt({ name, size }: { name: string | null; size: number }) {
  const code = committeeLanguageFlag(name);
  if (code) return <CircleFlag code={code} size={size} decorative />;
  return (
    <span className="flex flex-shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, backgroundColor: 'rgba(27,56,40,0.08)', color: C.forest }}>
      <Languages size={Math.round(size * 0.58)} strokeWidth={2.1} aria-hidden />
    </span>
  );
}

export function CommitteeLanguagePicker({ value, onChange, id, compact = false }: {
  value: string | null;
  onChange: (next: string | null) => void;
  id?: string;
  /** The committee editor's header: a 36px button, the "Other" field wraps below. */
  compact?: boolean;
}) {
  const listed = isListedCommitteeLanguage(value);
  const [otherOpen, setOtherOpen] = useState<boolean>(!!value && !listed);
  const showOther = otherOpen || (!!value && !listed);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const options: { key: string; label: string }[] = [
    ...COMMITTEE_LANGUAGES.map((l) => ({ key: l, label: l })),
    { key: '__other', label: 'Other…' },
  ];
  const current = showOther
    ? options.length - 1
    : Math.max(0, COMMITTEE_LANGUAGES.findIndex((l) => l.toLowerCase() === (value ?? '').trim().toLowerCase()));

  const place = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vb = viewBox();
    const want = Math.min(320, options.length * 38 + 12);
    const below = vb.bottom - r.bottom - 8;
    const above = r.top - vb.top - 8;
    const up = below < Math.min(want, 220) && above > below;
    const maxH = Math.max(120, Math.min(want, up ? above : below));
    const width = Math.max(r.width, 200);
    const left = Math.min(Math.max(vb.left + 8, r.left), vb.right - width - 8);
    setPos({ left, width, maxH, top: up ? r.top - 6 - maxH : r.bottom + 6 });
  }, [options.length]);
  useReposition(open, place);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setOpen(false);
    };
    // Escape folds the list only. The editor's own Escape (useModalEscape) is a
    // DOCUMENT capture listener, so this one sits on WINDOW capture, earlier.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btnRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function openList() {
    place();
    setActive(current);
    setOpen(true);
  }
  function choose(i: number) {
    const o = options[i];
    setOpen(false);
    btnRef.current?.focus();
    if (o.key === '__other') { setOtherOpen(true); onChange(listed ? null : value); return; }
    setOtherOpen(false);
    onChange(o.key);
  }

  const shownName = showOther ? (value || 'Other') : (value || DEFAULT_COMMITTEE_LANGUAGE);
  return (
    <div className={`flex min-w-0 items-center gap-2 ${compact ? 'flex-wrap' : ''}`}>
      <button
        ref={btnRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (!open) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openList(); }
            return;
          }
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
          else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1); }
          else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
          else if (e.key === 'Tab') setOpen(false);
        }}
        className={`inline-flex ${compact ? 'h-9 rounded-[12px] ps-1 pe-2' : 'h-11 rounded-[14px] ps-1.5 pe-2.5'} min-w-0 flex-shrink-0 items-center gap-2 bg-white/80 transition-[box-shadow] duration-150 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_#1B3828,0_0_0_4px_rgba(27,56,40,0.08)]`}
        style={{ boxShadow: open ? 'inset 0 0 0 2px #1B3828' : 'inset 0 0 0 1px rgba(27,56,40,0.16)', cursor: 'pointer' }}
        title={`Working language: ${shownName}`}
      >
        <LanguageArt name={showOther ? null : shownName} size={compact ? 26 : 30} />
        <span className="min-w-0 truncate" style={{ fontFamily: OUTFIT, fontSize: compact ? 13.5 : 14.5, fontWeight: 700, color: C.forest }}>
          {showOther ? 'Other' : shownName}
        </span>
        <ChevronDown aria-hidden size={15} strokeWidth={2.4} className="ms-auto flex-shrink-0" style={{ color: C.inkSoft, transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 150ms' }} />
      </button>
      {showOther && (
        <input
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value.slice(0, COMMITTEE_LANGUAGE_MAX) || null)}
          onBlur={(e) => onChange(normaliseCommitteeLanguage(e.target.value))}
          maxLength={COMMITTEE_LANGUAGE_MAX}
          placeholder="Which language?"
          aria-label="Working language"
          className={SETUP_INPUT_CLS}
          style={{ flex: 1, minWidth: compact ? 140 : 0 }}
        />
      )}
      {open && pos && (
        <Portal>
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label="Working language"
            aria-activedescendant={`${listId}-${active}`}
            className="overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:thin]"
            style={{
              position: 'fixed', zIndex: 10000, left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxH,
              backgroundColor: C.surface, borderRadius: 14,
              boxShadow: '0 12px 34px rgba(27,56,40,0.18), 0 2px 8px rgba(27,56,40,0.08), inset 0 0 0 1px rgba(27,56,40,0.10)',
              fontFamily: OUTFIT,
            }}
          >
            {options.map((o, i) => {
              const selected = i === current;
              return (
                <div
                  key={o.key}
                  id={`${listId}-${i}`}
                  data-idx={i}
                  role="option"
                  aria-selected={selected}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                  className="flex cursor-pointer items-center gap-2.5 rounded-[10px] px-2 py-1.5"
                  style={{ backgroundColor: i === active ? 'rgba(27,56,40,0.07)' : undefined }}
                >
                  <LanguageArt name={o.key === '__other' ? null : o.key} size={24} />
                  <span className="min-w-0 flex-1 truncate" style={{ fontSize: 14, fontWeight: selected ? 800 : 600, color: selected ? C.forest : C.ink }}>{o.label}</span>
                  {selected && <Check size={15} strokeWidth={2.6} style={{ color: C.forest }} aria-hidden />}
                </div>
              );
            })}
          </div>
        </Portal>
      )}
    </div>
  );
}

// ── Difficulty + language, compact (the committee editor's header) ───────────
// (23 Sep 2026, owner: "add the language and difficulty at the top to save
// space".) The same two answers CommitteeSetupFields collects, drawn small
// enough to sit beside the live identity: the four MUN-level insignia as 34px
// discs (the word is the tooltip and the accessible name; the chosen level is
// written beside the label), then the language picker at 36px. Writes exactly
// what the full rows write: `difficulty` and `workingLanguage`.
export function CommitteeMetaControls({ draft, onChange, idPrefix }: {
  draft: CommitteeSetupDraft;
  onChange: (patch: Partial<CommitteeSetupDraft>) => void;
  idPrefix: string;
}) {
  const current = DIFFICULTIES.find((d) => d === draft.difficulty);
  const label = current ? current.charAt(0).toUpperCase() + current.slice(1) : null;
  return (
    <div className="flex flex-wrap items-start gap-x-6 gap-y-2.5">
      <div>
        <SetupLabel aside={label ?? undefined}>Difficulty</SetupLabel>
        <div role="group" aria-label="Difficulty" className="flex gap-1.5">
          {DIFFICULTIES.map((lvl) => {
            const active = draft.difficulty === lvl;
            const accent = LEVEL_ACCENT[lvl] ?? C.muted;
            const lbl = lvl.charAt(0).toUpperCase() + lvl.slice(1);
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onChange({ difficulty: lvl })}
                aria-pressed={active}
                aria-label={lbl}
                title={lbl}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
                style={{
                  background: active ? `linear-gradient(150deg, ${accent}2E, ${accent}18)` : 'rgba(255,255,255,0.6)',
                  boxShadow: active ? `inset 0 0 0 1.5px ${accent}` : 'inset 0 0 0 1px rgba(27,56,40,0.14)',
                  cursor: 'pointer',
                }}
              >
                <LevelInsignia level={lvl} size={16} />
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <SetupLabel htmlFor={`${idPrefix}-language`}>Language</SetupLabel>
        <CommitteeLanguagePicker
          id={`${idPrefix}-language`}
          compact
          value={draft.workingLanguage ?? null}
          onChange={(v) => onChange({ workingLanguage: v })}
        />
      </div>
    </div>
  );
}

// ── "Change emblem", under the emblem itself ────────────────────────────────
// (24 Sep 2026, owner: "the change emblem should be right below the emblem itself,
// saving a lot of space".) A small pill under the header medallion; pressing it opens
// a panel through Portal (never clipped by the editor's scroller) with the same three
// choices the folded row had: Choose a preset (the EmblemPicker swatches), Upload your
// own, Automatic. Same writes as before.
export function EmblemChangeButton({ value, onPick, onUpload, onReset, uploading, canReset, tone, monogramText }: {
  value: string | null;
  onPick: (logo: string) => void;
  onUpload?: () => void;
  onReset: () => void;
  uploading: boolean;
  canReset: boolean;
  tone: MedallionTone;
  monogramText: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const place = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const vb = viewBox();
    const width = Math.min(360, vb.right - vb.left - 16);
    const left = Math.min(Math.max(vb.left + 8, r.left + r.width / 2 - 28), vb.right - width - 8);
    setPos({ left, width, top: r.bottom + 6 });
  }, []);
  useReposition(open, place);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    // Escape folds the panel only (the editor's own Escape is a document capture listener).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btnRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const choice = 'inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 transition-[background-color,transform] duration-150 hover:bg-[#1B3828]/[0.06] active:scale-[0.97] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]';
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => { if (open) setOpen(false); else { place(); setOpen(true); } }}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={uploading ? 'Uploading the emblem' : 'Change emblem'}
        title="Change emblem"
        className="relative flex flex-shrink-0 rounded-full transition-transform duration-150 active:scale-[0.96] focus:outline-none focus-visible:shadow-[0_0_0_2px_#FFFFFF,0_0_0_4px_#1B3828]"
        style={{ width: 52, height: 52 }}
      >
        {value ? (
          <span className="flex h-full w-full items-center justify-center rounded-full bg-white" style={{ boxShadow: '0 1px 2px rgba(60,44,20,0.12), 0 6px 14px -4px rgba(60,44,20,0.28), inset 0 0 0 1px rgba(0,0,0,0.06)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={value} src={value} alt="" draggable={false} decoding="async" className="block h-full w-full object-contain" style={{ padding: '13%' }} />
          </span>
        ) : (
          <MonogramMedallion text={monogramText} tone={tone} size={52} />
        )}
        <span aria-hidden className="absolute -bottom-1 -right-1 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white" style={{ color: C.forest, boxShadow: '0 1px 3px rgba(60,44,20,0.35)' }}>
          {uploading ? <Loader2 size={12} strokeWidth={2.6} className="animate-spin" /> : <ImagePlus size={12} strokeWidth={2.4} />}
        </span>
      </button>
      {open && pos && (
        <Portal>
          <div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label="Change emblem"
            className="fixed rounded-[16px] p-3"
            style={{ left: pos.left, top: pos.top, width: pos.width, zIndex: 1300, backgroundColor: C.surface, boxShadow: SHADOW.card + ', inset 0 0 0 1px rgba(27,56,40,0.10)' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              {onUpload && (
                <button
                  type="button"
                  onClick={() => { if (!uploading) { setOpen(false); onUpload(); } }}
                  disabled={uploading}
                  className={choice}
                  style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 800, color: C.forest, boxShadow: 'inset 0 0 0 1px rgba(27,56,40,0.18)' }}
                >
                  <ImagePlus size={13} strokeWidth={2.3} aria-hidden />
                  Upload your own
                </button>
              )}
              {canReset && (
                <button
                  type="button"
                  onClick={() => { onReset(); setOpen(false); }}
                  title="Go back to the emblem Gavelling picks from the committee name"
                  className={choice}
                  style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: C.inkSoft }}
                >
                  <RotateCcw size={13} strokeWidth={2.3} aria-hidden />
                  Automatic
                </button>
              )}
            </div>
            <p className="mb-1.5 mt-3 flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 12.5, fontWeight: 700, color: C.inkSoft }}>
              <Landmark size={12} strokeWidth={2.3} aria-hidden />
              Presets
            </p>
            <EmblemPicker
              value={value}
              onPick={(logo) => { onPick(logo); setOpen(false); }}
              onReset={() => { onReset(); setOpen(false); }}
              uploading={uploading}
              canReset={canReset}
              tone={tone}
              monogramText={monogramText}
            />
          </div>
        </Portal>
      )}
    </>
  );
}

export function CommitteeSetupFields({ draft, onChange, committeeType, isEdit = false, nameInputId }: {
  draft: CommitteeSetupDraft;
  /** A PARTIAL patch, so a caller holding separate useStates can fan it out. */
  onChange: (patch: Partial<CommitteeSetupDraft>) => void;
  committeeType: CommitteeType;
  /** Editing a committee that already exists: a preset pick must not replace
   *  a roster somebody has already allocated against. */
  isEdit?: boolean;
  nameInputId: string;
}) {
  const [topicInput, setTopicInput] = useState('');
  const [topicError, setTopicError] = useState('');
  // The box is there for the first topic; after that a small link brings it back.
  const [moreTopics, setMoreTopics] = useState(false);
  const isCustom = committeeType === 'custom';
  const isPress = committeeType === 'press';
  const isMun = !isCustom && !isPress && committeeType !== 'crisis';
  const { suggestion } = committeeSetupPreview(draft);

  // The parties the NAME brought in ("Lok Sabha" picks its own parties, Peter, 30 Dec 2026), so
  // another name can take them away again. Never touched: groups somebody added or filled.
  const fromName = useRef<{ key: string; ids: string[] } | null>(null);
  function nameParliament(name: string): Partial<CommitteeSetupDraft> {
    if (!isCustom) return { name };
    const match = parliamentForName(name);
    if (match?.key === fromName.current?.key) return { name };
    const used = new Set(draft.roster.map((r) => r.groupId));
    const mine = new Set(fromName.current?.ids.filter((id) => !used.has(id)) ?? []);
    const kept = draft.groups.filter((g) => !mine.has(g.id));
    if (!match || kept.length > 0) {
      fromName.current = null;
      return kept.length === draft.groups.length ? { name } : { name, groups: kept };
    }
    const groups = addPresetGroups(kept, match);
    fromName.current = { key: match.key, ids: groups.map((g) => g.id) };
    return { name, groups };
  }

  // Leaving the box adds what is in it, so a typed topic is never lost by pressing Save.
  function addTopic() {
    const t = topicInput.trim();
    if (!t || draft.topics.length >= 3) return;
    if (draft.topics.includes(t)) { setTopicError('That topic is already on the list.'); return; }
    onChange({ topics: [...draft.topics, t] });
    setTopicInput('');
    setTopicError('');
    setMoreTopics(false);
  }

  const nameField = isMun ? (
    <ConferenceCommitteeNameInput
      id={nameInputId}
      className={SETUP_INPUT_CLS}
      value={draft.name}
      placeholder="Human Rights Council"
      onChange={(v) => onChange({ name: v })}
      onPresetSelect={(p) => {
        // Store the CANONICAL FULL NAME, always: the acronym goes in its own column and the
        // display layer collapses the two (committeeDisplayName). Storing the collapsed label
        // is why production has rows whose name and abbreviation are both "DISEC".
        onChange({
          name: p.name,
          abbreviation: p.acronym,
          presetRosterMode: p.rosterMode ?? 'country',
          ...(isEdit ? {} : { roster: p.members.map((m) => entry(m)) }),
        });
      }}
    />
  ) : isCustom ? (
    <ConferenceCommitteeNameInput
      id={nameInputId}
      className={SETUP_INPUT_CLS}
      value={draft.name}
      placeholder="Lok Sabha"
      onChange={(v) => onChange(nameParliament(v))}
      onParliamentSelect={(p) => {
        const patch = nameParliament(p.label);
        onChange({ ...patch, groups: addPresetGroups(patch.groups ?? draft.groups, p) });
      }}
    />
  ) : (
    <input
      id={nameInputId}
      value={draft.name}
      onChange={(e) => onChange({ name: e.target.value })}
      placeholder={isPress ? 'International Press Corps' : 'Cuban Missile Crisis, 1962'}
      className={SETUP_INPUT_CLS}
    />
  );

  return (
    <div className="gv-ced-fields flex flex-col gap-3">
      <div className="grid grid-cols-[minmax(0,1fr)_104px] gap-2.5 sm:grid-cols-[minmax(0,1fr)_140px]">
        <div className="min-w-0">
          <SetupLabel htmlFor={nameInputId}>Name</SetupLabel>
          {nameField}
        </div>
        <div className="min-w-0">
          <SetupLabel htmlFor={`${nameInputId}-short`} hint={`Shown wherever the full name is too long. Leave it empty to use ours${suggestion ? `, ${suggestion}` : ''}.`}>Short name</SetupLabel>
          <input
            id={`${nameInputId}-short`}
            type="text"
            value={draft.abbreviation}
            maxLength={16}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => onChange({ abbreviation: e.target.value.replace(/\s{2,}/g, ' ').trimStart() })}
            placeholder={suggestion || 'Optional'}
            className={SETUP_INPUT_CLS}
          />
        </div>
      </div>

      <div>
        <SetupLabel htmlFor={`${nameInputId}-topic`} aside={draft.topics.length > 0 ? `${draft.topics.length} of 3` : 'up to 3'}>Topics</SetupLabel>
        {draft.topics.length > 0 && (
          <ol className="m-0 mb-1.5 flex list-none flex-col gap-1 p-0">
            {draft.topics.map((t, i) => (
              <li key={t} className="flex items-start gap-2 rounded-[12px] py-1 pe-1 ps-3" style={{ backgroundColor: 'rgba(27,56,40,0.06)', fontFamily: OUTFIT, fontSize: 14, lineHeight: '24px', color: C.ink }}>
                <b aria-hidden className="flex-shrink-0 tabular-nums" style={{ fontWeight: 800, color: C.goldDeep }}>{i + 1}</b>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{t}</span>
                <button
                  type="button"
                  onClick={() => onChange({ topics: draft.topics.filter((_, j) => j !== i) })}
                  aria-label={`Remove topic ${i + 1}`}
                  title="Remove this topic"
                  className="flex h-6 w-8 flex-shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:text-[#8B2020] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
                  style={{ color: C.inkSoft }}
                >
                  <X size={14} strokeWidth={2.4} />
                </button>
              </li>
            ))}
          </ol>
        )}
        {draft.topics.length > 0 && draft.topics.length < 3 && !moreTopics && (
          <button
            type="button"
            onClick={() => setMoreTopics(true)}
            className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1.5 hover:underline focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]"
            style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, color: C.forest }}
          >
            <Plus size={14} strokeWidth={2.6} aria-hidden />Add another topic
          </button>
        )}
        {draft.topics.length < 3 && (draft.topics.length === 0 || moreTopics) && (
          <div className="flex h-11 items-center rounded-[14px] bg-white/80 ps-3.5 pe-1.5 shadow-[inset_0_0_0_1px_rgba(27,56,40,0.16)] transition-[box-shadow] duration-150 focus-within:shadow-[inset_0_0_0_2px_#1B3828]">
            <input
              id={`${nameInputId}-topic`}
              type="text"
              enterKeyHint="done"
              value={topicInput}
              autoFocus={moreTopics}
              onChange={(e) => { setTopicInput(e.target.value); if (topicError) setTopicError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTopic(); } }}
              onBlur={addTopic}
              placeholder={draft.topics.length > 0 ? 'Another topic' : 'What will they debate?'}
              className="min-w-0 flex-1 bg-transparent text-base text-[#1C1410] placeholder-[#8A7C6B] focus:outline-none sm:text-[15px]"
              style={{ fontFamily: OUTFIT }}
            />
            {topicInput.trim() && <CrispButton tone="forest" size={34} onClick={addTopic}>Add</CrispButton>}
          </div>
        )}
        {topicError && <p role="alert" style={{ margin: '6px 0 0', color: C.danger, fontFamily: OUTFIT, fontSize: 13 }}>{topicError}</p>}
      </div>

      <CommitteeMetaControls draft={draft} onChange={onChange} idPrefix={nameInputId} />
    </div>
  );
}

// ── The people: who is in the room ───────────────────────────────────────────
// Two halves, placed by the committee editor (owner, 23 Sep 2026: "the ENTIRE right side should
// just be the countries already added"): `CommitteeAddSeats` is the one box and the bundles,
// `CommitteeSeatsList` is only who was added, and always has room of its own.

export function seatsTitleOf(type: CommitteeType, isCharacterRoster: boolean): string {
  return type === 'custom' ? 'Members' : type === 'press' ? 'Outlets' : isCharacterRoster ? 'Characters' : 'Countries';
}

export function CommitteeAddSeats({ draft, onChange, committeeType }: {
  draft: CommitteeSetupDraft;
  onChange: (patch: Partial<CommitteeSetupDraft>) => void;
  committeeType: CommitteeType;
}) {
  const isCustom = committeeType === 'custom';
  const mode = rosterModeOf(draft, committeeType);
  const isCharacter = mode === 'character';
  const title = seatsTitleOf(committeeType, isCharacter);
  return (
    <section aria-labelledby="ced-add-seats">
      <SetupHeading
        id="ced-add-seats"
        title={`Add ${title.toLowerCase()}`}
        hint={isCharacter
          ? 'Press Enter after each name. To add many at once, paste your list here with one name on each line.'
          : 'Press Enter after each country. To add many at once, paste your list here.'}
      />
      <ConferenceRosterPicker
        mode={mode}
        value={draft.roster}
        onChange={(roster) => onChange({ roster })}
        parliament={isCustom}
        bundles={isCustom ? <ParliamentChips groups={draft.groups} onPick={(p: ParliamentPreset) => onChange({ groups: addPresetGroups(draft.groups, p) })} /> : undefined}
      />
    </section>
  );
}

export function CommitteeSeatsList({ draft, onChange, committeeType, onUploadFlag, className }: {
  draft: CommitteeSetupDraft;
  onChange: (patch: Partial<CommitteeSetupDraft>) => void;
  committeeType: CommitteeType;
  onUploadFlag?: (file: File, kind: 'seat' | 'group') => Promise<string | null>;
  className?: string;
}) {
  const isCustom = committeeType === 'custom';
  const mode = rosterModeOf(draft, committeeType);
  const { noun } = seatNounsOf(committeeType, mode === 'character');
  return (
    <section aria-label={`${seatsTitleOf(committeeType, mode === 'character')} added`} className={`flex min-h-0 flex-col ${className ?? ''}`}>
      <ConferenceRosterSelected
        mode={mode}
        value={draft.roster}
        onChange={(roster) => onChange({ roster })}
        committeeType={committeeType}
        groups={draft.groups}
        onGroupsChange={isCustom ? (groups) => onChange({ groups }) : undefined}
        onUploadLogo={onUploadFlag}
        variant="panel"
        headerAside={
          <DelegationSizeStepper
            value={draftDelegationSize(draft)}
            onChange={(n) => onChange({ delegationSize: n, doubleDelegation: undefined })}
            noun={noun}
          />
        }
        className="min-h-0 flex-1"
      />
    </section>
  );
}

// ── What a seat actually draws ───────────────────────────────────────────────
// Its own crest, else its group's crest, else nothing (the session falls back to
// the country flag on its own).
//
// ART IS RESOLVED AT WRITE TIME and copied onto `delegates.logo_url`. It cannot
// be resolved when the session renders: the session client is anonymous, and
// committee_country_slots / conference_committees.groups are not readable by it
// for a private conference, so a seat that inherits its party's crest would
// render nothing on the floor. Whoever holds both does the resolving and stores
// the answer — the committee editor on save, and the creation wizard when it
// writes its slots.
//
// `gs` is passed in rather than read from a draft so the same rule can be run
// against the BASELINE groups to work out what a seat used to show.
export function resolveSeatArt(
  r: { name: string; logoUrl?: string | null; groupId?: string | null },
  gs: SlotGroup[],
  isCustom: boolean,
): string | null {
  const groupId = isCustom && r.groupId && gs.some((g) => g.id === r.groupId) ? r.groupId : null;
  const art = effectiveSlotArt(
    {
      country_code: getCountryByName(r.name)?.code ?? r.name,
      logo_url: r.logoUrl ?? null,
      group_id: groupId,
    },
    gs,
  );
  return art.kind === 'logo' ? art.url : null;
}
