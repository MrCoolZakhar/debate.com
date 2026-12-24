// The email renderer's entry point and the pieces it shares with emailCard.ts,
// which draws every app email (composer preview and outbox).
//
// Every style that matters is inlined, because Gmail and several mobile clients
// drop <style> blocks. Lists and buttons are tables so Outlook holds them.

import { resolveTokens, splitResolvedText, type EmailTokenContext } from './emailTokens';
import { conferenceAcronymLabel } from './conferenceLabels';
import { renderEmailCardHtml } from './emailCard';
import {
  type EmailBlock,
  type ButtonDestination,
  type ButtonUrlConference,
  parseInlineMarks,
  stripInlineMarks,
} from './emailBlocks';

// ── Design theme ─────────────────────────────────────────────────────────────
// Persisted at conferences.email_theme (jsonb, default {}). Every field is
// optional — resolveEmailTheme fills gaps, so existing conferences (and every
// send path that doesn't thread a theme through yet) render with the house
// look and zero content migration.

export interface EmailTheme {
  headerStyle?: 'banner' | 'solid';
  accentColor?: string;
  buttonColor?: string;
  showLogo?: boolean;
  footerLine?: string;
}

export const DEFAULT_EMAIL_THEME: Required<EmailTheme> = {
  headerStyle: 'banner',
  accentColor: '#1B3828',
  // Forest, NOT the pale gold this used to be. Gold #EED98A on the white card
  // is 1.41:1 — the CTA was reliably the palest thing on the page, on emails
  // whose entire job is to be clicked (a delegate's fee, an acceptance). Worse,
  // `inkOn()` correctly answered that pale fill with near-black ink, which is
  // exactly the treatment a client gives a DISABLED button. Forest on white is
  // 12.7:1. Gold stays the accent, where a thin ornamental line is the point.
  buttonColor: '#1B3828',
  showLogo: true,
  footerLine: '',
};

export function resolveEmailTheme(theme?: EmailTheme | null): Required<EmailTheme> {
  return { ...DEFAULT_EMAIL_THEME, ...(theme ?? {}) };
}

/* Extends ButtonUrlConference rather than repeating its fields, so a send path
   physically cannot render a button without the data that button may need.
   `start_date` also feeds the edition year in the masthead ("SISMUN 2026"). */
export interface EmailRenderConference extends ButtonUrlConference {
  acronym: string;
  banner_url: string | null;
  logo_url: string | null;
  contact_email: string;
  email_theme?: EmailTheme | null;
  /* Socials for the footer. All optional: a caller that does not select them
     simply renders no social row, so adding them broke no existing send path.
     Worth threading through — 106 of 170 conferences already have an Instagram
     URL set, and none of it was reaching a single email. */
  instagram_url?: string | null;
  website_url?: string | null;
  tiktok_url?: string | null;
  facebook_url?: string | null;
  whatsapp_url?: string | null;
  /** The named secretariat (conferences.display_secretariat)
   *  that signs the email. Optional; without it the sign-off is the team. */
  display_secretariat?: { name?: string | null; title?: string | null }[] | null;
}

export interface RenderEmailHtmlArgs {
  blocks: EmailBlock[];
  conference: EmailRenderConference;
  ctx: EmailTokenContext;
  /** Per-invite token for a 'chair_invite_accept' button block, if one is present. */
  chairInviteToken?: string;
  /** Per-invite token for an 'organizer_invite_accept' button block, if one is present. */
  organizerInviteToken?: string;
  /** Per-recipient token for an 'import_claim' button block, if one is present. */
  importClaimToken?: string;
  /** 'transactional' (an event) or 'broadcast' (an organiser's own blast, the
   *  default). emailCard.ts reads it. */
  variant?: 'transactional' | 'broadcast';
  /**
   * Per-recipient imagery for `facts` rows that declare an `iconFrom`.
   * Deliberately passed in rather than tokenised: an organiser editing a
   * template should never have to paste an asset URL, and these differ for
   * every single recipient.
   */
  /** `seatLogo` is a seat's own or group crest (already a PNG/WebP URL); when
   *  present it replaces the twemoji flag for the `country` icon. */
  media?: { countryCode?: string | null; committeeEmblem?: string | null; seatLogo?: string | null; committeeName?: string | null; committeeTopic?: string | null };
  /** EVENT_REGISTRY key, when this is an event email (the status pill, and a
   *  product snapshot on our own default copy). */
  event?: string;
  /** True when `blocks` are our default copy rather than the organiser's own
   *  template. Product snapshots are added only then. */
  isDefault?: boolean;
}

