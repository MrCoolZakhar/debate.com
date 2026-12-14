'use client';
// Gavelling Crisis: the press desk inside the crisis (the press home, under News).
// A press member writes a release (headline, text, optional picture). It waits for the crisis directors to approve it (a pending
// news item, crisis_submit_press_release); once approved it goes out like any other news. Their own releases are listed with status.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Clock, ImagePlus, Megaphone, Send, X } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError, listMyPressReleases, submitPressRelease, uploadCrisisBanner } from '@/lib/crisis/api';
import { timeAgo } from '@/lib/crisis/format';
import { useCrisisLive } from '@/lib/crisis/live';
import type { PressRelease } from '@/lib/crisis/types';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { Btn, Card, CardTitle, CK, FieldLabel, fieldStyle } from '../../crisisKit';
import { ZoomableImage } from './ImageLightbox';

const TITLE_MAX = 140;
const BODY_MAX = 2000;
const MAX_WAITING = 5;

const STATUS: Record<PressRelease['status'], { label: string; color: string; icon: ReactNode }> = {
  draft: { label: 'Waiting for approval', color: CK.muted, icon: <Clock size={13} strokeWidth={1.5} aria-hidden /> },
  published: { label: 'Published', color: CK.forest, icon: <Check size={13} strokeWidth={1.6} aria-hidden /> },
  rejected: { label: 'Not published', color: CK.danger, icon: <X size={13} strokeWidth={1.6} aria-hidden /> },
};

export default function PressDesk() {
  const v = useCrisis();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [picture, setPicture] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [mine, setMine] = useState<PressRelease[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const pictureInput = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const n = ++seq.current;
    try {
      const rows = await listMyPressReleases(v.ref);
      if (n !== seq.current) return;
      setMine(rows);
      setLoadError(null);
    } catch (e) {
      if (n === seq.current) setLoadError(crisisError(e, 'Could not load your releases.'));
    }
  }, [v.ref]);

  useEffect(() => {
    const t = window.setTimeout(() => { void reload(); }, 0);
    return () => window.clearTimeout(t);
  }, [reload]);
  // A director's answer changes the status: re-read on any news change.
  useCrisisLive(v.ref.id, ['crisis_news'], () => { void reload(); });

  const waiting = (mine ?? []).filter((r) => r.status === 'draft').length;
  const full = waiting >= MAX_WAITING;
  const ready = title.trim().length > 0 && body.trim().length > 0 && !uploading && !sending && !full;

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try { setPicture(await uploadCrisisBanner(v.ref, file)); }
    catch (e) { notifyErr(crisisError(e, 'Could not upload the picture. Try again.'), 'crisis-press'); }
    finally { setUploading(false); if (pictureInput.current) pictureInput.current.value = ''; }
  };

  const send = async () => {
    if (!ready) return;
    setSending(true);
    try {
      await submitPressRelease(v.ref, { title: title.trim(), body: body.trim(), banner_url: picture });
      notifyOk('Sent. The crisis team will review it.', 'crisis-press');
      setTitle(''); setBody(''); setPicture(null);
      await reload();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not send the release. Your text is kept.'), 'crisis-press');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid gap-4">
      <Card warm>
        <CardTitle icon={<Megaphone size={18} strokeWidth={1.5} />} sub="The crisis team approves it before it goes out to everyone.">Write a Press Release</CardTitle>
        <div className="grid gap-3">
          {picture && (
            <div style={{ position: 'relative' }}>
              <ZoomableImage src={picture} alt="Release picture" style={{ width: '100%', maxWidth: 360, aspectRatio: '16 / 6', borderRadius: 14, boxShadow: CK.shadowSm }} />
              <button
                type="button" aria-label="Remove the picture" onClick={() => setPicture(null)}
                className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                style={{ position: 'absolute', top: 8, left: 8, border: 0, borderRadius: 10, width: 30, height: 30, display: 'grid', placeItems: 'center', cursor: 'pointer', background: 'rgba(255,255,255,0.92)', color: CK.red, boxShadow: CK.shadowSm }}
              ><X size={15} strokeWidth={1.5} aria-hidden /></button>
            </div>
          )}
          <div>
            <FieldLabel htmlFor="press-title">Headline</FieldLabel>
            <input id="press-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={TITLE_MAX} style={fieldStyle} placeholder="What do you announce?" />
          </div>
          <div>
            <FieldLabel htmlFor="press-body">Text</FieldLabel>
            <textarea id="press-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} rows={5} style={{ ...fieldStyle, resize: 'vertical', minHeight: 120, whiteSpace: 'pre-wrap' }} placeholder="Write it like a reporter would." />
            <span style={{ display: 'block', textAlign: 'right', fontSize: 11.5, color: CK.muted, fontVariantNumeric: 'tabular-nums' }}>{body.length} / {BODY_MAX}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn tone="ghost" icon={<ImagePlus size={15} strokeWidth={1.5} />} disabled={uploading || sending} onClick={() => pictureInput.current?.click()}>
              {uploading ? 'Uploading the picture' : picture ? 'Change the picture' : 'Add a picture'}
            </Btn>
            <input ref={pictureInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); }} />
            <Btn tone="green" icon={<Send size={15} strokeWidth={1.5} />} disabled={!ready} onClick={() => { void send(); }}>{sending ? 'Sending' : 'Send for approval'}</Btn>
            {full && <span style={{ fontSize: 12.5, color: CK.inkSoft }}>{MAX_WAITING} releases are waiting. Send more after a reply.</span>}
          </div>
        </div>
      </Card>

      <section aria-label="Your releases">
        <h2 className="flex items-center gap-2" style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 800, color: CK.ink }}><Megaphone size={17} strokeWidth={1.5} aria-hidden style={{ color: CK.red }} />Your Releases</h2>
        {loadError && mine === null ? (
          <Card><p style={{ margin: 0, fontSize: 14, color: CK.danger }}>{loadError}</p></Card>
        ) : mine === null ? (
          <Card><p style={{ margin: 0, fontSize: 14, color: CK.muted }}>Loading</p></Card>
        ) : mine.length === 0 ? (
          <Card><p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>Nothing sent yet. Your releases and their answers show up here.</p></Card>
        ) : (
          <div className="grid gap-2" style={{ maxHeight: '32vh', overflowY: 'auto' }}>
            {mine.map((r) => {
              const s = STATUS[r.status];
              return (
                <Card key={r.id} style={{ padding: '10px 14px' }}>
                  <div className="flex items-start justify-between gap-3">
                    <b style={{ fontSize: 14, color: CK.ink, overflowWrap: 'anywhere', minWidth: 0 }}>{r.title}</b>
                    <span className="inline-flex items-center gap-1" style={{ flex: 'none', fontSize: 12.5, fontWeight: 700, color: s.color }}>{s.icon}{s.label}</span>
                  </div>
                  <span style={{ fontSize: 12, color: CK.muted }}>Sent {timeAgo(r.created_at)}</span>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
