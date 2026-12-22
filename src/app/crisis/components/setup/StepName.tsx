'use client';
// Gavelling Crisis, set-up step 1: the crisis picture, name and the in-world date and time, in one centred column on a soft
// backdrop card. The name and date are saved when you leave the step (Continue, Back, a click on the stepper, or "Save and
// finish later"), through patchCrisis. The picture saves the moment it is picked: it is shrunk (shrinkImage), stored in the
// crisis-media bucket under this crisis and kept in the crisis settings as `pictureUrl` (the conference logo shows until then).

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { DatePicker } from '@/components/DatePicker';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, patchCrisis, patchSettings } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { MAX_BYTES, MAX_SIDE, ONE_YEAR_CACHE, TOO_BIG_MESSAGE, shrinkImage } from '@/lib/shrinkImage';
import { Avatar, CK, FieldLabel, fieldStyle } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import type { SaveRegistrar } from './SetupFlow';

const NAME_MAX = 120;
const KEY = 'crisis-setup';
const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PICTURE_MAX_BYTES = 20 * 1024 * 1024;

export default function StepName({ registerSave }: { registerSave: SaveRegistrar }) {
  const { ref, core, conference, reloadCore } = useCrisis();
  const crisis = core.crisis;
  const savedAt = (crisis.scenario_at ?? '').slice(0, 16);
  const savedPicture = typeof (crisis.settings as { pictureUrl?: unknown } | null)?.pictureUrl === 'string'
    ? ((crisis.settings as { pictureUrl: string }).pictureUrl)
    : null;
  const [name, setName] = useState(crisis.name);
  const [at, setAt] = useState(savedAt);
  const [hint, setHint] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const save = useCallback(async (): Promise<boolean> => {
    const n = name.trim();
    if (!n) { setHint('Give your crisis a name.'); return false; }
    if (!at) { setHint('Pick the day and time your story starts.'); return false; }
    const patch: { name?: string; scenario_at?: string } = {};
    if (n !== crisis.name) patch.name = n;
    if (at !== savedAt) patch.scenario_at = at;
    if (Object.keys(patch).length === 0) return true;
    try {
      await patchCrisis(ref, patch);
      await reloadCore();
      notifyOk('Saved', KEY);
      return true;
    } catch (e) {
      notifyErr(crisisError(e, 'Could not save that. Try again.'), KEY);
      return false;
    }
  }, [name, at, crisis.name, savedAt, ref, reloadCore]);

  useEffect(() => {
    registerSave(save);
    return () => registerSave(null);
  }, [save, registerSave]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!PICTURE_TYPES.includes(file.type)) { notifyErr('Use a JPG, PNG or WebP picture.', KEY); return; }
    if (file.size > PICTURE_MAX_BYTES) { notifyErr('The picture is over 20 MB.', KEY); return; }
    setUploading(true);
    try {
      const shrunk = await shrinkImage(file, { maxSide: MAX_SIDE.logo, maxBytes: MAX_BYTES.logo, square: true });
      if (shrunk.tooBig) { notifyErr(TOO_BIG_MESSAGE, KEY); return; }
      const client = await getCrisisClient(ref.conf, ref.crisis);
      const path = `${ref.id}/cover/${Date.now()}.${shrunk.ext}`;
      const up = await client.storage.from('crisis-media').upload(path, shrunk.blob, { contentType: shrunk.contentType, cacheControl: ONE_YEAR_CACHE, upsert: false });
      if (up.error) throw up.error;
      const url = client.storage.from('crisis-media').getPublicUrl(path).data.publicUrl;
      await patchSettings(ref, { pictureUrl: url });
      await reloadCore();
      notifyOk('Picture saved', KEY);
    } catch (e) {
      notifyErr(crisisError(e, 'Could not upload the picture. Try again.'), KEY);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="flex justify-center" style={{ paddingTop: 'clamp(4px, 2vh, 24px)' }}>
      <section
        aria-label="Name and date"
        style={{ width: '100%', maxWidth: 520, borderRadius: 28, padding: 'clamp(20px, 3vh, 32px) clamp(18px, 3vw, 32px)', background: 'rgba(255,255,255,0.62)', boxShadow: CK.shadow, textAlign: 'center' }}
      >
        <h1 style={{ margin: '0 0 16px', fontSize: 'clamp(24px, 2.4vw, 34px)', fontWeight: 800, lineHeight: 1.1, color: CK.ink }}>Name and Date</h1>

        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          aria-label="Change the crisis picture"
          className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
          style={{ position: 'relative', display: 'inline-block', border: 0, background: 'transparent', padding: 0, cursor: uploading ? 'default' : 'pointer', borderRadius: '50%', opacity: uploading ? 0.6 : 1 }}
        >
          <Avatar name={name || conference.acronym} src={savedPicture ?? conference.logo_url} size={112} color={CK.red} />
          <span
            aria-hidden
            style={{ position: 'absolute', right: 0, bottom: 2, width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', background: CK.card, color: CK.ink, boxShadow: CK.shadowSm }}
          >
            <Camera size={17} strokeWidth={1.5} />
          </span>
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); }} />

        <div style={{ margin: '18px 0 14px', textAlign: 'left' }}>
          <FieldLabel htmlFor="setup-name">Crisis name</FieldLabel>
          <input
            id="setup-name"
            value={name}
            onChange={(e) => { setName(e.target.value); setHint(null); }}
            maxLength={NAME_MAX}
            placeholder="For example: The Cuban Missile Crisis"
            style={{ ...fieldStyle, fontSize: 17, fontWeight: 700, padding: '12px 14px' }}
            autoFocus
          />
        </div>
        <div style={{ textAlign: 'left' }}>
          <FieldLabel htmlFor="setup-date" hint="the day and time in your story">Starts on</FieldLabel>
          <DatePicker id="setup-date" value={at} onChange={(v) => { setAt(v); setHint(null); }} withTime anyYear yearsBack={500} placeholder="Pick a date and time" />
        </div>
        {hint && <p role="alert" style={{ margin: '12px 0 0', fontSize: 13.5, fontWeight: 700, color: CK.red }}>{hint}</p>}
      </section>
    </div>
  );
}
