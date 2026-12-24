'use client';

import { firstChairName } from '@/lib/crisis/staffChatName';
import Loader from '@/components/Loader';
import { openAuth } from '@/lib/authModal';
import { tl } from '@/lib/inlineLocale';
import { SESSION_LANGUAGES } from '@/lib/sessionLanguages';
import React, { use, useEffect, useState, useRef, useCallback, useMemo, Suspense } from 'react';
import SessionsHeaderLogo from '@/components/SessionsHeaderLogo';
import { FileText, MessageCircle, MessageSquare, Clock, Mic2, Languages, LogOut, Check, FolderOpen, Hand, Link as LinkIcon, Paperclip } from 'lucide-react';
import { OUTFIT, Emoji3D } from '@/components/neu';
import {
  DelegateStyles, DG, LIFT, Panel, SectionLabel, FlagDisc, FlagOrdinalDisc, StatRow,
  RollCallSwitch, ChunkyButton, SquareButton, QueueRow, Sheet, Equalizer,
  useMeasuredSize, useFitCount, ordinalSuffixFor, arcInset,
} from '@/components/delegate/DelegateUI';
import { useSearchParams, useRouter } from 'next/navigation';
import { useT, useLanguage } from '@/contexts/LanguageContext';
import LanguageRequestDialog from '@/components/LanguageRequestDialog';
import { Committee, CaucusState, Delegate, DocumentType, SpeakingLogEntry, DelegateStatus } from '@/lib/types';
import ChatPanel from '@/components/ChatPanel';
import { selectDelegateTips } from '@/lib/delegateTips';
import { getCountryByName, getCountryDisplayName, matchesCountryQuery } from '@/lib/countries';
import { SeatArtProvider } from '@/components/SeatFlag';
import { SeatCircleFlag } from '@/components/CircleFlag';
import { getCommitteeDisplayName } from '@/lib/presetNames';
import { supabase } from '@/lib/supabase';
import CowDelegationBoard from '@/components/CowDelegationBoard';
import SeatName from '@/components/SeatName';
import ChatDisabledNotice from '@/components/ChatDisabledNotice';
import { getCommitteeFlags, sponsorLabel, motionNames } from '@/lib/committeeFlags';
import { floorName } from '@/lib/floorName';
import { docName, docCount, docLimit, docLimitReached } from '@/lib/docNames';
import { chatUnreadTotal, mergeMessagesById } from '@/lib/chatConversations';
import { useBroadcastHistory } from '@/lib/broadcastHistory';
import { withBroadcastMessages, secretariatUnread } from '@/lib/broadcastMessages';
import DelegateBroadcastCards from '@/components/delegate/DelegateBroadcastCards';
import SeatGroupTag from '@/components/SeatGroupTag';
import { loadChatReadCounts, saveChatReadCounts } from '@/lib/chatReadKey';
import { startSessionSync, rowFields, withCurrentSpeaker, withLists, type ConnectionState } from '@/lib/sessionSync';
import { withRoomOrderQueue, roomOrderNumber, isRoomOrderCaucus, ROOM_ORDER_ID_PREFIX } from '@/lib/roomOrderQueue';
import ConnectionPill from '@/components/ConnectionPill';
import { useModeratorAway } from '@/lib/useModeratorAway';
import CaucusProposer from '@/components/CaucusProposer';
import {
  getCommitteeByCodeWithRetry,
  // Explicitly sanctioned on this surface: a pure reader over the committee row,
  // no store, no localStorage (see its comment banner in committeeService).
  caucusRemainingNow,
  moderatedCaucusRemainingNow,
  addDocument as addDocumentInDB,
  requestSeatAdmission,
  readJoinRequestStatus,
  requestGslSpot,
  setDelegateStatus as setDelegateStatusInDB,
} from '@/lib/committeeService';
import { serverNow } from '@/lib/serverClock';
import { useAuth } from '@/components/AuthProvider';
import { claimDelegateSeat, leaveDelegateSeat, seatKey } from '@/lib/seatClaims';
import { seatKickTopic } from '@/lib/sessionParticipants';
import { readDelegateAllowance, recordDelegateAllowance, type DelegateAllowance, type AllowanceKind } from '@/lib/delegateAllowance';
import { useDelegateIdleLogout, markDelegateActivity } from '@/lib/delegateIdle';
import DelegateIdleWarning from '@/components/delegate/DelegateIdleWarning';
import DeviceBallotScreen from '@/components/delegate/DeviceBallotScreen';
import { safeStorageKey } from '@/lib/storageKey';
import { initialAdmission, writeAdmission, clearAdmission, newRequestId, type AdmissionRecord } from '@/lib/seatAdmission';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import PdfViewer, { type PdfZoom } from '@/components/documents/PdfViewer';

