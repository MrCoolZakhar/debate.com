'use client';

// ── "Log in or sign up": the whole auth flow in one pop-up ───────────────────
//
// Owner, 18 Sep 2026: make it a pop-up so the user never leaves the page, and
// "literally do EXACTLY as Airbnb, except don't have Apple and make it green".
// The look is Peter's of 29 Dec 2026 (AuthStage.tsx). First screen: Google, then
// ONE email field and a green Continue. Continue asks the
// database which way to go (`auth_email_status`) and the same dialog moves on:
//
//   email ─┬─ 'password' ── password ── (forgot → forgotSent)
//          ├─ 'google'   ── "signs in with Google" ── Google
//          └─ 'new'      ── signup ("Finish signing up") ── code
//   Google (any time) ── /auth/callback?via=modal ── back on the same page;
//          a missing nationality / date of birth, or a brand-new account,
//          comes back with `?auth=finish` → the finish step
//   new accounts, after the basics ── the questionnaire (4 steps, all required)
//
// `afterSignedIn` is the one exit: missing basics → finish (no X, no Escape,
// no backdrop; Sign out is the only other way out, the CompleteBasicsGate
// rule); a new account with no education level → the questionnaire; else the
// dialog closes and the visitor stays on the page (or goes to `next`).
//
// Account existence: `auth_email_status` (SECURITY DEFINER) answers only
// 'new' | 'password' | 'google' | 'invalid'. Anyone can learn whether an
// address has an account and whether it uses Google. That is Airbnb's
// trade-off and the owner approved it (18 Sep 2026). Forgot-password still
// answers neutrally.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from '@/app/conferences/IntentLink';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, LockKeyhole, LogOut, Mail, X } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { CountryField } from '@/components/CountryField';
import { DatePicker } from '@/components/DatePicker';
import { GeoGuessNote, useNationalityPrefill } from '@/components/GeoCountryGuess';
import { useModalEscape } from '@/components/ModalOverlay';
import { useScrollLock } from '@/hooks/useScrollLock';
import { validateBasics } from '@/lib/pendingBasics';
import { setBasicsGateStatus } from '@/lib/basicsGateState';
import { closeAuth, openAuth, useAuthModal, type AuthRequest } from '@/lib/authModal';
import { CODE_LENGTH, GoogleIcon, isValidEmail, useCooldown } from '@/app/auth/authUi';
import {
  BORDER, ErrorLine, FOCUS, FloatInput, FloatPassword, GreenButton, Hint, INK, INK_SOFT,
  KIT_CSS, OUTFIT, TermsLine, TextButton,
} from './authModalKit';
import {
  AuthFloats, AuthStage, ConferenceLine, STAGE_CSS, applySlug, conferenceTitle, useAuthConference, useSceneSet,
  type BadgeState, type SceneName,
} from './AuthStage';
import { MAX_BYTES, MAX_SIDE, ONE_YEAR_CACHE, shrinkImage } from '@/lib/shrinkImage';
import AuthQuestionnaire, { QUESTION_COUNT } from './AuthQuestionnaire';
import { questionnaireDeferred } from '@/lib/deferredQuestionnaire';
import { isNewAccount } from '@/lib/authFinish';
import { CrisisAuthSide, CRISIS_AUTH_CSS } from './CrisisAuthSide';
import { friendlyError } from '@/lib/friendlyError';
import { joinName, nameAllowed, NAME_NOT_ALLOWED_MESSAGE, namePartProblem, nameProblem, nameProblemMessage, tidyName, titleCaseSuggestion, toTitleCase } from '@/lib/personName';

type Step =
  | 'email'
  | 'password'
  | 'google'
  | 'signup'
  | 'confirm'
  | 'forgot'
  | 'forgotSent'
  | 'finish'
  | 'questions';

type EmailStatus = 'new' | 'password' | 'google' | 'invalid';

/** Saves the picture put on the badge. A photo that will not save never blocks
 *  the sign-up: it can be added again on the profile page. */
async function saveBadgePhoto(file: File): Promise<boolean> {
  try {
    const { data: { user } } = await supabaseAuthClient.auth.getUser();
    if (!user) return false;
    const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.avatar, maxBytes: MAX_BYTES.avatar });
    if (shrunk.tooBig) return false;
    const path = `avatars/${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${shrunk.ext}`;
    const up = await supabaseAuthClient.storage.from('conference-assets')
      .upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
    if (up.error) return false;
    const url = supabaseAuthClient.storage.from('conference-assets').getPublicUrl(path).data.publicUrl;
    const { data, error } = await supabaseAuthClient.from('profiles').update({ avatar_url: url }).eq('id', user.id).select('id');
    return !error && !!data?.length;
  } catch { return false; }
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function targetOf(req: AuthRequest): string {
  if (req.next) return req.next;
  if (typeof window === 'undefined') return '/';
  return window.location.pathname + window.location.search + window.location.hash;
}

