'use client';

/**
 * /conferences/new, page-by-page conference creation wizard.
 *
 * Built on the shared wizard kit (src/components/wizard.tsx). The first step
 * is one rich page (name, acronym, logo, banner, dates, with a live preview:
 * IdentityStep.tsx); the rest are one question per screen. The submit logic
 * writes exactly the same columns as before and redirects to /manage/{slug}.
 * Description and socials are collected in their own skippable step; the
 * remaining optional fields (previous editions, the finer public-page
 * details) are deferred to Settings after creation.
 *
 * The last step ends in Publish or Save as draft (owner, 22 Nov 2026; see
 * handleCreate's "PUBLISH OR SAVE AS DRAFT" block): the conference row is
 * inserted private, then the chosen button makes the final write. Visibility
 * stays editable from Settings → Privacy afterwards.
 *
 * Progress is saved as the organiser goes (12 Oct 2026, useConferenceDraft.ts
 * + src/lib/conferenceDrafts.ts): on the server once signed in, in this browser
 * before that. A signed-out visitor goes straight into step 1 (owner, 19 Oct
 * 2026: the email step is gone) and is asked to sign in only on the review
 * step, by the sign-in pop-up, after which the conference is created. If the
 * drafts SQL ever went missing, none of that runs and the wizard behaves as
 * before: sign in first, progress in component state only.
 */

import { pressAwareCommitteeType } from '@/lib/press';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Mail, Check, Gift, Banknote } from 'lucide-react';
import SiteNav from '@/components/SiteNav';
import Loader from '@/components/Loader';
import { useAuth } from '@/components/AuthProvider';
import { createClient } from '@supabase/supabase-js';
import { realtimeFallback } from '@/lib/realtimeTransport';
import { conferenceSlugAttempts, conferenceSlugLadder, conferenceYear, isSlugTakenError } from '@/lib/conferenceSlug';
import { UN_COUNTRIES, getCountryByName } from '@/lib/countries';
import { currencyForCountry } from '@/lib/currencies';
import { formatFee } from '@/lib/utils';
import { FlagImg } from '@/components/FlagImg';
import { WizardShell, TwoTabPick, CardSelect } from '@/components/wizard';
import { NEU, OUTFIT, EASE, Emoji3D } from '@/components/neu';
import { IdentityStep } from './IdentityStep';
import IntentStep from './IntentStep';
import ReviewStep, { type ReviewValues } from './ReviewStep';
import { LogoCropModal } from '@/components/LogoCropModal';
import { uploadConferenceAsset } from '@/lib/conferenceAssets';
import { normalizeSocialUrl } from '@/lib/socialLinks';
import { acronymProblem } from '@/lib/conferenceLabels';
import { deriveCommitteeAcronym } from '@/lib/presetNames';
import { INTENT_OPTIONS, intentPayload } from '@/lib/conferenceIntent';
import { friendlyError } from '@/lib/friendlyError';
import { sendChairInvite } from '@/lib/chairInvites';
// THE ORGANISER DASHBOARD'S COMMITTEE POP-UP, the very component
// /manage/[slug]/committees opens (24 Sep 2026, owner: "the committee creation
// in there should be a pop-up, EXACTLY EXACTLY how it is on the organiser
// dashboard"). The wizard opens it in DRAFT MODE (`draft` prop): same type
// chooser, same set-up card, same seat list, but Save hands the committee back
// here instead of writing, because the conference does not exist yet.
// handleCreate writes it. The medallion and type labels come from the same
// file, and the rank insignia from the account pages, so a card here draws
// exactly what the committees page draws.
import {
  CommitteeEditorModal, MonogramMedallion, medallionTone,
  type CommitteeDraft,
} from '@/components/CommitteeEditorModal';
import { effectiveEmblem, draftDelegationSize } from '@/components/committeeSetupKit';
import { normaliseCommitteeLanguage, DEFAULT_COMMITTEE_LANGUAGE } from '@/lib/committeeLanguage';
// Drafts (12 Oct 2026) and signing in to publish (19 Oct 2026).
import { openAuth } from '@/lib/authModal';
import { ensureRealName, openNameGateOnRefusal } from '@/lib/requireName';
import { useBasicsGateBlocking } from '@/lib/basicsGateState';
import RichDescriptionEditor from '@/components/RichDescriptionEditor';
import { descriptionVisibleLength } from '@/lib/richDescription';
import { buildWizardDescription } from '@/lib/wizardDescription';
import { useConferenceDraft } from './useConferenceDraft';
import { DraftStatusCard, DraftSavedNote, DraftNotice } from './DraftChrome';
import { ExistingConferencePrompt } from './ExistingConferencePrompt';
import SocialLinksRow from './SocialLinksRow';
import DelegateFeePanel, { parseFee } from './DelegateFeePanel';
import { WizardMotionStyles, WizardProgress, fadePreview } from './wizardMotion';

/** conferences.expected_delegates is a 32-bit integer; a typed phone number overflowed it (4 Dec 2026). */
const MAX_EXPECTED_DELEGATES = 20000;


// Mirrors settings' ensureRoleConfigs default set (source of truth there) —
// seeded here too so a freshly created conference already has per-role fee
// configs instead of relying on that lazy $0-delegate-fee fallback.
const ROLE_DEFAULTS = ['delegate', 'chair', 'head-delegate', 'faculty-advisor', 'observer'] as const;

// ── Step model ─────────────────────────────────────────────────────────────

const TOTAL_STEPS = 9;
const REVIEW_STEP = TOTAL_STEPS;
// 1 your conference: name + acronym (REQUIRED), logo (optional since 4 Dec
// 2026), banner (always set: a random bundled one is picked until the organiser
// chooses another, 22 Nov 2026), dates (optional) · 2 format · 3 level · 4 where
// · 5 delegates (REQUIRED) · 6 description + socials (skippable) · 7 how
// delegates pay (REQUIRED) · 8 what they will use Gavelling for (REQUIRED)
// · 9 review.
//
// THERE IS NO COMMITTEES STEP (Peter, 4 Dec 2026). It was step 6 and required
// since 22 Nov 2026, and it was where the wizard lost people: 54 drafts stopped
// there against 100 that finished, and 54 of the 56 conferences that added one
// committee to get past it never added another. Committees are added in the
// dashboard's launch track (step 2, "Add Your Committees", a slim one-page
// pop-up), and the checkmark still needs one. A draft saved before this change
// may still carry committees: they are created with the conference as before.
// Drafts saved with the old numbering (data.v 1) are moved one step back on
// restore when they were past the old step 6 (restoreDraft).
//
// Step 1 used to be four screens (name, then logo, banner and dates as steps
// 5, 8 and 9 of 12). Owner, 24 Sep 2026: "make the first wizard have more
// information in one page and better looking ... do name, logo, banner and
// dates in that first step". It is one page with a live preview now
// (IdentityStep.tsx); every rule each old step had is kept except that the logo
// was required from 22 Nov to 4 Dec 2026 and a banner is always set; the dates
// were optional (or TBD) and still are, and the last day still may not be
// before the first.
//
// THERE IS NO FEE STEP (owner, 18 Sep 2026). A price is not something to set
// before a conference exists: the conference and the delegate role config are
// created at a fee of 0 and applications closed, prices are set in Settings →
// Financials, and every public surface shows "TBD" until delegate applications
// are open (displayDelegatePrice in src/lib/publicFees.ts). Step 7 asks the
// payment METHOD first. Since 17 Dec 2026 (Peter) a paid choice also offers an
// OPTIONAL "Delegate fee" (the organiser's own number and a currency picker,
// DelegateFeePanel.tsx): typed, it is written to the delegate role's seeded
// application_role_configs row (fee_amount in major units, fee_currency) and to
// conferences.fee_currency, and Publish then opens delegate applications for it
// like a free conference; left empty, nothing changes.
//
// Every optional field stays exactly as editable from Settings afterwards as
// it already was.
//
// Committees were required here from 22 Nov to 4 Dec 2026 (see THERE IS NO
// COMMITTEES STEP above for why they left the wizard).

// STEP 7, "How Do Delegates Pay?", is asked BEFORE the insert and is REQUIRED
// (owner, 7 Oct 2026): 181 of 302 non-demo conferences had no payment_method.
// Since 12 Oct 2026 applications never wait for payments (only paying on /pay
// does), but every organizer still answers it. Since 12 Oct 2026 (owner) it asks
// ONLY whether the conference is free or paid. Paid conferences set up how
// they get paid in Financials, after the wizard, where the welcome flow does
// it properly (card, a link, a QR or bank details, the fee and add-ons):
//   free → payment_method 'manual' + FREE_PAYMENT_NOTE, which satisfies
//          conference_payments_ready() on its own
//   paid → no payment column is written (Financials sets the method up);
//          only the optional delegate fee and its currency above
// It rides along in `insertRow` (`...paymentColumns`) like every other answer,
// so there is no second write to fail. It asks no price.

// STEP 8, "What will you use Gavelling for?", is asked BEFORE the insert and
// is REQUIRED.
//
// It used to be a bonus screen shown after the row was already real, recorded
// by a follow-up UPDATE that raced a timeout. Now the answer travels inside the
// insert itself (`intent: intentPayload(intentKeys)`), so there is no second
// write to fail, nothing to time out, and no way to reach the dashboard with an
// unanswered `intent`. It sits last before the review because it is the one
// question about the organiser rather than about the conference. It has no
// skip link and a disabled Continue.


// ── Step 7, how delegates pay ──────────────────────────────────────────────

/** 'free' stores payment_method 'manual' with the free note; 'paid' stores
 *  nothing (payments are set up in Financials, owner 12 Oct 2026). */
type PayChoice = 'free' | 'paid' | '';

/** What a free conference puts on file. `conference_payments_ready()` is
 *  satisfied by either external field, so a note is enough, and the public
 *  pay page shows this sentence as the payment instructions. */
const FREE_PAYMENT_NOTE = 'This conference is free.';

