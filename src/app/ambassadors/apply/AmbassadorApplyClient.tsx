'use client';

// /ambassadors/apply: the Gavelling Ambassador application (gift 12, Christian, 6 Dec 2026; design canvas
// "Advent Gifts 8 to 20", boards Amb1Role to Amb5Sent). Built like a conference application: WizardShell
// with the named rail, big centred titles, white cards, Back and Continue, on Gavelling's own colours.
//   1 The role   what the role is; signed out, Continue opens the sign-up pop-up and carries on after
//   2 About you  the account strip, where they are based, school and year, how they used Gavelling
//   3 Your MUN   the person's MUN CV itself (add, edit, remove, upload a CV file), at least one conference,
//                and their next 12 months of MUN
//   4 Why you    why (150 words at most), how, a conference to introduce
// Sent: confetti and the wine card. ?view=mine shows the person's application read only (Edit while open).
// Answers are kept in this browser as they are typed (gavelling-ambassador-draft) and cleared once sent;
// an application already sent prefills the steps. Before 15 Dec 2026 06:00 UTC it says when it opens;
// after 16 Jan 2027 00:00 UTC the round is closed.
// The database is the truth (submit_ambassador_application snapshots the MUN CV and refuses with a field).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Press_Start_2P } from 'next/font/google';
import {
  ArrowLeft, ArrowRight, Award, Check, Clock, Gift, Globe2, Pencil, Plus, Send, Upload, X,
} from 'lucide-react';
import SiteNav from '@/components/SiteNav';
import { WizardShell } from '@/components/wizard';
import { GoldWord } from '@/components/BrandHeading';
import { LogoDisc } from '@/components/LogoDisc';
import { CountryField } from '@/components/CountryField';
import { CVEntryModal, type CVEntry } from '@/components/CVEntryModal';
import CvImportPopup from '@/components/cv/CvImportPopup';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { openAdventCalendar } from '@/lib/advent';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { replaceUrlInPlace } from '@/lib/replaceUrlInPlace';
import { CV_ROLE_LABEL, downloadCvTemplate, draftToInsert, type CvDraft } from '@/lib/cvImport';
import {
  AMBASSADOR_ANSWER_KEYS, fetchAmbassadorProgram, fetchMyAmbassadorApplication, submitAmbassadorApplication,
  type AmbassadorAnswerKey, type AmbassadorAnswers, type AmbassadorProgram, type MyAmbassadorApplication,
} from '@/lib/ambassadorProgram';

const FONT = 'var(--font-brand), Inter, system-ui, sans-serif';
// The pixel font for APPLICATION SENT (not preloaded: it only draws on the Sent screen).
const pixel = Press_Start_2P({ subsets: ['latin'], weight: '400', display: 'swap', preload: false });
const INK = '#1C1410';
const INK_SOFT = '#5A5046';
const FOREST = '#1B3828';
const GOLD = '#EED98A';
const WINE = '#9E2A2B';
const IVORY = '#EDE7D8';
const CARD = '#FFFDF8';
const DRAFT_KEY = 'gavelling-ambassador-draft';
const LABELS = ['The role', 'About you', 'Your MUN', 'Why you'];
const MAX_CHARS = 2000;
const WHY_WORDS = 150;
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='grain'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.65' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23grain)' opacity='1'/%3E%3C/svg%3E")`;

/** Which step each answer (and the MUN CV, 'experience') lives on. */
const FIELD_STEP: Record<string, number> = {
  city: 2, country: 2, school: 2, year: 2, used_gavelling: 2, experience: 3, next_12_months: 3, why: 4, how: 4, intro: 4,
};

const EMPTY: AmbassadorAnswers = { city: '', country: '', school: '', year: '', used_gavelling: '', next_12_months: '', why: '', how: '', intro: '' };