function callbackUrl(next: string): string {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}&via=modal`;
}

/** Plain-language versions of the Supabase auth errors people actually hit. */
function friendlyAuthError(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes('invalid login credentials')) return 'That password is not right. Try again, or reset it.';
  if (m.includes('rate limit') || m.includes('security purposes') || m.includes('only request this after')) {
    return 'That is a few too many tries in a row. Wait a minute and try again.';
  }
  if (m.includes('already registered') || m.includes('already been registered')) return 'This email already has an account. Log in instead.';
  if (m.includes('already confirmed')) return 'This email is already confirmed. Go back and log in.';
  if (m.includes('password') && m.includes('at least')) return 'Your password needs at least 8 characters.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'We could not reach Gavelling. Check your connection and try again.';
  return friendlyError(raw, 'Something went wrong. Please try again.');
}

// ── Host: mounted once in the root layout ───────────────────────────────────

export default function AuthModalHost() {
  const { open, request, nonce } = useAuthModal();
  return (
    <>
      <Suspense fallback={null}><AuthQueryOpener /></Suspense>
      {open ? <AuthModal key={nonce} request={request} /> : null}
    </>
  );
}

/** Opens the modal from `?auth=` (the /auth/signin redirect, an OAuth return
 *  with `auth=finish`, a guard's redirect) and strips those keys from the bar.
 *  Keyed on the search params, so a client navigation to such a URL opens it. */
function AuthQueryOpener() {
  const searchParams = useSearchParams();
  const auth = searchParams.get('auth');
  useEffect(() => {
    if (!auth) return;
    const url = new URL(window.location.href);
    const p = url.searchParams;
    if (!p.get('auth')) return;
    const step = auth === 'finish' ? 'finish' : auth === 'signup' ? 'signup' : auth === 'forgot' ? 'forgot' : 'signin';
    let notice: string | undefined;
    if (p.get('verified') === '1') notice = 'Your email is confirmed. Log in to carry on.';
    const req: AuthRequest = step === 'finish'
      ? { step }
      : { step, next: p.get('next') ?? undefined, email: p.get('email') ?? undefined, apply: p.get('apply') === '1', notice };
    // `auth=finish` is appended to the page's own URL by /auth/callback, so
    // only that key goes. The others were put there for the modal alone.
    const keys = step === 'finish' ? ['auth'] : ['auth', 'next', 'email', 'apply', 'verified', 'error'];
    keys.forEach((k) => p.delete(k));
    const clean = url.pathname + (p.toString() ? `?${p.toString()}` : '') + url.hash;
    window.history.replaceState(window.history.state, '', clean);
    openAuth(req);
  }, [auth]);
  return null;
}

// ── The dialog ──────────────────────────────────────────────────────────────

type ProfileCheck = { basicsMissing: boolean; wantsQuestions: boolean } | null;

/** Reads what the exit needs to know. Null = could not read (fail open). */
async function checkProfile(fresh: boolean): Promise<ProfileCheck> {
  const { data: { user } } = await supabaseAuthClient.auth.getUser();
  if (!user) return null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await supabaseAuthClient
      .from('profiles')
      .select('nationality, date_of_birth, education_level')
      .eq('id', user.id)
      .maybeSingle();
    if (!res.error && res.data) {
      const row = res.data as { nationality: string | null; date_of_birth: string | null; education_level: string | null };
      const isNew = fresh || isNewAccount(user);
      return {
        basicsMissing: !row.nationality?.trim() || !row.date_of_birth,
        wantsQuestions: isNew && row.education_level == null,
      };
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
  }
  return null;
}

function AuthModal({ request }: { request: AuthRequest }) {
  const router = useRouter();
  const { signOut, refreshProfile } = useAuth();
  const supabase = supabaseAuthClient;
  // The Gavelling Crisis look (owner, 19 Nov 2026): same steps, crisis panel and reds (CrisisAuthSide.tsx).
  const crisis = request.variant === 'crisis';

  const [step, setStep] = useState<Step>(
    request.step === 'finish' ? 'finish' : request.step === 'forgot' ? 'forgot' : request.step === 'questions' ? 'questions' : 'email',
  );
  const [history, setHistory] = useState<Step[]>([]);
  const [email, setEmail] = useState(request.email ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'signup' | 'unconfirmed'>('signup');
  // True when the account check failed and the password step is a guess: only
  // then does it offer "New here? Create an account".
  const [statusUnknown, setStatusUnknown] = useState(false);
  // Questionnaire position and whether the account was just made here.
  // The badge beside "Make Your Account": it follows the fields, and its photo
  // waits here until there is an account to save it on.
  const [badge, setBadge] = useState<BadgeState>({ name: '', country: '', photo: null });
  const photoRef = useRef<File | null>(null);
  const [photoError, setPhotoError] = useState('');
  const onBadge = useCallback((b: Partial<BadgeState>) => setBadge((p) => ({ ...p, ...b })), []);
  const onPhoto = useCallback((f: File) => {
    if (!f.type.startsWith('image/')) { setPhotoError('That file is not a picture. Choose a photo.'); return; }
    setPhotoError('');
    photoRef.current = f;
    setBadge((p) => { if (p.photo?.startsWith('blob:')) URL.revokeObjectURL(p.photo); return { ...p, photo: URL.createObjectURL(f) }; });
  }, []);
  const flushPhoto = useCallback(async () => {
    const f = photoRef.current;
    if (!f) return;
    photoRef.current = null;
    if (await saveBadgePhoto(f)) void refreshProfile();
  }, [refreshProfile]);

  const [q, setQ] = useState(0);
  const [fresh, setFresh] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);
  const next = useMemo(() => targetOf(request), [request]);

  const here = typeof window === 'undefined' ? '/' : window.location.pathname;
  const conf = useAuthConference(crisis ? null : request.conference?.slug ?? applySlug(request.next, here), request.conference);
  const set = useSceneSet();
  const inQuestions = step === 'questions';
  const going = request.next ?? here;
  const munillion = going.startsWith('/munillion') || here.startsWith('/munillion');
  const organising = going.startsWith('/conferences/new') || here.startsWith('/conferences/new');
  const scene: SceneName =
    step === 'signup' || step === 'finish' ? 'badge'
    : step === 'confirm' || step === 'forgotSent' ? 'envelope'
    : inQuestions || (organising && !conf) ? 'organiser'
    : conf ? 'conference'
    : munillion ? 'munillion' : 'chair';
  // Owner, 23 Sep 2026: the required questions cannot be left either. Same rule
  // as the basics step: no X, no Escape, no backdrop; Sign out (in the header)
  // is the only other way out. Since 19 Dec 2026 all four are required.
  const locked = step === 'finish' || inQuestions;

  /** Close and land. Staying on this page = refresh its server data. */
  const land = useCallback(() => {
    setBasicsGateStatus('ok');
    closeAuth();
    const here = window.location.pathname + window.location.search + window.location.hash;
    if (request.next && request.next !== here) router.push(request.next);
    else router.refresh();
  }, [request.next, router]);

  const [signingOut, setSigningOut] = useState(false);
  const signOutFromQuestions = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    closeAuth();
    window.location.href = '/';
  }, [signingOut, signOut]);

  const close = useCallback(() => {
    if (locked) return;
    closeAuth();
  }, [locked]);

  useScrollLock(true);
  // Registered even when locked (with a no-op), so Escape neither closes the
  // finish step nor anything hidden behind it.
  useModalEscape(locked ? () => {} : close);

  // ── The phone keyboard ────────────────────────────────────────────────────
  // A fixed, full-height sheet keeps the LAYOUT viewport's height when iOS
  // opens the keyboard, so its foot (and the Continue button on it) ends up
  // behind the keys. `--gv-vvh` / `--gv-vvt` carry the VISUAL viewport, which
  // the sheet's height and top read at ≤743px; on a desktop browser (or any
  // browser without visualViewport) nothing is set and the CSS falls back to
  // 100dvh / 0. Read-only: no state, one rAF per event.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let frame = 0;
    const apply = () => {
      frame = 0;
      root.style.setProperty('--gv-vvh', `${Math.round(vv.height)}px`);
      root.style.setProperty('--gv-vvt', `${Math.round(vv.offsetTop)}px`);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(apply); };
    apply();
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      root.style.removeProperty('--gv-vvh');
      root.style.removeProperty('--gv-vvt');
    };
  }, []);

  // Keep the field the visitor just tapped in view inside the sheet: the
  // keyboard animates in after the focus, so this waits for it. The body is
  // pinned by useScrollLock, so only the sheet's own scroller moves.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      window.setTimeout(() => {
        if (!el.isConnected) return;
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 260);
    };
    panel.addEventListener('focusin', onFocusIn);
    return () => panel.removeEventListener('focusin', onFocusIn);
  }, []);

  // Focus: first field on every step, back to the opener on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => { try { opener?.focus?.(); } catch { /* gone */ } };
  }, []);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const t = window.setTimeout(() => {
      // On a phone these steps start on the pop-up itself: going to a field would scroll the
      // picture (and the badge) away before it was seen.
      const still = ['email', 'signup', 'finish'].includes(step) && window.matchMedia('(max-width: 743px)').matches;
      const first = still ? panel : panel.querySelector<HTMLElement>('[data-autofocus]')
        ?? panel.querySelector<HTMLElement>('.gv-auth-body input:not([type=hidden]):not([disabled]):not([readonly]), .gv-auth-body button');
      first?.focus({ preventScroll: true });
    }, 40);
    return () => window.clearTimeout(t);
  }, [step, q]);

  // Focus trap: Tab cycles inside the panel (events from a portaled child
  // dialog bubble here through React and are left alone).
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel || !panel.contains(e.target as Node)) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])',
    )).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const go = (s: Step) => {
    setError('');
    setHistory((h) => [...h, step]);
    setStep(s);
  };
  const back = () => {
    setError('');
    if (inQuestions && q > 0) { setQ(q - 1); return; }
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory(history.slice(0, -1));
    setStep(prev);
  };

  /** Every signed-in exit. */
  const afterSignedIn = useCallback(async (justCreated = false) => {
    if (justCreated) setFresh(true);
    const check = await checkProfile(justCreated || fresh);
    setBusy(false);
    void flushPhoto();
    if (!check) { land(); return; }
    setHistory([]);
    setError('');
    if (check.basicsMissing) { setStep('finish'); return; }
    // Competitive MUNillion asks the questions after the game (owner, 15 Dec 2026).
    if (check.wantsQuestions && !questionnaireDeferred()) { setQ(0); setStep('questions'); return; }
    land();
  }, [fresh, land, flushPhoto]);

  async function startGoogle() {
    if (oauthBusy) return;
    setError('');
    setOauthBusy(true);
    const { error: e } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callbackUrl(next) } });
    // On success the browser is already on its way to Google.
    if (e) { setOauthBusy(false); setError(friendlyAuthError(e.message)); }
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    const clean = email.trim();
    if (!isValidEmail(clean)) { setError('Enter a valid email, like name@example.com.'); return; }
    setEmail(clean);
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc('auth_email_status', { p_email: clean });
    setBusy(false);
    const status = (rpcError ? null : data) as EmailStatus | null;
    setStatusUnknown(!status);
    // If the check itself fails, the password step is the safe guess: it
    // links to sign-up for anyone who turns out to be new.
    if (status === 'new') go('signup');
    else if (status === 'google') go('google');
    else if (status === 'invalid') setError('Enter a valid email, like name@example.com.');
    else go('password');
  }

  function resendSignupCode(): Promise<string | null> {
    return supabase.auth
      .resend({ type: 'signup', email, options: { emailRedirectTo: callbackUrl(next) } })
      .then(({ error: e }) => (e ? friendlyAuthError(e.message) : null))
      .catch((e) => (e instanceof Error ? friendlyAuthError(e.message) : 'Could not resend right now. Please try again.'));
  }

  const headTitle =
    step === 'email' ? null
    : step === 'password' || step === 'google' ? 'Log in'
    : step === 'signup' || step === 'finish' ? 'Finish signing up'
    : step === 'confirm' ? 'Confirm your email'
    : step === 'forgot' || step === 'forgotSent' ? 'Reset your password'
    : null; // the questionnaire titles itself, large, in the body

  // The new look says it large, in the body (the crisis pop-up keeps the small head).
  const bigTitle =
    step === 'password' || step === 'google' ? 'Welcome Back'
    : step === 'signup' || step === 'finish' ? 'Make Your Account'
    : step === 'confirm' ? 'Enter Your Code'
    : step === 'forgot' ? 'Reset Your Password'
    : step === 'forgotSent' ? 'Check Your Email'
    : null;
  const firstTitle = request.title ?? (crisis ? 'Sign In to Try Crisis' : conf ? `Apply to ${conferenceTitle(conf)}` : 'Log In or Sign Up');

  const showBack = inQuestions ? q > 0 : !locked && history.length > 0;

  // Phone sheet (the CSS at ≤743px reads both): the hero band only on the
  // short steps, and the sticky primary button on the long ones, where the
  // form scrolls and the action must stay reachable above the safe area.
  const longStep = step === 'signup' || step === 'finish' || inQuestions;

  const node = (
    <div
      className={`gv-auth-backdrop${crisis ? '' : ' gv-new-back'}`}
      onMouseDown={(e) => {
        // Only a press on the backdrop itself. Clicks inside portaled
        // popovers (country list, calendar) bubble here through React.
        if (e.target === e.currentTarget && !locked) closeAuth();
      }}
    >
      <style>{KIT_CSS}</style>
      <style>{crisis ? CRISIS_AUTH_CSS : STAGE_CSS}</style>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gv-auth-title"
        tabIndex={-1}
        className={`gv-auth-panel gv-split${inQuestions ? ' gv-wide' : ''}${inQuestions && q === QUESTION_COUNT - 1 ? ' gv-picks' : ''}${crisis ? ' gv-crisis' : ` gv-new${scene === 'conference' ? ' gv-seamed' : ''}`}`}
        data-step={step}
        data-hero={longStep ? '0' : '1'}
        data-cta={longStep ? 'sticky' : undefined}
        onKeyDown={onKeyDown}
      >
        {/* The scene on the left, the steps on the right (Peter, 29 Dec 2026: AuthStage.tsx). */}
        {crisis ? <CrisisAuthSide /> : (
          <>
            <AuthStage scene={scene} set={set} conf={conf} badge={badge} onPhoto={onPhoto} />
            <AuthFloats scene={scene} set={set} conf={conf} />
          </>
        )}
        <div className="gv-auth-main">
        <div className="gv-auth-head">
          <div className="gv-auth-head-l">
            {showBack && (
              <button type="button" onClick={back} aria-label="Back" className={`gv-auth-icon ${FOCUS}`}>
                <ArrowLeft size={18} strokeWidth={2.2} aria-hidden />
              </button>
            )}
          </div>
          {crisis && headTitle ? <h2 id="gv-auth-title" className="gv-auth-head-title">{headTitle}</h2> : <span />}
          <div className="gv-auth-head-r">
            {inQuestions ? (
              <button type="button" onClick={() => void signOutFromQuestions()} className={`gv-auth-skip ${FOCUS}`}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            ) : !locked ? (
              <button type="button" onClick={close} aria-label="Close" className={`gv-auth-icon ${FOCUS}`}>
                <X size={18} strokeWidth={2.2} aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        <div className="gv-auth-body">
          <StepColumn plain={crisis}>
          {!crisis && bigTitle && <h2 id="gv-auth-title" className="gv-auth-big">{bigTitle}</h2>}
          {photoError && scene === 'badge' && <ErrorLine>{photoError}</ErrorLine>}
          {step === 'email' && !crisis && (
            <form className="gv-auth-screen" style={{ gap: 16 }} onSubmit={submitEmail} noValidate>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {scene !== 'conference' && <img src="/gavelling-lockup.webp" alt="Gavelling" className="gv-new-logo" />}
              <div className="gv-new-top">
                <h2 id="gv-auth-title" className={`gv-auth-big${firstTitle.length > 26 ? ' gv-long' : ''}`}>{firstTitle}</h2>
                {scene === 'conference' && conf ? <ConferenceLine conf={conf} /> : (
                  <p className="gv-auth-intro">
                    {munillion ? 'One free account saves your score and your streak.' : 'One free account to apply, chair and organise.'}
                  </p>
                )}
              </div>
              {request.apply && <p className="gv-notice" role="status">Your answers are kept. You come straight back to your application</p>}
              {request.notice && <p className="gv-notice" role="status">{request.notice}</p>}
              {/* Google first: more than half of new accounts use it. */}
              <button type="button" onClick={startGoogle} disabled={oauthBusy} className={`gv-social ${FOCUS}`}>
                <GoogleIcon />{oauthBusy ? 'Opening Google…' : 'Continue with Google'}
              </button>
              <div className="gv-or" aria-hidden><span /><em>or use your email</em><span /></div>
              <FloatInput
                id="gv-auth-email" label="Email" type="email" inputMode="email" autoComplete="email" value={email}
                onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
                invalid={!!error} aria-describedby={error ? 'gv-auth-email-error' : undefined} data-autofocus
              />
              {error && <ErrorLine id="gv-auth-email-error">{error}</ErrorLine>}
              <GreenButton busy={busy} busyText="Checking…">Continue</GreenButton>
              <p className="gv-auth-terms">
                By continuing you agree to the{' '}
                <Link href="/terms" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>Terms</Link> and{' '}
                <Link href="/privacy" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>Privacy Policy</Link>.
              </p>
            </form>
          )}
          {step === 'email' && crisis && (
            <form className="gv-auth-screen" onSubmit={submitEmail} noValidate>
              <div className="gv-auth-brand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/gavelling-mark.webp" alt="" className="gv-auth-mark" />
                <span className="gv-auth-word">Gavelling Crisis</span>
              </div>
              <h2 id="gv-auth-title" className="gv-auth-big">{firstTitle}</h2>
              <p className="gv-crisis-need" role="note"><LockKeyhole size={17} strokeWidth={1.8} aria-hidden />You need a Gavelling account to try Crisis. Making one is free and takes a minute.</p>
              <p className="gv-auth-intro">Then try the demo crisis as a delegate, a chair, a backroomer or the Crisis Director.</p>
              {request.apply && <p className="gv-notice" role="status">Log in or sign up to carry on with your application. We will bring you straight back to it.</p>}
              {request.notice && <p className="gv-notice" role="status">{request.notice}</p>}
              <FloatInput
                id="gv-auth-email"
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
                invalid={!!error}
                aria-describedby={error ? 'gv-auth-email-error' : undefined}
                data-autofocus
              />
              {error && <ErrorLine id="gv-auth-email-error">{error}</ErrorLine>}
              <div style={{ marginTop: 8 }}>
                <GreenButton busy={busy} busyText="Checking…">Continue</GreenButton>
              </div>
              <div className="gv-or" aria-hidden><span /><em>or</em><span /></div>
              {/* Google sign-in goes through the Supabase redirect (hotfix 24 Nov 2026: Google's own
                  button was refused, no registered origin). GoogleIdButton.tsx stays unused. */}
              <div className="gv-socials">
                <button type="button" onClick={startGoogle} disabled={oauthBusy} aria-label="Continue with Google" title="Continue with Google" className={`gv-social ${FOCUS}`}>
                  <GoogleIcon />
                  {/* The word shows on the phone sheet only, where this is a
                      full-width outlined button and a bare tile reads as a
                      mystery. Same accessible name either way. */}
                  <span className="gv-social-label">Continue with Google</span>
                </button>
              </div>
              <p className="gv-auth-terms">
                By continuing you agree to the{' '}
                <Link href="/terms" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>Terms</Link> and{' '}
                <Link href="/privacy" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>Privacy Policy</Link>.
              </p>
            </form>
          )}

          {step === 'password' && (
            <PasswordStep
              email={email}
              onChangeEmail={back}
              onForgot={() => go('forgot')}
              onNew={statusUnknown ? () => go('signup') : undefined}
              onSignedIn={() => afterSignedIn(false)}
              onUnconfirmed={async () => {
                const err = await resendSignupCode();
                setConfirmMode('unconfirmed');
                go('confirm');
                if (err) setError(err);
              }}
            />
          )}

          {step === 'google' && (
            <div className="gv-auth-screen">
              <p className="gv-auth-lead"><strong>{email}</strong> signs in with Google.</p>
              {error && <ErrorLine>{error}</ErrorLine>}
              <button type="button" onClick={startGoogle} disabled={oauthBusy} className={`gv-social ${FOCUS}`} style={{ width: '100%', gap: 12, fontFamily: OUTFIT, fontSize: 16, fontWeight: 600, color: INK }} data-autofocus>
                <GoogleIcon />
                {oauthBusy ? 'Opening Google…' : 'Continue with Google'}
              </button>
              <Hint>Rather use a password? <TextButton onClick={() => go('forgot')}>Email me a link to set one</TextButton></Hint>
            </div>
          )}

          {step === 'signup' && (
            <SignupStep
              email={email}
              next={next}
              onBadge={onBadge}
              onChangeEmail={back}
              onDone={() => afterSignedIn(true)}
              onAwaitingCode={() => { setConfirmMode('signup'); go('confirm'); }}
              onExisting={() => go('password')}
            />
          )}

          {step === 'confirm' && (
            <CodeStep
              email={email}
              intro={confirmMode === 'unconfirmed' ? 'Your email is not confirmed yet. We sent a code to' : 'Sent to'}
              initialError={error}
              onVerify={async (token) => {
                const { error: e } = await supabase.auth.verifyOtp({ email, token, type: 'signup' });
                if (e) return 'That code is not right, or it has expired. Request a new one below.';
                await afterSignedIn(confirmMode === 'signup');
                return null;
              }}
              onResend={resendSignupCode}
              // Back to the first screen with the address kept, to correct it. The account
              // already created for the mistyped address stays as it is (25 Nov 2026).
              onChangeEmail={() => { setError(''); setHistory([]); setStep('email'); }}
              onGoogle={startGoogle}
              googleBusy={oauthBusy}
            />
          )}

          {step === 'forgot' && <ForgotStep email={email} setEmail={setEmail} onSent={() => go('forgotSent')} />}

          {step === 'forgotSent' && (
            <CheckEmailStep
              email={email}
              onResend={async () => { const err = await sendResetEmail(email); return err ? friendlyAuthError(err) : null; }}
              onBackToLogin={() => { setHistory([]); setStep('email'); }}
            />
          )}

          {step === 'finish' && (
            <FinishStep
              onDone={async (wantsQuestions) => {
                void flushPhoto();
                if (wantsQuestions && !questionnaireDeferred()) { setQ(0); setStep('questions'); return; }
                land();
              }}
              fresh={fresh}
              onBadge={onBadge}
              onNoSession={() => closeAuth()}
              onSignOut={async () => {
                await signOut();
                closeAuth();
                window.location.href = '/';
              }}
            />
          )}

          {step === 'questions' && (
            <AuthQuestionnaire
              q={q}
              setQ={setQ}
              onDone={land}
            />
          )}
          </StepColumn>
        </div>
        </div>
      </div>
    </div>
  );

  return createPortal(node, document.body);
}

function sendResetEmail(email: string) {
  return supabaseAuthClient.auth
    .resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset` })
    .then(({ error }) => (error ? error.message : null))
    .catch((e) => (e instanceof Error ? e.message : 'Something went wrong.'));
}

