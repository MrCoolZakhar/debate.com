"""
Builds the December 2026 email, from Peter and Christian: the $10,000 advent
calendar, MUNillion and Merry Crisis (Gavelling Crisis on 24 December).

    python3 scripts/newsletter/dec-2026.py   ->  out/dec-2026.html, out/dec-2026.txt
    node scripts/newsletter/render.mjs dec-2026 advent crisis   (the two drawn pictures)
    node scripts/newsletter/publish.mjs dec-2026 december-2026

Same layout as November (nov-2026.py): one 560 px column, ivory bars either side of
a white card, bold underlined links instead of buttons, pictures drawn from the live
UI (art/advent.html, art/crisis.html) plus MUNillion's own share picture.
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# Reuse the November helpers (link, button, eyebrow, h2, para, img, split, stats, rule, colours).
src = open(os.path.join(HERE, "nov-2026.py")).read()
exec(src[: src.index("# ── Sections")])

IMG = ("https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/"
       "session-documents/email-assets/newsletter/dec-2026/")
MUNILLION = "https://gavelling.com/games/munillion-og.jpg"
SUBJECT = "December: Advent Calendar, MUNillion and Merry Crisis"
PREHEADER = "Scratch a card a day for conference vouchers, Unlimited and an engraved gavel"
RED = "#B3261E"


def full(url, alt, w=560):
    return (f'<div style="margin:20px 0 0;"><img src="{url}" width="{w}" alt="{alt}" style="display:block;width:100%;'
            f'max-width:{w}px;height:auto;border:0;border-radius:16px;"></div>')


def bullets(items):
    rows = "".join(
        f'<tr><td valign="top" style="padding:0 10px 10px 0;font-family:{F};font-size:15px;line-height:1.5;color:{FOREST};font-weight:bold;">&bull;</td>'
        f'<td valign="top" style="padding:0 0 10px;font-family:{F};font-size:15px;line-height:1.5;color:{SOFT};"><strong style="color:{INK};">{a}</strong> {b}</td></tr>'
        for a, b in items)
    return f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 0;">{rows}</table>'


# ── Sections ────────────────────────────────────────────────────────────────
PRIZES = [
    ("Conference vouchers", "of $10 and $50 toward your delegate fee at any conference on Gavelling, anywhere in the world"),
    ("A month of Gavelling Unlimited", "added to your account straight away"),
    ("Credits", "to apply to conferences"),
    ("A real gavel", "engraved with the name you choose, sent to your door"),
]

s1 = (eyebrow("1 to 24 December")
      + h2("The advent calendar")
      + para("Every day until Christmas Eve, a new door opens on Gavelling. Sign in, and today&#39;s door is waiting for you on the first page you visit. Behind it is a scratch card: find three of the same and the prize is yours.")
      + para("There are real prizes every day until Christmas Eve:", last=True)
      + bullets(PRIZES)
      + para("Missed a day? Door 1 opens whenever you like, and the red gift button next to your credits brings the calendar back.", last=True)
      + full(IMG + "advent.jpg", "The Gavelling advent calendar: 24 doors with pixel bows, door 1 open, and a scratch card with three matching prizes")
      + button(T + "advent", "Open today&#39;s door"))

s2 = (eyebrow("New: a free daily game")
      + h2("Can you name the one answer nobody else will?")
      + para("MUNillion is our daily Model UN trivia game. Seven questions, 30 seconds each, the same for everyone in the world. You type one answer, and the rarer your correct answer, the more it scores: say the one nobody else thought of and you take The Gavel, 100 points.")
      + para("UN member states, committees, clause openers, Security Council resolutions and MUN conferences. A new set goes live every day at 06:00 UTC, and you do not need an account to play.", last=True)
      + full(MUNILLION, "MUNillion: a pixel UN General Assembly hall and a delegate raising a placard that reads The Gavel, plus 100 points")
      + button(T + "games", "Play today&#39;s MUNillion"))

FEATURES = [
    ("Directives,", "sent in secret by delegates and answered by the backroom, with one reply that can move armies, change resources and break the news at once"),
    ("A live world map", "with fog of war: every cabinet sees only its own territory and what its units can see"),
    ("Breaking news", "that lands as a pop-up in every room it is meant for"),
    ("Resources", "for every cabinet, with a reason and a graph for every change"),
    ("Connected cabinets", "running one crisis together, with meetings the backroom approves"),
    ("One screen for the Crisis Director", "with every room, every directive waiting for a reply and the whole map"),
]

s3 = (eyebrow(f'<span style="color:{RED};">24 December</span>')
      + h2(f'Merry <span style="font-family:{SERIF};font-style:italic;font-weight:normal;color:{RED};">Crisis</span>')
      + para("On Christmas Eve we are releasing Gavelling Crisis, software built only for crisis committees. Everything that usually lives on paper notes, group chats and a whiteboard in the backroom, in one place:", last=True)
      + bullets(FEATURES)
      + full(IMG + "crisis.jpg", "Gavelling Crisis, the Crisis Director's screen for a Cuban Missile Crisis committee: the Caribbean map with naval units, directives waiting for a reply and a breaking news card")
      + f'<div style="margin:22px 0 0;">{para("Running a crisis committee before the 24th? We are trying it with a few conferences first, for free. Reply to this email and tell us about your committee.", last=True)}</div>'
      + button("mailto:info@gavelling.com?subject=Gavelling%20Crisis%20trial", "Ask to try Crisis at your conference"))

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
    <td align="right" style="vertical-align:middle;font-family:{F};font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:{GOLD};">December 2026</td>
  </tr></table>

  <h1 class="h1" style="margin:0 0 14px;font-family:{F};font-size:32px;line-height:1.15;font-weight:bold;color:{INK};">Advent Calendar, MUNillion and Merry <span style="font-family:{SERIF};font-style:italic;font-weight:normal;color:{DEEP_GOLD};">Crisis</span></h1>
  <p style="margin:0;font-family:{F};font-size:16px;line-height:1.6;color:{SOFT};">Hi, it's Peter and Christian. December is our favourite month, so we built three things for it: an advent calendar with real prizes, a daily MUN game, and the software crisis committees have been waiting for, arriving on Christmas Eve.</p>
  {rule()}
  {s1}
  {rule()}
  {s2}
  {rule()}
  {s3}

  <p style="margin:40px 0 0;font-family:{F};font-size:15px;color:{SOFT};">Happy holidays, and good luck with the scratch cards,</p>
  <p style="margin:6px 0 0;font-family:{F};font-size:15px;"><strong style="color:{INK};">Peter and Christian</strong><br><span style="color:{SOFT};">Founders of Gavelling</span></p>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:34px 0 0;border-top:1px solid {LINE};"><tr>
  <td style="padding:16px 0 0;font-family:{F};font-size:12px;line-height:1.6;color:{MUTED};">
    You are getting this because you have a Gavelling account. <a href="{{{{UNSUBSCRIBE_URL}}}}" style="color:{MUTED};">Unsubscribe</a>
  </td></tr></table>

</td></tr></table>
</td></tr></table>
</body></html>
"""

