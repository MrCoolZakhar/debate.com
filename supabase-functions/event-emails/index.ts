// event-emails v5 (23 Dec 2026, Peter): NOT DEPLOYED YET, needs his yes. Chairs and the team read
// their own version of "Accepted" (never an allocation; their committee, or "not assigned yet"), a
// chair_accepted row speaks for chairs, secretariat and staff are named, images come from
// gavelling.com, and a stray space in a conference name no longer leaves two in the subject.
// Mirrors src/lib/{defaultEmails,emailEvents,emailCard,chairDaises}.ts: change both.
// Deploy only AFTER the site carries public/email/snapshots and tile-gavelling.png.
// event-emails v4 (9 Dec 2026): {{fee}} from money_for_applications (owed, else the ticket amount), never the role price;
// spot_lost default copy (the delayed lost-cover email).
// event-emails/index.ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// event-emails/lib/_shim.ts
var g = globalThis;
g.process || (g.process = { env: {} });
g.process.env || (g.process.env = {});

// event-emails/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";

// event-emails/lib/emailTokens.ts
var TOKEN_PATTERN = /\{\{(\w+)\}\}/g, UNRESOLVED_MARKER_PATTERN = /⚠(\w+)⚠/g;
function resolveTokens(template, ctx) {
  return template.replace(TOKEN_PATTERN, (match, rawKey) => {
    let value = ctx[rawKey];
    return value == null || value === "" ? `⚠${rawKey}⚠` : value;
  });
}
function splitResolvedText(resolved) {
  let segments = [], lastIndex = 0, re = new RegExp(UNRESOLVED_MARKER_PATTERN), m;
  for (; m = re.exec(resolved); )
    m.index > lastIndex && segments.push({ text: resolved.slice(lastIndex, m.index), unresolved: !1 }), segments.push({ text: m[0], unresolved: !0 }), lastIndex = m.index + m[0].length;
  return lastIndex < resolved.length && segments.push({ text: resolved.slice(lastIndex), unresolved: !1 }), segments;
}

// event-emails/lib/emailBlocks.ts
var TRIPLE_RE = /\*\*\*(?![\s*])((?:(?!\*\*\*)[\s\S])*?[^\s*])\*\*\*(?!\*)/g, BOLD_RE = /\*\*(?![\s*])((?:(?!\*\*)[\s\S])*?[^\s*])([ \t]*)\*\*(?!\*)/g, ITALIC_RE = /\*(?![\s*])([^*]*?[^\s*])\*(?!\*)/g;
function splitByRegex(text, re, onPlain, onMatch) {
  re.lastIndex = 0;
  let last = 0, m;
  for (; m = re.exec(text); )
    m.index > last && onPlain(text.slice(last, m.index)), onMatch(m[1]), m[2] && onPlain(m[2]), last = m.index + m[0].length;
  last < text.length && onPlain(text.slice(last));
}
function parseInlineMarks(text) {
  if (!text.includes("*")) return [{ text, bold: !1, italic: !1 }];
  let runs = [], push = (t, bold, italic) => {
    if (!t) return;
    let prev = runs[runs.length - 1];
    prev && prev.bold === bold && prev.italic === italic ? prev.text += t : runs.push({ text: t, bold, italic });
  };
  return splitByRegex(
    text,
    TRIPLE_RE,
    (plain) => splitByRegex(
      plain,
      BOLD_RE,
      (p2) => splitByRegex(p2, ITALIC_RE, (p3) => push(p3, !1, !1), (inner) => push(inner, !1, !0)),
      (boldInner) => splitByRegex(boldInner, ITALIC_RE, (p3) => push(p3, !0, !1), (inner) => push(inner, !0, !0))
    ),
    (tripleInner) => push(tripleInner, !0, !0)
  ), runs.length === 0 && runs.push({ text: "", bold: !1, italic: !1 }), runs;
}
function stripInlineMarks(text) {
  return text.includes("*") ? parseInlineMarks(text).map((r) => r.text).join("") : text;
}
function getSiteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "https://gavelling.com";
}
function absolutizeUrl(url, siteUrl) {
  if (!url) return null;
  let trimmed = url.trim();
  return trimmed ? /^([a-z]+:)?\/\//i.test(trimmed) || /^(data|mailto|tel):/i.test(trimmed) ? trimmed : `${siteUrl}${trimmed.startsWith("/") ? "" : "/"}${trimmed}` : null;
}
function googleCalendarDates(start, end) {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((start ?? "").trim());
  if (!m) return null;
  let e = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((end ?? "").trim()) ?? m, pad = (n) => String(n).padStart(2, "0"), startStamp = `${m[1]}${pad(+m[2])}${pad(+m[3])}`, exclusive = new Date(Date.UTC(+e[1], +e[2] - 1, +e[3] + 1)), endStamp = `${exclusive.getUTCFullYear()}${pad(exclusive.getUTCMonth() + 1)}${pad(exclusive.getUTCDate())}`;
  return `${startStamp}/${endStamp}`;
}
function calendarUrlFor(conference) {
  if (conference.dates_tbd) return "";
  let dates = googleCalendarDates(conference.start_date, conference.end_date);
  if (!dates) return "";
  let siteUrl = getSiteUrl(), title = (conference.full_name ?? "").trim() || "Conference", place = [conference.city, conference.country].map((s) => (s ?? "").trim()).filter(Boolean).join(", "), details = `Your place at ${title}. Details: ${siteUrl}/conferences/${conference.slug}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${dates}` + (place ? `&location=${encodeURIComponent(place)}` : "") + `&details=${encodeURIComponent(details)}`;
}
function resolveButtonUrl(block, conference, extra) {
  let siteUrl = getSiteUrl();
  switch (block.destination) {
    case "add_to_calendar":
      return calendarUrlFor(conference);
    case "conference_page":
      return `${siteUrl}/conferences/${conference.slug}`;
    case "documents":
      return `${siteUrl}/conferences/${conference.slug}/role`;
    case "apply_page":
      return `${siteUrl}/conferences/${conference.slug}/apply${block.role ? `?role=${encodeURIComponent(block.role)}` : ""}`;
    case "chair_invite_accept":
      return extra?.chairInviteToken ? `${siteUrl}/invites/chair/${extra.chairInviteToken}` : "#";
    case "organizer_invite_accept":
      return extra?.organizerInviteToken ? `${siteUrl}/invites/organizer/${extra.organizerInviteToken}` : "#";
    case "import_claim":
      return extra?.importClaimToken ? `${siteUrl}/invites/import/${extra.importClaimToken}` : "#";
    case "signup_page":
      return `${siteUrl}/auth/signup?next=${encodeURIComponent(`/conferences/${conference.slug}/role`)}`;
    case "custom":
      return absolutizeUrl(block.url, siteUrl) ?? "#";
  }
}
function flattenBlocksToPlainText(blocks, conference, extra) {
  return blocks.map((b) => {
    if (b.type === "paragraph") return stripInlineMarks(b.content);
    if (b.type === "button") {
      let url = resolveButtonUrl(b, conference, extra);
      return url ? `${b.label}: ${url}` : "";
    }
    return b.type === "facts" ? b.items.filter((i) => i.label.trim() || i.value.trim()).map((i) => `${stripInlineMarks(i.label)}: ${stripInlineMarks(i.value)}`).join(`
`) : b.alt;
  }).filter((s) => s.trim().length > 0).join(`

`);
}
function blocksHaveContent(blocks) {
  return blocks.some((b) => b.type === "paragraph" ? b.content.trim().length > 0 : b.type === "button" ? b.label.trim().length > 0 : b.type === "facts" ? b.items.some((i) => i.label.trim().length > 0 || i.value.trim().length > 0) : b.url.trim().length > 0 || b.alt.trim().length > 0);
}
function normalizeBlocks(bodyBlocks, legacyBody) {
  return Array.isArray(bodyBlocks) && bodyBlocks.length > 0 ? bodyBlocks : legacyBody.trim() ? [{ type: "paragraph", content: legacyBody }] : [];
}

// event-emails/lib/conferenceLabels.ts
function withYear(label, year) {
  let base = label.trim();
  if (!year) return base;
  if (!base) return year;
  if (base.includes(year)) return base;
  let yy = year.slice(2);
  return new RegExp(`(?:^|[^0-9])${yy}$`).test(base) ? base : `${base} ${year}`;
}
function editionYear(conf) {
  if (conf.year !== null && conf.year !== void 0 && String(conf.year).trim())
    return String(conf.year).trim();
  let sd = (conf.start_date ?? "").trim();
  return /^\d{4}/.test(sd) ? sd.slice(0, 4) : null;
}
function conferenceAcronymLabel(conf) {
  let acr = (conf.acronym ?? "").trim();
  return acr ? withYear(acr, editionYear(conf)) : "";
}

// event-emails/lib/companyDetails.ts
var COMPANY = {
  name: "GAVELLING LTD",
  number: "17337652",
  address: "Flat 33 Doughty Court, Prusom Street, London, England, E1W 3RT",
  vat: null
}, PLACE_OF_REGISTRATION = "Registered in England & Wales";
function companyLegalLines() {
  let lines = [], registered = [
    COMPANY.name,
    COMPANY.number ? `${PLACE_OF_REGISTRATION} no. ${COMPANY.number}` : null
  ].filter(Boolean).join(" \xB7 ");
  return registered && lines.push(registered), COMPANY.address && lines.push(`Registered office: ${COMPANY.address}`), COMPANY.vat && lines.push(`VAT No. ${COMPANY.vat}`), lines;
}