/** One centred column in the new look; the crisis pop-up keeps its own rhythm. */
function StepColumn({ plain, children }: { plain: boolean; children: React.ReactNode }) {
  return plain ? <>{children}</> : <div className="gv-auth-col">{children}</div>;
}

// ── Steps ───────────────────────────────────────────────────────────────────

function EmailChip({ email, onChange }: { email: string; onChange: () => void }) {
  return (
    <div className="gv-chip">
      <Mail size={16} strokeWidth={2} aria-hidden style={{ color: INK_SOFT, flexShrink: 0 }} />
      <span className="gv-chip-text">{email}</span>
      <span style={{ marginLeft: 'auto' }}><TextButton onClick={onChange}>Change</TextButton></span>
    </div>
  );
}

function PasswordStep({
  email, onChangeEmail, onForgot, onNew, onSignedIn, onUnconfirmed,
}: {
  email: string; onChangeEmail: () => void; onForgot: () => void; onNew?: () => void;
  onSignedIn: () => Promise<void>; onUnconfirmed: () => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!password) { setError('Enter your password.'); return; }
    setError('');
    setBusy(true);
    const { error: err } = await supabaseAuthClient.auth.signInWithPassword({ email, password });
    if (err) {
      const code = (err as { code?: string }).code;
      if (code === 'email_not_confirmed' || err.message.toLowerCase().includes('not confirmed')) {
        await onUnconfirmed();
        return;
      }
      setBusy(false);
      setError(friendlyAuthError(err.message));
      return;
    }
    await onSignedIn();
  }

  return (
    <form className="gv-auth-screen" onSubmit={submit} noValidate>
      <EmailChip email={email} onChange={onChangeEmail} />
      <FloatPassword
        id="gv-auth-password"
        value={password}
        onChange={(v) => { setPassword(v); if (error) setError(''); }}
        autoComplete="current-password"
        invalid={!!error}
        describedBy={error ? 'gv-auth-password-error' : undefined}
      />
      {error && <ErrorLine id="gv-auth-password-error">{error}</ErrorLine>}
      <div style={{ marginTop: 8 }}>
        <GreenButton busy={busy} busyText="Logging in…">Log in</GreenButton>
      </div>
      <div className="gv-row" style={{ marginTop: 4 }}>
        <TextButton onClick={onForgot}>Forgot password?</TextButton>
        {onNew && <TextButton onClick={onNew} quiet>New here? Create an account</TextButton>}
      </div>
    </form>
  );
}

