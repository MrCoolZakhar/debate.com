'use client';

/**
 * The email of a paid announcement (moved out of AnnounceView on 6 Dec 2026, prompt 44, when the Marketing
 * button moved to the Store's Email Packs pop-up): heading, message, the button as ONE compact row (type the
 * label straight onto the button, the link to the conference page beside it), a preview and the review note.
 * Same limits and copy as before. The form keeps its own text, so a refused send keeps everything typed; the
 * caller owns the send (useStoreBuy over request_paid_announcement) through `onSubmit`, and draws the button
 * row's extras (the "use your own credits" offer, an error) through `extra`.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link2, Pencil } from 'lucide-react';
import { normaliseButtonUrl, conferencePageUrl, type AnnouncementScope } from '@/lib/paidAnnouncements';
import { DASH_CSS } from '../financials/dashboardKit';
import { INK, INK_SOFT, FOREST, GOLD, DANGER, IVORY } from '../store/storeKit';

export const HEADING_MAX = 80;
export const BODY_MAX = 1200;
export const BUTTON_MAX = 30;
export const DEFAULT_BUTTON = 'See the conference';
const LINK_RE = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|org|net|io|co|me|ly|app)\b|@)/i;

export const ANN_FORM_CSS = `
.gv-ann-input{width:100%;height:50px;padding:0 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.28);background:#FFFFFF;color:${INK};font-family:inherit;font-size:16px}
.gv-ann-input:focus{outline:none;border-color:${FOREST};box-shadow:0 0 0 3px rgba(27,56,40,0.12)}
.gv-ann-cta{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.gv-ann-btn{display:inline-flex;align-items:center;gap:8px;min-height:50px;padding:0 16px;border-radius:12px;background:linear-gradient(90deg,#1B3828 0%,#2A5A3C 100%);box-shadow:0 8px 18px -12px rgba(27,56,40,0.7);cursor:text;flex-shrink:0;max-width:100%}
.gv-ann-btn:focus-within{box-shadow:0 0 0 2px #FFFFFF,0 0 0 4px ${GOLD},0 8px 18px -12px rgba(27,56,40,0.7)}
.gv-ann-btn input{background:transparent;border:none;outline:none;color:#FFFFFF;font-family:inherit;font-weight:700;font-size:16px;padding:0;min-width:0;max-width:100%}
.gv-ann-btn input::placeholder{color:rgba(255,255,255,0.7)}
.gv-ann-btn svg{color:${GOLD};flex-shrink:0}
.gv-ann-link{display:flex;align-items:center;gap:10px;flex:1 1 230px;min-width:0;height:50px;padding:0 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.28);background:${IVORY}}
.gv-ann-link:focus-within{border-color:${FOREST};box-shadow:0 0 0 3px rgba(27,56,40,0.12);background:#FFFFFF}
.gv-ann-link[data-bad]{border-color:${DANGER}}
.gv-ann-link input{flex:1;min-width:0;background:transparent;border:none;outline:none;font-family:inherit;font-size:16px;color:${INK}}
.gv-ann-mail{border-radius:16px;padding:16px;background:#EDE7D8}
.gv-ann-mail-card{border-radius:14px;padding:20px;background:#FFFFFF;box-shadow:0 1px 0 rgba(27,56,40,0.06)}
`;

export function shortUrl(u: string): string {
  return u.replace(/^https?:\/\//i, '');
}

/** The "why you got this" words, exactly as the database renders them. */
export function emailWho(scope: AnnouncementScope, city: string | null, country: string | null): string {
  if (scope === 'city') return `Gavelling delegates who took part in a conference in ${city ?? 'your city'}`;
  if (scope === 'country') return `Gavelling delegates in ${country ?? 'your country'}`;
  return 'Gavelling delegates around the world';
}

export interface AnnouncementValues { heading: string; body: string; buttonLabel: string; buttonUrl: string }

