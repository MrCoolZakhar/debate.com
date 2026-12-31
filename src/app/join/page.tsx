'use client';

import { realChairNames } from '@/lib/crisis/staffChatName';
import BrandLogo from '@/components/BrandLogo';

// ─────────────────────────────────────────────────────────────────────────────
// /join — enter a session code, pick a role, take a seat.
//
// The LOGIC (lookup and its retry, conference detection, per-seat gating, chair code,
// open dais, advisor, ended / suspended, the idle notice) is unchanged since Sep 2026.
// The look is one white card (Peter, 29 Dec 2026): before a code the title, one big field,
// the button and the delegate phone; once a room is found the same card shows the room, the
// roles and the countries. A chair code typed or linked as CODE-1234 looks up CODE and
// fills the chair password in. Visual kit: ./joinUi.tsx. Seat list: ./JoinSeatPicker.tsx.
// ─────────────────────────────────────────────────────────────────────────────

import { openAuth } from '@/lib/authModal';
import MobileTabBar from '@/components/MobileTabBar';
import { useState, useEffect, useRef, Suspense, type CSSProperties, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from '@/app/conferences/IntentLink';
import {
  AlertCircle, ArrowRight, BadgeCheck, CheckCircle2, KeyRound,
  Loader2, Lock, LogIn, Mail, Plus, Radio, RotateCw, UserRound, Users,
} from 'lucide-react';
import { chairNameProblem, safeChairName } from '@/lib/chairNameRules';
import { chairIdentity } from '@/lib/liveRooms';
import { getCommitteeRosterByCode, addChairName, updateCommitteeHeadChairInDB } from '@/lib/committeeService';
import { getGavelDeviceId } from '@/lib/gavelDevice';
import { chairActiveElsewhere } from '@/lib/chairDeviceClaims';
import { Committee } from '@/lib/types';
import { useSettingsStore } from '@/lib/settingsStore';
import { useAuth } from '@/components/AuthProvider';
import ProfileAvatarMenu from '@/components/ProfileAvatar';
import { verifyConferenceAccess, type ConferenceAccess } from '@/lib/conferenceAccess';
import { getSessionJoinRules, getSeatAvailability, peekSeatToken, seatKey, type SeatAvailability } from '@/lib/seatClaims';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { useT, useLanguage } from '@/contexts/LanguageContext';
import SessionLanguageMenu from '@/components/SessionLanguageMenu';
import { getCountryDisplayName } from '@/lib/countries';
import SeatName from '@/components/SeatName';
import { supabase, supabase as anonSupabase } from '@/lib/supabase';
import { PRESET_LOGOS, deriveCommitteeAcronym, matchPresetEmblem } from '@/lib/presetNames';
import { CircleFlag } from '@/components/CircleFlag';
import { DEFAULT_EMBLEM } from '@/components/CommitteeIdentityBadge';
import {
  type BrandRoom, C, CHOSEN, FieldLabel, GhostAction, CodeBoxes, INK_LINE, JoinCard, MessageRail, OUTFIT,
  PAGE_BG, RoomPreview, PrimaryAction, RoleTile, RoomHead,
} from './joinUi';
import CrispButton from '@/components/CrispButton';
import { GavelIcon, type GavelIconName } from '@/components/GavelIcon';
import JoinSeatPicker, { type JoinSeatRow } from './JoinSeatPicker';
import {
  ChairRoleCards, ChairRoleSummary, ModeratorTakeoverDialog, liveModeratorName, type ChairRoleKey,
} from '@/components/chairRole/ChairRoleChoice';
import { getReservedSeatHint, setClaimMarker, takeClaimMarker, type ReservedSeatHint } from './reservedSeatHint';
import { getAuthedClient } from '@/lib/supabase-auth';
import { useMyAdvisorDelegation } from '@/lib/advisorDelegation';
import { crisisForRoom } from '@/lib/crisis/api';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import PersonFace from '@/components/PersonFace';

type JoinMode = 'delegate' | 'chair' | 'advisor';

interface ConferenceCommittee {
  id: string;
  name: string;
  session_code: string;
  conference_id: string;
  logo_url: string | null;
  abbreviation: string | null;
  conferences: {
    full_name: string;
    acronym: string;
    slug: string;
    start_date: string;
    end_date: string;
    logo_url: string | null;
  } | null;
}

/**
 * "ABC123-4821" is the full chair code (session code + 4-digit suffix). The session
 * lookup needs the part before the dash; the digits are the chair code. Only a dash
 * followed by digits (0 to 4, so it also works while typing) is split off.
 */
function splitChairCode(raw: string): { base: string; suffix: string | null } {
  const m = raw.match(/^(.+?)-(\d{0,4})$/);
  if (!m) return { base: raw, suffix: null };
  return { base: m[1], suffix: m[2].length === 4 ? m[2] : null };
}

/** The translated button labels still carry an arrow glyph; the button draws an icon. */
const noArrow = (s: string) => s.replace(/[→←]/g, '').trim();

function JoinPageInner() {
  const t = useT();
  const { language } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { getSettings } = useSettingsStore();
  const { user, session, profile, loading: authLoading } = useAuth();
  // A verified faculty advisor / observer's board fills itself (my_advisor_delegation);
  // read here so the advisor path can skip the add flow when this room is already on it.
  const advisorDelegation = useMyAdvisorDelegation();
  const initialMode = (searchParams.get('mode') as JoinMode) ?? 'delegate';
  const [mode, setMode] = useState<JoinMode>(initialMode);
  const [code, setCode] = useState((searchParams.get('code') ?? '').toUpperCase());
  const lookupCode = splitChairCode(code.trim()).base;
  // Set when the delegate page signed this device out after an hour idle.
  const idleCountry = (searchParams.get('idle') ?? '').trim().slice(0, 80);
  const [country, setCountry] = useState('');
  const [error, setError] = useState('');
  const [lookupFailed, setLookupFailed] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [foundCommittee, setFoundCommittee] = useState<Committee | null>(null);
  // Gavelling Crisis: a crisis room's delegates use /crisis (room code + their own password), not a seat here.
  const [crisisRoom, setCrisisRoom] = useState<{ conference_slug: string; crisis_slug: string; name: string } | null>(null);
  // Chair name selection — after committee found in chair mode
  const [chairName, setChairName] = useState('');
  const [chairNameMode, setChairNameMode] = useState<'select' | 'new'>('select');
  // A room nobody has chaired yet has no names to pick from, so the page shows only the
  // "new name" field (13 Oct 2026, Omni MUNC'26 HY62XX: the Join button never turned on,
  // because the button and the join still read the empty pick list in 'select' mode).
  // Derived, never stored: the mode is 'new' whenever there is nothing to select.
  const effectiveNameMode: 'select' | 'new' = foundCommittee && realChairNames(foundCommittee.chairNames).length === 0 ? 'new' : chairNameMode;
  // Moderator (holds the gavel) vs Commenter (view-only, writes feedback). Asked FIRST in
  // the chair tab, as two big cards (26 Sep 2026, owner), so it starts unanswered (null):
  // nothing below it (name, chair code) shows and Join stays off until it is answered.
  // The stored values stay 'head' | 'co': settings.headChair is a persisted key and must
  // not be renamed.
  const [chairRole, setChairRole] = useState<ChairRoleKey | null>(null);
  // Moderator picked while another chair holds the gavel and has the chair page open:
  // "{name} is moderating now" asks first. `takeoverOk` remembers who was confirmed, so
  // Join asks again only if the live Moderator changed meanwhile.
  const [takeover, setTakeover] = useState<{ name: string; thenJoin: boolean } | null>(null);
  const takeoverOkRef = useRef<string | null>(null);
  const [newChairName, setNewChairName] = useState('');
  const [chairPassword, setChairPassword] = useState('');
  const [chairCodePrefilled, setChairCodePrefilled] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [activeChairNames, setActiveChairNames] = useState<Set<string>>(new Set());
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const [isConferenceSession, setIsConferenceSession] = useState(false);
  const [conferenceCommittee, setConferenceCommittee] = useState<ConferenceCommittee | null>(null);
  const [allocationLoading, setAllocationLoading] = useState(false);
  const [allocationError, setAllocationError] = useState('');
  const [allocatedCountry, setAllocatedCountry] = useState<{ code: string; name: string } | null>(null);
  // True while we determine whether a found committee is a conference-linked session.
  // Suppresses the standalone role cards so they don't flash before the conference check resolves.
  const [checkingConference, setCheckingConference] = useState(false);
  // Per-SEAT gating (src/lib/seatClaims.ts). `reservedCountries` are the seats this
  // conference allocated or invited someone to: those still need a signed-in, allocated
  // account. Every other seat is open to anyone holding the code, and `chairsOpen` says
  // the dais has no assigned or invited chair, so the chair code alone admits a chair.
  // A standalone session has nothing reserved and an open dais.
  const [chairsOpen, setChairsOpen] = useState(false);
  const [reservedCountries, setReservedCountries] = useState<string[]>([]);
  // Which seats are full, and which one this device or account already holds.
  const [seatAvail, setSeatAvail] = useState<SeatAvailability>({});
  // The role the conference records give this signed-in user here, if any.
  const [verifiedKind, setVerifiedKind] = useState<ConferenceAccess['kind'] | null>(null);
  // A signed-out visitor pointing at a RESERVED seat: who the seat is held for (masked),
  // so an invited delegate who never made an account can sign up right here.
  const [reservedPick, setReservedPick] = useState('');
  const [reservedHint, setReservedHint] = useState<{ country: string; hints: ReservedSeatHint[] | null } | null>(null);
  // The seat the visitor pointed at before signing in (?seat=), to recommend on return.
  const returnSeat = (searchParams.get('seat') ?? '').trim().slice(0, 120);
  // The phone's sticky Join bar sits above the on-screen keyboard (visual viewport).
  const joinBarRef = useRef<HTMLDivElement>(null);
  // The room, with the roles and the seats under it. On a phone it starts low on the screen,
  // behind the sticky Join bar and the tab bar, so when a code resolves the page brings it to
  // the top (once per code). Below lg only: the desktop is one fixed screen. It only
  // scrolls: focus stays in the code field, so typing goes on.
  const stageRef = useRef<HTMLDivElement>(null);
  const stageScrolledForRef = useRef<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolvedCode = foundCommittee?.code ?? null;
  useEffect(() => {
    if (!resolvedCode) { stageScrolledForRef.current = null; return; }
    if (checkingConference || stageScrolledForRef.current === resolvedCode) return;
    if (typeof window === 'undefined' || !window.matchMedia('(max-width: 1023px)').matches) return;
    // A short timer rather than a frame: the step has painted by then, and a timer
    // also runs in a tab that is not in front.
    const timer = setTimeout(() => {
      const el = stageRef.current;
      if (!el) return;
      // Marked here, not before: a re-run that cancels this timer must still scroll.
      stageScrolledForRef.current = resolvedCode;
      const top = el.getBoundingClientRect().top;
      // Already near the top (the visitor scrolled there): leave the page alone.
      if (top >= 0 && top <= 24) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: Math.max(0, window.scrollY + top - 12), behavior: reduce ? 'auto' : 'smooth' });
    }, 60);
    return () => clearTimeout(timer);
  }, [resolvedCode, checkingConference]);

  // On mount, if code was pre-filled from URL, trigger lookup immediately
  useEffect(() => {
    const initial = (searchParams.get('code') ?? '').toUpperCase();
    const { base, suffix } = splitChairCode(initial.trim());
    if (base.length >= 4) {
      doLookup(base, suffix ? 'chair' : initialMode, suffix);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isConferenceSession) {
      setAllocatedCountry(null);
      setAllocationError('');
      setVerifiedKind(null);
      return;
    }

    // Not logged in — show sign-in prompt
    if (!user || !session) {
      setAllocatedCountry(null);
      setAllocationError('__signin__');
      setVerifiedKind(null);
      return;
    }

    async function checkAllocation() {
      setAllocationLoading(true);
      setAllocationError('');

      // Resolve access via the shared authed helper. It reads conference_committees and the
      // user's allocation on the authed client, so it works for PRIVATE conferences too (via the
      // "associated users read their committee" policy), not just public ones.
      let access = await verifyConferenceAccess(lookupCode.toUpperCase(), session!.access_token, user!.id);
      // Back from "This is me" on a reserved seat with an EXISTING account: link any
      // invitation addressed to this account's email (a new account was already linked
      // by the profiles trigger), then ask again. Once per press, never on a plain visit.
      if (access.kind !== 'delegate' && access.kind !== 'chair' && access.kind !== 'advisor' && access.kind !== 'organizer'
          && takeClaimMarker(lookupCode)) {
        try {
          const { data } = await getAuthedClient(session!.access_token).rpc('claim_my_imported_applications');
          if ((data as { claimed?: number } | null)?.claimed) {
            refreshCreditsEverywhere();
            access = await verifyConferenceAccess(lookupCode.toUpperCase(), session!.access_token, user!.id);
          }
        } catch { /* the not-linked card below says what to do */ }
      }
      setVerifiedKind(access.kind === 'delegate' || access.kind === 'chair' || access.kind === 'advisor' || access.kind === 'organizer' ? access.kind : null);

      // Conference sessions: role is authoritative (allocation / chair record) and the
      // manual role selector is hidden, so derive mode from the verified access.
      if (access.kind === 'delegate') {
        if (mode !== 'delegate') setMode('delegate');
        setAllocatedCountry({ code: access.country.code, name: access.country.name });
        setAllocationError('');
      } else if (access.kind === 'chair') {
        if (mode !== 'chair') setMode('chair');
        setAllocatedCountry(null);
        setAllocationError('');
      } else if (access.kind === 'advisor' || access.kind === 'organizer') {
        if (mode !== 'advisor') setMode('advisor');
        setAllocatedCountry(null);
        setAllocationError('');
      } else {
        // denied / not associated (an unanswerable check reads as denied, as before)
        setAllocatedCountry(null);
        setAllocationError('__not_associated__');
      }
      setAllocationLoading(false);
    }

    checkAllocation();
    // Not keyed on `mode`: this effect only ever SETS the mode from the verified role, and
    // re-verifying on every role-card tap flickered the open-seat picker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConferenceSession, lookupCode, user?.id]);

  // Seat availability: greys out seats someone already holds and recognises the one this
  // device or account holds. Re-read when the account changes, so "Your seat" follows a
  // sign-in. Advisory only: /delegate claims the seat and is the authority for races.
  useEffect(() => {
    const c = foundCommittee?.code;
    if (!c) { setSeatAvail({}); return; }
    let cancelled = false;
    getSeatAvailability(c, { token: peekSeatToken(c), accessToken: session?.access_token ?? null })
      .then((a) => { if (!cancelled && a) setSeatAvail(a); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundCommittee?.code, user?.id]);

  // Subscribe to chair presence channel to detect if a chair is already active
  useEffect(() => {
    if (presenceChannelRef.current) {
      supabase.removeChannel(presenceChannelRef.current);
      presenceChannelRef.current = null;
      setActiveChairNames(new Set());
    }
    if (!foundCommittee || mode !== 'chair') return;

    const channel = supabase.channel(`chair-presence-${foundCommittee.id}`);
    presenceChannelRef.current = channel;

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ joinedAt: number }>();
        setActiveChairNames(new Set(Object.keys(state)));
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      presenceChannelRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundCommittee?.id, mode]);

  // One device per signed-in account on the chair page (src/lib/chairDeviceClaims.ts). Not a
  // block, newest wins; this only warns that joining here moves the account off the device
  // it is chairing from. Read-only RPC, answers for the caller only.
  const [chairElsewhere, setChairElsewhere] = useState(false);
  useEffect(() => {
    const token = session?.access_token;
    if (!foundCommittee || mode !== 'chair' || !token || foundCommittee.endedAt) { setChairElsewhere(false); return; }
    let cancelled = false;
    chairActiveElsewhere(foundCommittee.code, token).then((v) => { if (!cancelled) setChairElsewhere(v); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foundCommittee?.code, foundCommittee?.endedAt, mode, user?.id]);

  // The code last looked up: a slower answer about an earlier one is dropped.
  const codeNowRef = useRef('');

  function doLookup(upper: string, currentMode: JoinMode = mode, suffix: string | null = null) {
    codeNowRef.current = upper;
    setLookingUp(true);
    setError('');
    setLookupFailed(false);
    setFoundCommittee(null);
    setCrisisRoom(null);
    setChairName('');
    setChairNameMode('select');
    setNewChairName('');
    setChairPassword(suffix ?? '');
    setChairCodePrefilled(!!suffix);
    setPasswordError('');
    setActiveChairNames(new Set());
    setChairRole(null);
    takeoverOkRef.current = null;
    if (suffix && currentMode !== 'chair') setMode('chair');

    async function checkConferenceSession(found: Committee) {
      setCheckingConference(true);
      // session_join_rules is anon-callable and privacy-agnostic, so PRIVATE conferences are
      // handled too. If it cannot be read, fail CLOSED: treat a conference session as every
      // seat reserved and the dais gated, which is exactly the old behaviour.
      const rules = await getSessionJoinRules(upper);
      if (codeNowRef.current !== upper) return;
      const isConf = rules ? rules.isConference : found.sessionOrigin === 'conference';
      setChairsOpen(rules ? rules.chairsOpen : !isConf);
      setReservedCountries(rules ? rules.reservedCountries : (isConf ? found.delegates.map((d) => d.country) : []));
      if (isConf) {
        setIsConferenceSession(true);
        // Best-effort display info: resolves for public conferences; null for private (the gate
        // shows generic copy, and verification still runs via the authed helper below).
        const { data: confCommittee } = await anonSupabase
          .from('conference_committees')
          .select(`
            id, name, session_code, conference_id, logo_url, abbreviation,
            conferences (full_name, acronym, slug, start_date, end_date, logo_url)
          `)
          .eq('session_code', upper)
          .maybeSingle();
        if (codeNowRef.current !== upper) return;
        setConferenceCommittee(confCommittee ? (confCommittee as unknown as ConferenceCommittee) : null);
      } else {
        setConferenceCommittee(null);
        setIsConferenceSession(false);
      }
      setCheckingConference(false);
    }

    // J-1: a light lookup (the committee row plus the roster, one round trip), not the full
    // committee with every list, document and message. The legacy `mun-committees`
    // localStorage store is no longer consulted: nothing live writes it any more, so a hit
    // there could only ever be an old roster or an old chair code.
    getCommitteeRosterByCode(upper).then(async (remote) => {
      if (codeNowRef.current !== upper) return;
      if (remote) {
        setFoundCommittee(remote);
        void crisisForRoom(upper).then((r) => { if (codeNowRef.current === upper) setCrisisRoom(r); });
        await checkConferenceSession(remote);
        if (codeNowRef.current !== upper) return;
      } else {
        setFoundCommittee(null);
        setConferenceCommittee(null);
        setIsConferenceSession(false);
        // undefined = the read failed (network), null = no such committee.
        setLookupFailed(remote === undefined);
        setError(remote === undefined ? t('join_lookup_failed') : t('join_not_found'));
      }
      setLookingUp(false);
    });
  }

  const handleCodeChange = (val: string) => {
    // Allow up to 20 chars for custom codes
    const upper = val.toUpperCase().slice(0, 20);
    const prevBase = splitChairCode(code.trim()).base;
    const { base, suffix } = splitChairCode(upper.trim());
    setCode(upper);

    // Typing the chair-code digits after the dash only fills the chair code in: the
    // committee is the same one, so nothing is looked up again or cleared.
    if (base === prevBase && foundCommittee && base.length >= 4) {
      if (suffix) {
        if (mode !== 'chair') resetMode('chair');
        setChairPassword(suffix);
        setChairCodePrefilled(true);
        setPasswordError('');
      }
      return;
    }

    // Another code now: an answer still on its way for the old one is dropped.
    if (base !== prevBase) codeNowRef.current = '';

    setError('');
    setLookupFailed(false);
    setFoundCommittee(null);
    setLookingUp(false);
    setIsConferenceSession(false);
    setConferenceCommittee(null);
    setAllocatedCountry(null);
    setAllocationError('');
    setCheckingConference(false);
    setChairsOpen(false);
    setReservedCountries([]);
    setSeatAvail({});
    setVerifiedKind(null);
    setReservedPick('');
    setReservedHint(null);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (base.length >= 4) {
      setLookingUp(true);
      debounceRef.current = setTimeout(() => doLookup(base, mode, suffix), 350);
    }
  };

  // ── Per-seat gating ─────────────────────────────────────────────────────────
  const reservedSet = new Set(reservedCountries.map(seatKey));
  const isReservedSeat = (c: string) => isConferenceSession && reservedSet.has(seatKey(c));
  // An ended session is read-only, so a full seat never stops anyone looking at it.
  const seatsEnforced = !foundCommittee?.endedAt;
  const seatState = (c: string) => seatAvail[seatKey(c)];
  // A chair removed THIS device from the seat less than 10 minutes ago, so
  // claim_delegate_seat will answer `kicked`. Offering the seat here only sent them to the
  // stop screen on /delegate, so the picker says so instead (migration
  // `seat_availability_reports_chair_removal`).
  const seatRemoved = (c: string) => seatsEnforced && seatState(c)?.removed === true;
  const seatBlocked = (c: string) => {
    if (isReservedSeat(c)) return true;
    if (seatRemoved(c)) return true;
    const st = seatState(c);
    return seatsEnforced && !!st && st.full && !st.mine;
  };
  const openSeatCount = foundCommittee ? foundCommittee.delegates.filter((d) => !isReservedSeat(d.country)).length : 0;
  const hasVerifiedRole = verifiedKind === 'delegate' || verifiedKind === 'chair' || verifiedKind === 'advisor' || verifiedKind === 'organizer';
  // The OPEN PATH: a conference code, no role for this person in the conference records
  // (or nobody signed in), and something here that needs no role. It is the standalone
  // flow limited to open seats, plus the chair code when the dais is open. A signed-in
  // user with no allocation gets this instead of the "not linked to your account" dead
  // end; an allocated user never takes it and still goes straight to their locked seat.
  const openPath = isConferenceSession && !checkingConference && !authLoading && !allocationLoading
    && !hasVerifiedRole && (openSeatCount > 0 || chairsOpen);
  // An OPEN DAIS for the conference's own organisers and advisors (owner, 28 Oct 2026): they
  // keep the advisor board as the default, and are also offered Chair with the chair password
  // while no chair account is on the dais (chairsOpen). Chosen, Chair takes the open-path chair
  // flow exactly (name, password against dbChairJoinSuffix, the Moderator question).
  const chairChoicePath = isConferenceSession && !checkingConference && !authLoading && !allocationLoading
    && (verifiedKind === 'organizer' || verifiedKind === 'advisor') && chairsOpen;
  /** This press takes the password chair flow (the open path, or an organiser or advisor choosing Chair). */
  const chairViaPassword = openPath || (chairChoicePath && mode === 'chair');
  // Signed out on a conference code with reserved seats: the visitor may point at a
  // reserved seat to see who it is held for (masked) and sign up / sign in as them.
  const canPointReserved = isConferenceSession && !checkingConference && !authLoading && !user && reservedCountries.length > 0;

  // The open path offers only the roles that are actually open, so snap the mode onto one
  // of them. The advisor view stays with the conference's own advisors and organisers.
  useEffect(() => {
    if (!openPath) return;
    if (mode === 'advisor' || (mode === 'delegate' && openSeatCount === 0 && !canPointReserved) || (mode === 'chair' && !chairsOpen)) {
      setMode(openSeatCount > 0 || canPointReserved ? 'delegate' : 'chair');
      setCountry('');
    }
  }, [openPath, mode, openSeatCount, chairsOpen, canPointReserved]);

  // Sign in is a pop-up (src/lib/authModal.ts): the join page stays put, and
  // the signed-in session lands here through AuthProvider.
  const goSignIn = () => openAuth({ next: lookupCode ? '/join?code=' + lookupCode + '&mode=' + mode : '/join' });

  // ── Reserved seats, signed out: who the seat is held for ────────────────────
  useEffect(() => {
    if (!reservedPick || !foundCommittee) return;
    let cancelled = false;
    setReservedHint(null);
    getReservedSeatHint(foundCommittee.code, reservedPick).then((hints) => {
      if (!cancelled) setReservedHint({ country: reservedPick, hints });
    });
    return () => { cancelled = true; };
  }, [reservedPick, foundCommittee]);
  useEffect(() => { if (user) { setReservedPick(''); setReservedHint(null); } }, [user]);
  const claimReservedSeat = (hasAccount: boolean) => {
    if (!lookupCode) return;
    setClaimMarker(lookupCode);
    openAuth({
      step: hasAccount ? 'signin' : 'signup',
      next: '/join?code=' + lookupCode + '&mode=delegate&seat=' + encodeURIComponent(reservedPick),
    });
  };

  // Phones: keep the sticky Join bar above the on-screen keyboard. Written to the
  // node (never state), only when the covered height changes.
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const node = joinBarRef.current;
    if (!vv || !node) return;
    let last = -1;
    let raf = 0;
    const place = () => {
      raf = 0;
      const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      if (covered === last) return;
      last = covered;
      node.style.setProperty('--join-kb', covered + 'px');
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(place); };
    place();
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    return () => {
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const handleJoin = async () => {
    // Moderator chosen, and a different chair is moderating live right now: ask first
    // (again, if the live Moderator changed since the card was confirmed).
    if (mode === 'chair' && chairRole === 'head' && !foundCommittee?.endedAt) {
      const live = liveModeratorName(foundCommittee?.dbHeadChair, activeChairNames, myChairIdentity);
      if (live && takeoverOkRef.current !== live) { setTakeover({ name: live, thenJoin: true }); return; }
    }
    // ── Conference-linked session fork ──
    // Only for people the conference records know, or when nothing here is open to them.
    // Everyone else on a conference code takes the open path: the anonymous flow below.
    if (isConferenceSession && !chairViaPassword) {
      if (!user) {
        goSignIn();
        return;
      }
      if (allocationLoading) return;
      // Conference chair: no country allocation — route to the chair view using their profile name.
      if (mode === 'chair') {
        // Never equal to a seat (chat keys chairs by name): "Name (chair)" when it would be.
        // The name is `chairIdentity`, the same one "Your room is live" uses: the profile name,
        // else the part of the email before @, never the full email (chair_names is
        // anon-readable and shown in chat) and never empty.
        const chairDisplayName = myChairIdentity;
        addChairName(foundCommittee!.id, chairDisplayName, foundCommittee!.code, foundCommittee!.dbChairJoinSuffix ?? undefined);
        const goChair = () => router.push(`/chair/${foundCommittee!.code}?chairName=${encodeURIComponent(chairDisplayName)}`);
        // Claim-at-will Moderator works for conference sessions too; no password required —
        // access was already verified against the conference chair/organizer records.
        if (chairRole === 'head') {
          updateCommitteeHeadChairInDB(foundCommittee!.id, chairDisplayName, foundCommittee!.code, foundCommittee!.dbChairJoinSuffix ?? undefined, getGavelDeviceId(foundCommittee!.code)).finally(goChair);
        } else {
          goChair();
        }
        return;
      }
      // Conference advisor / observer / organizer: the advisor board. The single-room view
      // was removed on 24 Sep 2026. When the board already fills this room for them (their
      // students sit in it, or they observe the conference), open it as it is; otherwise
      // (an organiser, a room with none of their students) open the add flow for this code.
      if (mode === 'advisor') {
        const code = foundCommittee!.code.toUpperCase();
        const onBoard = advisorDelegation.conferences.some((c) => c.seats.length > 0
          ? c.seats.some((st) => st.sessionCode?.toUpperCase() === code)
          : c.rooms.some((r) => r.sessionCode.toUpperCase() === code));
        router.push(onBoard ? '/advisor' : `/advisor?add=${encodeURIComponent(code)}`);
        return;
      }
      if (!allocatedCountry) {
        setError(t('join_not_linked'));
        return;
      }
      const encoded = encodeURIComponent(allocatedCountry.name);
      router.push(`/delegate/${foundCommittee!.code}?country=${encoded}&locked=1`);
      return;
    }

    // ── Existing anonymous flow continues unchanged below ──
    if (!foundCommittee) { setError(t('join_not_found')); return; }
    if (mode === 'chair') {
      const name = effectiveNameMode === 'new' ? newChairName.trim() : chairName;
      if (!name) { setError(t('join_select_name')); return; }
      // A NEW name may not be a seat of this room or a word the chat reserves. Names already
      // on the dais list stay selectable.
      if (effectiveNameMode === 'new') {
        const problem = chairNameProblem(name, foundCommittee.delegates.map((d) => d.country));
        if (problem) { setError(t(problem === 'seat' ? 'join_chair_name_is_seat' : 'join_chair_name_reserved')); return; }
      }
      // The room's own chair password (committees.settings.chairJoinSuffix) wins; this device's
      // local copy is only a fallback for a row that carries none. Both sides trimmed.
      const expectedPassword = (foundCommittee.dbChairJoinSuffix ?? getSettings(foundCommittee.code).chairJoinSuffix ?? '').trim();
      if (expectedPassword && chairPassword.trim() !== expectedPassword) {
        setPasswordError(t('join_incorrect_code'));
        return;
      }
      addChairName(foundCommittee.id, name, foundCommittee.code, foundCommittee.dbChairJoinSuffix ?? undefined);
      const go = () => router.push(`/chair/${foundCommittee.code}?chairName=${encodeURIComponent(name)}`);
      // Claim-at-will: joining as Moderator takes the gavel; a Commenter joins view-only.
      if (chairRole === 'head') {
        updateCommitteeHeadChairInDB(foundCommittee.id, name, foundCommittee.code, foundCommittee.dbChairJoinSuffix ?? undefined, getGavelDeviceId(foundCommittee.code)).finally(go);
      } else {
        go();
      }
      return;
    }
    if (mode === 'advisor') {
      // A standalone room: the advisor follows it on their board, which can hold many
      // rooms (/advisor, add flow prefilled).
      router.push(`/advisor?add=${encodeURIComponent(foundCommittee.code)}`);
      return;
    }
    // delegate
    if (!country) return;
    if (isReservedSeat(country)) { setError(t('join_seat_reserved_note')); return; }
    if (seatRemoved(country)) { setError(t('join_seat_removed_note', { n: seatState(country)?.removedMinutes ?? 10 })); return; }
    // Re-read just before routing, so a seat taken a moment ago is caught here rather than
    // on the delegate page (which still re-checks: its claim is the authority).
    if (seatsEnforced) {
      const fresh = await getSeatAvailability(foundCommittee.code, { token: peekSeatToken(foundCommittee.code), accessToken: session?.access_token ?? null });
      if (fresh) {
        setSeatAvail(fresh);
        const st = fresh[seatKey(country)];
        if (st?.removed) { setError(t('join_seat_removed_note', { n: st.removedMinutes || 10 })); return; }
        if (st && st.full && !st.mine) { setError(t('join_seat_now_taken')); return; }
      }
    }
    const encoded = encodeURIComponent(country);
    router.push(`/delegate/${foundCommittee.code}?country=${encoded}`);
  };

  function resetMode(m: JoinMode) {
    setMode(m);
    setError('');
    setCountry('');
    setChairName('');
    setChairNameMode('select');
    setNewChairName('');
    // A chair code that came in with the link survives a role switch and back.
    if (!chairCodePrefilled) setChairPassword('');
    setPasswordError('');
    setActiveChairNames(new Set());
    setChairRole(null);
    takeoverOkRef.current = null;
  }

  const selectedChairName = effectiveNameMode === 'new' ? newChairName.trim() : chairName;
  // The chair's name as the chair page will know it: the profile name on the verified
  // conference path, else the name picked or typed below.
  const myChairIdentity = isConferenceSession && !chairViaPassword
    ? safeChairName(chairIdentity(profile?.display_name, user?.email), (foundCommittee?.delegates ?? []).map((d) => d.country))
    : selectedChairName;
  // An ended room is read only, so nobody takes the gavel there: no question, Commenter.
  const chairRoleNeeded = !!foundCommittee && !foundCommittee.endedAt;
  const chairRoleMissing = mode === 'chair' && chairRoleNeeded && chairRole === null;
  // Nobody holds the gavel and nobody has chaired yet: whoever arrives starts with it.
  const gavelFree = !!foundCommittee && !(foundCommittee.dbHeadChair ?? '').trim() && realChairNames(foundCommittee.chairNames).length === 0;
  const pickChairRole = (r: ChairRoleKey) => {
    setError('');
    if (r === 'head') {
      const live = liveModeratorName(foundCommittee?.dbHeadChair, activeChairNames, myChairIdentity);
      if (live && takeoverOkRef.current !== live) { setTakeover({ name: live, thenJoin: false }); return; }
    }
    setChairRole(r);
  };
  const chairAlreadyActive = !!selectedChairName && activeChairNames.has(selectedChairName);
  const requiresChairCode = !!foundCommittee && !!(foundCommittee.dbChairJoinSuffix ?? getSettings(foundCommittee.code).chairJoinSuffix);

  const joinDisabled = isConferenceSession && !chairViaPassword
    ? (!foundCommittee || !user || allocationLoading || allocationError !== '' ||
       (mode === 'delegate' && !allocatedCountry) || chairRoleMissing)
    : (
      mode === 'delegate'
        ? (!foundCommittee || !country || seatBlocked(country))
        : mode === 'chair'
        ? (!foundCommittee || chairRoleMissing ||
            (effectiveNameMode === 'select' ? !chairName : !newChairName.trim()) ||
            (requiresChairCode && !chairPassword.trim()) ||
            chairAlreadyActive)
        : !foundCommittee
    );

  const joinLabel = isConferenceSession && !chairViaPassword
    ? (allocatedCountry
        ? (returnSeat ? t('join_take_your_seat') : t('join_btn_as', { country: getCountryDisplayName(allocatedCountry.name, language) }))
        : noArrow(t('join_btn_delegate')))
    : mode === 'delegate'
    ? noArrow(foundCommittee?.endedAt ? t('join_btn_delegate_ended') : t('join_btn_delegate'))
    : mode === 'chair' ? noArrow(t('join_btn_chair')) : t('join_advisor_follow_btn');

  const showRoleFlow = !!foundCommittee && (!isConferenceSession || openPath || chairChoicePath) && !checkingConference;
  const signedInName = (profile?.display_name || user?.email || '').trim();

  // ── The room, at the top of the card ───────────────────────────────────────
  // Everything here comes from the lookup that already ran (the roster read and the
  // conference_committees row), so it costs no extra request. A snapshot, taken
  // when the code resolved.
  const conf = conferenceCommittee?.conferences ?? null;
  const brandRoom: BrandRoom | null = (() => {
    if (!foundCommittee || checkingConference) return null;
    const c = foundCommittee;
    const acronym = conferenceCommittee?.abbreviation || deriveCommitteeAcronym(c.name) || c.name;
    // committeeDisplayName would collapse a long name to the acronym; here the
    // acronym is already the headline, so the spelled line is the full name.
    const spelled = c.name.trim();
    const confAcr = conf ? conferenceAcronymLabel(conf) : '';
    // The acronym label already carries the edition year ("LIMUN 2027"), so a year the
    // organiser typed into the full name is not said twice.
    const confYear = confAcr.match(/\b(\d{4})\b/)?.[1];
    const confFull = (conf?.full_name ?? '').trim().replace(confYear ? new RegExp(`\\s*${confYear}\\s*$`) : /$^/, '');
    const here = c.delegates.filter((d) => d.status !== 'absent');
    const state: BrandRoom['state'] = c.endedAt
      ? { label: t('join_room_ended'), tone: 'ended' }
      : c.suspendedAt || c.phase === 'adjourned'
      ? { label: t('join_room_suspended'), tone: 'paused' }
      : c.phase === 'pre-session'
      ? (here.length > 0 ? { label: t('join_room_roll_call'), tone: 'waiting' } : { label: t('join_room_not_started'), tone: 'waiting' })
      : c.phase === 'voting'
      ? { label: t('join_room_voting'), tone: 'live' }
      : { label: t('join_room_in_session'), tone: 'live' };
    const chairs = (c.chairNames ?? []).map((n) => n.trim()).filter(Boolean);
    let chairList = chairs.join(', ');
    try { chairList = new Intl.ListFormat(language, { type: 'conjunction' }).format(chairs); } catch { /* keep the comma list */ }
    const topic = (c.topic ?? '').trim();
    return {
      acronym,
      spelled: spelled && spelled.toLowerCase() !== acronym.toLowerCase() ? spelled : null,
      topic: topic && topic.toUpperCase() !== 'TBD' ? topic : null,
      emblemUrl: conferenceCommittee?.logo_url
        || matchPresetEmblem(c.name, conferenceCommittee?.abbreviation)
        || PRESET_LOGOS[c.name]
        || conf?.logo_url
        || DEFAULT_EMBLEM,
      conference: isConferenceSession && conf
        ? { label: [confAcr, confFull].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · '), logoUrl: conf.logo_url ?? null }
        : null,
      state,
      present: {
        count: here.length,
        ofLabel: t('join_room_present', { total: c.delegates.length }),
        seats: here.map((d) => ({ country: d.country, logoUrl: d.logoUrl ?? null })),
      },
      dais: chairs.length > 0 ? { label: t('join_room_dais'), names: chairList } : null,
    };
  })();

  // ── Code field status ───────────────────────────────────────────────────────
  const codeStatus: 'idle' | 'busy' | 'found' | 'error' =
    lookingUp ? 'busy' : error && !foundCommittee ? 'error' : foundCommittee ? 'found' : 'idle';

  const found = !!brandRoom;
  // Up to 20 characters fit the field: a longer code is drawn smaller.
  const codeSize = found ? (code.length > 11 ? 17 : code.length > 7 ? 23 : 28)
    : code.length > 11 ? 'clamp(17px, 4.6vw, 24px)' : code.length > 7 ? 'clamp(23px, 6.4vw, 34px)' : 'clamp(32px, 9vw, 46px)';
  // Six boxes while a plain code is being typed. A longer code, or one with the chair password
  // (ABC123-4821), goes back to one line: it is the same input either way.
  const boxed = !found && /^[A-Z0-9]{0,6}$/.test(code);
  // Rooms are looked up from four characters (custom codes can be short), so somebody still
  // typing their six would be told "not found" on the way. Say nothing until the boxes are full;
  // a lost connection still speaks up.
  const stillTyping = boxed && code.length < 6 && !lookupFailed;
  const linkClass = 'rounded-sm font-bold underline decoration-[1.5px] underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2';

  const signedInLine = user && (
    <div className="hidden items-center gap-2.5 lg:flex">
      <PersonFace name={profile?.display_name || user.email?.split('@')[0]} url={profile?.avatar_url} size={28} />
      <span className="min-w-0 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14, color: C.inkSoft }}>
        {t('join_signed_in_as', { name: signedInName })}
      </span>
    </div>
  );

  return (
    <div className="relative min-h-screen w-full" style={{ backgroundColor: PAGE_BG, WebkitFontSmoothing: 'antialiased' }}>
      {/* ── Nav ─────────────────────────────────────────────────────────────── */}
      <nav className="relative z-20 mx-auto flex h-16 w-full max-w-[1168px] items-center justify-between gap-3 px-4 sm:px-6">
        {/* The one wordmark (src/components/BrandLogo.tsx); on the set-up
            screens it leads back to /sessions, not home. */}
        <BrandLogo href="/sessions" height={26} tone="ink" priority />

        <div className="flex min-w-0 items-center gap-2">
          <SessionLanguageMenu />
          <CrispButton tone="line" href="/create/sessions" ariaLabel={t('join_nav_create')} className="max-sm:w-11" style={{ paddingInline: 'clamp(0px, calc((100vw - 639px) * 100), 18px)' }}>
            <Plus size={17} strokeWidth={2.6} className="sm:hidden" />
            <span className="hidden sm:inline">{t('join_nav_create')}</span>
          </CrispButton>
          {user ? (
            <ProfileAvatarMenu size={52} />
          ) : (
            <CrispButton tone="gold" onClick={goSignIn} disabled={authLoading} ariaLabel={t('join_signin_cta')} style={{ paddingInline: 14, opacity: authLoading ? 0 : 1 }}>
              {/* Icon only under 400px: "Se connecter" / "Iniciar sesión" pushed the bar off a 360px phone. */}
              <LogIn size={17} strokeWidth={2.6} className="min-[400px]:hidden" />
              <span className="max-[399px]:hidden">{t('join_signin_cta')}</span>
            </CrispButton>
          )}
        </div>
      </nav>

      <main
        className="gv-join-main relative z-10 mx-auto w-full max-w-[1168px] px-4 pb-12 pt-2 sm:px-6 lg:pb-5 lg:pt-1"
        style={{ '--join-note': idleCountry ? '76px' : '0px' } as CSSProperties}
      >
        {/* Idle logout notice: /delegate/[code] sends a delegate here with ?idle=<country>
            after an hour without activity (src/lib/delegateIdle.ts). */}
        {idleCountry && (
          <div role="status" className={`mb-4 flex w-full items-center gap-3 rounded-[16px] bg-white px-4 py-3 ${found ? '' : 'lg:mb-12'}`} style={{ boxShadow: 'inset 0 0 0 2px #EED98A, 0 10px 24px -14px rgba(90,67,32,0.4)' }}>
            <CircleFlag country={idleCountry} size={32} decorative />
            <p style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 600, color: C.ink, textWrap: 'pretty' }}>
              {t('join_idle_signed_out', { country: getCountryDisplayName(idleCountry, language) })}
            </p>
          </div>
        )}

        <JoinCard found={found}>
          {!found && <h1 className="gv-join-title">{t('join_code_title')}</h1>}

          {/* ── 1. The code: one real input, so paste, suffixes and screen readers work ── */}
          <div className="gv-join-codebox">
            <div className={found ? '' : 'sr-only'}><FieldLabel htmlFor="join-code">{t('join_code_label')}</FieldLabel></div>
            <div className="relative">
              <input
                id="join-code"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && foundCommittee && !joinDisabled) handleJoin(); }}
                placeholder={boxed ? '' : t('join_code_placeholder')}
                maxLength={20}
                autoFocus={!searchParams.get('code')}
                data-status={codeStatus}
                data-boxed={boxed}
                aria-invalid={codeStatus === 'error' && !stillTyping}
                className={`gv-join-code w-full text-center uppercase focus:outline-none placeholder:normal-case placeholder:font-medium placeholder:tracking-normal placeholder:text-[#A3967F] ${code ? '' : '!text-[17px] sm:!text-[20px]'}`}
                style={{
                  paddingInline: codeStatus === 'idle' ? 16 : 44,
                  fontFamily: OUTFIT, fontSize: codeSize, fontWeight: 800, color: C.ink,
                  letterSpacing: code.length > 11 ? '0.06em' : '0.16em', fontVariantNumeric: 'tabular-nums',
                }}
              />
              {boxed && <CodeBoxes code={code} status={stillTyping ? 'idle' : codeStatus} />}
              <span aria-hidden className="pointer-events-none absolute inset-y-0 flex items-center" style={{ insetInlineEnd: 16, display: boxed ? 'none' : undefined }}>
                {codeStatus === 'busy' && <Loader2 size={24} className="animate-spin" color={C.forest} />}
                {codeStatus === 'found' && <CheckCircle2 size={24} strokeWidth={2.4} color={C.moss} />}
                {codeStatus === 'error' && <AlertCircle size={24} strokeWidth={2.4} color={C.danger} />}
              </span>
            </div>
          </div>

          {/* ── 2. The message rail: always the same height ─────────────── */}
          <div className="gv-join-rail pt-1.5">
            {stillTyping && !foundCommittee ? (
              <MessageRail tone="hint">{t('join_code_hint')}</MessageRail>
            ) : error ? (
              <MessageRail
                tone="error"
                action={lookupFailed && lookupCode.length >= 4 ? (
                  <GhostAction
                    onClick={() => doLookup(lookupCode.toUpperCase(), mode, splitChairCode(code.trim()).suffix)}
                    icon={<RotateCw size={15} strokeWidth={2.6} />}
                  >
                    {t('join_retry')}
                  </GhostAction>
                ) : undefined}
              >
                {error}
              </MessageRail>
            ) : lookingUp || checkingConference ? (
              <MessageRail tone="busy">{t('join_checking')}</MessageRail>
            ) : foundCommittee ? (
              <MessageRail tone="good">
                {foundCommittee.endedAt ? t('join_session_ended') : foundCommittee.suspendedAt && mode === 'delegate' ? t('join_adjourned') : t('join_found')}
              </MessageRail>
            ) : (
              <MessageRail tone="hint">{t('join_code_hint')}</MessageRail>
            )}
          </div>

          {brandRoom && <div ref={stageRef} className="gv-join-room pt-3 lg:pt-0"><RoomHead room={brandRoom} /></div>}

          {/* ── 3. The stage: on a desktop it scrolls inside itself (JOIN_CARD_CSS), so
              the Join button is always on screen; on a phone it grows with its step. ── */}
          {found && foundCommittee && (
            <div className="gv-join-stage mt-5 lg:mt-0">
              <div className="gv-join-steps space-y-5">
                {/* Conference session, verified path: allocation and account states */}
                {isConferenceSession && !checkingConference && (
                  <>
                    {authLoading ? (
                      <BusyBlock />
                    ) : allocationLoading ? (
                      <MessageRail tone="busy" icon={<Loader2 size={17} className="animate-spin" />}>{t('join_conf_verifying')}</MessageRail>
                    ) : allocatedCountry ? (
                      <div className="flex items-center gap-4 rounded-[16px] p-4 lg:gap-6 lg:p-7" style={CHOSEN}>
                        <span className="lg:hidden"><CircleFlag code={allocatedCountry.code} country={allocatedCountry.name} size={64} decorative /></span>
                        <span className="hidden lg:block"><CircleFlag code={allocatedCountry.code} country={allocatedCountry.name} size={120} decorative /></span>
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: '#1F5333' }}>
                            <BadgeCheck size={17} strokeWidth={2.4} className="flex-shrink-0" />{returnSeat ? t('join_recommended') : t('join_conf_verified')}
                          </p>
                          <p className="mt-1 text-[22px] [overflow-wrap:anywhere] lg:my-1.5 lg:text-[34px]" style={{ fontFamily: OUTFIT, fontWeight: 800, color: C.ink, letterSpacing: '-0.01em', lineHeight: 1.2 }}>
                            <SeatName name={getCountryDisplayName(allocatedCountry.name, language)} max={26} block subScale={0.72} />
                          </p>
                          {conferenceCommittee?.name && (
                            <p className="mt-0.5 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: C.ink, lineHeight: 1.3 }}>
                              {conferenceCommittee.name}
                            </p>
                          )}
                          <p className="mt-0.5" style={{ fontFamily: OUTFIT, fontSize: 14, color: C.inkSoft }}>
                            {t('join_conf_locked', { country: getCountryDisplayName(allocatedCountry.name, language) })}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {/* Signed out on a committee with reserved seats: say so first, then let
                        the visitor point at their country to see who it is held for. Sign in stays
                        on it: invited chairs, advisors and organisers need it here too. */}
                    {canPointReserved && (
                      <NoticeCard
                        tone="forest"
                        icon="padlock"
                        title={t('join_conf_reserved_title')}
                        body={t('join_conf_reserved_body')}
                        action={<GhostAction onClick={goSignIn}>{t('join_signin_cta')}</GhostAction>}
                      />
                    )}

                    {allocationError === '__signin__' && (!openPath || openSeatCount === 0) && !canPointReserved && (
                      <NoticeCard
                        tone="forest"
                        icon="badge"
                        title={t('join_conf_signin_title')}
                        body={t('join_conf_signin_body')}
                        action={<GhostAction onClick={goSignIn}>{t('join_signin_cta')}</GhostAction>}
                      />
                    )}

                    {/* Not linked: the likeliest cause is the most fixable one, a different
                        account from the one the seat was given to, so name the account. */}
                    {!openPath && allocationError === '__not_associated__' && (
                      <NoticeCard
                        tone="danger"
                        icon="key"
                        title={t('join_conf_not_linked_title')}
                        body={t('join_conf_not_linked_body')}
                        meta={user?.email ? t('join_signed_in_as', { name: user.email }) : undefined}
                        action={<GhostAction onClick={goSignIn}>{user ? t('join_conf_signin_other') : t('join_signin_cta')}</GhostAction>}
                        foot={t('join_conf_stuck')}
                      />
                    )}

                    {mode === 'chair' && !chairViaPassword && hasVerifiedRole && (
                      <div className="flex items-center gap-3 rounded-[16px] px-4 py-3" style={{ boxShadow: INK_LINE }}>
                        <GavelIcon name="gavel" size={36} />
                        <p className="min-w-0 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 600, color: C.ink }}>
                          {t('join_chair_joining_as', { name: myChairIdentity })}
                        </p>
                      </div>
                    )}
                  </>
                )}

                {/* Role tiles: standalone, or the open path of a conference code */}
                {showRoleFlow && (() => {
                  const allCards: { key: JoinMode; label: string; desc: string; icon: GavelIconName }[] = [
                    { key: 'delegate', label: t('join_role_delegate'), desc: t('join_role_delegate_desc'), icon: 'badge' },
                    { key: 'chair', label: t('join_role_chair'), desc: t('join_role_chair_desc'), icon: 'gavel' },
                    { key: 'advisor', label: t('join_role_advisor'), desc: t('join_role_advisor_desc'), icon: 'gradcap' },
                  ];
                  // Open path: only what needs no conference role. Delegate when an open seat
                  // exists, chair when the dais is open. The advisor view is not offered.
                  // An organiser or advisor on an open dais: exactly Chair and the advisor board.
                  const roleCards = openPath
                    ? allCards.filter((c) => (c.key === 'delegate' && (openSeatCount > 0 || canPointReserved)) || (c.key === 'chair' && chairsOpen))
                    : chairChoicePath
                      ? allCards.filter((c) => c.key === 'chair' || c.key === 'advisor')
                      : allCards;
                  const cols = roleCards.length >= 3 ? 'grid-cols-3' : roleCards.length === 2 ? 'grid-cols-2' : 'grid-cols-1';
                  return (
                    <div>
                      <FieldLabel>{t('join_chair_role_label')}</FieldLabel>
                      <div className={`grid ${cols} gap-2 sm:gap-2.5`}>
                        {roleCards.map(({ key, label, desc, icon }) => (
                          <RoleTile key={key} icon={icon} label={label} desc={desc} active={mode === key} onClick={() => resetMode(key)} />
                        ))}
                      </div>
                      {/* A conference room with no countries at all offers no Delegate tile (there is
                          no seat to take); say why instead of leaving it missing (13 Oct 2026). Rooms
                          whose countries are all reserved keep today's behaviour. */}
                      {openPath && foundCommittee && foundCommittee.delegates.length === 0 && (
                        <p className="mt-2" style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.5, color: C.inkSoft, textWrap: 'pretty' }}>
                          {t('join_no_countries_yet')}
                        </p>
                      )}
                    </div>
                  );
                })()}

                {/* Gavelling Crisis room: delegates enter through /crisis with their own password. */}
                {crisisRoom && mode === 'delegate' && (
                  <div className="mt-3" style={{ borderRadius: 14, padding: '12px 14px', background: 'linear-gradient(165deg, #9A2A2A 0%, #6A1919 52%, #3A0E0F 100%)', color: '#FFF4E6' }}>
                    <p style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, margin: 0 }}>This committee runs on Gavelling Crisis</p>
                    <p style={{ fontFamily: OUTFIT, fontSize: 12.5, lineHeight: 1.5, margin: '4px 0 10px', color: 'rgba(255,232,214,0.85)' }}>Enter with this room code and the password your Crisis Director gave you.</p>
                    <button
                      type="button"
                      onClick={() => router.push(`/crisis?code=${encodeURIComponent(lookupCode.toUpperCase())}`)}
                      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]"
                      style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, borderRadius: 11, padding: '8px 14px', background: '#F8EFE5', color: '#6E1A1A', border: 0, cursor: 'pointer' }}
                    >
                      Enter Gavelling Crisis
                    </button>
                  </div>
                )}

                {/* Delegate: the flag-led seat list */}
                {!(crisisRoom && mode === 'delegate') && ((showRoleFlow && mode === 'delegate') || (canPointReserved && !openPath)) && (() => {
                  const seats: JoinSeatRow[] = foundCommittee.delegates.map((d) => {
                    const st = seatState(d.country);
                    const reserved = isReservedSeat(d.country);
                    const removed = !reserved && seatRemoved(d.country);
                    const taken = !reserved && !removed && seatsEnforced && !!st && st.full && !st.mine;
                    return {
                      country: d.country,
                      logoUrl: d.logoUrl ?? null,
                      isObserver: d.isObserver,
                      state: reserved ? 'reserved' : removed ? 'removed' : taken ? 'taken' : st?.mine ? 'mine' : 'open',
                    };
                  });
                  const openCount = seats.filter((s) => s.state === 'open' || s.state === 'mine').length;
                  const anyTaken = seats.some((s) => s.state === 'taken');
                  const removedSeat = seats.find((s) => s.state === 'removed');
                  const anyReserved = isConferenceSession && reservedSet.size > 0;
                  const pointing = canPointReserved && !!reservedPick;
                  const note = (anyTaken || removedSeat || (anyReserved && !user)) ? (
                    <div className="space-y-2">
                      {removedSeat && <p>{t('join_seat_removed_note', { n: seatState(removedSeat.country)?.removedMinutes ?? 10 })}</p>}
                      {anyTaken && <p>{t('join_seat_taken_note')}</p>}
                      {pointing && (
                        <ReservedHintPanel
                          country={getCountryDisplayName(reservedPick, language)}
                          hint={reservedHint && reservedHint.country === reservedPick ? reservedHint.hints : undefined}
                          t={t}
                          onClaim={claimReservedSeat}
                        />
                      )}
                      {anyReserved && !user && !canPointReserved && (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <p className="min-w-0 flex-1">{t('join_seat_reserved_note')}</p>
                          <GhostAction onClick={goSignIn}>{t('join_signin_cta')}</GhostAction>
                        </div>
                      )}
                    </div>
                  ) : undefined;
                  return (
                    <div className="gv-join-seatstep">
                      <FieldLabel>{t('join_country_label')}</FieldLabel>
                      <JoinSeatPicker
                        seats={seats}
                        value={country}
                        onChange={(c) => { setCountry(c); setError(''); setReservedPick(''); }}
                        onReservedPick={canPointReserved ? (c) => { setReservedPick(c); setCountry(''); setError(''); } : undefined}
                        reservedPicked={reservedPick}
                        language={language}
                        labels={{
                          search: t('join_seat_search'),
                          taken: t('join_seat_taken'),
                          reserved: t('join_seat_reserved'),
                          removed: t('join_seat_removed'),
                          yours: t('join_seat_yours'),
                          observer: t('join_observer'),
                          empty: t('join_seat_none'),
                          clear: t('join_seat_clear'),
                          rosterEmpty: t('join_roster_empty'),
                          counter: t('join_seats_open', { open: String(openCount), total: String(seats.length) }),
                          groupOpen: t('join_seat_group_open'),
                          groupClosed: t('join_seat_group_closed'),
                        }}
                        blockedNote={note}
                      />
                    </div>
                  );
                })()}

                {/* Chair */}
                {foundCommittee && mode === 'chair' && chairElsewhere && (
                  <div role="status" className="flex items-start gap-2.5 rounded-[16px] px-4 py-3" style={{ boxShadow: 'inset 0 0 0 2px #EED98A' }}>
                    <Users size={18} strokeWidth={2.4} color={C.ink} className="mt-0.5 flex-shrink-0" />
                    <p style={{ fontFamily: OUTFIT, fontSize: 14.5, color: C.ink, textWrap: 'pretty' }}>{t('join_chair_active_elsewhere')}</p>
                  </div>
                )}

                {/* Chair: the role comes FIRST (26 Sep 2026, owner). Two big cards, then
                    the name and the chair code once it is answered. */}
                {foundCommittee && mode === 'chair' && chairRoleNeeded && (!isConferenceSession || openPath || hasVerifiedRole) && (
                  chairRole === null
                    ? <ChairRoleCards value={null} onPick={pickChairRole} gavelFree={gavelFree} />
                    : <ChairRoleSummary value={chairRole} onChange={() => setChairRole(null)} />
                )}

                {showRoleFlow && mode === 'chair' && !chairRoleMissing && (
                  <div>
                    <FieldLabel>{t('join_chair_label')}</FieldLabel>
                    {realChairNames(foundCommittee.chairNames).length > 0 && (
                      <div className="mb-2.5 flex flex-wrap gap-2">
                        {realChairNames(foundCommittee.chairNames).map((n) => {
                          const on = chairNameMode === 'select' && chairName === n;
                          const live = activeChairNames.has(n);
                          return (
                            <button
                              key={n}
                              type="button"
                              aria-pressed={on}
                              onClick={() => { setChairNameMode('select'); setChairName(n); }}
                              className="inline-flex items-center gap-2 rounded-[12px] px-4 text-start [overflow-wrap:anywhere] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 active:scale-[0.96]"
                              style={{
                                minHeight: 44, cursor: 'pointer',
                                ...(on ? CHOSEN : { backgroundColor: '#FFFFFF', boxShadow: INK_LINE }),
                                color: C.ink, fontFamily: OUTFIT, fontSize: 15, fontWeight: 700,
                                transitionProperty: 'background-color, box-shadow, transform', transitionDuration: '150ms',
                              }}
                            >
                              {n}
                              {live && <Radio aria-hidden size={16} strokeWidth={2.6} color={C.moss} />}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          aria-pressed={chairNameMode === 'new'}
                          onClick={() => { setChairNameMode('new'); setChairName(''); }}
                          className="inline-flex items-center gap-1.5 rounded-[12px] px-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 active:scale-[0.96]"
                          style={{
                            minHeight: 44, cursor: 'pointer',
                            ...(chairNameMode === 'new' ? CHOSEN : { backgroundColor: '#FFFFFF', boxShadow: INK_LINE }),
                            color: C.ink, fontFamily: OUTFIT, fontSize: 15, fontWeight: 700,
                            transitionProperty: 'background-color, box-shadow, transform', transitionDuration: '150ms',
                          }}
                        >
                          <Plus size={15} strokeWidth={2.6} />
                          {t('join_new_name').replace(/^\+\s*/, '')}
                        </button>
                      </div>
                    )}
                    {(chairNameMode === 'new' || realChairNames(foundCommittee.chairNames).length === 0) && (
                      <TextInput
                        value={newChairName}
                        onChange={setNewChairName}
                        placeholder={t('join_name_placeholder')}
                        autoFocus={chairNameMode === 'new' && realChairNames(foundCommittee.chairNames).length > 0}
                        icon={<UserRound size={16} strokeWidth={2.3} />}
                      />
                    )}
                  </div>
                )}

                {foundCommittee && mode === 'chair' && chairAlreadyActive && (
                  <div className="flex items-start gap-2.5">
                    <Lock size={17} strokeWidth={2.4} color={C.danger} className="mt-0.5 flex-shrink-0" />
                    <p style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 600, color: C.danger }}>{t('join_chair_name_active')}</p>
                  </div>
                )}

                {showRoleFlow && mode === 'chair' && requiresChairCode && !chairRoleMissing && (
                  <div>
                    <FieldLabel htmlFor="join-chair-code">{t('join_chair_code_label')}</FieldLabel>
                    <TextInput
                      id="join-chair-code"
                      type="password"
                      inputMode="numeric"
                      value={chairPassword}
                      onChange={(v) => { setChairPassword(v); setPasswordError(''); setChairCodePrefilled(false); }}
                      onEnter={() => { if (!joinDisabled) handleJoin(); }}
                      placeholder={t('join_chair_code_placeholder')}
                      invalid={!!passwordError}
                      icon={<KeyRound size={16} strokeWidth={2.3} />}
                      mono
                    />
                    {passwordError ? (
                      <p className="mt-1.5" style={{ fontFamily: OUTFIT, fontSize: 14.5, fontWeight: 700, color: C.danger }}>{passwordError}</p>
                    ) : chairCodePrefilled && chairPassword ? (
                      <p className="mt-1.5" style={{ fontFamily: OUTFIT, fontSize: 14, color: '#1F5333', fontWeight: 600 }}>{t('join_chair_code_prefilled')}</p>
                    ) : null}
                  </div>
                )}

                {/* Advisor */}
                {foundCommittee && mode === 'advisor' && (showRoleFlow || (isConferenceSession && hasVerifiedRole)) && (
                  <div className="flex items-center gap-4 rounded-[16px] p-4 lg:gap-6 lg:p-7" style={{ boxShadow: INK_LINE }}>
                    <GavelIcon name="gradcap" size={60} className="lg:scale-[1.6] lg:mx-5 lg:my-5" />
                    <div>
                      <p style={{ fontFamily: OUTFIT, fontSize: 18, fontWeight: 800, color: C.ink }}>{t('join_role_advisor_desc')}</p>
                      <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.5, color: C.inkSoft, textWrap: 'pretty' }}>{t('join_advisor_note')}</p>
                    </div>
                  </div>
                )}

                {/* Conference code, no conference role here: anyone may still follow the room,
                    read only, on their advisor board (owner, 24 Sep 2026). Verified advisors and
                    organisers never see this; their Join button takes them to the board. */}
                {foundCommittee && isConferenceSession && !checkingConference && !authLoading && !hasVerifiedRole && (
                  <Link
                    href={`/advisor?add=${encodeURIComponent(foundCommittee.code)}`}
                    className="flex items-center gap-3 rounded-[16px] px-4 py-3 hover:bg-[#FAF8F3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] active:scale-[0.99]"
                    style={{ boxShadow: INK_LINE, transitionProperty: 'background-color, transform', transitionDuration: '160ms' }}
                  >
                    <GavelIcon name="gradcap" size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block" style={{ fontFamily: OUTFIT, fontSize: 15.5, fontWeight: 800, color: C.ink }}>{t('join_advisor_follow_title')}</span>
                      <span className="block" style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.4, color: C.inkSoft, textWrap: 'pretty' }}>{t('join_advisor_follow_body')}</span>
                    </span>
                    <ArrowRight size={18} strokeWidth={2.4} color={C.ink} className="shrink-0 rtl:-scale-x-100" aria-hidden />
                  </Link>
                )}
              </div>
            </div>
          )}

          {/* ── 4. The action: a bar on a phone's screen, over the tab bar or the keyboard.
              Hidden until there is a room: the code opens it by itself. ── */}
          <div ref={joinBarRef} className="gv-join-bar join-action-bar" hidden={!found}>
            <PrimaryAction onClick={handleJoin} disabled={joinDisabled}>
              <span className="min-w-0 text-center leading-[1.15] [overflow-wrap:anywhere]">{joinLabel}</span>
            </PrimaryAction>
          </div>

          {!found && <RoomPreview typed={code.length} />}

          {/* ── 5. Sign in, once the room is known ── */}
          {found && !authLoading && (
            <div className="gv-join-foot">
              {signedInLine || (
                <div className="mt-4 lg:mt-0">
                  <p style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: C.ink }}>{t('join_signin_prompt')}</p>
                  <p className="mb-3 mt-1" style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.45, color: C.inkSoft, textWrap: 'pretty' }}>{t('join_signin_why')}</p>
                  <GhostAction onClick={goSignIn}>{t('join_signin_cta')}</GhostAction>
                </div>
              )}
            </div>
          )}
        </JoinCard>

        {/* Only before a code resolves: once it has, the visitor is joining that room,
            and "Are you a chair? Create a committee" read to a chair joining it as the
            way in. */}
        {!found && (
          <div className="mt-7 flex flex-col items-center justify-center gap-x-10 gap-y-3 text-center lg:mt-[58px] lg:flex-row" style={{ fontFamily: OUTFIT, fontSize: 15, color: C.ink }}>
            {signedInLine || (!authLoading && (
              <p>
                {t('join_signin_prompt')}{' '}
                <button type="button" onClick={goSignIn} className={linkClass} style={{ cursor: 'pointer' }}>{t('join_signin_cta')}</button>
              </p>
            ))}
            <p>
              {t('join_chair_prompt')}{' '}
              <Link href="/create/sessions" className={linkClass}>{t('join_create_instead')}</Link>
            </p>
          </div>
        )}
      </main>
      {/* The phone tab bar (hidden from lg): /join has no SiteNav, which mounts it elsewhere. */}
      <MobileTabBar />
      {takeover && (
        <ModeratorTakeoverDialog
          name={takeover.name}
          onCancel={() => setTakeover(null)}
          onConfirm={() => {
            const then = takeover.thenJoin;
            takeoverOkRef.current = takeover.name;
            setTakeover(null);
            setChairRole('head');
            if (then) void handleJoin();
          }}
        />
      )}
    </div>
  );
}

