'use client';

// The Instagram brief (moved out of InstagramPopup's "write" step, prompt 52): the message (10 to 1,500
// characters) and up to 6 pictures, each uploaded as it is added (uploadSocialImage). Used by InstagramPopup
// and by the marketing order's set-up step. It keeps its own pictures and reports what it holds through
// onChange; with `initial` (a set-up saved earlier) it opens filled, its pictures signed from their paths.

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { OUTFIT } from '@/components/neu';
import { ErrorLine, FOREST, INK, INK_SOFT } from '@/components/purchase/purchaseKit';
import { friendlyError } from '@/lib/friendlyError';
import { signedSocialImageUrl, uploadSocialImage, SOCIAL_MAX_IMAGES } from '@/lib/marketing';

export const BRIEF_MSG_MIN = 10;
export const BRIEF_MSG_MAX = 1500;

export interface BriefValue {
  message: string;
  images: string[];
  uploading: boolean;
  /** The message is long enough and nothing is still uploading. */
  ready: boolean;
}

type Pic = { key: string; preview: string; path: string | null; busy: boolean; name: string; local: boolean };

export const BRIEF_CSS = `
.gv-ig-label{display:block;margin:0 0 6px;font-size:13.5px;font-weight:800;color:${INK}}
.gv-ig-text{width:100%;box-sizing:border-box;min-height:140px;resize:vertical;padding:12px 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.28);background:#FFFFFF;color:${INK};font-family:${OUTFIT};font-size:15px;line-height:1.5}
.gv-ig-text:focus{outline:none;border-color:${FOREST};box-shadow:0 0 0 3px rgba(27,56,40,0.12)}
.gv-ig-count{margin:4px 0 0;text-align:right;font-size:12px;color:${INK_SOFT};font-variant-numeric:tabular-nums}
.gv-ig-pics{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px}
.gv-ig-pic{position:relative;aspect-ratio:1;border-radius:10px;overflow:hidden;background:#EFEBE1}
.gv-ig-pic img{width:100%;height:100%;object-fit:cover;display:block}
.gv-ig-pic.busy img{opacity:.45}
.gv-ig-pic-x{position:absolute;top:4px;right:4px;width:26px;height:26px;border-radius:50%;border:none;display:grid;place-items:center;background:rgba(28,20,16,.72);color:#FFFFFF;cursor:pointer}
.gv-ig-pic-x:focus{outline:none}
.gv-ig-pic-x:focus-visible{outline:2px solid #FFFFFF;outline-offset:1px}
.gv-ig-add{aspect-ratio:1;border-radius:10px;border:1.5px dashed rgba(27,56,40,0.35);background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:${FOREST};font-family:${OUTFIT};font-size:12px;font-weight:700;cursor:pointer}
.gv-ig-add:hover{border-color:${FOREST};background:rgba(27,56,40,0.04)}
.gv-ig-add:focus{outline:none}
.gv-ig-add:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
`;

export default function InstagramBrief({ conferenceId, initial = null, onChange }: {
  conferenceId: string;
  initial?: { message: string; images: string[] } | null;
  onChange: (v: BriefValue) => void;
}) {
  const [message, setMessage] = useState(initial?.message ?? '');
  const [pics, setPics] = useState<Pic[]>(() => (initial?.images ?? []).map((path, i) => ({ key: `saved-${i}`, preview: '', path, busy: false, name: `Picture ${i + 1}`, local: false })));
  const [picErr, setPicErr] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const picsRef = useRef<Pic[]>([]);
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  // The latest list, for the add loop and for freeing the local previews when the brief closes.
  useEffect(() => { picsRef.current = pics; }, [pics]);
  useEffect(() => () => { picsRef.current.forEach((p) => { if (p.local) URL.revokeObjectURL(p.preview); }); }, []);

  // Pictures saved earlier are shown from a signed link.
  useEffect(() => {
    let alive = true;
    const saved = picsRef.current.filter((p) => !p.local && !p.preview && p.path);
    void Promise.all(saved.map(async (p) => ({ key: p.key, url: await signedSocialImageUrl(p.path as string).catch(() => null) }))).then((rows) => {
      if (!alive) return;
      setPics((cur) => cur.map((p) => { const r = rows.find((x) => x.key === p.key); return r?.url ? { ...p, preview: r.url } : p; }));
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const uploading = pics.some((p) => p.busy);
    const images = pics.map((p) => p.path).filter((p): p is string => !!p);
    const ready = !uploading && message.trim().length >= BRIEF_MSG_MIN && message.length <= BRIEF_MSG_MAX;
    onChangeRef.current({ message, images, uploading, ready });
  }, [message, pics]);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    setPicErr('');
    const room = SOCIAL_MAX_IMAGES - picsRef.current.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    for (const file of list) {
      const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const preview = URL.createObjectURL(file);
      setPics((cur) => [...cur, { key, preview, path: null, busy: true, name: file.name, local: true }]);
      try {
        const path = await uploadSocialImage(conferenceId, file);
        setPics((cur) => cur.map((p) => (p.key === key ? { ...p, path, busy: false } : p)));
      } catch (e) {
        URL.revokeObjectURL(preview);
        setPics((cur) => cur.filter((p) => p.key !== key));
        setPicErr(friendlyError(e, 'That picture could not be added. Try another one.'));
      }
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const removePic = (key: string) => {
    setPics((cur) => {
      const gone = cur.find((p) => p.key === key);
      if (gone?.local) URL.revokeObjectURL(gone.preview);
      return cur.filter((p) => p.key !== key);
    });
  };

  return (
    <>
      <style>{BRIEF_CSS}</style>
      <div>
        <label htmlFor="gv-ig-msg" className="gv-ig-label">Your message</label>
        <textarea
          id="gv-ig-msg"
          className="gv-ig-text"
          value={message}
          maxLength={BRIEF_MSG_MAX}
          required
          onChange={(e) => setMessage(e.target.value.slice(0, BRIEF_MSG_MAX))}
          placeholder="What should the piece say and show? Dates, a link, anything we should know."
        />
        <p className="gv-ig-count" aria-live="polite">{message.length.toLocaleString('en-US')} / 1,500</p>
      </div>
      <div>
        <p className="gv-ig-label">Pictures and your logo (optional, up to {SOCIAL_MAX_IMAGES})</p>
        <div className="gv-ig-pics">
          {pics.map((p) => (
            <div key={p.key} className={`gv-ig-pic${p.busy ? ' busy' : ''}`}>
              {p.preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- a local preview or a signed link
                <img src={p.preview} alt={p.name} />
              ) : null}
              {!p.busy ? (
                <button type="button" className="gv-ig-pic-x" aria-label={`Remove ${p.name}`} onClick={() => removePic(p.key)}>
                  <X size={14} strokeWidth={2} aria-hidden />
                </button>
              ) : null}
            </div>
          ))}
          {pics.length < SOCIAL_MAX_IMAGES ? (
            <button type="button" className="gv-ig-add" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={20} strokeWidth={1.6} aria-hidden />
              Add
            </button>
          ) : null}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png"
          multiple
          hidden
          onChange={(e) => { void addFiles(e.target.files); }}
        />
        {picErr ? <ErrorLine>{picErr}</ErrorLine> : null}
      </div>
    </>
  );
}