// ── Type + colour ────────────────────────────────────────────────────────────
// The sans stack deliberately starts with a font Word can resolve: a leading
// `-apple-system` makes Outlook's parser fall back to Times New Roman.

const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Bullet marker. Deep enough to sit on white (the pale brand gold is 1.4:1
 *  there, which is why it is not the button colour either). */
const GOLD_DOT = '#C9A63A';

/** @internal shared with emailCard.ts */
export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── Inline text ──────────────────────────────────────────────────────────────

const LINK_RE =
  /((?:https?:\/\/|www\.)[^\s<>"'`]+)|([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g;

/** Escapes plain copy and turns bare URLs / email addresses into real links.
 *  Live templates are full of pasted payment portals, Google Forms and
 *  WhatsApp invites that used to render as dead text a reader had to
 *  copy by hand. Escaping happens per fragment, so nothing here can emit
 *  attacker-controlled markup. */
function linkifyEscaped(text: string, linkColor: string): string {
  let out = '';
  let last = 0;
  LINK_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = LINK_RE.exec(text))) {
    out += escapeHtml(text.slice(last, m.index));
    last = m.index + m[0].length;
    // Sentence punctuation that happens to sit against the URL is not part
    // of it — pull it back out so "visit https://x.com." doesn't 404.
    const trail = /[.,;:!?)\]}'"»]+$/.exec(m[0]);
    const tail = trail ? trail[0] : '';
    const token = tail ? m[0].slice(0, -tail.length) : m[0];
    if (!token) {
      out += escapeHtml(m[0]);
      continue;
    }
    const href = m[2] ? `mailto:${token}` : /^www\./i.test(token) ? `https://${token}` : token;
    out +=
      `<a href="${escapeHtml(href)}" target="_blank" class="e-link" style="color:${linkColor};text-decoration:underline;">` +
      `${escapeHtml(token)}</a>${escapeHtml(tail)}`;
  }
  out += escapeHtml(text.slice(last));
  return out;
}

/** Escapes one resolved-text run, links bare URLs, and wraps unresolved
 *  ⚠token⚠ markers in an amber highlight so they read as obviously broken
 *  wherever the string ends up — a preview render or a queued outbox row. */
function renderResolvedRun(text: string, linkColor: string): string {
  return splitResolvedText(text)
    .map(seg => {
      if (seg.unresolved) {
        return `<span style="background-color:#F4E9C8;color:#8A6614;padding:0 3px;border-radius:3px;font-weight:600;">${escapeHtml(seg.text)}</span>`;
      }
      return linkifyEscaped(seg.text, linkColor).replace(/\n/g, '<br>');
    })
    .join('');
}

/** Applies **bold** / *italic* inline marks to already-resolved text. Marks
 *  are parsed AFTER token resolution and escaped per run — mark parsing never
 *  sees or emits raw HTML, so there is no injection surface. */
/** @internal shared with emailCard.ts */
export function renderMarkedHtml(resolved: string, linkColor: string): string {
  return parseInlineMarks(resolved)
    .map(run => {
      let html = renderResolvedRun(run.text, linkColor);
      if (run.italic) html = `<em>${html}</em>`;
      if (run.bold) html = `<strong>${html}</strong>`;
      return html;
    })
    .join('');
}

/** Splits resolved copy on blank lines into real paragraphs. A single newline
 *  stays a `<br>` (address blocks, sign-offs, bullet-ish lists all depend on
 *  that); a blank line becomes vertical space, which is what turns the typical
 *  stored template — one block holding an entire letter — into something a
 *  person can read. Splitting after resolution is deliberate: a multi-line
 *  token value such as {{request_body}} gets the same treatment. */
/** @internal shared with emailCard.ts */
export function renderParagraphChunks(resolved: string, linkColor: string, gap: number): string {
  // CRLF first: a large share of stored templates were pasted out of Word or
  // Outlook and carry \r\n, which would otherwise defeat the blank-line split
  // and leave a stray \r inside the text.
  const chunks = resolved
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map(c => c.replace(/^\n+|\n+$/g, ''))
    .filter(c => c.trim().length > 0);
  if (chunks.length === 0) return '';
  return chunks
    .map((c, i) => {
      const margin = i === chunks.length - 1 ? 0 : gap;
      const list = renderBulletList(c, linkColor, margin);
      if (list) return list;
      return `<div style="margin:0 0 ${margin}px 0;">${renderMarkedHtml(c, linkColor)}</div>`;
    })
    .join('');
}

