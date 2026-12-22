'use client';
// Gavelling Crisis: the character pop-up. Opened from the Characters page, the backroom and Command.
// Round 2 (owner, 14 Dec 2026): one big picture at the top left, the name and role beside it, the cabinet, the status and the few facts that
// matter (who plays it, who answers for it, the guide); then the recent directives and the profile. Editors change the name and title right
// in the header and have ONE row of actions at the bottom (picture, guide, exact spot, delete, close, save). A character who is gone
// shows the greyed picture with a white icon and everything from before. Tabs: Profile, Directives (everything they wrote, newest
// first) and Performance (crisis points with the breakdown). A second step (the guide, the map, one directive) replaces the content
// with a back button; a pop-up never opens another on top of itself.
// Round 3 (owner, 14 Dec 2026): calmer and more compact. The cabinet is its logo and name at the top (the Crisis Director clicks it for a
// logo picker; there is no Cabinet dropdown), Bio and Powers are as tall as their text (never a clipped box), the recent directives are
// three small cards side by side, and the Performance tab opens with the same Impact numbers as the Statistics table.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, BookOpen, Camera, Check, ChevronDown, ChevronRight, FileText, FileDown, MapPin, Trash2, Upload, UserRound, X,
} from 'lucide-react';
import GSelect, { type GSelectOption } from '@/components/GSelect';
import Portal from '@/components/Portal';
import ProfileLink from '@/components/ProfileLink';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import {
  crisisError, deleteCharacter, forgetSharedReads, listDirectives, listMeetings, saveCharacter, saveSecret, uploadCrisisFile,
} from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { useCrisisLive } from '@/lib/crisis/live';
import {
  characterPoints, coauthorsByCharacter, loadDirectiveStatRowsWithAuthors, personCharacterIds, personPoints, readPoints, type PointsRow,
} from '@/lib/crisis/points';
import { loadPlayWindows, playedCheck, type PlayWindow } from '@/lib/crisis/performance';
import {
  KIND_LABEL, ROLE_LABEL, type Cabinet, type Character, type CharacterSecret, type CharacterStatus, type Directive, type Meeting,
} from '@/lib/crisis/types';
import { Avatar, Btn, CK, FieldLabel, Skeleton, ThemeTag, cabinetTint, fieldStyle, useScrollLock } from '../../crisisKit';
import { dirNumber, timeAgo } from '@/lib/crisis/format';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { ConfirmInline, responsibleMembers } from '../command/setupKit';
import { KIND_ICON, outcomeView } from '../directives/directiveKit';
import { NumberBadge, StaffPic } from '../directives/directiveParts';
import CharacterMapPicker, { type PickedSpot } from './CharacterMapPicker';
import CharacterPerformance from './CharacterPerformance';
import CharacterSpotSnippet from './CharacterSpotSnippet';
import SpareOffer, { isGoneStatus } from './SpareOffer';
import { STATUS_WORDS, statusColor as dirStatusColor, statusIcon } from '../delegate/directiveUi';
import { STATUS_ORDER, STATUS_WORD, StatusIcon, mayEditCharacters, statusColor } from './characterStatus';
import { delegateLabel } from './delegateName';
import { DirectiveBody } from '../directives/attachedImage';

export interface CharacterModalProps {
  characterId: string;
  onClose: () => void;
  initialTab?: 'profile' | 'directives' | 'performance';
  /** A character the viewer's core list does not carry (another cabinet), read from the world list. */
  fallback?: Character;
}

type Tab = 'profile' | 'directives' | 'performance';
type Step = { kind: 'main' } | { kind: 'guide' } | { kind: 'map' } | { kind: 'directive'; id: string };

const KEY = 'crisis-character';
const PIC = 104;
const nul = (s: string): string | null => (s.trim() ? s.trim() : null);

const FORM_KEYS = ['name', 'title', 'bio', 'powers', 'location', 'status_note', 'owner'] as const;
type CharacterForm = Record<(typeof FORM_KEYS)[number], string>;
const formOf = (c: Character): CharacterForm => ({
  name: c.name, title: c.title ?? '', bio: c.bio ?? '', powers: c.powers ?? '', location: c.location ?? '',
  status_note: c.status_note ?? '', owner: c.owner_member_id ?? '',
});

const isImage = (url: string) => /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url);
const isPdf = (url: string, name: string | null) => /\.pdf(\?|$)/i.test(url) || /\.pdf$/i.test(name ?? '');
const dateLabel = (iso: string) => timeAgo(iso);
const dateTitle = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function CharacterModal({ characterId, onClose, initialTab, fallback }: CharacterModalProps) {
  const v = useCrisis();
  const char = v.core.characters.find((c) => c.id === characterId) ?? fallback ?? null;
  if (!char) return null;
  return <ModalBody key={char.id} char={char} onClose={onClose} initialTab={initialTab} />;
}