function SignupStep({
  email, next, onBadge, onChangeEmail, onDone, onAwaitingCode, onExisting,
}: {
  email: string; next: string; onBadge: (b: Partial<BadgeState>) => void; onChangeEmail: () => void; onDone: () => Promise<void>; onAwaitingCode: () => void; onExisting: () => void;
}) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [nationality, setNationality] = useState('');
  const guessed = useNationalityPrefill(nationality, setNationality);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  // The name's own refusal, shown under the two name fields (src/lib/personName.ts):
  // organisers, chairs and certificates read this name, so it must be a person's.
  const [nameErr, setNameErr] = useState<{ text: string; first: boolean; last: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const fullName = joinName(firstName, lastName);
  useEffect(() => { onBadge({ name: fullName, country: nationality }); }, [onBadge, fullName, nationality]);
  const caseSuggestion = !nameErr && nameProblem(fullName) === null ? titleCaseSuggestion(fullName) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNameErr(null);
    if (!firstName.trim()) { setNameErr({ text: 'Enter your first name.', first: true, last: false }); return; }
    const problem = nameProblem(fullName);
    if (problem) {
      // Point at the field that holds the problem word; both when it is the pair.
      const inFirst = problem !== 'too_short' && namePartProblem(firstName) !== null;
      const inLast = problem !== 'too_short' && namePartProblem(lastName) !== null;
      setNameErr({ text: nameProblemMessage(problem), first: inFirst || !inLast, last: inLast || !inFirst });
      return;
    }
    const basics = validateBasics(nationality, dob);
    if (!basics.ok) { setError(basics.error); return; }
    if (password.length < 8) { setError('Your password needs at least 8 characters.'); return; }
    setBusy(true);
    // The database's own rule (famous names, insults, swear words). Sign-up
    // never fails on it, so ask first; a failed check lets them through.
    if (!(await nameAllowed(fullName))) {
      setBusy(false);
      setNameErr({ text: NAME_NOT_ALLOWED_MESSAGE, first: true, last: true });
      return;
    }
    const { data, error: err } = await supabaseAuthClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          first_name: tidyName(firstName),
          last_name: tidyName(lastName),
          date_of_birth: basics.value.dateOfBirth,
          nationality: basics.value.nationality,
        },
        emailRedirectTo: callbackUrl(next),
      },
    });
    if (err) {
      setBusy(false);
      const m = err.message.toLowerCase();
      if (m.includes('already registered') || m.includes('already been registered')) { onExisting(); return; }
      setError(friendlyAuthError(err.message));
      return;
    }
    // Email confirmation off: a live session, straight on. On (the normal
    // case): the 6-digit code step; the email link works too.
    if (data.session) { await onDone(); return; }
    // An address that already has an account comes back as a user with no
    // identities (Supabase's enumeration guard): send them to the password.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setBusy(false);
      onExisting();
      return;
    }
    setBusy(false);
    onAwaitingCode();
  }

  return (
    <form className="gv-auth-screen" onSubmit={submit} noValidate>
      <p className="gv-auth-lead">For <strong>{email}</strong>. <TextButton onClick={onChangeEmail}>Change</TextButton></p>
      {/* Pairs side by side, so the whole step fits one screen with no scroll (Christian, 27 Dec 2026). */}
      <div className="gv-pair">
      <FloatInput id="gv-auth-first" label="First name" value={firstName} onChange={(e) => { setFirstName(e.target.value); setNameErr(null); }} autoComplete="given-name" data-autofocus invalid={!!nameErr?.first} aria-describedby="gv-auth-name-note" />
      <FloatInput id="gv-auth-last" label="Last name" value={lastName} onChange={(e) => { setLastName(e.target.value); setNameErr(null); }} autoComplete="family-name" invalid={!!nameErr?.last} aria-describedby="gv-auth-name-note" />
      </div>
      {nameErr ? (
        <ErrorLine id="gv-auth-name-note">{nameErr.text}</ErrorLine>
      ) : (
        <Hint id="gv-auth-name-note">
          Your own name, as on a certificate. Not your society&apos;s
          {caseSuggestion && (
            <>
              {' '}
              <button
                type="button"
                className={`gv-inline ${FOCUS}`}
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontWeight: 600 }}
                onClick={() => { setFirstName(toTitleCase(firstName)); setLastName(toTitleCase(lastName)); }}
              >
                Use Title Case
              </button>
            </>
          )}
        </Hint>
      )}

      <div className="gv-pair">
      <div className="gv-static gv-dp">
        <label className="gv-static-label" htmlFor="gv-auth-dob">Date of birth</label>
        <DatePicker id="gv-auth-dob" value={dob} onChange={setDob} max={todayIso()} pickAll placeholder="Pick a date" />
      </div>
      <div className="gv-static">
        <label className="gv-static-label" htmlFor="gv-auth-nat">Nationality</label>
        <CountryField id="gv-auth-nat" value={nationality} onChange={setNationality} placeholder="Country" inputStyle={COUNTRY_INPUT} />
      </div>
      </div>
      {guessed && <GeoGuessNote countryName={guessed} />}
      <Hint>You must be at least 13. Conferences only see your age</Hint>

      {/* Hidden, so a password manager files the password under the right address. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden tabIndex={-1} aria-hidden />
      <FloatPassword id="gv-auth-new-password" label="Password, at least 8 characters" value={password} onChange={setPassword} autoComplete="new-password" />

      {error && <ErrorLine>{error}</ErrorLine>}
      <TermsLine />
      <GreenButton busy={busy} busyText="Creating your account…">Agree and continue</GreenButton>
    </form>
  );
}

function CodeStep({
  email, intro, initialError, onVerify, onResend, onChangeEmail, onGoogle, googleBusy,
}: {
  email: string; intro: string; initialError?: string;
  onVerify: (code: string) => Promise<string | null>; onResend: () => Promise<string | null>;
  /** Back to the email screen, the address kept (25 Nov 2026). */
  onChangeEmail: () => void;
  /** The parent's startGoogle and its busy flag, for the fallback after two resends. */
  onGoogle: () => void; googleBusy: boolean;
}) {
  const { remaining, active, start } = useCooldown(60);
  const [code, setCode] = useState('');
  const [error, setError] = useState(initialError ?? '');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [sent, setSent] = useState(false);
  // Successful resends; from 2 the fallback (another email, contact, Google) shows.
  const [resends, setResends] = useState(0);

  // A code was sent on the way in, so the first resend waits.
  useEffect(() => { start(); }, [start]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== CODE_LENGTH) { setError(`Enter all ${CODE_LENGTH} digits.`); return; }
    await check(code);
  }

  /** Also called by the last digit, so nobody has to look for the button. */
  async function check(token: string) {
    if (verifying) return;
    setError('');
    setVerifying(true);
    const err = await onVerify(token);
    setVerifying(false);
    if (err) setError(err);
  }

  async function resend() {
    if (active || resending) return;
    setError('');
    setSent(false);
    setResending(true);
    const err = await onResend();
    setResending(false);
    if (err) { setError(err); return; }
    start();
    setSent(true);
    setResends((n) => n + 1);
  }

  const inbox = /@(gmail|googlemail)\./i.test(email) ? { name: 'Gmail', href: 'https://mail.google.com/' }
    : /@(outlook|hotmail|live|msn)\./i.test(email) ? { name: 'Outlook', href: 'https://outlook.live.com/mail/' }
    : /@yahoo\./i.test(email) ? { name: 'Yahoo Mail', href: 'https://mail.yahoo.com/' } : null;
  const gmail = /@(gmail|googlemail)\.com$/i.test(email.trim());
  const differentEmailLine = (
    <Hint>
      Still nothing? <TextButton onClick={onChangeEmail}>Use a different email</TextButton> or{' '}
      <Link href="/contact" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>contact us</Link>
    </Hint>
  );
  const googleButton = (
    <button type="button" onClick={onGoogle} disabled={googleBusy} className={`gv-social ${FOCUS}`} style={{ width: '100%', gap: 12, fontFamily: OUTFIT, fontSize: 16, fontWeight: 600, color: INK }}>
      <GoogleIcon />
      {googleBusy ? 'Opening Google…' : 'Continue with Google'}
    </button>
  );

  return (
    <form className="gv-auth-screen" onSubmit={submit} noValidate>
      <p className="gv-auth-lead">{intro} <strong>{email}</strong>. If you cannot see it, look in Spam and Promotions.</p>
      <div className={`gv-code${error ? ' gv-code-bad' : ''}`}>
        <input
          id="gv-auth-code" aria-label={`${CODE_LENGTH}-digit code`} value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
            setCode(v);
            if (error) setError('');
            if (v.length === CODE_LENGTH && v !== code) void check(v);
          }}
          inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH + 2} aria-invalid={!!error || undefined} data-autofocus
        />
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <span key={i} aria-hidden className={i === Math.min(code.length, CODE_LENGTH - 1) ? 'now' : undefined}>{code[i] ?? ''}</span>
        ))}
      </div>
      {error && <ErrorLine>{error}</ErrorLine>}
      <GreenButton busy={verifying} busyText="Checking…">Confirm</GreenButton>
      <div className="gv-ghosts">
        {inbox && <a href={inbox.href} target="_blank" rel="noopener noreferrer" className={`gv-ghost ${FOCUS}`}>Open {inbox.name}</a>}
        <button type="button" className={`gv-ghost ${FOCUS}`} disabled={active || resending} onClick={() => void resend()}>
          {resending ? 'Sending…' : active ? `Send again in ${remaining}s` : 'Send it again'}
        </button>
      </div>
      <p className="gv-hint" aria-live="polite">{sent ? 'Sent. Give it a minute.' : ''}</p>
      <Hint>Wrong address? <TextButton onClick={onChangeEmail}>Change your email</TextButton></Hint>
      {resends >= 2 && (
        // After two resends (25 Nov 2026): a Gmail address sees Google first.
        <div>
          {gmail ? googleButton : differentEmailLine}
          <div style={{ marginTop: 8 }}>{gmail ? differentEmailLine : googleButton}</div>
        </div>
      )}
      <Hint>The link in the email works too. It brings you back here, signed in.</Hint>
      <Hint>Still stuck? Visit the <Link href="/help" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>Help Center</Link></Hint>
    </form>
  );
}