const CSS = `
.gv-amb{--gv-main:${FOREST};--gv-accent:${GOLD};--gv-on-main:${GOLD};--gv-bg:${IVORY};font-family:${FONT};color:${INK}}
.gv-amb-card{background:${CARD};border-radius:20px;box-shadow:0 1px 0 rgba(27,56,40,.07),0 16px 34px -26px rgba(27,56,40,.45);padding:24px 26px;display:flex;flex-direction:column;gap:20px;text-align:left}
.gv-amb-field{display:flex;flex-direction:column;gap:7px}
.gv-amb-label{font-size:14.5px;font-weight:700}
.gv-amb-req{color:${WINE}}
.gv-amb-hint{font-size:13px;line-height:1.45;color:${INK_SOFT};margin-top:-3px}
.gv-amb-input,.gv-amb-area{width:100%;box-sizing:border-box;border:none;border-radius:12px;background:#FFFFFF;box-shadow:inset 0 0 0 1.5px rgba(27,56,40,.22);font:inherit;font-size:15px;color:${INK};padding:0 14px}
.gv-amb-input{height:48px}
.gv-amb-area{min-height:110px;padding:12px 14px;line-height:1.5;resize:vertical}
.gv-amb-input:focus,.gv-amb-area:focus{outline:none;box-shadow:inset 0 0 0 2px ${FOREST}}
.gv-amb-input[aria-invalid="true"],.gv-amb-area[aria-invalid="true"]{box-shadow:inset 0 0 0 2px ${WINE}}
.gv-amb-err{margin:0;font-size:13px;font-weight:600;color:${WINE}}
.gv-amb-two{display:grid;grid-template-columns:1fr;gap:10px}
@media (min-width:560px){.gv-amb-two{grid-template-columns:1fr 1fr}.gv-amb-two.wide{grid-template-columns:2fr 1fr}}
.gv-amb-list{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}
.gv-amb-list li{display:flex;gap:10px;font-size:15px;line-height:1.5}
.gv-amb-list li svg{flex:none;margin-top:3px;color:${FOREST}}
.gv-amb-cardhead{display:flex;align-items:center;gap:10px;font-size:18px;font-weight:800}
.gv-amb-grid2{display:grid;grid-template-columns:1fr;gap:14px}
@media (min-width:640px){.gv-amb-grid2{grid-template-columns:1fr 1fr}}
.gv-amb-strip{position:relative;border-radius:22px;overflow:hidden;background:radial-gradient(90% 85% at 25% 60%,#C2413F 0%,#9E2A2B 45%,#4E1314 100%);padding:24px 28px;color:#FFF8EE;display:flex;align-items:center;gap:22px;flex-wrap:wrap;text-align:left}
.gv-amb-foot{position:sticky;bottom:calc(10px + env(safe-area-inset-bottom));z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:26px;padding:10px 12px;border-radius:16px;background:rgba(237,231,216,.78);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 6px 18px -10px rgba(27,56,40,.35)}
.gv-amb-back{display:inline-flex;align-items:center;gap:8px;height:52px;padding:0 18px;border:none;border-radius:12px;background:transparent;color:${INK};font:700 15px ${FONT};cursor:pointer}
.gv-amb-primary{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:52px;padding:0 26px;border:none;border-radius:12px;background:linear-gradient(90deg,#1B3828,#2A5A3C);color:${GOLD};font:700 15.5px ${FONT};cursor:pointer;box-shadow:0 8px 18px -10px rgba(27,56,40,.7);text-decoration:none}
.gv-amb-primary:disabled{opacity:.6;cursor:default}
.gv-amb-back:focus,.gv-amb-primary:focus,.gv-amb-ghost:focus,.gv-amb-add:focus,.gv-amb-icon:focus{outline:none}
.gv-amb-back:focus-visible,.gv-amb-primary:focus-visible,.gv-amb-ghost:focus-visible,.gv-amb-add:focus-visible,.gv-amb-icon:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-amb-add{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:16px;border-radius:16px;border:2px dashed rgba(27,56,40,.25);background:#F6F2E8;color:${FOREST};font:700 15px ${FONT};cursor:pointer}
.gv-amb-ghost{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:46px;padding:0 14px;border:none;border-radius:12px;box-shadow:inset 0 0 0 1.5px rgba(27,56,40,.3);background:#FFFFFF;color:${INK};font:700 14px ${FONT};cursor:pointer}
.gv-amb-entry{display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:16px;background:#FFFFFF;box-shadow:inset 0 0 0 1px rgba(27,56,40,.1)}
.gv-amb-icon{flex:none;display:inline-grid;place-items:center;width:40px;height:40px;border:none;border-radius:10px;background:transparent;color:${INK_SOFT};cursor:pointer}
.gv-amb-icon:hover{background:rgba(27,56,40,.06)}
.gv-amb-link{background:none;border:none;padding:0;font:inherit;font-weight:800;color:${FOREST};text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.gv-amb-sent{position:relative;max-width:720px;margin:0 auto;border-radius:26px;overflow:hidden;background:radial-gradient(90% 85% at 25% 40%,#C2413F 0%,#9E2A2B 45%,#4E1314 100%);color:#FFF8EE;padding:46px 28px 40px;text-align:center;box-shadow:0 40px 80px -40px rgba(78,19,20,.7)}
.gv-amb-gold{display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 26px;border:none;border-radius:12px;background:${GOLD};color:#2A2205;font:800 15.5px ${FONT};cursor:pointer;box-shadow:0 4px 0 #B9A24B;text-decoration:none}
.gv-amb-outline{display:inline-flex;align-items:center;justify-content:center;height:52px;padding:0 22px;border:none;border-radius:12px;background:transparent;color:#FFF8EE;font:700 15.5px ${FONT};cursor:pointer;box-shadow:inset 0 0 0 2px rgba(255,248,238,.55)}
.gv-amb-gold:focus,.gv-amb-outline:focus{outline:none}
.gv-amb-gold:focus-visible,.gv-amb-outline:focus-visible{outline:2px solid #FFF8EE;outline-offset:3px}
@media (max-width:560px){.gv-amb-card{padding:18px 16px}.gv-amb-strip{padding:20px 18px}}
`;