function ModalBody({ char, onClose, initialTab }: { char: Character; onClose: () => void; initialTab?: Tab }) {
  const v = useCrisis();
  const { ref, core, settings, reloadCore } = v;
  const canEdit = mayEditCharacters(v.role, settings);
  const cab = core.cabinets.find((c) => c.id === char.cabinet_id) ?? null;
  const color = cab?.color ?? CK.muted;
  const gone = isGoneStatus(char.status);
  /** The delegates who play this character now (a spare can be given to each). */
  const players = core.members.filter((m) => m.character_id === char.id && m.role === 'delegate');
  /** Set when a status was just changed to dead, arrested or missing: the spare question is asked in place. */
  const [offerSpare, setOfferSpare] = useState(false);

  // A delegate sees only the profile of any character who is not their own: never their directives or performance.
  const restricted = (v.role === 'delegate' || v.role === 'press') && v.characterId !== char.id;
  // What a delegate may read of someone else: the Crisis Director's choice for other cabinets (names or profiles);
  // never powers, the guide or a status note. Their own cabinet shows the profile as the Cabinet page does.
  const sameCabinet = !!v.cabinetId && char.cabinet_id === v.cabinetId;
  const profileVisible = !restricted || sameCabinet || v.settings.otherCabinets === 'profiles';
  const canSeeNotes = v.staff || v.role === 'chair';
  const [tab, setTab] = useState<Tab>(restricted ? 'profile' : (initialTab ?? 'profile'));
  const [step, setStep] = useState<Step>({ kind: 'main' });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<'picture' | 'guide' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const picInput = useRef<HTMLInputElement>(null);
  const guideInput = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // The form. Saved with the Save button; the picture, guide, status and map pick save at once. `base` is what the character
  // held when a field was last in step with it: an untouched field follows a change made elsewhere, and only a field changed
  // here is written, so Save never puts a stale value back over a teammate's (or a directive reply's) edit.
  const [form, setForm] = useState(() => { const now = formOf(char); return { d: now, base: now }; });
  const latest = formOf(char);
  if (FORM_KEYS.some((k) => latest[k] !== form.base[k])) {
    const next = { ...form.d };
    for (const k of FORM_KEYS) if (form.d[k] === form.base[k]) next[k] = latest[k];
    setForm({ d: next, base: latest });
  }
  const { d, base } = form;
  const set = (k: keyof CharacterForm, val: string) => setForm((p) => ({ ...p, d: { ...p.d, [k]: val } }));
  /** Asked in place before closing over unsaved words. */
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Secret goals and staff notes (staff only).
  const [secret, setSecret] = useState<CharacterSecret | null | undefined>(v.staff ? undefined : null);
  const [goals, setGoals] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);

  // Directives and meetings, for the Directives and Performance tabs.
  const [dirs, setDirs] = useState<Directive[] | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  // Points read EVERY directive of the crisis (complete, uncapped) with who wrote it, and every joint directive's co-authors.
  const [statRows, setStatRows] = useState<PointsRow[] | null>(null);
  const [coAll, setCoAll] = useState<Map<string, Set<string>>>(new Map());
  // Who played which character, when: only that time counts for a person (null = history unreadable, count as before).
  const [windows, setWindows] = useState<PlayWindow[] | null>(null);
  const seq = useRef(0);

  const readAll = useCallback(async () => {
    if (restricted) return;
    const mine = ++seq.current;
    let client;
    try { client = await getCrisisClient(ref.conf, ref.crisis); } catch (e) { notifyErr(crisisError(e, 'Could not load the directives.'), `${KEY}-dirs`); return; }
    const [dr, mr, cr, sr, pr, wr] = await Promise.allSettled([
      listDirectives(ref),
      listMeetings(ref),
      client.from('crisis_directive_coauthors').select('directive_id, character_id'),
      v.staff ? client.from('crisis_character_secrets').select('*').eq('character_id', char.id).maybeSingle() : Promise.resolve(null),
      loadDirectiveStatRowsWithAuthors(ref),
      loadPlayWindows(ref),
    ]);
    if (mine !== seq.current) return;
    if (wr.status === 'fulfilled' && wr.value) setWindows(wr.value);
    if (dr.status === 'fulfilled') setDirs(dr.value);
    else { setDirs((p) => p ?? []); notifyErr(crisisError(dr.reason, 'Could not load the directives.'), `${KEY}-dirs`); }
    if (mr.status === 'fulfilled') setMeetings(mr.value);
    if (cr.status === 'fulfilled' && cr.value && !cr.value.error) setCoAll(coauthorsByCharacter((cr.value.data ?? []) as Array<{ directive_id: string; character_id: string }>));
    if (pr.status === 'fulfilled') setStatRows(pr.value);
    else setStatRows((p) => p ?? []);
    if (sr.status === 'fulfilled' && sr.value && !sr.value.error) setSecret((sr.value.data as CharacterSecret | null) ?? null);
    else if (v.staff) setSecret((p) => (p === undefined ? null : p));
  }, [ref, char.id, v.staff, restricted]);

  useEffect(() => {
    const t = window.setTimeout(() => { void readAll(); }, 0);
    return () => window.clearTimeout(t);
  }, [readAll]);
  useCrisisLive(ref.id, restricted ? [] : ['crisis_directives', 'crisis_directive_coauthors', 'crisis_meetings', 'crisis_character_secrets'], (changed) => {
    if (changed?.has('crisis_directive_coauthors')) forgetSharedReads(ref.id);
    void readAll();
  });

  // Escape goes back a step, then closes. A dropdown inside closes first.
  const stepRef = useRef(step);
  const closeRef = useRef(onClose);
  useScrollLock();
  useEffect(() => {
    const el = panel.current;
    const before = document.activeElement as HTMLElement | null;
    el?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[data-gsel-popover]') || e.defaultPrevented) return;
      if (stepRef.current.kind !== 'main') setStep({ kind: 'main' });
      else closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  const co = useMemo(() => coAll.get(char.id) ?? new Set<string>(), [coAll, char.id]);
  const mine = useMemo(() => {
    if (!dirs) return null;
    return dirs
      .filter((x) => x.status !== 'withdrawn' && (x.author_character_id === char.id || co.has(x.id)))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [dirs, char.id, co]);

  // Points follow the PERSON: the delegate who plays this character, over every character they played. A character nobody plays
  // (a spare, an empty seat) shows its own points.
  const player = useMemo(() => core.members.find((m) => m.role === 'delegate' && m.character_id === char.id) ?? null, [core.members, char.id]);
  const rowsForPoints = useMemo(() => statRows ?? [], [statRows]);
  const ownPoints = useMemo(
    () => characterPoints(char.id, rowsForPoints, meetings, readPoints(core.crisis.settings), co),
    [char.id, rowsForPoints, meetings, core.crisis.settings, co],
  );
  const personIds = useMemo(() => {
    if (!player) return null;
    const ids = personCharacterIds(player.id, rowsForPoints, char.id);
    for (const w of windows ?? []) if (w.memberId === player.id) ids.add(w.characterId);
    return ids;
  }, [player, rowsForPoints, char.id, windows]);
  const points = useMemo(
    () => (player && personIds ? personPoints(player.id, rowsForPoints, meetings, readPoints(core.crisis.settings), coAll, personIds, playedCheck(windows, player.id)) : ownPoints),
    [player, personIds, rowsForPoints, meetings, core.crisis.settings, coAll, ownPoints, windows],
  );
  const person = useMemo(() => {
    if (!player || !personIds) return null;
    const others = [...personIds].filter((id) => id !== char.id).map((id) => core.characters.find((c) => c.id === id)).filter((c): c is Character => !!c);
    return { memberId: player.id, name: player.display_name, others, ownPoints: ownPoints.total, rows: rowsForPoints.filter((d) => d.author_member_id === player.id), windows };
  }, [player, personIds, core.characters, char.id, ownPoints, rowsForPoints, windows]);

  // ───────── Saves ─────────

  const patch = async (row: Partial<Character>, ok: string) => {
    try {
      await saveCharacter(ref, { ...row, id: char.id });
      notifyOk(ok, KEY);
      await reloadCore();
      return true;
    } catch (e) { notifyErr(crisisError(e, 'Could not save the character.'), KEY); return false; }
  };

  const changeStatus = async (status: CharacterStatus) => {
    const ok = await patch({ status }, 'Status changed');
    // A delegate whose character is gone is asked, in this same pop-up, whether to give them a spare.
    if (ok && isGoneStatus(status) && players.length > 0) setOfferSpare(true);
    else if (ok) setOfferSpare(false);
  };

  const changePicture = async (file: File | undefined) => {
    if (!file || uploading) return;
    if (!file.type.startsWith('image/')) { notifyErr('Use a JPG, PNG, WebP or GIF image.', KEY); return; }
    setUploading('picture');
    try {
      const r = await uploadCrisisFile(ref, file);
      await patch({ picture_url: r.url }, 'Picture changed');
    } catch (e) { notifyErr(crisisError(e, 'Could not upload the picture. Try again.'), KEY); }
    finally { setUploading(null); }
  };

  const changeGuide = async (file: File | undefined) => {
    if (!file || uploading) return;
    setUploading('guide');
    try {
      const r = await uploadCrisisFile(ref, file);
      await patch({ guide_url: r.url, guide_name: r.name }, 'Guide saved');
    } catch (e) { notifyErr(crisisError(e, 'Could not upload the guide. Try again.'), KEY); }
    finally { setUploading(null); }
  };

  // The exact spot: saves the coordinates at once; the place label is filled with the country under the pin only while it is empty.
  const saveSpot = async (spot: PickedSpot) => {
    const fill = !d.location.trim() && spot.country ? spot.country : null;
    const row: Partial<Character> = { location_lng: spot.lng, location_lat: spot.lat };
    if (fill) row.location = fill;
    setBusy(true);
    const ok = await patch(row, 'Spot saved');
    setBusy(false);
    if (!ok) return;
    if (fill) set('location', fill);
    setStep({ kind: 'main' });
  };
  const clearSpot = async () => {
    setBusy(true);
    const ok = await patch({ location_lng: null, location_lat: null }, 'Spot removed');
    setBusy(false);
    if (ok) setStep({ kind: 'main' });
  };
  const hasSpot = typeof char.location_lng === 'number' && typeof char.location_lat === 'number';

  const dirty =
    FORM_KEYS.some((k) => (k !== 'owner' || v.director) && d[k].trim() !== base[k].trim())
    || (goals !== null && goals.trim() !== (secret?.goals ?? '').trim()) || (notes !== null && notes.trim() !== (secret?.staff_notes ?? '').trim());

  // The X, Close, Escape and a press outside all come here: unsaved words are never thrown away without asking.
  const leave = () => {
    if (!dirty || !canEdit) { if (!busy) onClose(); return; }
    setStep({ kind: 'main' });
    setTab('profile');
    setConfirmDelete(false);
    setConfirmLeave(true);
  };
  useEffect(() => { stepRef.current = step; closeRef.current = leave; });

  const save = async () => {
    if (busy || !dirty) return;
    const name = d.name.trim();
    if (!name) { notifyErr('Give the character a name.', KEY); return; }
    setBusy(true);
    try {
      // Only what was changed here, so two people editing different parts of one character keep both changes.
      const row: Partial<Character> = {};
      if (name !== base.name.trim()) row.name = name;
      for (const k of ['title', 'bio', 'powers', 'location', 'status_note'] as const) if (nul(d[k]) !== nul(base[k])) row[k] = nul(d[k]);
      if (v.director && d.owner !== base.owner) row.owner_member_id = d.owner || null;
      if (Object.keys(row).length) await saveCharacter(ref, { ...row, id: char.id });
      const sp: Partial<Pick<CharacterSecret, 'goals' | 'staff_notes'>> = {};
      if (goals !== null && goals.trim() !== (secret?.goals ?? '').trim()) sp.goals = nul(goals);
      if (notes !== null && notes.trim() !== (secret?.staff_notes ?? '').trim()) sp.staff_notes = nul(notes);
      if (Object.keys(sp).length) await saveSecret(ref, char.id, sp);
      setGoals(null); setNotes(null);
      notifyOk('Saved', KEY);
      await reloadCore();
      await readAll();
    } catch (e) { notifyErr(crisisError(e, 'Could not save the character.'), KEY); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await deleteCharacter(ref, char.id);
      notifyOk('Character deleted', KEY);
      await reloadCore();
      onClose();
    } catch (e) { notifyErr(crisisError(e, 'Could not delete the character.'), KEY); setBusy(false); }
  };

  // ───────── Pieces ─────────

  const iconBtn = {
    border: 0, background: CK.card, borderRadius: 10, width: 36, height: 36, cursor: 'pointer', color: CK.forest, boxShadow: CK.shadowSm,
    display: 'grid', placeItems: 'center', flexShrink: 0,
  } as const;

  const statusOptions: GSelectOption[] = STATUS_ORDER.map((s) => ({ value: s, label: STATUS_WORD[s], icon: <StatusIcon status={s} /> }));
  const ownerOptions: GSelectOption[] = [
    { value: '', label: 'Not set' },
    ...responsibleMembers(core.members).map((m) => ({ value: m.id, label: m.display_name, hint: ROLE_LABEL[m.role], icon: <StaffPic member={m} size={24} /> })),
  ];

  const openStep = step.kind === 'directive' ? mine?.find((x) => x.id === step.id) ?? null : null;
  const stepTitle = step.kind === 'guide' ? 'Character Guide' : step.kind === 'map' ? 'Pick the Exact Spot' : step.kind === 'directive' ? `Directive ${openStep ? dirNumber(openStep) : ''}` : '';

  const tabs: Array<{ value: Tab; label: string }> = [
    { value: 'profile', label: 'Profile' }, { value: 'directives', label: 'Directives' }, { value: 'performance', label: 'Performance' },
  ];

  // The few facts that matter, under the name: who plays the character, who answers for it (staff), and the guide.
  const showPlayers = !restricted || sameCabinet;
  const owner = v.staff || v.role === 'chair' ? core.members.find((m) => m.id === char.owner_member_id) ?? null : null;
  const recent = mine ? mine.slice(0, 3) : null;

  const actionBtn = {
    border: 0, background: CK.card, borderRadius: 10, width: 36, height: 36, cursor: 'pointer', color: CK.forest, boxShadow: CK.shadowSm,
    display: 'grid', placeItems: 'center', flexShrink: 0,
  } as const;

  const portrait = (
    <span style={{ position: 'relative', display: 'block', lineHeight: 0 }}>
      <Avatar name={char.name} src={char.picture_url} size={PIC} color={color} style={{ filter: gone ? 'grayscale(1)' : undefined, opacity: gone ? 0.6 : 1 }} />
      {gone && (
        <span aria-hidden style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#FFFFFF' }}>
          <span style={{ width: 56, height: 56, borderRadius: '50%', display: 'grid', placeItems: 'center', background: 'rgba(28,20,16,0.62)' }}><StatusIcon status={char.status} size={30} /></span>
        </span>
      )}
    </span>
  );

  return (
    <Portal>
      <div className="crisis-char-wrap" style={{ position: 'fixed', inset: 0, zIndex: 200, fontFamily: CK.font, display: 'grid', placeItems: 'center' }}>
        <style>{`
          .crisis-char-panel { width: min(900px, calc(100vw - 24px)); height: min(760px, calc(100dvh - 48px)); }
          @keyframes crisis-char-in { from { opacity: 0; transform: translateY(12px) scale(0.985); } to { opacity: 1; transform: none; } }
          .crisis-char-panel { animation: crisis-char-in 200ms cubic-bezier(0.22,1,0.36,1); }
          @media (prefers-reduced-motion: reduce) { .crisis-char-panel { animation: none; } }
          .crisis-char-recent { display: grid; gap: 10px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
          @media (max-width: 640px) { .crisis-char-recent { grid-template-columns: 1fr; } }
          /* A phone is too short for a fixed header and footer around a scrolling middle: there the whole profile scrolls, Save stays at the bottom. */
          @media (max-width: 560px) { .crisis-char-col.is-main { overflow-y: auto !important; } .crisis-char-col.is-main .crisis-char-body { flex: none !important; overflow: visible !important; } .crisis-char-col.is-main .crisis-char-foot { position: sticky; bottom: 0; z-index: 2; } }
          @media (max-width: 560px) { .crisis-char-headrow { flex-direction: column; align-items: flex-start !important; position: relative; } .crisis-char-close { position: absolute; top: 12px; right: 12px; width: 40px !important; height: 40px !important; } }
        `}</style>
        <div aria-hidden onMouseDown={leave} style={{ position: 'absolute', inset: 0, background: 'rgba(58,14,15,0.42)' }} />
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label={char.name}
          tabIndex={-1}
          className="crisis-char-panel focus:outline-none"
          style={{ position: 'relative', color: CK.ink }}
        >
          {canEdit && (
            <>
              <input ref={guideInput} type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="hidden" aria-label="Upload the character guide"
                onChange={(e) => { void changeGuide(e.target.files?.[0]); e.target.value = ''; }} />
              <input ref={picInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" aria-label="Choose a new picture"
                onChange={(e) => { void changePicture(e.target.files?.[0]); e.target.value = ''; }} />
            </>
          )}

          <div className={`crisis-char-col${step.kind === 'main' ? ' is-main' : ''}`} style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', borderRadius: 26, background: CK.surface, boxShadow: '0 24px 60px rgba(58,14,15,0.35)' }}>
            {/* Header: the big picture, then the name and role, the cabinet and the status, and the few facts that matter. */}
            <div className="crisis-char-headrow flex items-start" style={{ gap: 16, padding: '16px 16px 12px 18px', background: CK.card, borderBottom: `1px solid ${CK.hair}`, flex: 'none' }}>
              <div style={{ flex: 'none' }}>{portrait}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {canEdit ? (
                  <div className="flex flex-col" style={{ gap: 6 }}>
                    <input aria-label="Name" value={d.name} onChange={(e) => set('name', e.target.value)} maxLength={120} placeholder="Name"
                      style={{ ...fieldStyle, fontSize: 21, fontWeight: 800, padding: '6px 10px' }} />
                    <input aria-label="Title" value={d.title} onChange={(e) => set('title', e.target.value)} maxLength={160} placeholder="Title"
                      style={{ ...fieldStyle, fontSize: 'var(--crisis-field-size, 14px)', fontWeight: 600, padding: '5px 10px' }} />
                  </div>
                ) : (
                  <>
                    <h2 style={{ margin: 0, fontSize: 24, lineHeight: 1.2, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{char.name}</h2>
                    {char.title && <p style={{ margin: '2px 0 0', fontSize: 15, fontWeight: 600, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{char.title}</p>}
                  </>
                )}
                <div className="flex items-center flex-wrap" style={{ gap: '8px 18px', marginTop: 10 }}>
                  <CabinetChip cab={cab} cabinets={core.cabinets} editable={v.director} busy={busy} onPick={(id) => { void patch({ cabinet_id: id }, 'Cabinet changed'); }} />
                  {canEdit ? (
                    <span style={{ minWidth: 150 }}>
                      <GSelect size="sm" value={char.status} onChange={(s) => { void changeStatus(s as CharacterStatus); }} options={statusOptions} aria-label="Status" />
                    </span>
                  ) : restricted && !sameCabinet ? null : (
                    <span className="inline-flex items-center" style={{ gap: 5, fontSize: 13.5, fontWeight: 700, color: statusColor(char.status) }}>
                      <StatusIcon status={char.status} size={16} />{STATUS_WORD[char.status]}
                    </span>
                  )}
                  {char.location && profileVisible && (
                    <span className="inline-flex items-center" style={{ gap: 5, fontSize: 13.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                      <MapPin size={15} strokeWidth={1.5} aria-hidden style={{ color: CK.red, flex: 'none' }} />{char.location}
                    </span>
                  )}
                </div>
                {char.status_note && !canEdit && (!restricted || sameCabinet) && (
                  <p style={{ margin: '8px 0 0', fontSize: 13.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{char.status_note}</p>
                )}
                <div className="flex items-center flex-wrap" style={{ gap: '8px 18px', marginTop: 10 }}>
                  {showPlayers && (players.length > 0 ? players.map((m) => {
                    const who = delegateLabel(m, char);
                    return (
                      <HoverHint key={m.id} text="Plays this character">
                        <ProfileLink userId={m.user_id} name={who ?? undefined} newTab>
                          <span className="inline-flex items-center" style={{ gap: 6, fontSize: 13.5, fontWeight: 700, color: CK.forest, overflowWrap: 'anywhere' }}>
                            <Avatar name={m.display_name} src={m.picture_url} size={24} color={CK.forest2} />{who ?? 'Name not set'}
                          </span>
                        </ProfileLink>
                      </HoverHint>
                    );
                  }) : v.staff ? (
                    <span className="inline-flex items-center" style={{ gap: 6, fontSize: 13.5, color: CK.muted }}><UserRound size={15} strokeWidth={1.5} aria-hidden />Nobody plays this character</span>
                  ) : null)}
                  {owner && (
                    <HoverHint text="Answers this character's directives">
                      <span className="inline-flex items-center" style={{ gap: 6, fontSize: 13.5, fontWeight: 600, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
                        <StaffPic member={owner} size={24} />{owner.display_name}
                      </span>
                    </HoverHint>
                  )}
                  {!restricted && char.guide_url && (
                    <button
                      type="button"
                      onClick={() => setStep({ kind: 'guide' })}
                      className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.97] transition-transform"
                      style={{ gap: 6, border: 0, background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: CK.font, fontSize: 13.5, fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}
                    >
                      <BookOpen size={16} strokeWidth={1.5} aria-hidden style={{ color: CK.goldDeep }} />Guide
                    </button>
                  )}
                </div>
              </div>
              <button type="button" onClick={leave} aria-label="Close" className="crisis-char-close focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={iconBtn}>
                <X size={18} strokeWidth={1.6} />
              </button>
            </div>

            {/* Tabs, or the step bar with its back button */}
            {step.kind === 'main' ? (restricted ? null : (
              <div role="tablist" aria-label="Character" className="flex" style={{ gap: 4, padding: '6px 16px 0', background: CK.card, borderBottom: `1px solid ${CK.hair}`, flex: 'none' }}>
                {tabs.map((t) => {
                  const on = t.value === tab;
                  return (
                    <button
                      key={t.value}
                      role="tab"
                      aria-selected={on}
                      onClick={() => setTab(t.value)}
                      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                      style={{
                        border: 0, background: 'transparent', cursor: 'pointer', padding: '8px 14px', fontSize: 14, fontWeight: 700, fontFamily: CK.font,
                        color: on ? CK.red : CK.inkSoft, boxShadow: on ? `inset 0 -3px 0 ${CK.red}` : 'none',
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )) : (
              <div className="flex items-center gap-3" style={{ padding: '8px 16px', background: CK.card, borderBottom: `1px solid ${CK.hair}`, flex: 'none' }}>
                <button type="button" onClick={() => setStep({ kind: 'main' })} aria-label="Back" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={iconBtn}>
                  <ArrowLeft size={18} strokeWidth={1.6} />
                </button>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{stepTitle}</h3>
              </div>
            )}

            {/* Body */}
            <div key={step.kind === 'main' ? tab : `${step.kind}`} className="crisis-char-body" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '16px 20px 20px' }}>
              {step.kind === 'guide' && <GuideStep char={char} canEdit={canEdit} uploading={uploading === 'guide'} onReplace={() => guideInput.current?.click()} />}
              {step.kind === 'map' && <CharacterMapPicker name={char.name} picture={char.picture_url} color={cab?.color ?? null} lng={char.location_lng} lat={char.location_lat} label={d.location} busy={busy} onSave={(sp) => { void saveSpot(sp); }} onClear={() => { void clearSpot(); }} />}
              {step.kind === 'directive' && !restricted && (openStep ? <DirectiveView d={openStep} /> : <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>That directive is no longer here.</p>)}

              {step.kind === 'main' && canEdit && offerSpare && players.length > 0 && (
                <div className="flex flex-col" style={{ gap: 10, marginBottom: 14 }}>
                  {players.map((m) => (
                    <SpareOffer key={m.id} delegate={m} char={char} onDone={() => setOfferSpare(false)} onNotNow={() => setOfferSpare(false)} />
                  ))}
                </div>
              )}

              {step.kind === 'main' && tab === 'profile' && (
                <div className="flex flex-col" style={{ gap: 14 }}>
                  {/* The latest directives first: what this character has been doing. */}
                  {!restricted && (
                    <div>
                      <div className="flex items-center" style={{ gap: 8, marginBottom: 2 }}>
                        <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: CK.inkSoft }}>Recent directives</p>
                        <span className="flex-1" />
                        {mine && mine.length > 3 && (
                          <button type="button" onClick={() => setTab('directives')} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                            style={{ border: 0, background: 'transparent', cursor: 'pointer', fontFamily: CK.font, fontSize: 12.5, fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>
                            See all {mine.length}
                          </button>
                        )}
                      </div>
                      {recent === null ? (
                        <div className="crisis-char-recent" style={{ marginTop: 8 }}><Skeleton h={84} r={14} /><Skeleton h={84} r={14} /><Skeleton h={84} r={14} /></div>
                      ) : recent.length === 0 ? (
                        <p style={{ margin: '6px 0 0', fontSize: 13.5, color: CK.muted }}>{char.name} has not sent a directive yet.</p>
                      ) : (
                        <div className="crisis-char-recent" style={{ marginTop: 8 }}>
                          {recent.map((x) => <MiniDirective key={x.id} d={x} onOpen={() => setStep({ kind: 'directive', id: x.id })} />)}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>
                    {profileVisible && <TextBlock label="Bio" editable={canEdit} value={d.bio} onChange={(x) => set('bio', x)} empty="No bio yet." />}
                    {!restricted && <TextBlock label="Powers" editable={canEdit} value={d.powers} onChange={(x) => set('powers', x)} empty="No special powers." />}
                  </div>

                  {(profileVisible || canEdit) && (canEdit || hasSpot) && (
                    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', alignItems: 'start' }}>
                      {profileVisible && (canEdit || hasSpot) && (
                        <div>
                          {canEdit && <FieldLabel htmlFor="cm-location">Location</FieldLabel>}
                          {canEdit ? (
                            <input id="cm-location" value={d.location} onChange={(e) => set('location', e.target.value)} style={fieldStyle} maxLength={160} />
                          ) : null}
                          {hasSpot && (
                            <div style={{ marginTop: canEdit ? 8 : 0 }}>
                              <CharacterSpotSnippet picture={char.picture_url} lng={char.location_lng as number} lat={char.location_lat as number} />
                            </div>
                          )}
                        </div>
                      )}
                      {canEdit && (
                        <div>
                          <FieldLabel htmlFor="cm-status-note">Status note</FieldLabel>
                          <input id="cm-status-note" value={d.status_note} onChange={(e) => set('status_note', e.target.value)} style={fieldStyle} maxLength={200} />
                        </div>
                      )}
                      {v.director && (
                        <div>
                          <FieldLabel>Responsible backroomer</FieldLabel>
                          <GSelect value={d.owner} onChange={(o) => set('owner', o)} options={ownerOptions} aria-label="Responsible backroomer" />
                        </div>
                      )}
                    </div>
                  )}

                  {v.staff && (
                    <div style={{ background: CK.well, borderRadius: 16, padding: 14 }} className="flex flex-col gap-3">
                      <p style={{ margin: 0, fontSize: 12.5, fontWeight: 700, color: CK.red }}>Staff only. The delegate never sees these</p>
                      {secret === undefined ? (
                        <><Skeleton h={70} r={12} /><Skeleton h={70} r={12} /></>
                      ) : (
                        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
                          <TextBlock label="Secret goals" editable={canEdit} value={goals ?? secret?.goals ?? ''} onChange={setGoals} empty="No secret goals." />
                          <TextBlock label="Staff notes" editable={canEdit} value={notes ?? secret?.staff_notes ?? ''} onChange={setNotes} empty="No staff notes." />
                        </div>
                      )}
                    </div>
                  )}

                  {canEdit && gone && !offerSpare && players.length > 0 && (
                    <div className="flex flex-col" style={{ gap: 10 }}>
                      {players.map((m) => <SpareOffer key={m.id} delegate={m} char={char} />)}
                    </div>
                  )}
                </div>
              )}

              {step.kind === 'main' && !restricted && tab === 'directives' && (
                mine === null ? (
                  <div className="flex flex-col" style={{ gap: 8 }}><Skeleton h={58} /><Skeleton h={58} /><Skeleton h={58} /></div>
                ) : mine.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>{char.name} has not sent a directive yet.</p>
                ) : (
                  <div className="flex flex-col" style={{ gap: 8 }}>
                    {mine.map((x) => <DirectiveRow key={x.id} d={x} wrote={x.author_character_id === char.id} onOpen={() => setStep({ kind: 'directive', id: x.id })} />)}
                  </div>
                )
              )}

              {step.kind === 'main' && !restricted && tab === 'performance' && (
                <CharacterPerformance crisisRef={ref} char={char} cabinet={cab} cabinets={core.cabinets} canSeeNotes={canSeeNotes} points={points} person={person} directives={mine} meetings={meetings} loading={dirs === null || statRows === null} staff={v.staff} />
              )}
            </div>

            {/* One row of actions for editors on the Profile tab: the picture, the guide and the exact spot on the left, Delete, Close and Save on the right. */}
            {step.kind === 'main' && tab === 'profile' && canEdit && (
              <div className="crisis-char-foot flex items-center justify-between flex-wrap gap-2" style={{ padding: '10px 20px', borderTop: `1px solid ${CK.hair}`, background: CK.card, flex: 'none' }}>
                {confirmLeave && dirty ? (
                  <ConfirmInline
                    style={{ flex: '1 1 100%' }}
                    text="Your changes are not saved yet."
                    confirmLabel="Close without saving"
                    keepLabel="Keep editing"
                    onConfirm={onClose}
                    onCancel={() => setConfirmLeave(false)}
                  />
                ) : confirmDelete ? (
                  <ConfirmInline
                    style={{ flex: '1 1 100%' }}
                    text={`Delete ${char.name}? Their goals, resources and private backroom messages go with them. Anyone playing this character is left without one. This cannot be undone.`}
                    confirmLabel="Delete character"
                    busy={busy}
                    onConfirm={remove}
                    onCancel={() => setConfirmDelete(false)}
                  />
                ) : (<>
                  <div className="flex items-center" style={{ gap: 8 }}>
                    <HoverHint text={uploading === 'picture' ? 'Uploading' : 'Change the picture'}>
                      <button type="button" onClick={() => picInput.current?.click()} disabled={uploading !== null} aria-label="Change the picture" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform" style={actionBtn}>
                        <Camera size={17} strokeWidth={1.5} />
                      </button>
                    </HoverHint>
                    <HoverHint text={uploading === 'guide' ? 'Uploading' : char.guide_url ? 'Replace the guide' : 'Add the guide (PDF or Word, up to 20 MB)'}>
                      <button type="button" onClick={() => guideInput.current?.click()} disabled={uploading !== null} aria-label={char.guide_url ? 'Replace the guide' : 'Add the guide'} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform" style={actionBtn}>
                        {char.guide_url ? <BookOpen size={17} strokeWidth={1.5} /> : <Upload size={17} strokeWidth={1.5} />}
                      </button>
                    </HoverHint>
                    <HoverHint text={hasSpot ? 'Move the exact spot' : 'Pick the exact spot'}>
                      <button type="button" onClick={() => setStep({ kind: 'map' })} aria-label={hasSpot ? 'Move the exact spot' : 'Pick the exact spot'} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform" style={actionBtn}>
                        <MapPin size={17} strokeWidth={1.5} />
                      </button>
                    </HoverHint>
                    {v.director && (
                      <HoverHint text="Delete this character">
                        <button type="button" onClick={() => setConfirmDelete(true)} disabled={busy} aria-label="Delete this character" className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.95] transition-transform" style={{ ...actionBtn, color: CK.danger }}>
                          <Trash2 size={17} strokeWidth={1.5} />
                        </button>
                      </HoverHint>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Btn tone="ghost" onClick={leave} disabled={busy}>Close</Btn>
                    <Btn onClick={save} disabled={busy || !dirty || !d.name.trim()}>{busy ? 'Saving' : 'Save'}</Btn>
                  </div>
                </>)}
              </div>
            )}
          </div>
        </div>
      </div>
    </Portal>
  );
}

// ─────────── Small pieces ───────────

/** A text field that is as tall as its text (never a clipped box): it re-fits on every keystroke and when its width changes. */
function GrowArea({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, []);
  useLayoutEffect(() => { fit(); }, [value, fit]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fit(); } });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);
  return <textarea ref={ref} value={value} onChange={(e) => onChange(e.target.value)} rows={2} aria-label={label} style={{ ...fieldStyle, display: 'block', resize: 'none', overflow: 'hidden', minHeight: 70 }} />;
}

function TextBlock({ label, editable, value, onChange, empty }: {
  label: string; editable: boolean; value: string; onChange: (v: string) => void; empty: string;
}) {
  return (
    <div style={{ minWidth: 0 }}>
      <FieldLabel>{label}</FieldLabel>
      {editable ? (
        <GrowArea value={value} onChange={onChange} label={label} />
      ) : (
        <p style={{ margin: 0, padding: '11px 14px', borderRadius: 14, background: CK.card, boxShadow: CK.shadowSm, fontSize: 14, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: value.trim() ? CK.ink : CK.muted }}>{value.trim() || empty}</p>
      )}
    </div>
  );
}

/** A cabinet as its logo in a disc of its colour (its initials when it has no logo). */
function CabinetDisc({ cab, size }: { cab: Cabinet | null; size: number }) {
  if (cab?.logo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={cab.logo_url} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flex: 'none', background: '#FDFCF9', boxShadow: `0 0 0 2px ${cab.color}, 0 2px 6px rgba(27,56,40,0.18)` }} />;
  }
  return (
    <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', background: cab?.color ?? CK.muted, color: '#FFF4E6', fontSize: Math.round(size * 0.36), fontWeight: 800 }}>
      {cab ? (cab.short_name || cab.name).slice(0, 2).toUpperCase() : '?'}
    </span>
  );
}

/** The cabinet at the top: its logo and name. The Crisis Director clicks it for a small picker with each cabinet's logo. */
function CabinetChip({ cab, cabinets, editable, busy, onPick }: { cab: Cabinet | null; cabinets: Cabinet[]; editable: boolean; busy: boolean; onPick: (id: string) => void }) {
  const [pos, setPos] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const label = cab?.name ?? 'No cabinet';
  const close = useCallback(() => setPos(null), []);
  const toggle = () => {
    if (pos) { close(); return; }
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const up = below < 230 && r.top > below;
    setPos({ x: Math.min(r.left, window.innerWidth - 270), y: up ? r.top - 6 : r.bottom + 6, up });
  };
  useEffect(() => {
    if (!pos) return;
    const down = (e: MouseEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !btn.current?.contains(t)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', close);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); window.removeEventListener('resize', close); };
  }, [pos, close]);
  const face = (
    <>
      <CabinetDisc cab={cab} size={34} />
      <b style={{ fontSize: 15.5, color: cab?.color ?? CK.muted, overflowWrap: 'anywhere', textAlign: 'left' }}>{label}</b>
    </>
  );
  if (!editable) return <span className="inline-flex items-center" style={{ gap: 9, minWidth: 0 }}>{face}</span>;
  return (
    <>
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-haspopup="listbox"
        aria-expanded={!!pos}
        aria-label={`Cabinet: ${label}. Change it`}
        className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.98] transition-transform"
        style={{ gap: 9, minWidth: 0, border: 0, cursor: 'pointer', fontFamily: CK.font, padding: '3px 10px 3px 3px', borderRadius: 999, background: pos ? CK.well : 'transparent' }}
      >
        {face}
        <ChevronDown size={15} strokeWidth={1.8} aria-hidden style={{ color: CK.muted, flex: 'none' }} />
      </button>
      {pos && (
        <Portal>
          <div
            ref={pop}
            role="listbox"
            aria-label="Cabinet"
            data-gsel-popover
            style={{
              position: 'fixed', left: pos.x, ...(pos.up ? { bottom: window.innerHeight - pos.y } : { top: pos.y }), zIndex: 10070, width: 260,
              maxHeight: 'min(280px, calc(100dvh - 24px))', overflowY: 'auto', padding: 6, borderRadius: 16, background: CK.card, boxShadow: '0 12px 32px rgba(58,14,15,0.28)', fontFamily: CK.font,
            }}
          >
            {cabinets.map((c) => {
              const on = c.id === cab?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => { close(); if (!on) onPick(c.id); }}
                  className="flex items-center w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                  style={{ gap: 10, border: 0, cursor: 'pointer', padding: '6px 8px', borderRadius: 11, background: on ? CK.well : 'transparent', fontFamily: CK.font }}
                >
                  <CabinetDisc cab={c} size={30} />
                  <b style={{ flex: 1, minWidth: 0, fontSize: 14, color: c.color, overflowWrap: 'anywhere' }}>{c.name}</b>
                  {on && <Check size={16} strokeWidth={2} aria-hidden style={{ color: CK.ok, flex: 'none' }} />}
                </button>
              );
            })}
          </div>
        </Portal>
      )}
    </>
  );
}

function GuideStep({ char, canEdit, uploading, onReplace }: { char: Character; canEdit: boolean; uploading: boolean; onReplace: () => void }) {
  const url = char.guide_url;
  if (!url) return <p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>There is no guide yet.</p>;
  const viewable = isPdf(url, char.guide_name) || isImage(url);
  return (
    <div className="flex flex-col" style={{ gap: 10, height: '100%', minHeight: 360 }}>
      <div className="flex items-center gap-2 flex-wrap">
        <FileText size={16} strokeWidth={1.5} aria-hidden style={{ color: CK.goldDeep, flex: 'none' }} />
        <b style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{char.guide_name || 'Character guide'}</b>
        <span className="flex-1" />
        {canEdit && (
          <button type="button" onClick={onReplace} disabled={uploading} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ border: 0, background: 'transparent', cursor: 'pointer', fontSize: 12.5, fontWeight: 700, color: CK.forest, textDecoration: 'underline', fontFamily: CK.font }}>
            {uploading ? 'Uploading' : 'Replace'}
          </button>
        )}
      </div>
      {viewable ? (
        isImage(url) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" style={{ display: 'block', maxWidth: '100%', borderRadius: 14, boxShadow: CK.shadowSm }} />
        ) : (
          <iframe src={url} title={char.guide_name || 'Character guide'} style={{ flex: 1, width: '100%', minHeight: 420, border: 0, borderRadius: 14, background: CK.card, boxShadow: CK.shadowSm }} />
        )
      ) : (
        <div style={{ background: CK.card, borderRadius: 16, boxShadow: CK.shadowSm, padding: 18 }}>
          <p style={{ margin: '0 0 12px', fontSize: 14, color: CK.inkSoft }}>This kind of file opens in your own app.</p>
          <a href={url} target="_blank" rel="noopener noreferrer" download={char.guide_name || undefined}
            className="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ padding: '9px 14px', borderRadius: 12, background: CK.card, boxShadow: CK.shadowSm, color: CK.forest, fontSize: 14, fontWeight: 700, textDecoration: 'underline', overflowWrap: 'anywhere' }}>
            <FileDown size={18} strokeWidth={1.5} aria-hidden style={{ flexShrink: 0 }} />Download the guide
          </a>
        </div>
      )}
    </div>
  );
}

/** How a directive ended, as an icon, a word and a colour. */
function outcomeParts(d: Directive): { icon: ReactNode; word: string; color: string } {
  const o = d.outcome && (d.status === 'answered' || d.status === 'clarify' || d.status === 'queued') ? outcomeView(d) : null;
  if (!o) return { icon: statusIcon(d.status, 15), word: STATUS_WORDS[d.status], color: dirStatusColor(d.status) };
  const I = o.Icon;
  return { icon: <I size={15} strokeWidth={1.5} aria-hidden />, word: o.word, color: o.color };
}

function OutcomeMark({ d }: { d: Directive }) {
  const p = outcomeParts(d);
  return (
    <span className="inline-flex items-center" style={{ gap: 5, fontSize: 12.5, fontWeight: 800, color: p.color }}>
      {p.icon}{p.word}
    </span>
  );
}

/** A directive as a small card for the Profile row: its number, its title, then how it ended (an icon) and how long ago. */
function MiniDirective({ d, onOpen }: { d: Directive; onOpen: () => void }) {
  const o = outcomeView(d);
  const tone = o?.color ?? CK.muted;
  const p = outcomeParts(d);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open directive No. ${dirNumber(d)}: ${d.title}`}
      className="flex flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.985] transition-transform"
      style={{ gap: 7, minWidth: 0, border: 0, cursor: 'pointer', padding: '10px 12px', borderRadius: 14, background: CK.card, boxShadow: `inset 0 3px 0 ${tone}, ${CK.shadowSm}`, fontFamily: CK.font, color: CK.ink }}
    >
      <span><NumberBadge n={dirNumber(d)} color={tone === CK.muted ? CK.red : tone} /></span>
      <b style={{ fontSize: 13.5, lineHeight: 1.3, fontWeight: 700, overflowWrap: 'anywhere' }}>{d.title}</b>
      <span className="flex items-center justify-between" style={{ gap: 8, marginTop: 'auto' }}>
        <HoverHint text={p.word}><span style={{ display: 'inline-flex', color: p.color }}>{p.icon}</span></HoverHint>
        <HoverHint text={dateTitle(d.created_at)}><span style={{ fontSize: 12, color: CK.muted, whiteSpace: 'nowrap' }}>{dateLabel(d.created_at)}</span></HoverHint>
      </span>
    </button>
  );
}

/** One past directive: the title first under the No. badge, then the outcome as an icon and a word, the date, and a short look at the reply. */
function DirectiveRow({ d, wrote, onOpen }: { d: Directive; wrote: boolean; onOpen: () => void }) {
  const o = outcomeView(d);
  const tone = o?.color ?? CK.muted;
  const K = KIND_ICON[d.kind];
  const reply = d.reply?.trim() ?? '';
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Open directive No. ${dirNumber(d)}: ${d.title}`}
      className="relative flex items-start gap-3 w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.995] transition-transform"
      style={{ border: 0, cursor: 'pointer', margin: '12px 0 0', padding: '17px 14px 12px 16px', borderRadius: 16, background: CK.card, boxShadow: `inset 4px 0 0 ${tone}, ${CK.shadowSm}`, fontFamily: CK.font, color: CK.ink }}
    >
      <NumberBadge n={dirNumber(d)} color={tone === CK.muted ? CK.red : tone} style={{ position: 'absolute', top: -9, left: 18 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: 'block', fontSize: 17, lineHeight: 1.28, fontWeight: 800, overflowWrap: 'anywhere' }}>{d.title}</b>
        <span className="flex items-center flex-wrap" style={{ gap: '3px 14px', marginTop: 6 }}>
          <OutcomeMark d={d} />
          <HoverHint text={dateTitle(d.created_at)}><span style={{ fontSize: 12, color: CK.muted }}>Sent {dateLabel(d.created_at)}</span></HoverHint>
          {d.answered_at && <HoverHint text={dateTitle(d.answered_at)}><span style={{ fontSize: 12, color: CK.muted }}>Answered {dateLabel(d.answered_at)}</span></HoverHint>}
          <span className="inline-flex items-center" style={{ gap: 5, fontSize: 12, color: CK.muted }}>
            <K size={13} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />{KIND_LABEL[d.kind]}
          </span>
          {!wrote && <span style={{ fontSize: 12, color: CK.inkSoft }}>Co-written</span>}
        </span>
        {reply && (
          // A free-text preview: shortened with the full reply as its title.
          <HoverHint text={reply}><span style={{ marginTop: 8, fontSize: 13.5, lineHeight: 1.5, color: CK.inkSoft, overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {reply}
          </span></HoverHint>
        )}
      </span>
      <ChevronRight size={18} strokeWidth={1.5} aria-hidden style={{ color: CK.muted, flex: 'none', marginTop: 2 }} />
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ marginTop: 16 }}>
      <p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 800, color: CK.inkSoft }}>{title}</p>
      {children}
    </div>
  );
}

function DirectiveView({ d }: { d: Directive }) {
  const K = KIND_ICON[d.kind];
  const o = outcomeView(d);
  return (
    <article>
      <div className="flex items-center flex-wrap" style={{ gap: '4px 12px', fontSize: 12.5, color: CK.inkSoft }}>
        <span className="inline-flex items-center" style={{ gap: 5, fontWeight: 700 }}><K size={14} strokeWidth={1.5} aria-hidden />{KIND_LABEL[d.kind]}</span>
        <HoverHint text={dateTitle(d.created_at)}><span>Sent {dateLabel(d.created_at)}</span></HoverHint>
        {d.covert && d.kind !== 'committee' && <span style={{ fontWeight: 700, color: CK.red }}>Covert</span>}
      </div>
      <h3 style={{ margin: '6px 0 8px', fontSize: 22, lineHeight: 1.25, fontWeight: 800, overflowWrap: 'anywhere' }}>{dirNumber(d)}: {d.title}</h3>
      {d.themes.length > 0 && <div className="flex flex-wrap" style={{ gap: 6, marginBottom: 10 }}>{d.themes.map((t) => <ThemeTag key={t} theme={t} size="md" />)}</div>}
      {d.receiver && <p style={{ margin: '0 0 10px', fontSize: 13.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>To: <b style={{ color: CK.ink }}>{d.receiver}</b></p>}
      <DirectiveBody body={d.body} style={{ margin: 0, fontSize: 15, lineHeight: 1.65, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} />
      {d.resources_used && <Section title="Resources used"><p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.resources_used}</p></Section>}
      {d.goal && <Section title="Goal"><p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.goal}</p></Section>}
      {d.affects && <Section title="Who it affects"><p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.affects}</p></Section>}
      <div style={{ marginTop: 18, borderRadius: 16, padding: '12px 14px', background: cabinetTint(o?.color ?? CK.muted, 0.1), boxShadow: `inset 4px 0 0 ${o?.color ?? CK.muted}` }}>
        <OutcomeMark d={d} />
        {d.reply ? (
          <p style={{ margin: '6px 0 0', fontSize: 14.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.reply}</p>
        ) : (
          <p style={{ margin: '6px 0 0', fontSize: 13.5, color: CK.inkSoft }}>No reply yet.</p>
        )}
        {d.answered_at && <HoverHint block text={dateTitle(d.answered_at)}><p style={{ margin: '6px 0 0', fontSize: 12, color: CK.muted }}>Answered {dateLabel(d.answered_at)}</p></HoverHint>}
      </div>
    </article>
  );
}
