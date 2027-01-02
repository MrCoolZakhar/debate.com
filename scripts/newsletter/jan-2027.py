#!/usr/bin/env python3
"""January 2027 newsletter: three complete versions for Peter to choose from (2 Jan 2027). Nothing here sends anything.

   python3 scripts/newsletter/jan-2027-maps.py && python3 scripts/newsletter/jan-2027-art.py     (pictures)
   python3 scripts/newsletter/jan-2027.py             ->  out/jan-2027-<a|b|c>.html and .txt, editions/jan-2027-<a|b|c>.json
   python3 scripts/newsletter/jan-2027.py --preview D ->  the same three, with real links and local pictures, into folder D

a  Draft resolution   the email is a draft resolution
b  Crisis update      the email is a news card from Gavelling Crisis
c  Roll call          the email is a committee in session: MUNIK has the floor, then roll call, then the speakers' list

Before a send: recount PEOPLE (34,321 accounts on 2 Jan 2027, about 240 more a day, so 35,000 passes around 5 January) and host
the pictures (out/jan-2027/*.jpg) where IMG points. The preparation tool, app and course lines wait for Christian's facts."""
import html as H, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PEOPLE = "almost 35,000"          # "more than 35,000" once the count says so; nothing else has to change
COUNTRIES, MEMBERS = 172, 193      # nationalities on profiles that are UN member states, counted 2 Jan 2027
PREVIEW = "--preview" in sys.argv
OUT = Path(sys.argv[sys.argv.index("--preview") + 1]) if PREVIEW else HERE / "out"
IMG = "img/" if PREVIEW else "https://gavelling.com/email/jan-2027/"
LINKS = {"home": "https://gavelling.com/", "munik": "https://gavelling.com/conferences/munik2027", "crisis": "https://gavelling.com/crisis", "guides": "https://gavelling.com/blog"}
F = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
INK, SOFT = "#1C1410", "#4A4238"

def url(k): return LINKS[k] if PREVIEW else f"https://gavelling.com/r/{{{{CLICK_TOKEN}}}}/{k}"
def a(k, text, color=INK): return f'<a href="{url(k)}"{" target=_blank" if PREVIEW else ""} style="color:{color};font-weight:bold;text-decoration:underline;">{text}</a>'
def p(t, size=16, color=SOFT, gap=14, extra=""): return f'<p class="p" style="margin:0 0 {gap}px;font-family:{F};font-size:{size}px;line-height:1.55;color:{color};{extra}">{t}</p>'
def h(t, size=26, color=INK, gap=10): return f'<h2 class="h" style="margin:0 0 {gap}px;font-family:{F};font-size:{size}px;line-height:1.2;font-weight:bold;letter-spacing:-0.02em;color:{color};">{t}</h2>'
def img(name, alt, k=None, r=0, w=600, back="#ffffff", ink=INK):
    t = f'<img src="{IMG}{name}.jpg" alt="{H.escape(alt)}" width="{w}" style="display:block;width:100%;max-width:{w}px;height:auto;border:0;border-radius:{r}px;background:{back};color:{ink};font-family:{F};font-size:15px;line-height:1.45;font-weight:bold;">'
    return f'<a href="{url(k)}"{" target=_blank" if PREVIEW else ""} style="text-decoration:none;color:{ink};">{t}</a>' if k else t
def button(k, text, bg, fg):
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;"><tr><td bgcolor="{bg}" style="background:{bg};border-radius:12px;">'
            f'<a href="{url(k)}"{" target=_blank" if PREVIEW else ""} style="display:inline-block;padding:15px 26px;font-family:{F};font-size:17px;line-height:1.2;font-weight:bold;color:{fg};text-decoration:none;">{text}</a></td></tr></table>')