// event-emails/lib/emailCard.ts
function emailCardDesignEnabled() {
  return !0;
}
var UNSUBSCRIBE_MARK = "https://gavelling.com/account/profile?unsubscribe=1", SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif", FOREST = "#1B3828", GOLD = "#EED98A", INK = "#241E17", INK_SOFT = "#574B40", MUTED = "#6E6456", LINK = "#1B3828", EMAIL_ASSET_BASE = "https://gavelling.com/email/", LEGACY_ASSETS = "https://gavelling.com/email/", FLAG_CODES = new Set("ac ad ae af ag ai al am an ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cp cq cr cu cv cw cx cy cz de dg dj dk dm do dz ea ec ee eg eh er es et eu fi fj fk fm fo fr fx ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu ic id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st su sv sx sy sz ta tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug uk um un us uy uz va vc ve vg vi vn vu wf ws xk xx ye yt yu za zm zw".split(" ")), SNAP = "https://gavelling.com/email/snapshots/", EMAIL_SNAPSHOTS = {
  chairConsole: {
    url: `${SNAP}chair-console-v1.jpg`,
    width: 528,
    alt: "The Gavelling chair console: the speakers list across the top, France speaking with 1:05 left, and the room roster down the side.",
    caption: "Your chair console: speakers list, clock, motions and voting on one screen."
  },
  delegatePhone: {
    url: `${SNAP}delegate-phone-v1.jpg`,
    width: 300,
    alt: "A delegate view on a phone: Kenya is first in the queue, with the speakers list and a Submit document button.",
    caption: "What you see on your phone during the session."
  },
  organiserDashboard: {
    url: `${SNAP}organiser-dashboard-v1.jpg`,
    width: 528,
    alt: "The organiser dashboard: set-up priorities, and applicants against target with payments collected.",
    caption: "The organiser dashboard you are being invited to."
  },
  conferencePage: null,
  checkIn: null
}, EVENT_CARD = {
  application_received: { pill: "Application received", icon: "applications" },
  draft_reminder: { pill: "Draft saved", icon: "paper" },
  application_accepted: { pill: "Accepted", snapshot: "conferencePage", icon: "check" },
  chair_accepted: { pill: "Chair", snapshot: "chairConsole", icon: "chairs" },
  application_rejected: { pill: "Application update" },
  payment_available: { pill: "Payment open", icon: "payments", seat: !0 },
  payment_received: { pill: "Paid", icon: "receipt", seat: !0 },
  fee_waived: { pill: "Fee waived", icon: "payments", seat: !0 },
  aid_approved: { pill: "Aid approved", icon: "payments" },
  aid_denied: { pill: "Aid update" },
  allocation_assigned: { pill: "Allocated", icon: "seats" },
  allocation_changed: { pill: "Allocation changed", icon: "seats" },
  allocation_removed: { pill: "Allocation removed" },
  pledge_received: { pill: "Pledge received", icon: "payments" },
  added_to_delegation: { pill: "In a delegation", icon: "secretariat" },
  removed_from_delegation: { pill: "Delegation update" },
  spot_received: { pill: "Spot confirmed", icon: "seats", seat: !0 },
  spot_lost: { pill: "Spot update" },
  not_attending: { pill: "Not attending" },
  attendance_restored: { pill: "Attending", icon: "check" },
  documents_published: { pill: "Study guide out", icon: "paper" },
  document_shared: { pill: "New document", icon: "paper" },
  document_return_requested: { pill: "Please send back", icon: "paper" },
  document_return_accepted: { pill: "Copy accepted", icon: "check" },
  document_return_sent_back: { pill: "Copy sent back", icon: "paper" },
  document_return_reminder: { pill: "Document due", icon: "clock" },
  position_paper_due: { pill: "Paper due", icon: "clock" },
  chair_assigned: { pill: "Chair", snapshot: "chairConsole", icon: "chairs" },
  committee_chair_invite: { pill: "Chair invitation", snapshot: "chairConsole", icon: "chairs" },
  organizer_invite: { pill: "Team invitation", snapshot: "organiserDashboard", icon: "secretariat" },
  session_chair_invite: { pill: "Your room is ready", snapshot: "chairConsole", icon: "sessions" },
  session_join_invite: { pill: "Join the session", snapshot: "delegatePhone", icon: "sessions" },
  request_reply: { pill: "Reply", icon: "questions" },
  request_received: { pill: "New question", icon: "questions" },
  delegation_swap: { pill: "Allocation swapped", icon: "seats" },
  import_join_invite: { pill: "Registration waiting", icon: "invites" },
  awards_open: { pill: "Awards open", icon: "award" },
  award_received: { pill: "Verified", icon: "award" },
  chair_invite_reminder_1: { pill: "Chair invitation", snapshot: "chairConsole" },
  chair_invite_reminder_2: { pill: "Chair invitation", snapshot: "chairConsole" },
  chair_invite_reminder_3: { pill: "Chair invitation" },
  organizer_invite_reminder_1: { pill: "Team invitation" },
  organizer_invite_reminder_2: { pill: "Team invitation" },
  organizer_invite_reminder_3: { pill: "Team invitation" },
  import_claim_reminder_1: { pill: "Registration waiting" },
  import_claim_reminder_2: { pill: "Registration waiting" },
  import_claim_reminder_3: { pill: "Registration waiting" }
};
function emailCardFor(event, isDefault) {
  let e = event ? EVENT_CARD[event] : void 0;
  return {
    pill: e?.pill ?? null,
    snapshot: isDefault && e?.snapshot ? EMAIL_SNAPSHOTS[e.snapshot] : null,
    icon: e?.icon ?? null,
    seat: !!e?.seat
  };
}
var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function emailDatesLabel(start, end, tbd) {
  if (tbd) return "Dates to be confirmed";
  let p = (s) => {
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((s ?? "").trim());
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }, a = p(start);
  if (!a) return null;
  let b = p(end), full = (x) => `${x.d} ${MONTHS[x.m - 1]} ${x.y}`;
  return !b || b.y === a.y && b.m === a.m && b.d === a.d ? full(a) : a.y === b.y && a.m === b.m ? `${a.d} to ${full(b)}` : a.y === b.y ? `${a.d} ${MONTHS[a.m - 1]} to ${full(b)}` : `${full(a)} to ${full(b)}`;
}
function flagUrl(code) {
  let cc = (code ?? "").trim().toLowerCase();
  return FLAG_CODES.has(cc) ? `${EMAIL_ASSET_BASE}flags/${cc}.png` : null;
}
function roundFlag(url, px, alt) {
  return `<img src="${escapeHtml(url)}" width="${px}" height="${px}" alt="${escapeHtml(alt)}" style="display:block;width:${px}px;height:${px}px;border:0;border-radius:${px / 2}px;margin:0 auto;font-family:${SANS};font-size:11px;line-height:1.2;color:${INK_SOFT};" />`;
}
function logoDisc(url, px, alt) {
  let inner = Math.round(px * 0.78), disc = `${EMAIL_ASSET_BASE}disc-white.png`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr><td align="center" valign="middle" width="${px}" height="${px}" class="e-tile" bgcolor="#FFFFFF" background="${disc}" style="width:${px}px;height:${px}px;background-color:#FFFFFF;background-image:url('${disc}');background-size:${px}px ${px}px;background-repeat:no-repeat;background-position:center;border-radius:${px / 2}px;color-scheme:light only;box-shadow:0 3px 10px rgba(10,24,16,0.22);line-height:0;font-size:0;"><img src="${escapeHtml(emailImageUrl(url, inner * 2))}" width="${inner}" height="${inner}" alt="${escapeHtml(alt)}" style="display:block;width:${inner}px;height:${inner}px;border:0;margin:0 auto;object-fit:contain;font-family:${SANS};font-size:9px;line-height:1.2;color:${FOREST};" /></td></tr></table>`;
}
function emailLogoUrl(url, siteUrl) {
  let v = (url ?? "").trim();
  if (!v) return null;
  let preset = /^\/(logos|committee-emblems)\/([A-Za-z0-9_-]+)\.svg$/.exec(v);
  if (preset) return `${EMAIL_ASSET_BASE}emblems/${preset[1]}/${preset[2]}.png`;
  if (/\.svg(\?|$)/i.test(v)) return null;
  let abs = absolutizeUrl(v, siteUrl);
  return abs && /^https?:\/\//i.test(abs) && !/["<>\s]/.test(abs) ? abs : null;
}
function emailBannerUrl(conference) {
  let themed = conference.email_theme?.bannerUrl, v = typeof themed == "string" && themed.trim() || (conference.banner_url ?? "").trim();
  if (!v) return null;
  let preset = /^\/banners\/(preset-[1-9][0-9]?\.jpg)$/.exec(v);
  if (preset) return `${EMAIL_ASSET_BASE}banners-wide/${preset[1]}`;
  if (/^\/[A-Za-z0-9]/.test(v) && (v = `https://gavelling.com${v}`), !/^https:\/\/[A-Za-z0-9.-]+\//i.test(v) || /["<>\s]/.test(v)) return null;
  let marker = "/storage/v1/object/public/";
  return v.includes(marker) ? `${v.split("?")[0].replace(marker, "/storage/v1/render/image/public/")}?width=1200&height=300&resize=cover` : v;
}
function awardArtUrl(name) {
  let n = name.toLowerCase(), kind = /best delegate/.test(n) ? "best-delegate" : /diplomacy/.test(n) ? "diplomacy" : /outstanding/.test(n) ? "outstanding" : /honou?rable mention/.test(n) ? "honourable-mention" : /verbal commendation/.test(n) ? "verbal-commendation" : /position paper/.test(n) ? "position-paper" : /delegation/.test(n) ? "delegation" : "special";
  return `${EMAIL_ASSET_BASE}awards/${kind}.png`;
}
var row = (inner, pad, align = "") => `<tr><td${align ? ` align="${align}"` : ""} class="e-pad" style="padding:${pad};">${inner}</td></tr>`;
function bodyCell(html, variant) {
  let style = variant === "small" ? `font-family:${SANS};font-size:13px;line-height:1.65;color:${MUTED};` : `font-family:${SANS};font-size:16px;line-height:1.6;color:${INK};`;
  return `<div class="${variant === "small" ? "e-muted" : "e-ink"}" style="${style}">${html}</div>`;
}
function rowIcon(i, px) {
  return i.kind === "flag" ? roundFlag(i.url, px, i.alt) : i.kind === "art" ? `<img src="${escapeHtml(i.url)}" width="${px}" height="${px}" alt="${escapeHtml(i.alt)}" style="display:block;width:${px}px;height:${px}px;border:0;" />` : logoDisc(i.url, px, i.alt);
}
function emailCardSubject(subject, conference, isDefault) {
  if (!emailCardDesignEnabled()) return subject;
  let label = shortName(conference), s = subject.trim();
  if (!label || s.startsWith("[")) return s;
  let body = s;
  if (isDefault) {
    let full = (conference.full_name ?? "").trim();
    for (let name of [full, label].filter(Boolean)) {
      let esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      body = body.replace(new RegExp(`(?:\\s*[:,]\\s*|\\s+(?:for|at|to)\\s+)${esc}$`), "");
    }
    for (let name of [full, label].filter(Boolean)) {
      let esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      body = body.replace(new RegExp(`\\bYour ${esc} `), "Your ");
    }
  }
  return `[${label}] ${body || s}`.replace(/ {2,}/g, " ");
}
function hairlineRule() {
  return '<tr><td align="center" style="padding:18px 36px 0 36px;line-height:0;font-size:0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td width="44" height="2" bgcolor="#C9A63A" class="e-rule" style="width:44px;height:2px;background-color:#C9A63A;border-radius:1px;font-size:0;line-height:0;">&nbsp;</td></tr></table></td></tr>';
}
function masthead(o) {
  let nameRow = `<tr><td align="center" class="e-pad" style="padding:${o.banner && o.logo ? 10 : 12}px 36px 0 36px;font-family:${SANS};"><div class="e-accent" style="font-size:15px;line-height:1.3;font-weight:800;letter-spacing:0.02em;color:${FOREST};">${escapeHtml(o.name)}</div>` + (o.meta ? `<div class="e-soft" style="font-size:12.5px;line-height:1.45;color:${INK_SOFT};padding-top:2px;">${escapeHtml(o.meta)}</div>` : "") + "</td></tr>";
  return o.banner ? `<tr><td align="center" bgcolor="#E4DCC8" style="background-color:#E4DCC8;padding:0;line-height:0;font-size:0;border-radius:17px 17px 0 0;"><img src="${escapeHtml(o.banner)}" width="598" alt="${escapeHtml(o.name)}" style="display:block;width:100%;max-width:598px;height:auto;border:0;border-radius:17px 17px 0 0;font-family:${SANS};font-size:15px;line-height:56px;font-weight:bold;color:${FOREST};text-align:center;" /></td></tr>` + (o.logo ? `<tr><td align="center" style="padding:0;"><div class="e-lift" style="margin-top:-40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td class="e-ring" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border-radius:50%;padding:4px;">${logoDisc(o.logo, 76, o.logoAlt)}</td></tr></table></div></td></tr>` : "") + nameRow : (o.logo ? `<tr><td align="center" style="padding:30px 36px 0 36px;">${logoDisc(o.logo, 56, o.logoAlt)}</td></tr>` : '<tr><td style="height:18px;line-height:18px;font-size:0;">&nbsp;</td></tr>') + nameRow;
}
function heroRow(html) {
  return `<tr><td align="center" class="e-pad" style="padding:30px 36px 0 36px;">${html}</td></tr>`;
}
function headline(html, top) {
  return `<tr><td align="center" class="e-pad" style="padding:${top}px 36px 0 36px;"><h1 class="e-h1 e-accent" style="margin:0;font-family:${SANS};font-size:29px;line-height:1.25;font-weight:300;letter-spacing:-0.01em;color:${FOREST};text-align:center;">${html}</h1></td></tr>`;
}
function detailRows(rows, top = 22) {
  let body = rows.map((r, i) => {
    let hair = i === 0 ? "" : "border-top:1px solid #EDE6D6;";
    return `<tr><td valign="middle" class="e-hair e-soft" style="${hair}padding:12px 12px 12px 0;font-family:${SANS};font-size:14px;line-height:1.4;color:${INK_SOFT};">${escapeHtml(r.label)}</td><td valign="middle" align="right" class="e-hair" style="${hair}padding:12px 0 12px 0;font-family:${SANS};"><table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right"><tr>` + (r.icon ? `<td valign="middle" style="padding-right:10px;line-height:0;">${rowIcon(r.icon, 28)}</td>` : "") + `<td valign="middle" class="e-ink" style="font-size:16px;line-height:1.35;font-weight:bold;color:#1C1410;text-align:right;">${r.valueHtml}</td></tr></table></td></tr>`;
  }).join("");
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="e-hair" style="border-top:1px solid #EDE6D6;border-bottom:1px solid #EDE6D6;">${body}</table>`, `${top}px 36px 0 36px`);
}
function seatStatement(o) {
  let sub = [!!o.committeeName && !!o.committee && o.committeeName.trim().toLowerCase() !== o.committee.trim().toLowerCase() ? escapeHtml(o.committeeName) : "", o.topic ? `Topic: ${escapeHtml(o.topic)}` : ""].filter(Boolean);
  return `<tr><td align="center" class="e-pad" style="padding:20px 36px 0 36px;font-family:${SANS};"><div class="e-ink" style="font-size:22px;line-height:1.35;font-weight:700;color:#1C1410;">${escapeHtml(o.country)}${o.committee ? `, ${escapeHtml(o.committee)}` : ""}</div>` + (sub.length || o.committeeLogo ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:12px auto 0 auto;"><tr>' + (o.committeeLogo ? `<td valign="middle" style="padding-right:12px;">${logoDisc(o.committeeLogo, 40, "")}</td>` : "") + (sub.length ? `<td valign="middle" class="e-soft" style="font-size:13.5px;line-height:1.5;color:${INK_SOFT};text-align:left;">${sub.join("<br>")}</td>` : "") + "</tr></table>" : "") + "</td></tr>";
}
function awardStatement(o) {
  let cell = (img, top, sub) => '<td valign="middle" class="e-stack" style="padding:0 10px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' + (img ? `<td valign="middle" style="padding-right:10px;line-height:0;">${img}</td>` : "") + `<td valign="middle" style="font-family:${SANS};text-align:left;"><div class="e-ink" style="font-size:16px;line-height:1.3;font-weight:bold;color:#1C1410;">${escapeHtml(top)}</div>` + (sub ? `<div class="e-soft" style="font-size:12.5px;line-height:1.4;color:${INK_SOFT};">${escapeHtml(sub)}</div>` : "") + "</td></tr></table></td>", showFull = !!o.committeeName && !!o.committee && o.committeeName.trim().toLowerCase() !== o.committee.trim().toLowerCase(), seat = (o.country ? cell(o.flag ? rowIcon({ ...o.flag, alt: `Flag of ${o.country}` }, 40) : "", o.country, "Representing") : "") + (o.committee ? cell(o.committeeLogo ? logoDisc(o.committeeLogo, 40, "") : "", o.committee, showFull ? o.committeeName : "Committee") : "");
  return `<tr><td align="center" class="e-pad" style="padding:20px 36px 0 36px;font-family:${SANS};"><div class="e-ink" style="font-size:24px;line-height:1.3;font-weight:700;color:#1C1410;">${escapeHtml(o.award)}</div>` + (seat ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:16px auto 0 auto;"><tr>${seat}</tr></table>` : "") + "</td></tr>";
}
function primaryButton(label, url) {
  let l = escapeHtml(label), u = escapeHtml(url);
  return `<tr><td align="center" class="e-pad" style="padding:30px 36px 8px 36px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${FOREST}" class="e-btn" style="background-color:${FOREST};border-radius:999px;box-shadow:0 8px 18px -8px rgba(27,56,40,0.6);"><!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${u}" style="height:50px;v-text-anchor:middle;width:300px;" arcsize="50%" stroke="f" fillcolor="${FOREST}"><center style="color:${GOLD};font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:bold;">${l}</center></v:roundrect><![endif]--><!--[if !mso]><!--><a href="${u}" target="_blank" style="display:inline-block;padding:15px 40px;font-family:${SANS};font-size:16px;line-height:20px;font-weight:bold;color:${GOLD};text-decoration:none;border-radius:999px;">${l}</a><!--<![endif]--></td></tr></table></td></tr>`;
}
function secondaryLink(label, url) {
  return row(
    `<a href="${escapeHtml(url)}" target="_blank" class="e-accent" style="font-family:${SANS};font-size:15px;line-height:1.5;font-weight:bold;color:${FOREST};text-decoration:underline;">${escapeHtml(label)}</a>`,
    "14px 36px 0 36px",
    "center"
  );
}
function snapshotRow(s) {
  return row(
    `<img src="${escapeHtml(s.url)}" width="${s.width}" alt="${escapeHtml(s.alt)}" style="display:block;width:100%;max-width:${s.width}px;height:auto;border:1px solid #DDD4C0;border-radius:14px;margin:0 auto;box-shadow:0 14px 30px -16px rgba(27,56,40,0.45);font-family:${SANS};font-size:13px;line-height:1.5;color:${INK_SOFT};" />` + (s.caption ? `<div class="e-muted" style="font-family:${SANS};font-size:12.5px;line-height:1.5;color:${MUTED};padding-top:8px;text-align:center;">${escapeHtml(s.caption)}</div>` : ""),
    "26px 36px 0 36px",
    "center"
  );
}
function secretariatSignature(list) {
  let people = (list ?? []).map((p) => ({ name: (p?.name ?? "").trim(), title: (p?.title ?? "").trim() || null })).filter((p) => p.name), rank = (t) => /secretary[- ]general/i.test(t ?? "") ? 0 : /deputy/i.test(t ?? "") ? 1 : 2;
  return people.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p.title) - rank(b.p.title) || a.i - b.i).slice(0, 3).map((x) => x.p);
}
var STYLE = `<style>
:root{color-scheme:light dark;supported-color-schemes:light dark;}
.e-tile{background-color:#FFFFFF !important;color-scheme:light only;}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}
img{border:0;outline:none;text-decoration:none;-ms-interpolation-mode:bicubic;}
a{text-decoration:none;}
@media only screen and (max-width:620px){.e-pad{padding-left:22px !important;padding-right:22px !important;}.e-h1{font-size:25px !important;}.e-card table{max-width:100% !important;}.e-card td{word-break:break-word;}.e-stack{display:block !important;width:100% !important;padding:0 0 14px 0 !important;}}
@media (prefers-color-scheme: dark){body,.e-page{background-color:#0E0D0A !important;}.e-card{background-color:#232019 !important;border-color:#3A352A !important;}.e-hair{border-color:#3A352A !important;}.e-ink,.e-ink div,.e-ink span,.e-ink strong,.e-ink em{color:#F3EFE6 !important;}.e-soft{color:#CFC7B8 !important;}.e-muted,.e-muted a,.e-muted div{color:#A79D8D !important;}.e-accent{color:#D9E4DC !important;}.e-label{color:#8FC3A0 !important;}.e-ring{background-color:#232019 !important;}.e-tile{background-color:#FFFFFF !important;}.e-link{color:#BFD3C6 !important;}.e-btn{background-color:#2F5A40 !important;}}
[data-ogsc] .e-page{background-color:#0E0D0A !important;}[data-ogsc] .e-card{background-color:#232019 !important;}[data-ogsc] .e-ink,[data-ogsc] .e-ink div,[data-ogsc] .e-ink span,[data-ogsc] .e-ink strong{color:#F3EFE6 !important;}[data-ogsc] .e-soft{color:#CFC7B8 !important;}[data-ogsc] .e-muted,[data-ogsc] .e-muted a{color:#A79D8D !important;}[data-ogsc] .e-accent{color:#D9E4DC !important;}[data-ogsc] .e-label{color:#8FC3A0 !important;}[data-ogsc] .e-link{color:#BFD3C6 !important;}[data-ogsc] .e-btn{background-color:#2F5A40 !important;}
[data-ogsc] .e-tile,[data-ogsb] .e-tile{background-color:#FFFFFF !important;}
</style>`;
function renderEmailCardHtml({
  blocks,
  conference,
  ctx,
  chairInviteToken,
  organizerInviteToken,
  importClaimToken,
  variant = "broadcast",
  media,
  event,
  isDefault
}) {
  let siteUrl = getSiteUrl(), transactional = variant === "transactional", theme = resolveEmailTheme(conference.email_theme), card = emailCardFor(event, isDefault), name = shortName(conference), marker = new RegExp(UNRESOLVED_MARKER_PATTERN), logoAbs = theme.showLogo ? emailLogoUrl(conference.logo_url, siteUrl) : null, place = [conference.city, conference.country].map((s) => (s ?? "").trim()).filter(Boolean).join(", ") || null, chip = emailDatesLabel(conference.start_date, conference.end_date, conference.dates_tbd), countryIcon = () => {
    let crest = emailLogoUrl(media?.seatLogo, siteUrl);
    if (crest) return { kind: "logo", url: crest, alt: "" };
    let flag2 = flagUrl(media?.countryCode);
    return flag2 ? { kind: "flag", url: flag2, alt: "" } : null;
  }, committeeLogo = emailLogoUrl(media?.committeeEmblem, siteUrl), iconFor = (from, label, value) => from === "country" ? countryIcon() : from === "committee" || /^committee$/i.test(label) ? committeeLogo ? { kind: "logo", url: committeeLogo, alt: "" } : null : /^award$/i.test(label) ? { kind: "art", url: awardArtUrl(value), alt: "" } : null, resolvedOrNull = (token) => {
    let v = resolveTokens(token, ctx).trim();
    return v && !marker.test(v) ? v : null;
  }, countryName = resolvedOrNull("{{country}}"), committeeLabel = resolvedOrNull("{{committee}}"), factRows = (b) => {
    let rows = b.items.map((i) => ({ label: i.label.trim(), value: resolveTokens(i.value, ctx).trim(), from: i.iconFrom })).filter((i) => i.label && i.value && i.value.replace(marker, "").trim() !== "").map((i) => ({ label: i.label, valueHtml: renderMarkedHtml(i.value, LINK), icon: iconFor(i.from, i.label, i.value), from: i.from }));
    if (card.seat && countryName && !rows.some((r) => r.from === "country")) {
      let at = rows.findIndex((r) => /^committee$/i.test(r.label));
      rows.splice(at >= 0 ? at + 1 : 0, 0, { label: "Representing", valueHtml: escapeHtml(countryName), icon: countryIcon(), from: "country" });
    }
    return rows.filter((r) => !/^dates?$/i.test(r.label));
  }, firstFacts = blocks.findIndex((b) => b.type === "facts"), firstHeading = blocks.findIndex((b) => b.type === "paragraph" && b.variant === "heading" && !!b.content.trim()), banner = emailBannerUrl(conference), firstRows = firstFacts >= 0 ? factRows(blocks[firstFacts]) : [], seatLed = (event === "allocation_assigned" || event === "allocation_changed" || event === "delegation_swap") && !!countryName, flag = countryIcon(), awardName = event === "award_received" ? resolvedOrNull("{{award}}") : null, hero = "";
  if (seatLed && flag) hero = rowIcon({ ...flag, alt: `Flag of ${countryName}` }, 140);
  else if (event === "award_received") {
    let award = resolvedOrNull("{{award}}");
    award && (hero = `<img src="${escapeHtml(awardArtUrl(award))}" width="112" height="112" alt="" style="display:block;width:112px;height:112px;border:0;margin:0 auto;" />`);
  } else card.icon && (hero = `<img src="${EMAIL_ASSET_BASE}icons/${card.icon}.png" width="64" height="64" alt="" style="display:block;width:64px;height:64px;border:0;margin:0 auto;" />`);
  let out = masthead({ banner, logo: logoAbs, logoAlt: `${conference.acronym || conference.full_name} logo`, name, meta: [chip, place].filter(Boolean).join(" \xB7 ") || null });
  hero && (out += heroRow(hero));
  let headlineDone = !1, emitHeadline = (html) => {
    out += headline(html, hero ? 22 : 28) + hairlineRule(), awardName && (out += awardStatement({ award: awardName, country: countryName, flag, committee: committeeLabel, committeeName: (media?.committeeName ?? "").trim() || null, committeeLogo })), seatLed && (out += seatStatement({ country: countryName, committee: committeeLabel, committeeName: (media?.committeeName ?? "").trim() || null, topic: (media?.committeeTopic ?? "").trim() || null, committeeLogo })), headlineDone = !0;
  };
  firstHeading < 0 && emitHeadline(escapeHtml(name));
  let buttons = 0, last = "head", bodyRun = "", flushBody = () => {
    bodyRun && (out += row(bodyRun, "24px 36px 0 36px"), bodyRun = "", last = "body");
  };
  blocks.forEach((b, i) => {
    if (b.type === "paragraph") {
      if (!b.content.trim()) return;
      let v = b.variant ?? "body", resolved = resolveTokens(b.content, ctx);
      if (v === "heading") {
        flushBody();
        let html2 = renderMarkedHtml(resolved.replace(/\s*\n\s*/g, " "), LINK);
        i === firstHeading && !headlineDone ? emitHeadline(html2) : out += row(`<div class="e-accent" style="font-family:${SANS};font-size:19px;line-height:1.3;font-weight:700;color:${FOREST};">${html2}</div>`, "24px 36px 0 36px"), last = "heading";
        return;
      }
      let html = renderParagraphChunks(resolved, LINK, v === "small" ? 10 : 12);
      html && (bodyRun += (bodyRun ? '<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>' : "") + bodyCell(html, v === "small" ? "small" : "body"));
      return;
    }
    if (b.type === "facts") {
      let rows = (i === firstFacts ? firstRows : factRows(b)).filter((r) => !((seatLed || awardName) && (r.from === "country" || r.from === "committee" || /^committee$/i.test(r.label)))).filter((r) => !(awardName && /^award$/i.test(r.label)));
      if (!rows.length) return;
      flushBody(), out += detailRows(rows), last = "facts";
      return;
    }
    if (b.type === "image") {
      let abs = absolutizeUrl(b.url, siteUrl);
      if (!abs || /^data:/i.test(abs)) return;
      flushBody(), out += row(`<img src="${escapeHtml(abs)}" width="528" alt="${escapeHtml(b.alt)}" style="display:block;width:100%;max-width:528px;height:auto;border-radius:12px;border:0;margin:0 auto;" />`, "22px 36px 0 36px", "center");
      return;
    }
    let url = resolveButtonUrl(b, conference, { chairInviteToken, organizerInviteToken, importClaimToken });
    if (!url) return;
    let label = b.label?.trim() || BUTTON_FALLBACK_LABEL[b.destination] || "Open link";
    flushBody(), buttons === 0 && card.snapshot && (out += snapshotRow(card.snapshot)), out += buttons === 0 ? primaryButton(resolveTokens(label, ctx), url) : secondaryLink(resolveTokens(label, ctx), url), buttons++, last = "button";
  }), flushBody(), buttons === 0 && card.snapshot && (out += snapshotRow(card.snapshot));
  let footerLine = theme.footerLine.trim();
  footerLine && (out += row(bodyCell(escapeHtml(footerLine).replace(/\n/g, "<br>"), "small"), "22px 36px 0 36px"));
  let signers = secretariatSignature(conference.display_secretariat), canReply = !!(conference.contact_email ?? "").trim(), signoff = transactional || signers.length ? row(`<div class="e-hair" style="border-top:1px solid #EDE6D6;padding-top:22px;font-family:${SANS};">` + (canReply ? `<p class="e-soft" style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:${INK_SOFT};">Reply to this email to reach the organisers.</p>` : "") + `<p class="e-soft" style="margin:0;font-size:15px;line-height:1.6;color:${INK_SOFT};">Warm regards,</p>` + (signers.length ? signers.map((p) => `<p class="e-ink" style="margin:6px 0 0 0;font-size:15px;line-height:1.45;color:#1C1410;"><strong>${escapeHtml(p.name)}</strong>${p.title ? `<span class="e-soft" style="color:${INK_SOFT};">, ${escapeHtml(p.title)}</span>` : ""}</p>`).join("") + `<p class="e-soft" style="margin:6px 0 0 0;font-size:15px;line-height:1.45;color:${INK_SOFT};">${escapeHtml(name)}</p>` : `<p class="e-ink" style="margin:6px 0 0 0;font-size:15px;line-height:1.45;color:#1C1410;"><strong>The ${escapeHtml(name)} team</strong></p>`) + "</div>", `${last === "button" ? 22 : 30}px 36px 32px 36px`) : '<tr><td style="height:32px;line-height:32px;font-size:0;">&nbsp;</td></tr>', socials = socialLinks(conference), socialRow = socials.length ? row(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>${socials.map((x) => `<td style="padding:0 6px;"><a href="${escapeHtml(x.url)}" target="_blank" style="text-decoration:none;"><img src="${EMAIL_ASSET_BASE}social/${x.icon}.png" width="32" height="32" alt="${escapeHtml(x.label)}" style="display:block;width:32px;height:32px;border:0;" /></a></td>`).join("")}</tr></table>`, "0 36px 30px 36px", "center") : "", preheader = seatLed ? `${countryName}${committeeLabel ? `, ${committeeLabel}` : ""} at ${name}. ${buildPreheader(blocks, ctx)}`.slice(0, 140) : buildPreheader(blocks, ctx), legal = companyLegalLines();
  return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(conference.full_name || name)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
${STYLE}
</head>
<body class="e-page" style="margin:0;padding:0;background-color:#EDE7D8;">
${preheader ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${escapeHtml(preheader)}${"&#8199;&#65279;&#847; ".repeat(6)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="e-page" bgcolor="#EDE7D8" style="background-color:#EDE7D8;">
<tr><td align="center" style="padding:24px 10px 36px 10px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="e-card" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #E4DCC8;border-radius:18px;box-shadow:0 1px 2px rgba(27,56,40,0.05),0 18px 40px -24px rgba(27,56,40,0.3);">
${out}
${signoff}
${socialRow}
</table>
</td></tr>
<tr><td align="center" style="padding:20px 20px 0 20px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>
<td valign="middle" style="line-height:0;font-size:0;padding-right:7px;"><img src="${LEGACY_ASSETS}tile-gavelling.png" width="18" height="18" alt="" style="display:block;width:18px;height:18px;border:0;" /></td>
<td valign="middle" class="e-muted" style="font-family:${SANS};font-size:12px;line-height:18px;color:${MUTED};">Made with <a href="${escapeHtml(siteUrl)}" target="_blank" style="color:${MUTED};text-decoration:underline;">Gavelling</a> for ${escapeHtml(name)}</td>
</tr></table>
<div class="e-muted" style="font-family:${SANS};font-size:11.5px;line-height:1.7;color:${MUTED};padding-top:8px;"><a href="${escapeHtml(siteUrl)}/account/profile" target="_blank" style="color:${MUTED};text-decoration:underline;">Email preferences</a> &middot; <a href="${UNSUBSCRIBE_MARK}" target="_blank" style="color:${MUTED};text-decoration:underline;">Unsubscribe</a></div>
${legal.length ? `<div class="e-muted" style="font-family:${SANS};font-size:10.5px;line-height:1.6;color:${MUTED};padding-top:8px;">${legal.map((l) => escapeHtml(l)).join("<br>")}</div>` : ""}
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

// event-emails/lib/emailHtml.ts
var DEFAULT_EMAIL_THEME = {
  headerStyle: "banner",
  accentColor: "#1B3828",
  buttonColor: "#1B3828",
  showLogo: !0,
  footerLine: ""
};
function resolveEmailTheme(theme) {
  return { ...DEFAULT_EMAIL_THEME, ...theme ?? {} };
}
var SANS2 = "'Helvetica Neue', Helvetica, Arial, sans-serif";
var GOLD_DOT = "#C9A63A";
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
var LINK_RE = /((?:https?:\/\/|www\.)[^\s<>"'`]+)|([A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g;
function linkifyEscaped(text, linkColor) {
  let out = "", last = 0;
  LINK_RE.lastIndex = 0;
  let m;
  for (; m = LINK_RE.exec(text); ) {
    out += escapeHtml(text.slice(last, m.index)), last = m.index + m[0].length;
    let trail = /[.,;:!?)\]}'"»]+$/.exec(m[0]), tail = trail ? trail[0] : "", token = tail ? m[0].slice(0, -tail.length) : m[0];
    if (!token) {
      out += escapeHtml(m[0]);
      continue;
    }
    let href = m[2] ? `mailto:${token}` : /^www\./i.test(token) ? `https://${token}` : token;
    out += `<a href="${escapeHtml(href)}" target="_blank" class="e-link" style="color:${linkColor};text-decoration:underline;">${escapeHtml(token)}</a>${escapeHtml(tail)}`;
  }
  return out += escapeHtml(text.slice(last)), out;
}
function renderResolvedRun(text, linkColor) {
  return splitResolvedText(text).map((seg) => seg.unresolved ? `<span style="background-color:#F4E9C8;color:#8A6614;padding:0 3px;border-radius:3px;font-weight:600;">${escapeHtml(seg.text)}</span>` : linkifyEscaped(seg.text, linkColor).replace(/\n/g, "<br>")).join("");
}
function renderMarkedHtml(resolved, linkColor) {
  return parseInlineMarks(resolved).map((run) => {
    let html = renderResolvedRun(run.text, linkColor);
    return run.italic && (html = `<em>${html}</em>`), run.bold && (html = `<strong>${html}</strong>`), html;
  }).join("");
}
function renderParagraphChunks(resolved, linkColor, gap) {
  let chunks = resolved.replace(/\r\n?/g, `
`).split(/\n[ \t]*\n+/).map((c) => c.replace(/^\n+|\n+$/g, "")).filter((c) => c.trim().length > 0);
  return chunks.length === 0 ? "" : chunks.map((c, i) => {
    let margin = i === chunks.length - 1 ? 0 : gap, list = renderBulletList(c, linkColor, margin);
    return list || `<div style="margin:0 0 ${margin}px 0;">${renderMarkedHtml(c, linkColor)}</div>`;
  }).join("");
}
function renderBulletList(chunk, linkColor, marginBottom) {
  let lines = chunk.split(`
`).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2 || !lines.every((l) => /^[-•]\s+/.test(l))) return null;
  let rows = lines.map((l) => l.replace(/^[-•]\s+/, "")).map(
    (text, idx, all) => `<tr>
        <td width="20" valign="top" style="width:20px;padding:0 0 ${idx === all.length - 1 ? 0 : 9}px 0;">
          <div style="width:6px;height:6px;border-radius:3px;background-color:${GOLD_DOT};margin-top:8px;font-size:0;line-height:0;">&nbsp;</div>
        </td>
        <td valign="top" style="padding:0 0 ${idx === all.length - 1 ? 0 : 9}px 0;font-family:${SANS2};font-size:15.5px;line-height:1.6;">
          ${renderMarkedHtml(text, linkColor)}
        </td>
      </tr>`
  ).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 ${marginBottom}px 0;">${rows}</table>`;
}
function shortName(conference) {
  return conferenceAcronymLabel({ acronym: conference.acronym, start_date: conference.start_date ?? null }) || conference.acronym || conference.full_name;
}
function emailImageUrl(url, px) {
  let marker = "/storage/v1/object/public/";
  if (!url.includes(marker)) return url;
  let base = url.split("?")[0].replace(marker, "/storage/v1/render/image/public/"), size = Math.max(px, 16);
  return `${base}?width=${size}&height=${size}&resize=contain&format=origin`;
}
function socialLinks(conference) {
  let pairs = [
    ["Instagram", "instagram", conference.instagram_url],
    ["Facebook", "facebook", conference.facebook_url],
    ["TikTok", "tiktok", conference.tiktok_url],
    ["WhatsApp", "whatsapp", conference.whatsapp_url],
    ["Website", "website", conference.website_url]
  ], out = [];
  for (let [label, icon, url] of pairs)
    url && /^https?:\/\//i.test(url) && out.push({ label, url, icon });
  return out;
}
var BUTTON_FALLBACK_LABEL = {
  conference_page: "View the conference",
  apply_page: "Continue my application",
  documents: "View my conference",
  custom: "Open link",
  chair_invite_accept: "Accept the invitation",
  organizer_invite_accept: "Accept the invitation",
  signup_page: "Create my account",
  import_claim: "View my invitation",
  add_to_calendar: "Add to my calendar"
};
function buildPreheader(blocks, ctx) {
  let paragraphs = blocks.filter(
    (b) => b.type === "paragraph" && !!b.content.trim()
  );
  if (paragraphs.length === 0) return "";
  let isList = (c) => {
    let lines = c.split(`
`).map((l) => l.trim()).filter(Boolean);
    return lines.length >= 2 && lines.every((l) => /^[-•]\s+/.test(l));
  }, body = paragraphs.filter((p) => (p.variant ?? "body") !== "heading"), pool = body.length > 0 ? body : paragraphs, chosen = pool.find((p) => !isList(p.content)) ?? pool[0], raw = stripInlineMarks(resolveTokens(chosen.content, ctx)).replace(/⚠(\w+)⚠/g, ""), flat = (isList(chosen.content) ? raw.split(`
`).map((l) => l.trim().replace(/^[-•]\s+/, "")).filter(Boolean).join(" \xB7 ") : raw).replace(/\s+/g, " ").trim().replace(/^(?:hi|hello|hey|dear)\b[^,.!?]{0,60},\s*(?=\S)/i, "").replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  return flat ? flat.length > 140 ? `${flat.slice(0, 137).trimEnd()}…` : flat : "";
}
function renderEmailHtml({
  blocks,
  conference,
  ctx,
  chairInviteToken,
  organizerInviteToken,
  importClaimToken,
  variant = "broadcast",
  media,
  event,
  isDefault
}) {
  return renderEmailCardHtml({ blocks, conference, ctx, chairInviteToken, organizerInviteToken, importClaimToken, variant, media, event, isDefault });
}