text = f"""Hi, it's Peter and Christian. December is our favourite month, so we built three things for it: an advent calendar with real prizes, a daily MUN game, and the software crisis committees have been waiting for, arriving on Christmas Eve.

THE ADVENT CALENDAR (1 TO 24 DECEMBER)
Every day until Christmas Eve, a new door opens on Gavelling. Sign in, and today's door is waiting for you on the first page you visit. Behind it is a scratch card: find three of the same and the prize is yours.
There are real prizes every day until Christmas Eve:
""" + "".join(f"- {a} {b}\n" for a, b in PRIZES) + f"""Missed a day? Door 1 opens whenever you like, and the red gift button next to your credits brings the calendar back.
Open today's door: {T}advent

CAN YOU NAME THE ONE ANSWER NOBODY ELSE WILL?
MUNillion is our daily Model UN trivia game. Seven questions, 30 seconds each, the same for everyone in the world. You type one answer, and the rarer your correct answer, the more it scores: say the one nobody else thought of and you take The Gavel, 100 points. UN member states, committees, clause openers, Security Council resolutions and MUN conferences. A new set goes live every day at 06:00 UTC, and you do not need an account to play.
Play today's MUNillion: {T}games

MERRY CRISIS (24 DECEMBER)
On Christmas Eve we are releasing Gavelling Crisis, software built only for crisis committees. Everything that usually lives on paper notes, group chats and a whiteboard in the backroom, in one place:
""" + "".join(f"- {a} {b}\n" for a, b in FEATURES) + f"""Running a crisis committee before the 24th? We are trying it with a few conferences first, for free. Reply to this email and tell us about your committee.

Happy holidays, and good luck with the scratch cards,
Peter and Christian
Founders of Gavelling

Unsubscribe: {{{{UNSUBSCRIBE_URL}}}}
"""

for s in (page, text, SUBJECT, PREHEADER):
    if "—" in s or "–" in s:
        sys.exit("em or en dash in the copy")
open(os.path.join(HERE, "out", "dec-2026.html"), "w").write(page)
open(os.path.join(HERE, "out", "dec-2026.txt"), "w").write(text)
keys = sorted(set(re.findall(r"/r/\{\{CLICK_TOKEN\}\}/([a-z-]+)", page)))
print("out/dec-2026.html", len(page) // 1024, "KB, links:", keys)