// ── Page pieces ──────────────────────────────────────────────────────────────

/** A reserved seat a signed-out visitor pointed at: who it is held for, masked, and a
 *  way to sign up or sign in with that address. */
function ReservedHintPanel({ country, hint, t, onClaim }: {
  country: string;
  /** undefined = loading, null = the read failed. */
  hint: ReservedSeatHint[] | null | undefined;
  t: ReturnType<typeof useT>;
  onClaim: (hasAccount: boolean) => void;
}) {
  const hasAccount = !!hint && hint.length > 0 && hint.every((h) => h.hasAccount);
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-[16px] p-4"
      style={CHOSEN}
    >
      <div className="flex items-start gap-3">
        <CircleFlag country={country} size={44} decorative />
        <div className="min-w-0 flex-1">
          <p className="[overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, color: C.ink, lineHeight: 1.25 }}>{country}</p>
          {hint === undefined ? (
            <p className="mt-1 inline-flex items-center gap-1.5" style={{ fontFamily: OUTFIT, fontSize: 14.5, color: C.inkSoft }}>
              <Loader2 size={15} className="animate-spin" /> {t('join_reserved_loading')}
            </p>
          ) : hint === null ? (
            <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 14.5, color: C.danger, textWrap: 'pretty' }}>{t('join_reserved_failed')}</p>
          ) : (
            <>
              <ul className="mt-1.5 space-y-1">
                {(hint.length ? hint : [{ seat: null, email: null, initial: null, hasAccount: false }]).map((h, i) => (
                  <li key={i} className="flex min-w-0 items-center gap-2">
                    {h.initial
                      ? <PersonFace name={h.initial} url={null} size={26} />
                      : <Mail aria-hidden size={18} strokeWidth={2.4} color={C.forest} className="flex-shrink-0" />}
                    <span className="min-w-0 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 15, fontWeight: 700, color: C.ink, lineHeight: 1.3 }}>
                      {h.email ? t('join_reserved_held_for', { email: h.email }) : t('join_reserved_held_unknown')}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2" style={{ fontFamily: OUTFIT, fontSize: 14.5, lineHeight: 1.5, color: C.inkSoft, textWrap: 'pretty' }}>
                {hasAccount ? t('join_reserved_hint_existing') : t('join_reserved_hint_new')}
              </p>
              <div className="mt-2.5">
                <GhostAction onClick={() => onClaim(hasAccount)}>{t('join_reserved_this_is_me')}</GhostAction>
              </div>
              <p className="mt-2" style={{ fontFamily: OUTFIT, fontSize: 13.5, lineHeight: 1.5, color: C.inkSoft }}>{t('join_reserved_not_me')}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function BusyBlock() {
  return (
    <div className="flex items-center justify-center" style={{ height: 88 }}>
      <Loader2 size={22} className="animate-spin" color={C.forest} />
    </div>
  );
}


function NoticeCard({ tone, icon, title, body, meta, action, foot }: {
  tone: 'forest' | 'danger';
  icon: GavelIconName;
  title: string;
  body: string;
  meta?: string;
  action?: ReactNode;
  foot?: string;
}) {
  const danger = tone === 'danger';
  // A short notice keeps its button on the same row from 640px, so the countries stay in view.
  const beside = !!action && !meta && !foot;
  return (
    <div className="rounded-[16px] p-4" style={{ boxShadow: danger ? 'inset 0 0 0 2px rgba(139,32,32,0.35)' : INK_LINE }}>
      <div className="flex items-start gap-3.5">
        <GavelIcon name={icon} size={44} />
        <div className="min-w-0 flex-1">
          <p style={{ fontFamily: OUTFIT, fontSize: 17, fontWeight: 800, color: danger ? C.danger : C.ink }}>{title}</p>
          <p className="mt-1" style={{ fontFamily: OUTFIT, fontSize: 15, lineHeight: 1.55, color: C.inkSoft, textWrap: 'pretty' }}>{body}</p>
          {meta && <p className="mt-2 [overflow-wrap:anywhere]" style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, color: C.inkSoft }}>{meta}</p>}
          {action && <div className={`mt-3 ${beside ? 'sm:hidden' : ''}`}>{action}</div>}
          {foot && <p className="mt-3" style={{ fontFamily: OUTFIT, fontSize: 13.5, lineHeight: 1.5, color: C.inkSoft }}>{foot}</p>}
        </div>
        {beside && <div className="hidden flex-shrink-0 self-center sm:block">{action}</div>}
      </div>
    </div>
  );
}

function TextInput({ id, value, onChange, onEnter, placeholder, autoFocus, icon, type = 'text', inputMode, invalid, mono }: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  onEnter?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  icon?: ReactNode;
  type?: 'text' | 'password';
  inputMode?: 'text' | 'numeric';
  invalid?: boolean;
  mono?: boolean;
}) {
  const rest = invalid ? 'inset 0 0 0 2px rgba(139,32,32,0.55)' : INK_LINE;
  return (
    <div className="relative">
      {icon && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 flex items-center" style={{ insetInlineStart: 14, color: C.muted }}>{icon}</span>
      )}
      <input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && onEnter) onEnter(); }}
        placeholder={placeholder}
        className="w-full placeholder:font-medium placeholder:tracking-normal focus:outline-none"
        style={{
          height: 54, borderRadius: 14, paddingInlineStart: icon ? 42 : 16, paddingInlineEnd: 16,
          backgroundColor: '#FBF8F1', boxShadow: rest,
          fontFamily: OUTFIT, fontSize: 17, fontWeight: mono ? 700 : 500, color: C.ink,
          letterSpacing: mono ? '0.18em' : 'normal', fontVariantNumeric: 'tabular-nums',
          transitionProperty: 'box-shadow', transitionDuration: '150ms',
        }}
        onFocus={(e) => { if (!invalid) e.currentTarget.style.boxShadow = `inset 0 0 0 2.5px ${C.forest}`; }}
        onBlur={(e) => { e.currentTarget.style.boxShadow = rest; }}
      />
    </div>
  );
}

export default function JoinPage() {
  return (
    // The fallback is all the RAW HTML this page has (useSearchParams keeps the
    // form client-side), so it carries the page's h1 and a real sentence for
    // crawlers (npm run check:indexability: an h1 and 250+ characters).
    <Suspense fallback={
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center" style={{ backgroundColor: PAGE_BG }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/gavel-mark.png" alt="" className="h-16 w-16 animate-pulse object-contain" />
        <h1 style={{ fontFamily: OUTFIT, fontSize: 22, fontWeight: 800, color: C.ink, margin: 0 }}>Join a MUN session</h1>
        <p style={{ fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.55, color: C.inkSoft, maxWidth: '34em', margin: 0 }}>
          Enter the session code your chair shares to join a Model UN committee on Gavelling. Delegates pick
          their seat and follow the speakers list, ask to speak, chat, submit papers and vote from their own phone.
          Chairs use the chair code to run the room, and faculty advisors can follow their students.
        </p>
      </div>
    }>
      <JoinPageInner />
    </Suspense>
  );
}