// event-emails/lib/currencies.ts
var CURRENCIES = [
  { code: "USD", symbol: "$" },
  { code: "EUR", symbol: "€" },
  { code: "GBP", symbol: "\xA3" },
  { code: "AED", symbol: "AED" },
  { code: "ARS", symbol: "AR$" },
  { code: "AUD", symbol: "A$" },
  { code: "BDT", symbol: "৳" },
  { code: "BHD", symbol: "BD" },
  { code: "BRL", symbol: "R$" },
  { code: "CAD", symbol: "C$" },
  { code: "CHF", symbol: "Fr" },
  { code: "CLP", symbol: "CLP$" },
  { code: "CNY", symbol: "\xA5" },
  { code: "COP", symbol: "COL$" },
  { code: "CZK", symbol: "Kč" },
  { code: "DKK", symbol: "kr" },
  { code: "DZD", symbol: "DA" },
  { code: "EGP", symbol: "E\xA3" },
  { code: "GHS", symbol: "GH₵" },
  { code: "HKD", symbol: "HK$" },
  { code: "HUF", symbol: "Ft" },
  { code: "IDR", symbol: "Rp" },
  { code: "ILS", symbol: "₪" },
  { code: "INR", symbol: "₹" },
  { code: "JOD", symbol: "JD" },
  { code: "JPY", symbol: "\xA5" },
  { code: "KES", symbol: "KSh" },
  { code: "KRW", symbol: "₩" },
  { code: "KWD", symbol: "KD" },
  { code: "LKR", symbol: "Rs" },
  { code: "MAD", symbol: "DH" },
  { code: "MXN", symbol: "$" },
  { code: "MYR", symbol: "RM" },
  { code: "NGN", symbol: "₦" },
  { code: "NOK", symbol: "kr" },
  { code: "NPR", symbol: "रू" },
  { code: "NZD", symbol: "NZ$" },
  { code: "OMR", symbol: "OMR" },
  { code: "PEN", symbol: "S/" },
  { code: "PHP", symbol: "₱" },
  { code: "PKR", symbol: "₨" },
  { code: "PLN", symbol: "zł" },
  { code: "QAR", symbol: "QR" },
  { code: "RON", symbol: "lei" },
  { code: "RUB", symbol: "₽" },
  { code: "SAR", symbol: "﷼" },
  { code: "SEK", symbol: "kr" },
  { code: "SGD", symbol: "S$" },
  { code: "THB", symbol: "฿" },
  { code: "TND", symbol: "DT" },
  { code: "TRY", symbol: "₺" },
  { code: "TZS", symbol: "TSh" },
  { code: "UGX", symbol: "USh" },
  { code: "VND", symbol: "₫" },
  { code: "ZAR", symbol: "R" }
], BY_CODE = Object.fromEntries(CURRENCIES.map((c) => [c.code, c]));
function currencySymbol(code) {
  return code ? BY_CODE[code.toUpperCase()]?.symbol ?? code : "";
}