function ForgotStep({ email, setEmail, onSent }: { email: string; setEmail: (v: string) => void; onSent: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!isValidEmail(email)) { setError('Enter a valid email, like name@example.com.'); return; }
    setBusy(true);
    const err = await sendResetEmail(email.trim());
    setBusy(false);
    if (err) { setError(friendlyAuthError(err)); return; }
    onSent();
  }
  return (
    <form className="gv-auth-screen" onSubmit={submit} noValidate>
      <p className="gv-auth-lead">Enter your email and we will send you a link to choose a new password.</p>
      <FloatInput id="gv-auth-forgot-email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} invalid={!!error} data-autofocus />
      {error && <ErrorLine>{error}</ErrorLine>}
      <div style={{ marginTop: 8 }}>
        <GreenButton busy={busy} busyText="Sending…">Send reset link</GreenButton>
      </div>
    </form>
  );
}

function CheckEmailStep({ email, onResend, onBackToLogin }: { email: string; onResend: () => Promise<string | null>; onBackToLogin: () => void }) {
  const { remaining, active, start } = useCooldown(60);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { start(); }, [start]);
  return (
    <div className="gv-auth-screen">
      <p className="gv-auth-lead">
        If an account exists for <strong>{email}</strong>, we sent it a link to choose a new password. It expires after a short while.
      </p>
      <GreenButton type="button" onClick={onBackToLogin}>Back to log in</GreenButton>
      <p className="gv-hint" aria-live="polite">
        {sent ? 'Sent again. ' : 'Nothing yet? Check spam, or '}
        {active ? <>send another in {remaining}s.</> : <TextButton onClick={async () => { setError(''); setSent(false); const err = await onResend(); if (err) setError(err); else setSent(true); start(); }}>send it again</TextButton>}
      </p>
      {error && <ErrorLine>{error}</ErrorLine>}
      <Hint>Still stuck? Visit the <Link href="/help" target="_blank" rel="noopener" className={`gv-inline ${FOCUS}`}>Help Center</Link></Hint>
    </div>
  );
}