// ── Helpers ───────────────────────────────────────────────────────────────────
function abbreviateCommitteeName(name: string): string {
  return name
    .replace(/\bUN\s+Security\s+Council\b/gi, 'UNSC')
    .replace(/\bUN\s+General\s+Assembly\b/gi, 'UNGA')
    .replace(/\bUN\s+Human\s+Rights\s+Council\b/gi, 'UNHRC')
    .replace(/United Nations Security Council/gi, 'UNSC')
    .replace(/Security Council/gi, 'UNSC')
    .replace(/United Nations General Assembly/gi, 'UNGA')
    .replace(/General Assembly/gi, 'UNGA')
    .replace(/United Nations Human Rights Council/gi, 'UNHRC')
    .replace(/Human Rights Council/gi, 'HRC')
    .replace(/^UN\s+/i, '');
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function GavelLoader() {
  const t = useT();
  return (
    <div className="min-h-screen bg-[#EDE7D8] flex flex-col items-center justify-center gap-4">
      <Loader size={72} label={t('session_loading_label')} />
      <p className="text-[#9A8A78] text-sm font-mono tracking-widest">{t('session_loading')}</p>
    </div>
  );
}

/** Full-screen stop for the seat guard: taken, reserved, sign in, or could not check.
 *  Mobile-first like the rest of this page, with one primary action and a way back. */
function SeatGateScreen({ title, body, primaryLabel, onPrimary, backLabel, onBack }: {
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary: () => void;
  backLabel?: string;
  onBack?: () => void;
}) {
  return (
    <div className="min-h-dvh flex items-center justify-center px-6" style={{ background: DG.ivory }}>
      <DelegateStyles />
      <Panel className="dgv-rise w-full max-w-sm text-center">
        <h1 style={{ margin: 0, fontFamily: OUTFIT, fontSize: 24, fontWeight: 900, color: DG.forest }}>{title}</h1>
        <p style={{ margin: '10px 0 20px', fontFamily: OUTFIT, fontSize: 14, lineHeight: 1.55, color: DG.body }}>{body}</p>
        <ChunkyButton onClick={onPrimary}>{primaryLabel}</ChunkyButton>
        {backLabel && onBack && (
          <button
            type="button"
            onClick={onBack}
            className="focus:outline-none"
            style={{ display: 'block', margin: '14px auto 0', padding: '8px 12px', background: 'none', border: 'none', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, letterSpacing: '0.06em', color: DG.forest, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}
          >
            {backLabel}
          </button>
        )}
      </Panel>
    </div>
  );
}

/** Inline 1em mark beside a delegation name. A component rather than the old
 *  `flagFor()` call so it can read the seat's crest off <SeatArtProvider>. */
function SeatMark({ country }: { country: string }) {
  return (
    <SeatCircleFlag country={country} size={16} decorative className="inline-block align-[-0.15em]" />
  );
}

function autoDocCode(type: DocumentType, existingDocs: { type: DocumentType }[]): string {
  const prefix = type === 'working-paper' ? 'WP' : 'DR';
  const sep = type === 'working-paper' ? '.' : '/';
  const sameType = existingDocs.filter((d) => d.type === type);
  return `${prefix} 1${sep}${sameType.length + 1}`;
}

// How long a locally-written delegate status stays pinned against an incoming refetch before
// control goes back to the DB row. Same number as the chair page's STATUS_PIN_TTL_MS — both
// are the backstop for a status write that never lands, and the two surfaces should not give
// up at different moments.
const STATUS_PIN_TTL_MS = 8000;

// Rate limit key in localStorage
function getRateLimitKey(committeeId: string, country: string): string {
  return `status-changes:${committeeId}:${country}`;
}

function getStatusChangeTimes(committeeId: string, country: string): number[] {
  try {
    const raw = localStorage.getItem(getRateLimitKey(committeeId, country));
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

function recordStatusChange(committeeId: string, country: string): void {
  const key = getRateLimitKey(committeeId, country);
  const now = Date.now();
  const THREE_HOURS = 3 * 60 * 60 * 1000;
  const recent = getStatusChangeTimes(committeeId, country).filter((t) => now - t < THREE_HOURS);
  localStorage.setItem(key, JSON.stringify([...recent, now]));
}

// Give back the slot burned by a status change whose DB write was rejected. Pops the most
// recent timestamp only — the optimistic `recordStatusChange` stays where it is (moving it
// behind an await would reopen the double-click hole it exists to close).
function refundStatusChange(committeeId: string, country: string): void {
  try {
    const key = getRateLimitKey(committeeId, country);
    const now = Date.now();
    const THREE_HOURS = 3 * 60 * 60 * 1000;
    const recent = getStatusChangeTimes(committeeId, country).filter((t) => now - t < THREE_HOURS);
    recent.pop();
    localStorage.setItem(key, JSON.stringify(recent));
  } catch {}
}

function statusChangesRemaining(committeeId: string, country: string): number {
  const now = Date.now();
  const THREE_HOURS = 3 * 60 * 60 * 1000;
  const recent = getStatusChangeTimes(committeeId, country).filter((t) => now - t < THREE_HOURS);
  return Math.max(0, 3 - recent.length);
}

// ── GSL request cooldowns ────────────────────────────────────────────────────
// Two independent clocks on the "request to speak" button, both persisted so a
// reload cannot be used to skip either one:
//
//  • GSL_RETRY_MS — how long a delegate waits on a chair who has not acted. The
//    request stays pending the whole time; this only re-enables the button so a
//    delegate whose request was quietly ignored is not stuck forever.
//  • GSL_DENIED_MS — the lockout after a chair actually says no. Without it,
//    "Request Again" is a spam button pointed at the dais.
//
// Keyed per committee AND per country, exactly like the status-change limiter
// above: one browser can hold two delegations (a shared laptop), and the two
// must not share a cooldown.
const GSL_RETRY_MS = 60 * 1000;
const GSL_DENIED_MS = 15 * 60 * 1000;
// How long to wait before believing a vanished request was actually refused.
// An approval writes speakers_list and deletes the motion separately, so the
// delegate briefly looks refused when the delete arrives first; this outlasts
// that gap without being long enough for a real refusal to feel unacknowledged.
const GSL_DENIAL_GRACE_MS = 2500;

type GslCooldown = { requestedAt?: number; deniedAt?: number };

function getGslCooldownKey(committeeId: string, country: string): string {
  return `gsl-request:${committeeId}:${country}`;
}

function readGslCooldown(committeeId: string, country: string): GslCooldown {
  try {
    const raw = localStorage.getItem(getGslCooldownKey(committeeId, country));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? (parsed as GslCooldown) : {};
  } catch { return {}; }
}

function writeGslCooldown(committeeId: string, country: string, value: GslCooldown): void {
  try {
    const key = getGslCooldownKey(committeeId, country);
    if (!value.requestedAt && !value.deniedAt) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

/** ms left on the post-denial lockout, 0 when it is not running. */
function gslDeniedRemaining(cd: GslCooldown, now: number): number {
  if (!cd.deniedAt) return 0;
  return Math.max(0, GSL_DENIED_MS - (now - cd.deniedAt));
}

/** ms left before an unanswered request may be re-sent, 0 once it has elapsed. */
function gslRetryRemaining(cd: GslCooldown, now: number): number {
  if (!cd.requestedAt) return 0;
  return Math.max(0, GSL_RETRY_MS - (now - cd.requestedAt));
}

/** "14 min" / "45 s", coarse on purpose: this is a wait, not a stopwatch. The units are
 *  translated keys (delegate_wait_min / delegate_wait_sec), never English glued into a
 *  translated sentence. */
function formatCooldown(ms: number, t: ReturnType<typeof useT>): string {
  const secs = Math.ceil(ms / 1000);
  return secs >= 60 ? t('delegate_wait_min', { n: Math.ceil(secs / 60) }) : t('delegate_wait_sec', { n: secs });
}

// Speaking log parsing — only SPEECH events (the channel now also carries motion/RTR/manual
// events, which must not be counted as speeches in the speaking history).
function parseSpeakingLogs(messages: Committee['messages']): SpeakingLogEntry[] {
  return (messages ?? [])
    .filter((m) => m.sender === '__system__' && m.recipient === '__log__' && m.content.startsWith('__log__:'))
    .map((m) => {
      try { return JSON.parse(m.content.slice('__log__:'.length)) as SpeakingLogEntry & { type?: string }; }
      catch { return null; }
    })
    .filter((e): e is SpeakingLogEntry & { type?: string } =>
      !!e && (!e.type || e.type === 'speech') && typeof e.seconds === 'number')
    .map((e) => e as SpeakingLogEntry);
}

// The same delegation, whatever its case or outer spaces: the seat claim matches this way
// (seatKey, src/lib/seatClaims.ts), so this page must too, or a seat the server lets in
// finds no roster row and every button goes dead.
function sameSeat(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return seatKey(a) === seatKey(b);
}

// Tips no longer live here. They are chosen in `selectDelegateTips`
// (src/lib/delegateTips.ts) from this delegation's own per-source ledger, so a
// delegate is coached on the categories they are actually short on. Points come
// straight from the shared objective scorer, which stays the single source of truth.

// ── Co-Sponsors input ─────────────────────────────────────────────────────────
function SponsorsInput({
  committee,
  myCountry,
  value,
  onChange,
}: {
  committee: Committee;
  myCountry: string;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const t = useT();
  const { language } = useLanguage();
  const [query, setQuery] = useState('');
  const allCountries = committee.delegates.map((d) => d.country).filter((c) => c !== myCountry);
  const matches = query.trim()
    ? allCountries.filter((c) => matchesCountryQuery(c, query.trim(), language) && !value.includes(c))
    : [];

  const add = (c: string) => {
    if (!value.includes(c)) onChange([...value, c]);
    setQuery('');
  };

  return (
    /* Holds `committee` already, so it provides its own seat roster rather than
       depending on where in the delegate tree it happens to be mounted. */
    <SeatArtProvider delegates={committee.delegates}>
    <div>
      {/* Selected sponsors tags */}
      <div className="flex flex-wrap gap-1.5 mb-2 min-h-[24px]">
        <span className="inline-flex items-center gap-1 text-xs bg-[#1B3828]/20 border border-[#1B3828]/30 text-[#6A5A4A] rounded-full px-2.5 py-0.5 font-medium">
          {<SeatMark country={myCountry} />} {getCountryDisplayName(myCountry, language)} <span className="text-[#9A8A78] ms-0.5">{tl(language, 'il_you_paren')}</span>
        </span>
        {value.map((c) => (
          <span key={c} className="inline-flex items-center gap-1 text-xs bg-[#FAF8F3] border border-[#DDD4C0] text-[#6A5A4A] rounded-full px-2.5 py-0.5">
            {<SeatMark country={c} />} {getCountryDisplayName(c, language)}
            {/* A 32px hit box around the small ×: the negative margins keep the chip its size. */}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== c))}
              aria-label={t('delegate_doc_remove_sponsor', { country: getCountryDisplayName(c, language) })}
              title={t('delegate_doc_remove_sponsor', { country: getCountryDisplayName(c, language) })}
              className="-my-2 -me-2.5 ms-0 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9A8A78] hover:text-red-400 font-bold leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]">×</button>
          </span>
        ))}
      </div>
      {/* Input */}
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches.length > 0) { e.preventDefault(); add(matches[0]); }
            if (e.key === 'Backspace' && !query && value.length > 0) onChange(value.slice(0, -1));
          }}
          placeholder={t('delegate_doc_cosponsor_placeholder')}
          className="w-full bg-[#FAF8F3] border border-[#DDD4C0] rounded-lg px-3 py-2 text-[#1C1410] text-base sm:text-sm focus:outline-none focus:border-[#1B3828] placeholder-[#9A8A78]"
        />
        {matches.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-[#FAF8F3] border border-[#DDD4C0] rounded-xl overflow-hidden z-20 shadow-xl max-h-40 overflow-y-auto">
            {matches.slice(0, 8).map((c, i) => (
              <button
                key={c}
                onMouseDown={(e) => { e.preventDefault(); add(c); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-start transition-colors ${i === 0 ? 'bg-[#DDD4C0] text-[#1C1410]' : 'text-[#6A5A4A] hover:bg-[#DDD4C0]'}`}
              >
                {<SeatMark country={c} />} {getCountryDisplayName(c, language)}
                {i === 0 && <span className="ms-auto text-xs text-[#9A8A78]">{t('delegate_enter_hint')}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
    </SeatArtProvider>
  );
}

// ── Inline PDF Viewer ─────────────────────────────────────────────────────────
/* A bare <iframe> could not show a PDF on phones (Android Chrome renders
   nothing, iOS one page that does not scroll) and gave no way to open the
   file. The shared pdf.js viewer draws every page (it falls back to the
   iframe itself), and "Open" always hands the file to the phone's own viewer. */
function InlinePdfViewer({ fileUrl, fileName }: { fileUrl: string; fileName: string }) {
  const t = useT();
  const [show, setShow] = useState(false);
  const [zoom, setZoom] = useState<PdfZoom>('fit');
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-expanded={show}
          className="min-h-[44px] min-w-0 flex-1 text-start text-xs transition-colors focus:outline-none [overflow-wrap:anywhere]"
          style={{ color: '#1B3828' }}
        >
          <Paperclip size={13} strokeWidth={1.75} aria-hidden="true" className="inline-block align-[-2px] me-1" />{fileName} {show ? '▲' : '▼'}
        </button>
        <a
          href={fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('delegate_doc_open_label').replace('{name}', fileName)}
          className="inline-flex min-h-[44px] shrink-0 items-center px-2 text-xs font-bold underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] rounded-md"
          style={{ color: '#1B3828' }}
        >
          {t('delegate_doc_open')}
        </a>
      </div>
      {show && (
        <PdfViewer url={fileUrl} title={fileName} fileName={fileName} zoom={zoom} onZoomChange={setZoom} compact
          className="relative w-full h-[420px] rounded-lg overflow-hidden border border-[#DDD4C0]" />
      )}
    </div>
  );
}

/* A document's link lives in `content` (there is no link column). The delegate
   list rendered fileUrl only, so a link pasted by anyone — chair or delegate —
   was invisible to every delegate in the room. */
function docLinkHref(content?: string): string | null {
  const v = (content ?? '').trim();
  return /^https?:\/\//i.test(v) ? v : null;
}

function DocLinkRow({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="focus:outline-none"
      style={{
        alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6,
        fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: DG.forest, textDecoration: 'underline',
      }}
    >
      <LinkIcon size={14} strokeWidth={1.5} aria-hidden style={{ flexShrink: 0 }} /> {label}
    </a>
  );
}

// ── Documents Tab ─────────────────────────────────────────────────────────────
function DelegateDocumentsTab({ committee, country }: { committee: Committee; country: string }) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [docType, setDocType] = useState<DocumentType>('working-paper');
  const [coSponsors, setCoSponsors] = useState<string[]>([]);
  /* The delegate form hardcoded content: '' and had no link field at all, so a
     delegate working in Google Docs had nowhere to put the document. The chair's
     SubmitForm writes the link into the same `content` column — there is no
     dedicated link column and we must not add one. */
  const [link, setLink] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  /* A failed attachment used to be console-only, so the button just snapped
     back to "Attach file" and the delegate had no idea why. */
  const [uploadError, setUploadError] = useState(false);
  /* Pre-flight rejection (wrong type or too big). Kept apart from uploadError so
     the delegate is told the file was never sent, not that the network failed. */
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Submission limits were only ever enforced in the chair's DocumentsModal, which
  // read them from the localStorage settings store. The delegate page never hydrates
  // that store, so the delegates the cap was aimed at could submit without bound.
  // docLimitReached reads committee.dbSettings, so both paths now agree.
  const existingCount = docCount(committee, docType);
  const limit = docLimit(committee, docType);
  const limitReached = docLimitReached(committee, docType);

  // Upload the PDF to Supabase Storage and store only the public URL — NOT the file bytes.
  // Previously this used FileReader.readAsDataURL, base64-inlining the whole PDF into the
  // documents row. That row is pulled by getCommitteeByCode on every realtime refetch, so a
  // single attachment fanned out (clients × events) MBs of egress. Mirrors DocumentsModal.
  const uploadFile = async (file: File) => {
    setFileName(file.name);
    setUploading(true);
    try {
      const path = safeStorageKey(committee.id, String(Date.now()), file.name);
      // NO upsert. The bucket grants anon INSERT but not UPDATE, and `upsert: true`
      // needs both — every attachment was being refused with a 403 that only
      // reached the console, so the button silently snapped back to "Attach file".
      // Granting anon UPDATE would have been the wrong fix: it would let anyone
      // overwrite any existing document in any committee. The path already carries
      // Date.now(), so there is nothing to upsert over.
      const { error } = await supabase.storage.from('session-documents').upload(path, file);
      if (error) {
        console.error('Storage upload error:', error);
        setFileName(null);
        setUploadError(true);
        return;
      }
      setUploadError(false);
      const { data } = supabase.storage.from('session-documents').getPublicUrl(path);
      setFileUrl(data.publicUrl);
    } finally {
      setUploading(false);
    }
  };

  /* Pre-flight. The bucket rejects non-PDFs and anything over 25 MB, and that
     rejection only ever reached the delegate as the generic upload-failed line,
     which reads like a connection problem. Check both here, before the request.
     The message is composed from the file's own name and size plus a symbolic
     rule so it stays readable in every locale without a new translation key. */
  const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
  const FILE_RULE = 'PDF ≤ 25 MB';
  const acceptFile = async (file: File | null | undefined) => {
    if (!file) return;
    const isPdf = file.type
      ? file.type === 'application/pdf'
      : file.name.toLowerCase().endsWith('.pdf');
    // Reset the input on rejection, or re-picking the same file fires no change event.
    const reject = (msg: string) => {
      setUploadError(false);
      setFileError(msg);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    if (!isPdf) {
      reject(`${file.name} · ${FILE_RULE}`);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      reject(`${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB · ${FILE_RULE}`);
      return;
    }
    setFileError(null);
    await uploadFile(file);
  };

  const clearFile = () => {
    setFileName(null);
    setFileUrl(null);
    setUploadError(false);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async () => {
    if (!title.trim() || sending || uploading || limitReached) return;
    markDelegateActivity();
    setSending(true);
    // V-6: the insert result is checked. A failure keeps the form filled and says so,
    // instead of clearing it and showing "submitted". The code sent here is only a
    // placeholder: the database trigger assigns the real WP-n / DR-n under a lock.
    const saved = await addDocumentInDB(committee.id, {
      type: docType,
      docCode: autoDocCode(docType, committee.documents ?? []),
      title: title.trim(),
      sponsors: [country, ...coSponsors],
      content: link.trim(),
      status: 'submitted',
      ...(fileUrl && fileName ? { fileUrl, fileName } : {}),
    }, committee.code);
    if (!saved) {
      setSubmitFailed(true);
      setSending(false);
      return;
    }
    setSubmitFailed(false);
    setTitle('');
    setCoSponsors([]);
    setLink('');
    setFileName(null);
    setFileUrl(null);
    setUploadError(false);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setSubmitted(true);
    setSending(false);
    setTimeout(() => setSubmitted(false), 3000);
  };

  return (
    <div className="w-full max-w-2xl mx-auto space-y-4">
      <h2 className="text-lg font-black tracking-wide" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>{t('delegate_doc_submit_heading')}</h2>
      {submitted && (
        <div className="rounded-xl p-3 text-sm font-semibold" style={{ backgroundColor: 'rgba(27,56,40,0.1)', border: '1px solid rgba(27,56,40,0.3)', color: '#1B3828' }}>
          {t('delegate_doc_submitted_success')}
        </div>
      )}
      {submitFailed && (
        <div role="alert" className="rounded-xl p-3 text-sm font-semibold" style={{ backgroundColor: 'rgba(139,32,32,0.08)', border: '1px solid rgba(139,32,32,0.3)', color: '#8B2020' }}>
          {t('documents_submit_failed')}
        </div>
      )}
      <div className="bg-[#EDE7D8] border border-[#DDD4C0] rounded-xl p-4 space-y-4">
        {/* Type selector */}
        <div>
          <label className="text-xs font-bold mb-1.5 block" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>{t('delegate_doc_type_label')}</label>
          <div className="flex gap-2">
            {(['working-paper', 'draft-resolution'] as DocumentType[]).map((dt) => (
              <button key={dt} onClick={() => setDocType(dt)}
                className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-colors ${docType === dt ? 'bg-[#DDD4C0] border-[#1B3828] text-[#1C1410]' : 'bg-[#FAF8F3] border-[#DDD4C0] text-[#6A5A4A] hover:border-[#1B3828]'}`}>
                {docName(committee, dt, 'singular', dt === 'working-paper' ? t('delegate_doc_type_wp') : t('delegate_doc_type_dr'))}
              </button>
            ))}
          </div>
        </div>

        {/* Title */}
        <div>
          <label className="text-xs font-bold mb-1.5 block" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>{t('delegate_doc_title_label')}</label>
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder={t('delegate_doc_title_placeholder')}
            className="w-full bg-[#FAF8F3] border border-[#DDD4C0] rounded-lg px-3 py-2 text-[#1C1410] text-base sm:text-sm focus:outline-none focus:border-[#1B3828]" />
        </div>

        {/* Co-sponsors */}
        <div>
          <label className="text-xs font-bold mb-1.5 block" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>
            {sponsorLabel(committee, t('delegate_doc_sponsors_label'))} <span className="font-normal" style={{ color: '#9A8A78' }}>{t('delegate_doc_sponsors_auto')}</span>
          </label>
          <SponsorsInput committee={committee} myCountry={country} value={coSponsors} onChange={setCoSponsors} />
        </div>

        {/* Google Docs link — same `content` column the chair's form writes */}
        <div>
          <label className="text-xs font-bold mb-1.5 block" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>
            {t('documents_google_docs_label')} <span className="font-normal" style={{ color: '#9A8A78' }}>({t('documents_google_docs_optional')})</span>
          </label>
          <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)}
            placeholder="https://docs.google.com/..."
            className="w-full bg-[#FAF8F3] border border-[#DDD4C0] rounded-lg px-3 py-2 text-[#1C1410] text-base sm:text-sm placeholder-[#9A8A78] focus:outline-none focus:border-[#1B3828] transition-colors" />
        </div>

        {/* File — a real dropzone, not a text button. The old "+ Attach file"
            link read as if there were no upload here at all. */}
        <div>
          <label className="text-xs font-bold mb-1.5 block" style={{ color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>{t('delegate_doc_attachment_label')} <span className="font-normal" style={{ color: '#9A8A78' }}>{t('delegate_doc_attachment_optional')}</span></label>
          {fileName || uploading ? (
            <div className="flex items-center gap-2 bg-[#FAF8F3] border border-[#DDD4C0] rounded-xl px-3 py-3">
              <span className="text-sm text-[#1C1410] flex-1 min-w-0 truncate flex items-center gap-2" title={fileName || undefined}>
                {uploading
                  ? <><span className="w-3.5 h-3.5 border-2 border-[#1B3828] border-t-transparent rounded-full animate-spin shrink-0" /> {fileName}</>
                  : <><Paperclip size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />{fileName}</>}
              </span>
              {!uploading && (
                <button type="button" onClick={clearFile} aria-label={t('delegate_doc_remove')} title={t('delegate_doc_remove')}
                  className="-my-3 -me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm text-[#9A8A78] hover:text-red-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]">✕</button>
              )}
            </div>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInputRef.current?.click(); } }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={async (e) => { e.preventDefault(); setDragging(false); await acceptFile(e.dataTransfer.files?.[0]); }}
              className={`w-full border border-dashed rounded-xl px-4 py-5 text-sm text-center cursor-pointer select-none transition-colors focus:outline-none ${
                dragging
                  ? 'border-[#1B3828] bg-[#1B3828]/10 text-[#1B3828]'
                  : 'bg-[#FAF8F3] border-[#DDD4C0] hover:border-[#1B3828] text-[#9A8A78] hover:text-[#6A5A4A]'
              }`}
            >
              <Paperclip size={22} strokeWidth={1.5} aria-hidden="true" className="mx-auto mb-1 block" />
              {/* The shared key is prefixed "+ " for a text button in all four
                  locales; the dropzone has its own glyph, so drop the prefix. */}
              <span className="font-semibold">{t('documents_upload_pdf').replace(/^\+\s*/, '')}</span>
              <span className="block text-xs mt-1" style={{ color: '#9A8A78' }}>{FILE_RULE}</span>
            </div>
          )}
          {fileError && (
            <p className="text-xs mt-1.5" style={{ color: '#8B2020' }}>
              ⚠ {fileError}
            </p>
          )}
          {uploadError && (
            <p className="text-xs mt-1.5" style={{ color: '#8B2020' }}>
              {t('delegate_doc_upload_failed')}
            </p>
          )}
          <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden"
            onChange={async (e) => { await acceptFile(e.target.files?.[0]); }} />
        </div>

        {limitReached && (
          <p className="text-xs text-center" style={{ color: '#8B2020' }}>
            {t('documents_limit_exceeded')
              .replace('{current}', String(existingCount))
              .replace('{limit}', String(limit))
              .replace('{type}', docName(committee, docType, 'plural', docType === 'working-paper' ? t('documents_type_wp') : t('documents_type_dr')))}
          </p>
        )}
        {(() => {
          const disabled = !title.trim() || sending || uploading || limitReached;
          return (
            <button onClick={handleSubmit} disabled={disabled}
              className="w-full text-white py-3 rounded-xl text-sm font-black transition-colors focus:outline-none"
              style={{ backgroundColor: disabled ? '#DDD4C0' : '#1B3828', color: disabled ? '#9A8A78' : 'white', letterSpacing: '0.05em' }}>
              {limitReached
                ? t('documents_limit_reached').replace('{current}', String(existingCount)).replace('{limit}', String(limit))
                : sending ? t('delegate_doc_submitting') : t('delegate_doc_submit_to_chair')}
            </button>
          );
        })()}
      </div>

    </div>
  );
}

// ── Statistics Tab ────────────────────────────────────────────────────────────
/**
 * Speeches only. Points, the category ledger, the by-time rank, the leaderboard and the
 * chair's factor recap are all deliberately gone: a delegate sees WHAT they said, under
 * which topic or motion, and for how long. Nothing on this tab states a score or a rating.
 * The coaching tips stay, because guidance never states a number or a rank.
 */
function StatisticsTab({ committee, country }: { committee: Committee; country: string }) {
  const { language } = useLanguage();
  const t = useT();
  // Guidance never states a number or a rank, so it survives the removal of the score UI.
  // The one key that would surface a scoring-config label a delegate cannot otherwise see
  // (`delegate_tip_custom_source`) is suppressed inside the selector.
  const tips = selectDelegateTips(committee, country, language, t);
  // Renamed / localized motion labels, read off the committee row (never getSettings here).
  const mn = motionNames(committee, language);

  // Newest first. Reverse first so entries that share (or lack) a timestamp keep a stable
  // newest-first order under the sort rather than falling back to chronological.
  // Memoised on the messages array (never mutated in place, AGENTS.md scoring), so the
  // board's caucus clock re-rendering this sheet does not re-parse every message.
  const messages = committee.messages;
  const myLogs = useMemo(() => parseSpeakingLogs(messages)
    .filter((l) => sameSeat(l.country, country))
    .slice()
    .reverse()
    .sort((a, b) => (b.timestamp ?? '').localeCompare(a.timestamp ?? '')), [messages, country]);
  const totalSeconds = myLogs.reduce((s, l) => s + l.seconds, 0);

  const contextLabel = (ctx: SpeakingLogEntry['context']): string => {
    if (ctx === 'moderated-caucus') return mn.moderated;
    if (ctx === 'unmoderated-caucus') return mn.unmoderated;
    if (ctx === 'tour-de-table') return mn.tour;
    return floorName(committee, t('delegate_gsl_fallback'));
  };

  // The chair's factor ratings are deliberately NOT shown here. CLAUDE.md section 2 is
  // explicit that a delegate never sees chair notes, factor ratings or nominations before
  // publication, and this panel showed them by default: `hideScoresFromDelegates` defaulted
  // to false, so the only thing standing between a delegate and their chair's private
  // marks was a setting almost nobody found. The panel and the setting are both gone.
  // Awards are the sanctioned way a rating becomes something a delegate can see.

  const num: React.CSSProperties = { fontVariantNumeric: 'tabular-nums' };

  return (
    <div className="w-full max-w-2xl mx-auto" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Compact summary — count + total time, nothing scored */}
      <Panel style={{ display: 'flex', gap: 12 }}>
        {[
          { value: String(myLogs.length), label: t('delegate_speeches_label') },
          { value: formatTime(totalSeconds), label: t('delegate_total_time_label') },
        ].map((s) => (
          <div key={s.label} style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
            <div style={{ ...num, fontFamily: OUTFIT, fontSize: 28, fontWeight: 900, color: DG.forest, lineHeight: 1.1 }}>
              {s.value}
            </div>
            <div style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: DG.faint, marginTop: 2 }}>
              {s.label}
            </div>
          </div>
        ))}
      </Panel>

      {/* Every speech: what it was under, and how long it ran */}
      <Panel style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SectionLabel>{t('delegate_speaking_history')}</SectionLabel>
        {myLogs.length === 0 ? (
          <p style={{ margin: 0, padding: '10px 0', textAlign: 'center', fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, color: DG.faint }}>
            {t('delegate_no_speeches')}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {myLogs.map((l, i) => (
              <div
                key={`${l.timestamp ?? ''}-${i}`}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  background: DG.cream, borderRadius: 14, padding: '10px 12px',
                  border: `1px solid ${DG.hairline}`,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    className="text-start"
                    style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: DG.ink, lineHeight: 1.25, overflowWrap: 'anywhere' }}
                  >
                    {l.topic || contextLabel(l.context)}
                  </div>
                  <div
                    className="text-start"
                    style={{ marginTop: 2, fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: DG.deepGold }}
                  >
                    {contextLabel(l.context)}
                  </div>
                </div>
                <span style={{ ...num, flexShrink: 0, fontFamily: OUTFIT, fontSize: 15, fontWeight: 800, color: DG.forest }}>
                  {formatTime(l.seconds)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Tips */}
      {tips.length > 0 && (
        <Panel style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SectionLabel>{t('delegate_tips_header_plain')}</SectionLabel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tips.map((tip) => (
              <div key={tip.key} className="text-start" style={{ display: 'flex', gap: 8, fontFamily: OUTFIT, fontSize: 13, color: DG.body, lineHeight: 1.4 }}>
                <span style={{ flexShrink: 0, color: DG.deepGold }}>&rarr;</span>
                <span>{tip.text}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}

// ── Main Delegate Session ─────────────────────────────────────────────────────
/** The tabs are gone: every secondary surface is now a bottom sheet. */
type DelegateSheet = null | 'stats' | 'documents' | 'chat' | 'queue';

// ── Live caucus clock ─────────────────────────────────────────────────────────
// Re-seeds whenever the anchor OR the anchored value changes (start, pause, extend,
// speaker advance), and ticks only while the anchor is set: a null `totalStartedAt` IS
// the paused signal. Recomputed from the anchor each second instead of decremented, so a
// backgrounded phone catches up on wake. A moderated caucus total is speaking time: it
// stops when the speaker's clock reaches zero, read from the same current_speaker anchor
// (moderatedCaucusRemainingNow), so this phone stops with the chair even before the
// chair's re-anchor write arrives. Its own component so only it re-renders per second.
// Reader only: it NEVER writes (MUST NEVER HAPPEN #4).
function LiveCaucusClock({ caucus, moderated, speakerBase, speakerStartedAt }: {
  caucus: CaucusState;
  moderated: boolean;
  speakerBase: number;
  speakerStartedAt: string | null;
}) {
  const anchor = caucus.totalStartedAt ?? null;
  const anchoredRemaining = caucus.remainingTime ?? null;
  // A tick only while the anchor runs; the seconds are derived from the anchor on every
  // render, so a new anchor, a pause or a speaker change shows at once without a tick.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!anchor) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [anchor]);
  const pair = anchoredRemaining === null
    ? null
    : ({ remainingTime: anchoredRemaining, totalStartedAt: anchor } as CaucusState);
  const seconds = moderated
    ? moderatedCaucusRemainingNow(pair, speakerBase, speakerStartedAt)
    : caucusRemainingNow(pair);
  return (
    <>
      <div style={{ fontFamily: OUTFIT, fontSize: 'clamp(26px, 8vw, 44px)', fontWeight: 900, color: DG.ink, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
        {formatTime(seconds)}
      </div>
      <div style={{ marginTop: 8, height: 8, borderRadius: 999, background: DG.ivory, boxShadow: LIFT.inSm, overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: 999, background: DG.forest, width: `${caucus.totalTime > 0 ? Math.max(0, Math.min(100, (seconds / caucus.totalTime) * 100)) : 0}%` }} />
      </div>
    </>
  );
}

function DelegateSessionInner({ params }: { params: Promise<{ code: string }> }) {
  const t = useT();
  const { language, setLanguage } = useLanguage();
  const { code } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  // The seat as the URL spells it. Only the first render (before the room is read) uses it
  // raw: `country` below is the ROOM's spelling once the roster row is matched.
  const urlCountry = searchParams.get('country') || '';

  const { user, session, loading: authLoading, signOut } = useAuth();
  // Seat guard state, 'checking' until claim_delegate_seat answers (see the effect below).
  // 'taken' = someone else holds this seat; 'denied' = a reserved seat this account is not
  // allocated to; 'signin' = a reserved seat and nobody signed in; 'error' = could not ask;
  // 'elsewhere' = this ACCOUNT holds the seat on another device, which opened it more
  // recently (one account, one device: see the re-verify effect below).
  // 'kicked' = a chair removed this device from the seat (Settings → People,
  // kick_delegate_seat); the server refuses it this seat for 10 minutes.
  const [accessState, setAccessState] = useState<'checking' | 'allowed' | 'denied' | 'signin' | 'taken' | 'elsewhere' | 'kicked' | 'error'>('checking');
  const [seatRetry, setSeatRetry] = useState(0);
  // The last claim answered 'no_seat' (this country is not on the roster yet). When the
  // chair adds it, the re-verify effect claims it at once instead of up to 90 s later.
  const [seatNoSeat, setSeatNoSeat] = useState(false);
  // The re-verify reads the CURRENT token through this ref, so an hourly token refresh
  // neither restarts its interval nor leaves it sending a stale token.
  const seatAccessTokenRef = useRef<string | null>(null);
  useEffect(() => { seatAccessTokenRef.current = session?.access_token ?? null; }, [session?.access_token]);
  // This seat is not ours: a stop screen is on, and the room feed must come down with it
  // (see the effect beside the loader). 'error' is NOT a verdict, so it is not in here.
  const seatLost = accessState === 'taken' || accessState === 'kicked' || accessState === 'elsewhere'
    || accessState === 'denied' || accessState === 'signin';
  // The live room subscription, so losing the seat can stop it from outside the loader.
  const syncRef = useRef<{ stop: () => void; mark: (slice: 'lists') => void } | null>(null);
  // Losing the seat stopped the room feed and nothing has restarted it yet.
  const feedStoppedRef = useRef(false);

  const [committee, setCommittee] = useState<Committee | null>(null);
  // ONE identity for this phone (23 Oct 2026). The seat is matched case-insensitively, so
  // `?country=france` sits in the room's `France`; every write and every reader on this page
  // (chat sender, sponsors, the device ballot, the join request, the cooldown keys) must use
  // the room's spelling, or chairs see two France threads, a chair's DM never reaches this
  // phone and a paper credits a name that is not on the roster. The URL is rewritten to the
  // room's spelling below, so a reload keeps it.
  const roomSeatCountry = committee?.delegates.find((d) => sameSeat(d.country, urlCountry))?.country ?? null;
  const country = roomSeatCountry ?? urlCountry;
  const countryKey = seatKey(country);
  /* Latest committee, for callbacks that fire on a delay. The delayed denial
     check must re-read CURRENT state, never the closure it was armed in. */
  const committeeRef = useRef<Committee | null>(null);
  const [loading, setLoading] = useState(true);
  // The initial room read failed (after its retries): an inline Retry, never "not found".
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [sheet, setSheet] = useState<DelegateSheet>(null);
  const [docsSection, setDocsSection] = useState<'submit' | 'view'>('submit');
  const [sessionSuspended, setSessionSuspended] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [endedTab, setEndedTab] = useState<'ended' | 'session'>('ended');
  const [hoursRemaining, setHoursRemaining] = useState<number | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [requestLangOpen, setRequestLangOpen] = useState(false);
  const [chatReadCounts, setChatReadCounts] = useState<Record<string, number>>({});
  // Bumped by every `session_broadcasts` realtime event and every catch-up that ends 'done':
  // organiser broadcasts are read again and shown in Everyone as Secretariat messages
  // (src/lib/broadcastMessages.ts). Own state, never the committee; never per second.
  const [broadcastVersion, setBroadcastVersion] = useState(0);

  const committeeIdRef = useRef('');
  const wasEverSuspended = useRef(false);
  // A room that ENDED and was then restarted (owner, 7 Oct 2026: 24 h to undo an accidental
  // End Debate) comes back in `pre-session`, exactly like a resumed suspension, so the phone
  // must show the waiting screen rather than drop straight onto a live board. This ref is the
  // end's half of `wasEverSuspended`.
  const wasEverEnded = useRef(false);
  // Live / Reconnecting / Offline, fed by the session sync (R-4). Refetch sequencing now
  // lives in src/lib/sessionSync.ts, one counter PER SLICE (R-2): the old single counter
  // let a delegates refetch cancel the committees refetch that carried a new caucus.
  const [connection, setConnection] = useState<ConnectionState>('reconnecting');
  // Statuses this delegate has written but not yet seen confirmed by a refetch. Without the
  // pin, ANY snapshot that predates the write — including one triggered by a completely
  // unrelated event (the chair pressing All Present, a phase change) — repaints the
  // roll-call switch with the pre-click status.
  const pendingStatusWrites = useRef<Record<string, { value: DelegateStatus; at: number }>>({});
  // Surfaced beneath the roll-call control when the delegate's own status write is rejected.
  const [statusError, setStatusError] = useState(false);

  // Merge a freshly fetched delegates array over this device's still-unconfirmed status
  // writes. Only rows written here are pinned; every other row is taken from the DB, so a
  // chair's roll call still lands. Each pin releases the moment DB truth agrees with it —
  // or after the TTL, if the write never landed at all.
  const applyPinnedStatuses = (fresh: Delegate[]): Delegate[] => {
    const pins = pendingStatusWrites.current;
    if (Object.keys(pins).length === 0) return fresh;
    const now = Date.now();
    return fresh.map((d) => {
      const pin = pins[d.id];
      if (!pin) return d;
      if (d.status === pin.value || now - pin.at >= STATUS_PIN_TTL_MS) {
        delete pins[d.id];
        return d;
      }
      return { ...d, status: pin.value };
    });
  };

  // Seat admission (src/lib/seatAdmission.ts): with "Join without approval" blocked, every
  // join of this seat from this tab waits for the chair, Present or not. Kept across a
  // reload of this page only; any other way in is a new join.
  const [admission, setAdmission] = useState<AdmissionRecord | null>(() => initialAdmission(code, country));
  const admitted = admission?.state === 'admitted';
  const pendingReqId = admission?.state === 'pending' ? admission.id : null;

  // Join request state
  const [joinRequesting, setJoinRequesting] = useState(false);
  const [joinStatus, setJoinStatus] = useState<DelegateStatus | null>(() => (admission?.state === 'pending' ? admission.desired : null));
  const [joinDenied, setJoinDenied] = useState(false);
  const [joinError, setJoinError] = useState(false);

  // GSL denial state
  const [gslDenied, setGslDenied] = useState(false);
  /** The request to speak on its way to the chair, or the one that never got there. */
  const [gslSend, setGslSend] = useState<'idle' | 'sending' | 'failed'>('idle');
  const prevPendingRef = useRef<Committee['pendingMotions']>([]);
  // Persisted request/denial clocks (see GSL_RETRY_MS / GSL_DENIED_MS above) plus
  // the coarse clock that drives the countdown on the button. The clock only runs
  // while one of the two windows is open, so this is never a permanent 1s
  // re-render of the whole board.
  const [gslCooldown, setGslCooldown] = useState<GslCooldown>({});
  /* Armed when a request vanishes, cancelled if the delegate turns up on the
     list before it fires — see the denial-detection effect. */
  const pendingDenialTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [gslNow, setGslNow] = useState<number>(() => Date.now());
  // The DELEGATION's shared allowance (src/lib/delegateAllowance.ts): every phone of a double
  // delegation reads the same status-change count and request-to-speak clocks from the
  // database. Null until read, and for good once the RPCs answer missing (the SQL is not
  // applied): the per-phone localStorage limits above then stay in charge, as before.
  const [sharedAllowance, setSharedAllowance] = useState<DelegateAllowance | null>(null);
  const sharedAllowanceRef = useRef<DelegateAllowance | null>(null);
  const allowanceMissingRef = useRef(false);
  const gslCooldownRef = useRef<GslCooldown>({});
  const gslClearSentAtRef = useRef(0);
  // Issue order of allowance reads and records: an answer is applied only when nothing issued
  // after it has been applied already, so a slow read never undoes a newer record's count.
  const allowanceIssuedRef = useRef(0);
  const allowanceAppliedRef = useRef(0);
  // The latest countAllowance (defined further down), for the denial effect above it.
  const countAllowanceRef = useRef<((kind: AllowanceKind) => Promise<'ok' | 'limit' | 'local'>) | null>(null);

  // Transient "N status changes remaining" reminder — shown when the delegate
  // actually moves the switch, then faded out. See the footnote block below.
  const [statusFlash, setStatusFlash] = useState(false);
  const statusFlashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (statusFlashTimer.current) clearTimeout(statusFlashTimer.current); }, []);

  // NOTE: this page deliberately holds NO reference to useSettingsStore. It never
  // hydrates that store from the DB, so getSettings() here silently returns
  // DEFAULT_SETTINGS (AGENTS.md rule 14). Every setting this page needs is read
  // as a pure function of the committee row: getCommitteeFlags / sponsorLabel /
  // motionNames (committeeFlags), getScoringConfig (scoring), docName + docLimit
  // (docNames).

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    async function load() {
      // A failed read is not "not found": retried with backoff, then an inline Retry.
      const result = await getCommitteeByCodeWithRetry(code.toUpperCase(), { isCancelled: () => cancelled });
      if (cancelled) return;
      setLoadFailed(result.status === 'error');
      const found = result.status === 'ok' ? result.committee : null;
      setCommittee(found);
      setLoading(false);
      if (found) {
        if (found.endedAt) { wasEverEnded.current = true; setSessionEnded(true); }
        else if (found.suspendedAt) { wasEverSuspended.current = true; setSessionSuspended(true); }
        committeeIdRef.current = found.id;
        // One pipeline for every event (src/lib/sessionSync.ts). Each event refetches ONLY its
        // own slice, coalesced into one trailing fetch (~200 ms) per slice, with a sequence
        // counter PER SLICE, so a caucus accept (4-5 writes at once), a GSL Next or an
        // approve (insert then delete) all land instead of cancelling each other (R-2). The
        // committees event refetches the committee ROW only (PERF-3), messages land straight
        // from the realtime payload, and a failed read is never applied (P-4). This page
        // renders no chair notes, so it does not subscribe to `feedback` (PERF-1). Wake, reconnect and back-online
        // refetch every slice (R-4). Organiser broadcasts (`session_broadcasts`) are bound since
        // 11 Oct 2026: they are Secretariat messages in the Everyone chat. An event only bumps
        // `broadcastVersion` (no slice, outside every debounce); the list has its own state.
        const sync = startSessionSync({
          committeeId: found.id,
          tables: ['committees', 'delegates', 'speakers_list', 'current_speaker', 'motions', 'documents', 'messages', 'session_broadcasts'],
          onEvent: (table) => {
            if (table === 'session_broadcasts') { setBroadcastVersion((v) => v + 1); return true; }
            return false;
          },
          onCatchUp: (phase) => { if (phase === 'done') setBroadcastVersion((v) => v + 1); },
          slices: ['row', 'delegates', 'lists', 'currentSpeaker', 'motions', 'documents', 'messages'],
          onConnection: setConnection,
          // A phone is always passive: jittered, rationed catch-ups.
          passive: () => true,
          onMessage: (m) => setCommittee((prev) => {
            if (!prev) return prev;
            const merged = mergeMessagesById(prev.messages, [m]);
            return merged === prev.messages ? prev : { ...prev, messages: merged };
          }),
          apply: (slice, data) => {
            if (slice === 'row') {
              // Session-state transitions (suspend / end / resume) only ever land on this row.
              const updated = data as Committee;
              if (updated.endedAt) {
                wasEverEnded.current = true;
                setSessionEnded(true);
                setSessionSuspended(false);
              } else if (updated.suspendedAt) {
                wasEverSuspended.current = true;
                setSessionSuspended(true);
                setSessionEnded(false);
              } else if (updated.phase === 'pre-session' && (wasEverSuspended.current || wasEverEnded.current)) {
                // A break OR a restarted end: the dais is taking roll, so the phone waits
                // instead of showing a live board nobody is running yet.
                setSessionSuspended(true);
                setSessionEnded(false);
              } else {
                setSessionEnded(false);
                setSessionSuspended(false);
              }
              // A Room Order tour's queue is derived from the caucus (src/lib/roomOrderQueue.ts),
              // so a new caucus row re-derives it here like withLists and the chair page do.
              setCommittee((prev) => prev ? withRoomOrderQueue({ ...prev, ...rowFields(updated) }) : prev);
              return;
            }
            setCommittee((prev) => {
              if (!prev) return prev;
              switch (slice) {
                // Keep this delegation's own just-written status until the DB confirms it.
                case 'delegates': return { ...prev, delegates: applyPinnedStatuses(data as Committee['delegates']) };
                case 'lists': return withLists(prev, data as Parameters<typeof withLists>[1]);
                case 'currentSpeaker': return withCurrentSpeaker(prev, data as Parameters<typeof withCurrentSpeaker>[1], { includeRemaining: true });
                case 'motions': return { ...prev, pendingMotions: data as Committee['pendingMotions'] };
                case 'documents': return { ...prev, documents: data as Committee['documents'] };
                case 'messages': {
                  // Append-only: merge by id, never replace.
                  const merged = mergeMessagesById(prev.messages, data as Committee['messages']);
                  return merged === prev.messages ? prev : { ...prev, messages: merged };
                }
                default: return prev;
              }
            });
          },
        });
        if (cancelled) { sync.stop(); return; }
        syncRef.current = sync;
        unsubscribe = () => { sync.stop(); if (syncRef.current === sync) syncRef.current = null; };
      }
    }
    load();
    return () => { cancelled = true; unsubscribe?.(); };
  }, [code, loadAttempt]);

  // Losing the seat stops the room, not just the screen. Until this existed a removed
  // delegate's page went on holding a live Realtime subscription to the committee behind
  // the stop screen: every chat message, document and motion still streamed into that
  // device for as long as the tab stayed open. "Removed" has to mean the feed ends too.
  // The seat guard's own screens are all reachable again through retrySeat, which bumps
  // loadAttempt and brings the room back.
  // The stop is remembered (feedStoppedRef) so that a refusal which clears BY ITSELF also
  // brings the room back: the guard effect below re-runs on a user id change (a signed-in
  // delegate rendered signed out by the auth failsafe, then the token refresh finishing)
  // and lands on 'allowed' with no button pressed. Without this the board kept the data
  // from before the stop forever.
  useEffect(() => {
    if (seatLost) { feedStoppedRef.current = true; syncRef.current?.stop(); syncRef.current = null; }
  }, [seatLost]);

  // The floor changed hands: re-read the speakers lists. A delegation that spoke in a
  // moderated caucus may still hold its GSL place, and the GSL the room returns to after a
  // caucus is only exact once read again (Oct 2026).
  const floorDelegateId = committee?.currentSpeaker?.delegateId ?? null;
  const floorSeenRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (floorSeenRef.current === undefined) { floorSeenRef.current = floorDelegateId; return; }
    if (floorSeenRef.current === floorDelegateId) return;
    floorSeenRef.current = floorDelegateId;
    syncRef.current?.mark('lists');
  }, [floorDelegateId]);

  // Seat guard. Runs independently of the committee load. claim_delegate_seat is the one
  // authority for who may sit here (src/lib/seatClaims.ts):
  //   • one person per seat (two on a double delegation): a second phone gets 'taken';
  //   • a RESERVED conference seat (someone was allocated or invited to it) needs the
  //     signed-in allocated account, re-checked on the server, so a crafted
  //     /delegate/CODE?country=... URL gets no further than the join page would;
  //   • every other seat, standalone or conference, needs only the code. The holder is
  //     then this device's random token, so a reload keeps the seat.
  // Keyed on the user id, not the access token: an hourly token refresh must not re-run
  // the claim and flash the loader over a live session.
  // One account, one device: this claim runs with takeover, because opening the page (or
  // tapping Try again / "Use this device instead", which re-run it) is a deliberate choice
  // to sit here. A signed-in account's claim moves to THIS device, and the device that had
  // it sees 'other_device' on its next re-verify. A reload of the device that already holds
  // it answers 'mine' and changes nothing. Takeover never touches another account's claim.
  useEffect(() => {
    let cancelled = false;
    async function guard() {
      if (authLoading) return; // stays 'checking' (loader) until auth resolves
      const res = await claimDelegateSeat(code, country, session?.access_token ?? null, { takeover: true });
      if (cancelled) return;
      setSeatNoSeat(res.reason === 'no_seat');
      // no_seat / not_found: there is nothing to hold. The page itself shows "not found"
      // or the absent state, and every write still needs a real delegates row. A RESERVED
      // country that is not on the roster yet never gets here: the server answers
      // signin / reserved for it before it looks at the roster.
      if (res.ok || res.reason === 'no_seat' || res.reason === 'not_found') {
        setAccessState('allowed');
        // Allowed again after a stop screen: restart the room feed the stop took down.
        if (feedStoppedRef.current) { feedStoppedRef.current = false; setLoadAttempt((n) => n + 1); }
      }
      else if (res.reason === 'taken') setAccessState('taken');
      else if (res.reason === 'kicked') setAccessState('kicked');
      else if (res.reason === 'other_device') setAccessState('elsewhere');
      else if (res.reason === 'signin') setAccessState('signin');
      else if (res.reason === 'reserved') setAccessState('denied');
      else setAccessState('error');
    }
    // A re-check (sign-in, Try again) keeps a live session on screen rather than
    // blanking it behind the loader.
    setAccessState((prev) => (prev === 'allowed' ? prev : 'checking'));
    guard();
    return () => { cancelled = true; };
  // Keyed on the seat KEY, not the spelling: the URL's `france` becoming the room's `France`
  // is the same seat and must not run a second load claim (with takeover) moments later.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, countryKey, authLoading, user?.id, seatRetry]);

  // The URL follows the room's spelling of the seat, in place (no server round trip), so a
  // reload, the idle notice and a shared link all name the seat the way the roster does.
  useEffect(() => {
    if (!roomSeatCountry || roomSeatCountry === urlCountry) return;
    const params = new URLSearchParams(window.location.search);
    params.set('country', roomSeatCountry);
    replaceUrlInPlace(`${window.location.pathname}?${params.toString()}${window.location.hash}`);
  }, [roomSeatCountry, urlCountry]);

  // Idle logout (src/lib/delegateIdle.ts). An hour with no pointer, touch, key, scroll,
  // tab focus or delegate action signs this device out of the seat: it gives up its OWN
  // claim (leave_delegate_seat) and goes back to the join page with a notice. Wall clock,
  // so a phone that slept past the hour logs out on wake. Not on an ended session (it holds
  // nothing) and not before the seat is confirmed. The server expires a claim not seen for
  // 65 minutes, and the re-verify below stops once idle, so a closed tab frees it too.
  const [idleLoggedOut, setIdleLoggedOut] = useState(false);
  // Paused while the session is suspended: delegates waiting out a break are not idle, and
  // a lunch longer than an hour must not sign the whole room out. Resuming restarts the hour.
  // Set by Leave (handleLeave below): the seat is being given back, so nothing re-takes it.
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);
  const idleEnabled = accessState === 'allowed' && !sessionEnded && !sessionSuspended && !!country && !idleLoggedOut && !leaving;
  const handleIdleLogout = useCallback(() => {
    setIdleLoggedOut(true);
    const target = '/join?code=' + encodeURIComponent(code.toUpperCase()) + '&idle=' + encodeURIComponent(country);
    // Best effort, and never allowed to strand the delegate on a dead page: the claim
    // expires on the server anyway.
    const leave = leaveDelegateSeat(code, country, seatAccessTokenRef.current);
    const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
    Promise.race([leave, timeout]).finally(() => router.replace(target));
  }, [code, country, router]);
  // Leave (the header button, the Leave link on the waiting screens, Escape on the break and
  // ended screens) gives this device's seat back the same way, so the next phone can take it
  // at once instead of after the 65-minute expiry. Best effort with the same 3 s cap: a slow
  // or failed call never keeps the delegate on the page. `leaving` stops the re-verify from
  // re-taking the seat while the call is in flight.
  const handleLeave = useCallback(() => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    const leave = country ? leaveDelegateSeat(code, country, seatAccessTokenRef.current) : Promise.resolve(false);
    const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
    Promise.race([leave, timeout]).finally(() => router.push('/sessions'));
  }, [code, country, router]);
  // Never idle on the floor or in a queue (delegateIdle.ts): read at check time from the
  // latest committee through a ref, so this costs no render.
  const onFloorOrQueueRef = useRef(false);
  {
    const k = seatKey(country);
    const c = committee;
    onFloorOrQueueRef.current = !!c && !!country && (
      (!!c.currentSpeaker && seatKey(c.currentSpeaker.country) === k)
      || c.speakersList.some((s) => seatKey(s.country) === k)
      || (c.caucusQueue ?? []).some((s) => seatKey(s.country) === k)
      || (!!c.caucus?.currentSpeaker && seatKey(c.caucus.currentSpeaker) === k)
    );
  }
  const idleProtected = useCallback(() => onFloorOrQueueRef.current, []);
  const idle = useDelegateIdleLogout(idleEnabled, handleIdleLogout, idleProtected);

  // Seat re-verify. A claim checked only on load let the wrong device keep a working page
  // after its claim expired and the right person took the seat. So while the page is in,
  // ask claim_delegate_seat again every 90 s and whenever the tab becomes visible: one
  // RPC, idempotent for your own seat, and it re-takes a seat that was freed and is still
  // free. Only the server's explicit answer that the seat is someone else's ('taken') or
  // reserved ('reserved', or 'signin' when nobody is signed in) stops the page. A network
  // error never ejects a delegate who was already in; the next tick simply asks again.
  // The re-verify NEVER takes over: when the same account opened this seat on another
  // device since, the answer is 'other_device' and this page stops (and stops asking), so
  // two devices cannot ping-pong the seat. Only the explicit "Use this device instead" tap
  // takes it back.
  // Nothing here writes committee state (AGENTS.md rules 3 and 4), and there is no
  // per-second work.
  const seatAllowed = accessState === 'allowed';
  const hasMySeatRow = !!committee?.delegates.some((d) => seatKey(d.country) === seatKey(country));
  const seatCommitteeId = committee?.id ?? null;
  // Idle: once the delegate has done nothing for the idle threshold this stops refreshing
  // the claim's last_seen_at, so the server lets the seat go even if the logout never runs.
  const idleIsIdle = idle.isIdle;
  useEffect(() => {
    if (!seatAllowed || sessionEnded || authLoading || !country || idleLoggedOut || leaving) return;
    let alive = true;
    // 0 = nothing in flight. Timestamped, not a boolean: a check that never answers must
    // not wedge every later one (claimDelegateSeat has its own timeout; this is the belt
    // beside that brace). A stuck flag used to mean the timed tick, the tab-visible check
    // AND the chair's kick were dropped for the rest of the page's life.
    let busyAt = 0;
    // `force` skips the idle guard: a chair's removal is not a routine heartbeat and must
    // land whether or not this delegate has gone quiet. Without it the kick broadcast was
    // swallowed on exactly the page most likely to be removed, a quiet one.
    const check = async (takeover = false, force = false) => {
      if (busyAt && Date.now() - busyAt < 15_000) return;
      if (!force && idleIsIdle()) return;
      busyAt = Date.now();
      const res = await claimDelegateSeat(code, country, seatAccessTokenRef.current, { takeover });
      busyAt = 0;
      if (!alive) return;
      if (res.reason === 'taken') setAccessState('taken');
      else if (res.reason === 'kicked') setAccessState('kicked');
      else if (res.reason === 'other_device') setAccessState('elsewhere');
      else if (res.reason === 'reserved') setAccessState('denied');
      else if (res.reason === 'signin') setAccessState('signin');
      else if (res.ok || res.reason === 'no_seat') setSeatNoSeat(res.reason === 'no_seat');
      // 'error' and anything else: keep the page, ask again next time.
    };
    // This delegation's row just appeared after we loaded on 'no_seat': claim it now.
    // This counts as the page's first real claim (the load returned 'no_seat' before the
    // server reached the takeover step), so it takes over like a fresh open would.
    if (hasMySeatRow && seatNoSeat) check(true);
    // Every 90 s (it was 30 s). Kept under the 2 minutes Settings > People and the device-vote
    // panel treat as "active", so an open phone never reads idle there; hidden tabs still
    // check, as before, so a phone with the screen off keeps its seat marked active.
    const id = setInterval(() => check(), 90_000);
    // Coming back to the tab, and coming back online, are both moments when this page may
    // have missed a removal while it was not listening. Forced, because a phone that slept
    // past the idle threshold would otherwise skip the check and keep the room on screen
    // until the idle logout happens to fire.
    const onVisible = () => { if (document.visibilityState === 'visible') check(false, true); };
    const onOnline = () => check(false, true);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    // A chair removed a seat (Settings → People): re-verify now instead of within 2 minutes. The
    // broadcast is only a hint and is never trusted: the page stops only if the server
    // answers 'kicked' for THIS device, so a forged message costs one RPC and removes nobody.
    const kickChannel = seatCommitteeId
      ? supabase.channel(seatKickTopic(seatCommitteeId))
          .on('broadcast', { event: 'kicked' }, ({ payload }) => {
            if ((payload as { c?: unknown } | null)?.c === seatKey(country)) check(false, true);
          })
          .subscribe()
      : null;
    return () => {
      alive = false;
      clearInterval(id);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      if (kickChannel) void supabase.removeChannel(kickChannel);
    };
  }, [seatAllowed, sessionEnded, authLoading, code, country, hasMySeatRow, seatNoSeat, idleLoggedOut, leaving, idleIsIdle, seatCommitteeId]);

  // Browser title abbreviation
  useEffect(() => {
    if (committee) document.title = `${abbreviateCommitteeName(committee.name)} - ${country || 'Delegate'}`;
    return () => { document.title = 'Gavelling'; };
  }, [committee?.name, country]);

  // Keyed by READER (this delegation), not just by committee — otherwise this tab and any
  // chair tab in the same browser overwrite each other's read-state. See
  // src/lib/chatReadKey.ts.
  useEffect(() => {
    if (!committee) return;
    const stored = loadChatReadCounts(committee.code, { role: 'delegate', identity: country });
    if (stored) setChatReadCounts(stored);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.code, country]);

  useEffect(() => {
    if (!committee) return;
    saveChatReadCounts(committee.code, { role: 'delegate', identity: country }, chatReadCounts);
  }, [chatReadCounts, committee?.code, country]);

  // Organiser broadcasts, shown in Everyone as messages from the Secretariat. Read on mount and
  // per `broadcastVersion` bump; not while the seat is lost (the room is stopped then).
  const broadcastHistory = useBroadcastHistory(committee?.id, broadcastVersion, seatAllowed);

  // Prevent browser back button from leaving an active session.
  // When sessionEnded or sessionSuspended become true the effect re-runs,
  // the cleanup removes the listener, and the early return skips re-adding it.
  useEffect(() => {
    if (sessionEnded || sessionSuspended) return;
    window.history.pushState(null, '', window.location.href);
    const handlePopState = () => {
      window.history.pushState(null, '', window.location.href);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [sessionEnded, sessionSuspended]);

  useEffect(() => {
    if (!sessionEnded && !sessionSuspended) return;
    // Same way out as the Leave button: the seat is given back first (best effort, 3 s cap).
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') handleLeave(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [sessionEnded, sessionSuspended, handleLeave]);

  /**
   * The lifecycle mirror. It used to be SET-ONLY, so a stamp that went back to null (a
   * restarted end, owner 7 Oct 2026; a rolled-back break) left this phone on the ended
   * screen unless the clearing happened to arrive through `apply('row')`. It now follows
   * the same rules as that branch, including the pre-session waiting screen, and clears
   * only on a real transition so an ordinary phase change writes nothing.
   */
  const prevLifecycleRef = useRef<{ endedAt: string | null; suspendedAt: string | null }>({ endedAt: null, suspendedAt: null });
  useEffect(() => {
    const prev = prevLifecycleRef.current;
    const endedAt = committee?.endedAt ?? null;
    const suspendedAt = committee?.suspendedAt ?? null;
    prevLifecycleRef.current = { endedAt, suspendedAt };
    if (endedAt) {
      wasEverEnded.current = true;
      setSessionEnded(true);
      setSessionSuspended(false);
    } else if (suspendedAt) {
      wasEverSuspended.current = true;
      setSessionSuspended(true);
      setSessionEnded(false);
    } else if (committee?.phase === 'pre-session' && (wasEverSuspended.current || wasEverEnded.current)) {
      setSessionSuspended(true);
      setSessionEnded(false);
    } else if (prev.endedAt || prev.suspendedAt) {
      setSessionEnded(false);
      setSessionSuspended(false);
    }
  }, [committee?.endedAt, committee?.suspendedAt, committee?.phase]);

  // Standalone rooms only, like the chair's End View: a conference room is never deleted, so
  // its phones must not be told it will be (its `expires_at` is inert).
  const roomIsConference = committee?.sessionOrigin === 'conference';
  useEffect(() => {
    if (!committee?.expiresAt || roomIsConference) { setHoursRemaining(null); return; }
    function calc() {
      const ms = new Date(committee!.expiresAt!).getTime() - serverNow();   // database clock (T-1)
      setHoursRemaining(Math.max(0, Math.floor(ms / (1000 * 60 * 60))));
    }
    calc();
    const id = setInterval(calc, 60_000);
    return () => clearInterval(id);
  }, [committee?.expiresAt, roomIsConference]);

  useEffect(() => { committeeRef.current = committee; }, [committee]);

  /* A pending denial must not fire after this page is gone. */
  useEffect(() => () => {
    if (pendingDenialTimer.current !== null) clearTimeout(pendingDenialTimer.current);
  }, []);

  // Detect GSL request denial — and waiting-room (join-request) denial
  useEffect(() => {
    if (!committee) return;
    const isOnSpeakersListNow = committee.speakersList.some((s) => sameSeat(s.country, country));
    const isCurrentSpeakerNow = sameSeat(committee.currentSpeaker?.country, country);
    const prev = prevPendingRef.current;
    const hadRequest = (prev ?? []).some((m) => (m.type as string) === 'gsl-request' && sameSeat(m.proposedBy, country));
    const hasRequest = (committee.pendingMotions ?? []).some((m) => (m.type as string) === 'gsl-request' && sameSeat(m.proposedBy, country));
    if (hadRequest && !hasRequest && !isOnSpeakersListNow && !isCurrentSpeakerNow) {
      /* DO NOT conclude denial here. "Motion gone and not on the list" is also
         what an APPROVAL looks like for a moment: approveGslRequest performs two
         separate writes — the speakers_list insert and the motion delete — which
         arrive as two independent realtime events in arbitrary order. When the
         delete wins the race the delegate is transiently in exactly this state,
         and stamping now told an accepted delegate they had been rejected and
         locked them out for 15 minutes.
         (This became reachable when motions got REPLICA IDENTITY FULL. Before
         that, motion DELETE events were filtered out server-side and never
         arrived, so this branch almost never fired.)
         So: wait for the other event. Only the absence of an insert AFTER the
         grace window is real evidence of a no. */
      if (pendingDenialTimer.current === null) {
        pendingDenialTimer.current = setTimeout(() => {
          pendingDenialTimer.current = null;
          const c = committeeRef.current;
          if (!c) return;
          const onList = c.speakersList.some((s) => sameSeat(s.country, country))
            || sameSeat(c.currentSpeaker?.country, country);
          const nowPending = (c.pendingMotions ?? [])
            .some((m) => (m.type as string) === 'gsl-request' && sameSeat(m.proposedBy, country));
          /* Landed on the list, or re-requested in the meantime → not a denial. */
          if (onList || nowPending) return;
          setGslDenied(true);
          const next: GslCooldown = { deniedAt: Date.now() };
          setGslCooldown(next);
          writeGslCooldown(c.id, country, next);
        }, GSL_DENIAL_GRACE_MS);
      }
    }
    if (isOnSpeakersListNow || isCurrentSpeakerNow) {
      /* The approval won the race after all — cancel any denial still waiting
         out its grace window, so it can never fire against a queued delegate. */
      if (pendingDenialTimer.current !== null) {
        clearTimeout(pendingDenialTimer.current);
        pendingDenialTimer.current = null;
      }
      setGslDenied(false);
      // Shared clocks too: tell the database this delegation reached the list, so the other
      // phone's lockout ends with this one's. Only when a clock is actually running, and at
      // most every 5 s, so it is not a write per committee event.
      const cd = gslCooldownRef.current;
      const sh = sharedAllowanceRef.current;
      if (!allowanceMissingRef.current && Date.now() - gslClearSentAtRef.current > 5000
        && (cd.requestedAt || cd.deniedAt || (sh && (sh.gslRetryLeftMs > 0 || sh.gslDeniedLeftMs > 0)))) {
        gslClearSentAtRef.current = Date.now();
        void countAllowanceRef.current?.('gsl_clear');
      }
      // On the list: both clocks are moot. Guarded so this does not hand back a
      // fresh object (and a fresh render) on every unrelated committee event.
      setGslCooldown((prev) => {
        if (!prev.requestedAt && !prev.deniedAt) return prev;
        writeGslCooldown(committee.id, country, {});
        return {};
      });
    }
    prevPendingRef.current = committee.pendingMotions;
  }, [committee?.pendingMotions, committee?.speakersList, committee?.currentSpeaker, committee?.delegates, country]);

  // ── Seat admission (src/lib/seatAdmission.ts) ──
  const approvalOn = !!committee && getCommitteeFlags(committee).requireChairApproval;
  // With approval off, the device that is in is in: switching approval on later never sends
  // a phone already in the room back to the Waiting Room.
  useEffect(() => {
    if (!committee || !seatAllowed || approvalOn || !country || admitted) return;
    const rec: AdmissionRecord = { state: 'admitted', at: Date.now() };
    writeAdmission(code, country, rec);
    setAdmission(rec);
    setJoinStatus(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [committee?.id, seatAllowed, approvalOn, country, admitted]);
  // Losing the seat (removed, taken, opened elsewhere) ends the admission: coming back is a
  // new join.
  useEffect(() => {
    if (!seatLost) return;
    clearAdmission(code, country);
    setAdmission(null);
    setJoinStatus(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seatLost]);
  // Follow this device's own request. It leaves the pending list when the chair answers;
  // the row then says 'approved' or 'denied'. A row that is gone was answered by an older
  // chair bundle or by Roll Call: Present means yes. Re-checked every 5 s as well, in case
  // a realtime event was missed.
  const [admissionTick, setAdmissionTick] = useState(0);
  useEffect(() => {
    if (!pendingReqId) return;
    const id = window.setInterval(() => setAdmissionTick((n) => n + 1), 5000);
    return () => window.clearInterval(id);
  }, [pendingReqId]);
  useEffect(() => {
    if (!pendingReqId || !committee) return;
    if ((committee.pendingMotions ?? []).some((m) => m.id === pendingReqId)) return;
    let alive = true;
    (async () => {
      const s = await readJoinRequestStatus(pendingReqId);
      if (!alive || s === null || s === 'pending') return;
      const c = committeeRef.current;
      const present = (c?.delegates.find((d) => sameSeat(d.country, country))?.status ?? 'absent') !== 'absent';
      if (s === 'approved' || (s === 'gone' && present)) {
        const rec: AdmissionRecord = { state: 'admitted', at: Date.now() };
        writeAdmission(code, country, rec);
        setAdmission(rec);
        setJoinDenied(false);
      } else {
        clearAdmission(code, country);
        setAdmission(null);
        setJoinDenied(true);
      }
      setJoinStatus(null);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingReqId, committee?.pendingMotions, committee?.delegates, admissionTick]);

  // Rehydrate the GSL clocks from localStorage. A reload must not clear a lockout,
  // so the stored timestamps — not component state — are the source of truth.
  useEffect(() => {
    if (!committee?.id || !country) return;
    setGslCooldown(readGslCooldown(committee.id, country));
  }, [committee?.id, country]);

  // Countdown clock for the button label. Runs ONLY while a window is open and
  // stops itself the moment both have elapsed — at most 15 minutes of ticking,
  // and only after a delegate has actually been denied.
  useEffect(() => {
    const open = () => {
      const now = Date.now();
      return gslDeniedRemaining(gslCooldown, now) > 0 || gslRetryRemaining(gslCooldown, now) > 0;
    };
    if (!open()) return;
    setGslNow(Date.now());
    const id = setInterval(() => {
      setGslNow(Date.now());
      if (!open()) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [gslCooldown]);
  useEffect(() => { gslCooldownRef.current = gslCooldown; }, [gslCooldown]);

  // ── Shared allowance (per delegation, src/lib/delegateAllowance.ts) ──
  // Applying an answer: the status count is the server's; the request-to-speak clocks are
  // laid over this phone's own as the LATER of the two stamps, so neither phone can be
  // looser than the other. Skipped while this delegation is on the list or the floor (both
  // clocks are moot there, and the on-list branch above clears them).
  const applyAllowance = useCallback((a: DelegateAllowance) => {
    sharedAllowanceRef.current = a;
    setSharedAllowance(a);
    const c = committeeRef.current;
    if (c && (c.speakersList.some((s) => sameSeat(s.country, country)) || sameSeat(c.currentSpeaker?.country, country))) return;
    const req = a.gslRetryLeftMs > 0 ? a.readAt - (GSL_RETRY_MS - a.gslRetryLeftMs) : undefined;
    const den = a.gslDeniedLeftMs > 0 ? a.readAt - (GSL_DENIED_MS - a.gslDeniedLeftMs) : undefined;
    if (req === undefined && den === undefined) return;
    setGslCooldown((prev) => {
      const later = (x?: number, y?: number) => (x === undefined ? y : y === undefined ? x : Math.max(x, y));
      const next: GslCooldown = { requestedAt: later(prev.requestedAt, req), deniedAt: later(prev.deniedAt, den) };
      if (next.requestedAt === prev.requestedAt && next.deniedAt === prev.deniedAt) return prev;
      if (committeeRef.current) writeGslCooldown(committeeRef.current.id, country, next);
      return next;
    });
  }, [country]);
  const refreshAllowance = useCallback(async () => {
    if (allowanceMissingRef.current || !country) return;
    const seq = ++allowanceIssuedRef.current;
    const res = await readDelegateAllowance(code, country);
    if (res === 'missing') { allowanceMissingRef.current = true; sharedAllowanceRef.current = null; setSharedAllowance(null); return; }
    if (res && seq > allowanceAppliedRef.current) { allowanceAppliedRef.current = seq; applyAllowance(res); }
  }, [code, country, applyAllowance]);
  // Count one event. Answers what the server said, or 'local' when the page must fall back
  // to its own per-phone limit for this press (the SQL is missing, or no answer came back).
  const countAllowance = useCallback(async (kind: AllowanceKind): Promise<'ok' | 'limit' | 'local'> => {
    if (allowanceMissingRef.current || !country) return 'local';
    const seq = ++allowanceIssuedRef.current;
    const res = await recordDelegateAllowance(code, country, kind);
    if (res === 'missing') { allowanceMissingRef.current = true; sharedAllowanceRef.current = null; setSharedAllowance(null); return 'local'; }
    if (!res) return 'local';
    if (seq > allowanceAppliedRef.current) { allowanceAppliedRef.current = seq; applyAllowance(res.state); }
    return res.ok ? 'ok' : 'limit';
  }, [code, country, applyAllowance]);
  useEffect(() => { countAllowanceRef.current = countAllowance; }, [countAllowance]);
  // Read again whenever something another phone of this delegation did would show: its
  // status changed, its request to speak appeared or went, or this tab came back. Coalesced
  // (one read ~400 ms after a burst of events), never per second.
  const myStatusNow = committee?.delegates.find((d) => sameSeat(d.country, country))?.status ?? null;
  const myGslPendingNow = !!committee && (committee.pendingMotions ?? []).some((m) => (m.type as string) === 'gsl-request' && sameSeat(m.proposedBy, country));
  // A request that landed after all (its answer was lost on the way back) clears the message.
  useEffect(() => { if (myGslPendingNow) setGslSend((s) => (s === 'failed' ? 'idle' : s)); }, [myGslPendingNow]);
  const myOnListNow = !!committee && (committee.speakersList.some((s) => sameSeat(s.country, country)) || sameSeat(committee.currentSpeaker?.country, country));
  useEffect(() => {
    if (!committee?.id || !country) return;
    const id = window.setTimeout(() => { void refreshAllowance(); }, 400);
    return () => window.clearTimeout(id);
  }, [committee?.id, country, myStatusNow, myGslPendingNow, myOnListNow, refreshAllowance]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshAllowance(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshAllowance]);
  // A used status slot frees itself after 3 hours: read again then, so the count comes back.
  useEffect(() => {
    if (!sharedAllowance || sharedAllowance.statusLeft >= 3 || sharedAllowance.statusNextMs <= 0) return;
    const wait = Math.max(1000, sharedAllowance.readAt + sharedAllowance.statusNextMs - Date.now() + 1000);
    const id = window.setTimeout(() => { void refreshAllowance(); }, Math.min(wait, 3 * 60 * 60 * 1000));
    return () => window.clearTimeout(id);
  }, [sharedAllowance, refreshAllowance]);

  // ── Live caucus clock ─────────────────────────────────────────────────────
  // The per-second tick lives in <LiveCaucusClock> (below this component), so only the
  // numerals and the bar re-render each second, never the whole board. Reader only: it
  // NEVER writes to the DB (MUST NEVER HAPPEN #4).

  // ── Message-derived numbers, parsed once per messages change ─────────────
  // Above every early return (hooks). `committee.messages` is never mutated in place
  // (AGENTS.md scoring), so its identity is the honest dependency: an unrelated render
  // (a status pin, a sheet opening) re-parses nothing.
  const roomMessages = committee?.messages;
  const allSpeechLogs = useMemo(() => parseSpeakingLogs(roomMessages ?? []), [roomMessages]);
  const speechCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const e of allSpeechLogs) {
      if (e.country) out[e.country] = (out[e.country] ?? 0) + 1;
    }
    return out;
  }, [allSpeechLogs]);
  const roomChairNames = committee?.chairNames;
  const roomDelegates = committee?.delegates;
  const unreadTotal = useMemo(() => chatUnreadTotal(
    withBroadcastMessages(roomMessages ?? [], broadcastHistory), country, false, roomChairNames ?? [], chatReadCounts, (roomDelegates ?? []).map((d) => d.country),
  ), [roomMessages, broadcastHistory, country, roomChairNames, chatReadCounts, roomDelegates]);

  /* ── Board sizing ───────────────────────────────────────────────────────
     Declared above the early returns: hooks must run in the same order on
     every render, and everything below this point can bail out. `discBox`
     measures the hero's centre column; the queue measures its own slot and
     renders only the rows that genuinely fit, because the page never scrolls. */
  /* The 176 ceiling used to bind on every screen wider than a phone: the disc
     stopped growing while the middle grid track kept expanding, so the rails
     drifted out of the disc's orbit and the arc flattened into a straight
     column. The real ceiling now lives in CSS on `.dgv-hero-mid`
     (min(300px, 34vh)), which is height-aware; this number just has to stay
     above it so it is never the binding constraint. */
  const { ref: discBox, size: discSize } = useMeasuredSize(84, 320);
  /* Reserve only what the "view all" link actually occupies (~12px), not 30.
     The old figure was a guess and it cost most of a row: at typical phone
     heights it rounded the capacity down by one, leaving visible empty space
     under the last speaker. The speaking row is 12px taller than a normal one
     and that surplus is absorbed by the same reserve. */
  const { ref: queueBox, count: queueFit } = useFitCount(44, 12);

  /* Capped at 26, NOT scaled freely off the disc. The rails are width-capped so
     the crest can lead, and an icon that grows with the disc eats that fixed
     rail from the inside — at 34px it left ~51px for the label and clipped
     "SPEECHES" to "SPEECH". The glyph is an accent here; the number and its
     label are the content. */
  /* Bigger relative to the crest than before: at 0.12 the glyphs read as
     afterthoughts beside a 2.3x disc. The rail is fixed-width, so this is
     bounded by what still leaves room for the longest label beside it. */
  const statIcon = Math.round(Math.max(22, Math.min(30, discSize * 0.17)));
  const actionIcon = Math.round(Math.max(20, Math.min(30, discSize * 0.18)));
  /* The documents tile carries its own clamp rather than riding discSize
     unbounded — at a 300px disc a raw 0.46 multiplier would put a 138px folder
     in a rail that is ~94px wide. */
  /* Capped to the fixed left rail (76px on phone) minus a little breathing
     room. It still reads far larger than the ~29px it was, but it can no longer
     widen the rail — which would come straight out of the crest beside it. */
  const docIcon = Math.round(Math.max(52, Math.min(74, discSize * 0.40)));
  /* How far the outermost satellite tucks toward the disc. Scaled off the disc
     so the curve stays proportional from phone to laptop — the ceiling is 44,
     not 26, because a 300px disc needs ~42px of tuck to read the same as ~20px
     does against a 145px one. */
  /* How far the outer satellites tuck toward the crest. Bounded by geometry,
     not taste: a rail sits just past the disc's widest point, so an item at
     vertical offset h can only move inward by R − sqrt(R² − h²) before it slides
     under the circle. At R≈97 and h≈55 that is ~17px; 0.14×disc gave 27 and
     buried "ROLL CALL" and the stat glyphs behind the flag. */
  /* Scales DOWN with the crest, not up. The safe inward tuck for a satellite at
     vertical offset h is R - sqrt(R^2 - h^2), which SHRINKS as R grows — so a
     depth proportional to the disc had it backwards and drove the top stat 24px
     into the flag. Small and constant-ish is the honest bound here. */
  const arcDepth = Math.round(Math.max(4, Math.min(9, 640 / Math.max(discSize, 1))));

  // "Chair reconnecting" (29 Nov 2026): the Moderator's laptop has dropped off the chairs'
  // presence channel while the room is live, so what it does reaches this phone late. Read
  // only; above every early return (hooks).
  const moderatorName = committee ? (committee.dbHeadChair || firstChairName(committee.chairNames) || null) : null;
  const chairAway = useModeratorAway(
    committee?.id,
    moderatorName,
    accessState === 'allowed' && !!committee && !sessionEnded && !sessionSuspended && committee.phase !== 'pre-session',
  ) && connection === 'live';

  if (loading || authLoading || accessState === 'checking' || idleLoggedOut || leaving) return <GavelLoader />;

  // Seat guard screens (see the claim effect above). Every one of them has a way back.
  const backToJoin = () => router.push('/join?code=' + encodeURIComponent(code.toUpperCase()));
  const signInThenJoin = () => openAuth({ next: '/join?code=' + code.toUpperCase() });
  // Also bumps loadAttempt, because losing the seat stopped the room subscription: without
  // this a delegate who took the seat back with "Use this device instead" would sit in a
  // room that never updates again.
  // It restarts the load itself, so the guard must not restart it a second time.
  const retrySeat = () => { feedStoppedRef.current = false; setSeatRetry((n) => n + 1); setLoadAttempt((n) => n + 1); };
  // Signed in with the wrong account: "Sign in" would bounce straight back here, so
  // sign out first and then sign in.
  const switchAccountThenJoin = () => { void signOut().finally(signInThenJoin); };

  if (accessState === 'signin') {
    return (
      <SeatGateScreen
        title={t('delegate_seat_signin_title')} body={t('delegate_seat_signin_body')}
        primaryLabel={t('join_seat_signin')} onPrimary={signInThenJoin}
        backLabel={t('delegate_seat_back')} onBack={backToJoin}
      />
    );
  }

  if (accessState === 'denied') {
    return (
      <SeatGateScreen
        title={t('delegate_seat_reserved_title')} body={t('delegate_seat_reserved_body')}
        primaryLabel={user ? t('delegate_seat_switch_account') : t('join_seat_signin')}
        onPrimary={user ? switchAccountThenJoin : signInThenJoin}
        backLabel={t('delegate_seat_back')} onBack={backToJoin}
      />
    );
  }

  if (accessState === 'taken') {
    return (
      <SeatGateScreen
        title={t('delegate_seat_taken_title')}
        body={t('delegate_seat_taken_body', { country: country ? getCountryDisplayName(country, language) : '' })}
        primaryLabel={t('delegate_seat_retry')} onPrimary={retrySeat}
        backLabel={t('delegate_seat_back')} onBack={backToJoin}
      />
    );
  }

  // A chair removed this device from the seat. The server refuses it this seat for 10
  // minutes, so the only way on is the join page (another seat, or this one later).
  if (accessState === 'kicked') {
    return (
      <SeatGateScreen
        title={t('delegate_seat_kicked_title')}
        body={t('delegate_seat_kicked_body', { country: country ? getCountryDisplayName(country, language) : '' })}
        primaryLabel={t('delegate_seat_back')} onPrimary={backToJoin}
      />
    );
  }

  // The same account opened this seat on another device more recently. Nothing here moves
  // the seat by itself; the button re-runs the claim with takeover (see the guard effect).
  if (accessState === 'elsewhere') {
    return (
      <SeatGateScreen
        title={t('delegate_seat_elsewhere_title')}
        body={t('delegate_seat_elsewhere_body', { country: country ? getCountryDisplayName(country, language) : '' })}
        primaryLabel={t('delegate_seat_use_here')} onPrimary={retrySeat}
        backLabel={t('delegate_seat_back')} onBack={backToJoin}
      />
    );
  }

  if (accessState === 'error') {
    return (
      <SeatGateScreen
        title={t('delegate_seat_error_title')} body={t('delegate_seat_error_body')}
        primaryLabel={t('delegate_seat_retry')} onPrimary={retrySeat}
        backLabel={t('delegate_seat_back')} onBack={backToJoin}
      />
    );
  }

  if (!committee && loadFailed) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-6" style={{ background: DG.ivory }}>
        <DelegateStyles />
        <Panel className="dgv-rise w-full max-w-sm text-center">
          <h1 role="alert" style={{ margin: '0 0 20px', fontFamily: OUTFIT, fontSize: 22, fontWeight: 900, color: DG.forest }}>{t('session_load_failed')}</h1>
          <ChunkyButton onClick={() => { setLoadFailed(false); setLoading(true); setLoadAttempt((n) => n + 1); }}>{t('delegate_seat_retry')}</ChunkyButton>
        </Panel>
      </div>
    );
  }

  if (!committee) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-6" style={{ background: DG.ivory }}>
        <DelegateStyles />
        <Panel className="dgv-rise w-full max-w-sm text-center">
          <h1 style={{ margin: 0, fontFamily: OUTFIT, fontSize: 24, fontWeight: 900, color: DG.forest }}>{t('delegate_session_not_found')}</h1>
          <p style={{ margin: '10px 0 20px', fontFamily: OUTFIT, fontSize: 14, color: DG.body }}>{t('delegate_session_not_found_body', { code })}</p>
          <ChunkyButton onClick={() => router.push('/join')}>{t('session_try_again')}</ChunkyButton>
        </Panel>
      </div>
    );
  }

  const requireChairApproval = getCommitteeFlags(committee).requireChairApproval;
  const myDelegate = committee.delegates.find((d) => sameSeat(d.country, country));
  const isAbsent = !myDelegate || myDelegate.status === 'absent';
  const myQueueIndex = committee.speakersList.findIndex((s) => sameSeat(s.country, country));
  const isOnSpeakersList = myQueueIndex !== -1;
  const isCurrentSpeaker = sameSeat(committee.currentSpeaker?.country, country);
  // The delegation's shared count when the database answers; this phone's own otherwise.
  const changesLeft = myDelegate
    ? (sharedAllowance ? sharedAllowance.statusLeft : statusChangesRemaining(committee.id, country))
    : 0;
  // An observer delegation is Absent or Present, never Present and Voting, exactly like the
  // chair's picker (A / P for an observer): the phone never offers or writes PV for it.
  const isObserverSeat = !!myDelegate?.isObserver;

  // The chair's renamed motion names, read off the committee row so they reach this
  // device whether or not a caucus is running (AGENTS.md rule 14 — never getSettings here).
  const mn = motionNames(committee, language);

  // ── Status change handler — optimistic update to avoid visible lag
  const handleStatusChange = async (newStatus: DelegateStatus) => {
    if (!myDelegate) return;
    markDelegateActivity();
    const delegateId = myDelegate.id;
    // Tapping the status you ALREADY hold is a no-op, and a no-op must cost
    // nothing: no rate-limit slot, no DB write, no pin. The pin is consulted as
    // well as the row because a write from a second ago may not be confirmed
    // yet — without it, the second tap of a double-tap reads the pre-click row
    // and burns the delegate's next slot on a change that is already in flight.
    const pin = pendingStatusWrites.current[delegateId];
    const heldStatus = pin && Date.now() - pin.at < STATUS_PIN_TTL_MS ? pin.value : myDelegate.status;
    if (heldStatus === newStatus) return;
    if (changesLeft <= 0) return;
    if (newStatus === 'present-voting' && myDelegate.isObserver) return;
    const previousStatus = myDelegate.status;
    setStatusError(false);
    // Real change → surface the remaining-changes reminder, briefly. The line is
    // keyed on the remaining count, so a second change remounts it and the fade
    // animation restarts from the top instead of resuming mid-fade.
    if (statusFlashTimer.current) clearTimeout(statusFlashTimer.current);
    setStatusFlash(true);
    statusFlashTimer.current = setTimeout(() => setStatusFlash(false), 4300);
    // Pin this row against any refetch whose snapshot predates the write below — including
    // refetches fired by events this delegation had nothing to do with.
    pendingStatusWrites.current[delegateId] = { value: newStatus, at: Date.now() };
    setCommittee((prev) => prev ? {
      ...prev,
      delegates: prev.delegates.map((d) => d.id === delegateId ? { ...d, status: newStatus } : d),
    } : prev);
    // Recorded up front, NOT after the await: a delegate double-tapping the switch would
    // otherwise spend two writes against one slot. A write that fails refunds it below.
    recordStatusChange(committee.id, country);
    // The delegation's shared count (every phone of a double delegation): counted on the
    // server BEFORE the write, so the other phone's changes count against this one. Refused
    // (`limit`: the other phone used the last change) = no write, the switch goes back.
    // No answer, or the SQL is not applied = this phone's own count decides, as before.
    if (sharedAllowanceRef.current) {
      const a = sharedAllowanceRef.current;
      setSharedAllowance({ ...a, statusLeft: Math.max(0, a.statusLeft - 1) });
    }
    const counted = await countAllowance('status');
    if (counted === 'limit') {
      refundStatusChange(committee.id, country);
      delete pendingStatusWrites.current[delegateId];
      setCommittee((prev) => prev ? {
        ...prev,
        delegates: prev.delegates.map((d) => d.id === delegateId ? { ...d, status: previousStatus } : d),
      } : prev);
      return;
    }
    setDelegateStatusInDB(delegateId, newStatus, committee.code).then((ok) => {
      if (ok) return;
      // The write never landed: give the slot back, drop the pin, and put the switch back
      // where it was so the delegate is not looking at a status the committee never saw.
      refundStatusChange(committee.id, country);
      if (counted === 'ok') void countAllowance('status_refund');
      delete pendingStatusWrites.current[delegateId];
      setCommittee((prev) => prev ? {
        ...prev,
        delegates: prev.delegates.map((d) => d.id === delegateId ? { ...d, status: previousStatus } : d),
      } : prev);
      setStatusError(true);
    });
  };

  // ── Join request handler (absent → P or PV)
  const handleRequestJoin = async (desiredStatus: 'present' | 'present-voting') => {
    if (!myDelegate) return;
    markDelegateActivity();
    setJoinDenied(false);
    // An observer asks to be Present, never Present and Voting (see isObserverSeat).
    if (myDelegate.isObserver) desiredStatus = 'present';
    // Chair approval OFF → delegates self-admit instantly (no waiting room).
    if (!requireChairApproval) {
      // "Change own status" off: the chair marks attendance, so this phone writes nothing
      // (the Absent banner shows that line instead of the buttons; this is the backstop).
      if (getCommitteeFlags(committee).lockDelegateRollCall) return;
      // Self-admitting IS a status change, so it goes through the same path as the switch:
      // the 3-per-3-hours limit, the pin against an in-flight refetch, and a refused write
      // giving the slot back and putting the delegation back to absent with the error line.
      void handleStatusChange(desiredStatus);
      return;
    }
    // Chair approval ON → ask for this device to be let in, and wait in the waiting room.
    // The request carries an id chosen here, so this phone follows ITS answer.
    setJoinRequesting(true);
    setJoinError(false);
    const id = newRequestId();
    // Follow the id it returns: a delegation's request already waiting (from another phone or
    // an earlier press) is followed instead of this id, which then never landed.
    const followId = await requestSeatAdmission(committee.id, myDelegate.id, country, desiredStatus, committee.code, id);
    setJoinRequesting(false);
    if (!followId) { setJoinError(true); return; }
    const rec: AdmissionRecord = { state: 'pending', id: followId, desired: desiredStatus, at: Date.now() };
    writeAdmission(code, country, rec);
    setAdmission(rec);
    setJoinStatus(desiredStatus);
  };

  // ── Request to be added to speakers list (chair must approve)
  const isGslRequestPending = (committee.pendingMotions ?? []).some(
    (m) => (m.type as string) === 'gsl-request' && sameSeat(m.proposedBy, country)
  );
  const handleAddMeToSpeakers = () => {
    if (!myDelegate || isAbsent) return;
    markDelegateActivity();
    /* Belt and braces with the disabled CTA: a stale render, a queued tap or a
       phase that changed between paint and press must not slip a request
       through while a caucus or vote owns the floor. */
    if (committee.phase === 'moderated-caucus' || committee.phase === 'unmoderated-caucus' || committee.phase === 'voting') return;
    /* Already seated — nothing to request. Guards the double-tap that produced
       a second queue entry. */
    if (isOnSpeakersList || isCurrentSpeaker) return;
    // No duplicate motion is possible: requestGslSpot already short-circuits when
    // this delegation has a pending gsl-request (committeeService.ts:844), so a
    // re-request after the no-response window REUSES the motion the chair is
    // already looking at. Remove-then-recreate was the alternative and it is
    // strictly worse here — deleting a motion row needs the chair suffix under
    // RLS, and it would yank the request out of the chair's queue and re-add it
    // at the bottom, punishing the delegate for the chair's silence.
    if (gslSend === 'sending') return;
    setGslSend('sending');
    const { id } = committee;
    void requestGslSpot(id, myDelegate.id, myDelegate.country, committee.code).catch(() => false).then((sent) => {
      setGslSend(sent ? 'idle' : 'failed');
      // The wait starts only for a request the chair has: one that never left costs nothing.
      if (!sent) return;
      const next: GslCooldown = { requestedAt: Date.now() };
      setGslCooldown(next);
      writeGslCooldown(id, country, next);
      // Shared with every phone of this delegation: the other one shows the same wait.
      void countAllowance('gsl_request');
    });
  };

  // ── Derived presentation data ─────────────────────────────────────────────
  const flags = getCommitteeFlags(committee);
  const chatDisabled = flags.disableChat;
  const lockRollCall = flags.lockDelegateRollCall;

  const myIso = getCountryByName(country)?.code ?? '';
  const myName = getCountryDisplayName(country, language);
  // This seat's own crest, when the conference gave it one. Null everywhere else.
  const mySeatLogo = myDelegate?.logoUrl ?? null;
  // `unreadTotal`, `allSpeechLogs` and `speechCounts` are memoised above the early returns.

  // Speaking + chat counters. The tiles and StatisticsTab both derive from the same
  // pure helpers over the same committee row, so the two surfaces can never disagree.
  const myLogs = allSpeechLogs.filter((l) => sameSeat(l.country, country));
  const mySpokenSeconds = myLogs.reduce((s, l) => s + l.seconds, 0);
  // A speaking log is a '__system__' message on the '__log__' channel (see
  // parseSpeakingLogs) — everything else this delegation sent is a real chat message.
  const myMessagesSent = (committee.messages ?? []).filter(
    (m) => m.sender === country && m.sender !== '__system__' && m.recipient !== '__log__',
  ).length;

  /* The escalation ladder that drove the old hero is gone — the ordinal now
     lives on the flag itself, and `live` on FlagOrdinalDisc carries the only
     state that still changes the treatment. */
  const inQueue = isCurrentSpeaker || isOnSpeakersList;

  // In a moderated caucus the place that matters is in the CAUCUS queue (RULE 1: a separate
  // list), and the current_speaker row is the caucus floor holder. The big position on the
  // flag follows it; the GSL place stays on the speak button, as before.
  const modCaucusLive = committee.phase === 'moderated-caucus' && !!committee.caucus;
  const myCaucusIndex = modCaucusLive ? (committee.caucusQueue ?? []).findIndex((s) => sameSeat(s.country, country)) : -1;
  const heroLive = modCaucusLive ? (isCurrentSpeaker || sameSeat(committee.caucus?.currentSpeaker, country)) : isCurrentSpeaker;
  const heroIndex = modCaucusLive ? myCaucusIndex : myQueueIndex;
  const heroInQueue = modCaucusLive ? heroLive || myCaucusIndex !== -1 : inQueue;

  // Request-to-speak reflects the existing GSL states plus the two cooldowns; the
  // underlying action is unchanged. Order matters: what the committee can see
  // (on the floor, in the queue) always outranks anything this device remembers.
  const deniedLeft = gslDeniedRemaining(gslCooldown, gslNow);
  const retryLeft = gslRetryRemaining(gslCooldown, gslNow);
  /* The GSL is not the live floor during a caucus or a vote, so a request to
     join it cannot be actioned then — the chair is running a different queue
     entirely (RULE 1: the caucus queue and the GSL are strictly separate). The
     button stayed live through both, which is how the same delegation ended up
     queued more than once: request during a caucus, chair approves it later
     without noticing they are already seated. Blocked at the source here, and
     independently guarded at the chair's approve. */
  const gslRequestsClosed = committee.phase === 'moderated-caucus'
    || committee.phase === 'unmoderated-caucus'
    || committee.phase === 'voting';

  const speakCta = (() => {
    if (isCurrentSpeaker) return { label: t('delegate_floor_now'), disabled: true, onClick: undefined as (() => void) | undefined };
    if (isOnSpeakersList) return { label: myQueueIndex === 0 ? t('delegate_up_next_queue') : t('delegate_in_queue'), disabled: true, onClick: undefined as (() => void) | undefined };
    if (gslRequestsClosed) {
      return { label: t('delegate_request_closed_motion'), disabled: true, onClick: undefined as (() => void) | undefined };
    }
    // Denied: locked out for 15 minutes, with the wait stated on the button so
    // it reads as a rule rather than a broken control.
    if (deniedLeft > 0) {
      return { label: t('delegate_request_retry_in', { t: formatCooldown(deniedLeft, t) }), disabled: true, onClick: undefined as (() => void) | undefined };
    }
    if (gslSend === 'sending') return { label: t('lang_request_sending'), disabled: true, onClick: undefined as (() => void) | undefined };
    if (isGslRequestPending) {
      // Still pending and inside the no-response window → wait. Past it, the
      // chair has not acted, so the delegate may nudge again (same motion).
      if (retryLeft > 0) return { label: t('delegate_awaiting_approval'), disabled: true, onClick: undefined as (() => void) | undefined };
      return { label: t('delegate_request_again'), disabled: sessionEnded || isAbsent, onClick: handleAddMeToSpeakers };
    }
    if (gslDenied) return { label: t('delegate_request_again'), disabled: sessionEnded, onClick: () => setGslDenied(false) };
    return { label: t('delegate_request_gsl'), disabled: sessionEnded || isAbsent, onClick: handleAddMeToSpeakers };
  })();

  const openSheet = (next: DelegateSheet, section?: 'submit' | 'view') => {
    if (section) setDocsSection(section);
    setSheet(next);
  };

  // ── Shared chrome ─────────────────────────────────────────────────────────
  const iconBtn: React.CSSProperties = {
    width: 44, height: 44, borderRadius: 14, border: 'none', flexShrink: 0,
    background: DG.ivory, color: DG.forest, cursor: 'pointer',
    display: 'grid', placeItems: 'center', boxShadow: LIFT.sm,
  };

  const header = (
    <header
      className="dgv-hdr sticky top-0 z-30 flex items-center gap-2 px-3 sm:px-5"
      style={{ minHeight: 'calc(56px + env(safe-area-inset-top, 0px))', paddingTop: 'calc(4px + env(safe-area-inset-top, 0px))', paddingBottom: 4, background: DG.cream, borderBottom: `1px solid ${DG.hairline}` }}
    >
      <SessionsHeaderLogo height={24} />
      <div className="min-w-0 flex-1 text-start">
        <div
          style={{ fontFamily: OUTFIT, fontSize: getCommitteeDisplayName(committee.name, language).length > 40 ? 12.5 : 14, fontWeight: 800, color: DG.forest, lineHeight: 1.12, overflowWrap: 'anywhere' }}
        >
          {getCommitteeDisplayName(committee.name, language)}
        </div>
        <button
          type="button"
          onClick={() => { navigator.clipboard.writeText(committee.code); }}
          className="dgv-focus dgv-code truncate"
          style={{
            border: 'none', background: 'transparent', cursor: 'pointer',
            fontFamily: OUTFIT, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em',
            color: DG.faint, maxWidth: '100%',
          }}
        >
          {committee.code}
        </button>
      </div>

      <div className="relative shrink-0">
        <button
          type="button"
          aria-label={t('delegate_language_label')}
          aria-expanded={langOpen}
          onClick={() => setLangOpen((v) => !v)}
          className="dgv-tap dgv-focus"
          style={iconBtn}
        >
          <Languages size={19} strokeWidth={2.25} />
        </button>
        {langOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setLangOpen(false)} />
            <div
              className="absolute end-0 top-full z-50 overflow-hidden"
              style={{
                marginTop: 8, minWidth: 168, borderRadius: 16, maxHeight: '70vh', overflowY: 'auto',
                background: DG.cream, border: `1px solid ${DG.hairline}`,
                boxShadow: '0 18px 40px rgba(27,56,40,0.24)',
              }}
            >
              {SESSION_LANGUAGES.map((l) => [l.code, l.nativeName] as const).map(([lc, label], i) => {
                const on = language === lc;
                return (
                  <button
                    key={lc}
                    type="button"
                    onClick={() => { setLanguage(lc); setLangOpen(false); }}
                    className="dgv-focus w-full flex items-center gap-2.5 px-4 text-start"
                    style={{
                      minHeight: 44, border: 'none', cursor: 'pointer',
                      borderTop: i > 0 ? `1px solid ${DG.hairline}` : 'none',
                      background: on ? 'rgba(27,56,40,0.07)' : 'transparent',
                      fontFamily: OUTFIT, fontSize: 13, fontWeight: on ? 800 : 600,
                      color: on ? DG.forest : DG.body,
                    }}
                  >
                    <span style={{ fontFamily: OUTFIT, fontSize: 11, color: DG.faint }}>{lc.toUpperCase()}</span>
                    <span className="flex-1">{label}</span>
                    {on && <Check size={15} strokeWidth={2.25} style={{ color: DG.deepGold }} />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => { setLangOpen(false); setRequestLangOpen(true); }}
                className="dgv-focus w-full flex items-center gap-2.5 px-4 text-start"
                style={{
                  minHeight: 44, border: 'none', cursor: 'pointer',
                  borderTop: `1px solid ${DG.hairline}`, background: 'transparent',
                  fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: DG.forest,
                }}
              >
                <Languages size={15} strokeWidth={2.25} aria-hidden />
                <span className="flex-1">{t('lang_request_open')}</span>
              </button>
            </div>
          </>
        )}
        <LanguageRequestDialog open={requestLangOpen} onClose={() => setRequestLangOpen(false)} />
      </div>

      <button
        type="button"
        aria-label={t('delegate_leave_label')}
        title={t('delegate_leave_label')}
        onClick={handleLeave}
        className="dgv-tap dgv-focus"
        style={iconBtn}
      >
        <LogOut size={19} strokeWidth={2.25} />
      </button>
    </header>
  );

  // ── Not in the room yet: the seat let this phone in, but the room has no row for this
  // delegation (the claim answered 'no_seat'), so a status button would have nothing to
  // write to. Shown in place of the status controls; the re-verify effect claims the seat
  // the moment the chair adds the delegation, and the board takes over from there.
  const notInRoom = (
    <>
      <div style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 900, color: DG.forest }}>{t('delegate_not_in_room_title')}</div>
      <div style={{ fontFamily: OUTFIT, fontSize: 13, color: DG.body, marginTop: 4 }}>{t('delegate_not_in_room_body')}</div>
    </>
  );

  // ── Absent banner (blocks active interaction)
  // A plain element, never an inline component: `const X = () => ...` rendered as `<X />`
  // is a NEW component type on every render, so React remounted it on each re-render and its
  // entrance animation restarted from opacity 0 every time (the banner looked faded or showed
  // as an empty band). It also carries no entrance animation and sits OUTSIDE the dimmed
  // board, fully opaque, so the one thing an absent delegate should press reads as pressable.
  const absentBanner = !myDelegate ? (
    <Panel style={{ marginBottom: 16, opacity: 1, position: 'relative', zIndex: 1 }}>{notInRoom}</Panel>
  ) : (
    <Panel style={{ marginBottom: 16, opacity: 1, position: 'relative', zIndex: 1 }}>
      <div style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 900, color: DG.forest }}>{t('delegate_absent_title')}</div>
      {/* "Change own status" off (with joining open): the chair marks attendance, so there is
          nothing to press here. One plain line instead of buttons that would write. */}
      {lockRollCall && !requireChairApproval ? (
        <div style={{ fontFamily: OUTFIT, fontSize: 13, color: DG.body, marginTop: 4 }}>{t('delegate_absent_locked_desc')}</div>
      ) : (<>
      <div style={{ fontFamily: OUTFIT, fontSize: 13, color: DG.body, margin: '4px 0 14px' }}>{t(isObserverSeat ? 'delegate_absent_desc_observer' : 'delegate_absent_desc')}</div>
      {joinStatus && !joinDenied ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, color: DG.forest }}>
          <span className="animate-spin" style={{ width: 12, height: 12, borderRadius: '50%', border: `2px solid ${DG.forest}`, borderTopColor: 'transparent', display: 'inline-block' }} />
          {t('delegate_join_waiting')}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <ChunkyButton tone={isObserverSeat ? 'primary' : 'outline'} disabled={joinRequesting || (!requireChairApproval && changesLeft <= 0)} onClick={() => handleRequestJoin('present')}>
            {t('delegate_present_btn')}
          </ChunkyButton>
          {!isObserverSeat && (
            <ChunkyButton tone="primary" disabled={joinRequesting || (!requireChairApproval && changesLeft <= 0)} onClick={() => handleRequestJoin('present-voting')}>
              {t('delegate_pv_btn')}
            </ChunkyButton>
          )}
        </div>
      )}
      {!requireChairApproval && statusError && (
        <p role="alert" style={{ marginTop: 10, fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: DG.danger }}>{t('delegate_status_change_failed')}</p>
      )}
      {!requireChairApproval && changesLeft <= 0 && (
        <p style={{ marginTop: 10, fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: DG.danger }}>{t('delegate_status_changes_left', { n: 0, s: 's' })}</p>
      )}
      </>)}
      {joinDenied && (
        <p style={{ marginTop: 10, fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: DG.danger }}>{t('delegate_join_denied')}</p>
      )}
    </Panel>
  );

  // The way out of the break and Waiting Room screens, which have no header. It used to be
  // "Press ESC to return to main menu", which a phone cannot do (and on the Waiting Room
  // nothing listened for Escape at all). Gives the seat back like the header's Leave.
  const leaveLink = (marginTop: number) => (
    <button
      type="button"
      onClick={handleLeave}
      className="dgv-focus focus:outline-none"
      style={{ marginTop, padding: '8px 12px', minHeight: 44, background: 'none', border: 'none', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: DG.forest, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' }}
    >
      {t('delegate_leave_label')}
    </button>
  );

  // The idle warning must reach a delegate on every screen that holds a seat, including the
  // adjourned and waiting-room screens, or the logout would arrive with no warning.
  const idleWarning = idle.warning
    ? <DelegateIdleWarning deadline={idle.deadline} onStillHere={idle.stillHere} onExpire={idle.check} />
    : null;

  if (sessionSuspended && (committee.suspendedAt || wasEverSuspended.current || wasEverEnded.current)) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center text-center px-6" style={{ background: DG.ivory }}>
        <DelegateStyles />
        {idleWarning}
        <p style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: DG.deepGold }}>
          {getCommitteeDisplayName(committee.name, language)} · {committee.code}
        </p>
        <h1 className="dgv-rise" style={{ margin: '12px 0 14px', fontFamily: OUTFIT, fontSize: 'clamp(30px, 9vw, 46px)', fontWeight: 900, letterSpacing: '-0.02em', color: DG.forest }}>
          {t('delegate_adjourned_title')}
        </h1>
        <p style={{ fontFamily: OUTFIT, fontSize: 17, color: DG.body }}>{t('delegate_adjourned_desc')}</p>
        {leaveLink(28)}
      </div>
    );
  }

  // ── Waiting Room — chair-approval gate (blocks the session until admitted) ──
  if (requireChairApproval && (isAbsent || !admitted) && !sessionEnded) {
    // Present already (roll call marked the delegation in): ask to join as that status;
    // the chair's Approve changes nothing about attendance.
    const presentStatus: 'present' | 'present-voting' | null = !isAbsent && myDelegate
      ? (myDelegate.status === 'present-voting' && !isObserverSeat ? 'present-voting' : 'present') : null;
    const waitingHeading = t('delegate_waiting_room_title');
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center text-center px-6 py-10" style={{ background: DG.ivory }}>
        <DelegateStyles />
        {idleWarning}
        <p style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: DG.deepGold }}>
          {getCommitteeDisplayName(committee.name, language)}
        </p>
        {committee.topic && (
          <p style={{ marginTop: 6, fontFamily: OUTFIT, fontSize: 13, color: DG.body, maxWidth: 460 }}>{committee.topic}</p>
        )}

        <div className="dgv-rise" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, margin: '26px 0' }}>
          <FlagDisc code={myIso} name={myName} size={104} ring={DG.hairline} logoUrl={mySeatLogo} />
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 22, fontWeight: 900, color: DG.ink, textAlign: 'center' }}><SeatName name={myName} max={22} block align="center" subScale={0.62} /></p>
        </div>

        <Panel className="w-full max-w-sm">
          {!myDelegate ? (
            <>
              <h1 style={{ margin: '0 0 10px', fontFamily: OUTFIT, fontSize: 22, fontWeight: 900, color: DG.forest }}>{t('delegate_not_in_room_title')}</h1>
              <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14, color: DG.body }}>{t('delegate_not_in_room_body')}</p>
            </>
          ) : (<>
          <h1 style={{ margin: '0 0 10px', fontFamily: OUTFIT, fontSize: 22, fontWeight: 900, color: DG.forest }}>{waitingHeading}</h1>
          {joinDenied ? (
            <>
              <p style={{ margin: '0 0 16px', fontFamily: OUTFIT, fontSize: 14, color: DG.body }}>{t('delegate_join_denied')}</p>
              <ChunkyButton tone="gold" onClick={() => setJoinDenied(false)}>{t('delegate_request_again')}</ChunkyButton>
            </>
          ) : joinStatus ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '8px 0' }}>
              <Loader size={28} label={t('delegate_join_waiting')} />
              <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14, color: DG.body }}>{t('delegate_join_waiting')}</p>
            </div>
          ) : (
            <>
              <p style={{ margin: '0 0 16px', fontFamily: OUTFIT, fontSize: 14, color: DG.body }}>{t(presentStatus ? 'delegate_admit_present_desc' : 'delegate_absent_desc')}</p>
              {presentStatus ? (
                <ChunkyButton tone="primary" disabled={joinRequesting} onClick={() => handleRequestJoin(presentStatus)}>
                  {t('delegate_admit_ask')}
                </ChunkyButton>
              ) : (
                <div className="flex flex-col gap-2.5">
                  <ChunkyButton tone={isObserverSeat ? 'primary' : 'outline'} disabled={joinRequesting} onClick={() => handleRequestJoin('present')}>
                    {t('delegate_present_btn')}
                  </ChunkyButton>
                  {!isObserverSeat && (
                    <ChunkyButton tone="primary" disabled={joinRequesting} onClick={() => handleRequestJoin('present-voting')}>
                      {t('delegate_pv_btn')}
                    </ChunkyButton>
                  )}
                </div>
              )}
              {joinError && (
                <p role="alert" style={{ margin: '12px 0 0', fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: DG.danger }}>{t('delegate_admit_failed')}</p>
              )}
            </>
          )}
          </>)}
        </Panel>
        {leaveLink(26)}
      </div>
    );
  }

  // ── Queue rows ────────────────────────────────────────────────────────────
  /* Speeches per country: `speechCounts`, memoised above the early returns from the
     same single parse as the delegate's own stats. */

  const queueRows = (limit?: number) =>
    (typeof limit === 'number' ? committee.speakersList.slice(0, limit) : committee.speakersList).map((s, i) => (
      <QueueRow
        key={s.delegateId}
        position={i + 1}
        code={getCountryByName(s.country)?.code ?? ''}
        name={getCountryDisplayName(s.country, language)}
        isSelf={sameSeat(s.country, country)}
        spoken={speechCounts[s.country] ?? 0}
        speakingLabel={t('delegate_speaking_chip')}
        youLabel={t('delegate_you_chip')}
      />
    ));

  const currentSpeakerRow = committee.currentSpeaker && (
    <QueueRow
      position={0}
      speaking
      code={getCountryByName(committee.currentSpeaker.country)?.code ?? ''}
      name={getCountryDisplayName(committee.currentSpeaker.country, language)}
      isSelf={isCurrentSpeaker}
      speakingLabel={t('delegate_speaking_chip')}
      youLabel={t('delegate_you_chip')}
    />
  );

  // The moderated caucus queue: the panel's first rows, and the whole list in the sheet.
  const CAUCUS_PANEL_ROWS = 5;
  // A Room Order tour's turns are numbered placeholders ("Speaker N", roomOrderQueue.ts), not
  // delegations: shown with a translated label and no flag.
  const roomOrderTurn = (name: string, id?: string): number | null =>
    (id === undefined || id.startsWith(ROOM_ORDER_ID_PREFIX)) && isRoomOrderCaucus(committee.caucus) ? roomOrderNumber(name) : null;
  const queueSeatName = (name: string, id?: string) => {
    const n = roomOrderTurn(name, id);
    return n !== null ? t('delegate_room_order_speaker', { n }) : getCountryDisplayName(name, language);
  };
  const caucusQueueRows = (limit?: number, compact?: boolean) =>
    (typeof limit === 'number' ? (committee.caucusQueue ?? []).slice(0, limit) : (committee.caucusQueue ?? [])).map((s, i) => (
      <QueueRow
        key={s.delegateId}
        position={i + 1}
        compact={compact}
        code={roomOrderTurn(s.country, s.delegateId) !== null ? '' : (getCountryByName(s.country)?.code ?? '')}
        name={queueSeatName(s.country, s.delegateId)}
        isSelf={sameSeat(s.country, country)}
        spoken={speechCounts[s.country] ?? 0}
        speakingLabel={t('delegate_speaking_chip')}
        youLabel={t('delegate_you_chip')}
      />
    ));
  const caucusFloorName = modCaucusLive ? (committee.caucus?.currentSpeaker ?? null) : null;
  const caucusFloorRow = caucusFloorName && (
    <QueueRow
      position={0}
      speaking
      code={roomOrderTurn(caucusFloorName) !== null ? '' : (getCountryByName(caucusFloorName)?.code ?? '')}
      name={queueSeatName(caucusFloorName)}
      isSelf={sameSeat(caucusFloorName, country)}
      speakingLabel={t('delegate_speaking_chip')}
      youLabel={t('delegate_you_chip')}
    />
  );

  const caucusLive = (committee.phase === 'moderated-caucus' || committee.phase === 'unmoderated-caucus') && !!committee.caucus;
  const votingLive = committee.phase === 'voting';

  const bandLabel = caucusLive
    ? (committee.caucus?.motionLabel
        || (committee.phase === 'moderated-caucus' ? (mn.moderated || t('delegate_moderated_caucus_label')) : (mn.unmoderated || t('delegate_unmoderated_caucus_label'))))
    : votingLive ? t('delegate_voting_procedure')
      : `${t('delegate_speakers_list_header')}:`;

  /* The live value, not `caucus.remainingTime`: the row only holds the value at the
     anchor instant. <LiveCaucusClock> ticks by itself so the board does not re-render
     every second; the numerals and the bar read the same live value. */
  const caucusClock = committee.caucus && (
    <LiveCaucusClock
      caucus={committee.caucus}
      moderated={committee.phase === 'moderated-caucus'}
      speakerBase={committee.speakerTimeRemaining ?? 0}
      speakerStartedAt={committee.speakerStartedAt ?? null}
    />
  );

  /* Whatever occupies the bottom-left slot: the GSL by default, or the live
     caucus / voting detail when one of those phases is running. Keeping them
     in one slot is what lets the board stay a single screen in every phase. */
  const bottomLeft = (() => {
    if (votingLive) {
      // /voting/[code] sets phase='voting' when the Moderator opens it (V-3), and only
      // draft resolutions are put to a roll-call vote there, so an introduced DR is the
      // paper being voted on. Any other paper on the floor is the fallback.
      const docs = committee.documents ?? [];
      const activeDoc = docs.find((d) => d.type === 'draft-resolution' && d.status === 'introduced')
        ?? docs.find((d) => d.status === 'on-floor' || d.status === 'introduced');
      return (
        <Panel className="dgv-queue dgv-rise" style={{ padding: 14, textAlign: 'center', justifyContent: 'center' }}>
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 'clamp(16px,5vw,24px)', fontWeight: 900, letterSpacing: '-0.02em', color: DG.forest }}>
            {t('delegate_vote_in_progress')}
          </p>
          {activeDoc && (
            <>
              <p style={{ margin: '8px 0 0', fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: DG.deepGold }}>{activeDoc.docCode}</p>
              <p style={{ margin: '3px 0 0', fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: DG.ink }}>{activeDoc.title}</p>
            </>
          )}
          <p style={{ margin: '10px 0 0', fontFamily: OUTFIT, fontSize: 12, color: DG.body }}>{t('delegate_vote_desc')}</p>
        </Panel>
      );
    }

    if (caucusLive && committee.caucus) {
      const isMod = committee.phase === 'moderated-caucus';
      /* The motion's topic is NOT repeated here — it is the secondary line under
         the band label above, where it sits directly beneath the mode it belongs
         to. Printing it twice on one screen made the panel look like it was
         describing something else. */
      return (
        <Panel className="dgv-queue dgv-rise" style={{ padding: 14 }}>
          {caucusClock}
          {isMod && committee.caucus.currentSpeaker && (
            <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 9 }}>
              <Equalizer color={DG.forest} size={14} />
              <FlagDisc
                code={roomOrderTurn(committee.caucus.currentSpeaker) !== null ? '' : (getCountryByName(committee.caucus.currentSpeaker)?.code ?? '')}
                name={committee.caucus.currentSpeaker}
                size={26}
                ring={DG.ivory}
                logoUrl={committee.delegates.find((d) => d.country === committee.caucus!.currentSpeaker)?.logoUrl ?? null}
              />
              <span style={{ minWidth: 0, flex: 1, fontFamily: OUTFIT, fontSize: 13, fontWeight: 800, color: sameSeat(committee.caucus.currentSpeaker, country) ? DG.deepGold : DG.forest, lineHeight: 1.15, overflowWrap: 'anywhere' }}>
                <SeatName name={queueSeatName(committee.caucus.currentSpeaker)} max={22} style={{ verticalAlign: 'top' }} subScale={0.8} />
                {sameSeat(committee.caucus.currentSpeaker, country) && t('delegate_you_suffix')}
              </span>
            </div>
          )}
          {isMod && (committee.caucusQueue ?? []).length > 0 && (
            <div className="dgv-noscroll" style={{ marginTop: 10, minHeight: 0, overflowX: 'hidden', overflowY: 'auto', scrollbarWidth: 'none', display: 'flex', flexDirection: 'column', gap: 1 }}>
              {caucusQueueRows(CAUCUS_PANEL_ROWS, true)}
            </div>
          )}
          {/* The panel shows the first few; the whole caucus queue is one tap away, in the
              same sheet the speakers list uses. */}
          {isMod && (committee.caucusQueue ?? []).length > CAUCUS_PANEL_ROWS && (
            <button
              type="button"
              onClick={() => setSheet('queue')}
              className="dgv-focus"
              style={{
                flexShrink: 0, marginTop: 4, border: 'none', background: 'transparent',
                cursor: 'pointer', textAlign: 'start', padding: '4px 6px', minHeight: 40,
                display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start',
                fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: DG.body,
              }}
            >
              {t('delegate_view_all_queue')}
            </button>
          )}
          {!isMod && committee.caucus.isConsultation && (
            // Scrolls (no visible bar) instead of clipping: a hidden overflow here cut the bottom
            // of the Consultation board off on a phone, long character names included.
            <div className="dgv-noscroll" style={{ marginTop: 12, minHeight: 0, overflowX: 'hidden', overflowY: 'auto', scrollbarWidth: 'none' }}>
              <CowDelegationBoard committee={committee} />
            </div>
          )}
        </Panel>
      );
    }

    /* The current speaker occupies one of the fitted slots, so the number of
       queue rows we can actually show is one fewer whenever they exist —
       computing overflow off `queueFit` alone silently dropped the last
       delegate and hid the "view all" that should have caught them. */
    const shown = committee.currentSpeaker ? Math.max(1, queueFit - 1) : queueFit;
    const overflow = Math.max(0, committee.speakersList.length - shown);
    return (
      <Panel className="dgv-queue dgv-rise" style={{ padding: 10 }}>
        {/* Scrolls (no visible bar) rather than clipping: the fitted count assumes 44px rows,
            and a long seat drawn on two rows (SeatName) is taller, so a hidden overflow cut
            the last name off. */}
        <div ref={queueBox} className="dgv-noscroll" style={{ flex: 1, minHeight: 0, overflowX: 'hidden', overflowY: 'auto', scrollbarWidth: 'none', display: 'flex', flexDirection: 'column', gap: 1 }}>
          {!committee.currentSpeaker && committee.speakersList.length === 0 ? (
            <p style={{ margin: 'auto', fontFamily: OUTFIT, fontSize: 13, color: DG.faint, textAlign: 'center' }}>
              {t('delegate_no_speakers')}
            </p>
          ) : (
            <>
              {currentSpeakerRow}
              {queueRows(shown)}
            </>
          )}
        </div>
        {overflow > 0 && (
          <button
            type="button"
            onClick={() => setSheet('queue')}
            className="dgv-focus"
            style={{
              flexShrink: 0, marginTop: 4, border: 'none', background: 'transparent',
              cursor: 'pointer', textAlign: 'start', padding: '4px 6px', minHeight: 40,
              display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start',
              fontFamily: OUTFIT, fontSize: 12, fontWeight: 700, color: DG.body,
            }}
          >
            {t('delegate_view_all_queue')}
          </button>
        )}
      </Panel>
    );
  })();

  const docBadge = (label: string, color: string, border?: string, pulse?: boolean) => (
    <span
      className={pulse ? 'animate-pulse' : undefined}
      style={{
        flexShrink: 0, padding: '3px 9px', borderRadius: 999,
        fontFamily: OUTFIT, fontSize: 10, fontWeight: 900, letterSpacing: '0.06em',
        color, border: border ?? `1px solid ${color}`,
      }}
    >
      {label}
    </span>
  );

  const docSponsors = (sponsors: string[]) => (
    <div style={{ fontFamily: OUTFIT, fontSize: 12, color: DG.faint }}>
      {sponsors.map((s, i) => (
        <span key={s} style={{ color: i === 0 ? DG.body : DG.faint, fontWeight: i === 0 ? 600 : 400 }}>
          {i > 0 ? ', ' : ''}{<SeatMark country={s} />} {getCountryDisplayName(s, language)}
        </span>
      ))}
    </div>
  );

  const drs = (committee.documents ?? []).filter((d) => d.type === 'draft-resolution');
  const wps = (committee.documents ?? []).filter((d) => d.type === 'working-paper');

  // ── Session-ended full-screen view ────────────────────────────────────────
  const endedView = (
    <div className="flex flex-col items-center justify-center text-center px-6" style={{ minHeight: 'calc(100dvh - 56px - 52px)' }}>
      <h1 className="dgv-rise" style={{ margin: 0, fontFamily: OUTFIT, fontSize: 'clamp(30px, 9vw, 46px)', fontWeight: 900, letterSpacing: '-0.02em', color: DG.forest }}>
        {t('session_ended_title').toUpperCase()}
      </h1>
      <p style={{ margin: '14px 0 2px', fontFamily: OUTFIT, fontSize: 19, color: DG.body }}>{getCommitteeDisplayName(committee.name, language)}</p>
      <p style={{ margin: '0 0 28px', fontFamily: OUTFIT, fontSize: 15, color: DG.faint }}>{committee.topic}</p>
      {hoursRemaining !== null && committee.sessionOrigin !== 'conference' && (
        <p style={{ fontFamily: OUTFIT, fontSize: 13, color: DG.body }}>
          {t('session_hours_until_delete', { n: hoursRemaining, s: hoursRemaining !== 1 ? 's' : '' })}
        </p>
      )}
      {/* Escape works only with a keyboard; a phone leaves with the header's Leave button. */}
      <p className="hidden pointer-fine:block" style={{ marginTop: 30, fontFamily: OUTFIT, fontSize: 12, color: DG.faint }}>{t('session_ended_hint')}</p>
    </div>
  );

  return (
    /* One screen where it fits: fixed dvh, and every band inside is flex with
       min-height:0 so the bottom row absorbs the slack. Where it cannot fit, the
       page scrolls instead of clipping (.dgv-root in DelegateUI). */
    <SeatArtProvider delegates={committee.delegates}>
    <div
      className="dgv-root flex flex-col"
      style={{ background: DG.ivory }}
    >
      <DelegateStyles />
      <ConnectionPill state={connection} chairAway={chairAway} />
      {header}

      {/* Ended tab bar */}
      {sessionEnded && (
        <div className="flex" style={{ background: DG.cream, borderBottom: `1px solid ${DG.hairline}` }}>
          {(['ended', 'session'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setEndedTab(k)}
              className="dgv-focus flex-1"
              style={{
                minHeight: 44, border: 'none', cursor: 'pointer', background: 'transparent',
                fontFamily: OUTFIT, fontSize: 12, fontWeight: 900, letterSpacing: '0.06em',
                color: endedTab === k ? DG.forest : DG.faint,
                boxShadow: endedTab === k ? `inset 0 -2px 0 ${DG.forest}` : 'none',
              }}
            >
              {k === 'ended' ? t('session_end_view') : t('session_view')}
            </button>
          ))}
        </div>
      )}

      {sessionEnded && endedTab === 'ended' ? endedView : (
        <main className="mx-auto flex w-full max-w-[900px] flex-1 flex-col px-3 sm:px-5" style={{ minHeight: 0, paddingBlock: 'clamp(8px, 2vw, 18px)' }}>
          {sessionEnded && endedTab === 'session' && (
            <div
              className="text-center"
              style={{
                marginBottom: 16, padding: '10px 16px', borderRadius: 14,
                background: DG.forest, color: DG.gold,
                fontFamily: OUTFIT, fontSize: 13, fontWeight: 800,
              }}
            >
              {t('session_ended_banner')}
            </div>
          )}

          {isAbsent && !sessionEnded && absentBanner}

          <div className={`dgv-board ${isAbsent ? 'opacity-60 pointer-events-none select-none' : ''}`}>
            {/* ── HERO BAND: tools | flag+ordinal | stats ───────────────── */}
            <section className="dgv-hero dgv-rise">
              {/* LEFT — documents tile above the roll-call control, both
                  tucked toward the disc so the pair follows its curve.
                  Same convention as the stat rail: `arcDepth − arcInset`, i.e.
                  the gap to the disc SHRINKS the further an item sits from the
                  disc's widest point (its centre line). The rail previously used
                  the raw inset, which is that relationship inverted — it pushed
                  both controls a full arcDepth AWAY from the disc, which is why
                  the left side never read as wrapping. The documents tile sits
                  nearer the centre line than the switch (it is the taller of the
                  two blocks in a vertically-centred stack), so it takes the
                  middle slot of a three-point arc and the switch the outer one. */}
              <div className="dgv-hero-side">
                <button
                  type="button"
                  onClick={() => openSheet('documents', 'view')}
                  className="dgv-tap dgv-focus"
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                    border: 'none', background: 'transparent', padding: 0, cursor: 'pointer',
                    minHeight: 44,
                  }}
                >
                  <Emoji3D name="File folder" size={docIcon} fallback={FolderOpen} fallbackColor={DG.forest} />
                  <span
                    style={{
                      fontFamily: OUTFIT, fontWeight: 800, color: DG.body, textAlign: 'center',
                      fontSize: 'clamp(9px, 2.3vw, 10.5px)', letterSpacing: '0.04em',
                      textTransform: 'uppercase', lineHeight: 1.15,
                    }}
                  >
                    {t('delegate_view_documents')}
                  </span>
                </button>

                {/* Not for an observer: its only choice besides Absent is Present, which it
                    already is, and the phone never offers PV to an observer. */}
                {!isAbsent && !sessionEnded && !lockRollCall && !isObserverSeat && (
                  /* Outer point of the left arc: tucks toward the crest, i.e.
                     positive on this side. Transform, not margin — see .dgv-arc. */
                  <div
                    className="dgv-arc"
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                      ['--dgv-arc' as string]: `${arcInset(2, 3, arcDepth)}px`,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: OUTFIT, fontWeight: 800, color: DG.body,
                        fontSize: '9px', letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {t('delegate_roll_call_label')}
                    </span>
                    <RollCallSwitch
                      compact
                      value={myDelegate?.status === 'present-voting' ? 'present-voting' : 'present'}
                      onChange={(v) => handleStatusChange(v)}
                      presentLabel="P"
                      votingLabel="PV"
                      disabled={changesLeft <= 0}
                    />
                  </div>
                )}
              </div>

              {/* CENTRE — the delegate's own flag, dimmed, position over it */}
              <div className="dgv-hero-mid" ref={discBox}>
                <FlagOrdinalDisc
                  code={myIso}
                  name={myName}
                  logoUrl={mySeatLogo}
                  size={discSize}
                  live={heroLive}
                  primary={
                    heroLive ? t('delegate_floor_now')
                      : heroInQueue ? `${heroIndex + 1}${ordinalSuffixFor(heroIndex + 1, language)}`
                        : ''
                  }
                  caption={heroInQueue || heroLive ? t('delegate_in_the_queue') : t('delegate_not_in_queue')}
                />
                <span
                  style={{
                    fontFamily: OUTFIT, fontSize: 'clamp(13px, 4.2vw, 19px)', fontWeight: 900,
                    color: DG.ink, textAlign: 'center', lineHeight: 1.1, maxWidth: '100%',
                    overflowWrap: 'anywhere', textWrap: 'balance',
                  }}
                >
                  <SeatName name={myName} max={16} block align="center" subScale={0.66} />
                </span>
                {myDelegate?.groupShort && (
                  <SeatGroupTag short={myDelegate.groupShort} color={myDelegate.groupColor} size={12.5} style={{ justifyContent: 'center' }} />
                )}
              </div>

              {/* RIGHT — the three live stats, curved around the disc */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'clamp(4px, 1.6vw, 12px)', minWidth: 0 }}>
                {[
                  { emoji: 'Alarm clock' as const, fb: Clock, value: formatTime(mySpokenSeconds), label: t('delegate_stat_time_spoken') },
                  { emoji: 'Megaphone' as const, fb: Mic2, value: String(myLogs.length), label: t('delegate_stat_speeches_given') },
                  { emoji: 'Speech balloon' as const, fb: MessageSquare, value: String(myMessagesSent), label: t('delegate_stat_messages_sent') },
                ].map((s, i, arr) => (
                  /* Pushed OUT at the middle, tucked in at top and bottom —
                     the disc's widest point is on the centre line, so that is
                     the item that sits furthest from it. */
                  /* Negative: ends tuck TOWARD the crest, middle stays put. A
                     positive push would shove the middle row outward into the
                     screen edge, and as a margin it also stole the width the
                     label needed. */
                  <div
                    key={s.label}
                    className="dgv-arc"
                    style={{ ['--dgv-arc' as string]: `-${arcInset(i, arr.length, arcDepth)}px` }}
                  >
                    <StatRow
                      emoji={<Emoji3D name={s.emoji} size={statIcon} fallback={s.fb} fallbackColor={DG.forest} />}
                      iconSize={statIcon}
                      value={s.value}
                      label={s.label}
                      onClick={() => setSheet('stats')}
                    />
                  </div>
                ))}
              </div>

            {/* ── ROLL-CALL FOOTNOTE ─────────────────────────────────────
                The lock explanation is permanent — it is the reason a missing
                control is missing, and that reason does not expire.
                The remaining-changes counter is NOT. A quota a delegate is not
                spending is noise, and a number parked on screen all session
                reads as a warning about nothing; it lands when it is actually
                news. So it appears for ~4s each time the delegate moves the
                switch, then fades itself out — EXCEPT at zero, where it stays
                up, because that is the moment it stops being a reminder and
                becomes the explanation for a dead control.
                It must not shove the bands below it either — this board does not
                scroll. It used to buy that with a permanently reserved 15px row,
                which also bought two 16px board gaps: 47px of dead space sitting
                under the crest whenever there was nothing to say, which was most
                of the time. Now it is an ABSOLUTE overlay hanging off the hero,
                so it costs the layout nothing when idle and still cannot reflow
                anything when it appears. */}
            {!isAbsent && !sessionEnded && (statusError || lockRollCall || changesLeft <= 0 || statusFlash) && (
              <div
                className="text-center"
                style={{
                  position: 'absolute', insetInlineStart: 0, insetInlineEnd: 0,
                  top: '100%', marginTop: 2, pointerEvents: 'none',
                }}
              >
                {statusError && !lockRollCall && (
                  <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 'clamp(9px, 2.6vw, 11px)', fontWeight: 800, lineHeight: 1.25, color: DG.danger }}>
                    {t('delegate_status_change_failed')}
                  </p>
                )}
                {lockRollCall ? (
                  <p
                    style={{
                      margin: 0, fontFamily: OUTFIT, fontSize: 'clamp(9px, 2.6vw, 11px)',
                      fontWeight: 700, lineHeight: 1.25, color: DG.faint,
                    }}
                  >
                    {t('delegate_roll_call_locked')}
                  </p>
                ) : (changesLeft <= 0 || statusFlash) && (
                  <p
                    key={changesLeft}
                    className={changesLeft <= 0 ? undefined : 'dgv-hint'}
                    aria-live="polite"
                    style={{
                      margin: 0, fontFamily: OUTFIT, fontSize: 'clamp(9px, 2.6vw, 11px)',
                      fontWeight: 700, lineHeight: 1.25,
                      color: changesLeft <= 0 ? DG.danger : DG.faint,
                    }}
                  >
                    {t('delegate_status_changes_left', { n: changesLeft, s: changesLeft === 1 ? '' : 's' })}
                  </p>
                )}
              </div>
            )}
            </section>

            {/* ── BAND LABEL ──────────────────────────────────────────────
                Mode on top, the motion's own topic as a smaller line directly
                beneath it — a delegate needs "Moderated Caucus" AND "on the
                Sahel security corridor" together to know what to prepare. */}
            <div style={{ flexShrink: 0, minWidth: 0 }}>
              <h2
                style={{
                  margin: 0, fontFamily: OUTFIT, fontWeight: 900, color: DG.ink,
                  fontSize: 'clamp(15px, 4.6vw, 22px)', letterSpacing: '-0.02em',
                }}
              >
                {bandLabel}
              </h2>
              {caucusLive && committee.caucus?.purpose && (
                <p
                  className="text-start"
                  style={{
                    margin: '1px 0 0', fontFamily: OUTFIT, fontWeight: 700,
                    fontSize: 'clamp(11px, 3.2vw, 14px)', lineHeight: 1.2,
                    color: DG.forest, overflow: 'hidden', textOverflow: 'ellipsis',
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                  }}
                  title={committee.caucus.purpose}
                >
                  {committee.caucus.purpose}
                </p>
              )}
              {/* Who raised the caucus: round flag + name, wraps, never cut (Oct 2026). */}
              {caucusLive && committee.caucus?.proposedBy && (
                <div style={{ marginTop: 3 }}>
                  <CaucusProposer proposedBy={committee.caucus.proposedBy} size={20} fontSize={13} className="flex-wrap" />
                </div>
              )}
            </div>

            {/* ── BOTTOM BAND: list | square actions ────────────────────── */}
            <section className="dgv-bottom">
              {bottomLeft}

              <div className="dgv-actions relative">
                {/* Laid over the board, not in it: the board never scrolls or reflows. */}
                {gslSend === 'failed' && !speakCta.disabled && (
                  <p
                    role="alert"
                    className="text-start"
                    style={{
                      position: 'absolute', insetInlineStart: 0, insetInlineEnd: 0, bottom: 'calc(100% + 8px)', zIndex: 20, margin: 0,
                      padding: '10px 12px', borderRadius: 14, background: '#FFFFFF', boxShadow: LIFT.sm,
                      fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, lineHeight: 1.3, color: DG.danger, pointerEvents: 'none',
                    }}
                  >
                    {t('delegate_admit_failed')}
                  </p>
                )}
                {/* Flat monochrome glyphs, and the three silhouettes are
                    deliberately distinct at a squint — tall/pointed, blocky,
                    round — so a delegate watching the speakers list can hit
                    the right key in peripheral vision. */}
                <SquareButton
                  skin="green"
                  disabled={speakCta.disabled}
                  onClick={speakCta.onClick}
                  icon={<Hand size={actionIcon} strokeWidth={2.25} />}
                >
                  {speakCta.label}
                </SquareButton>
                <SquareButton
                  skin="blue"
                  onClick={() => openSheet('documents', 'submit')}
                  icon={<FileText size={actionIcon} strokeWidth={2.25} />}
                >
                  {t('delegate_submit_document')}
                </SquareButton>
                <SquareButton
                  skin="gold"
                  onClick={() => setSheet('chat')}
                  badge={chatDisabled ? (secretariatUnread(broadcastHistory, chatReadCounts) || undefined) : unreadTotal}
                  icon={<MessageCircle size={actionIcon} strokeWidth={2.25} />}
                >
                  {t('tab_chat')}
                </SquareButton>
              </div>
            </section>
          </div>
        </main>
      )}


      {/* ── Sheets ─────────────────────────────────────────────────────── */}
      <Sheet open={sheet === 'stats'} onClose={() => setSheet(null)} title={t('delegate_full_stats')}>
        <StatisticsTab committee={committee} country={country} />
      </Sheet>

      <Sheet open={sheet === 'queue'} onClose={() => setSheet(null)} title={modCaucusLive ? t('delegate_caucus_queue_title') : t('delegate_queue_sheet_title')}>
        {modCaucusLive ? (
          !caucusFloorName && (committee.caucusQueue ?? []).length === 0 ? (
            <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14, color: DG.faint }}>{t('delegate_no_speakers')}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {caucusFloorRow}
              {caucusQueueRows()}
            </div>
          )
        ) : !committee.currentSpeaker && committee.speakersList.length === 0 ? (
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 14, color: DG.faint }}>{t('delegate_no_speakers')}</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {currentSpeakerRow}
            {queueRows()}
          </div>
        )}
      </Sheet>

      {/* Device voting: the whole screen becomes the ballot while one is open for this delegation. */}
      {seatAllowed && !sessionEnded && country && (
        <DeviceBallotScreen code={code} country={country} committee={committee} accessToken={session?.access_token ?? null} />
      )}

      {idleWarning}

      {/* Messages from the Secretariat and press releases come up as glass cards whether
          chat is on or off (owner, 23 Oct 2026). Reads the list above; writes nothing. */}
      <DelegateBroadcastCards code={committee.code} broadcasts={broadcastHistory} enabled={seatAllowed && !sessionEnded} topPx={64} />

      <Sheet open={sheet === 'chat'} onClose={() => setSheet(null)} title={t('tab_chat')}>
        {chatDisabled ? (
          // Chat off: the Everyone thread, read only, holding only the Secretariat's
          // messages and press releases (as the chair gets), once the room has any.
          broadcastHistory.length > 0 ? (
            <div className="flex overflow-hidden" style={{ height: 'min(62dvh, calc(86dvh - var(--dgv-kb, 0px) - 120px))', minHeight: 200, margin: '0 -16px calc(-24px - env(safe-area-inset-bottom, 0px))', paddingBottom: 'env(safe-area-inset-bottom, 0px)', borderRadius: 0 }}>
              <ChatPanel
                key="secretariat-only"
                committee={committee}
                senderName={country}
                isChair={false}
                embedded
                readOnly
                secretariatOnly
                broadcasts={broadcastHistory}
                readCounts={chatReadCounts}
                onReadCountsChange={setChatReadCounts}
              />
            </div>
          ) : (
            <ChatDisabledNotice />
          )
        ) : (
          // Full-bleed inside the sheet. ChatPanel measures its own width: one pane (list, then
          // thread with a back button) on a phone, two panes when the sheet is wide.
          // Sized to what the keyboard leaves (--dgv-kb, written by Sheet): the panel's cap
          // minus its own handle, title row and padding (about 120px), so the thread's header
          // and the composer both stay on screen while typing.
          <div className="flex overflow-hidden" style={{ height: 'min(62dvh, calc(86dvh - var(--dgv-kb, 0px) - 120px))', minHeight: 200, margin: '0 -16px calc(-24px - env(safe-area-inset-bottom, 0px))', paddingBottom: 'env(safe-area-inset-bottom, 0px)', borderRadius: 0 }}>
            <ChatPanel
              committee={committee}
              senderName={country}
              isChair={false}
              embedded
              readCounts={chatReadCounts}
              onReadCountsChange={setChatReadCounts}
              readOnly={sessionEnded}
              broadcasts={broadcastHistory}
            />
          </div>
        )}
      </Sheet>

      <Sheet open={sheet === 'documents'} onClose={() => setSheet(null)} title={t('delegate_docs_sheet_title')}>
        {/* Submit / view toggle — reuses the existing docsSection state */}
        <div
          role="group"
          style={{ display: 'flex', gap: 4, padding: 4, borderRadius: 999, background: DG.ivory, boxShadow: LIFT.inSm, marginBottom: 16 }}
        >
          {(['submit', 'view'] as const).map((k) => {
            const on = docsSection === k;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setDocsSection(k)}
                className="dgv-tap dgv-focus"
                style={{
                  flex: 1, minHeight: 40, borderRadius: 999, border: 'none', cursor: 'pointer',
                  fontFamily: OUTFIT, fontSize: 12, fontWeight: 800, letterSpacing: '0.04em',
                  background: on ? `linear-gradient(135deg, ${DG.forestMid}, ${DG.forest})` : 'transparent',
                  color: on ? DG.gold : DG.body,
                }}
              >
                {k === 'submit' ? t('delegate_submit_document') : t('delegate_view_documents')}
              </button>
            );
          })}
        </div>

        {docsSection === 'submit' && (
          sessionEnded ? (
            <p className="text-center" style={{ padding: '28px 0', fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, color: DG.faint }}>
              {t('delegate_session_closed_docs')}
            </p>
          ) : (
            <div className={isAbsent ? 'opacity-60 pointer-events-none select-none' : ''}>
              <DelegateDocumentsTab committee={committee} country={country} />
            </div>
          )
        )}

        {docsSection === 'view' && (
          <div className="w-full max-w-2xl mx-auto space-y-6">
            <div className="space-y-3">
              <SectionLabel>{docName(committee, 'draft-resolution', 'plural', t('delegate_draft_resolutions')).toUpperCase()}</SectionLabel>
              {drs.length === 0 ? (
                <p className="text-center" style={{ padding: '14px 0', fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, color: DG.faint }}>
                  {t('delegate_no_docs_floor', { doc: docName(committee, 'draft-resolution', 'plural', t('documents_draft_resolutions_tab')) })}
                </p>
              ) : (
                drs.map((doc) => (
                  <div
                    key={doc.id}
                    style={{
                      background: DG.cream, borderRadius: 16, padding: 14,
                      border: `1.5px solid ${doc.status === 'passed' ? DG.forest : doc.status === 'failed' ? 'rgba(139,32,32,0.4)' : DG.hairline}`,
                      display: 'flex', flexDirection: 'column', gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: DG.deepGold }}>{doc.docCode}</span>
                        <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: DG.ink, marginInlineStart: 8 }}>{doc.title}</span>
                      </div>
                      {doc.status === 'passed' && (
                        <span style={{ flexShrink: 0, padding: '3px 9px', borderRadius: 999, background: DG.forest, color: DG.gold, fontFamily: OUTFIT, fontSize: 10, fontWeight: 900 }}>
                          {t('delegate_passed_badge')}
                        </span>
                      )}
                      {doc.status === 'failed' && docBadge(t('delegate_failed_badge'), DG.danger)}
                      {doc.status === 'introduced' && docBadge(t('delegate_now_presenting'), DG.deepGold, undefined, true)}
                      {doc.status === 'on-floor' && docBadge(t('delegate_pending_vote'), DG.deepGold)}
                    </div>
                    {docSponsors(doc.sponsors)}
                    {doc.fileUrl && doc.fileName && (
                      <InlinePdfViewer fileUrl={doc.fileUrl} fileName={doc.fileName} />
                    )}
                    {docLinkHref(doc.content) && (
                      <DocLinkRow href={docLinkHref(doc.content)!} label={t('documents_google_docs_label')} />
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3">
              <SectionLabel>{docName(committee, 'working-paper', 'plural', t('delegate_working_papers')).toUpperCase()}</SectionLabel>
              {wps.length === 0 ? (
                <p className="text-center" style={{ padding: '14px 0', fontFamily: OUTFIT, fontSize: 14, fontWeight: 600, color: DG.faint }}>
                  {t('delegate_no_docs_submitted', { doc: docName(committee, 'working-paper', 'plural', t('documents_working_papers_tab')) })}
                </p>
              ) : (
                wps.map((doc) => (
                  <div
                    key={doc.id}
                    style={{
                      background: DG.cream, borderRadius: 16, padding: 14,
                      border: `1.5px solid ${DG.hairline}`,
                      display: 'flex', flexDirection: 'column', gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ fontFamily: OUTFIT, fontSize: 11, fontWeight: 800, letterSpacing: '0.08em', color: DG.deepGold }}>{doc.docCode}</span>
                        <span style={{ fontFamily: OUTFIT, fontSize: 14, fontWeight: 700, color: DG.ink, marginInlineStart: 8 }}>{doc.title}</span>
                      </div>
                      {doc.status === 'submitted' && docBadge(t('documents_status_submitted'), DG.forest, `1px solid ${DG.hairline}`)}
                    </div>
                    {docSponsors(doc.sponsors)}
                    {doc.fileUrl && doc.fileName && (
                      <InlinePdfViewer fileUrl={doc.fileUrl} fileName={doc.fileName} />
                    )}
                    {docLinkHref(doc.content) && (
                      <DocLinkRow href={docLinkHref(doc.content)!} label={t('documents_google_docs_label')} />
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Sheet>
    </div>
    </SeatArtProvider>
  );
}

export default function DelegateSession({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<GavelLoader />}>
      <DelegateSessionInner params={params} />
    </Suspense>
  );
}