export default function AnnouncementForm({
  conferenceName, acronym, logoUrl = null, slug, scope, city, country,
  busy, submitLabel, busyLabel, onSubmit, fieldError, onEdit, extra, blocked = false, initial = null, onChange,
}: {
  conferenceName: string;
  acronym: string | null;
  logoUrl?: string | null;
  slug: string;
  scope: AnnouncementScope;
  city: string | null;
  country: string | null;
  busy: boolean;
  submitLabel: string;
  busyLabel: string;
  onSubmit: (v: AnnouncementValues) => void;
  /** A refusal the database tied to one field (heading, body, button, button_url, scope). */
  fieldError: { field: string; message: string } | null;
  /** Any edit clears the field error. */
  onEdit?: () => void;
  /** Drawn under the send button (the "use your own credits" offer, an error line). */
  extra?: ReactNode;
  /** True when nothing can be sent right now (the button is disabled). */
  blocked?: boolean;
  /** Text saved earlier (the marketing order's set-up, prompt 52), shown when the form opens. */
  initial?: AnnouncementValues | null;
  /** Every edit, for a draft kept while typing (Your purchases, prompt 53). */
  onChange?: (v: AnnouncementValues) => void;
}) {
  const [heading, setHeading] = useState(initial?.heading ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [button, setButton] = useState(initial?.buttonLabel || DEFAULT_BUTTON);
  const [link, setLink] = useState(() => shortUrl(initial?.buttonUrl || conferencePageUrl(slug)));

  const buttonUrl = normaliseButtonUrl(link, slug);
  const localProblem = useMemo(() => {
    if (LINK_RE.test(`${heading} ${body} ${button}`)) return { field: 'body', message: 'Links and email addresses are not allowed in the text. Put your link next to the button.' };
    return null;
  }, [heading, body, button]);
  const err = (f: string) => (fieldError?.field === f ? fieldError.message : f === 'body' && localProblem ? localProblem.message : '');
  const linkError = !buttonUrl ? `The link must go to your conference on Gavelling, like ${shortUrl(conferencePageUrl(slug))}` : '';
  const ctaError = err('button') || err('button_url') || linkError;
  const cannotSend = blocked || busy || !heading.trim() || !body.trim() || !button.trim() || !!localProblem || !buttonUrl;
  const edited = () => onEdit?.();
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => {
    onChangeRef.current?.({ heading, body, buttonLabel: button, buttonUrl: buttonUrl ?? link });
  }, [heading, body, button, link, buttonUrl]);

  return (
    <div className="flex flex-col gap-4">
      <style>{DASH_CSS}</style>
      <style>{ANN_FORM_CSS}</style>
      <div>
        <label htmlFor="ann-heading" className="gv-fd-label">Heading</label>
        <input id="ann-heading" className="gv-ann-input" value={heading} maxLength={HEADING_MAX} onChange={e => { setHeading(e.target.value); edited(); }} placeholder="Applications are open" />
        {err('heading') && <p role="alert" className="gv-st-err">{err('heading')}</p>}
      </div>
      <div>
        <label htmlFor="ann-body" className="gv-fd-label">Message</label>
        <textarea id="ann-body" className="gv-fd-text" value={body} maxLength={BODY_MAX} rows={5} onChange={e => { setBody(e.target.value); edited(); }} placeholder="Say when and where it is, who it is for, and why they should come" style={{ fontSize: 16 }} />
        <div className="flex justify-between gap-3">
          <span role={err('body') ? 'alert' : undefined} className="gv-st-err" style={{ marginTop: 4 }}>{err('body')}</span>
          <span className="gv-fd-count">{body.length} / {BODY_MAX}</span>
        </div>
      </div>

      {/* The call to action as ONE compact row: type on the button, the link beside it. */}
      <div>
        <span className="gv-fd-label" id="ann-cta-label">Button</span>
        <div className="gv-ann-cta" role="group" aria-labelledby="ann-cta-label">
          <label className="gv-ann-btn">
            <input
              aria-label="Button text"
              value={button}
              maxLength={BUTTON_MAX}
              size={Math.max(6, button.length + 1)}
              onChange={e => { setButton(e.target.value); edited(); }}
              placeholder={DEFAULT_BUTTON}
            />
            <Pencil size={15} strokeWidth={2.4} aria-hidden />
          </label>
          <label className="gv-ann-link" data-bad={linkError ? '' : undefined}>
            <Link2 size={20} strokeWidth={2.2} aria-hidden style={{ color: FOREST, flexShrink: 0 }} />
            <input
              aria-label="Button link"
              value={link}
              onChange={e => { setLink(e.target.value); edited(); }}
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
        </div>
        {ctaError
          ? <p role="alert" className="gv-st-err">{ctaError}</p>
          : <p className="gv-st-quiet" style={{ marginTop: 8 }}>Type on the button to change its words. The link opens your conference on Gavelling</p>}
      </div>

      <div className="gv-ann-mail" aria-label="Preview">
        <div className="gv-ann-mail-card">
          {logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" width={44} height={44} style={{ width: 44, height: 44, borderRadius: 999, objectFit: 'cover', marginBottom: 10 }} />
          )}
          <p style={{ fontFamily: 'Arial, sans-serif', fontSize: 12, color: INK_SOFT, overflowWrap: 'anywhere', margin: 0 }}>{conferenceName}</p>
          <p style={{ fontFamily: 'Arial, sans-serif', fontSize: 20, fontWeight: 700, color: FOREST, lineHeight: 1.2, margin: '2px 0 10px', overflowWrap: 'anywhere' }}>{heading.trim() || 'Your heading'}</p>
          <p style={{ fontFamily: 'Arial, sans-serif', fontSize: 14, color: INK, whiteSpace: 'pre-wrap', lineHeight: 1.55, overflowWrap: 'anywhere', margin: '0 0 14px' }}>{body.trim() || 'Your message appears here.'}</p>
          <span style={{ display: 'inline-block', backgroundColor: FOREST, color: '#FFFFFF', fontFamily: 'Arial, sans-serif', fontWeight: 700, fontSize: 14, padding: '10px 18px', borderRadius: 10, overflowWrap: 'anywhere' }}>{button.trim() || DEFAULT_BUTTON}</span>
          {buttonUrl && (
            <p style={{ fontFamily: 'Arial, sans-serif', fontSize: 11.5, color: INK_SOFT, margin: '6px 0 0', overflowWrap: 'anywhere' }}>Opens {shortUrl(buttonUrl)}</p>
          )}
        </div>
        <p style={{ fontFamily: 'Arial, sans-serif', fontSize: 11, color: INK_SOFT, margin: '10px 0 0', lineHeight: 1.5 }}>
          {acronym || conferenceName} paid to send this to {emailWho(scope, city, country)}, and the Gavelling team checked it first.{' '}
          <span style={{ color: FOREST, fontWeight: 700, textDecoration: 'underline' }}>Unsubscribe</span>
        </p>
      </div>

      <button
        type="button"
        onClick={() => { if (!cannotSend && buttonUrl) onSubmit({ heading: heading.trim(), body: body.trim(), buttonLabel: button.trim(), buttonUrl }); }}
        disabled={cannotSend}
        className="gv-st-btn gv-st-forest"
        style={{ width: '100%', minHeight: 52, fontSize: 15.5 }}
      >
        {busy ? busyLabel : submitLabel}
      </button>
      {err('scope') && <p role="alert" className="gv-st-err">{err('scope')}</p>}
      {extra}
      <p className="gv-st-quiet">
        Our team checks it first, usually within a day. Nothing is sent before that. If we say no, every credit comes back. Each person gets at most one paid announcement every 60 days.
      </p>
    </div>
  );
}