// event-emails/lib/utils.ts
function formatFeeAmount(amount) {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}
function formatFee(amount, currency) {
  return `${currencySymbol(currency)}${formatFeeAmount(amount)}`;
}

// event-emails/lib/finance.ts
function activeFeePhase(phases, today = new Date()) {
  if (!phases || phases.length === 0) return null;
  let iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return phases.find((p) => p.start_date && p.end_date && p.start_date <= iso && iso <= p.end_date) ?? null;
}
function activePhaseFee(roleConfig, today = new Date()) {
  let phase = activeFeePhase(roleConfig.fee_phases, today);
  return { amount: phase ? Number(phase.amount) : roleConfig.fee_amount ?? 0, phase };
}

// event-emails/lib/emailDelivery.ts
async function triggerEmailDelivery(supabase) {
  try {
    let { data, error } = await supabase.functions.invoke("send-emails");
    if (error)
      return console.error("[emailDelivery] send-emails invocation failed:", error), { sent: 0, failed: 0 };
    let result = data;
    return { sent: result?.sent ?? 0, failed: result?.failed ?? 0 };
  } catch (err) {
    return console.error("[emailDelivery] send-emails invocation threw:", err), { sent: 0, failed: 0 };
  }
}

// event-emails/lib/defaultEmails.ts
var VIEW_CONFERENCE_BUTTON = { type: "button", label: "View my conference", destination: "documents" }, ADD_TO_CALENDAR_BUTTON = { type: "button", label: "Add the dates to my calendar", destination: "add_to_calendar" }, DEFAULT_EVENT_EMAILS = {
  // 8 Nov 2026: copies of src/lib/defaultEmails.ts (prompt 27) for the events the
  // database now releases through this queue (email_followups): without them an
  // organiser on our default copy got nothing ("sent-default; queued 0").
  application_accepted: {
    subject: "You're in! Your {{conference_name}} application has been accepted",
    blocks: [
      { type: "paragraph", variant: "heading", content: "You're in" },
      { type: "paragraph", content: "Hi {{delegate_name}},\n\nYour application to {{conference_name}} as a {{role}} has been accepted. We're glad to have you with us.\n\nYour committee allocation, any fee you owe, and the documents your chairs publish all live in one place. Open your conference view to see where things stand." },
      VIEW_CONFERENCE_BUTTON
    ]
  },
  payment_available: {
    subject: "Payment is now open for {{conference_name}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Your fee is ready to pay" },
      { type: "paragraph", content: "Hi {{delegate_name}},\n\nPayment for your registration at {{conference_name}} is now open." },
      { type: "facts", items: [
        { label: "Amount due", value: "{{fee}}" },
        { label: "Registered as", value: "{{role}}" }
      ] },
      { type: "paragraph", content: "You can pay any time before the conference. Open your conference view for the payment details the organizing team has set." },
      VIEW_CONFERENCE_BUTTON
    ]
  },
  fee_waived: {
    subject: "Your {{conference_name}} fee has been waived",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Your fee has been waived" },
      { type: "paragraph", content: "Hi {{delegate_name}},\n\nThe organizing team has waived your registration fee for {{conference_name}}. Your place is unaffected, and we look forward to seeing you there." },
      { type: "facts", items: [
        { label: "Amount due", value: "Nothing further to pay" },
        { label: "Registered as", value: "{{role}}" }
      ] },
      VIEW_CONFERENCE_BUTTON,
      { type: "paragraph", variant: "small", content: "Keep this email as your confirmation. If your conference view still shows a balance in a day or two, reply and ask the team to check." }
    ]
  },
  spot_received: {
    subject: "Your fee has been covered: {{conference_name}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Your fee has been covered" },
      { type: "paragraph", content: "Hi {{delegate_name}},\n\nYour delegation has paid your ticket for {{conference_name}}, so there is nothing left for you to pay." },
      { type: "facts", items: [
        { label: "Amount due", value: "Nothing to pay" },
        { label: "Paid by", value: "{{delegation_name}}" },
        { label: "Registered as", value: "{{role}}" }
      ] },
      VIEW_CONFERENCE_BUTTON
    ]
  },
  // v4 (9 Dec 2026, Christian): sent 2 hours after a delegation stops covering someone, dropped if covered again.
  spot_lost: {
    subject: "You have a fee to pay: {{conference_name}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "You have a fee to pay" },
      { type: "paragraph", content: "Hi {{delegate_name}},\n\nYour delegation is no longer covering your ticket for {{conference_name}}, so you now have a pending fee. Your place is not affected.\n\nYou can pay it from your conference view." },
      { type: "facts", items: [
        { label: "Amount due", value: "{{fee}}" },
        { label: "Delegation", value: "{{delegation_name}}" },
        { label: "Registered as", value: "{{role}}" }
      ] },
      VIEW_CONFERENCE_BUTTON
    ]
  },
  payment_received: {
    subject: "Payment received: {{conference_name}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Payment received" },
      { type: "paragraph", content: `Hi {{delegate_name}},

Your registration for {{conference_name}} is fully settled. Thank you.` },
      { type: "facts", items: [
        { label: "Dates", value: "{{conference_dates}}" },
        { label: "Role", value: "{{role}}" },
        { label: "Committee", value: "{{committee}}" },
        { label: "Delegation", value: "{{delegation_name}}" },
        { label: "Amount paid", value: "{{fee}}" }
      ] },
      VIEW_CONFERENCE_BUTTON,
      ADD_TO_CALENDAR_BUTTON,
      { type: "paragraph", variant: "small", content: "Keep this email as your confirmation of payment." }
    ]
  },
  document_shared: {
    subject: "New document: {{document_title}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "A new document for you" },
      { type: "paragraph", content: `Hi {{delegate_name}},

{{conference_name}} shared a document with you: **{{document_title}}**.` },
      { type: "button", label: "Open on Gavelling", destination: "documents" }
    ]
  },
  document_return_requested: {
    subject: "Please send back: {{document_title}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Please send this back" },
      { type: "paragraph", content: `Hi {{delegate_name}},

{{conference_name}} shared **{{document_title}}** and asks you to send it back, filled in or signed.` },
      { type: "facts", items: [{ label: "Due", value: "{{document_due}}" }] },
      { type: "paragraph", content: "Download it, fill it in, then upload your copy on Gavelling." },
      { type: "button", label: "Open on Gavelling", destination: "documents" }
    ]
  },
  document_return_accepted: {
    subject: "Accepted: {{document_title}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Your copy was accepted" },
      { type: "paragraph", content: `Hi {{delegate_name}},

{{conference_name}} accepted the copy of **{{document_title}}** you sent. There is nothing more to do.` },
      { type: "button", label: "Open on Gavelling", destination: "documents" }
    ]
  },
  document_return_sent_back: {
    subject: "Please send {{document_title}} again",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Your copy was sent back" },
      { type: "paragraph", content: `Hi {{delegate_name}},

{{conference_name}} looked at the copy of **{{document_title}}** you sent and asked for a new one.` },
      { type: "facts", items: [{ label: "Their note", value: "{{review_note}}" }] },
      { type: "paragraph", content: "Upload a new copy on Gavelling." },
      { type: "button", label: "Upload a new copy", destination: "documents" }
    ]
  },
  document_return_reminder: {
    subject: "Reminder: {{document_title}} is due {{days_left}}",
    blocks: [
      { type: "paragraph", variant: "heading", content: "Due {{days_left}}" },
      { type: "paragraph", content: `Hi {{delegate_name}},

{{conference_name}} is still waiting for your copy of **{{document_title}}**.` },
      { type: "facts", items: [{ label: "Due", value: "{{document_due}}" }] },
      { type: "button", label: "Send it back", destination: "documents" }
    ]
  },
};
// The versions chairs and the team read (AUDIENCE_EVENT_EMAILS in src/lib/defaultEmails.ts).
var CHAIR_BUTTON = { type: "button", label: "Open my chair page", destination: "documents" }, CHAIR_ACCEPTED = {
  subject: "You're chairing {{committee}} at {{conference_name}}",
  blocks: [
    { type: "paragraph", variant: "heading", content: "You're chairing {{committee}}" },
    { type: "paragraph", content: "Hi {{delegate_name}},\n\n{{conference_name}} has accepted you as a chair, and this is your committee." },
    { type: "facts", items: [
      { label: "Your committee", value: "{{committee}}", iconFrom: "committee" },
      { label: "Dates", value: "{{conference_dates}}" }
    ] },
    { type: "paragraph", content: "Your chair page has the committee, its documents and your delegates. The code and password for your room appear there closer to the day." },
    CHAIR_BUTTON
  ]
}, CHAIR_ACCEPTED_WAITING = {
  subject: "You're chairing at {{conference_name}}",
  blocks: [
    { type: "paragraph", variant: "heading", content: "You're chairing" },
    { type: "paragraph", content: "Hi {{delegate_name}},\n\n{{conference_name}} has accepted you as a chair.\n\nYou haven't been assigned a committee yet. The organizing team is still deciding, and we'll email you as soon as they choose yours." },
    CHAIR_BUTTON
  ]
}, TEAM_ACCEPTED = {
  subject: "You're on the team at {{conference_name}}",
  blocks: [
    { type: "paragraph", variant: "heading", content: "You're on the team" },
    { type: "paragraph", content: "Hi {{delegate_name}},\n\n{{conference_name}} has accepted your application, and you're now part of the team.\n\nThe organizers will tell you what comes next. Your conference page keeps everything they share with you in one place." },
    { type: "facts", items: [
      { label: "Your role", value: "{{role}}" },
      { label: "Dates", value: "{{conference_dates}}" }
    ] },
    VIEW_CONFERENCE_BUTTON
  ]
};
function getDefaultEventEmail(eventKey, role, hasCommittee) {
  if (eventKey === "chair_accepted" || (eventKey === "application_accepted" && role === "chair")) return hasCommittee ? CHAIR_ACCEPTED : CHAIR_ACCEPTED_WAITING;
  if (eventKey === "application_accepted" && (role === "secretariat" || role === "staff")) return TEAM_ACCEPTED;
  return DEFAULT_EVENT_EMAILS[eventKey] ?? null;
}

