"""
Builds the November 2026 email (campaign november-2026), from Peter and Christian.

    python3 scripts/newsletter/nov-2026.py   ->  out/nov-2026.html, out/nov-2026.txt
    node scripts/newsletter/publish.mjs nov-2026 november-2026

Layout: one 560 px column. Picture rows are a strict 270 | 20 | 270 grid (picture
left or right), built from inline-block divs with Outlook ghost tables so they
stack on phones, picture first. Every picture is drawn 540 px wide (2x) from the
live UI (art/allocations.html, jobs.html, sponsors.html, unlimited.html) with the
same 28 px inner padding, so cards line up with the text edge.
"""
import os, re, sys
from urllib.parse import quote

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = ("https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/"
       "session-documents/email-assets/newsletter/nov-2026c/")
WORLDMUN_LOGO = ("https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/conference-assets/"
                 "logos/d9cda4bb-5a39-4882-8812-e83ba8fe0be2-1784159591121.png")
LOGO = "https://gavelling.com/gavelling-lockup.png"
T = "https://gavelling.com/r/{{CLICK_TOKEN}}/"
PAGE = "#EDE7D8"  # Gavelling ivory: the bars either side of the white centre
INK, SOFT, MUTED, GOLD, DEEP_GOLD, FOREST, TINT, LINE = "#1C1410", "#4A4238", "#8C7E6E", "#8A6414", "#B6871F", "#1B3828", "#F6F1E4", "#ECE5D6"
F = "Arial,Helvetica,sans-serif"
SERIF = "Georgia,'Times New Roman',serif"
SUBJECT = "November on Gavelling: sponsorships, your MUN CV and listing your conference"
PREHEADER = "Your Gavelling CV, listing your conference, and chairing at Harvard WorldMUN"


def link(key, label):
    return f'<a href="{T}{key}" style="color:{FOREST};font-weight:bold;text-decoration:underline;">{label}</a>'


def button(href, label):
    """The call to action: a bold, underlined link (Peter, 14 Nov 2026: no buttons)."""
    return (f'<p style="margin:16px 0 0;font-family:{F};font-size:16px;line-height:1.4;">'
            f'<a href="{href}" style="color:{FOREST};font-weight:bold;text-decoration:underline;">{label}</a></p>')


def eyebrow(label):
    return (f'<p style="margin:0 0 8px;font-family:{F};font-size:12px;font-weight:bold;letter-spacing:0.08em;'
            f'text-transform:uppercase;color:{GOLD};">{label}</p>')


def h2(text):
    return f'<p style="margin:0 0 10px;font-family:{F};font-size:22px;line-height:1.25;font-weight:bold;color:{INK};">{text}</p>'


def para(text, last=False):
    return f'<p style="margin:0 0 {0 if last else 12}px;font-family:{F};font-size:15px;line-height:1.6;color:{SOFT};">{text}</p>'


def img(name, alt, w, base=None):
    return (f'<img src="{base or IMG}{name}" width="{w}" alt="{alt}" style="display:block;width:100%;max-width:{w}px;'
            f'height:auto;border:0;border-radius:16px;">')


def split(picture, alt, body, right=False, total=560, pic_w=270, gap=20):
    """pic | gap | text. Picture first in the source (first on phones); dir=rtl puts it on the right."""
    txt_w = total - pic_w
    d = ' dir="rtl"' if right else ''
    pad = f"padding:0 0 0 {gap}px;" if not right else f"padding:0 {gap}px 0 0;"
    pic = (f'<div class="stack" style="display:inline-block;width:100%;max-width:{pic_w}px;vertical-align:middle;" dir="ltr">'
           f'{img(picture, alt, pic_w)}</div>')
    txt = (f'<div class="stack" style="display:inline-block;width:100%;max-width:{txt_w}px;vertical-align:middle;text-align:left;" dir="ltr">'
           f'<div class="colpad" style="{pad}">{body}</div></div>')
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
            f'<td{d} style="font-size:0;text-align:left;">'
            f'<!--[if mso]><table role="presentation" width="{total}" cellpadding="0" cellspacing="0"{d}><tr>'
            f'<td width="{pic_w}" valign="middle" dir="ltr"><![endif]-->{pic}'
            f'<!--[if mso]></td><td width="{txt_w}" valign="middle" dir="ltr"><![endif]-->{txt}'
            f'<!--[if mso]></td></tr></table><![endif]--></td></tr></table>')