def row(inner, pad="0 36px", bg=None, cls="pad"): return f'<tr><td class="{cls}"{f" bgcolor={chr(34)}{bg}{chr(34)}" if bg else ""} style="padding:{pad};{f"background:{bg};" if bg else ""}">{inner}</td></tr>'
def gap(n, bg=None): return f'<tr><td height="{n}"{f" bgcolor={chr(34)}{bg}{chr(34)}" if bg else ""} style="height:{n}px;font-size:0;line-height:0;{f"background:{bg};" if bg else ""}">&nbsp;</td></tr>'
def sheet(bg, rows): return f'<tr><td bgcolor="{bg}" style="background:{bg};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{rows}</table></td></tr>'
def sign(line, color=INK, soft=SOFT, ring="#ffffff"):
    face = lambda n, m: f'<img src="{IMG}face-{n}.jpg" alt="" width="52" height="52" style="display:inline-block;width:52px;height:52px;border-radius:50%;border:3px solid {ring};margin-left:{m}px;">'
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding-right:14px;white-space:nowrap;font-size:0;">{face("peter", 0)}{face("christian", -16)}</td>'
            f'<td style="font-family:{F};font-size:16px;line-height:1.4;color:{soft};"><b style="color:{color};">{line}</b><br>Founders of Gavelling</td></tr></table>')