// event-emails/lib/slotGroups.ts
function parseGroups(raw) {
  if (!Array.isArray(raw)) return [];
  let out = [];
  for (let g2 of raw)
    !g2 || typeof g2.id != "string" || typeof g2.name != "string" || out.push({
      id: g2.id,
      name: g2.name,
      logo_url: typeof g2.logo_url == "string" && g2.logo_url ? g2.logo_url : null,
      color: typeof g2.color == "string" && g2.color ? g2.color : null
    });
  return out;
}
function isIsoCode(code) {
  return /^[A-Za-z]{2}$/.test(code);
}
function slotArtKey(conferenceCommitteeId, countryCode) {
  return `${conferenceCommitteeId}|${countryCode}`;
}
async function loadSlotArtIndex(supabase, conferenceCommitteeIds) {
  let index = new Map();
  if (conferenceCommitteeIds.length === 0) return index;
  let ids = [...new Set(conferenceCommitteeIds)], [{ data: ccRows }, { data: slotRows }] = await Promise.all([
    supabase.from("conference_committees").select("id, groups").in("id", ids),
    supabase.from("committee_country_slots").select("conference_committee_id, country_code, logo_url, group_id").in("conference_committee_id", ids).or("logo_url.not.is.null,group_id.not.is.null")
  ]), groupsByCc = new Map();
  for (let r of ccRows ?? []) groupsByCc.set(r.id, parseGroups(r.groups));
  for (let s of slotRows ?? []) {
    let g2 = s.group_id ? groupsByCc.get(s.conference_committee_id)?.find((x) => x.id === s.group_id) ?? null : null;
    index.set(slotArtKey(s.conference_committee_id, s.country_code), {
      logoUrl: s.logo_url ?? null,
      groupId: s.group_id ?? null,
      groupName: g2?.name ?? null,
      groupLogoUrl: g2?.logo_url ?? null,
      groupColor: g2?.color ?? null
    });
  }
  return index;
}
function artFromIndex(entry, countryCode) {
  return entry?.logoUrl ? { kind: "logo", url: entry.logoUrl, label: countryCode } : entry?.groupLogoUrl ? { kind: "logo", url: entry.groupLogoUrl, label: entry.groupName ?? countryCode } : isIsoCode(countryCode) ? { kind: "flag", code: countryCode.toUpperCase() } : { kind: "none" };
}