function FinishStep({
  onDone, onNoSession, onSignOut, fresh, onBadge,
}: { onBadge: (b: Partial<BadgeState>) => void; onDone: (wantsQuestions: boolean) => void; onNoSession: () => void; onSignOut: () => Promise<void>; fresh: boolean }) {
  const [loaded, setLoaded] = useState<null | { id: string; email: string | null; name: string | null; needNat: boolean; needDob: boolean; wantsQuestions: boolean }>(null);
  const [nationality, setNationality] = useState('');
  const [dob, setDob] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const guessed = useNationalityPrefill(nationality, setNationality, !!loaded?.needNat);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabaseAuthClient.auth.getUser();
      if (cancelled) return;
      if (!user) { onNoSession(); return; }
      type Row = { nationality: string | null; date_of_birth: string | null; display_name: string | null; education_level: string | null; avatar_url: string | null };
      let row: Row | null = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await supabaseAuthClient.from('profiles').select('nationality, date_of_birth, display_name, education_level, avatar_url').eq('id', user.id).maybeSingle();
        if (cancelled) return;
        if (!res.error && res.data) { row = res.data as Row; break; }
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
      if (cancelled) return;
      // Unreadable: fail open, CompleteBasicsGate asks on the next page.
      if (!row) { onDone(false); return; }
      const isNew = fresh || isNewAccount(user);
      const wantsQuestions = isNew && row.education_level == null;
      const needNat = !row.nationality || !row.nationality.trim();
      const needDob = !row.date_of_birth;
      if (!needNat && !needDob) { onDone(wantsQuestions); return; }
      const meta = user.user_metadata as { full_name?: string; name?: string } | undefined;
      onBadge({ name: row.display_name || meta?.full_name || meta?.name || '', country: row.nationality ?? '', photo: row.avatar_url });
      setLoaded({ id: user.id, email: user.email ?? null, name: row.display_name || meta?.full_name || meta?.name || null, needNat, needDob, wantsQuestions });
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (nationality) onBadge({ country: nationality }); }, [onBadge, nationality]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!loaded || saving || signingOut) return;
    setError('');
    // validateBasics checks the pair; each half is checked alone with a
    // harmless stand-in for the other, and only what was missing is written.
    const natCheck = loaded.needNat ? validateBasics(nationality, '2000-01-01') : null;
    if (natCheck && !natCheck.ok) { setError(natCheck.error); return; }
    const dobCheck = loaded.needDob ? validateBasics('France', dob) : null;
    if (dobCheck && !dobCheck.ok) { setError(dobCheck.error); return; }
    const patch: { nationality?: string; date_of_birth?: string } = {};
    if (natCheck && natCheck.ok) patch.nationality = natCheck.value.nationality;
    if (dobCheck && dobCheck.ok) patch.date_of_birth = dobCheck.value.dateOfBirth;
    setSaving(true);
    // `.select('id')`: an update matching no row (an RLS refusal) resolves
    // with error null, and the step would close with the fields still blank.
    const { data, error: err } = await supabaseAuthClient.from('profiles').update(patch).eq('id', loaded.id).select('id');
    setSaving(false);
    if (err || !data || data.length === 0) {
      setError('We could not save that. Please try again. If it keeps failing, sign out and sign back in.');
      return;
    }
    onDone(loaded.wantsQuestions);
  }

  if (!loaded) {
    return <div className="gv-auth-screen" aria-busy="true"><p className="gv-auth-lead" role="status">Getting your account ready…</p></div>;
  }

  return (
    <form className="gv-auth-screen" onSubmit={save} noValidate>
      <p className="gv-auth-lead">
        {loaded.name ? <>Welcome, <strong>{loaded.name.split(' ')[0]}</strong>. </> : null}
        Conferences use your nationality to allocate, and some set an age range, so we need {loaded.needNat && loaded.needDob ? 'both of these' : 'this'} before you carry on.
      </p>
      {loaded.needDob && (
        <>
          <div className="gv-static gv-dp">
            <label className="gv-static-label" htmlFor="gv-auth-finish-dob">Date of birth</label>
            <DatePicker id="gv-auth-finish-dob" value={dob} onChange={(v) => { setDob(v); setError(''); }} max={todayIso()} pickAll placeholder="Select your date of birth" />
          </div>
          <Hint>You must be at least 13. Conferences only ever see your age.</Hint>
        </>
      )}
      {loaded.needNat && (
        <>
          <div className="gv-static" style={{ marginTop: 8 }}>
            <label className="gv-static-label" htmlFor="gv-auth-finish-nat">Nationality</label>
            <CountryField id="gv-auth-finish-nat" value={nationality} onChange={(v) => { setNationality(v); setError(''); }} placeholder="Start typing a country" inputStyle={COUNTRY_INPUT} />
          </div>
          {guessed ? <GeoGuessNote countryName={guessed} /> : <Hint>Your nationality, not where you study.</Hint>}
        </>
      )}
      {error && <ErrorLine>{error}</ErrorLine>}
      <TermsLine />
      <GreenButton busy={saving} busyText="Saving…">Agree and continue</GreenButton>
      <div className="gv-row" style={{ marginTop: 6 }}>
        <span className="gv-hint" style={{ overflowWrap: 'anywhere' }}>
          {loaded.email ? <>Signed in as <strong style={{ color: INK }}>{loaded.email}</strong></> : null}
        </span>
        <button
          type="button"
          onClick={async () => { if (signingOut) return; setSigningOut(true); await onSignOut(); }}
          className={`gv-textbtn gv-textbtn-quiet ${FOCUS}`}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <LogOut size={14} strokeWidth={2.2} aria-hidden />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </form>
  );
}

const COUNTRY_INPUT: React.CSSProperties = {
  backgroundColor: '#FFFFFF',
  border: `1px solid ${BORDER}`,
  borderRadius: 12,
  color: INK,
  fontFamily: OUTFIT,
  fontSize: 16,
  height: 56,
  boxSizing: 'border-box',
};
