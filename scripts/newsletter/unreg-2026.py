"""
Drafts for the people who never made a Gavelling account (14 Nov 2026), in the
November newsletter's style (ivory side bars, white card, 270 | 20 | 270 picture
rows, bold underlined links, signed by Peter and Christian).

    python3 scripts/newsletter/unreg-2026.py   ->  out/unreg/<draft>.html + .txt (merge fields kept)
                                                   out/unreg/<draft>-preview.html (example values filled)

Five drafts:
  prereg        pre-registered before launch, no account (635)
  applicant     imported by an organiser, conference still to come (223)
  chair         invited to chair, conference still to come (45)
  organiser     invited to an organising team, conference still to come (67)
  past          any of the three above whose conference is over (about 390)

Per-recipient merge fields (NOT filled by today's campaign system, see the note to Peter):
  {{CONF_ACRONYM}} {{CONF_NAME}} {{CONF_WHERE_WHEN}} {{CONF_URL}} {{CONF_LOGO}} {{COMMITTEE}}
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
# Reuse the November helpers (link, button, eyebrow, h2, para, img, split, stats, rule, colours).
src = open(os.path.join(HERE, "nov-2026.py")).read()
exec(src[: src.index("# ── Sections")])

BASE = ("https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/"
        "session-documents/email-assets/newsletter/")
U = BASE + "unreg/"           # u-devices.jpg (1120x600), u-dais.jpg (540x720), u-cv.jpg (1120x560)
N = BASE + "nov-2026c/"       # allocations.jpg, worldmun-apply-2.jpg
SPONSORS = BASE + "nov-2026d/sponsors.jpg"
OUT = os.path.join(HERE, "out", "unreg")
os.makedirs(OUT, exist_ok=True)

LINKS = {
    "home": "https://gavelling.com/",
    "signup": "https://gavelling.com/auth/signup",
    "cv": "https://gavelling.com/account/cv",
    "explore": "https://gavelling.com/conferences/explore",
    "sessions": "https://gavelling.com/sessions",
    "worldmun": "https://gavelling.com/conferences/worldmun",
    "worldmun-apply": "https://gavelling.com/conferences/worldmun/apply",
    "worldmun-chair": "https://gavelling.com/conferences/worldmun/apply?role=chair",
}

EXAMPLES = {
    "upcoming": {
        "{{CONF_ACRONYM}}": "PUCPRMUN",
        "{{CONF_NAME}}": "Pontifícia Universidade Católica do Paraná Model United Nations",
        "{{CONF_WHERE_WHEN}}": "Curitiba, Brazil &middot; 27 to 29 November",
        "{{CONF_URL}}": "https://gavelling.com/conferences/pucprmun2026",
        "{{CONF_LOGO}}": "https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/conference-assets/logos/5044a79b-3a29-40f3-9d15-f28eafd23719-1790452014615.png",
        "{{COMMITTEE}}": "the Human Rights Council",
    },
    "past": {
        "{{CONF_ACRONYM}}": "LATAMUN",
        "{{CONF_NAME}}": "Modelo Latinomericano de Naciones Unidas",
        "{{CONF_WHERE_WHEN}}": "Mexico City, Mexico &middot; 10 to 12 October",
        "{{CONF_URL}}": "https://gavelling.com/conferences/modelo-latinomericano-de-naciones-unidas-todo-sobre-rrii-e6s5g",
        "{{CONF_LOGO}}": "https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/conference-assets/logos/c7e75981-7d93-41c9-a46d-30e759ef1eac-1783980360167.png",
        "{{COMMITTEE}}": "",
    },
}


def full(url, alt, w=560):
    return (f'<img src="{url}" width="{w}" alt="{alt}" style="display:block;width:100%;max-width:{w}px;'
            f'height:auto;border:0;border-radius:16px;">')


def split_url(base, name, alt, body, right=False):
    """split() with a picture from another folder."""
    global IMG
    keep, IMG = IMG, base
    try:
        return split(name, alt, body, right=right)
    finally:
        IMG = keep


def conf_row():
    """The conference's own logo, its acronym linked to its page, where and when."""
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;"><tr>'
            f'<td style="vertical-align:middle;padding:0 12px 0 0;"><img src="{{{{CONF_LOGO}}}}" width="48" height="48" alt="{{{{CONF_ACRONYM}}}} logo" style="display:block;width:48px;height:48px;border:0;border-radius:50%;background:#fff;"></td>'
            f'<td style="vertical-align:middle;font-family:{F};"><p style="margin:0;font-size:15px;line-height:1.35;">'
            f'<a href="{{{{CONF_URL}}}}" style="color:{FOREST};font-weight:bold;text-decoration:underline;">{{{{CONF_NAME}}}}</a></p>'
            f'<p style="margin:2px 0 0;font-size:13px;line-height:1.4;color:{SOFT};">{{{{CONF_WHERE_WHEN}}}}</p></td></tr></table>')