def stats(items):
    cells = "".join(
        f'<td width="33%" valign="top" style="padding:0 {12 if i < len(items) - 1 else 0}px 0 0;">'
        f'<p style="margin:0;font-family:{F};font-size:30px;line-height:1.1;font-weight:bold;color:{FOREST};">{big}</p>'
        f'<p style="margin:6px 0 0;font-family:{F};font-size:13px;line-height:1.45;color:{SOFT};">{small}</p></td>'
        for i, (big, small) in enumerate(items))
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;"><tr>{cells}</tr></table>'


def rule():
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>'
            f'<td style="padding:40px 0;"><div style="border-top:1px solid {LINE};font-size:0;line-height:0;">&nbsp;</div></td></tr></table>')


# ── Sections ────────────────────────────────────────────────────────────────
s1 = split(
    "allocations.jpg",
    "Gavelling Smart Allocations: three applicants with their suggested country and committee, a match score and the reasons, each with an Assign button",
    eyebrow("For organisers")
    + h2("Running a conference? List it with us")
    + para("Organisers pay nothing and there is no platform fee. Delegate payments go straight into your own account, by card or bank transfer.")
    + para("Applications, smart allocations, position papers, study guides, awards and a live room for every committee all sit in one place. Your page comes in your own colours and is listed on Explore.", last=True)
    + button(T + "organise", "List your conference"),
)

s2 = (eyebrow("For verified conferences")
      + h2("300+ sponsors, yours with the blue checkmark")
      + para("We put together a directory of over 300 companies and brands that have sponsored or partnered with MUN conferences: what they do, where they are and which conferences they backed. Every verified conference gets it from us. Here is a sneak peek.", last=True)
      + f'<div style="margin:20px 0 0;">{img("sponsors.jpg", "A peek at the Gavelling MUN sponsor directory in Google Sheets: Red Bull, Hilton, Lufthansa, Domino&#39;s Pizza and Turkish Airlines with the MUN conferences they sponsored, the rest unlocked by the blue checkmark", 560, IMG.replace("nov-2026c/", "nov-2026d/"))}</div>'
      + stats([("300+", "companies and brands that backed a MUN"), ("227", "working across two or more continents"), ("41", "universities that recruit internationally")])
      + f'<div style="margin:22px 0 0;">{para("The checkmark comes with finishing the seven setup steps on your conference dashboard.", last=True)}</div>'
      + button(T + "checkmark", "Get the blue checkmark for your conference"))

s3 = split(
    "worldmun-apply-2.jpg",
    "The Harvard WorldMUN 2027 Assistant Chair application on Gavelling, open on a phone",
    eyebrow("For chairs")
    + f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;"><tr>'
      f'<td style="vertical-align:middle;padding:0 12px 0 0;"><img src="{WORLDMUN_LOGO}" width="44" height="44" alt="Harvard WorldMUN logo" style="display:block;width:44px;height:44px;border:0;border-radius:50%;"></td>'
      f'<td style="vertical-align:middle;font-family:{F};"><p style="margin:0;font-size:14px;line-height:1.35;">{link("worldmun", "Harvard WorldMUN 2027")}</p>'
      f'<p style="margin:2px 0 0;font-size:13px;line-height:1.4;color:{SOFT};">Riga, Latvia &middot; 14 to 18 March 2027</p></td></tr></table>'
    + h2("Chair at Harvard WorldMUN")
    + para(f"Assistant Chair applications are open on Gavelling until 23 November, for all ten committees. You will find every one on the {link('jobs', 'Job Board')}.")
    + para(f"While you are there, {link('cv', 'complete your MUN CV')}: when you apply for a chair or secretariat role, it fills in what it can, and with Open to team roles on, organisers can find you.", last=True)
    + button(T + "worldmun-chair", "Apply to chair at WorldMUN"),
    right=True,
)

s4_body = (eyebrow("For everyone")
           + h2("How are you liking Gavelling?")
           + para("Reply to this email: it comes straight to the two of us. Tell us what works, what doesn't, and send us pictures from your committee if you have them.")
           + para("We will give a few of you Gavelling Unlimited for free.", last=True)
           + button("mailto:info@gavelling.com?subject=" + quote("Our feedback on Gavelling"), "Reply to us with your feedback"))
s4 = (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:{TINT};border-radius:20px;"><tr>'
      f'<td style="padding:24px;">'
      + split("unlimited.jpg", "The Gavelling Unlimited plan: apply to as many conferences as you like, premium MUN guides, applications shown first to organizers and job alerts",
              s4_body, total=512, pic_w=226)
      + '</td></tr></table>')

