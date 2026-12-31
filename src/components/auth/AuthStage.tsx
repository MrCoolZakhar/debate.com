'use client';

// ── The picture side of "Log in or sign up" (Peter, 29 Dec 2026) ─────────────
//
// Replaces the wall of tilted cards. What stands on the left follows what the
// person is doing, and it comes OUT of the card. Round the person float real
// Gavelling screens, tilted, showing what they can do here (never loose icons;
// made by scripts/auth-previews.py into public/auth/preview/):
//
//   first screens    one of three per opening, also from MUNillion (Peter: show
//                    people what Gavelling does, no scene of its own):
//                      chairing      three committee medals, the laptop, the phone
//                      a delegate    the phone and "You are Spain"
//                      organising    how many conferences there are, on the wall
//   applying         the conference itself: its photo and its logo on the seam, nothing
//                    else (they have already picked their countries)
//   organising       the organiser with the laptop; also beside the questions
//   the details      a lanyard badge that fills in as they type. Only here: a
//                    badge belongs to a real person. Press it to add a photo.
//   the code         the sealed envelope
//
// Two layers, because the form has its own white background: `AuthStage` sits
// under the form, `AuthFloats` over it (never clickable). Phones get the same
// scene as a band above the sheet; `--hero` is its height and shrinks to nothing
// when the keyboard opens. The crisis pop-up keeps CrisisAuthSide.

import { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { CircleFlag } from '@/components/CircleFlag';
import { supabase } from '@/lib/supabase';
import { getCountryByName } from '@/lib/countries';
import { formatConferenceDates } from '@/lib/conferenceDates';
import { conferenceFullNameLabel, conferenceLabels } from '@/lib/conferenceLabels';
import { conferenceImageSrc } from '@/lib/listingImage';
import { FOCUS } from './authModalKit';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ── What the pop-up is for ───────────────────────────────────────────────────

/** The conference someone is applying to. The apply form passes what it has;
 *  the rest is read once by the slug in `next`. */
export interface AuthConference {
  slug: string;
  full_name?: string | null;
  acronym?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  city?: string | null;
  country?: string | null;
  format?: string | null;
  logo_url?: string | null;
  banner_url?: string | null;
  listed_by?: string | null;
}

export type SceneName = 'chair' | 'organiser' | 'conference' | 'badge' | 'envelope';

export interface BadgeState { name: string; country: string; photo: string | null }

/** `/conferences/<slug>/apply…` gives the slug; the wizard and the lists do not. */
export function applySlug(next: string | undefined, here: string): string | null {
  const m = /^\/conferences\/([^/?#]+)(?:\/([^/?#]+))?/.exec(next ?? here);
  if (!m || ['new', 'explore', 'map'].includes(m[1])) return null;
  return m[2] === 'apply' ? decodeURIComponent(m[1]) : null;
}

export function useAuthConference(slug: string | null, given: AuthConference | undefined): AuthConference | null {
  const [row, setRow] = useState<AuthConference | null>(given ?? null);
  useEffect(() => {
    if (!slug) return;
    let gone = false;
    void supabase
      .from('conferences')
      .select('slug, full_name, acronym, start_date, end_date, city, country, format, logo_url, banner_url, listed_by')
      .eq('slug', slug).maybeSingle()
      // A failed read keeps what the apply form passed, or the chair.
      .then(({ data, error }) => { if (!gone && !error && data) setRow(data as AuthConference); });
    return () => { gone = true; };
  }, [slug]);
  return row;
}

export function conferenceTitle(c: AuthConference): string {
  return conferenceLabels(c).primary || conferenceFullNameLabel(c);
}

/** "Riga, Latvia, 14 to 18 March 2027", with the flag in front. */
export function ConferenceLine({ conf }: { conf: AuthConference }) {
  const code = conf.country ? getCountryByName(conf.country)?.code : undefined;
  const online = conf.format === 'online';
  const place = online ? 'Online' : [conf.city, conf.country].filter(Boolean).join(', ');
  const dates = formatConferenceDates(conf.start_date, conf.end_date, { months: MONTHS, fallback: '' }).replace(/\s*[–-]\s*/g, ' to ');
  const text = [place, dates].filter(Boolean).join(', ');
  if (!text) return null;
  return (
    <p className="gv-new-conf">
      {code && !online && <CircleFlag code={code} size={22} decorative />}
      <span>{text}</span>
    </p>
  );
}

// ── The scenes ───────────────────────────────────────────────────────────────

type Set = { bg: string; who: 'chair' | 'organiser'; name: string; pieces: string[] };
const SETS: Set[] = [
  { bg: '#EED98A', who: 'chair', name: 'chairing', pieces: ['m-un', 'm-crisis', 'm-court', 'laptop', 'handset'] },
  { bg: '#C3D3BD', who: 'chair', name: 'delegate', pieces: ['phone', 'spain'] },
  { bg: '#F0CDB6', who: 'organiser', name: 'organising', pieces: ['graph', 'coming'] },
];

function sceneOf(scene: SceneName, set: number): Set {
  switch (scene) {
    case 'organiser': return SETS[2];
    case 'badge': return { bg: '#EED98A', who: 'chair', name: 'badge', pieces: ['awards'] };
    case 'envelope': return { bg: '#EED98A', who: 'chair', name: 'envelope', pieces: [] };
    case 'conference': return { bg: '#E9DFC9', who: 'chair', name: 'conference', pieces: [] };
    default: return SETS[set % SETS.length];
  }
}

interface Counts { conferences: number; countries: number }
let countsOnce: Promise<Counts | null> | null = null;

/** How many conferences are on Gavelling: the site's one count, read once per visit and only for the organiser. */
function useSiteCounts(on: boolean): Counts | null {
  const [counts, setCounts] = useState<Counts | null>(null);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    countsOnce ??= fetch('/api/site-counts').then((r) => (r.ok ? r.json() as Promise<Counts | null> : null)).catch(() => null);
    void countsOnce.then((c) => { if (!c) countsOnce = null; if (!gone && c?.conferences) setCounts(c); });
    return () => { gone = true; };
  }, [on]);
  return on ? counts : null;
}

/** One of the three sets per opening. */
export function useSceneSet(): number {
  const [n] = useState(() => Math.floor(Math.random() * SETS.length));
  return n;
}

export function AuthStage({ scene, set, conf, badge, onPhoto }: {
  scene: SceneName; set: number; conf: AuthConference | null; badge: BadgeState; onPhoto: (f: File) => void;
}) {
  const { bg, who } = sceneOf(scene, set);
  const person = scene === 'chair' || scene === 'organiser';
  const banner = conf ? conferenceImageSrc(conf, 'banner', conf.banner_url) : null;
  const counts = useSiteCounts(person && who === 'organiser');
  return (
    <div className={`gv-stage gv-scene-${scene}`} style={{ '--stage': bg } as React.CSSProperties}>
      <div className="gv-stage-bg">
        {scene === 'conference' && banner && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={banner} alt="" className="gv-stage-photo" />
        )}
      </div>
      {counts && (
        <p className="gv-stage-count"><b>{counts.conferences.toLocaleString('en')}</b><span>conferences in {counts.countries} countries</span></p>
      )}
      {(person || (scene === 'conference' && !banner)) && (
        <div className={`gv-stage-cut gv-cut-${who}`}>
          {who === 'organiser'
            ? <Cut src="/landing/organiser-laptop.webp" cls="gv-stage-org" alt="An organiser holding a laptop" />
            : <Cut src="/landing/chair-gavel.webp" cls="gv-stage-chair" alt="A chair raising a gavel" />}
        </div>
      )}
      {scene === 'envelope' && <Cut src="/auth/preview/envelope.webp" cls="gv-stage-env" alt="A sealed envelope" />}
      {scene === 'badge' && <Badge badge={badge} onPhoto={onPhoto} />}
    </div>
  );
}

