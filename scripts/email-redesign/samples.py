"""
Writes five sample emails in the new design (docs/conferences/email-design.md).

    python3 scripts/email-redesign/samples.py

Output: scripts/email-redesign/out/<n>-<name>.html and out/samples.json.
Stdlib only. Nothing is sent and nothing touches the database.
"""
import html, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

INK, SOFT, MUTED, GOLD, DEEP_GOLD, FOREST = "#1C1410", "#4A4238", "#8C7E6E", "#8A6414", "#B6871F", "#1B3828"
RULE, CREAM = "#ECE5D6", "#F6F1E4"
F = "Arial,Helvetica,sans-serif"
SERIF = "Georgia,'Times New Roman',serif"
LOGO = "https://gavelling.com/icon-512.png"
FILLER = "&#847;&zwnj;&nbsp;" * 120
SITE = "https://gavelling.com"
CONF = "LIMUN 2027"


def e(s):
    return html.escape(s, quote=True)


def link(label, href):
    return (f'<a href="{e(href)}" style="font-family:{F};font-size:15px;font-weight:bold;'
            f'color:{FOREST};text-decoration:underline;">{e(label)}</a>')


def p(text, size=15, color=SOFT, margin="0 0 14px"):
    return f'<p style="margin:{margin};font-family:{F};font-size:{size}px;line-height:1.6;color:{color};">{text}</p>'


def facts(rows):
    cells = "".join(
        f'<tr><td style="padding:0 0 12px;">'
        f'<span style="font-family:{F};font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:{GOLD};">{e(k)}</span><br>'
        f'<span style="font-family:{F};font-size:16px;font-weight:bold;color:{INK};">{e(v)}</span></td></tr>'
        for k, v in rows)
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;'
            f'background:{CREAM};border-radius:18px;"><tr><td style="padding:22px 26px 10px;">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{cells}</table></td></tr></table>')


def list_rows(rows):
    """Compact list: label, count in bold, one short line."""
    out = ""
    for n, label, note in rows:
        out += (f'<tr><td width="44" valign="top" style="padding:0 0 14px;font-family:{F};font-size:26px;'
                f'font-weight:bold;line-height:1.1;color:{FOREST};">{n}</td>'
                f'<td style="padding:2px 0 14px;font-family:{F};font-size:15px;line-height:1.5;color:{SOFT};">'
                f'<strong style="color:{INK};">{e(label)}</strong><br>{note}</td></tr>')
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 10px;'
            f'background:{CREAM};border-radius:18px;"><tr><td style="padding:22px 26px 8px;">'
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{out}</table></td></tr></table>')


def render(subject, preheader, eyebrow, headline, accent, body, images_top, signoff, why, tail=""):
    """The one shared layout. images_top is ready-made HTML (logo, flag) or ''."""
    return f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>{e(subject)}</title>