def worldmun_row():
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;"><tr>'
            f'<td style="vertical-align:middle;padding:0 12px 0 0;"><img src="{WORLDMUN_LOGO}" width="44" height="44" alt="Harvard WorldMUN logo" style="display:block;width:44px;height:44px;border:0;border-radius:50%;"></td>'
            f'<td style="vertical-align:middle;font-family:{F};"><p style="margin:0;font-size:14px;line-height:1.35;">{link("worldmun", "Harvard WorldMUN 2027")}</p>'
            f'<p style="margin:2px 0 0;font-size:13px;line-height:1.4;color:{SOFT};">Riga, Latvia &middot; 14 to 18 March 2027</p></td></tr></table>')


def page(subject, preheader, kicker, h1, intro, body, reason):
    return f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>{subject}</title>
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
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="{PAGE}" style="background:{PAGE};"><tr>
<td class="pad" align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:624px;background:#ffffff;border-radius:20px;box-shadow:0 1px 2px rgba(27,56,40,.06),0 12px 32px rgba(27,56,40,.08);"><tr>
<td class="card" style="padding:36px 32px;font-family:{F};font-size:15px;line-height:1.6;color:{INK};text-align:left;">

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 30px;"><tr>
    <td style="vertical-align:middle;"><a href="{T}home" style="text-decoration:none;"><img src="{LOGO}" width="140" alt="Gavelling" style="display:block;width:140px;height:auto;border:0;"></a></td>
    <td align="right" style="vertical-align:middle;font-family:{F};font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:{GOLD};">{kicker}</td>
  </tr></table>

  <h1 class="h1" style="margin:0 0 14px;font-family:{F};font-size:32px;line-height:1.15;font-weight:bold;color:{INK};">{h1}</h1>
  {intro}
  {body}

  <p style="margin:40px 0 0;font-family:{F};font-size:15px;color:{SOFT};">See you on Gavelling,</p>
  <p style="margin:6px 0 0;font-family:{F};font-size:15px;"><strong style="color:{INK};">Peter and Christian</strong><br><span style="color:{SOFT};">Founders of Gavelling</span></p>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:34px 0 0;border-top:1px solid {LINE};"><tr>
  <td style="padding:16px 0 0;font-family:{F};font-size:12px;line-height:1.6;color:{MUTED};">
    {reason} <a href="{{{{UNSUBSCRIBE_URL}}}}" style="color:{MUTED};">Unsubscribe</a>
  </td></tr></table>