/**
 * A chunk whose every line starts with "- " becomes a real list.
 *
 * Previously these rendered as `<br>- item`, i.e. a hyphen and a line break —
 * which is what a plain-text email looks like, not what a list looks like. The
 * chair reminder is mostly a list of what the room can do, so this is the
 * difference between something a chair skims and something they scroll past.
 *
 * A two-cell table row per item rather than <ul>: Outlook's list indentation is
 * unpredictable and Gmail strips list-style in places, whereas a fixed-width
 * marker cell beside a text cell renders identically everywhere. The marker is
 * a small gold disc — brand, and enough colour to break up a wall of forest
 * and ink without adding an image that a client might block.
 *
 * Returns null when the chunk is not a list, so ordinary paragraphs are
 * untouched.
 */
function renderBulletList(chunk: string, linkColor: string, marginBottom: number): string | null {
  const lines = chunk.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  if (!lines.every(l => /^[-•]\s+/.test(l))) return null;

  const rows = lines
    .map(l => l.replace(/^[-•]\s+/, ''))
    .map(
      (text, idx, all) => `<tr>
        <td width="20" valign="top" style="width:20px;padding:0 0 ${idx === all.length - 1 ? 0 : 9}px 0;">
          <div style="width:6px;height:6px;border-radius:3px;background-color:${GOLD_DOT};margin-top:8px;font-size:0;line-height:0;">&nbsp;</div>
        </td>
        <td valign="top" style="padding:0 0 ${idx === all.length - 1 ? 0 : 9}px 0;font-family:${SANS};font-size:15.5px;line-height:1.6;">
          ${renderMarkedHtml(text, linkColor)}
        </td>
      </tr>`,
    )
    .join('');

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 ${marginBottom}px 0;">${rows}</table>`;
}

// ── Header ───────────────────────────────────────────────────────────────────

/** The conference's short name as a READER sees it: acronym + edition year,
 *  falling back to the full name. The year is the single most useful
 *  disambiguator in a mailbox — last year's edition is sitting right above
 *  this message. Degrades to the bare acronym when the caller did not select
 *  `start_date`. */
/** @internal shared with emailCard.ts */
export function shortName(conference: EmailRenderConference): string {
  return conferenceAcronymLabel({ acronym: conference.acronym, start_date: conference.start_date ?? null })
    || conference.acronym
    || conference.full_name;
}

/**
 * Ask Supabase for a PNG at the size we actually draw, rather than shipping
 * whatever was uploaded.
 *
 * The upload pipeline only converts JPEG-ish input; SVG, GIF and WebP pass
 * through untouched. WebP with an alpha channel is the dangerous one in email:
 * a client or image proxy that cannot decode it composites it on a dark matte,
 * so a transparent crest arrives as a solid dark tile covering the disc behind
 * it. A URL that is not a Supabase public object passes through untouched.
 */
/** @internal shared with emailCard.ts */
export function emailImageUrl(url: string, px: number): string {
  const marker = '/storage/v1/object/public/';
  if (!url.includes(marker)) return url;
  const base = url.split('?')[0].replace(marker, '/storage/v1/render/image/public/');
  const size = Math.max(px, 16);
  return `${base}?width=${size}&height=${size}&resize=contain&format=origin`;
}

/**
 * Social links the conference actually has, as line-art icons.
 *
 * The icons are hosted PNGs (public/email/*.png), monochrome in the footer's
 * own ink so they sit at footer weight rather than shouting. Remote images ARE
 * blocked by default in Outlook and in Gmail's ask-before-displaying mode —
 * which is why each one's `alt` is its plain label. A client that blocks the
 * image shows "Instagram · Facebook", i.e. it degrades to exactly the text row
 * this replaced, rather than to a line of broken-image boxes.
 *
 * The web-side social row in ConferenceDetailClient currently draws Facebook
 * with a Globe, TikTok with a Music note and WhatsApp with a MessageCircle —
 * lucide dropped its brand icons, and those stand-ins were never replaced.
 * These are proper marks; the web row is worth bringing in line separately.
 */