function Cut({ src, cls, alt }: { src: string; cls: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={cls} decoding="async" />;
}

/** The floating screens and the conference logo: above the form, so they can cross its edge. */
export function AuthFloats({ scene, set, conf }: { scene: SceneName; set: number; conf: AuthConference | null }) {
  const { pieces, name } = sceneOf(scene, set);
  const logo = scene === 'conference' && conf ? conferenceImageSrc(conf, 'logo', conf.logo_url) : null;
  return (
    <div className={`gv-floats gv-floats-${name}`} aria-hidden>
      {pieces.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p} src={`/auth/preview/${p}.webp`} alt="" className={`gv-float gv-pv-${p}`} decoding="async" />
      ))}
      {logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <span className="gv-seam"><img src={logo} alt="" /></span>
      )}
    </div>
  );
}

// ── The badge ────────────────────────────────────────────────────────────────

function Badge({ badge, onPhoto }: { badge: BadgeState; onPhoto: (f: File) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const code = badge.country ? getCountryByName(badge.country)?.code : undefined;
  const letters = badge.name.trim().split(/\s+/).filter(Boolean);
  const initials = letters.length ? (letters[0][0] + (letters.length > 1 ? letters[letters.length - 1][0] : '')).toUpperCase() : '';
  return (
    <>
      <svg aria-hidden className="gv-strap" viewBox="0 0 200 220" preserveAspectRatio="none">
        <path d="M8 0H42L109 206H89Z" fill="#8E2A3C" /><path d="M158 0H192L111 206H91Z" fill="#A8374B" />
      </svg>
      <button type="button" className={`gv-badge ${FOCUS}`} onClick={() => file.current?.click()}
        aria-label={badge.photo ? 'Change your profile picture' : 'Add a profile picture'}>
        <span className="gv-badge-clip" aria-hidden />
        <span className="gv-badge-top" aria-hidden><i /></span>
        <span className="gv-badge-face">
          {badge.photo
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={badge.photo} alt="" referrerPolicy="no-referrer" />
            : initials ? <b>{initials}</b> : null}
          <span className={`gv-badge-cam${badge.photo || initials ? '' : ' gv-badge-cam-mid'}`}><Camera strokeWidth={2.1} aria-hidden /></span>
        </span>
        <span className={`gv-badge-name${badge.name.trim() ? '' : ' gv-badge-empty'}${badge.name.trim().length > 20 ? ' gv-badge-long' : ''}`}>{badge.name.trim() || 'Your name'}</span>
        <span className="gv-badge-land">{code && <CircleFlag code={code} size={24} decorative />}{badge.country || 'Your country'}</span>
        <span className="gv-badge-add">{badge.photo ? 'Change picture' : 'Add a picture'}</span>
      </button>
      <input ref={file} type="file" accept="image/*" hidden tabIndex={-1} aria-hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPhoto(f); }} />
    </>
  );
}

// ── Styles, on top of KIT_CSS and only under .gv-new ─────────────────────────

const INK = '#1C1410';
const SOFT = '#5F5449';
const EDGE = '#CFC4B0';