// event-emails/lib/friendlyError.ts
function friendlyError(_e, fallback) {
  return fallback;
}

// event-emails/lib/conferenceDates.ts
var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function parseDateOnly(value) {
  if (!value) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value.trim());
  if (!m) return null;
  let y = +m[1], mo = +m[2] - 1, d = +m[3];
  return mo < 0 || mo > 11 || d < 1 || d > 31 ? null : { y, m: mo, d };
}
function formatConferenceDates(start, end, options = {}) {
  let { style = "dmy", months = MONTHS_SHORT, fallback = "TBD" } = options, s = parseDateOnly(start);
  if (!s) return fallback;
  let e = parseDateOnly(end) ?? s, month = (p) => months[p.m], single = s.y === e.y && s.m === e.m && s.d === e.d, sameMonth = s.y === e.y && s.m === e.m;
  if (style === "md")
    return single ? `${month(s)} ${s.d}` : `${month(s)} ${s.d} – ${month(e)} ${e.d}`;
  if (style === "dm-upper") {
    let up = (p) => month(p).toUpperCase();
    return single ? `${s.d} ${up(s)}` : sameMonth ? `${s.d}–${e.d} ${up(s)}` : `${s.d} ${up(s)} – ${e.d} ${up(e)}`;
  }
  if (single) return `${s.d} ${month(s)} ${s.y}`;
  if (sameMonth) {
    let dash = style === "dmy-end-year-spaced" ? " – " : "–";
    return `${s.d}${dash}${e.d} ${month(s)} ${s.y}`;
  }
  return s.y === e.y ? `${s.d} ${month(s)} – ${e.d} ${month(e)} ${e.y}` : style === "dmy" ? `${s.d} ${month(s)} ${s.y} – ${e.d} ${month(e)} ${e.y}` : `${s.d} ${month(s)} – ${e.d} ${month(e)} ${e.y}`;
}