page = f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>{SUBJECT}</title>
<style>
@media (max-width:600px){{
  .pad{{padding:12px 8px!important}}
  .card{{padding:24px 18px!important;border-radius:16px!important}}
  .h1{{font-size:28px!important}}
  .stack{{max-width:100%!important}}
  .colpad{{padding:22px 0 0!important}}
}}
</style></head>
<body style="margin:0;padding:0;background:{PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{PREHEADER}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{PAGE}" style="background:{PAGE};"><tr>
<td class="pad" align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:624px;background:#ffffff;border-radius:20px;box-shadow:0 1px 2px rgba(27,56,40,.06),0 12px 32px rgba(27,56,40,.08);"><tr>
<td class="card" style="padding:36px 32px;font-family:{F};font-size:15px;line-height:1.6;color:{INK};text-align:left;">

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 30px;"><tr>
    <td style="vertical-align:middle;"><a href="{T}home" style="text-decoration:none;"><img src="{LOGO}" width="140" alt="Gavelling" style="display:block;width:140px;height:auto;border:0;"></a></td>
    <td align="right" style="vertical-align:middle;font-family:{F};font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:{GOLD};">November 2026</td>
  </tr></table>

  <h1 class="h1" style="margin:0 0 14px;font-family:{F};font-size:32px;line-height:1.15;font-weight:bold;color:{INK};">A few things from us this <span style="font-family:{SERIF};font-style:italic;font-weight:normal;color:{DEEP_GOLD};">November</span></h1>
  <p style="margin:0;font-family:{F};font-size:16px;line-height:1.6;color:{SOFT};">Hi, it's Peter and Christian, the two of us behind Gavelling. Here is what we have been working on this month, and one question we would love you to answer.</p>
  {rule()}
  {s2}
  {rule()}
  {s1}
  {rule()}
  {s3}
  {rule()}
  {s4}

  <p style="margin:40px 0 0;font-family:{F};font-size:15px;color:{SOFT};">Thanks for being part of this,</p>
  <p style="margin:6px 0 0;font-family:{F};font-size:15px;"><strong style="color:{INK};">Peter and Christian</strong><br><span style="color:{SOFT};">Founders of Gavelling</span></p>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:34px 0 0;border-top:1px solid {LINE};"><tr>
  <td style="padding:16px 0 0;font-family:{F};font-size:12px;line-height:1.6;color:{MUTED};">
    You are getting this because you have a Gavelling account. <a href="{{{{UNSUBSCRIBE_URL}}}}" style="color:{MUTED};">Unsubscribe</a>
  </td></tr></table>

</td></tr></table>
</td></tr></table>
</body></html>
"""

text = f"""Hi, it's Peter and Christian, the two of us behind Gavelling. Here is what we have been working on this month, and one question we would love you to answer.

300+ SPONSORS, YOURS WITH THE BLUE CHECKMARK
We put together a directory of over 300 companies and brands that have sponsored or partnered with MUN conferences: what they do, where they are and which conferences they backed. 227 of them work across two or more continents, and 41 are universities that recruit internationally. Every verified conference gets it from us. The checkmark comes with finishing the seven setup steps on your conference dashboard.
Get the blue checkmark: {T}checkmark

RUNNING A CONFERENCE? LIST IT WITH US
Organisers pay nothing and there is no platform fee. Delegate payments go straight into your own account, by card or bank transfer. Applications, smart allocations, position papers, study guides, awards and a live room for every committee all sit in one place. Your page comes in your own colours and is listed on Explore.
List your conference: {T}organise

CHAIR AT HARVARD WORLDMUN
Harvard WorldMUN 2027 (Riga, Latvia, 14 to 18 March 2027, {T}worldmun) has Assistant Chair applications open on Gavelling until 23 November, for all ten committees. You will find every one on the Job Board: {T}jobs
Apply to chair: {T}worldmun-chair
While you are there, complete your MUN CV ({T}cv): when you apply for a chair or secretariat role, it fills in what it can, and with Open to team roles on, organisers can find you.

HOW ARE YOU LIKING GAVELLING?
Reply to this email: it comes straight to the two of us. Tell us what works, what doesn't, and send us pictures from your committee if you have them. We will give a few of you Gavelling Unlimited for free.

Thanks for being part of this,
Peter and Christian
Founders of Gavelling

Unsubscribe: {{{{UNSUBSCRIBE_URL}}}}
"""

for s in (page, text, SUBJECT, PREHEADER):
    if "—" in s or "–" in s:
        sys.exit("em or en dash in the copy")
open(os.path.join(HERE, "out", "nov-2026.html"), "w").write(page)
open(os.path.join(HERE, "out", "nov-2026.txt"), "w").write(text)
keys = sorted(set(re.findall(r"/r/\{\{CLICK_TOKEN\}\}/([a-z-]+)", page)))
print("out/nov-2026.html", len(page) // 1024, "KB, links:", keys)