// Bundled banner artwork, mirrors settings' BANNER_PRESETS so the organiser
// can set a banner during creation exactly as they would afterwards.
const BANNER_PRESETS = [
  '/banners/preset-1.jpg',
  '/banners/preset-2.jpg',
  '/banners/preset-3.jpg',
  '/banners/preset-4.jpg',
  '/banners/preset-5.jpg',
];

/** What the last step's two buttons do (owner, 22 Nov 2026). The choice
 *  survives the sign-in pop-up: a ref for the usual case, sessionStorage for a
 *  sign-in that reloads the page. An unknown value reads as the private one. */
type CreateMode = 'publish' | 'draft';
const CREATE_MODE_KEY = 'gavelling-conference-create-mode';
function rememberCreateMode(mode: CreateMode | null): void {
  try {
    if (mode) sessionStorage.setItem(CREATE_MODE_KEY, mode);
    else sessionStorage.removeItem(CREATE_MODE_KEY);
  } catch { /* storage blocked: the ref still holds the choice */ }
}
function recallCreateMode(): CreateMode {
  try { return sessionStorage.getItem(CREATE_MODE_KEY) === 'publish' ? 'publish' : 'draft'; } catch { return 'draft'; }
}

// Fluent 3D emoji picked to read small→large at a glance: one silhouette →
// two silhouettes → a huddle of people → a packed stadium for the flagship
// tier (all four asset paths verified to resolve; Emoji3D falls back to a
// lucide glyph if a CDN image ever 404s).
const DELEGATE_RANGES = [
  { key: '50', label: 'Up to 50', sub: 'Intimate', emoji: 'Bust in silhouette' },
  { key: '100', label: '~100', sub: 'Mid-size', emoji: 'Busts in silhouette' },
  { key: '250', label: '~250', sub: 'Large', emoji: 'People hugging' },
  { key: '500', label: '500+', sub: 'Flagship', emoji: 'Stadium' },
];

/** A committee as collected by the wizard: EXACTLY what the organiser
 *  dashboard's committee pop-up collects (CommitteeDraft: name, acronym,
 *  topics, difficulty, seats, groups, delegation size, emblem, language, type),
 *  plus a local list key.
 *
 *  EVERY field here is persisted by handleCreate: the `conference_committees`
 *  insert writes the committee, and the `committee_country_slots` insert right
 *  after it writes the seats. If you add one, add it there too.
 *
 *  Chairs are collected as `chairInvites` (email, optional name and title) and
 *  invited by handleCreate once the committee exists (sendChairInvite). Seating
 *  an accepted applicant stays in /manage/[slug]/committees: a new conference
 *  has no applicants. */
interface DraftCommittee extends CommitteeDraft {
  /** Local list key only. The DB mints the real id. */
  key: string;
}

/** Case/space-insensitive identity, so "unsc " and "UNSC" are one committee. */
function committeeKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

// ── Small shared bits ──────────────────────────────────────────────────────

// Taste board (CLAUDE.md §8): a label above a white box, never a pressed-in
// well; white cards with a soft forest-tinted shadow, never neumorphic; the
// main button is the forest gradient rounded rectangle in sentence case.
const FIELD_BORDER = 'rgba(27,56,40,0.22)';
const CARD_SHADOW = '0 1px 2px rgba(27,56,40,0.06), 0 6px 20px -6px rgba(27,56,40,0.16)';
const FOREST_BUTTON = 'linear-gradient(90deg,#1B3828 0%,#2A5A3C 55%,#1E4A31 100%)';

const bigInputStyle: React.CSSProperties = {
  width: '100%',
  backgroundColor: '#FFFFFF',
  border: `1.5px solid ${FIELD_BORDER}`,
  borderRadius: 12,
  padding: '14px 16px',
  fontSize: 16,
  fontWeight: 600,
  color: NEU.ink,
  fontFamily: OUTFIT,
  outline: 'none',
  transition: `border-color 180ms ${EASE}`,
};

function focusForest(e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
  e.currentTarget.style.borderColor = NEU.forest;
}
function blurClear(e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
  e.currentTarget.style.borderColor = FIELD_BORDER;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      style={{
        fontFamily: OUTFIT, fontSize: 14, fontWeight: 700,
        color: NEU.ink, marginBottom: 8,
      }}
    >
      {children}
    </p>
  );
}

function ErrorNote({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="flex items-center gap-1.5"
      style={{ color: NEU.amber, fontFamily: OUTFIT, fontSize: 13, fontWeight: 600, marginTop: 8 }}
    >
      <AlertTriangle size={14} />
      {children}
    </p>
  );
}

/** Subtle third choice under a TwoTabPick (hybrid / both). */
function TertiaryPick({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="focus:outline-none"
      style={{
        marginTop: 14,
        padding: '10px 20px',
        borderRadius: 10,
        border: selected ? `2px solid ${NEU.forest}` : `2px solid ${FIELD_BORDER}`,
        backgroundColor: '#FFFFFF',
        boxShadow: selected ? CARD_SHADOW : 'none',
        color: selected ? NEU.forest : NEU.ink,
        fontFamily: OUTFIT, fontSize: 14, fontWeight: 700,
        cursor: 'pointer',
        transition: `border-color 220ms ${EASE}, box-shadow 220ms ${EASE}, color 220ms ${EASE}`,
      }}
    >
      {label}
    </button>
  );
}

/** Muted text button for skippable steps. */
function SkipLink({ label, onClick }: { label: string; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="focus:outline-none"
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        fontFamily: OUTFIT, fontSize: 14, fontWeight: 700,
        color: hovered ? NEU.forest : NEU.ink,
        textDecoration: 'underline', textDecorationThickness: 1.5,
        textUnderlineOffset: 3, transition: `color 200ms ${EASE}`,
      }}
    >
      {label}
    </button>
  );
}

/** The committee's picture, exactly what /manage/[slug]/committees draws: the
 *  emblem it will be saved with (`effectiveEmblem`: the organiser's own pick or
 *  upload, else what the name resolves to), and the gradient monogram
 *  medallion when there is none. */
function CommitteeEmblem({ committee, size }: { committee: DraftCommittee; size: number }) {
  const emblem = effectiveEmblem(committee);
  if (emblem) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={emblem}
        alt=""
        style={{
          width: size, height: size, objectFit: 'contain', flexShrink: 0,
          filter: 'drop-shadow(0 6px 12px color-mix(in srgb, var(--gv-main) 24%, transparent))',
        }}
      />
    );
  }
  return (
    <MonogramMedallion
      text={committee.abbreviation || committee.name}
      tone={medallionTone(committee.type)}
      size={size}
    />
  );
}

/** The main action: the Airbnb-style forest gradient rounded rectangle,
 *  sentence case, white text (taste board two, CLAUDE.md §8). */
