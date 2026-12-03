'use client';

/**
 * Step 1, "Set Up Your Conference Page": the banner, the two colours, the
 * dates (or Dates to be decided), the city and country, and the description.
 * The logo is not here: it is required when the conference is created.
 *
 * The same writes as Settings → Conference (settings/page.tsx): the banner is
 * written the moment it is picked, the rest on Save, each a counted update of
 * `conferences`; the colours go to `theme_draft` and are published with
 * `publish_conference_theme`, like the Customisation card.
 */

import { useRef, useState, type ReactNode } from 'react';
import { Camera, Check, Loader2 } from 'lucide-react';
import { DatePicker } from '@/components/DatePicker';
import RichDescriptionEditor from '@/components/RichDescriptionEditor';
import { CountryPicker } from '@/app/manage/[slug]/settings/countryPicker';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { shrinkImage, MAX_SIDE, ONE_YEAR_CACHE } from '@/lib/shrinkImage';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { useManage } from '@/app/manage/[slug]/layout';
import { GoButton, LT, MarkDisc } from './launchKit';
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
.lt-pg2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}
@media (max-width:900px){.lt-pg2{grid-template-columns:1fr}}
.lt-bnp{height:112px;position:relative;margin-bottom:36px;border-radius:14px}
.lt-bnp .lt-bi{position:absolute;inset:0;border-radius:14px;overflow:hidden;background:linear-gradient(135deg,#1B3828,#2A5A3C)}
.lt-bnp .lt-bi img{width:100%;height:100%;object-fit:cover}
.lt-bnp .lt-lgp{position:absolute;left:14px;bottom:-28px;border-radius:50%;background:#fff;padding:3px;box-shadow:0 6px 16px -6px rgba(28,20,16,.45)}
.lt-bnp .lt-cam{position:absolute;right:8px;top:8px;height:30px;padding:0 11px;border-radius:9px;background:rgba(255,255,255,.94);font:600 12px var(--font-brand),sans-serif;display:flex;gap:6px;align-items:center;border:0;cursor:pointer;color:#1C1410}
.lt-bnp .lt-cam:focus{outline:none}
.lt-bnp .lt-cam:focus-visible{outline:2px solid #B6871F}
.lt-bnp .lt-cam svg{width:14px;height:14px}
.lt-pre{display:flex;gap:6px;margin:-26px 0 14px 90px}
.lt-pre button{width:44px;height:26px;border-radius:7px;overflow:hidden;border:0;padding:0;cursor:pointer;box-shadow:0 0 0 1px rgba(27,56,40,.14)}
.lt-pre button[aria-pressed="true"]{box-shadow:0 0 0 2px #FAF8F3,0 0 0 4px #1C1410}
.lt-pre button:focus{outline:none}
.lt-pre img{width:100%;height:100%;object-fit:cover}
.lt-sws{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}
.lt-sws>span{font-size:12px;color:var(--lt-soft);width:52px;font-weight:600}
.lt-sws button{width:26px;height:26px;border-radius:50%;border:0;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(0,0,0,.1);flex:none}
.lt-sws button[aria-pressed="true"]{box-shadow:0 0 0 2px #FAF8F3,0 0 0 4px #1C1410}
.lt-sws button:focus{outline:none}
.lt-sws button:focus-visible{box-shadow:0 0 0 2px #FAF8F3,0 0 0 4px #B6871F}
.lt-cf2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
.lt-tbd{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px;font-weight:600;margin:0 0 12px}
.lt-tbd small{color:var(--lt-soft);font-weight:500;margin-left:6px}
.lt-sw{width:38px;height:22px;border-radius:99px;border:0;padding:0;background:#D9D1BF;position:relative;cursor:pointer;flex:none;transition:background .2s}
.lt-sw:after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s var(--lt-ease)}
.lt-sw[aria-checked="true"]{background:#1B3828}
.lt-sw[aria-checked="true"]:after{transform:translateX(16px)}
.lt-sw:focus{outline:none}
.lt-sw:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
`;

export function LtSwitch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="lt-sw" onClick={() => onChange(!on)} />;
}

export function PageStep({ data, onDone, renderFooter }: {
  data: LaunchData;
  onDone: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const { refreshConferenceQuiet } = useManage();
  const c = data.conference;
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [banner, setBanner] = useState<string | null>(c.banner_url);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [main, setMain] = useState<string>(c.theme_draft?.main ?? c.theme?.main ?? '#1B3828');
  const [accent, setAccent] = useState<string>(c.theme_draft?.accent ?? c.theme?.accent ?? '#B6871F');
  const [start, setStart] = useState<string>(c.start_date ?? '');
  const [end, setEnd] = useState<string>(c.end_date ?? '');
  const [tbd, setTbd] = useState<boolean>(!!c.dates_tbd);
  const [city, setCity] = useState<string>(c.city ?? '');
  const [country, setCountry] = useState<string>(c.country ?? '');
  const [description, setDescription] = useState<string>(c.description ?? '');
  const [saving, setSaving] = useState(false);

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
      const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.banner });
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

  async function save() {
    if (saving) return;
    if (!tbd && start && end && end < start) { notifyErr('The last day must be on or after the first day.', 'launch-page'); return; }
    setSaving(true);
    try {
      const client = await getFreshAuthedClient();
      if (!client) { notifyErr('Your session has expired, please refresh and sign in again.', 'launch-page'); return; }
      const { data: rows, error } = await client.from('conferences').update({
        description: description || null,
        start_date: tbd ? null : (start || null),
        end_date: tbd ? null : (end || start || null),
        dates_tbd: tbd,
        city: city.trim() || null,
        country: country || null,
      }).eq('id', c.id).select('id');
      if (error || !rows || rows.length !== 1) { notifyErr(friendlyError(error, "Couldn't save your page. Please try again."), 'launch-page'); return; }
      const themeChanged = main !== (c.theme?.main ?? '#1B3828') || accent !== (c.theme?.accent ?? '#B6871F');
      if (themeChanged) {
        const { data: tRows, error: tErr } = await client.from('conferences').update({ theme_draft: { main, accent } }).eq('id', c.id).select('id');
        if (tErr || !tRows || tRows.length !== 1) { notifyErr(friendlyError(tErr, "Your page is saved, but the colours didn't save."), 'launch-page'); return; }
        const { error: pErr } = await client.rpc('publish_conference_theme', { p_conference_id: c.id });
        if (pErr) { notifyErr(friendlyError(pErr, "Your page is saved, but the colours didn't publish."), 'launch-page'); return; }
      }
      await refreshConferenceQuiet();
      notifyOk('Your page is saved', 'launch-page');
      onDone();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="lt-pg2">
        <div>
          <span className="lt-lab">Banner</span>
          <div className="lt-bnp">
            <div className="lt-bi">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {banner && <img src={banner} alt="" />}
            </div>
            <button type="button" className="lt-cam" onClick={() => fileRef.current?.click()} disabled={bannerBusy}>
              {bannerBusy ? <Loader2 className="animate-spin" strokeWidth={1.5} /> : <Camera strokeWidth={1.5} />}
              {bannerBusy ? 'Uploading' : 'Upload a banner'}
            </button>
            <span className="lt-lgp"><MarkDisc src={c.logo_url} label={c.acronym} size={56} /></span>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { void onPickFile(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
          <div className="lt-pre" role="group" aria-label="Ready-made banners">
            {BANNER_PRESETS.map((p, i) => (
              <button key={p} type="button" aria-pressed={banner === p} aria-label={`Banner ${i + 1}`} onClick={() => { if (banner !== p) void writeBanner(p); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p} alt="" />
              </button>
            ))}
          </div>
          <span className="lt-lab">Colours</span>
          <div className="lt-sws" role="group" aria-label="Main colour">
            <span>Main</span>
            {MAIN_COLOURS.map(s => <button key={s.hex} type="button" aria-pressed={main === s.hex} aria-label={s.name} style={{ background: s.hex }} onClick={() => setMain(s.hex)} />)}
          </div>
          <div className="lt-sws" role="group" aria-label="Accent colour">
            <span>Accent</span>
            {ACCENT_COLOURS.map(s => <button key={s.hex} type="button" aria-pressed={accent === s.hex} aria-label={s.name} style={{ background: s.hex }} onClick={() => setAccent(s.hex)} />)}
          </div>
        </div>
        <div>
          {!tbd && (
            <div className="lt-cf2">
              <div>
                <label className="lt-lab" htmlFor="lt-start">First day</label>
                <DatePicker id="lt-start" value={start} onChange={iso => { setStart(iso); if (end && iso && end < iso) setEnd(''); }} placeholder="Pick a day" />
              </div>
              <div>
                <label className="lt-lab" htmlFor="lt-end">Last day</label>
                <DatePicker id="lt-end" value={end} onChange={setEnd} min={start || undefined} placeholder="Pick a day" />
              </div>
            </div>
          )}
          <div className="lt-tbd">
            <span>Dates to be decided<small>Your page says Dates to be decided</small></span>
            <LtSwitch on={tbd} onChange={setTbd} label="Dates to be decided" />
          </div>
          <div className="lt-cf2">
            <div>
              <label className="lt-lab" htmlFor="lt-city">City</label>
              <input id="lt-city" className="lt-input" value={city} onChange={e => setCity(e.target.value)} placeholder="Lisbon" />
            </div>
            <div>
              <label className="lt-lab" htmlFor="lt-country">Country</label>
              <CountryPicker id="lt-country" value={country} onChange={setCountry} />
            </div>
          </div>
          <span className="lt-lab">Description</span>
          <RichDescriptionEditor value={description} onChange={setDescription} maxLength={1500} minHeight={120} aria-label="Description" accent={LT.forest} onAccent={LT.gold} />
        </div>
      </div>
      {renderFooter(
        <GoButton onClick={() => void save()} disabled={saving} aria-disabled={saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Check strokeWidth={1.8} />}Save your page
        </GoButton>,
      )}
    </>
  );
}