function words(s: string): number {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}

function monthLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function readDraft(): Partial<AmbassadorAnswers> | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const o = JSON.parse(raw) as Record<string, unknown>;
    const out: Partial<AmbassadorAnswers> = {};
    for (const k of AMBASSADOR_ANSWER_KEYS) if (typeof o[k] === 'string') out[k] = o[k] as string;
    return out;
  } catch { return null; }
}
function writeDraft(a: AmbassadorAnswers) {
  try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(a)); } catch { /* private mode */ }
}
function clearDraft() {
  try { window.localStorage.removeItem(DRAFT_KEY); } catch { /* private mode */ }
}

interface Profile { name: string; email: string; nationality: string | null; avatar: string | null }

/** Gold confetti falling across the page once, then gone (the gift cards' canvas technique). */
function useConfetti(on: boolean) {
  useEffect(() => {
    if (!on || typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:60';
    document.body.appendChild(cv);
    const c = cv.getContext('2d');
    const W = innerWidth, H = innerHeight;
    const dpr = window.devicePixelRatio || 1;
    cv.width = W * dpr; cv.height = H * dpr;
    if (c) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = ['#EED98A', '#B3262B', '#3F8A5A', '#FBF7EC', '#D9B852', '#C2413F'];
    const bits = Array.from({ length: 160 }, () => ({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.6, vy: 1.6 + Math.random() * 2.4, sway: 0.6 + Math.random() * 1.2,
      ph: Math.random() * 6.28, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.25, w: 6 + Math.random() * 5,
      col: cols[Math.floor(Math.random() * cols.length)],
    }));
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = now - start;
      if (!c || t > 5200) { cv.remove(); return; }
      c.clearRect(0, 0, W, H);
      c.globalAlpha = t > 4200 ? Math.max(0, (5200 - t) / 1000) : 1;
      for (const b of bits) {
        b.y += b.vy; b.x += Math.sin(t / 320 + b.ph) * b.sway; b.rot += b.spin;
        if (b.y > H + 20) continue;
        c.save(); c.translate(b.x, b.y); c.rotate(b.rot); c.fillStyle = b.col; c.fillRect(-b.w / 2, -3, b.w, 6); c.restore();
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); cv.remove(); };
  }, [on]);
}

function Req() {
  return <span className="gv-amb-req" aria-hidden> *</span>;
}