function PrimaryButton({ children, disabled, onClick, style }: {
  children: React.ReactNode; disabled?: boolean; onClick: () => void; style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:shadow-[0_0_0_3px_#EED98A] transition-[transform,filter,opacity] duration-200 enabled:hover:brightness-110 enabled:active:scale-[0.98]"
      style={{
        background: FOREST_BUTTON, color: '#FFFFFF', border: 'none', borderRadius: 11,
        padding: '13px 30px', fontFamily: OUTFIT, fontSize: 15, fontWeight: 700,
        cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.45 : 1,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

function ContinueButton({ label = 'Continue', disabled, onClick }: { label?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <div className="flex justify-center" style={{ marginTop: 24 }}>
      <PrimaryButton onClick={onClick} disabled={disabled}>
        {label}
      </PrimaryButton>
    </div>
  );
}

// ── Acronym suggestion ─────────────────────────────────────────────────────

const STOP_WORDS = new Set(['the', 'of', 'and', 'for', 'a', 'an', 'in', 'on', 'at']);

function suggestAcronym(fullName: string): string {
  const initials = fullName
    .split(/[\s-]+/)
    .filter((w) => w && !STOP_WORDS.has(w.toLowerCase()))
    // The first LETTER OR DIGIT of the word, not its first character.
    // "Model UN (Bangalore)" used to suggest "MU(", which fails
    // ACRONYM_ALLOWED and disabled Continue with a red error under a field the
    // organiser had never touched. A word with nothing usable in it drops out.
    .map((w) => w.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '')
    .join('');
  // Never suggest a value the organiser would then have to repair. Anything
  // acronymProblem() rejects (under 2 characters, over 40) becomes an empty
  // field, which reads as "please fill this in" and never as an error.
  if (acronymProblem(initials)) return '';
  // Conferences do NOT need 'MUN' in their acronym. Only suggest a …MUN acronym
  // when the full name actually ends with "Model United Nations" (or a variant:
  // "Model UN" / "MUN") — those already yield …MUN from the initials anyway.
  // Otherwise the acronym is just the organizer's plain initials.
  return initials;
}


// ── Main page ──────────────────────────────────────────────────────────────

export default function NewConferencePage() {
  const router = useRouter();
  const { user, session, profile, loading } = useAuth();

  function getAuthedClient() {
    return createClient(
      'https://luruhkwrgisytejswlas.supabase.co',
      'sb_publishable_k7NdduzaXK358z8ew18ZKA_vBSieDlV',
      session ? { ...realtimeFallback(), global: { headers: { Authorization: 'Bearer ' + session.access_token } } } : realtimeFallback()
    );
  }

  // The auth gate now waits for the drafts check, further down (after
  // useConferenceDraft): signed-out visitors may start listing when drafts
  // exist, and are sent to sign in exactly as before when they do not.

  const [step, setStep] = useState(1);
  const [returnToReview, setReturnToReview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Which last-step button is running, for its "Publishing" / "Saving" label.
  const [submittingMode, setSubmittingMode] = useState<CreateMode>('publish');
  // The button pressed before a signed-out visitor was sent to sign in.
  const createModeRef = useRef<CreateMode | null>(null);
  const [error, setError] = useState('');
  const [stepError, setStepError] = useState('');
  // Which way the last step change went, for the slide (forward from the right, Back from the left).
  const [stepDir, setStepDir] = useState<'fwd' | 'back'>('fwd');
  const stageRef = useRef<HTMLDivElement>(null);

  // Answers
  const [fullName, setFullName] = useState('');
  const [acronym, setAcronym] = useState('');
  const acronymTouched = useRef(false);
  const [contactEmail, setContactEmail] = useState('');
  const [format, setFormat] = useState<'in-person' | 'online' | 'hybrid' | ''>('');
  const [studentLevel, setStudentLevel] = useState<'school' | 'university' | 'both' | ''>('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  // Dates "to be decided": the conference can be created and take applications
  // before dates are fixed. A TBD conference is public like any other; Explore
  // lists it under "Dates to Be Decided" until dates are set.
  const [datesTbd, setDatesTbd] = useState(false);
  const [delegateRange, setDelegateRange] = useState('');
  const [expectedDelegates, setExpectedDelegates] = useState('');
  // Committees. No wizard step asks for them any more (see the step
  // model note at the top of this file); a restored older draft or the review
  // step may still hold some. Written to conference_committees by
  // handleCreate, right after the conferences row.
  //
  // `committeeModal` is the open pop-up: null key = adding a new committee,
  // otherwise the key of the committee being edited. The pop-up itself is the
  // dashboard's CommitteeEditorModal in draft mode, so everything it collects
  // is a field of CommitteeDraft and nothing typed there can be dropped on the
  // way to the insert.
  const [committees, setCommittees] = useState<DraftCommittee[]>([]);
  const [committeeModal, setCommitteeModal] = useState<{ editingKey: string | null; nonce: number } | null>(null);

  // Logo (required) + banner (always set), step 1. Assets upload to storage as they
  // are picked, under a client-minted conference id, reused verbatim by the
  // insert below so logo_url / banner_url land on the created row.
  const conferenceIdRef = useRef<string>('');
  if (!conferenceIdRef.current) conferenceIdRef.current = crypto.randomUUID();
  // Set only when a creation got as far as a real conferences row that could
  // NOT be rolled back (see handleCreate). A retry then skips straight to the
  // committee insert instead of minting a second conference.
  const createdSlugRef = useRef<string>('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState('');
  const [logoCropFile, setLogoCropFile] = useState<File | null>(null);
  const [bannerUrl, setBannerUrl] = useState('');
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerError, setBannerError] = useState('');

  // Free or paid (step 7). Required, and written as part of the conferences insert.
  const [payChoice, setPayChoice] = useState<PayChoice>('');
  // The optional delegate fee asked under a paid choice (Peter, 17 Dec 2026):
  // the organiser's own number in MAJOR units (25 = 25.00, what Settings writes
  // to application_role_configs.fee_amount) and the currency they picked. An
  // empty currency means "not picked": the picker shows the country's
  // suggestion and it is written only when a fee is typed.
  const [feeAmount, setFeeAmount] = useState('');
  const [feeCurrency, setFeeCurrency] = useState('');

  // What they came here to do (step 8). Required, and written as part of the
  // conferences insert — there is no second write and nothing to fail.
  const [intentKeys, setIntentKeys] = useState<string[]>([]);

  // Description + social links (all skippable). Stored raw here; each social
  // value is passed through normalizeSocialUrl at insert time so bare handles
  // ("@mymun") and domains ("mymun.org") become valid absolute URLs.
  const [description, setDescription] = useState('');
  const [instagram, setInstagram] = useState('');
  const [facebook, setFacebook] = useState('');
  const [tiktok, setTiktok] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [website, setWebsite] = useState('');

  // Pre-fill email from profile (same behaviour as the old form).
  useEffect(() => {
    if (profile?.email && !contactEmail) setContactEmail(profile.email);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.email]);

  // ── Server-side draft (12 Oct 2026) ──────────────────────────────────────
  // Every answer above, as one JSON object, saved by useConferenceDraft about a
  // second after each change and at once on a step change. `restoreDraft` is
  // its inverse. Upload state, errors and pop-ups are not answers and are not
  // saved. The conference id minted at mount rides along, because the logo,
  // banner and emblem files were uploaded under it.
  const draftData = useMemo(() => ({
    v: 2,
    conferenceId: conferenceIdRef.current,
    fullName, acronym, contactEmail, format, studentLevel, country, city,
    startDate, endDate, datesTbd, delegateRange, expectedDelegates,
    committees, logoUrl, bannerUrl, payChoice, intentKeys,
    description, instagram, facebook, tiktok, whatsapp, website,
    feeAmount, feeCurrency,
  }), [
    fullName, acronym, contactEmail, format, studentLevel, country, city,
    startDate, endDate, datesTbd, delegateRange, expectedDelegates,
    committees, logoUrl, bannerUrl, payChoice, intentKeys,
    description, instagram, facebook, tiktok, whatsapp, website,
    feeAmount, feeCurrency,
  ]);

  function restoreDraft(d: Record<string, unknown>, savedStep: number) {
    const str = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '');
    const id = str('conferenceId');
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) conferenceIdRef.current = id;
    setFullName(str('fullName'));
    setAcronym(str('acronym'));
    acronymTouched.current = !!str('acronym') && str('acronym') !== suggestAcronym(str('fullName'));
    if (str('contactEmail')) setContactEmail(str('contactEmail'));
    const f = str('format');
    setFormat(f === 'in-person' || f === 'online' || f === 'hybrid' ? f : '');
    const lv = str('studentLevel');
    setStudentLevel(lv === 'school' || lv === 'university' || lv === 'both' ? lv : '');
    setCountry(str('country'));
    setCity(str('city'));
    setStartDate(str('startDate'));
    setEndDate(str('endDate'));
    setDatesTbd(d.datesTbd === true);
    setDelegateRange(str('delegateRange'));
    setExpectedDelegates(str('expectedDelegates'));
    setCommittees(
      Array.isArray(d.committees)
        ? (d.committees as DraftCommittee[]).filter((c) => c && typeof c.name === 'string' && typeof c.key === 'string')
        : [],
    );
    setLogoUrl(str('logoUrl'));
    setBannerUrl(str('bannerUrl'));
    const pc = str('payChoice');
    setPayChoice(pc === 'free' || pc === 'paid' ? pc : '');
    setIntentKeys(
      Array.isArray(d.intentKeys)
        ? (d.intentKeys as unknown[]).filter((k): k is string => typeof k === 'string' && INTENT_OPTIONS.some((o) => o.key === k))
        : [],
    );
    setDescription(str('description'));
    setInstagram(str('instagram'));
    setFacebook(str('facebook'));
    setTiktok(str('tiktok'));
    setWhatsapp(str('whatsapp'));
    setWebsite(str('website'));
    // The delegate fee (added 17 Dec 2026; older drafts simply have none).
    const fa = str('feeAmount');
    setFeeAmount(/^\d{1,10}(\.\d{0,2})?$/.test(fa) ? fa : '');
    const fc = str('feeCurrency').toUpperCase();
    setFeeCurrency(/^[A-Z]{3}$/.test(fc) ? fc : '');
    setReturnToReview(false);
    // A draft saved with the old numbering (v 1, ten steps with committees at 6)
    // moves one step back when it was past the committees step.
    let at = Math.round(savedStep) || 1;
    if (d.v !== 2 && at >= 7) at -= 1;
    setStep(Math.min(REVIEW_STEP, Math.max(1, at)));
  }

  const draft = useConferenceDraft({
    userId: user?.id ?? null,
    accessToken: session?.access_token ?? null,
    authLoading: loading,
    data: draftData,
    step,
    hasContent: !!fullName.trim() || step > 1,
    restore: restoreDraft,
  });

  // A BANNER IS ALWAYS SET (owner, 22 Nov 2026). With none (a fresh start, or a
  // restored draft that had none) one of the bundled presets is picked at
  // random, in an effect after mount and after the draft restore, never during
  // render, so server and client HTML match. The organiser can still pick
  // another preset or upload their own; nothing offers to leave it empty.
  const draftReady = !draft.booting && draft.status === 'ready';
  useEffect(() => {
    if (!draftReady || bannerUrl) return;
    let cancelled = false;
    // A microtask later, so no state is set synchronously in the effect body.
    void Promise.resolve().then(() => {
      if (!cancelled) setBannerUrl(BANNER_PRESETS[Math.floor(Math.random() * BANNER_PRESETS.length)]);
    });
    return () => { cancelled = true; };
  }, [draftReady, bannerUrl]);

  // Auth gate. Without drafts (the SQL not applied), unchanged from the old
  // form: signed-out visitors go to sign in.
  useEffect(() => {
    if (!loading && !user && draft.available === false) {
      router.replace('/auth/signin?next=/conferences/new');
    }
  }, [loading, user, router, draft.available]);

  // Signed out: no email step (owner, 19 Oct 2026). They start at step 1 and
  // sign in on the review step; the contact email is then their account's.

  const acronymError = acronym ? acronymProblem(acronym) : '';

  // Local "today" (YYYY-MM-DD), start date can't be before it.
  const todayISO = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const countryOptions = useMemo(
    () =>
      UN_COUNTRIES.map((c) => ({
        key: c.name,
        label: c.name,
        icon: <FlagImg code={c.code} size={42} />,
      })),
    [],
  );

  // ── How delegates pay (step 7) ───────────────────────────────────────────

  /**
   * The payment columns `insertRow` spreads. An EMPTY object for 'paid', so
   * the insert writes no payment column at all and Financials sets it up.
   * Computed here, not inside handleCreate, so the review row and the insert
   * can never disagree about what will be stored.
   */
  const paymentColumns = useMemo((): {
    payment_method?: 'manual';
    external_payment_url?: string | null;
    external_payment_note?: string | null;
  } => {
    if (payChoice === 'free') {
      return { payment_method: 'manual', external_payment_url: null, external_payment_note: FREE_PAYMENT_NOTE };
    }
    return {};
  }, [payChoice]);

  const paymentAnswered = payChoice === 'free' || payChoice === 'paid';

  // The delegate fee, only for a paid conference. The picker shows the pick,
  // else the currency the conference's country suggests, else USD. The currency
  // is written only when the organiser typed a fee or picked one themselves, so
  // leaving both alone keeps today's behaviour exactly.
  const suggestedCurrency = currencyForCountry(getCountryByName(country)?.code)?.code ?? 'USD';
  const shownCurrency = feeCurrency || suggestedCurrency;
  const feeValue = payChoice === 'paid' ? parseFee(feeAmount) : 0;
  const writtenCurrency = payChoice === 'paid' ? shownCurrency : '';

  // A soft fade on the live previews (step 1 and the review) a moment after
  // anything they show changed. Not on the first render, not under reduced motion.
  const previewFirst = useRef(true);
  useEffect(() => {
    if (previewFirst.current) { previewFirst.current = false; return; }
    const t = window.setTimeout(() => fadePreview(stageRef.current), 140);
    return () => window.clearTimeout(t);
  }, [
    fullName, acronym, logoUrl, bannerUrl, startDate, endDate, datesTbd, country, city, format,
    studentLevel, expectedDelegates, description, instagram, facebook, tiktok, whatsapp, website, committees,
  ]);

  // ── Committees (only from a draft saved before 4 Dec 2026, and the review step) ──────────────────────────────────────────────────
  function removeCommittee(key: string) {
    setCommittees((prev) => prev.filter((c) => c.key !== key));
    setStepError('');
  }

  function openNewCommittee() {
    setStepError('');
    setCommitteeModal({ editingKey: null, nonce: Date.now() });
  }

  function openEditCommittee(c: DraftCommittee) {
    setStepError('');
    setCommitteeModal({ editingKey: c.key, nonce: Date.now() });
  }

  /**
   * The pop-up's Save, in draft mode. Returns a sentence the pop-up shows (and
   * stays open) when it refuses, or null to accept and close.
   *
   * Identity is the NAME (seats are matched back to the minted committee ids by
   * name in handleCreate), so a second committee with the same name is
   * refused. The acronym is only derived when the organiser left the field
   * empty, so a short name they typed is never overwritten; that is how the
   * wizard has always stored it.
   */
  function saveDraftCommittee(editingKey: string | null, d: CommitteeDraft): string | null {
    const name = d.name.trim();
    if (!name) return 'Committee name is required.';
    const clash = committees.some((c) => committeeKey(c.name) === committeeKey(name) && c.key !== editingKey);
    if (clash) return `${name} is already on your list.`;
    const saved: DraftCommittee = {
      ...d,
      key: editingKey ?? crypto.randomUUID(),
      name,
      abbreviation: d.abbreviation.trim() || deriveCommitteeAcronym(name),
    };
    setCommittees((prev) =>
      editingKey ? prev.map((c) => (c.key === editingKey ? saved : c)) : [...prev, saved],
    );
    setStepError('');
    return null;
  }

  /** A Publish press whose account pop-up was closed must not publish on a later sign-in. */
  function dropPendingCreate() {
    draft.clearPendingCreate();
    createModeRef.current = null;
    rememberCreateMode(null);
  }

  function goTo(next: number) {
    dropPendingCreate();
    setStepError('');
    setStepDir(next >= step ? 'fwd' : 'back');
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function advance(from: number) {
    if (returnToReview) {
      setReturnToReview(false);
      goTo(REVIEW_STEP);
    } else {
      goTo(from + 1);
    }
  }

  function editFromReview(target: number) {
    setReturnToReview(true);
    goTo(target);
  }

  function back() {
    if (returnToReview) {
      setReturnToReview(false);
      goTo(REVIEW_STEP);
    } else if (step > 1) {
      goTo(step - 1);
    }
  }

  // ── Logo + banner uploads (same recipe as Settings) ──────────────────────
  async function handleLogoUpload(file: File) {
    if (!session) {
      setLogoError('Sign in to upload your logo. Your answers are saved.');
      dropPendingCreate();
      if (draft.available) openAuth();
      return;
    }
    setLogoUploading(true);
    setLogoError('');
    const supabase = getAuthedClient();
    const res = await uploadConferenceAsset(supabase, 'logos', conferenceIdRef.current, file);
    setLogoUploading(false);
    if (res.error || !res.url) { setLogoError(res.error || 'Upload failed.'); return; }
    setLogoUrl(res.url);
    setStepError('');
  }

  async function handleBannerUpload(file: File) {
    if (!session) {
      setBannerError('Sign in to upload a banner, or pick one of ours. Your answers are saved.');
      dropPendingCreate();
      if (draft.available) openAuth();
      return;
    }
    setBannerUploading(true);
    setBannerError('');
    const supabase = getAuthedClient();
    const res = await uploadConferenceAsset(supabase, 'banners', conferenceIdRef.current, file);
    setBannerUploading(false);
    if (res.error || !res.url) { setBannerError(res.error || 'Upload failed.'); return; }
    setBannerUrl(res.url);
  }

  // ── Submit, preserved exactly from the old form ─────────────────────────
  async function handleCreate(modeArg?: CreateMode) {
    // The pending-create effect calls this with no argument: the choice made
    // before the sign-in pop-up comes back from the ref (or sessionStorage).
    const mode: CreateMode = modeArg ?? createModeRef.current ?? recallCreateMode();

    // What a conference needs to be created: a banner (always set, see step 1).
    // The logo and committees are optional since 4 Dec 2026 (Peter).
    if (!bannerUrl) { editFromReview(1); setStepError('Pick a banner to continue.'); return; }

    if (!user || !session) {
      // Signed out: save the answers (in this browser, or to their server
      // draft), ask them to sign in (or make an account) in the pop-up, and
      // create it the moment they are back (the pending-create effect below).
      // The insert needs auth.uid().
      if (draft.available) {
        createModeRef.current = mode;
        rememberCreateMode(mode);
        await draft.flush();
        draft.markPendingCreate();
        // The buttons read Publish / Save as draft signed out too (owner,
        // 23 Nov 2026); the account is asked for only here, in the pop-up.
        openAuth({
          step: 'signup',
          title: mode === 'draft' ? 'Create an Account to Save Your Draft' : 'Create an Account to Publish',
          notice: mode === 'draft'
            ? 'Your answers are saved. Make a free account, or log in, and we save your conference as a private draft straight away.'
            : 'Your answers are saved. Make a free account, or log in, and we publish your conference straight away.',
        });
        return;
      }
      setError('You must be signed in to create a conference.');
      return;
    }
    setSubmitting(true);
    setSubmittingMode(mode);
    setError('');
    // Consumed: from here the choice lives in `mode`.
    createModeRef.current = null;
    rememberCreateMode(null);

    try {
      const supabase = getAuthedClient();

      // Publishing needs a real first and last name (Peter, 22 Dec 2026). Asked
      // before anything is written; every answer stays for the next press.
      if (mode === 'publish' && !(await ensureRealName(supabase, user.id, 'publish'))) {
        setSubmitting(false);
        return;
      }

      // Minted client-side (at mount) so the logo/banner uploads earlier in the
      // wizard, the role-config seeding insert below, and this row all share one
      // id without reading it back (see the RETURNING/RLS note just below).
      const conferenceId = conferenceIdRef.current;

      // Non-empty only on a retry after a committee insert failed AND could not
      // be rolled back: that conferences row is real and already ours, so we
      // skip straight to the committees instead of minting a second conference.
      let slug = createdSlugRef.current;

      if (!slug) {
        // Short, human URLs: /conferences/limun2027. The ladder and the reasons
        // behind it live in src/lib/conferenceSlug.ts. `attempts` is ordered
        // best-first and always ends with a legacy random-suffix slug, so the
        // loop below can never run out of names.
        const attempts = await conferenceSlugAttempts(supabase, {
          acronym,
          fullName,
          year: datesTbd ? null : conferenceYear(startDate, endDate),
        });

        // No .select() after insert: the new row is only SELECT-visible once the
        // ownership trigger has run, so RETURNING fails RLS for private conferences.
        // We already know the slug, we generated it.
        const insertRow = (slug: string) => ({
            id: conferenceId,
            slug,
            organizer_id: user.id,
            full_name: fullName,
            acronym: acronym.trim(),
            contact_email: contactEmail,
            student_level: studentLevel,
            start_date: datesTbd ? null : (startDate || null),
            end_date: datesTbd ? null : (endDate || null),
            dates_tbd: datesTbd,
            country,
            city,
            format,
            // Step 5 has no skip, so this always carries a real number.
            // The 0 fallback stays as a belt-and-braces default: the column is
            // `integer NOT NULL` with no default, and writing null used to fail
            // the WHOLE insert with a 23502 after the organiser had filled in
            // every step. 0 is the sentinel the rest of the product already
            // reads as "no expectation set" — conference_setup_status() does
            // `coalesce(expected_delegates, 0)` and passes the committees
            // checklist row on `v_expected = 0`, the dashboard guards on
            // `expectedDelegates > 0` and offers SET AN EXPECTED HEAD COUNT,
            // and admin's isShortOnSeats() skips it.
            expected_delegates: expectedDelegates ? Math.min(MAX_EXPECTED_DELEGATES, Math.max(0, parseInt(expectedDelegates) || 0)) : 0,
            // How delegates pay, step 7. An EMPTY spread for 'paid', so that
            // answer writes no payment column at all.
            ...paymentColumns,
            // The organiser's delegate-fee currency (step 7), only when they gave one.
            ...(writtenCurrency ? { fee_currency: writtenCurrency } : {}),
            // What they came here to do, step 8. Part of the insert, so it can
            // never be a follow-up write that fails after the conference is real.
            intent: intentPayload(intentKeys),
            // No price is asked while creating (see the step model): the
            // legacy conference-level fee columns keep their defaults.
            // The organiser's own words win. A blank description gets a plain
            // two or three sentence one built from their answers (Peter, 17 Dec
            // 2026), so a new public page never opens empty.
            description:
              (descriptionVisibleLength(description) > 0 ? description.trim() : '') ||
              buildWizardDescription({ fullName, acronym, format, studentLevel, country, city, expectedDelegates }) ||
              null,
            instagram_url: normalizeSocialUrl(instagram, 'instagram'),
            facebook_url: normalizeSocialUrl(facebook, 'facebook'),
            tiktok_url: normalizeSocialUrl(tiktok, 'tiktok'),
            whatsapp_url: normalizeSocialUrl(whatsapp, 'whatsapp'),
            website_url: normalizeSocialUrl(website),
            logo_url: logoUrl || null,
            banner_url: bannerUrl || null,
            is_public: false,
            status: 'private',
            predecessor_conference_id: null,
        });

        // `conferences.slug` has a real UNIQUE constraint, so the pre-filter in
        // conferenceSlugAttempts is an optimisation, not the guarantee: two
        // organizers creating the same acronym+year at the same moment can both
        // see a rung free. Walk down the list on a slug 23505 rather than failing
        // the creation. Any other error is real and aborts immediately.
        let dbError: { code?: string; message: string } | null = null;
        for (const candidate of attempts) {
          const { error } = await supabase.from('conferences').insert(insertRow(candidate));
          if (!error) { slug = candidate; dbError = null; break; }
          dbError = error;
          if (!isSlugTakenError(error)) break;
        }

        if (dbError || !slug) {
          setSubmitting(false);
          setError(dbError ? friendlyError(dbError, "Couldn't create your conference. Please try again.") : "Couldn't create your conference: we couldn't assign a URL for it. Please try again.");
          return;
        }

        // Seed default per-role application configs so every role has a row
        // (fee 0, closed) from day one; prices are set in Settings →
        // Financials. Non-fatal: Settings' own ensureRoleConfigs seeds them
        // lazily if the insert below fails.
        const { error: roleConfigError } = await supabase.from('application_role_configs').insert(
          ROLE_DEFAULTS.map(role => ({
            conference_id: conferenceId,
            role,
            // The currency rides on every row: a row inserted with a price keeps
            // its own currency and (role_currency_sync) would make it the
            // conference's, so the default GBP must never be left to do that.
            ...(writtenCurrency ? { fee_currency: writtenCurrency } : {}),
            // Applications start CLOSED here. Since 17 Dec 2026 (Peter) a FREE
            // conference, and a PAID one whose organiser typed a fee, opens its
            // delegate applications on Publish (see the update after the publish
            // write below); a paid one with no fee still sets it in Settings, so
            // nothing here opens a role by itself.
            is_enabled: false,
            // Major units, as Settings writes it. Only the delegate row carries
            // the fee the organiser typed on step 7; every other role starts at 0.
            fee_amount: role === 'delegate' ? feeValue : 0,
            auto_accept: false,
            payment_timing: 'anytime' as const,
            hide_dashboard_until_paid: false,
            custom_questions: [],
          }))
        );
        if (roleConfigError) {
          console.error('Failed to seed role configs:', roleConfigError.message);
        }
      }

      // Committees, when the draft has any (optional since 4 Dec 2026; they are
      // normally added in the dashboard's launch track). NOT best-effort when
      // there are some: they cannot be written before the conference
      // (conference_id is a FK), so a failure is undone rather than shrugged off.
      //
      // EVERY field the committee pop-up collects is written here (23 Sep
      // 2026; the pop-up itself since 24 Sep): name, abbreviation, type, difficulty,
      // topics, delegation size, parliamentary groups and the emblem. Nothing
      // the organiser filled in the pop-up is dropped. The emblem goes through
      // `effectiveEmblem`, the one derivation the committee editor saves with
      // too: their own pick or upload when they made one, otherwise whatever
      // `matchPresetEmblem` resolves from the name and acronym.
      //
      // total_slots mirrors the roster, exactly as CommitteeEditorModal writes
      // it. A committee left with NO seats still has to say 1: the column
      // carries a `total_slots > 0` CHECK, so 0 is rejected outright and 1 is
      // the smallest the schema allows. It is a placeholder in that case and
      // nothing that matters counts it — the dashboard's seat coverage sums
      // `committee_country_slots`, so a seatless committee cannot falsely tick
      // "Add committees with enough seats".
      //
      // `.select('id, name')` because the seats and the chair invites below need
      // the minted ids. With no committees nothing is inserted.
      const { data: createdCommittees, error: committeesError } = committees.length === 0
        ? { data: [] as { id: string; name: string }[], error: null }
        : await supabase
        .from('conference_committees')
        .insert(
          committees.map((c) => ({
            conference_id: conferenceId,
            name: c.name,
            abbreviation: c.abbreviation || null,
            committee_type: pressAwareCommitteeType(c.type, c.name, c.abbreviation),
            difficulty: c.difficulty,
            topics: c.topics,
            total_slots: Math.max(1, c.roster.length),
            delegation_size: draftDelegationSize(c),
            groups: c.type === 'custom' ? c.groups : [],
            logo_url: effectiveEmblem(c),
            working_language: normaliseCommitteeLanguage(c.workingLanguage) ?? DEFAULT_COMMITTEE_LANGUAGE,
          }))
        )
        .select('id, name');

      if (committeesError) {
        // Roll the conference back so a failed creation leaves nothing behind.
        // `delete_conference` is the owner-only SECURITY DEFINER RPC Settings
        // deletes with — `conferences` has no DELETE policy, so a plain
        // .delete() would silently affect zero rows. Every child table cascades.
        const { error: rollbackError } = await supabase.rpc('delete_conference', { p_conference_id: conferenceId });
        setSubmitting(false);
        if (rollbackError) {
          // The row survived the rollback. It is a real conference and they own
          // it, so don't strand them behind a button that can only fail: keep
          // the id and slug, and let the next press retry just the committees.
          createdSlugRef.current = slug;
          setError(
            friendlyError(committeesError, "Your conference was saved, but its committees were not.") +
            ' Press Publish or Save as draft again to add them.'
          );
          return;
        }
        // Nothing was created. The id is spent, a retry needs a fresh one (the
        // uploaded logo/banner URLs stay valid whatever id the next row gets).
        conferenceIdRef.current = crypto.randomUUID();
        setError(friendlyError(committeesError, 'Could not save your committees.') + ' Nothing was created, please try again.');
        return;
      }

      // SEATS. The pop-up collects a full roster, so it has to land
      // somewhere — a country list the organiser picked and then could not find
      // would be worse than never offering the control. Matched back to the
      // minted ids BY NAME rather than by position: names are unique across the
      // wizard's list (`committeeKey` refuses a duplicate), and nothing
      // promises an INSERT returns its rows in input order.
      //
      // Written exactly as CommitteeEditorModal's own create writes them, one
      // for one. The database adds each seat to its committee's room as it is
      // saved (trigger zz_room_seats_ins).
      //
      // NOT a rollback path, unlike the committees above. The conference and
      // its committees exist and are useful; a failed seat write is fixed in
      // Manage → Committees in a few taps, and deleting a real conference over
      // it would be far more destructive than the fault.
      const slotRows = committees.flatMap((c) => {
        const created = (createdCommittees ?? []).find((r) => committeeKey(r.name) === committeeKey(c.name));
        if (!created) return [];
        const size = draftDelegationSize(c);
        const isCustom = c.type === 'custom';
        return c.roster.map((r) => ({
          conference_committee_id: created.id,
          country_code: getCountryByName(r.name)?.code ?? r.name,
          country_name: r.name,
          delegation_size: size,
          importance: r.importance,
          is_observer: !!r.isObserver,
          logo_url: r.logoUrl ?? null,
          group_id: isCustom ? (r.groupId && c.groups.some((g) => g.id === r.groupId) ? r.groupId : null) : null,
        }));
      });
      if (slotRows.length > 0) {
        const { error: slotsError } = await supabase
          .from('committee_country_slots')
          .insert(slotRows);
        if (slotsError) {
          console.error('Failed to seed committee seats:', slotsError.message);
        }
      }

      // LIVE ROOMS: the database creates each committee's room (session code and
      // chair password, pre-session) in the same step as the committee insert
      // above (trigger zz_committee_room_on_insert, owner 10 Nov 2026), and adds
      // the seats below to it as they are saved. Nothing to do here.

      // ── CHAIR INVITES (owner, 22 Nov 2026) ──────────────────────────────
      //
      // The chairs the organiser listed in each committee's pop-up are invited
      // now that the committees have ids, whether the conference is published
      // or saved as a draft. Sequential, and a failed invite never blocks
      // creation: the failures are counted and the dashboard is told through
      // `invites_failed` (the committee's chairs section can resend them).
      let invitesFailed = 0;
      for (const c of committees) {
        const invites = c.chairInvites ?? [];
        if (invites.length === 0) continue;
        const created = (createdCommittees ?? []).find((r) => committeeKey(r.name) === committeeKey(c.name));
        if (!created) { invitesFailed += invites.length; continue; }
        for (const inv of invites) {
          try {
            const res = await sendChairInvite(supabase, {
              conferenceId,
              committeeId: created.id,
              committeeName: c.name,
              email: inv.email,
              name: inv.name,
              title: inv.title ?? null,
            });
            if (!res.ok) invitesFailed += 1;
          } catch {
            invitesFailed += 1;
          }
        }
      }

      // ── PUBLISH OR SAVE AS DRAFT (owner, 22 Nov 2026) ───────────────────
      //
      // A conference needs a banner to be created (logo and committees are
      // optional since 4 Dec 2026), and the organiser chooses at the end. The row above is inserted private
      // (is_public false, status 'private'); this is the final write, verified
      // with .select('id') and a row count.
      //   Publish: is_public true, status 'public' (a database trigger clears
      //   auto_publish_at when is_public changes). If it is refused, for
      //   example by the CHECK conferences_no_test_public on a test-style name,
      //   the conference is NOT lost: it stays private and the dashboard is
      //   told through `publish_failed`.
      //   Save as draft: auto_publish_at is cleared so the old 3 day automatic
      //   go-live (stamped by the insert trigger) never fires. The conference
      //   stays private until it is published from the dashboard. A failure
      //   here is non-fatal.
      let publishFailed = false;
      let conferenceNameRefused = false;
      if (mode === 'publish') {
        const { data: pubRows, error: pubError } = await supabase
          .from('conferences')
          .update({ is_public: true, status: 'public' })
          .eq('id', conferenceId)
          .select('id');
        if (pubError || (pubRows ?? []).length !== 1) {
          publishFailed = true;
          console.error('Publish on create was refused:', pubError?.message ?? 'no row updated');
          // The pop-up is site-wide, so it stays open on the dashboard.
          openNameGateOnRefusal(pubError, supabase, user.id, 'publish');
          conferenceNameRefused = !!pubError?.message.includes('conference_name_not_real');
        } else {
          // Ping search engines (IndexNow) like Publish on the dashboard does.
          void fetch('/api/indexnow', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slug }),
          }).catch(() => {});

          // Peter, 17 Dec 2026: only 31 of 87 new conferences ever opened
          // applications, so a FREE conference opens its DELEGATE role the
          // moment it is published (the same write Settings' switch makes:
          // is_enabled only; no open or close date). A PAID conference opens
          // with the fee its organiser typed on step 7 (Peter, 17 Dec 2026): the
          // fee was written on the seeded row above, so only a fee greater than
          // 0 opens it; a paid conference with no fee still sets one first (CLAUDE.md
          // section 2). Applications never wait for payment set-up and the pay
          // buttons stay locked until payments are set up. Never for Save as
          // draft. Non-fatal: if it fails the conference is still published and
          // the dashboard's Applications step is still there.
          if (payChoice === 'free' || (payChoice === 'paid' && feeValue > 0)) {
            const { data: openRows, error: openError } = await supabase
              .from('application_role_configs')
              .update({ is_enabled: true })
              .eq('conference_id', conferenceId)
              .eq('role', 'delegate')
              .select('id');
            if (openError || (openRows ?? []).length !== 1) {
              console.error('Could not open delegate applications on publish:', openError?.message ?? 'no row updated');
            }
          }
        }
      } else {
        const { data: draftRows, error: draftError } = await supabase
          .from('conferences')
          .update({ auto_publish_at: null })
          .eq('id', conferenceId)
          .select('id');
        if (draftError || (draftRows ?? []).length !== 1) {
          console.error('Could not clear the automatic go-live:', draftError?.message ?? 'no row updated');
        }
      }

      // The saved draft is done: it stops its reminders and leaves My
      // conferences. Never blocks the redirect.
      try { await draft.finish(conferenceId); } catch { /* the reminders skip a created name anyway */ }

      // Created, intent and all. Straight to the dashboard — `submitting` stays
      // true through the navigation so the button cannot fire a second time
      // while the route loads.
      const flags =
        (invitesFailed > 0 ? `&invites_failed=${invitesFailed}` : '') +
        (publishFailed ? `&publish_failed=${conferenceNameRefused ? 'conference_name' : '1'}` : '');
      router.push('/manage/' + slug + '?welcome=1' + flags);
    } catch (err) {
      setSubmitting(false);
      setError(friendlyError(err, 'Something went wrong. Please try again.'));
    }
  }

  function toggleIntent(key: string) {
    setIntentKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const allIntentsPicked = intentKeys.length === INTENT_OPTIONS.length;

  /** Tick to take everything, untick to clear it. Rebuilt in INTENT_OPTIONS
   *  order so the stored array is stable whichever way it was filled. */
  function toggleAllIntents() {
    setIntentKeys(allIntentsPicked ? [] : INTENT_OPTIONS.map((o) => o.key));
  }

  // ── Per-step validation before advancing ─────────────────────────────────

  function continueStep1() {
    if (!fullName.trim()) { setStepError('Give your conference its full name.'); return; }
    const problem = acronymProblem(acronym);
    if (problem) { setStepError(problem); return; }
    if (!datesTbd && startDate && endDate && endDate < startDate) { setStepError('The end date cannot be before the start date.'); return; }
    if (logoUploading || bannerUploading) { setStepError('Wait for the upload to finish.'); return; }
    // A banner is always set (a random bundled one is picked until they choose);
    // the logo is optional since 4 Dec 2026 (Peter).
    if (!bannerUrl) { setStepError('Pick a banner to continue.'); return; }
    advance(1);
  }

  function continueStep4() {
    if (!country) { setStepError('Pick the country your conference is in.'); return; }
    if (!city.trim()) { setStepError('And the city, delegates will look for it.'); return; }
    advance(4);
  }

  function continueDelegates() {
    const n = parseInt(expectedDelegates);
    if (!expectedDelegates || isNaN(n) || n < 1) { setStepError('Give us a rough number of delegates.'); return; }
    if (n > MAX_EXPECTED_DELEGATES) { setStepError(`That's more than ${MAX_EXPECTED_DELEGATES.toLocaleString('en-US')} delegates. Give a rough number up to that.`); return; }
    advance(5);
  }

  /** The Ready to Publish step edits in place (owner, 22 Nov 2026): each key goes to its own setter. */
  function applyReviewPatch(patch: Partial<ReviewValues>) {
    if (patch.fullName !== undefined) setFullName(patch.fullName);
    if (patch.acronym !== undefined) { acronymTouched.current = true; setAcronym(patch.acronym); }
    if (patch.bannerUrl !== undefined) { setBannerUrl(patch.bannerUrl); setBannerError(''); }
    if (patch.startDate !== undefined) setStartDate(patch.startDate);
    if (patch.endDate !== undefined) setEndDate(patch.endDate);
    if (patch.datesTbd !== undefined) setDatesTbd(patch.datesTbd);
    if (patch.country !== undefined) setCountry(patch.country);
    if (patch.city !== undefined) setCity(patch.city);
    if (patch.format !== undefined) setFormat(patch.format as typeof format);
    if (patch.studentLevel !== undefined) setStudentLevel(patch.studentLevel as typeof studentLevel);
    if (patch.expectedDelegates !== undefined) { setExpectedDelegates(patch.expectedDelegates); setDelegateRange(''); }
    if (patch.description !== undefined) setDescription(patch.description);
    if (patch.instagram !== undefined) setInstagram(patch.instagram);
    if (patch.facebook !== undefined) setFacebook(patch.facebook);
    if (patch.tiktok !== undefined) setTiktok(patch.tiktok);
    if (patch.whatsapp !== undefined) setWhatsapp(patch.whatsapp);
    if (patch.website !== undefined) setWebsite(patch.website);
    if (patch.payChoice !== undefined) setPayChoice(patch.payChoice);
    if (patch.intentKeys !== undefined) setIntentKeys(patch.intentKeys);
  }

  const chairsToInvite = committees.reduce((n, c) => n + (c.chairInvites?.length ?? 0), 0);
  // The logo, banner, description and socials are optional and none of them
  // gates creation. What does: the name and acronym, format, level, country and
  // city, a head count above zero, the payment question and the intent question.
  // Signed out, the contact email is not asked yet (it becomes the account's
  // address once they sign in), so it is the one answer the sign-in press
  // does not need.
  const answersComplete =
    fullName.trim() && acronym.trim() && !acronymProblem(acronym) &&
    studentLevel && country && city.trim() && format &&
    parseInt(expectedDelegates) > 0 && parseInt(expectedDelegates) <= MAX_EXPECTED_DELEGATES &&
    paymentAnswered &&
    intentKeys.length > 0;
  const readyToCreate = answersComplete && contactEmail.trim();
  // What the Publish dock names while something is still missing.
  const headCount = parseInt(expectedDelegates);
  const missingAnswer = answersComplete ? ''
    : !fullName.trim() ? 'Add your full name'
    : !acronym.trim() ? 'Add your acronym'
    : acronymProblem(acronym) ? 'Fix your acronym'
    : !country ? 'Pick your country'
    : !city.trim() ? 'Add your city'
    : !format ? 'Pick a format'
    : !studentLevel ? 'Pick a level'
    : !(headCount > 0) ? 'Add your expected delegates'
    : headCount > MAX_EXPECTED_DELEGATES ? 'Lower your expected delegates'
    : 'Finish the rows marked Not answered';

  // Signed in after Publish / Save as draft opened the account pop-up: create it now, once the pop-up has
  // closed (a new account first answers its questions there) and the contact
  // email has been filled from the profile.
  const authBlocking = useBasicsGateBlocking();
  useEffect(() => {
    if (!user || !session || submitting || authBlocking || !readyToCreate || !contactEmail.trim()) return;
    if (!draft.pendingCreate()) return;
    draft.clearPendingCreate();
    void handleCreate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, session, submitting, authBlocking, readyToCreate, contactEmail, draft.status, draft.token]);

  // A saved draft that cannot be opened here (another account's, or one that
  // needs signing in): say so instead of an empty wizard.
  if (!loading && !draft.booting && (draft.status === 'needs_sign_in' || draft.status === 'not_yours' || draft.status === 'load_failed')) {
    return (
      <div className="min-h-screen flex flex-col" style={{ backgroundColor: NEU.base }}>
        <SiteNav hideLanguage />
        <main className="flex-1 flex justify-center px-5 py-10">
          <DraftStatusCard
            status={draft.status}
            maskedEmail={draft.maskedEmail}
            token={draft.token}
            onStartFresh={draft.startFresh}
            onRetry={draft.retryLoad}
          />
        </main>
      </div>
    );
  }

  // Loading / auth spinner
  if (loading || draft.booting || (!user && draft.available !== true)) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: NEU.base }}>
        <Loader size={72} label="Loading" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col relative gv-wz-root" style={{ backgroundColor: NEU.base }}>
      <WizardMotionStyles />
      {/* Grain */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'repeat',
          backgroundSize: '300px 300px',
          mixBlendMode: 'multiply',
          opacity: 0.18,
        }}
      />

      <div className="relative z-10 flex flex-col min-h-screen">
        <SiteNav hideLanguage />

        <main className="flex-1 flex justify-center px-5 py-10">
          <div className="w-full">

            <DraftNotice text={draft.notice} onDismiss={draft.dismissNotice} />

            {/* "You Already Have a Conference": a signed-in organiser whose
                conference is not taking applications yet is offered to finish
                it first (owner, 19 Oct 2026). Never blocks; see the file. */}
            <ExistingConferencePrompt userId={user?.id ?? null} suppressed={submitting || committeeModal !== null} />

            {/* One progress rail for every step, so its marker can glide; the shells' own dots are hidden (wizardMotion.tsx). */}
            <WizardProgress step={step} total={TOTAL_STEPS} />

            {/* The step in view. Keyed on the step so it slides in from the direction of travel. */}
            <div key={step} ref={stageRef} className="gv-wz-step w-full" data-dir={stepDir}>

            {/* ── Step 1, your conference: name, acronym, logo, banner, dates ── */}
            {step === 1 && (
              <WizardShell
                step={1} total={TOTAL_STEPS}
                maxWidth={1080}
                title="Your Conference"
                sub="Its name, its look and its dates. You can change any of it later."
                onBack={returnToReview ? back : undefined}
              >
                <IdentityStep
                  fullName={fullName}
                  acronym={acronym}
                  acronymError={acronymError}
                  onFullName={(v) => {
                    setFullName(v);
                    if (!acronymTouched.current) setAcronym(suggestAcronym(v));
                    setStepError('');
                  }}
                  onAcronym={(v) => {
                    acronymTouched.current = true;
                    setAcronym(v);
                    setStepError('');
                  }}
                  logoUrl={logoUrl}
                  logoUploading={logoUploading}
                  logoError={logoError}
                  onPickLogo={(f) => setLogoCropFile(f)}
                  bannerUrl={bannerUrl}
                  bannerUploading={bannerUploading}
                  bannerError={bannerError}
                  onPickBanner={(f) => handleBannerUpload(f)}
                  onBannerPreset={(src) => { setBannerUrl(src); setBannerError(''); }}
                  bannerPresets={BANNER_PRESETS}
                  startDate={startDate}
                  endDate={endDate}
                  datesTbd={datesTbd}
                  todayISO={todayISO}
                  onStartDate={(iso) => { setStartDate(iso); if (!endDate || endDate < iso) setEndDate(iso); setStepError(''); }}
                  onEndDate={(iso) => { setEndDate(iso); setStepError(''); }}
                  onToggleTbd={() => {
                    const next = !datesTbd;
                    setDatesTbd(next);
                    setStepError('');
                    if (next) { setStartDate(''); setEndDate(''); }
                  }}
                />
                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                <ContinueButton
                  onClick={continueStep1}
                  disabled={
                    !fullName.trim() || !acronym.trim() || !!acronymError ||
                    logoUploading || bannerUploading ||
                    (!datesTbd && !!startDate && !!endDate && endDate < startDate)
                  }
                />
              </WizardShell>
            )}

            {/* ── Step 2, format ─────────────────────────────────────── */}
            {step === 2 && (
              <WizardShell
                step={2} total={TOTAL_STEPS}
                title="In Person or Online?"
                sub="How will delegates attend your conference?"
                onBack={back}
              >
                <TwoTabPick
                  options={[
                    { key: 'in-person', label: 'In Person', image: '/onboarding/hall-01.webp', sub: 'A real venue, real gavels' },
                    { key: 'online', label: 'Online', image: '/onboarding/laptop-01.webp', sub: 'Fully remote committees' },
                  ]}
                  value={format || null}
                  onChange={(k) => { setFormat(k as 'in-person' | 'online'); setStepError(''); }}
                />
                <div className="flex justify-center">
                  <TertiaryPick label="A bit of both, it's hybrid" selected={format === 'hybrid'} onClick={() => { setFormat('hybrid'); setStepError(''); }} />
                </div>
                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                <ContinueButton onClick={() => (format ? advance(2) : setStepError('Pick how delegates will attend.'))} disabled={!format} />
              </WizardShell>
            )}

            {/* ── Step 3, level ──────────────────────────────────────── */}
            {step === 3 && (
              <WizardShell
                step={3} total={TOTAL_STEPS}
                title="High School or University Level?"
                sub="Who is your conference for?"
                onBack={back}
              >
                <TwoTabPick
                  options={[
                    { key: 'school', label: 'High School', image: '/onboarding/classroom-01.webp', sub: 'Secondary-school delegates' },
                    { key: 'university', label: 'University', image: '/onboarding/campus-01.webp', sub: 'University students and above' },
                  ]}
                  value={studentLevel || null}
                  onChange={(k) => { setStudentLevel(k as 'school' | 'university'); setStepError(''); }}
                />
                <div className="flex justify-center">
                  <TertiaryPick label="Open to both" selected={studentLevel === 'both'} onClick={() => { setStudentLevel('both'); setStepError(''); }} />
                </div>
                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                <ContinueButton onClick={() => (studentLevel ? advance(3) : setStepError('Pick your delegate level.'))} disabled={!studentLevel} />
              </WizardShell>
            )}

            {/* ── Step 4, where ──────────────────────────────────────── */}
            {step === 4 && (
              <WizardShell
                step={4} total={TOTAL_STEPS}
                title="Where Is It Happening?"
                sub="Country first, then the city."
                onBack={back}
              >
                <CardSelect
                  options={countryOptions}
                  value={country || null}
                  onChange={(k) => { setCountry(k); setStepError(''); }}
                  searchable
                  columns={3}
                  // Country names wrap rather than end in an ellipsis.
                  wrapText
                />
                <div style={{ marginTop: 18 }}>
                  <FieldLabel>City</FieldLabel>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. The Hague"
                    style={bigInputStyle}
                    onFocus={focusForest}
                    onBlur={blurClear}
                  />
                </div>
                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                <ContinueButton onClick={continueStep4} disabled={!country || !city.trim()} />
              </WizardShell>
            )}

            {/* ── Step 5, expected delegates ─────────────────────────── */}
            {step === 5 && (
              <WizardShell
                step={5} total={TOTAL_STEPS}
                title="How Many Delegates?"
                sub="A rough number is fine, you can change it any time in Settings."
                onBack={back}
              >
                <CardSelect
                  options={DELEGATE_RANGES.map((r) => ({
                    key: r.key,
                    label: r.label,
                    sub: r.sub,
                    icon: <Emoji3D name={r.emoji} size={48} />,
                  }))}
                  value={delegateRange || null}
                  onChange={(k) => { setDelegateRange(k); setExpectedDelegates(k); setStepError(''); }}
                  columns={4}
                />
                <div style={{ marginTop: 18 }}>
                  <FieldLabel>Or an exact number</FieldLabel>
                  <input
                    type="number"
                    min={1}
                    value={expectedDelegates}
                    onChange={(e) => { setExpectedDelegates(e.target.value); setDelegateRange(''); }}
                    placeholder="e.g. 300"
                    style={{ ...bigInputStyle, fontVariantNumeric: 'tabular-nums' }}
                    onFocus={focusForest}
                    onBlur={blurClear}
                  />
                </div>
                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                {/* No skip. A conference with no expected head count cannot be
                    sized: the dashboard's seat coverage, the committees
                    checklist row and admin's short-on-seats check all read
                    `expected_delegates`, and 0 makes every one of them shrug.
                    A rough number is enough and it is editable in Settings. */}
                <ContinueButton onClick={continueDelegates} disabled={!expectedDelegates || parseInt(expectedDelegates) < 1} />
              </WizardShell>
            )}

            {/* ── Step 6, description + socials (SKIPPABLE) ──────────── */}
            {step === 6 && (
              <WizardShell
                step={6} total={TOTAL_STEPS}
                title="Tell Delegates About It"
                sub="A short description and your social links for the public page. All optional, skip if you'd rather add them later."
                onBack={back}
              >
                <div className="flex flex-col gap-5">
                  <div style={{ padding: '20px 22px 16px', borderRadius: 18, backgroundColor: '#FFFFFF', boxShadow: CARD_SHADOW }}>
                    <label htmlFor="gv-wz-description" style={{ display: 'block', fontFamily: OUTFIT, fontSize: 18, fontWeight: 800, color: NEU.ink, marginBottom: 10 }}>
                      Description
                    </label>
                    <RichDescriptionEditor
                      value={description}
                      onChange={setDescription}
                      placeholder="What makes your conference special? Themes, committees, the experience delegates can expect…"
                      aria-label="Description"
                      id="gv-wz-description"
                      maxLength={1500}
                      minHeight={210}
                      accent="#1B3828"
                      onAccent="#FFFFFF"
                      style={{ ...bigInputStyle, padding: 0, fontWeight: 500, lineHeight: 1.6, borderWidth: 2, borderColor: 'rgba(27,56,40,0.30)', backgroundColor: '#FFFDF8' }}
                    />
                    <div style={{ textAlign: 'right', marginTop: 6, fontFamily: OUTFIT, fontSize: 11.5, fontWeight: 600, color: NEU.muted, fontVariantNumeric: 'tabular-nums' }}>
                      {descriptionVisibleLength(description)} / 1500
                    </div>
                  </div>

                  <div style={{ padding: '20px 22px 18px', borderRadius: 18, backgroundColor: '#FFFFFF', boxShadow: CARD_SHADOW }}>
                    <FieldLabel>Social links</FieldLabel>
                    <div style={{ marginTop: 14 }}>
                      <SocialLinksRow
                        values={{ instagram, website, tiktok, facebook, whatsapp }}
                        onChange={(key, v) => {
                          if (key === 'instagram') setInstagram(v);
                          else if (key === 'website') setWebsite(v);
                          else if (key === 'tiktok') setTiktok(v);
                          else if (key === 'facebook') setFacebook(v);
                          else setWhatsapp(v);
                        }}
                      />
                    </div>
                  </div>
                </div>

                <ContinueButton onClick={() => advance(6)} />
                <div className="flex justify-center" style={{ marginTop: 12 }}>
                  <SkipLink onClick={() => advance(6)} label="Do this later" />
                </div>
              </WizardShell>
            )}

            {/* ── Step 7, how delegates pay (REQUIRED) ───────────────── */}
            {step === 7 && (
              <WizardShell
                step={7} total={TOTAL_STEPS}
                title="How Do Delegates Pay?"
                sub="Your dashboard walks you through prices and payments next"
                onBack={back}
              >
                <CardSelect
                  options={[
                    { key: 'free', label: "It's free", sub: 'No delegate fee at all', icon: <Gift size={80} strokeWidth={1.4} style={{ color: NEU.forest }} /> },
                    { key: 'paid', label: 'Delegates pay a fee', sub: 'The money goes straight to you', icon: <Banknote size={80} strokeWidth={1.4} style={{ color: NEU.forest }} /> },
                  ]}
                  value={payChoice || null}
                  onChange={(k) => { setPayChoice(k as PayChoice); setStepError(''); }}
                  columns={2}
                  size="lg"
                  wrapText
                  minColumnWidth={190}
                />

                {/* The optional delegate fee rises from under the cards (Peter, 17 Dec 2026). */}
                {payChoice === 'paid' && (
                  <DelegateFeePanel
                    amount={feeAmount}
                    currency={shownCurrency}
                    onAmount={setFeeAmount}
                    onCurrency={setFeeCurrency}
                  />
                )}

                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                <ContinueButton
                  disabled={!paymentAnswered}
                  onClick={() => (paymentAnswered ? advance(7) : setStepError('Pick whether delegates pay.'))}
                />
              </WizardShell>
            )}

            {/* ── Step 8, what they will use Gavelling for (REQUIRED) ─── */}
            {step === 8 && (
              <WizardShell
                step={8} total={TOTAL_STEPS}
                maxWidth={960}
                title="What Will You Use Gavelling For?"
                sub="Pick everything that applies. Your dashboard puts those first."
                onBack={back}
              >
                {/* Six compact cards that always fit one screen (owner, 22 Nov 2026): IntentStep.tsx. */}
                <div className="gv-wz-intent"><IntentStep value={intentKeys} onToggle={toggleIntent} /></div>

                {/* Select all. Secondary to the cards on purpose: a tick, not a
                    seventh card. Ticked once all six are on, however they got
                    there, and unticking clears them. */}
                <div className="flex justify-center" style={{ marginTop: 'clamp(6px, 1.2vh, 16px)' }}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={allIntentsPicked}
                    onClick={toggleAllIntents}
                    className="flex items-center gap-2.5 focus:outline-none"
                    style={{
                      padding: '6px 14px', borderRadius: 999, border: 'none',
                      background: 'none', cursor: 'pointer',
                    }}
                  >
                    <span
                      className="flex items-center justify-center flex-shrink-0"
                      style={{
                        width: 20, height: 20, borderRadius: 6,
                        border: `1.5px solid ${allIntentsPicked ? NEU.forest : 'rgba(27,56,40,0.28)'}`,
                        backgroundColor: allIntentsPicked ? NEU.forest : 'transparent',
                        transition: `background-color 180ms ${EASE}, border-color 180ms ${EASE}`,
                      }}
                    >
                      {allIntentsPicked && <Check size={13} strokeWidth={3} style={{ color: NEU.gold }} />}
                    </span>
                    <span style={{ fontFamily: OUTFIT, fontSize: 13.5, fontWeight: 700, color: NEU.inkSoft }}>
                      Select all
                    </span>
                  </button>
                </div>

                {stepError && <ErrorNote>{stepError}</ErrorNote>}
                <ContinueButton
                  label="Continue to review"
                  disabled={intentKeys.length === 0}
                  onClick={() => (intentKeys.length > 0 ? advance(8) : setStepError('Pick at least one.'))}
                />
              </WizardShell>
            )}

            {/* ── Step 9, review + create ───────────────────────────── */}
            {step === REVIEW_STEP && (
              <WizardShell
                step={REVIEW_STEP} total={TOTAL_STEPS}
                maxWidth={1180}
                title="Ready to Publish?"
                sub="Everything in one place, and how your page will look."
                onBack={back}
              >
                <ReviewStep
                  values={{
                    fullName, acronym, logoUrl, bannerUrl, startDate, endDate, datesTbd, country, city,
                    format, studentLevel, expectedDelegates, description,
                    instagram, facebook, tiktok, whatsapp, website, payChoice, intentKeys,
                  }}
                  set={applyReviewPatch}
                  committees={committees}
                  chairsToInvite={chairsToInvite}
                  dateLabel={datesTbd ? '' : formatDateRange(startDate, endDate)}
                  year={datesTbd ? '' : String(conferenceYear(startDate, endDate) ?? '')}
                  slug={conferenceSlugLadder({ acronym, fullName, year: datesTbd ? null : conferenceYear(startDate, endDate) })[0] ?? acronym.trim().toLowerCase()}
                  todayISO={todayISO}
                  bannerPresets={BANNER_PRESETS}
                  logoUploading={logoUploading}
                  bannerUploading={bannerUploading}
                  logoError={logoError}
                  bannerError={bannerError}
                  onPickLogo={(f) => setLogoCropFile(f)}
                  onPickBanner={(f) => { void handleBannerUpload(f); }}
                  autoDescription={buildWizardDescription({ fullName, acronym, format, studentLevel, country, city, expectedDelegates })}
                  feeLabel={feeValue > 0 ? formatFee(feeValue, shownCurrency) : ''}
                  delegateOpen={payChoice === 'free' || feeValue > 0}
                  feeEditor={<DelegateFeePanel amount={feeAmount} currency={shownCurrency} onAmount={setFeeAmount} onCurrency={setFeeCurrency} />}
                  onEditCommittee={openEditCommittee}
                  onAddCommittee={openNewCommittee}
                  onRemoveCommittee={removeCommittee}
                  renderEmblem={(c, size) => <CommitteeEmblem committee={c} size={size} />}
                  publish={{
                    onPublish: () => { void handleCreate('publish'); },
                    onDraft: () => { void handleCreate('draft'); },
                    publishLabel: 'Publish',
                    draftLabel: 'Save as draft',
                    disabled: submitting || (user ? !readyToCreate : !answersComplete),
                    need: submitting ? '' : !answersComplete ? missingAnswer : user && !contactEmail.trim() ? 'Add your contact email to publish' : '',
                    busy: submitting ? submittingMode : null,
                  }}
                  extra={<>
                {/* Contact email, required by the directory, prefilled from your
                    profile. Signed out it is not asked: the account's address
                    fills it once they sign in. */}
                {user && (
                <div style={{ marginTop: 20 }}>
                  <FieldLabel>Organizer contact email</FieldLabel>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: NEU.muted }}>
                      <Mail size={16} />
                    </span>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="conference@example.com"
                      style={{ ...bigInputStyle, paddingLeft: 42, fontSize: 14 }}
                      onFocus={focusForest}
                      onBlur={blurClear}
                    />
                  </div>
                </div>
                )}

                {/* What each button does (owner, 22 Nov 2026). Publish goes live
                    at once, a conference with dates to be decided is listed
                    under Dates to be decided; Save as draft stays private
                    until it is published from the dashboard. */}
                <div
                  style={{
                    fontFamily: OUTFIT, fontSize: 12.5, color: NEU.muted, lineHeight: 1.6,
                    textAlign: 'center', marginTop: 22, padding: '0 12px',
                  }}
                >
                  {!user && <p style={{ margin: 0 }}>You sign in or make a free account next, then we create your conference.</p>}
                  <p style={{ margin: 0 }}>
                    {datesTbd || !startDate.trim()
                      ? 'Publish puts your conference on gavelling.com straight away, listed under Dates to be decided until you add them.'
                      : 'Publish puts your conference on gavelling.com straight away.'}
                    {' '}Save as draft keeps it private until you publish it from your dashboard.
                  </p>
                </div>

                {error && (
                  <div
                    className="mt-4 px-4 py-3 rounded-xl text-sm"
                    style={{
                      backgroundColor: 'rgba(139, 32, 32, 0.08)',
                      border: '1px solid rgba(139, 32, 32, 0.2)',
                      color: '#8B2020',
                      fontFamily: OUTFIT,
                    }}
                  >
                    {error}
                  </div>
                )}
                  </>}
                />
              </WizardShell>
            )}

            </div>

          </div>
        </main>
      </div>

      {draft.available && (
        <DraftSavedNote state={draft.saveState} error={draft.saveError} onDevice={!user && !draft.token} />
      )}

      {/* Drag-to-fit crop step, flattens the chosen framing into a square
          transparent PNG, then hands off to the storage upload path. */}
      {logoCropFile && (
        <LogoCropModal
          file={logoCropFile}
          onCancel={() => setLogoCropFile(null)}
          onSave={(blob) => {
            setLogoCropFile(null);
            handleLogoUpload(new File([blob], 'logo.png', { type: blob.type || 'image/png' }));
          }}
        />
      )}

      {/* THE DASHBOARD'S COMMITTEE POP-UP, in draft mode. Keyed per opening,
          so it always starts from the committee being edited (or empty). Its
          emblem and seat-flag uploads go to storage under the id minted for
          this conference, exactly like the logo and banner above; nothing is
          written to the database until Create conference. */}
      {committeeModal && (
        <CommitteeEditorModal
          key={committeeModal.nonce}
          conference={{ id: conferenceIdRef.current }}
          committee={null}
          onSaved={() => {}}
          onClose={() => setCommitteeModal(null)}
          draft={{
            initial: committeeModal.editingKey
              ? committees.find((c) => c.key === committeeModal.editingKey) ?? null
              : null,
            onSave: (d) => saveDraftCommittee(committeeModal.editingKey, d),
          }}
        />
      )}
    </div>
  );
}

// ── Dates on the review step ───────────────────────────────────────────────

function formatDateRange(start: string, end: string): string {
  if (!start || !end) return '';
  const fmt = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}