// event-emails/lib/emailEvents.ts
var EVENT_REGISTRY = [
  { key: "payment_received", label: "Payment Received", description: "Sent when a delegate is marked paid.", defaultDelivery: "immediate" },
  { key: "document_shared", label: "Document shared", description: "Sent when organisers share a document and choose to email the people it is for.", defaultDelivery: "immediate" },
  { key: "document_return_requested", label: "Document to send back", description: "Sent when organisers share a document people must send back, and choose to email them.", defaultDelivery: "immediate" },
  { key: "document_return_accepted", label: "Returned copy accepted", description: "Sent when organisers accept a copy someone sent back.", defaultDelivery: "immediate" },
  { key: "document_return_sent_back", label: "Returned copy sent back", description: "Sent when organisers send a copy back with a note.", defaultDelivery: "immediate" },
  { key: "document_return_reminder", label: "Document due reminder", description: "Sent 3 days before a send-back document is due and on the day, to people who have not sent it.", defaultDelivery: "immediate" }
];
function getEventLabel(eventKey) {
  return EVENT_REGISTRY.find((e) => e.key === eventKey)?.label ?? eventKey;
}
var NOTIFICATION_CATEGORY = {
  application_accepted: "applications",
  chair_accepted: "applications",
  payment_available: "payments",
  fee_waived: "payments",
  spot_received: "payments",
  spot_lost: "payments",
  payment_received: "payments",
  document_shared: "documents",
  document_return_requested: "documents",
  document_return_accepted: "documents",
  document_return_sent_back: "documents",
  document_return_reminder: "documents"
}, PREFERENCE_FIELD = {
  applications: "notify_email_applications",
  payments: "notify_email_payments",
  documents: "notify_email_documents",
  marketing: "notify_email_conferences",
  requests: "notify_email_reminders"
}, UNRESOLVED_HOLD_EXEMPT = new Set([
  "payment_available",
  "payment_received",
  "fee_waived",
  "aid_approved",
  "aid_denied",
  "session_chair_invite",
  "session_join_invite"
]), ALWAYS_SEND_EVENTS = new Set([
  "committee_chair_invite",
  "organizer_invite",
  "import_join_invite",
  "request_reply"
]);
var ESSENTIAL_DEFAULT_ON_EVENTS = new Set([
  "application_received",
  "application_accepted",
  "application_rejected",
  "allocation_assigned",
  "payment_received",
  "co_delegate_assigned",
  "fee_waived",
  "spot_received",
  "document_shared",
  "document_return_requested",
  "document_return_accepted",
  "document_return_sent_back",
  "document_return_reminder"
]);
function eventOnWhenMissing(eventKey) {
  return !!eventKey && ESSENTIAL_DEFAULT_ON_EVENTS.has(eventKey);
}
function recipientAllowsCategory(category, profiles) {
  return profiles ? profiles[PREFERENCE_FIELD[category]] !== !1 : !0;
}
function recipientAllowsEvent(eventKey, profiles) {
  if (ALWAYS_SEND_EVENTS.has(eventKey)) return !0;
  let category = NOTIFICATION_CATEGORY[eventKey];
  return category ? recipientAllowsCategory(category, profiles) : !0;
}
function hasDraftContent(template) {
  return template ? blocksHaveContent(normalizeBlocks(template.body_blocks, template.body ?? "")) : !1;
}
function roleLabel(role) {
  return {
    delegate: "Delegate",
    chair: "Chair",
    "head-delegate": "Head Delegate",
    "faculty-advisor": "Faculty Advisor",
    observer: "Observer",
    secretariat: "Secretariat",
    staff: "Staff"
  }[role] ?? role;
}
function paymentStatusLabel(status) {
  return status ? { paid: "Paid", unpaid: "Unpaid", waived: "Waived" }[status] ?? status : null;
}
function formatDateRange(start, end) {
  return formatConferenceDates(start, end, { fallback: "TBD" });
}
function resolveFeeToken(role, roleConfigs, conference) {
  let config = roleConfigs.find((rc) => rc.role === role);
  if (config) {
    let { amount } = activePhaseFee({ fee_amount: config.fee_amount, fee_phases: config.fee_phases });
    return formatFee(amount, config.fee_currency ?? conference?.fee_currency ?? "USD");
  }
  return conference?.fee_amount ? formatFee(conference.fee_amount, conference.fee_currency) : null;
}
// A conference with its own chair version (a chair_accepted row): chairs get that one, the rest the general one.
async function splitChairAccepted(supabase, conferenceId, applicationIds, extraCtx, opts) {
  let { data: row, error: rowErr } = await supabase.from("email_templates").select("id").eq("conference_id", conferenceId).eq("event_key", "chair_accepted").maybeSingle();
  if (rowErr) throw rowErr;
  if (!row || applicationIds.length === 0) return null;
  let { data: chairRows, error } = await supabase.from("applications").select("id").in("id", applicationIds).eq("role", "chair");
  if (error) throw error;
  if (!chairRows?.length) return null;
  let chairIds = new Set(chairRows.map((c) => c.id)), rest = applicationIds.filter((id) => !chairIds.has(id));
  let forChairs = await queueEventEmail(supabase, conferenceId, "chair_accepted", [...chairIds], extraCtx, opts);
  if (rest.length === 0) return forChairs;
  let others = await queueEventEmail(supabase, conferenceId, "application_accepted", rest, extraCtx, opts);
  return { ...others, outcome: `${others.outcome} + chairs ${forChairs.outcome}`, queued: (others.queued ?? 0) + (forChairs.queued ?? 0), heldUnresolved: (others.heldUnresolved ?? 0) + (forChairs.heldUnresolved ?? 0) };
}
async function queueEventEmail(supabase, conferenceId, eventKey, applicationIds, extraCtx, opts) {
  if (eventKey === "application_accepted") {
    let split = await splitChairAccepted(supabase, conferenceId, applicationIds, extraCtx, opts);
    if (split) return split;
  }
  let eventLabel = getEventLabel(eventKey), suppress = opts?.suppressIds instanceof Set ? opts.suppressIds : new Set(opts?.suppressIds ?? []), ids = applicationIds.filter((id) => !suppress.has(id));
  if (ids.length === 0) return { outcome: "no-recipients", drafted: !1, eventKey, eventLabel };
  let { data: templateData } = await supabase.from("email_templates").select("id, subject, body, body_blocks, enabled").eq("conference_id", conferenceId).eq("event_key", eventKey).maybeSingle(), template = templateData;
  if (!template && eventOnWhenMissing(eventKey)) {
    await turnOnDefaultEmail(supabase, conferenceId, eventKey);
    let { data: healed } = await supabase.from("email_templates").select("id, subject, body, body_blocks, enabled").eq("conference_id", conferenceId).eq("event_key", eventKey).maybeSingle();
    template = healed;
  }
  if (!template) return { outcome: "unconfigured", drafted: !1, eventKey, eventLabel };
  if (!template.enabled) return { outcome: "off", drafted: !1, eventKey, eventLabel };
  let useDraft = hasDraftContent(template), outcome = useDraft ? "sent-custom" : "sent-default", [{ data: confData }, { data: recipientsData }, { data: roleConfigsData }] = await Promise.all([
    supabase.from("conferences").select("slug, acronym, full_name, start_date, end_date, dates_tbd, city, country, fee_amount, fee_currency, banner_url, logo_url, contact_email, email_theme, instagram_url, facebook_url, tiktok_url, whatsapp_url, website_url, display_secretariat").eq("id", conferenceId).single(),
    supabase.from("applications").select(`
        id, user_id, role, society_id, payment_status,
        societies (name),
        assigned_committee:conference_committees!assigned_committee_id (abbreviation, name, logo_url, topics),
        assigned_committee_id,
        assigned_country_name,
        assigned_country_code,
        profiles (display_name, email, notify_email_applications, notify_email_payments, notify_email_documents, notify_email_conferences),
        invited_email, invited_name
      `).in("id", ids),
    supabase.from("application_role_configs").select("role, fee_amount, fee_currency, fee_phases").eq("conference_id", conferenceId)
  ]), conference = confData, roleConfigs = roleConfigsData ?? [], recipients = (recipientsData ?? []).filter((app) => recipientAllowsEvent(eventKey, app.profiles));
  if (recipients.length === 0) return { outcome, drafted: useDraft, queued: 0, queuedApplicationIds: [], eventKey, eventLabel };
  // A chair's committee is the dais they sit on; most chair applications carry none. A failed read
  // throws, so the queue tries again: never "no committee yet" because we could not look.
  if (recipients.some((app) => app.role === "chair" && app.user_id && !app.assigned_committee)) {
    let { data: daises, error: daisErr } = await supabase.from("conference_committees").select("id, abbreviation, name, logo_url, topics, chair_user_ids").eq("conference_id", conferenceId).order("name");
    if (daisErr) throw daisErr;
    for (let app of recipients) if (app.role === "chair" && app.user_id && !app.assigned_committee)
      app.assigned_committee = (daises ?? []).find((c) => (c.chair_user_ids ?? []).includes(app.user_id)) ?? null;
  }
  // v4 (9 Dec 2026, prompt 59): {{fee}} is what the person still owes from the invoices (money_for_applications),
  // else their own ticket's amount; never the role price. A failed read leaves the token empty (default copy path).
  let feeTokens = new Map();
  try {
    let { data: money } = await supabase.rpc("money_for_applications", { p_application_ids: recipients.map((r) => r.id) });
    for (let m of money ?? []) {
      let owed = Number(m.owed_cents) || 0, tk = Number(m.ticket?.amount_cents) || 0, cur = m.currency || conference?.fee_currency || "USD";
      if (owed > 0) feeTokens.set(m.application_id, formatFee(owed / 100, cur));
      else if (tk > 0) feeTokens.set(m.application_id, formatFee(tk / 100, cur));
    }
  } catch (_e) { feeTokens = new Map(); }
  let seatArt = await loadSlotArtIndex(
    supabase,
    recipients.map((app) => app.assigned_committee_id).filter((id) => !!id)
  ).catch(() => new Map()), seatLogoFor = (app) => {
    if (!app.assigned_committee_id || !app.assigned_country_code) return null;
    let art = artFromIndex(seatArt.get(slotArtKey(app.assigned_committee_id, app.assigned_country_code)), app.assigned_country_code);
    return art.kind === "logo" ? art.url : null;
  }, renderConf = {
    slug: conference?.slug ?? "",
    acronym: conference?.acronym ?? "",
    full_name: conference?.full_name ?? "",
    banner_url: conference?.banner_url ?? null,
    logo_url: conference?.logo_url ?? null,
    contact_email: conference?.contact_email ?? "",
    start_date: conference?.start_date ?? null,
    end_date: conference?.end_date ?? null,
    dates_tbd: conference?.dates_tbd ?? null,
    city: conference?.city ?? null,
    country: conference?.country ?? null,
    instagram_url: conference?.instagram_url ?? null,
    facebook_url: conference?.facebook_url ?? null,
    tiktok_url: conference?.tiktok_url ?? null,
    whatsapp_url: conference?.whatsapp_url ?? null,
    website_url: conference?.website_url ?? null,
    display_secretariat: conference?.display_secretariat ?? null,
    email_theme: conference?.email_theme ?? null
  }, blocks = useDraft ? normalizeBlocks(template.body_blocks, template.body) : [], subjectSource = useDraft ? template.subject : "", flatBody = flattenBlocksToPlainText(blocks, renderConf), heldEmpty = 0, rows = recipients.flatMap((app) => {
    let ctx = {
      delegate_name: app.profiles?.display_name ?? app.invited_name ?? null,
      role: roleLabel(app.role),
      delegation_name: app.societies?.name ?? (app.society_id == null ? "Independent" : null),
      committee: app.assigned_committee?.abbreviation ?? app.assigned_committee?.name ?? null,
      country: app.assigned_country_name ?? null,
      payment_status: paymentStatusLabel(app.payment_status),
      conference_name: conference?.full_name?.trim() || null,
      conference_dates: conference ? formatDateRange(conference.start_date, conference.end_date) : null,
      fee: feeTokens.get(app.id) ?? null,
      ...extraCtx
    };
    let defaultEmail = getDefaultEventEmail(eventKey, app.role, !!ctx.committee), defaultBlocks = defaultEmail?.blocks ?? [], defaultSubject = defaultEmail?.subject ?? "", defaultFlat = flattenBlocksToPlainText(defaultBlocks, renderConf);
    let bodyBlocks = blocks, body = resolveTokens(flatBody, ctx), isDefault = !useDraft;
    body.trim() || (bodyBlocks = defaultBlocks, body = resolveTokens(defaultFlat, ctx), isDefault = !0);
    let subject = emailCardSubject(resolveTokens(isDefault ? defaultSubject : subjectSource, ctx), renderConf, isDefault);
    return subject.trim() || (subject = emailCardSubject(resolveTokens(defaultSubject, ctx), renderConf, !0)), !body.trim() || !subject.trim() ? (heldEmpty++, []) : [{
      conference_id: conferenceId,
      template_id: template.id,
      recipient_application_id: app.id,
      recipient_email: app.profiles?.email ?? app.invited_email ?? null,
      subject,
      body,
      body_html: renderEmailHtml({
        blocks: bodyBlocks,
        conference: renderConf,
        ctx,
        variant: "transactional",
        event: isDefault && eventKey === "application_accepted" && app.role === "chair" ? "chair_accepted" : eventKey,
        isDefault,
        media: {
          countryCode: app.assigned_country_code ?? null,
          committeeEmblem: app.assigned_committee?.logo_url ?? null,
          committeeName: app.assigned_committee?.name ?? null,
          committeeTopic: app.assigned_committee?.topics?.[0] ?? null,
          seatLogo: seatLogoFor(app)
        }
      }),
      status: "pending",
      ...opts?.sendAfter ? { send_after: opts.sendAfter } : {}
    }];
  });
  heldEmpty > 0 && console.warn(`[queueEventEmail] held ${heldEmpty} "${eventKey}" email(s): the copy rendered empty and there is no default to fall back to.`);
  let holdExempt = ALWAYS_SEND_EVENTS.has(eventKey) || UNRESOLVED_HOLD_EXEMPT.has(eventKey), missing = new Set(), sendable = rows.filter((r) => {
    let keys = [
      ...r.subject.matchAll(new RegExp(UNRESOLVED_MARKER_PATTERN)),
      ...r.body_html.matchAll(new RegExp(UNRESOLVED_MARKER_PATTERN))
    ].map((m) => m[1]);
    for (let k of keys) missing.add(k);
    return keys.length === 0 || holdExempt;
  }), heldUnresolved = rows.length - sendable.length;
  let unresolvedFields = [...missing].sort();
  if (sendable.length === 0)
    return { outcome, drafted: useDraft, queued: 0, queuedApplicationIds: [], eventKey, eventLabel, heldUnresolved, unresolvedFields, heldEmpty };
  let { error } = await supabase.from("email_outbox").insert(sendable);
  return error ? (console.error(`[queueEventEmail] email_outbox insert failed for "${eventKey}" (${sendable.length} row${sendable.length === 1 ? "" : "s"}):`, error.message), { outcome: "insert-failed: " + error.message, drafted: useDraft, queued: 0, queuedApplicationIds: [], eventKey, eventLabel, heldUnresolved, unresolvedFields, heldEmpty }) : (opts?.sendAfter || triggerEmailDelivery(supabase), {
    outcome,
    drafted: useDraft,
    queued: sendable.length,
    queuedApplicationIds: sendable.map((r) => r.recipient_application_id),
    eventKey,
    eventLabel,
    heldUnresolved,
    unresolvedFields,
    heldEmpty
  });
}
async function turnOnDefaultEmail(supabase, conferenceId, eventKey) {
  let event = EVENT_REGISTRY.find((e) => e.key === eventKey), { data: existing } = await supabase.from("email_templates").select("id").eq("conference_id", conferenceId).eq("event_key", eventKey).maybeSingle();
  if (existing) {
    let { error: error2 } = await supabase.from("email_templates").update({ enabled: !0 }).eq("id", existing.id);
    return { ok: !error2, error: error2 ? friendlyError(error2, "Could not turn this on.") : void 0 };
  }
  let { error } = await supabase.from("email_templates").insert({
    conference_id: conferenceId,
    event_key: eventKey,
    name: event?.label ?? eventKey,
    subject: "",
    body: "",
    body_blocks: [],
    enabled: !0,
    delivery: event?.defaultDelivery ?? "immediate"
  });
  return { ok: !error, error: error ? friendlyError(error, "Could not turn this on.") : void 0 };
}