def page(subject, pre, outer, body, width=600, foot="#5B6B76", css="", top=28, credit="Karachi photos: A.Savin, Wikimedia Commons, Free Art License.<br>"):
    fill = "&#847;&zwnj;&nbsp;" * 120
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>{H.escape(subject)}</title>
<style>:root{{color-scheme:light only}} body{{margin:0;padding:0;-webkit-text-size-adjust:100%}} img{{-ms-interpolation-mode:bicubic}}
@media (max-width:620px){{.out{{padding:0!important}} .pad{{padding-left:20px!important;padding-right:20px!important}} .h{{font-size:24px!important}} .h1{{font-size:31px!important}} .rnd{{border-radius:0!important}} .logo{{padding-left:20px!important}} {css}}}</style></head>
<body style="margin:0;padding:0;background:{outer};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:{outer};opacity:0;">{H.escape(pre)}{fill}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{outer}" style="background:{outer};"><tr><td class="out" align="center" style="padding:{top}px 12px 0;">
<table role="presentation" width="{width}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:{width}px;text-align:left;">
{body}
<tr><td class="pad" style="padding:22px 36px 34px;font-family:{F};font-size:13px;line-height:1.6;color:{foot};text-align:center;">{credit}You are getting this because you have a Gavelling account. <a href="{'#' if PREVIEW else '{{UNSUBSCRIBE_URL}}'}" style="color:{foot};text-decoration:underline;">Unsubscribe</a></td></tr>
</table></td></tr></table></body></html>"""

# ── a. Draft resolution ─────────────────────────────────────────────────────────────────────────────────────────────────
def version_a():
    W = "#ffffff"; hi = lambda t: f'<span style="background:#FFE784;color:{INK};padding:1px 3px;">{t}</span>'
    v = lambda t: f'<i><u>{t}</u></i>'
    meta = "".join(f'<tr><td style="padding:3px 16px 3px 0;vertical-align:top;font-family:{F};font-size:16px;line-height:1.45;color:{INK};font-weight:bold;">{k}</td><td style="padding:3px 0;font-family:{F};font-size:16px;line-height:1.45;color:{SOFT};">{t}</td></tr>'
                   for k, t in [("Committee", "Everyone on Gavelling"), ("Sponsors", "Peter and Christian"), ("Signatories", f"{PEOPLE[0].upper()+PEOPLE[1:]} of you")])
    pre = "".join(p(t, gap=8) for t in [f"{v('Recalling')} Merry Crisis, our Christmas Eve release of Gavelling Crisis,", f"{v('Aware')} that MUNIK starts on 15 January,"])
    def clause(n, t): return h(f'{n}.&nbsp; {t}', 25, gap=14)
    def subs(items): return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;">' + "".join(
        f'<tr><td width="30" style="width:30px;vertical-align:top;padding:0 0 11px;font-family:{F};font-size:16px;line-height:1.5;color:{INK};font-weight:bold;">{"abcdef"[i]}.</td><td style="padding:0 0 11px;font-family:{F};font-size:16px;line-height:1.5;color:{SOFT};">{t}</td></tr>' for i, t in enumerate(items)) + "</table>")
    b = row(img("logo-white", "Gavelling", "home", w=150), "30px 36px 20px", W)
    b += row(f'<h1 class="h1" style="margin:0 0 16px;font-family:{F};font-size:40px;line-height:1.1;font-weight:bold;letter-spacing:-0.03em;color:{INK};">Draft Resolution 1.1</h1><table role="presentation" cellpadding="0" cellspacing="0" border="0">{meta}</table>', bg=W)
    b += row(f'<div style="border-top:2px solid {INK};font-size:0;line-height:0;">&nbsp;</div>', "22px 36px 12px", W) + row(pre, bg=W) + gap(16, W)
    b += row(clause(1, f'{v("Invites")} you to MUNIK in Karachi, Pakistan'), bg=W)
    b += row(img("a-karachi", "Mohatta Palace and a painted bus in Karachi, with the MUNIK XVII logo and 15 to 17 January circled in red pen.", "munik"), "0", W, "x") + gap(14, W)
    b += row(p(f"If you’ve ever wanted to do MUN in Asia, this is your chance. MUNIK is a three-day conference at IBA Karachi, from {hi('Friday 15 to Sunday 17 January')}, for school and university students at any level.")
        + subs(["15 committees, including the Pakistan National Assembly, the Senate of Pakistan and three crisis committees;",
                f"{hi('You don’t need a delegation.')} You’d be joining ours, so reply to this email if you want to be part of it;",
                "35 US dollars for international delegates and 6,500 rupees for Pakistani delegates. MUNIK also offers a room with airport pick-up for 80 US dollars;",
                "On Monday 18 January, MUNIK is taking its international delegates on a cultural tour of the city."])
        + button("munik", "See MUNIK and apply", "#1F3F7A", "#ffffff") + p("Please check the visa rules for your passport before you book anything.", 14, gap=0, extra="padding-top:14px;"), bg=W) + gap(40, W)
    b += row(clause(2, f'{v("Welcomes")} Gavelling Crisis'), bg=W)
    b += row(img("a-crisis", "Gavelling Crisis: two directives from the Cuban Missile Crisis demo waiting for a reply, over the live map.", "crisis"), "0", W, "x") + gap(18, W)
    b += row(p("Merry Crisis was our Christmas present to everyone who runs crisis committees. Cabinets send their directives, the crisis room answers them, and units move on a live map that hides what each side shouldn’t see.")
        + p(f"The demo is the Cuban Missile Crisis, and you can open it as anyone in the room. Gavelling Crisis is free until 24 February 2027. {a('crisis', 'Try the demo')}", gap=0), bg=W) + gap(40, W)
    b += row(clause(3, f'{v("Thanks")} {PEOPLE} signatories'), bg=W) + row(img("a-signatures", "A signature page with handwritten country names and their flags, ending with an empty line for you."), "0", W, "x") + gap(10, W)
    b += row(p(f"That’s how many of you are on Gavelling now, from {COUNTRIES} of the {MEMBERS} UN member states. As far as we know, nobody from San Marino, Madagascar or Vanuatu has joined yet, so if you know someone there, please forward this to them.", gap=0), bg=W) + gap(40, W)
    b += row(clause(4, f'{v("Decides")} what Gavelling makes in 2027') + subs(["A Gavelling app for your phone;", f"Courses for people who want to get better at MUN. Until they’re ready, {a('guides', 'our guides')} are free to read;", "A preparation tool to help you get ready for your committee, which Christian is building now."])
        + p("None of these has a date yet. We’ll write to you when there is something to try.", gap=0), bg=W) + gap(36, W)
    b += row(clause(5, f'{v("Requests")} your amendments') + p("What should the app do first? Which course would you take? Reply to this email with your vote or your amendment, friendly or unfriendly.", gap=0), bg=W) + gap(36, W)
    b += row(clause(6, f'{v("Decides")} to remain seized of the matter.'), bg=W) + row(sign("Peter and Christian"), "14px 36px 40px", W)
    return page(*META["a"]["pick"], "#C5D9E8", sheet(W, b), foot="#4B6272")

# ── b. Crisis update ────────────────────────────────────────────────────────────────────────────────────────────────────
def version_b():
    D, C, R, GOLD, CREAM = "#3A0E0F", "#FFF9F0", "#8E2424", "#EED98A", "#FFF4E6"
    def card(title, text, last=False):      # flat red on purpose: Gmail's dark mode flips text but not gradients
        return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 {0 if last else 12}px;"><tr><td bgcolor="#7A1F1F" style="background:#7A1F1F;border-radius:20px;padding:20px 22px 21px;">'
                f'<p style="margin:0 0 6px;font-family:{F};font-size:21px;line-height:1.25;font-weight:bold;letter-spacing:-0.015em;color:{CREAM};">{title}</p>'
                f'<p style="margin:0;font-family:{F};font-size:16px;line-height:1.5;color:#F6DFCF;">{text}</p></td></tr></table>')
    b = row(img("logo-red", "Gavelling", "home", w=150, back=D, ink=CREAM), "22px 24px", cls="logo")
    logo, b = b, ""
    b += row(img("b-map", "Crisis update: MUNIK opens in Karachi on 15 January. A crisis map with planes heading to Karachi.", "munik", back=D, ink=CREAM), "0", cls="x")
    b += gap(32, C) + row(f'<h1 class="h1" style="margin:0 0 14px;font-family:{F};font-size:36px;line-height:1.12;font-weight:bold;letter-spacing:-0.03em;color:{INK};">The crisis room recommends going to Karachi</h1>'
        + p("If you’ve ever wanted to do MUN in Asia, this is your chance. MUNIK runs from Friday 15 to Sunday 17 January at IBA Karachi, Pakistan, and about 1,400 delegates are expected.")
        + p(f'<b style="color:{INK};">It doesn’t matter which country you’re from, and you don’t need a delegation.</b> You’d be joining ours. Reply to this email if you want to be part of it.')
        + p("Three of its 15 committees are crisis committees: the UN Security Council, the Valhalla Conclave and the Syndicate of Shadows. On Monday 18 January, MUNIK is taking its international delegates on a cultural tour of the city.")
        + p("International delegates pay 35 US dollars, and a room with airport pick-up is 80 US dollars more. Pakistani delegates pay 6,500 rupees.", gap=18)
        + button("munik", "See MUNIK and apply", R, "#ffffff") + p("Please check the visa rules for your passport before you book anything.", 14, gap=0, extra="padding-top:14px;"), bg=C) + gap(44, C)
    b += row(img("b-crisis", "Gavelling Crisis: Kennedy, Castro and Khrushchev in front of the crisis dashboard, with Dean Rusk speaking in ExComm.", "crisis", back=D, ink=CREAM), "0", cls="x")
    b += gap(32, C) + row(h("Merry Crisis is out", 28) + p("The red card at the top of this email is how news reaches delegates in Gavelling Crisis, which we released on Christmas Eve. The person running the crisis publishes an update, and it appears on every screen in the room.")
        + p("Directives, cabinets, troops, messages and the map are all in the same place. Our demo is the Cuban Missile Crisis, and you can open it as Kennedy, Castro or the person running the crisis.")
        + p(f"It’s free until 24 February 2027. {a('crisis', 'Try the demo', R)}", gap=0), bg=C) + gap(40, C)
    b += row(h("Coming in 2027", 28, gap=16) + card("A Gavelling app", "It’s for your phone, and we’d like to hear what it should do first.")
        + card("Courses", f"They’re for people who want to get better at MUN. Until they’re ready, {a('guides', 'our guides', GOLD)} are free to read.")
        + card("A preparation tool", "Christian is building it now, to help you get ready for your committee.", True)
        + p("None of these has a date yet. We’ll write to you when there is something to try.", gap=0, extra="padding-top:16px;"), bg=C) + gap(44, C)
    b += row(img("b-world", f"World map: people from {COUNTRIES} countries are on Gavelling. Madagascar, Mauritania, Gabon and Vanuatu are among the ones still missing.", back=D, ink=CREAM), "0", cls="x")
    b += gap(32, C) + row(h(f"Delegates sighted in {COUNTRIES} countries", 28) + p(f"There are {PEOPLE} of you on Gavelling now, from {COUNTRIES} of the {MEMBERS} UN member states. We’re still missing 21, including the ones in red. If you know someone in Madagascar or Mauritania, please forward them this update.", gap=0), bg=C) + gap(38, C)
    b += row(h("Send us a directive", 28) + p("Reply to this email and tell us what Gavelling should build first this year. We read every directive ourselves.", gap=22) + sign("Peter and Christian", ring=C), bg=C) + gap(40, C)
    return page(*META["b"]["pick"], D, logo + sheet(C, b), foot="#D9B7A8", top=8, credit="")

# ── c. Roll call ────────────────────────────────────────────────────────────────────────────────────────────────────────
def version_c():
    G, W, GR = "#EED98A", "#ffffff", "#1B3828"
    top = lambda inner: f'<tr><td class="rnd" bgcolor="{W}" style="background:{W};border-radius:28px;overflow:hidden;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{inner}</table></td></tr>{gap(16)}'
    b = row(img("logo-gold", "Gavelling", "home", w=150, back=G), "20px 24px 18px", cls="logo")
    b += top(row(img("c-floor", "MUNIK XVII has the floor in Karachi, 15 to 17 January. A painted bus in Karachi, the MUNIK logo and seven of its committee emblems.", "munik"), "0", cls="x")
        + gap(12) + row(f'<h1 class="h1" style="margin:0 0 14px;font-family:{F};font-size:38px;line-height:1.1;font-weight:bold;letter-spacing:-0.03em;color:{INK};">The chair recognises MUNIK</h1>'
        + p("If you’ve ever wanted to do MUN in Asia, this is your chance. MUNIK is a three-day conference at IBA Karachi, Pakistan, from Friday 15 to Sunday 17 January. It has 15 committees for school and university students, including people who have never done MUN before.")
        + p(f'<b style="color:{INK};">You can come alone.</b> It doesn’t matter which country you’re from, and you don’t need a delegation because you’d be joining ours. Reply to this email if you want to be part of it.')
        + p("International delegates pay 35 US dollars, and a room with airport pick-up is 80 US dollars more. Pakistani delegates pay 6,500 rupees. On Monday 18 January, MUNIK is taking its international delegates on a cultural tour of the city.", gap=18)
        + button("munik", "See MUNIK and apply", GR, "#ffffff") + p("Please check the visa rules for your passport before you book anything.", 14, gap=0, extra="padding-top:14px;")) + gap(36))
    b += top(gap(36) + row(h(f"Roll call: {COUNTRIES} present, {MEMBERS-COUNTRIES} absent", 28) + p(f"There are {PEOPLE} of you on Gavelling now. We went through all {MEMBERS} UN member states, and the countries in colour have at least one person here.", gap=16))
        + row(img("c-rollcall", f"The flags of all {MEMBERS} UN member states. {COUNTRIES} are in colour and {MEMBERS-COUNTRIES} are faded, with a red ring."), "0 12px", cls="x") + gap(18)
        + row(p("The ones with a red ring are absent. If you know someone from San Marino, Barbados or Vanuatu, please forward this to them and we’ll mark their country present.", gap=0)) + gap(36))
    b += top(row(img("c-crisis", "Gavelling Crisis: the Cuban Missile Crisis demo, with Kennedy, Castro, Rusk, Khrushchev, Stevenson and Guevara.", "crisis", back="#FAF3EA"), "0", cls="x") + gap(30)
        + row(h("Merry Crisis, everyone", 28) + p("On Christmas Eve we released Gavelling Crisis, where one person can run the directives, the cabinets, the news and the live map of a whole crisis committee.")
        + p(f"Our demo is the Cuban Missile Crisis, and you can be anyone in it. Gavelling Crisis is free until 24 February 2027. {a('crisis', 'Try the demo', '#8E2424')}", gap=0)) + gap(36))
    b += top(row(img("c-placards", "Three raised placards: the app, the preparation tool and courses."), "0", cls="x") + gap(30)
        + row(h("On the speakers’ list for 2027", 28, gap=14)
        + p(f'<b style="color:{INK};">The app.</b> It’s for your phone, and we’d like to hear what it should do first.')
        + p(f'<b style="color:{INK};">The preparation tool.</b> Christian is building it now, to help you get ready for your committee.')
        + p(f'<b style="color:{INK};">Courses.</b> They’re for people who want to get better at MUN. Until they’re ready, {a("guides", "our guides")} are free to read.')
        + p("None of them has a date yet. We’ll write to you when one of them has the floor.", gap=0)) + gap(36))
    b += top(gap(34) + row(h("Are there any points or motions?", 28) + p("Reply to this email and tell us what you’d like from Gavelling this year. If there are none, this committee is adjourned.", gap=22) + sign("Peter and Christian")) + gap(34))
    return page(*META["c"]["pick"], G, b, foot="#5E4C14", top=8)

META = {
 "a": {"name": "Draft resolution", "pick": ("Draft resolution 1.1: MUNIK in Karachi", "Clause 1 invites you to Pakistan, 15 to 17 January. Reply with your amendments."),
       "alts": [("We need your vote on MUNIK", "Draft resolution 1.1 sends you to Karachi on 15 January. Clause 2 is Merry Crisis."), ("MUNIK, Merry Crisis and an unfriendly amendment", "The first draft resolution of 2027 has six clauses, and it needs your signature.")]},
 "b": {"name": "Crisis update", "pick": ("Crisis update: MUNIK opens on 15 January", "About 1,400 delegates are expected, and you can come without a delegation."),
       "alts": [("Your next crisis is MUNIK in Karachi", "Three crisis committees, a demo to try tonight and the first news about 2027."), ("Breaking news: MUNIK, then an app", "Karachi on 15 January. Also courses, a preparation tool and Merry Crisis.")]},
 "c": {"name": "Roll call", "pick": ("MUNIK has the floor in Karachi", "15 to 17 January. Also Merry Crisis, 172 countries and what’s coming in 2027."),
       "alts": [("Roll call: MUNIK, present", "San Marino, absent. Also: Merry Crisis and what’s coming to Gavelling in 2027."), ("MUNIK, Merry Crisis and 35,000 of you", "Who came, who is missing and who speaks next.")]},
}

def text(html):
    t = re.sub(r"<(style|title)[\s\S]*?</\1>", "", html); t = re.sub(r'<div style="display:none[\s\S]*?</div>', "", t)
    t = re.sub(r'<img[^>]*alt="([^"]*)"[^>]*>', lambda m: f"[{m[1]}]" if m[1] and m[1] != "Gavelling" else "", t)
    t = re.sub(r'<a href="([^"]*)"[^>]*>([\s\S]*?)</a>', lambda m: f"{m[2].strip()} ({m[1]})" if m[2].strip() and not m[2].strip().startswith("[") else m[2], t)
    t = re.sub(r"</td><td[^>]*>", " ", t); t = re.sub(r"<br>|</(p|h1|h2|tr|table)>", "\n", t); t = H.unescape(re.sub(r"<[^>]+>", "", t)).replace("\xa0", " ")
    return re.sub(r"\n{3,}", "\n\n", "\n".join(re.sub(r" +", " ", l).strip() for l in t.splitlines())).strip() + "\n"

for key, fn in dict(a=version_a, b=version_b, c=version_c).items():
    out = fn()
    assert not re.search("[\u2013\u2014]", out), "no long dashes"
    assert PREVIEW or "{{UNSUBSCRIBE_URL}}" in out
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"jan-2027-{key}.html").write_text(out)
    if PREVIEW: continue
    (OUT / f"jan-2027-{key}.txt").write_text(text(out))
    m = META[key]
    (HERE / "editions" / f"jan-2027-{key}.json").write_text(json.dumps({"edition": f"January 2027, {m['name']}", "image_folder": "jan-2027", "subject": m["pick"][0], "preheader": m["pick"][1],
        "alternatives": [{"subject": s, "preheader": q} for s, q in m["alts"]], "note": "One of three drafts, built by scripts/newsletter/jan-2027.py. Not sent: Peter chooses first, and the test and the send each need a yes.",
        "links": LINKS}, indent=2, ensure_ascii=False) + "\n")
    print(key, len(out) // 1024, "KB html")
if PREVIEW: (OUT / "meta.json").write_text(json.dumps(META, ensure_ascii=False))