<style>@media (max-width:600px){{.h1{{font-size:28px!important}}.pad{{padding:20px 16px!important}}}}</style></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">{e(preheader)}{FILLER}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;"><tr>
<td class="pad" align="center" style="padding:28px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;"><tr>
<td style="font-family:{F};font-size:15px;line-height:1.6;color:{INK};">
{images_top}
<p style="margin:0 0 10px;font-family:{F};font-size:12px;font-weight:bold;letter-spacing:0.1em;text-transform:uppercase;color:{GOLD};">{e(eyebrow)}</p>
<h1 class="h1" style="margin:0 0 16px;font-family:{F};font-size:34px;line-height:1.12;font-weight:bold;color:{INK};">{e(headline)} <span style="font-family:{SERIF};font-style:italic;font-weight:normal;color:{DEEP_GOLD};">{e(accent)}</span></h1>
{body}
{tail}
<p style="margin:22px 0 0;font-family:{F};font-size:15px;"><strong style="color:{INK};">{e(signoff[0])}</strong><br><span style="color:#55483C;">{e(signoff[1])}</span></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 0;border-top:1px solid {RULE};"><tr>
<td style="padding:16px 0 0;font-family:{F};font-size:12px;line-height:1.6;color:{MUTED};">
<strong>Gavelling</strong> &nbsp;&middot;&nbsp; <a href="{SITE}" style="color:{MUTED};font-weight:bold;">gavelling.com</a><br>
{e(why)} <a href="{{{{UNSUBSCRIBE_URL}}}}" style="color:{MUTED};">Unsubscribe</a>
</td></tr></table>
</td></tr></table>
</td></tr></table>
</body></html>
"""


def logo_img(size=44):
    return (f'<img src="{LOGO}" width="{size}" height="{size}" alt="{CONF} logo" '
            f'style="display:block;width:{size}px;height:{size}px;border-radius:50%;margin:0 0 22px;border:0;">')


def logo_flag_row():
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr>'
            f'<td style="padding:0 14px 0 0;"><img src="{LOGO}" width="44" height="44" alt="{CONF} logo" '
            f'style="display:block;width:44px;height:44px;border-radius:50%;border:0;"></td>'
            f'<td><img src="https://flagcdn.com/w160/es.png" width="64" alt="Flag of Spain" '
            f'style="display:block;width:64px;height:auto;border-radius:8px;border:1px solid {RULE};"></td></tr></table>')


FOUNDERS = ("Peter and Christian", "Founders of Gavelling")
TEAM = ("The Gavelling team", "Sent once a day, only when something is waiting")
ROLE_URL = f"{SITE}/conferences/limun-2027/role/delegate"
MANAGE = f"{SITE}/manage/limun-2027"


def s_allocation():
    subject = "You'll represent Spain in UNODC"
    pre = "You'll represent Spain in UNODC at LIMUN 2027"
    body = (p("Welcome to the room, Ana. The team at London International Model United Nations has placed you, "
              "and your seat is below. Your chair will be in touch before the conference.", 16)
            + facts([("Committee", "UNODC, United Nations Office on Drugs and Crime"), ("Country", "Spain"),
                     ("Dates", "20 to 22 February 2027"), ("Position paper due", "10 February 2027")])
            + f'<p style="margin:0 0 6px;">{link("Open your role page", ROLE_URL)}</p>')
    return render(subject, pre, "Your allocation", "You will represent", "Spain", body, logo_flag_row(), FOUNDERS,
                  "You are receiving this because you applied to LIMUN 2027 on Gavelling.")


def s_accepted():
    subject = "You're in: LIMUN 2027 accepted you"
    pre = "You're in: LIMUN 2027 accepted your delegate application"
    body = (p("Good news, Ana. London International Model United Nations has accepted your delegate application "
              "for 20 to 22 February 2027.", 16)
            + p("Your seat comes next. When the team places you, we will send your committee and country in a "
                "separate email. Until then there is nothing you need to do.")
            + f'<p style="margin:0 0 6px;">{link("See your application", ROLE_URL)}</p>')
    return render(subject, pre, "Application accepted", "You are", "in", body, logo_img(), FOUNDERS,
                  "You are receiving this because you applied to LIMUN 2027 on Gavelling.")


def s_digest():
    subject = "LIMUN 2027: 6 applications waiting"
    pre = "6 applications, 2 questions and 3 payments need you"
    rows = [("6", "Applications waiting", "Including 1 chair applicant and 1 secretariat applicant."),
            ("2", "Questions waiting", "The oldest is from Monday: “Do you provide a visa letter?”"),
            ("3", "Payments to review", "Proof of payment uploaded, ready to accept.")]
    body = (p("Here is what is waiting for your team today. This is the only operational email we send you a day.", 16)
            + list_rows(rows)
            + f'<p style="margin:0 0 6px;">{link("Open your dashboard", MANAGE)}</p>')
    return render(subject, pre, "Daily summary", "Your team has", "11 to review", body, logo_img(), TEAM,
                  "You are receiving this because you organise LIMUN 2027 on Gavelling.")


def s_payment():
    subject = "Your LIMUN 2027 fee is ready to pay"
    pre = "Your LIMUN 2027 fee of EUR 105 is ready to pay, due 12 Jan"
    body = (p("Ana, your place is confirmed and the team has opened payment. Everything you owe for "
              "LIMUN 2027 is in one place.", 16)
            + facts([("Delegate ticket", "EUR 80.00"), ("Add-on: Gala dinner", "EUR 25.00"),
                     ("Total due", "EUR 105.00"), ("Pay by", "12 January 2027")])
            + p("If you are paying in cash or by transfer, you can upload your proof on the same page.")
            + f'<p style="margin:0 0 6px;">{link("Pay for LIMUN 2027", SITE + "/conferences/limun-2027/pay")}</p>')
    return render(subject, pre, "Payment", "Your fee is ready to", "pay", body, logo_img(), FOUNDERS,
                  "You are receiving this because you applied to LIMUN 2027 on Gavelling.")


def s_setup():
    subject = "Your LIMUN 2027 setup: 5 of 7 done"
    pre = "Two steps left before your blue checkmark"
    body = (p("You have finished the page, committees, financials, applications and communications. "
              "Two steps are left before LIMUN 2027 earns its blue checkmark.", 16)
            + facts([("Done", "5 of 7"), ("Next step", "List chair, secretariat or staff positions"),
                     ("Takes about", "3 minutes")])
            + f'<p style="margin:0 0 18px;">{link("Do the next step", MANAGE + "/team?tab=jobs")}</p>'
            + p("Once you are verified, we send you our list of 300+ MUN sponsors.", 15, SOFT, "0 0 6px"))
    return render(subject, pre, "Your setup", "Almost", "there", body, logo_img(),
                  ("The Gavelling team", "Sent once a week while your setup is unfinished"),
                  "You are receiving this once a week while your setup is unfinished.")


SAMPLES = [("1-allocation", s_allocation), ("2-accepted", s_accepted), ("3-organiser-digest", s_digest),
           ("4-payment", s_payment), ("5-weekly-setup", s_setup)]


def main():
    os.makedirs(OUT, exist_ok=True)
    index = []
    for name, fn in SAMPLES:
        page = fn()
        # The same copy rules the site follows.
        assert "—" not in page and "–" not in page, f"dash in {name}"
        file = f"{name}.html"
        with open(os.path.join(OUT, file), "w", encoding="utf-8") as fh:
            fh.write(page)
        # Pull subject and preheader back out of the page so the JSON can never drift from it.
        subject = page.split("<title>")[1].split("</title>")[0]
        pre = page.split('mso-hide:all;">')[1].split("&#847;")[0]
        index.append({"subject": html.unescape(subject), "preheader": html.unescape(pre), "file": file})
        print(f"out/{file}  {len(page.encode()) / 1024:.1f} KB")
    with open(os.path.join(OUT, "samples.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    main()