export const STAGE_CSS = `
.gv-auth-backdrop.gv-new-back{background:rgba(28,20,14,0.62)}
.gv-new{color:${INK};--hero:0px;--out:clamp(0px,calc((100dvh - 640px)*0.42),64px)}
.gv-auth-panel.gv-new{overflow:visible;border-radius:28px;box-shadow:0 30px 70px -18px rgba(20,14,8,0.6)}
.gv-stage,.gv-floats{display:none}
.gv-new .gv-auth-main{position:relative;z-index:1;background:#FFFFFF;border-radius:28px;overflow:hidden;flex:1 1 auto;min-width:0}
.gv-new .gv-auth-head{position:relative;z-index:2;padding:14px 14px 0;min-height:44px}
.gv-new .gv-auth-icon{width:44px;height:44px;background:#F3ECDD;color:${INK}}
.gv-new .gv-auth-icon:hover{background:#E9DFC9}
.gv-new .gv-auth-body{padding:0 32px 32px;scrollbar-width:thin}
.gv-auth-col{display:flex;flex-direction:column;gap:16px}
.gv-new .gv-auth-screen{gap:14px}
.gv-new-logo{display:block;width:168px;height:42px;object-fit:contain;object-position:left center}
.gv-new .gv-auth-big,.gv-new .gv-auth-qtitle{margin:0;text-align:left;font-size:34px;line-height:1.1;font-weight:800;letter-spacing:-0.03em;color:${INK};text-wrap:balance;overflow-wrap:anywhere}
.gv-new .gv-auth-big.gv-long{font-size:28px}
.gv-new .gv-auth-intro,.gv-new .gv-auth-sub,.gv-new .gv-auth-lead{display:block;margin:0!important;text-align:left;font-size:16px;line-height:1.45;color:${SOFT}}
.gv-new .gv-auth-lead strong{color:${INK};overflow-wrap:anywhere}
.gv-new-top{display:flex;flex-direction:column;gap:8px}
.gv-new-conf{display:flex;align-items:center;gap:9px;margin:0;font-size:16px;line-height:1.4;color:${SOFT}}
.gv-new .gv-notice{margin:0;background:#F4ECD9;color:${INK};font-size:15px;border-radius:14px}
.gv-new .gv-hint{font-size:13.5px;color:${SOFT}}
.gv-new .gv-auth-terms{margin:0;text-align:left;font-size:13px;line-height:1.45;color:${SOFT}}
.gv-new .gv-or{margin:0;gap:12px}
.gv-new .gv-or span{background:#E3DACA}
.gv-new .gv-or em{font-size:14px;color:${SOFT}}
/* Labels stand above the boxes. */
.gv-new .gv-fl{display:flex;flex-direction:column-reverse;gap:6px}
.gv-new .gv-fl label,.gv-new .gv-fl input:focus+label,.gv-new .gv-fl input:not(:placeholder-shown)+label{position:static;transform:none;max-width:none;font-size:14px;line-height:1.3;font-weight:600;color:${INK}}
.gv-new .gv-static-label{margin:0 0 6px;font-size:14px;line-height:1.3;font-weight:600;color:${INK}}
.gv-new .gv-fl input,.gv-new .gv-dp>div>button,.gv-new .gv-static input{height:52px!important;padding:0 14px!important;border:1.5px solid ${EDGE}!important;border-radius:14px!important;color:${INK}}
.gv-new .gv-fl-right input{padding-right:48px!important}
/* The country field keeps room for its flag. */
.gv-new .gv-static input{padding:0 14px 0 46px!important}
.gv-new .gv-fl input:focus,.gv-new .gv-static input:focus{border-color:${INK}!important;box-shadow:inset 0 0 0 1px ${INK}}
.gv-new .gv-fl-bad input{border-color:#C13515!important}
.gv-new .gv-fl-eye{top:auto;bottom:9px;transform:none}
.gv-new .gv-green{height:56px;border-radius:16px;font-size:17px}
.gv-new .gv-social{width:100%;height:56px;gap:12px;border:1.5px solid ${INK}!important;border-radius:16px;font-family:var(--font-brand),sans-serif;font-size:17px!important;font-weight:700!important;color:${INK}}
.gv-new .gv-social-label{display:inline}
.gv-new .gv-chip{border-radius:14px;background:#F7F1E4;border-color:#E7DCC6}
.gv-new .gv-opt{border:1.5px solid ${EDGE};border-radius:20px;padding:12px 16px 12px 12px;gap:16px}
.gv-new .gv-opt-on{border-color:#1B3828;box-shadow:inset 0 0 0 1px #1B3828;background:#F6EFDC}
.gv-new .gv-opt-title{font-size:18px;font-weight:800}
.gv-new .gv-opt-sub{font-size:14px;color:${SOFT}}
/* ── The scene, shared ── */
.gv-stage-bg{position:absolute;inset:0;background:var(--stage);overflow:hidden}
.gv-stage-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.gv-float{position:absolute;display:block;height:auto;max-width:none;filter:drop-shadow(0 16px 16px rgba(50,32,10,0.34));animation:gvBob 5.5s ease-in-out infinite}
.gv-float:nth-child(2){animation-duration:6.6s;animation-delay:-2s}
.gv-float:nth-child(3){animation-duration:7.4s;animation-delay:-4s}
@keyframes gvBob{0%,100%{translate:0 0}50%{translate:0 -7px}}
.gv-seam{position:absolute;display:grid;place-items:center;border-radius:50%;background:#FFFFFF;box-shadow:0 10px 24px -8px rgba(28,20,16,0.5)}
.gv-seam img{width:84%;height:84%;object-fit:contain;border-radius:50%}
.gv-badge{position:absolute;display:flex;flex-direction:column;align-items:center;padding:0 0 20px;border:0;border-radius:22px;background:#FFFFFF;color:${INK};font-family:var(--font-brand),sans-serif;cursor:pointer;box-shadow:0 22px 40px -14px rgba(70,48,10,0.5),0 2px 4px rgba(70,48,10,0.2);transition:transform 180ms ease}
.gv-badge:hover{transform:translateY(-3px)}
.gv-badge:active{transform:scale(0.985)}
.gv-badge-clip{position:absolute;left:50%;top:-27px;width:24px;height:38px;margin-left:-12px;border-radius:6px;background:linear-gradient(90deg,#8F6718,#E7BF5E 45%,#9C731E)}
.gv-badge-top{width:100%;height:84px;border-radius:22px 22px 0 0;background:#8E2A3C;display:flex;justify-content:center;padding-top:14px;box-sizing:border-box}
.gv-badge-top i{width:54px;height:11px;border-radius:6px;background:#5E1523}
.gv-badge-face{position:relative;width:126px;height:126px;margin-top:-46px;border-radius:50%;border:5px solid #FFFFFF;box-sizing:border-box;background:#1B3828;color:#EED98A;display:grid;place-items:center}
.gv-badge-face img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block}
.gv-badge-face b{font-size:42px;font-weight:800;letter-spacing:-0.02em}
.gv-badge-cam{position:absolute;right:-6px;bottom:-2px;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:#EED98A;color:${INK};border:4px solid #FFFFFF;box-sizing:border-box}
.gv-badge-cam svg{width:19px;height:19px}
.gv-badge-cam-mid{position:static;width:auto;height:auto;border:0;background:none;color:#EED98A}
.gv-badge-cam-mid svg{width:46px;height:46px}
.gv-badge-name{margin:12px 16px 0;max-width:calc(100% - 32px);font-size:26px;line-height:1.12;font-weight:800;letter-spacing:-0.02em;text-align:center;overflow-wrap:anywhere}
.gv-badge-name.gv-badge-long{font-size:20px}
.gv-badge-empty{color:${SOFT}}
.gv-badge-land{display:flex;align-items:center;gap:8px;margin:8px 16px 0;font-size:16px;font-weight:600;color:${SOFT};text-align:center}
.gv-badge-add{margin-top:12px;font-size:14.5px;font-weight:700;color:#1B3828;text-decoration:underline;text-underline-offset:3px}

/* ── Computer and tablet: the scene left, the form right ── */
@media (min-width:744px){
  .gv-new-back{padding:calc(24px + var(--out,0px)) 24px 24px}
  .gv-auth-panel.gv-new{max-height:calc(100dvh - 48px - var(--out,0px))}
}
@media (min-width:744px){
  .gv-new-back{padding-left:56px;padding-right:56px}
  .gv-auth-panel.gv-new.gv-split{max-width:940px;min-height:min(600px,calc(100dvh - 48px - var(--out)));border-radius:28px;flex-direction:row}
  .gv-auth-panel.gv-new.gv-split.gv-picks{max-width:1080px}
  .gv-new .gv-stage{display:block;position:relative;flex:0 0 400px}
  .gv-new .gv-stage-bg{border-radius:28px 0 0 28px}
  .gv-new .gv-auth-main{border-radius:0 28px 28px 0}
  .gv-new.gv-picks .gv-auth-main{border-radius:28px}
  .gv-auth-panel.gv-new.gv-split.gv-picks{min-height:min(700px,calc(100dvh - 48px - var(--out)))}
  .gv-new.gv-picks .gv-stage,.gv-new.gv-picks .gv-floats{display:none}
  .gv-new .gv-auth-body{padding:2px 48px 34px}
  .gv-new.gv-seamed .gv-auth-body{padding-left:74px}
  .gv-new .gv-floats{display:block;position:absolute;z-index:2;left:0;top:0;bottom:0;width:400px;pointer-events:none}
  .gv-stage-cut{position:absolute;left:0;bottom:0;width:400px;height:calc(100% + var(--out));overflow:hidden;border-radius:0 0 0 28px}
  .gv-stage-chair{position:absolute;left:6px;bottom:0;width:382px;height:auto;max-width:none}
  .gv-stage-chair,.gv-stage-org{transform-origin:50% 100%}
  .gv-stage-org{position:absolute;left:26px;bottom:-162px;width:372px;height:auto;max-width:none}
  .gv-stage-env{position:absolute;left:20px;top:50%;width:372px;max-width:none;translate:0 -54%;rotate:-5deg;filter:drop-shadow(0 26px 24px rgba(60,40,10,0.32))}
  .gv-pv-m-un{left:-40px;bottom:262px;width:132px}
  .gv-pv-m-crisis{right:-38px;bottom:420px;width:114px}
  .gv-pv-m-court{right:-4px;bottom:296px;width:100px}
  .gv-pv-laptop{left:-54px;bottom:12px;width:276px}
  .gv-pv-handset{right:-38px;bottom:14px;width:132px}
  .gv-pv-phone{left:-52px;bottom:26px;width:168px}
  .gv-stage-count{position:absolute;left:30px;right:16px;top:26px;margin:0;color:#4A1F12;font-weight:700;font-size:19px;line-height:1.25}
  .gv-stage-count b{display:block;font-size:112px;line-height:0.86;font-weight:800;letter-spacing:-0.065em;margin:0 0 20px -6px;font-variant-numeric:lining-nums}
  .gv-pv-spain{right:-40px;bottom:36px;width:166px}
  .gv-pv-graph{left:-52px;bottom:34px;width:172px}
  .gv-pv-coming{right:-40px;bottom:20px;width:172px}
  .gv-pv-awards{left:-44px;bottom:10px;width:270px}
  .gv-seam{left:342px;top:28px;width:116px;height:116px}
  .gv-strap{position:absolute;left:100px;top:calc(-1*var(--out));width:200px;height:calc(50% - 190px + var(--out));min-height:60px;display:block}
  .gv-badge{left:56px;top:calc(50% - 176px);width:288px}
}
/* An iPad held upright: the same picture, a quarter smaller. */
@media (min-width:744px) and (max-width:859px){
  .gv-new-back{padding-left:44px;padding-right:20px}
  .gv-new:not(.gv-picks) .gv-stage,.gv-new .gv-floats{zoom:0.75}
  .gv-new .gv-auth-main{display:flex;flex-direction:column;flex:1 1 auto}
  .gv-new .gv-auth-body{flex:1 1 auto;padding:2px 28px 28px}
  .gv-new.gv-seamed .gv-auth-body{padding-left:52px}
  .gv-new .gv-auth-big,.gv-new .gv-auth-qtitle{font-size:30px}
}

/* ── Phone: the scene is a band, the form a sheet over its lower edge ── */
@media (max-width:743px){
  .gv-auth-panel.gv-new{overflow:hidden;border-radius:0;background:var(--stage-bg,#EED98A);--hero:clamp(0px,calc(var(--gv-vvh,100dvh) - 474px),370px)}
  .gv-auth-panel.gv-new.gv-seamed{--hero:clamp(0px,calc(var(--gv-vvh,100dvh) - 566px),340px)}
  /* The details: the badge always shows, so the sheet scrolls as one page when it must. */
  .gv-auth-panel.gv-new[data-step="signup"],.gv-auth-panel.gv-new[data-step="finish"]{--hero:clamp(178px,calc(100dvh - 636px),230px);overflow-y:auto;scrollbar-width:none}
  .gv-auth-panel.gv-new[data-step="signup"] .gv-auth-main,.gv-auth-panel.gv-new[data-step="finish"] .gv-auth-main{flex:1 0 auto;max-height:none;overflow:visible}
  .gv-auth-panel.gv-new[data-step="signup"] .gv-auth-body,.gv-auth-panel.gv-new[data-step="finish"] .gv-auth-body{overflow:visible;max-height:none;flex:1 0 auto}
  .gv-auth-panel.gv-new[data-step="questions"]{--hero:0px}
  .gv-new .gv-stage{display:block;position:relative;flex:0 0 var(--hero);height:var(--hero)}
  .gv-new .gv-stage-bg{bottom:-40px}
  .gv-new .gv-floats{display:block;position:absolute;z-index:0;left:0;right:0;top:0;height:var(--hero);pointer-events:none}
  /* The sheet covers the feet of the floating screens, so no shadow ends in a straight cut. */
  .gv-new .gv-floats-conference{z-index:2}
  .gv-auth-panel.gv-new .gv-auth-main{margin-top:calc(-1*min(28px,var(--hero)))!important;border-radius:28px 28px 0 0!important;box-shadow:none!important}
  .gv-new .gv-auth-main{position:static;z-index:1}
  .gv-auth-panel.gv-new .gv-auth-main::before{content:none!important}
  .gv-auth-panel.gv-new[data-step="questions"] .gv-auth-main{border-radius:0!important}
  .gv-new .gv-stage-cut{position:absolute;inset:0 0 -28px;overflow:hidden}
  .gv-stage-chair{position:absolute;left:50%;top:14px;height:calc(var(--hero)*1.56);width:auto;max-width:none;translate:-50% 0}
  .gv-stage-org{position:absolute;left:66%;top:calc(var(--hero)*0.17);height:calc(var(--hero)*1.32);width:auto;max-width:none;translate:-50% 0}
  .gv-stage-env{position:absolute;left:50%;top:50%;width:calc(var(--hero)*0.86);translate:-50% -52%;rotate:-5deg}
  .gv-pv-awards{display:none}
  .gv-pv-laptop{left:-4%;bottom:26px;width:calc(var(--hero)*0.58)}
  .gv-pv-m-un{left:4%;bottom:46%;width:calc(var(--hero)*0.25)}
  .gv-pv-m-crisis{right:17%;top:3%;width:calc(var(--hero)*0.21)}
  .gv-pv-m-court{right:3%;top:24%;width:calc(var(--hero)*0.19)}
  .gv-pv-handset{right:4%;bottom:-22px;width:calc(var(--hero)*0.27)}
  .gv-stage-count{position:absolute;left:22px;top:calc(18px + env(safe-area-inset-top));margin:0;width:118px;color:#4A1F12;font-weight:700;font-size:15px;line-height:1.25}
  .gv-stage-count b{display:block;font-size:64px;line-height:0.9;font-weight:800;letter-spacing:-0.06em;margin:0 0 11px -3px}
  .gv-pv-phone{left:3%;bottom:-22px;width:calc(var(--hero)*0.31)}
  .gv-pv-spain{right:3%;bottom:34px;width:calc(var(--hero)*0.31)}
  .gv-pv-graph{left:3%;bottom:34px;width:calc(var(--hero)*0.35)}
  .gv-pv-coming{right:3%;bottom:34px;width:calc(var(--hero)*0.35)}
  .gv-seam{left:20px;top:calc(var(--hero) - 94px);width:100px;height:100px}
  /* A phone has room for a badge lying down: the face left, the name right. */
  .gv-new .gv-strap{position:absolute;left:50%;top:0;width:96px;height:36px;margin-left:-48px;display:block}
  .gv-badge{left:50%;top:32px;width:min(286px,calc(100% - 132px));translate:-50% 0;display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:12px;align-content:start;justify-items:start;padding:0 14px 12px;border-radius:18px}
  .gv-badge-clip{top:-14px;height:24px;width:20px;margin-left:-10px}
  .gv-badge-top{grid-column:1/-1;justify-self:stretch;width:auto;margin:0 -14px;height:26px;border-radius:18px 18px 0 0;padding-top:9px}
  .gv-badge-top i{height:7px;width:44px}
  .gv-badge-face{grid-row:2/4;width:78px;height:78px;margin-top:-8px;border-width:4px}
  .gv-badge-face b{font-size:27px}
  .gv-badge-cam{width:32px;height:32px;border-width:3px}.gv-badge-cam svg{width:15px;height:15px}
  .gv-badge-cam-mid{width:auto;height:auto;border:0}.gv-badge-cam-mid svg{width:32px;height:32px}
  .gv-badge-name{align-self:end;margin:8px 0 0;max-width:100%;font-size:19px;text-align:left}
  .gv-badge-name.gv-badge-long{font-size:15px}
  .gv-badge-land{align-self:start;margin:4px 0 0;font-size:14.5px;text-align:left}
  .gv-badge-add{display:none}
  /* Back and close stand on the picture, and never on the words when the band is gone. */
  .gv-auth-panel.gv-new .gv-auth-head,.gv-auth-panel.gv-new[data-hero="1"][data-step="email"] .gv-auth-head{position:absolute;z-index:3;display:flex;justify-content:space-between;left:0;right:0;top:0;padding:calc(12px + env(safe-area-inset-top)) 14px 0;min-height:0;pointer-events:none}
  .gv-auth-panel.gv-new .gv-auth-head button{pointer-events:auto}
  .gv-auth-panel.gv-new[data-hero="1"][data-step="email"] .gv-auth-icon,.gv-new .gv-auth-icon{background:#FFFDF8;color:${INK};-webkit-backdrop-filter:none;backdrop-filter:none}
  .gv-auth-panel.gv-new .gv-auth-body,.gv-auth-panel.gv-new[data-hero="1"][data-step="email"] .gv-auth-body{padding:max(24px,calc(70px - var(--hero))) calc(22px + env(safe-area-inset-right)) calc(22px + env(safe-area-inset-bottom)) calc(22px + env(safe-area-inset-left))}
  .gv-auth-panel.gv-new.gv-seamed .gv-auth-body,.gv-auth-panel.gv-new.gv-seamed[data-hero="1"][data-step="email"] .gv-auth-body{padding-top:max(46px,calc(70px - var(--hero)))}
  .gv-new.gv-seamed .gv-floats{opacity:clamp(0,calc((var(--hero) - 90px)/1px),1)}
  .gv-new-logo{display:none}
  .gv-new .gv-auth-big,.gv-new .gv-auth-qtitle{font-size:30px}
  .gv-new .gv-auth-big.gv-long{font-size:26px}
  .gv-auth-col{min-height:100%}
  .gv-new .gv-auth-body>.gv-auth-col>form{min-height:0}
  .gv-auth-panel.gv-new[data-step="email"] .gv-or{margin-top:0}
  .gv-new .gv-fl input,.gv-new .gv-dp>div>button,.gv-new .gv-static input{height:52px!important}
  .gv-auth-panel.gv-new[data-cta="sticky"] .gv-auth-body .gv-green{position:static;margin-top:0;box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 2px 4px rgba(16,34,24,0.35)}
  .gv-auth-panel.gv-new[data-step="questions"] .gv-auth-body .gv-green{position:sticky;margin-top:auto;box-shadow:0 0 0 10px #FFFFFF}
  .gv-auth-panel.gv-new[data-step="questions"] .gv-auth-col>.gv-auth-screen{flex:1}
}
@media (max-width:743px) and (max-height:740px){.gv-pv-m-un,.gv-pv-m-crisis,.gv-pv-m-court,.gv-pv-graph{display:none}.gv-stage-count{top:16px;font-size:14px}.gv-stage-count b{font-size:50px;margin-bottom:8px}}
@media (max-width:743px) and (max-height:600px){.gv-new .gv-stage,.gv-new .gv-floats{display:none}.gv-auth-panel.gv-new{--hero:0px!important}}
@media (prefers-reduced-motion:reduce){.gv-float{animation:none}.gv-badge{transition:none}}
`;
