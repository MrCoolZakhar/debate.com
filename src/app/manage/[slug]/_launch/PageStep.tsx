'use client';

/**
 * Step 1, "Set Up Your Conference Page": the description (the hero: a tall
 * white bubble), the logo, the banner, the two colours, the dates (or Dates to
 * be decided) and the city and country.
 *
 * The logo is the same upload Settings → Conference makes (LogoCropModal, then
 * shrinkImage at MAX_SIDE.logo, the 128 px copy through uploadSmallLogoCopy,
 * cacheControl a year and a counted write of conferences.logo_url).
 *
 * The phone beside the step is live: a colour change is posted to it at once
 * and the description a moment after the last keystroke (sendPreviewMessage),
 * both before anything is saved.
 *
 * The same writes as Settings → Conference (settings/page.tsx): the banner is
 * written the moment it is picked, everything else saves by itself a moment
 * after the last change (no Save button, 17 Dec 2026), each a counted update of
 * `conferences`; the colours go to `theme_draft` and are published with
 * `publish_conference_theme`, like the Customisation card. "Next step" waits
 * for a pending save first and stays put when it cannot be saved.
 *
 * Nothing typed is lost: a save still waiting when the tab is hidden is written
 * at once (the same verified write), and when the page is going away (pagehide)
 * the text fields are sent once more with a keepalive request, which the
 * browser finishes after the page is gone. The colours are not part of that
 * last send: they are two calls (the draft, then publish) and the second could
 * not be ordered after the first.
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { DatePicker } from '@/components/DatePicker';
import { hasOwnPicture } from '@/lib/publishReadiness';
import RichDescriptionEditor from '@/components/RichDescriptionEditor';
import { LogoDisc, discLetters } from '@/components/LogoDisc';
import { LogoCropModal } from '@/components/LogoCropModal';
import { descriptionVisibleLength } from '@/lib/richDescription';
import { sendPreviewMessage } from '@/lib/previewFrame';
import { uploadSmallLogoCopy } from '@/lib/conferenceAssets';
import { CountryPicker } from '@/app/manage/[slug]/settings/countryPicker';
import { getFreshAuthedClient, supabaseAuthClient } from '@/lib/supabase-auth';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '@/lib/supabase';
import { shrinkImage, MAX_BYTES, MAX_SIDE, ONE_YEAR_CACHE, TOO_BIG_MESSAGE } from '@/lib/shrinkImage';
import { notifyErr } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { useManage } from '@/app/manage/[slug]/manageContext';
import { LT, NextStepButton, SectionTitle } from './launchKit';
import type { LaunchData } from './launchTypes';

const BANNER_PRESETS = ['/banners/preset-1.jpg', '/banners/preset-2.jpg', '/banners/preset-3.jpg', '/banners/preset-4.jpg', '/banners/preset-5.jpg'];
// The Customisation card's own presets (settings/CustomizationCard.tsx ROWS).
const MAIN_COLOURS = [
  { hex: '#1B3828', name: 'Forest' }, { hex: '#14284B', name: 'Navy' }, { hex: '#4B92DB', name: 'UN blue' },
  { hex: '#6E1B2E', name: 'Burgundy' }, { hex: '#14554F', name: 'Teal' }, { hex: '#4A2145', name: 'Plum' },
];
const ACCENT_COLOURS = [
  { hex: '#B6871F', name: 'Gold' }, { hex: '#C2703D', name: 'Copper' }, { hex: '#8FA5B8', name: 'Silver' },
  { hex: '#2A7D6B', name: 'Jade' }, { hex: '#A63D57', name: 'Rose' },
];

export const PAGE_CSS = `
.lt-pg2{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:14px;align-items:stretch}
@media (max-width:900px){.lt-pg2{grid-template-columns:minmax(0,1fr)}}
.lt-bub{display:flex;flex-direction:column}
.lt-pg2 .lt-when button[id^=lt-]{background:#fff!important}
.lt-look{display:flex;flex-direction:column}.lt-look .lt-bnp{flex:1 1 auto}.lt-look>div:nth-child(2){flex:1;display:flex;flex-direction:column}
.lt-count{font-size:14px;font-weight:700;color:#3A2E24;font-variant-numeric:tabular-nums}
.lt-paper{flex:1;background:#fff;border-radius:14px;padding:6px 14px 8px;box-shadow:0 1px 2px rgba(60,44,20,.12)}
.lt-bub .lt-desc{min-height:190px}
.lt-bub .lt-desc [contenteditable]{min-height:190px!important}
.lt-pg2>div:not(.lt-box){display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:1fr auto;gap:14px;min-width:0}
@media (min-width:901px) and (min-height:861px) and (max-height:960px){.lt-bub .lt-desc,.lt-bub .lt-desc [contenteditable]{min-height:112px!important}.lt-pg2 .lt-bnp{height:auto;min-height:118px}}
.lt-when{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
@media (min-width:1400px){.lt-when{grid-template-columns:repeat(3,minmax(0,1fr)) minmax(0,1.25fr);gap:10px}.lt-when button[id^=lt-]{padding-inline:12px!important;font-size:14px!important;min-height:42px!important;height:42px!important}.lt-when #lt-start svg,.lt-when #lt-end svg{display:none}.lt-when #lt-country{height:auto!important;line-height:1.2!important}}
@media (min-width:1400px) and (max-width:1599px){.lt-when{grid-template-columns:113px 113px minmax(0,1fr) minmax(0,1.7fr)}}
@media (min-width:901px) and (max-height:860px){.lt-pg2 .lt-bnp{height:92px}.lt-bub .lt-desc,.lt-bub .lt-desc [contenteditable]{min-height:84px!important}}
@media (min-width:1101px) and (max-width:1399px) and (max-height:860px){.lt-bub .lt-desc,.lt-bub .lt-desc [contenteditable]{min-height:72px!important}.lt-pg2,.lt-pg2>div:not(.lt-box){gap:10px}.lt-when{gap:6px 10px}.lt-pg2 .lt-box{padding-block:12px}}
.lt-bnp{height:150px;position:relative;margin-bottom:34px;border-radius:14px}
.lt-bnp .lt-bi{position:absolute;inset:0;border-radius:14px;overflow:hidden;background:linear-gradient(135deg,#1B3828,#2A5A3C)}
.lt-bnp .lt-bi img{width:100%;height:100%;object-fit:cover}
.lt-bnp .lt-cam{position:absolute;right:8px;top:8px;height:30px;padding:0 11px;border-radius:9px;background:rgba(255,255,255,.94);font:600 12px var(--font-brand),sans-serif;display:flex;gap:6px;align-items:center;border:0;cursor:pointer;color:#1C1410}
.lt-bnp .lt-cam:focus{outline:none}
.lt-bnp .lt-cam:focus-visible{outline:2px solid #B6871F}
.lt-bnp .lt-cam svg{width:14px;height:14px}
.lt-bnp .lt-lgb{position:absolute;left:14px;bottom:-30px;width:64px;height:64px;border-radius:50%;border:0;padding:0;background:none;cursor:pointer;box-shadow:0 0 0 3px #fff,0 6px 16px -6px rgba(28,20,16,.45)}
.lt-bnp .lt-lgb:focus{outline:none}
.lt-bnp .lt-lgb:focus-visible{box-shadow:0 0 0 3px #fff,0 0 0 5px #B6871F}
.lt-bnp .lt-lgb>i{position:absolute;right:-3px;bottom:-3px;width:24px;height:24px;border-radius:50%;background:#1B3828;color:#EED98A;display:grid;place-items:center;box-shadow:0 0 0 2px #fff}
.lt-bnp .lt-lgb>i svg{width:13px;height:13px}
.lt-bmeta{margin:-24px 0 12px 90px;font-size:15px}.lt-bmeta .lt-link{font-size:15px}
.lt-pre{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin-bottom:16px}
.lt-pre button{height:36px;border-radius:9px;overflow:hidden;border:0;padding:0;cursor:pointer;box-shadow:0 0 0 1px rgba(27,56,40,.14)}
.lt-pre button[aria-pressed="true"]{box-shadow:0 0 0 2px #fff,0 0 0 4px #1C1410}
.lt-pre button:focus{outline:none}
.lt-pre img{width:100%;height:100%;object-fit:cover}
.lt-sws{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
.lt-sws:last-child{margin-bottom:0}
.lt-sws>span{font-size:15px;color:#1C1410;width:58px;font-weight:700}
.lt-sws button{width:32px;height:32px;border-radius:50%;border:0;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1);flex:none}
.lt-sws button[aria-pressed="true"]{box-shadow:0 0 0 2px #fff,0 0 0 4px #1C1410}
.lt-sws button:focus{outline:none}
.lt-sws button:focus-visible{box-shadow:0 0 0 2px #FAF8F3,0 0 0 4px #B6871F}
@media (max-width:699px){.lt-when>div:nth-last-child(-n+2){grid-column:1/-1}.lt-sws{gap:7px}.lt-sws button{width:27px;height:27px}}
.lt-tbd{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:14px;font-weight:600}
.lt-tbd small{color:#3A2E24;font-weight:500;margin-left:6px}
@media (min-width:1101px) and (max-width:1399px){.lt-pre{gap:5px;margin-bottom:10px}.lt-pre button{height:26px;border-radius:7px}.lt-bmeta{margin-bottom:10px}.lt-sws{gap:6px;margin-bottom:8px}.lt-sws>span{width:54px}.lt-sws button{width:27px;height:27px}}
.lt-sw{width:38px;height:22px;border-radius:99px;border:0;padding:0;background:#D9D1BF;position:relative;cursor:pointer;flex:none;transition:background .2s}
.lt-sw:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s var(--lt-ease)}
.lt-sw[aria-checked="true"]{background:#1B3828}
.lt-sw[aria-checked="true"]:after{transform:translateX(16px)}
.lt-sw:focus{outline:none}
.lt-sw:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-sv{font-size:12.5px;font-weight:600;color:var(--lt-soft);display:inline-flex;align-items:center;gap:6px}
.lt-sv svg{width:13px;height:13px}
.lt-pg2 .gvg-country{display:flex;align-items:center;gap:10px;width:100%;min-width:0;min-height:42px;padding:0 12px 0 11px;border:0;border-radius:12px;background:#FAF8F3;box-shadow:0 0 0 1px rgba(27,56,40,.14);font:500 14px var(--font-brand),sans-serif;color:#1C1410;text-align:start;cursor:pointer}
.lt-pg2 .gvg-country:focus{outline:none}
.lt-pg2 .gvg-country:focus-visible,.lt-pg2 .gvg-country[data-open="true"]{box-shadow:0 0 0 2px #1B3828}
.lt-pg2 .gvg-country-name{flex:1;min-width:0;line-height:1.2;overflow-wrap:anywhere}
`;

export function LtSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="lt-sw" onClick={() => onChange(!on)} />;
}

interface Snap { main: string; accent: string; start: string; end: string; tbd: boolean; city: string; country: string; description: string }
const sameSnap = (a: Snap, b: Snap) =>
  a.main === b.main && a.accent === b.accent && a.start === b.start && a.end === b.end && a.tbd === b.tbd
  && a.city === b.city && a.country === b.country && a.description === b.description;

/** The conferences columns that differ between what is stored and what is on screen. */
function changedFields(s: Snap, prev: Snap): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  if (s.description !== prev.description) fields.description = s.description || null;
  if (s.city !== prev.city) fields.city = s.city.trim() || null;
  if (s.country !== prev.country) fields.country = s.country || null;
  if (s.tbd !== prev.tbd || s.start !== prev.start || s.end !== prev.end) {
    fields.dates_tbd = s.tbd;
    fields.start_date = s.tbd ? null : (s.start || null);
    fields.end_date = s.tbd ? null : (s.end || s.start || null);
  }
  return fields;
}