function TextArea({ id, label, hint, value, onChange, error, rows = 4, extra }: {
  id: AmbassadorAnswerKey; label: string; hint?: string; value: string; onChange: (v: string) => void;
  error?: string; rows?: number; extra?: React.ReactNode;
}) {
  return (
    <div className="gv-amb-field">
      <label className="gv-amb-label" htmlFor={`amb-${id}`}>{label}<Req /></label>
      {hint ? <span className="gv-amb-hint" id={`amb-${id}-hint`}>{hint}</span> : null}
      <textarea
        id={`amb-${id}`} className="gv-amb-area" rows={rows} maxLength={MAX_CHARS} value={value}
        aria-invalid={error ? true : undefined} aria-describedby={hint ? `amb-${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {extra}
      {error ? <p className="gv-amb-err" role="alert">{error}</p> : null}
    </div>
  );
}

function Footer({ onBack, children }: { onBack?: () => void; children: React.ReactNode }) {
  return (
    <div className="gv-amb-foot">
      {onBack ? (
        <button type="button" className="gv-amb-back" onClick={onBack}><ArrowLeft size={18} strokeWidth={1.5} aria-hidden />Back</button>
      ) : <span />}
      {children}
    </div>
  );
}

const STEP_SUB: Record<number, string> = {
  2: 'Who you are and where you are',
  3: 'What you have done, and what comes next',
  4: 'The last step',
};

export default function AmbassadorApplyClient() {
  const { user, loading: authLoading } = useAuth();
  const uid = user?.id ?? null;
  const [program, setProgram] = useState<AmbassadorProgram | null>(null);
  const [mine, setMine] = useState<MyAmbassadorApplication | null | undefined>(undefined);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [step, setStep] = useState(1);
  const [view, setView] = useState<'flow' | 'mine' | 'sent'>('flow');
  const [answers, setAnswers] = useState<AmbassadorAnswers>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const seeded = useRef<string | null>(null);
  const wantContinue = useRef(false);
  // The MUN CV itself (step 3).
  const [cv, setCv] = useState<CVEntry[] | null>(null);
  const [cvModal, setCvModal] = useState<{ editing: CVEntry | null } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [templateBusy, setTemplateBusy] = useState(false);

  useConfetti(view === 'sent');

  // ?view=mine from the URL once.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('view') === 'mine') setView('mine');
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchAmbassadorProgram().then((p) => { if (!cancelled) setProgram(p); });
    return () => { cancelled = true; };
  }, []);

  // The person's application, profile and MUN CV, read once per signed-in user.
  const loadCv = useCallback(async () => {
    if (!uid) return;
    const c = await getFreshAuthedClient();
    if (!c) return;
    const { data, error } = await c.from('mun_cv_entries').select('*').eq('user_id', uid).order('event_date', { ascending: false, nullsFirst: false });
    if (!error) setCv((data ?? []) as CVEntry[]);
  }, [uid]);

  useEffect(() => {
    if (!uid) return undefined;
    let cancelled = false;
    void fetchMyAmbassadorApplication().then((a) => { if (!cancelled) setMine(a); }, () => { if (!cancelled) setMine(null); });
    void (async () => {
      const c = await getFreshAuthedClient();
      if (!c || cancelled) return;
      const { data } = await c.from('profiles').select('display_name, avatar_url, nationality').eq('id', uid).maybeSingle();
      if (cancelled) return;
      const p = (data ?? {}) as { display_name?: string | null; avatar_url?: string | null; nationality?: string | null };
      setProfile({ name: p.display_name?.trim() || user?.email?.split('@')[0] || 'You', email: user?.email ?? '', nationality: p.nationality ?? null, avatar: p.avatar_url ?? null });
    })();
    void loadCv();
    return () => { cancelled = true; };
  }, [uid, user?.email, loadCv]);

  // Seed the answers once: the draft in this browser first, else the application already sent, else the
  // profile's nationality as the country.
  useEffect(() => {
    if (authLoading) return;
    const key = uid ?? 'guest';
    if (seeded.current === key) return;
    if (!uid) {
      seeded.current = key;
      const d = readDraft();
      if (d) setAnswers({ ...EMPTY, ...d });
      return;
    }
    if (mine === undefined || !profile) return;
    seeded.current = key;
    const d = readDraft();
    const base: AmbassadorAnswers = { ...EMPTY, ...(mine?.answers ?? {}), ...(d ?? {}) };
    if (!base.country && profile.nationality) base.country = profile.nationality;
    setAnswers(base);
  }, [mine, uid, profile, authLoading]);

  // Signed in from step 1's sign-up pop-up: carry on to step 2.
  useEffect(() => {
    if (uid && wantContinue.current) {
      wantContinue.current = false;
      setStep(2);
    }
  }, [uid]);

  const set = useCallback((k: AmbassadorAnswerKey, v: string) => {
    setAnswers((a) => {
      const next = { ...a, [k]: v.slice(0, MAX_CHARS) };
      writeDraft(next);
      return next;
    });
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  }, []);

  const go = useCallback((n: number) => {
    setStep(n);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const whyWords = useMemo(() => words(answers.why), [answers.why]);
  const firstName = (profile?.name ?? '').split(/\s+/)[0] || 'there';

  /** Every required answer of a step, with its sentence. */
  function check(n: number): Partial<Record<string, string>> {
    const e: Partial<Record<string, string>> = {};
    const need = (k: AmbassadorAnswerKey, msg: string) => { if (!answers[k].trim()) e[k] = msg; };
    if (n === 2) {
      need('city', 'Add your city');
      need('country', 'Add your country');
      need('school', 'Add your school or university');
      need('year', 'Add your year');
      need('used_gavelling', 'Tell us how you have used Gavelling');
    }
    if (n === 3) {
      if (!cv || cv.length === 0) e.experience = 'Add at least one conference to continue';
      need('next_12_months', 'Tell us about your next 12 months of MUN');
    }
    if (n === 4) {
      need('why', 'Tell us why you want to be an ambassador');
      if (whyWords > WHY_WORDS) e.why = `Keep it to ${WHY_WORDS} words`;
      need('how', 'Give us your ideas');
      need('intro', 'Answer this one too. Write "Not yet" if there is none');
    }
    return e;
  }

  const next = (n: number) => {
    const e = check(n);
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    go(n + 1);
  };

  const send = async () => {
    if (busyRef.current) return;
    const e4 = check(4);
    if (Object.values(e4).some(Boolean)) { setErrors(e4); return; }
    for (const n of [2, 3]) {
      const e = check(n);
      if (Object.values(e).some(Boolean)) { setErrors(e); go(n); return; }
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const trimmed = Object.fromEntries(AMBASSADOR_ANSWER_KEYS.map((k) => [k, answers[k].trim()])) as AmbassadorAnswers;
      const r = await submitAmbassadorApplication(trimmed);
      if (r.ok) {
        clearDraft();
        void fetchMyAmbassadorApplication().then(setMine, () => {});
        setView('sent');
        window.scrollTo({ top: 0 });
        return;
      }
      const sentence = r.message ?? 'Your application could not be sent. Try again in a moment.';
      if (r.field && FIELD_STEP[r.field]) {
        setErrors({ [r.field]: sentence });
        go(FIELD_STEP[r.field]);
      } else {
        setErrors({ form: sentence });
      }
    } catch (err) {
      setErrors({ form: friendlyError(err, 'Your application could not be sent. Try again in a moment.') });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const removeEntry = async (id: string) => {
    if (removeBusy) return;
    setRemoveBusy(true);
    try {
      const c = await getFreshAuthedClient();
      if (!c) throw new Error('signed out');
      const { data, error } = await c.from('mun_cv_entries').delete().eq('id', id).select('id');
      if (error || !data || data.length === 0) throw error ?? new Error('not removed');
      setRemoving(null);
      await loadCv();
    } catch (e) {
      setErrors({ experience: friendlyError(e, 'That conference could not be removed. Try again.') });
    } finally {
      setRemoveBusy(false);
    }
  };

  const importDrafts = async (drafts: CvDraft[]): Promise<number> => {
    if (!uid) throw new Error('Sign in first');
    const c = await getFreshAuthedClient();
    if (!c) throw new Error('Your session has expired. Refresh the page and sign in again.');
    const rows = drafts.map((d) => ({ ...draftToInsert(d), user_id: uid }));
    const { data, error } = await c.from('mun_cv_entries').insert(rows).select('id');
    if (error) throw error;
    await loadCv();
    return data?.length ?? 0;
  };

  const getTemplate = async () => {
    if (templateBusy) return;
    setTemplateBusy(true);
    try { await downloadCvTemplate(); } catch { /* the popup offers it again */ } finally { setTemplateBusy(false); }
  };

  const open = program?.open !== false;
  // Before the round opens (prompt 72): "Applications Open 15 December", in the reader's own date
  // only when 15 December 06:00 UTC falls on another day where they are.
  const opensMs = program ? Date.parse(program.opensAt) : NaN;
  const notYet = !open && Number.isFinite(opensMs) && Date.now() < opensMs;
  const opensDay = (() => {
    if (!Number.isFinite(opensMs)) return '15 December';
    const d = new Date(opensMs);
    return d.getDate() === 15 && d.getMonth() === 11 ? '15 December' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  })();
  const updating = !!mine;

  // ── Screens ──────────────────────────────────────────────────────────────

  const page = (body: React.ReactNode) => (
    <div className="gv-amb min-h-screen flex flex-col" style={{ backgroundColor: IVORY }}>
      <style>{CSS}</style>
      <div className="pointer-events-none fixed inset-0 z-[1]" style={{ backgroundImage: GRAIN, backgroundRepeat: 'repeat', backgroundSize: '300px 300px', mixBlendMode: 'multiply', opacity: 0.18 }} />
      <SiteNav />
      <main className="relative z-10 flex-1 w-full px-4 sm:px-6 pt-6 pb-10">{body}</main>
    </div>
  );

  const summary = (a: MyAmbassadorApplication) => {
    const rows: [string, string][] = [
      ['Where you are based', [a.answers.city, a.answers.country].filter(Boolean).join(', ')],
      ['School or university, and year', [a.answers.school, a.answers.year].filter(Boolean).join(', ')],
      ['Have you used Gavelling?', a.answers.used_gavelling ?? ''],
      ['Your next 12 months of MUN', a.answers.next_12_months ?? ''],
      ['Why do you want to be a Gavelling Ambassador?', a.answers.why ?? ''],
      ['How would you bring Gavelling to MUNers and conferences around you?', a.answers.how ?? ''],
      ['Is there a conference you organise, or could introduce us to?', a.answers.intro ?? ''],
    ];
    return (
      <div className="gv-amb-card">
        {rows.map(([q, v]) => (
          <div key={q} className="gv-amb-field">
            <span className="gv-amb-label">{q}</span>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: INK_SOFT, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v || 'Not answered'}</p>
          </div>
        ))}
        {a.cv_snapshot.length > 0 ? (
          <div className="gv-amb-field">
            <span className="gv-amb-label">Your MUN experience</span>
            <ul className="gv-amb-list">
              {a.cv_snapshot.map((e, i) => (
                <li key={i}><Check size={15} strokeWidth={2} aria-hidden />{[e.conference_name, e.entry_type ? CV_ROLE_LABEL[e.entry_type as keyof typeof CV_ROLE_LABEL] ?? e.entry_type : null, monthLabel(e.event_date)].filter(Boolean).join(' · ')}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    );
  };

  if (view === 'sent') {
    return page(
      <div style={{ paddingTop: 40 }}>
        <div className="gv-amb-sent">
          <div style={{ position: 'relative', width: 110, height: 110, margin: '0 auto 18px' }}>
            <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle,#FFF1B8,#EED98A 60%,#C79A2E)', boxShadow: '0 0 0 8px rgba(238,217,138,.18),0 0 50px rgba(238,217,138,.5)' }} />
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#4E1314' }}><Check size={54} strokeWidth={2.4} aria-hidden /></div>
          </div>
          <p className={pixel.className} style={{ margin: 0, fontSize: 12, letterSpacing: 2, color: GOLD }}>APPLICATION SENT</p>
          <h1 style={{ margin: '10px 0 0', fontSize: 'clamp(32px,5vw,46px)', fontWeight: 800, lineHeight: 1.08, letterSpacing: '-1px' }}>
            Congratulations, <GoldWord tone="dark">{firstName}</GoldWord>
          </h1>
          <p style={{ margin: '14px auto 0', maxWidth: 520, fontSize: 17, lineHeight: 1.55, color: '#F3D9D2' }}>
            You applied to be a Gavelling Ambassador. We have received your application and our team will get back to you shortly.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 28, flexWrap: 'wrap' }}>
            <button type="button" className="gv-amb-gold" onClick={() => { setView('mine'); replaceUrlInPlace('/ambassadors/apply?view=mine'); }}>See your application</button>
            <button type="button" className="gv-amb-outline" onClick={() => openAdventCalendar()}>Back to the calendar</button>
          </div>
        </div>
      </div>,
    );
  }

  if (!program || (uid && (mine === undefined || !profile))) {
    return page(<p style={{ textAlign: 'center', color: INK_SOFT, paddingTop: 80 }} aria-busy="true">Loading</p>);
  }

  if (!open || view === 'mine') {
    return page(
      <WizardShell step={4} total={4} title={open ? 'Your Application' : notYet ? `Applications Open ${opensDay}` : 'Applications Are Closed'} maxWidth={760}>
        <div className="w-full flex flex-col gap-5">
          {!open ? (
            <p style={{ margin: 0, textAlign: 'center', fontSize: 16, color: INK_SOFT }}>
              {notYet
                ? `Ambassador applications open on ${opensDay}. Come back then to apply.`
                : 'Ambassador applications are closed. Thank you to everyone who applied.'}
            </p>
          ) : null}
          {mine ? summary(mine) : open ? (
            <p style={{ margin: 0, textAlign: 'center', fontSize: 16, color: INK_SOFT }}>You have not applied yet.</p>
          ) : null}
          {open ? (
            <Footer>
              <button type="button" className="gv-amb-primary" onClick={() => { setView('flow'); replaceUrlInPlace('/ambassadors/apply'); go(mine ? 2 : 1); }}>
                {mine ? 'Edit' : 'Apply'}<Pencil size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </Footer>
          ) : null}
        </div>
      </WizardShell>,
    );
  }

  // ── The flow ─────────────────────────────────────────────────────────────

  const err = (k: string) => errors[k];
  const title = step === 1
    // WizardShell draws the title inside its own h1; step 1 carries the page's one GoldWord.
    ? (<>Become a Gavelling <GoldWord tone="light">Ambassador</GoldWord></>) as unknown as string
    : step === 2 ? 'About You' : step === 3 ? 'Your MUN' : 'Why You';

  return page(
    <WizardShell step={step} total={4} labels={LABELS} title={title} sub={step === 1 ? 'Read what the role is, then apply' : STEP_SUB[step]} maxWidth={760}>
      <div className="w-full flex flex-col gap-5">
        {step === 1 ? (
          <>
            <div className="gv-amb-strip">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/gavelling-lockup.webp" alt="Gavelling" style={{ height: 30, width: 'auto', filter: 'brightness(0) invert(1)', flex: 'none' }} />
              <p style={{ flex: 1, minWidth: 220, margin: 0, fontSize: 15, lineHeight: 1.5, color: '#F3D9D2' }}>
                Help MUNers in your part of the world find, run and enjoy conferences on Gavelling. Applications close <b style={{ color: '#FFF8EE' }}>15 January</b>. About 10 minutes.
              </p>
            </div>
            <div className="gv-amb-card">
              <div className="gv-amb-cardhead"><Globe2 size={26} strokeWidth={1.5} aria-hidden />What you do</div>
              <ul className="gv-amb-list">
                {['Bring Gavelling to your school, your MUN society and the conferences you go to', 'Introduce us to organisers and secretariats near you', 'Share our news and launches with your MUN community', 'Tell us what MUNers around you need, so we build it'].map((t) => (
                  <li key={t}><Check size={15} strokeWidth={2} aria-hidden />{t}</li>
                ))}
              </ul>
            </div>
            <div className="gv-amb-grid2">
              <div className="gv-amb-card">
                <div className="gv-amb-cardhead"><Gift size={26} strokeWidth={1.5} aria-hidden />What you get</div>
                <ul className="gv-amb-list">
                  {['Gavelling Unlimited for free', 'Gavelling merch', 'Your name and photo on our About page', 'MUNers from over 70 countries'].map((t) => (
                    <li key={t}><Check size={15} strokeWidth={2} aria-hidden />{t}</li>
                  ))}
                </ul>
              </div>
              <div className="gv-amb-card">
                <div className="gv-amb-cardhead"><Clock size={26} strokeWidth={1.5} aria-hidden />How it works</div>
                <ul className="gv-amb-list">
                  {['Online, a few hours a month', 'Picked from every part of the world', 'We reply to everyone'].map((t) => (
                    <li key={t}><Check size={15} strokeWidth={2} aria-hidden />{t}</li>
                  ))}
                </ul>
              </div>
            </div>
            <Footer>
              <button
                type="button" className="gv-amb-primary"
                onClick={() => {
                  if (!uid) { wantContinue.current = true; openAuth({ step: 'signup' }); return; }
                  go(2);
                }}
              >
                Continue to application<ArrowRight size={18} strokeWidth={1.5} aria-hidden />
              </button>
            </Footer>
          </>
        ) : step === 2 ? (
          <>
            <div className="gv-amb-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 14, background: '#F6F2E8' }}>
                {profile?.avatar
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={profile.avatar} alt="" width={46} height={46} style={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', flex: 'none' }} />
                  : <span aria-hidden style={{ width: 46, height: 46, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center', background: FOREST, color: GOLD, fontWeight: 800 }}>{(profile?.name ?? '?').slice(0, 1).toUpperCase()}</span>}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, overflowWrap: 'anywhere' }}>{profile?.name}</div>
                  <div style={{ fontSize: 13, color: INK_SOFT, overflowWrap: 'anywhere' }}>{[profile?.email, profile?.nationality, 'from your account'].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
              <div className="gv-amb-field">
                <span className="gv-amb-label" id="amb-where">Where are you based?<Req /></span>
                <div className="gv-amb-two">
                  <input className="gv-amb-input" aria-labelledby="amb-where" placeholder="City" value={answers.city} maxLength={MAX_CHARS} aria-invalid={err('city') ? true : undefined} onChange={(e) => set('city', e.target.value)} />
                  <CountryField value={answers.country} onChange={(v) => set('country', v)} ariaLabel="Country" invalid={!!err('country')} placeholder="Country"
                    inputStyle={{ width: '100%', height: 48, borderRadius: 12, border: 'none', background: '#FFFFFF', boxShadow: `inset 0 0 0 1.5px ${err('country') ? WINE : 'rgba(27,56,40,.22)'}`, fontFamily: FONT, fontSize: 15, color: INK, padding: '0 14px 0 40px' }} />
                </div>
                {err('city') || err('country') ? <p className="gv-amb-err" role="alert">{err('city') ?? err('country')}</p> : null}
              </div>
              <div className="gv-amb-field">
                <span className="gv-amb-label" id="amb-school">Your school or university, and your year<Req /></span>
                <div className="gv-amb-two wide">
                  <input className="gv-amb-input" aria-labelledby="amb-school" placeholder="School or university" value={answers.school} maxLength={MAX_CHARS} aria-invalid={err('school') ? true : undefined} onChange={(e) => set('school', e.target.value)} />
                  <input className="gv-amb-input" aria-label="Your year" placeholder="Year" value={answers.year} maxLength={MAX_CHARS} aria-invalid={err('year') ? true : undefined} onChange={(e) => set('year', e.target.value)} />
                </div>
                {err('school') || err('year') ? <p className="gv-amb-err" role="alert">{err('school') ?? err('year')}</p> : null}
              </div>
              <TextArea id="used_gavelling" label="Have you used Gavelling?" hint="Which parts (Sessions, Conferences, MUNillion, guides) and one thing you would improve"
                value={answers.used_gavelling} onChange={(v) => set('used_gavelling', v)} error={err('used_gavelling')} />
            </div>
            <Footer onBack={() => go(1)}>
              <button type="button" className="gv-amb-primary" onClick={() => next(2)}>Continue<ArrowRight size={18} strokeWidth={1.5} aria-hidden /></button>
            </Footer>
          </>
        ) : step === 3 ? (
          <>
            <div className="gv-amb-card">
              <div>
                <div style={{ fontSize: 18, fontWeight: 800 }}>Your MUN Experience<Req /></div>
                <div style={{ fontSize: 13.5, color: INK_SOFT, marginTop: 4 }}>The conferences you have done, from your MUN CV. Anything you add here is saved to your MUN CV too.</div>
              </div>
              <button type="button" className="gv-amb-add" onClick={() => setCvModal({ editing: null })}>
                <Plus size={18} strokeWidth={1.5} aria-hidden />Add a conference
              </button>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="gv-amb-ghost" onClick={() => setImportOpen(true)}>
                  <Upload size={18} strokeWidth={1.5} aria-hidden />Upload a CV file
                </button>
              </div>
              <p style={{ margin: '-10px 0 0', fontSize: 12.5, color: INK_SOFT }}>
                No MUN CV yet? <button type="button" className="gv-amb-link" onClick={() => { void getTemplate(); }} disabled={templateBusy}>Download the template</button>, fill in your conferences and upload it
              </p>
              {cv === null ? (
                <p style={{ margin: 0, color: INK_SOFT, fontSize: 14 }} aria-busy="true">Reading your MUN CV</p>
              ) : cv.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {cv.map((e) => {
                    const role = CV_ROLE_LABEL[e.entry_type] ?? 'Other';
                    const where = [e.allocation, e.committee].filter(Boolean).join(', ');
                    const awards = (e.awards ?? []).filter((a) => a && a !== 'None');
                    return (
                      <div key={e.id} className="gv-amb-entry">
                        <LogoDisc src={e.logo_url} size={46} fallbackText={e.conference_name.slice(0, 3)} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 15.5, fontWeight: 800, overflowWrap: 'anywhere' }}>{e.conference_name}</div>
                          <div style={{ fontSize: 13, color: INK_SOFT, marginTop: 2, overflowWrap: 'anywhere' }}>{[role, where, monthLabel(e.event_date)].filter(Boolean).join(' · ')}</div>
                          {awards.length > 0 ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 700, color: '#B6871F' }}>
                              <Award size={15} strokeWidth={1.5} aria-hidden />{awards.join(', ')}
                            </span>
                          ) : null}
                          {removing === e.id ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 13, fontWeight: 600 }}>Remove it from your MUN CV?</span>
                              <button type="button" className="gv-amb-link" style={{ color: WINE }} disabled={removeBusy} onClick={() => { void removeEntry(e.id); }}>{removeBusy ? 'Removing' : 'Remove'}</button>
                              <button type="button" className="gv-amb-link" onClick={() => setRemoving(null)}>Keep it</button>
                            </div>
                          ) : null}
                        </div>
                        <button type="button" className="gv-amb-icon" aria-label={`Edit ${e.conference_name}`} onClick={() => setCvModal({ editing: e })}><Pencil size={18} strokeWidth={1.5} /></button>
                        {e.source !== 'gavelling_verified' ? (
                          <button type="button" className="gv-amb-icon" aria-label={`Remove ${e.conference_name}`} onClick={() => setRemoving(e.id)}><X size={18} strokeWidth={1.5} /></button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
              {err('experience') ? <p className="gv-amb-err" role="alert">{err('experience')}</p> : null}
            </div>
            <div className="gv-amb-card">
              <TextArea id="next_12_months" label="Your next 12 months of MUN" hint="Are you chairing or organising any conferences? Which ones, and your role"
                value={answers.next_12_months} onChange={(v) => set('next_12_months', v)} error={err('next_12_months')} />
            </div>
            <Footer onBack={() => go(2)}>
              <button type="button" className="gv-amb-primary" onClick={() => next(3)}>Continue<ArrowRight size={18} strokeWidth={1.5} aria-hidden /></button>
            </Footer>
          </>
        ) : (
          <>
            <div className="gv-amb-card">
              <TextArea id="why" label="Why do you want to be a Gavelling Ambassador?" hint="Up to 150 words" rows={5}
                value={answers.why} onChange={(v) => set('why', v)} error={err('why')}
                extra={<div style={{ fontSize: 12, textAlign: 'right', marginTop: -2, color: whyWords > WHY_WORDS ? WINE : INK_SOFT, fontWeight: whyWords > WHY_WORDS ? 700 : 400 }} aria-live="polite">{whyWords} of {WHY_WORDS} words</div>} />
              <TextArea id="how" label="How would you bring Gavelling to MUNers and conferences around you?" hint="Give two concrete ideas" rows={5}
                value={answers.how} onChange={(v) => set('how', v)} error={err('how')} />
              <TextArea id="intro" label="Is there a conference you organise, or could introduce us to?" hint={'Its name, your role and a contact. Write "Not yet" if there is none'} rows={3}
                value={answers.intro} onChange={(v) => set('intro', v)} error={err('intro')} />
              {errors.form ? <p className="gv-amb-err" role="alert">{errors.form}</p> : null}
            </div>
            <Footer onBack={() => go(3)}>
              <button type="button" className="gv-amb-primary" onClick={() => { void send(); }} disabled={busy || whyWords > WHY_WORDS} aria-busy={busy}>
                {busy ? 'Sending…' : updating ? 'Update my application' : 'Send my application'}<Send size={18} strokeWidth={1.5} aria-hidden />
              </button>
            </Footer>
          </>
        )}
      </div>

      {cvModal && uid ? (
        <CVEntryModal
          existing={cvModal.editing}
          userId={uid}
          onClose={() => setCvModal(null)}
          onSaved={() => { setCvModal(null); setErrors((e) => ({ ...e, experience: undefined })); void loadCv(); }}
          onDelete={async (id) => {
            const c = await getFreshAuthedClient();
            if (c) await c.from('mun_cv_entries').delete().eq('id', id);
            setCvModal(null);
            await loadCv();
          }}
        />
      ) : null}
      {importOpen ? (
        <CvImportPopup
          theme="gavelling"
          existing={(cv ?? []).map((e) => ({ conference_name: e.conference_name, entry_type: e.entry_type, event_date: e.event_date }))}
          onImport={importDrafts}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
    </WizardShell>,
  );
}