/** @internal shared with emailCard.ts */
export function socialLinks(conference: EmailRenderConference): { label: string; url: string; icon: string }[] {
  const pairs: [string, string, string | null | undefined][] = [
    ['Instagram', 'instagram', conference.instagram_url],
    ['Facebook', 'facebook', conference.facebook_url],
    ['TikTok', 'tiktok', conference.tiktok_url],
    ['WhatsApp', 'whatsapp', conference.whatsapp_url],
    ['Website', 'website', conference.website_url],
  ];
  const out: { label: string; url: string; icon: string }[] = [];
  for (const [label, icon, url] of pairs) {
    if (url && /^https?:\/\//i.test(url)) out.push({ label, url, icon });
  }
  return out;
}

// ── Blocks ───────────────────────────────────────────────────────────────────

/** Sensible label for a button whose label was left empty. Production is full
 *  of these (the composer allows an empty label), and every one of them used
 *  to render as the destination-blind "Learn more". */
/** @internal shared with emailCard.ts */
export const BUTTON_FALLBACK_LABEL: Record<ButtonDestination, string> = {
  conference_page: 'View the conference',
  apply_page: 'Continue my application',
  documents: 'View my conference',
  custom: 'Open link',
  chair_invite_accept: 'Accept the invitation',
  organizer_invite_accept: 'Accept the invitation',
  signup_page: 'Create my account',
  import_claim: 'View my invitation',
  add_to_calendar: 'Add to my calendar',
};

// ── Preheader ────────────────────────────────────────────────────────────────

/** The grey line an inbox shows next to the subject. Without one, Gmail prints
 *  whatever text it finds first — historically the footer or an alt attribute.
 *  Derived from the first real paragraph so it is always true to the email. */
/** @internal shared with emailCard.ts */
export function buildPreheader(blocks: EmailBlock[], ctx: EmailTokenContext): string {
  const paragraphs = blocks.filter(
    (b): b is Extract<EmailBlock, { type: 'paragraph' }> => b.type === 'paragraph' && !!b.content.trim(),
  );
  if (paragraphs.length === 0) return '';

  // A bullet list makes a terrible preheader: it reads "- one - two - three"
  // in the one line Gmail shows beside the subject. Prefer the first paragraph
  // that ISN'T a list, and only fall back to a list if that is all there is —
  // in which case the markers are stripped and the items joined with a middot,
  // which at least reads as a sentence fragment rather than as raw markup.
  const isList = (c: string) => {
    const lines = c.split('\n').map(l => l.trim()).filter(Boolean);
    return lines.length >= 2 && lines.every(l => /^[-•]\s+/.test(l));
  };

  // Skip the heading too. The preheader sits directly beside the subject in
  // the inbox, and a heading is usually a restatement of it — "Your allocation
  // is ready" next to "Your committee allocation for SISMUN 2026" spends the
  // one line of extra context saying the same thing twice. The first body
  // paragraph is what actually adds something.
  const body = paragraphs.filter(p => (p.variant ?? 'body') !== 'heading');
  const pool = body.length > 0 ? body : paragraphs;
  const chosen = pool.find(p => !isList(p.content)) ?? pool[0];
  const raw = stripInlineMarks(resolveTokens(chosen.content, ctx)).replace(/⚠(\w+)⚠/g, '');
  const flat = (isList(chosen.content)
    ? raw.split('\n').map(l => l.trim().replace(/^[-•]\s+/, '')).filter(Boolean).join(' · ')
    : raw
  )
    .replace(/\s+/g, ' ')
    .trim()
    // The inbox line is the news itself: "Hi Alex," used up its first words.
    .replace(/^(?:hi|hello|hey|dear)\b[^,.!?]{0,60},\s*(?=\S)/i, '')
    .replace(/^\p{Ll}/u, c => c.toUpperCase());

  if (!flat) return '';
  return flat.length > 140 ? `${flat.slice(0, 137).trimEnd()}…` : flat;
}

// ── Document ─────────────────────────────────────────────────────────────────

/** Renders a complete, standalone HTML email document from the block model. */
export function renderEmailHtml(args: RenderEmailHtmlArgs): string {
  // The card design (approved 18 Sep 2026) lives in emailCard.ts.
  return renderEmailCardHtml(args);
}