/** Only the words changed: a person typing the description waits a little longer. */
const DESCRIPTION_SAVE_MS = 1800;
const OTHER_SAVE_MS = 900;

export function PageStep({ data, onDone, renderFooter }: {
  data: LaunchData;
  /** Moves to the next step (the dashboard's "Next step"). */
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const { refreshConferenceQuiet } = useManage();
  const c = data.conference;
  const fileRef = useRef<HTMLInputElement | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const [banner, setBanner] = useState<string | null>(c.banner_url);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [logo, setLogo] = useState<string | null>(c.logo_url);
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoCropFile, setLogoCropFile] = useState<File | null>(null);
  const [main, setMain] = useState<string>(c.theme_draft?.main ?? c.theme?.main ?? '#1B3828');
  const [accent, setAccent] = useState<string>(c.theme_draft?.accent ?? c.theme?.accent ?? '#B6871F');
  const [start, setStart] = useState<string>(c.start_date ?? '');
  const [end, setEnd] = useState<string>(c.end_date ?? '');
  const [tbd, setTbd] = useState<boolean>(!!c.dates_tbd);
  const [city, setCity] = useState<string>(c.city ?? '');
  const [country, setCountry] = useState<string>(c.country ?? '');
  const [description, setDescription] = useState<string>(c.description ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const snap: Snap = { main, accent, start, end, tbd, city, country, description };
  const sig = JSON.stringify(snap);
  // What the database holds (as far as this step knows) and what is on screen now.
  const saved = useRef<Snap>(snap);
  const latest = useRef<Snap>(snap);
  const inflight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => { latest.current = snap; });

  async function writeBanner(url: string) {
    const client = await getFreshAuthedClient();
    if (!client) { notifyErr('Your session has expired, please refresh and sign in again.', 'launch-page'); return false; }
    const { data: rows, error } = await client.from('conferences').update({ banner_url: url }).eq('id', c.id).select('id');
    if (error || !rows || rows.length !== 1) { notifyErr(friendlyError(error, "Couldn't save the banner. Please try again."), 'launch-page'); return false; }
    setBanner(url);
    void refreshConferenceQuiet();
    return true;
  }

  async function onPickFile(file: File | undefined) {
    if (!file || bannerBusy) return;
    if (file.size > 5 * 1024 * 1024) { notifyErr('Your banner must be under 5 MB.', 'launch-page'); return; }
    setBannerBusy(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has expired, please refresh and sign in again.', 'launch-page'); return; }
      const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.banner, maxBytes: MAX_BYTES.banner });
      if (shrunk.tooBig) { notifyErr(TOO_BIG_MESSAGE, 'launch-page'); return; }
      const path = `banners/${c.id}-${Date.now()}.${shrunk.ext}`;
      const { error } = await client.storage.from('conference-assets').upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
      if (error) { notifyErr(friendlyError(error, "Couldn't upload the banner. Please try a different image."), 'launch-page'); return; }
      const { data: urlData } = client.storage.from('conference-assets').getPublicUrl(path);
      await writeBanner(urlData.publicUrl);
    } catch (err) {
      notifyErr(friendlyError(err, "Couldn't upload the banner. Please try a different image."), 'launch-page');
    } finally {
      setBannerBusy(false);
    }
  }

  // The same steps as Settings → Conference (handleLogoUpload): shrink to 512 px
  // WebP, upload with a year of cache, make the 128 px copy, then a counted write.
  async function uploadLogo(file: File) {
    if (logoBusy) return;
    setLogoBusy(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has expired, please refresh and sign in again.', 'launch-page'); return; }
      const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.logo, maxBytes: MAX_BYTES.logo });
      if (shrunk.tooBig) { notifyErr(TOO_BIG_MESSAGE, 'launch-page'); return; }
      const path = `logos/${c.id}-${Date.now()}.${shrunk.ext}`;
      const { error } = await client.storage.from('conference-assets').upload(path, shrunk.blob, { contentType: shrunk.contentType, upsert: true, cacheControl: ONE_YEAR_CACHE });
      if (error) { notifyErr(friendlyError(error, "Couldn't upload the logo. Please try a different image."), 'launch-page'); return; }
      await uploadSmallLogoCopy(client, file, path, shrunk.contentType);
      const { data: urlData } = client.storage.from('conference-assets').getPublicUrl(path);
      // The logo shows only once the row write is verified.
      const { data: rows, error: writeError } = await client.from('conferences').update({ logo_url: urlData.publicUrl }).eq('id', c.id).select('id');
      if (writeError || !rows || rows.length !== 1) { notifyErr(friendlyError(writeError, "Couldn't save the logo. Please try again."), 'launch-page'); return; }
      setLogo(urlData.publicUrl);
      void refreshConferenceQuiet();
    } catch (err) {
      notifyErr(friendlyError(err, "Couldn't upload the logo. Please try a different image."), 'launch-page');
    } finally {
      setLogoBusy(false);
    }
  }

  // The phone shows a colour at once and the words a moment after the last key.
  const descTimer = useRef<number | null>(null);
  function pickColour(next: { main?: string; accent?: string }) {
    const m = next.main ?? main;
    const a = next.accent ?? accent;
    if (next.main) setMain(next.main);
    if (next.accent) setAccent(next.accent);
    sendPreviewMessage({ source: 'gv-preview', type: 'theme', theme: { main: m, accent: a } });
  }
  function changeDescription(v: string) {
    setDescription(v);
    if (descTimer.current) window.clearTimeout(descTimer.current);
    descTimer.current = window.setTimeout(() => {
      descTimer.current = null;
      sendPreviewMessage({ source: 'gv-preview', type: 'description', description: v });
    }, 150);
  }
  useEffect(() => () => { if (descTimer.current) window.clearTimeout(descTimer.current); }, []);

  /** Writes whatever differs from the last save. One at a time: a second call
   *  waits for the first, then looks again. Resolves false when it could not save. */
  const persist = useCallback(async (): Promise<boolean> => {
    while (inflight.current) await inflight.current.catch(() => false);
    const s = latest.current;
    const prev = saved.current;
    if (sameSnap(s, prev)) return true;
    if (!s.tbd && s.start && s.end && s.end < s.start) { notifyErr('The last day must be on or after the first day.', 'launch-page'); return false; }
    const run = (async (): Promise<boolean> => {
      setStatus('saving');
      try {
        const client = await getFreshAuthedClient();
        if (!client) { notifyErr('Your session has expired, please refresh and sign in again.', 'launch-page'); return false; }
        const fields = changedFields(s, prev);
        if (Object.keys(fields).length > 0) {
          const { data: rows, error } = await client.from('conferences').update(fields).eq('id', c.id).select('id');
          if (error || !rows || rows.length !== 1) { notifyErr(friendlyError(error, "Couldn't save your page. Please try again."), 'launch-page'); return false; }
        }
        if (s.main !== prev.main || s.accent !== prev.accent) {
          const { data: tRows, error: tErr } = await client.from('conferences').update({ theme_draft: { main: s.main, accent: s.accent } }).eq('id', c.id).select('id');
          if (tErr || !tRows || tRows.length !== 1) { notifyErr(friendlyError(tErr, "The colours didn't save."), 'launch-page'); return false; }
          const { error: pErr } = await client.rpc('publish_conference_theme', { p_conference_id: c.id });
          if (pErr) { notifyErr(friendlyError(pErr, "The colours didn't publish."), 'launch-page'); return false; }
        }
        saved.current = s;
        await refreshConferenceQuiet();
        return true;
      } catch (err) {
        notifyErr(friendlyError(err, "Couldn't save your page. Please try again."), 'launch-page');
        return false;
      }
    })();
    inflight.current = run;
    try {
      const ok = await run;
      setStatus(ok ? (sameSnap(latest.current, saved.current) ? 'saved' : 'saving') : 'idle');
      return ok;
    } finally {
      inflight.current = null;
    }
  }, [c.id, refreshConferenceQuiet]);

  const persistRef = useRef(persist);
  useEffect(() => { persistRef.current = persist; }, [persist]);

  // The access token, kept ready for the keepalive send (a page that is going
  // away cannot wait for the auth SDK).
  const tokenRef = useRef<string | null>(null);
  const readToken = useCallback(() => {
    void supabaseAuthClient.auth.getSession().then(({ data: { session } }) => { tokenRef.current = session?.access_token ?? null; }).catch(() => {});
  }, []);
  useEffect(() => { readToken(); }, [readToken]);

  // Save a moment after the last change (the description waits longer, so a
  // sentence is not written word by word).
  useEffect(() => {
    if (JSON.stringify(saved.current) === sig) return;
    const only = latest.current.description !== saved.current.description
      && sameSnap({ ...latest.current, description: '' }, { ...saved.current, description: '' });
    if (timer.current) window.clearTimeout(timer.current);
    readToken();
    timer.current = window.setTimeout(() => { timer.current = null; void persistRef.current(); }, only ? DESCRIPTION_SAVE_MS : OTHER_SAVE_MS);
    return () => { if (timer.current) { window.clearTimeout(timer.current); timer.current = null; } };
  }, [sig, readToken]);

  // The tab is hidden or the page is going away: write what is waiting. Hidden
  // runs the ordinary verified write; pagehide also sends the text fields with
  // a keepalive request (best effort, like the other unload writes).
  useEffect(() => {
    const flushHidden = () => {
      if (document.visibilityState !== 'hidden') return;
      if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
      if (!sameSnap(latest.current, saved.current)) void persistRef.current();
    };
    const flushGone = () => {
      const s = latest.current;
      const prev = saved.current;
      if (sameSnap(s, prev)) return;
      if (!s.tbd && s.start && s.end && s.end < s.start) return;
      const fields = changedFields(s, prev);
      const token = tokenRef.current;
      const body = JSON.stringify(fields);
      // A keepalive body is capped at 64 KB by browsers.
      if (Object.keys(fields).length === 0 || !token || body.length > 60_000) return;
      try {
        void fetch(`${SUPABASE_URL}/rest/v1/conferences?id=eq.${encodeURIComponent(c.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, Prefer: 'return=minimal' },
          body,
          keepalive: true,
        }).catch(() => { /* the verified save on the next visit is the backstop */ });
      } catch { /* old browser */ }
    };
    document.addEventListener('visibilitychange', flushHidden);
    window.addEventListener('pagehide', flushGone);
    return () => {
      document.removeEventListener('visibilitychange', flushHidden);
      window.removeEventListener('pagehide', flushGone);
    };
  }, [c.id]);

  // Leaving the step (the bar, the browser) saves what is still waiting.
  useEffect(() => () => {
    if (!sameSnap(latest.current, saved.current)) void persistRef.current();
  }, []);

  async function next() {
    if (timer.current) { window.clearTimeout(timer.current); timer.current = null; }
    if (await persistRef.current()) onDone();
  }

  return (
    <>
      <div className="lt-pg2">
        <div>
        <div className="lt-box lt-bub" data-tone="gold">
          <SectionTitle art="scroll" title="Description" id="lt-desc-h">
            <span className="lt-count" aria-hidden>{descriptionVisibleLength(description)} / 1500</span>
          </SectionTitle>
          <div className="lt-paper">
          <RichDescriptionEditor
            value={description} onChange={changeDescription} maxLength={1500} minHeight={190}
            placeholder="Tell delegates what your conference is about" aria-label="Description"
            className="lt-desc" accent={LT.forest} onAccent={LT.gold}
          />
          </div>
        </div>
          <div className="lt-box" data-tone="sky">
          <SectionTitle art="calendar" title="When and Where">
            <span className="lt-tbd">
              <span>Dates to be decided{tbd && <small>Your checkmark needs real dates</small>}</span>
              <LtSwitch on={tbd} onChange={setTbd} label="Dates to be decided" />
            </span>
          </SectionTitle>
          <div className="lt-when">
            {!tbd && (
              <>
                <div>
                  <label className="lt-lab" htmlFor="lt-start">First day</label>
                  <DatePicker id="lt-start" value={start} onChange={iso => { setStart(iso); if (end && iso && end < iso) setEnd(''); }} placeholder="Pick a day" />
                </div>
                <div>
                  <label className="lt-lab" htmlFor="lt-end">Last day</label>
                  <DatePicker id="lt-end" value={end} onChange={setEnd} min={start || undefined} placeholder="Pick a day" />
                </div>
              </>
            )}
            <div>
              <label className="lt-lab" htmlFor="lt-city">City</label>
              <input id="lt-city" className="lt-input" value={city} onChange={e => setCity(e.target.value)} placeholder="Lisbon" />
            </div>
            <div>
              <label className="lt-lab" htmlFor="lt-country">Country</label>
              <CountryPicker id="lt-country" value={country} onChange={setCountry} />
            </div>
          </div>
          </div>
        </div>
        <div className="lt-box lt-look" data-tone="sage">
          <SectionTitle art="palette" title="Your Look" />
          <div>
          <div className="lt-bnp">
            <div className="lt-bi">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {banner && <img src={banner} alt="" />}
            </div>
            <button type="button" className="lt-cam" onClick={() => fileRef.current?.click()} disabled={bannerBusy}>
              {bannerBusy ? <Loader2 className="animate-spin" strokeWidth={1.5} /> : <Camera strokeWidth={1.5} />}
              {bannerBusy ? 'Uploading' : hasOwnPicture(banner) ? 'Change picture' : 'Add your own picture'}
            </button>
            <button type="button" className="lt-lgb" onClick={() => logoFileRef.current?.click()} disabled={logoBusy} aria-label={logo ? 'Change your logo' : 'Upload your logo'}>
              <LogoDisc src={logo} alt={c.acronym ? `${c.acronym} logo` : 'Logo'} size={64} fallbackText={discLetters(c.acronym)} style={{ width: '100%', height: '100%' }} />
              <i>{logoBusy ? <Loader2 className="animate-spin" strokeWidth={1.5} /> : <Camera strokeWidth={1.5} />}</i>
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { void onPickFile(e.target.files?.[0]); e.target.value = ''; }} />
            <input
              ref={logoFileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={e => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                if (f.size > 5 * 1024 * 1024) { notifyErr('Your logo must be under 5 MB.', 'launch-page'); return; }
                setLogoCropFile(f);
              }}
            />
          </div>
          <div className="lt-bmeta">
            <button type="button" className="lt-link" onClick={() => logoFileRef.current?.click()} disabled={logoBusy}>{logo ? 'Change logo' : 'Add your logo'}</button>
          </div>
            <div className="lt-pre" role="group" aria-label="Ready-made banners">
              {BANNER_PRESETS.map((p, i) => (
                <button key={p} type="button" aria-pressed={banner === p} aria-label={`Banner ${i + 1}`} onClick={() => { if (banner !== p) void writeBanner(p); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt="" />
                </button>
              ))}
            </div>
          </div>
          <div>
          <div className="lt-sws" role="group" aria-label="Main colour">
            <span>Main</span>
            {MAIN_COLOURS.map(s => <button key={s.hex} type="button" aria-pressed={main === s.hex} aria-label={s.name} style={{ background: s.hex }} onClick={() => pickColour({ main: s.hex })} />)}
          </div>
          <div className="lt-sws" role="group" aria-label="Accent colour">
            <span>Accent</span>
            {ACCENT_COLOURS.map(s => <button key={s.hex} type="button" aria-pressed={accent === s.hex} aria-label={s.name} style={{ background: s.hex }} onClick={() => pickColour({ accent: s.hex })} />)}
          </div>
          </div>
        </div>
      </div>
      {renderFooter(
        <NextStepButton onClick={() => void next()} />,
        <span className="lt-sv" aria-live="polite">
          {status === 'saving' && <><Loader2 className="animate-spin" strokeWidth={1.5} />Saving</>}
          {!start && !tbd && status !== 'saving' ? 'Add your dates to finish this step' : status === 'saved' && 'All changes saved'}
        </span>,
      )}
      {logoCropFile && (
        <LogoCropModal
          file={logoCropFile}
          onCancel={() => setLogoCropFile(null)}
          onSave={blob => {
            setLogoCropFile(null);
            void uploadLogo(new File([blob], 'logo.png', { type: blob.type || 'image/png' }));
          }}
        />
      )}
    </>
  );
}