</td></tr></table>
</td></tr></table>
</body></html>
"""


def gold(word):
    return f'<span style="font-family:{SERIF};font-style:italic;font-weight:normal;color:{DEEP_GOLD};">{word}</span>'


def lead(text):
    return f'<p style="margin:0;font-family:{F};font-size:16px;line-height:1.6;color:{SOFT};">{text}</p>'


INVITED_REASON = "You are getting this because the {{CONF_ACRONYM}} team added this email address on Gavelling."
DRAFTS = {}

# ── 1. Pre-registrants ──────────────────────────────────────────────────────
DRAFTS["prereg"] = dict(
    example="upcoming",
    subject="Your 2 free Gavelling credits end on 30 November",
    preheader="You signed up before we launched. Use them on Harvard WorldMUN, or any conference on Gavelling",
    kicker="For our first sign-ups",
    h1=f"Your 2 credits are still {gold('waiting')}",
    intro=lead("Hi, it's Peter and Christian. You were one of the first people to sign up for Gavelling, before we even launched. As a thank you, your account starts with 2 free credits instead of 1. We are ending that on 30 November, so this is the last time we will mention it."),
    body=(stats([("2", "free credits when you create your account"),
                 ("1", "credit is one application to any conference on Gavelling"),
                 ("0", "credits lost if you are turned down: you get yours back")])
          + button(T + "signup", "Create your account and get your 2 credits")
          + rule()
          + split_url(N, "worldmun-apply-2.jpg", "A Harvard WorldMUN 2027 application on Gavelling, open on a phone",
                      eyebrow("Where to spend one")
                      + worldmun_row()
                      + h2("Apply to Harvard WorldMUN")
                      + para("Delegate applications for Harvard WorldMUN 2027 are open on Gavelling. The price goes up from USD 165 to 195 on 2 December.")
                      + para(f"University students can also apply to be an Assistant Chair until 23 November. Chair applications never use a credit.", last=True)
                      + button(T + "worldmun-apply", "Apply to Harvard WorldMUN"),
                      right=True)
          + rule()
          + eyebrow("Free, with no account")
          + h2("Running a committee at school?")
          + para("Gavelling Sessions run your whole committee from a laptop: roll call, the speakers list, motions, timers and voting, while delegates follow on their phones. It is free, and nobody needs an account.", last=True)
          + f'<div style="margin:20px 0 0;">{full(U + "u-devices.jpg", "A Gavelling committee running on a laptop, with China on the floor at 1:30, and a delegate following on a phone")}</div>'
          + button(T + "sessions", "Start a free session")),
    reason="You are getting this because you pre-registered for Gavelling with this email address.",
)

# ── 2. Imported applicants, conference still to come ────────────────────────
DRAFTS["applicant"] = dict(
    example="upcoming",
    subject="Your place at {{CONF_ACRONYM}} is waiting for you",
    preheader="The {{CONF_ACRONYM}} team added you on Gavelling. Create your account to see your application",
    kicker="{{CONF_ACRONYM}} on Gavelling",
    h1=f"Your place at {{{{CONF_ACRONYM}}}} is {gold('waiting')}",
    intro=(conf_row()
           + lead("Hi, it's Peter and Christian from Gavelling. {{CONF_ACRONYM}} runs its conference on Gavelling, and the team added you with this email address. Your application is already there. It just needs you.")),
    body=(f'<div style="margin:18px 0 0;">'
          + para("Create your account with this same address and it shows up on your page straight away: your committee and country once they are given out, your study guide, your position paper, anything left to pay, and the code for your committee room on the day.", last=True)
          + '</div>'
          + button(T + "signup", "Create your account and see your application")
          + rule()
          + eyebrow("Your MUN CV")
          + h2("Every conference, on one page")
          + para("Your MUN CV lists the conferences you have done, your committees and your awards, on a page you can share with one link. Add {{CONF_ACRONYM}} once it is over.", last=True)
          + f'<div style="margin:20px 0 0;">{full(U + "u-cv.jpg", "A MUN CV on Gavelling: HultMUN 2024, Bicameral Crisis, with the Best Chair award")}</div>'
          + button(T + "cv", "Start your MUN CV")),
    reason=INVITED_REASON,
)

# ── 3. Invited chairs, conference still to come ─────────────────────────────
DRAFTS["chair"] = dict(
    example="upcoming",
    subject="{{CONF_ACRONYM}} invited you to chair",
    preheader="Accept your invitation and your committee room is ready a week before the conference",
    kicker="{{CONF_ACRONYM}} on Gavelling",
    h1=f"You are invited to {gold('chair')}",
    intro=(conf_row()
           + lead("Hi, it's Peter and Christian from Gavelling. The {{CONF_ACRONYM}} team invited you to chair {{COMMITTEE}}, and the invitation is still waiting for you.")),
    body=(f'<div style="margin:18px 0 0;">'
          + para("Create your account with this same address and you will find it under Needs your attention. Accept it and you are on the dais, with your committee room open from 7 days before the conference.", last=True)
          + '</div>'
          + button(T + "signup", "Create your account and accept")
          + rule()
          + split_url(U, "u-dais.jpg", "A committee card on Gavelling with its dais: Sofia Marin, Vice Chair; Peter Zakhar, Chair; Jonas Weber, Rapporteur",
                      eyebrow("For chairs")
                      + h2("Your name on the dais")
                      + para("Delegates see who chairs their committee, with your title under your name: Chair, Vice Chair, Co-Chair or Rapporteur.", last=True))
          + rule()
          + eyebrow("On the day")
          + h2("Your whole committee, on one laptop")
          + para("Roll call, the speakers list, motions, timers and voting, while your delegates follow on their phones. Nothing to install. Try it in a practice room before the conference.", last=True)
          + f'<div style="margin:20px 0 0;">{full(U + "u-devices.jpg", "A Gavelling committee running on a laptop, with China on the floor at 1:30, and a delegate following on a phone")}</div>'
          + button(T + "sessions", "Open a practice room")),
    reason=INVITED_REASON,
)

# ── 4. Invited organisers, conference still to come ─────────────────────────
DRAFTS["organiser"] = dict(
    example="upcoming",
    subject="Join the {{CONF_ACRONYM}} team on Gavelling",
    preheader="Your team invited you to help run {{CONF_ACRONYM}}. The invitation is still open",
    kicker="{{CONF_ACRONYM}} on Gavelling",
    h1=f"Your team is on Gavelling. Join {gold('them')}",
    intro=(conf_row()
           + lead("Hi, it's Peter and Christian from Gavelling. The {{CONF_ACRONYM}} organisers invited you to help run the conference on Gavelling, and the invitation is still open.")),
    body=(f'<div style="margin:18px 0 0;">'
          + para("Create your account with this same address and accept it under Needs your attention. You will see everything your team gives you access to: applications, allocations, payments, documents and the live committee rooms.", last=True)
          + '</div>'
          + button(T + "signup", "Create your account and join the team")
          + rule()
          + split_url(N, "allocations.jpg", "Gavelling Smart Allocations: three applicants with their suggested country and committee, a match score and the reasons, each with an Assign button",
                      eyebrow("For organisers")
                      + h2("Allocations in minutes")
                      + para("Smart Allocations suggests a country and committee for every delegate, with the reasons, and you assign each one with a click.", last=True),
                      right=True)
          + rule()
          + eyebrow("For verified conferences")
          + h2("300+ sponsors, yours with the blue checkmark")
          + para("Every verified conference gets our directory of over 300 companies and brands that have backed MUN conferences. Here is a sneak peek.", last=True)
          + f'<div style="margin:20px 0 0;">{full(SPONSORS, "A peek at the Gavelling MUN sponsor directory: Red Bull, Hilton, Lufthansa, Domino&#39;s Pizza and Turkish Airlines with the MUN conferences they sponsored")}</div>'),
    reason=INVITED_REASON,
)

# ── 5. Anyone above whose conference is over ────────────────────────────────
DRAFTS["past"] = dict(
    example="past",
    subject="After {{CONF_ACRONYM}}: your next conference",
    preheader="Put {{CONF_ACRONYM}} on your MUN CV, and apply to Harvard WorldMUN before prices go up",
    kicker="After {{CONF_ACRONYM}}",
    h1=f"What comes {gold('next')}?",
    intro=(conf_row()
           + lead("Hi, it's Peter and Christian from Gavelling. {{CONF_ACRONYM}} ran on Gavelling, and the team added you with this email address. We hope it was a good one.")),
    body=(rule()
          + eyebrow("Your MUN CV")
          + h2("Put {{CONF_ACRONYM}} on your MUN CV")
          + para("Your MUN CV lists every conference you have done, your committees and your awards, on one page you can share with a link. With Open to team roles on, organisers can find you for chair and secretariat roles.", last=True)
          + f'<div style="margin:20px 0 0;">{full(U + "u-cv.jpg", "A MUN CV on Gavelling: HultMUN 2024, Bicameral Crisis, with the Best Chair award")}</div>'
          + button(T + "cv", "Start your MUN CV")
          + rule()
          + split_url(N, "worldmun-apply-2.jpg", "A Harvard WorldMUN 2027 application on Gavelling, open on a phone",
                      eyebrow("Your next conference")
                      + worldmun_row()
                      + h2("Apply to Harvard WorldMUN")
                      + para("Delegate applications are open on Gavelling, and the price goes up from USD 165 to 195 on 2 December. University students can apply to be an Assistant Chair until 23 November.", last=True)
                      + button(T + "worldmun-apply", "Apply to Harvard WorldMUN"),
                      right=True)
          + rule()
          + para(f"Looking for something closer to home? {link('explore', 'See every conference taking applications')}.", last=True)),
    reason=INVITED_REASON,
)


def to_text(html):
    t = re.sub(r'<div style="display:none[^>]*>.*?</div>', "", html, flags=re.S)
    t = re.sub(r"<head>.*?</head>", "", t, flags=re.S)
    t = re.sub(r'<a href="([^"]+)"[^>]*>(.*?)</a>', lambda m: f"{m.group(2)} ({m.group(1)})" if not m.group(2).startswith("<img") else "", t, flags=re.S)
    t = re.sub(r"<img[^>]*>", "", t)
    t = re.sub(r"</(p|h1|tr|table)>", "\n", t)
    t = re.sub(r"<br>", "\n", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = t.replace("&middot;", "·").replace("&#39;", "'").replace("&nbsp;", " ").replace("&amp;", "&")
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n\s*\n+", "\n\n", t)
    return t.strip() + "\n"


summary = []
for key, d in DRAFTS.items():
    html = page(d["subject"], d["preheader"], d["kicker"], d["h1"], d["intro"], d["body"], d["reason"])
    for s in (html, d["subject"], d["preheader"]):
        if "—" in s or "–" in s:
            sys.exit(f"{key}: em or en dash in the copy")
    text = to_text(html)
    preview = html
    subject = d["subject"]
    for k, v in EXAMPLES[d["example"]].items():
        preview = preview.replace(k, v)
        subject = subject.replace(k, v)
    preview = preview.replace("<title>", f"<title>[{subject}] ", 1)
    open(os.path.join(OUT, f"{key}.html"), "w").write(html)
    open(os.path.join(OUT, f"{key}.txt"), "w").write(text)
    open(os.path.join(OUT, f"{key}-preview.html"), "w").write(preview)
    keys = sorted(set(re.findall(r"/r/\{\{CLICK_TOKEN\}\}/([a-z-]+)", html)))
    missing = [k for k in keys if k not in LINKS]
    summary.append(f"{key}: {len(html)//1024} KB, links {keys}{' MISSING ' + str(missing) if missing else ''}")
print("\n".join(summary))