// event-emails/index.ts
// event-emails v3 (8 Nov 2026): default copy, preference categories and the default-on
// switch for application_accepted, payment_available, fee_waived and spot_received (Fee
// Covered), which the database now releases through this queue (email_followups,
// prompt 27). Hand-patched on the v2 bundle; the source of truth stays src/lib.
//
// event-emails v2 (12 Oct 2026, Document Uploads): carries five document events
// (document_shared, document_return_requested, document_return_accepted,
// document_return_sent_back, document_return_reminder) and the per-row words in
// event_email_queue.ctx (document_title, document_due, review_note, days_left),
// grouped per (conference, event, ctx). payment_received is unchanged.
// Mirror: the same keys, labels and default copy go into src/lib/emailEvents.ts
// and src/lib/defaultEmails.ts (prompt 110) so organisers can edit them.
//
// event-emails v1 (7 Oct 2026): sends status-change emails FROM THE SERVER.
// Christian: "Payment received is that they go from unpaid to paid." A Postgres
// trigger on applications queues a row in event_email_queue whenever
// payment_status becomes 'paid' (card, proof accepted, organizer mark-paid,
// covered by a delegation ticket). This drains it every minute (cron
// event-email-queue) and renders with the website's own email code
// (src/lib/emailEvents.ts queueEventEmail + emailCard renderer, bundled; only
// the payment_received event is carried). The organizer's on/off switch and
// the recipient's preferences are honoured. email_outbox's
// zz_email_outbox_dedupe_payment_received trigger suppresses a second copy
// within 2 hours. The receipt is a separate email (stripe-webhook,
// review_payment_batch).
var BATCH = 200;
Deno.serve(async (req) => {
  let admin = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { data: sec } = await admin.from("internal_secrets").select("value").eq("name", "cron_edge_secret").maybeSingle();
  if (!sec?.value || req.headers.get("x-cron-secret") !== sec.value)
    return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
  let stale = new Date(Date.now() - 10 * 6e4).toISOString(), { data: cand, error: candErr } = await admin.from("event_email_queue").select("id").is("processed_at", null).or(`claimed_at.is.null,claimed_at.lt.${stale}`).order("created_at", { ascending: !0 }).limit(BATCH);
  if (candErr) return json({ error: candErr.message }, 500);
  if (!cand || cand.length === 0) return json({ ok: !0, processed: 0 });
  let claimTime = new Date().toISOString(), { data: rows, error: claimErr } = await admin.from("event_email_queue").update({ claimed_at: claimTime }).in("id", cand.map((c) => c.id)).is("processed_at", null).or(`claimed_at.is.null,claimed_at.lt.${stale}`).select("id, conference_id, application_id, event_key, ctx");
  if (claimErr) return json({ error: claimErr.message }, 500);
  let groups = new Map();
  for (let r of rows ?? []) {
    let ctx = r.ctx && typeof r.ctx == "object" && !Array.isArray(r.ctx) ? r.ctx : {}, ctxKey = JSON.stringify(Object.keys(ctx).sort().map((key) => [key, String(ctx[key] ?? "")])), k = `${r.conference_id}|${r.event_key}|${ctxKey}`, g2 = groups.get(k) ?? { conf: r.conference_id, event: r.event_key, ctx: Object.fromEntries(Object.entries(ctx).map(([key, v]) => [key, v == null ? "" : String(v)])), ids: [], appIds: [] };
    g2.ids.push(r.id), g2.appIds.includes(r.application_id) || g2.appIds.push(r.application_id), groups.set(k, g2);
  }
  let processed = 0;
  for (let g2 of groups.values()) {
    let note;
    try {
      let res = await queueEventEmail(admin, g2.conf, g2.event, g2.appIds, g2.ctx);
      note = `${res.outcome}; queued ${res.queued ?? 0}` + (res.heldUnresolved ? `; held ${res.heldUnresolved}` : "");
    } catch (e) {
      note = `error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 500), console.error("event-emails group failed", g2.conf, g2.event, note);
      continue;
    }
    await admin.from("event_email_queue").update({ processed_at: new Date().toISOString(), result: note }).in("id", g2.ids), processed += g2.ids.length;
  }
  return json({ ok: !0, processed });
});
function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
