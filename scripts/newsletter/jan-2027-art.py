#!/usr/bin/env python3
"""Draws the pictures of the three January 2027 newsletters and renders them with headless Chrome.
   python3 scripts/newsletter/jan-2027-maps.py                 (once, writes the two maps)
   python3 scripts/newsletter/jan-2027-art.py [name ...]   ->  out/jan-2027/<name>.jpg
Every picture is 1200 px wide, twice the 600 px email column. Screens are redrawn, people are made up, and the characters are
the public Cuban Missile Crisis demo's own. Karachi photos: A.Savin, Wikimedia Commons, Free Art License."""
import math, os, random, shutil, signal, subprocess, sys, tempfile, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ART = HERE / "art" / "jan-2027"
OUT = HERE / "out" / "jan-2027"; OUT.mkdir(parents=True, exist_ok=True)
REPO = HERE.parents[1]
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
I = lambda f: (ART / f).as_uri()
F = lambda c: (REPO / "public/email/flags" / f"{c}.png").as_uri()

CSS = f"""
@font-face{{font-family:Inter;font-weight:100 900;src:url({(HERE/'art/fonts/inter-latin.woff2').as_uri()})}}
@font-face{{font-family:Bungee;src:url({I('bungee.woff2')})}}
*{{box-sizing:border-box;margin:0;padding:0}} html,body{{overflow:hidden}}
body{{font-family:Inter,sans-serif;color:#1C1410;-webkit-font-smoothing:antialiased;letter-spacing:-.012em;position:relative}}
.a{{position:absolute}} .r{{border-radius:50%;object-fit:cover;display:block}} b{{font-weight:800}}
.fl{{border-radius:50%;object-fit:cover;display:block;background:#fff}}
"""
PLANE = '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>'
RADIO = '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5M19.1 4.9C23 8.8 23 15.1 19.1 19"/><circle cx="12" cy="12" r="2"/>'
CLOCK = '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'
def ico(p, s, c="currentColor", w=1.7): return f'<svg width="{s}" height="{s}" viewBox="0 0 24 24" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:none">{p}</svg>'

PICS = {}
def pic(name, w, h, bg="#fff"):
    def deco(fn):
        PICS[name] = (w, h, f'<!doctype html><meta charset="utf-8"><style>{CSS} body{{width:{w}px;height:{h}px;background:{bg}}}</style>{fn()}')
        return fn
    return deco

# ── A. The draft resolution ─────────────────────────────────────────────────────────────────────────────────────────────
PHOTO = "background:#fff;padding:18px 18px 18px;border-radius:5px;box-shadow:0 2px 4px rgba(40,50,60,.18),0 24px 50px -12px rgba(40,50,60,.42)"
def tape(x, y, r, w=150): return f'<div class="a" style="left:{x}px;top:{y}px;width:{w}px;height:44px;transform:rotate({r}deg);background:rgba(240,221,150,.82);box-shadow:0 1px 3px rgba(60,50,20,.25)"></div>'
PEN = "font-family:'Bradley Hand';font-weight:700;color:#C22B2B;letter-spacing:-.01em"

@pic("a-karachi", 1200, 830)
def _():
    return f"""
    <div class="a" style="left:20px;top:44px;width:800px;{PHOTO};transform:rotate(-2.2deg)"><img src="{I('mohatta.jpg')}" style="width:100%;height:560px;object-fit:cover;object-position:50% 70%;display:block"></div>
    <div class="a" style="left:655px;top:310px;width:520px;{PHOTO};transform:rotate(3.4deg)"><img src="{I('bus1.jpg')}" style="width:100%;height:400px;object-fit:cover;object-position:48% 40%;display:block"></div>
    {tape(330, 12, -5)}{tape(900, 292, 7, 130)}
    <img class="a r" src="{I('munik.webp')}" style="left:60px;top:520px;width:270px;height:270px;box-shadow:0 0 0 10px #fff,0 18px 36px -6px rgba(30,20,20,.5)">
    <div class="a" style="left:884px;top:60px;{PEN};font-size:68px;line-height:.98;transform:rotate(-4deg);text-align:center">15 to 17<br>January</div>
    <svg class="a" style="left:818px;top:14px" width="375" height="240" fill="none" stroke="#C22B2B" stroke-width="6" stroke-linecap="round"><path d="M30 130C8 52 112 10 214 16c96 6 136 72 110 128-30 62-184 78-262 30C26 152 16 124 34 92"/></svg>
    <svg class="a" style="left:1040px;top:226px" width="90" height="96" fill="none" stroke="#C22B2B" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"><path d="M40 6c20 26 16 50-4 74M62 66 34 84 26 50"/></svg>
    <div class="a" style="left:352px;top:706px;{PEN};font-size:72px;transform:rotate(-2deg)">Karachi!</div>"""

@pic("a-crisis", 1200, 890)
def _():
    def directive(x, y, r, col, tint, logo, cab, stamp, title, who, wait, z):
        return f"""<div class="a" style="left:{x}px;top:{y}px;width:560px;transform:rotate({r}deg);z-index:{z};background:{tint};border-radius:30px;box-shadow:0 0 0 5px {col},0 26px 54px -10px rgba(60,20,20,.5);padding:56px 36px 32px">
          <img class="a r" src="{I(logo)}" style="left:30px;top:-44px;width:92px;height:92px;box-shadow:0 6px 16px rgba(30,20,10,.3)">
          <span class="a" style="left:146px;top:-26px;transform:rotate(-6deg);font-family:Bungee;font-size:28px;letter-spacing:.03em;padding:7px 14px 5px;border-radius:12px;border:4px solid #A3412F;color:#A3412F;background:#fff;line-height:1">{stamp}</span>
          <img class="a r" src="{I(who)}" style="right:30px;top:-40px;width:88px;height:88px;object-position:50% 15%;box-shadow:0 6px 16px rgba(30,20,10,.3);border:4px solid #fff">
          <div style="font-size:31px;font-weight:800;color:{col}">{cab}</div><b style="display:block;font-size:42px;line-height:1.16;margin-top:6px;letter-spacing:-.022em">{title}</b>
          <div style="display:flex;justify-content:flex-end;align-items:center;gap:10px;font-size:30px;font-weight:800;color:#A3412F;margin-top:16px">{ico(CLOCK, 32, '#A3412F', 2)}{wait}</div></div>"""
    return f"""
    <div class="a" style="left:26px;top:30px;width:1060px;transform:rotate(-2deg);border-radius:30px;overflow:hidden;box-shadow:0 0 0 1px rgba(70,20,20,.12),0 34px 70px -18px rgba(70,20,20,.5)"><img src="{I('command.jpg')}" style="width:100%;display:block"></div>
    {directive(624, 330, 2.5, '#3D7A52', '#F5FAF6', 'excomm.webp', 'ExComm', 'Personal', 'Show the U-2 Photos at the Security Council', 'face-stevenson.jpg', '26 min', 1)}
    {directive(66, 572, -2.5, '#8E2424', '#FFF8F5', 'ussr.webp', 'Soviet Presidium', 'Cabinet', 'Hold the Ships at the Quarantine Line', 'face-khrushchev.jpg', '12 min', 2)}"""

@pic("a-signatures", 1200, 690)
def _():
    people = [("India", "in", "Brush Script MT", 72), ("Türkiye", "tr", "SignPainter", 68), ("Pakistan", "pk", "Snell Roundhand", 64), ("Nigeria", "ng", "Bradley Hand", 62),
              ("Brazil", "br", "Savoye LET", 92), ("Japan", "jp", "Snell Roundhand", 66), ("Germany", "de", "SignPainter", 68), ("Mexico", "mx", "Bradley Hand", 62),
              ("Kenya", "ke", "Brush Script MT", 72), ("Poland", "pl", "Snell Roundhand", 66), ("Egypt", "eg", "Savoye LET", 92), ("Argentina", "ar", "SignPainter", 66),
              ("Indonesia", "id", "Bradley Hand", 54), ("Canada", "ca", "Brush Script MT", 70)]
    rnd = random.Random(7); cells = ""
    for i in range(15):
        x, y = 32 + (i % 3) * 385, 22 + (i // 3) * 126
        if i < 14:
            n, c, f, s = people[i]
            inner = f"""<img class="fl" src="{F(c)}" style="width:66px;height:66px;flex:none;box-shadow:0 0 0 1px rgba(0,0,0,.08),0 4px 9px rgba(30,40,50,.2)"><span style="font-family:'{f}';font-size:{s}px;color:#1F3F7A;white-space:nowrap;letter-spacing:0;line-height:1;transform:rotate({rnd.uniform(-4, 1):.1f}deg)">{n}</span>"""
        else:
            inner = f"""<span style="width:66px;height:66px;border-radius:50%;border:5px dashed #C22B2B;flex:none"></span><span style="{PEN};font-size:64px;line-height:1;transform:rotate(-4deg)">and you</span>"""
        cells += f'<div class="a" style="left:{x}px;top:{y}px;width:356px;height:106px;border-bottom:3px solid #C4D0D9;display:flex;align-items:center;gap:18px">{inner}</div>'
    return cells

# ── B. The crisis update ────────────────────────────────────────────────────────────────────────────────────────────────
@pic("b-map", 1200, 1190, "#C3D5DC")
def _():
    k = 1200 / 1248; kx, ky = 643.8 * k, 544.5 * k
    home = [("gb", 62, 236), ("de", 190, 130), ("tr", 279, 344), ("eg", 278, 468), ("ke", 332, 760), ("uz", 663, 264), ("np", 826, 438), ("sg", 969, 756), ("cn", 1077, 351)]
    lines = toks = ""
    for i, (c, x, y) in enumerate(home):
        mx, my = (x + kx) / 2, (y + ky) / 2 - 70
        lines += f'<path d="M{x} {y}Q{mx:.0f} {my:.0f} {kx:.0f} {ky:.0f}"/>'
        toks += f'<div class="a" style="left:{x-13}px;top:{y-13}px;width:26px;height:26px;border-radius:50%;background:#8E2424;border:6px solid #fff;box-shadow:0 4px 9px rgba(27,40,50,.4)"></div>'
        t = {"gb": .30, "de": 0, "tr": 0, "eg": .34, "ke": .36, "sg": .38, "cn": .36}.get(c, 0)     # a plane on the line, nose along it
        if t:
            px, py = (1-t)**2*x + 2*t*(1-t)*mx + t*t*kx, (1-t)**2*y + 2*t*(1-t)*my + t*t*ky
            th = math.degrees(math.atan2(2*(1-t)*(my-y) + 2*t*(ky-my), 2*(1-t)*(mx-x) + 2*t*(kx-mx))) + 45
            toks += f'<svg class="a" style="left:{px-48:.0f}px;top:{py-48:.0f}px;transform:rotate({th:.0f}deg);filter:drop-shadow(0 7px 7px rgba(50,15,15,.45))" width="96" height="96" viewBox="0 0 24 24" fill="#8E2424" stroke="#fff" stroke-width="1.5" stroke-linejoin="round" paint-order="stroke">{PLANE}</svg>'
    return f"""<img class="a" src="{I('map-karachi.svg')}" style="left:0;top:0;width:1200px">
    <svg class="a" style="inset:0" width="1200" height="1190"><defs><pattern id="h" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="26" height="26" fill="rgba(58,46,44,.40)"/><rect width="7" height="26" fill="rgba(255,240,226,.10)"/></pattern>
      <radialGradient id="g"><stop offset=".72" stop-color="#000"/><stop offset="1" stop-color="#fff"/></radialGradient><mask id="m"><rect width="1200" height="1190" fill="#fff"/><circle cx="{kx}" cy="{ky}" r="520" fill="url(#g)"/></mask></defs>
      <rect width="1200" height="1190" fill="url(#h)" mask="url(#m)"/>
      <g fill="none" stroke="#8E2424" stroke-width="5" stroke-dasharray="14 12" stroke-linecap="round">{lines}</g>
      <circle cx="{kx}" cy="{ky}" r="190" fill="rgba(142,36,36,.10)" stroke="#8E2424" stroke-width="4" stroke-dasharray="12 10"/></svg>
    {toks}
    <img class="a r" src="{I('munik.webp')}" style="left:{kx-112}px;top:{ky-112}px;width:224px;height:224px;border:9px solid #fff;box-shadow:0 0 0 5px #8E2424,0 18px 40px rgba(50,10,10,.5)">
    <b class="a" style="left:{kx-200}px;width:400px;text-align:center;top:{ky+122}px;font-size:56px;color:#8E2424;letter-spacing:-.03em;-webkit-text-stroke:12px #fff;paint-order:stroke fill">Karachi</b>
    <div class="a" style="left:70px;right:70px;bottom:44px;background:linear-gradient(165deg,#9A2A2A 0%,#6A1919 52%,#3A0E0F 100%);color:#FFF4E6;border-radius:44px;padding:38px 46px 42px;box-shadow:0 30px 60px -10px rgba(40,5,5,.65),inset 0 2px 0 rgba(255,255,255,.14)">
      <div style="display:flex;align-items:center;gap:16px;font-size:38px;font-weight:800;color:#EED98A">{ico(RADIO, 46, '#EED98A', 1.9)}Crisis update</div>
      <b style="display:block;font-size:78px;line-height:1.06;letter-spacing:-.035em;margin-top:12px">MUNIK opens in Karachi<br>on 15 January</b></div>"""

@pic("b-crisis", 1200, 860, "linear-gradient(170deg,#7E2020 0%,#4A1213 60%,#2A0A0B 100%)")
def _():
    def ch(f, x, y, s, name, ring): return f'<div class="a" style="left:{x}px;top:{y}px;width:{s}px;text-align:center"><img class="r" src="{I("face-"+f+".jpg")}" style="width:{s}px;height:{s}px;object-position:50% 15%;border:8px solid {ring};box-shadow:0 20px 40px rgba(0,0,0,.5)"><span style="position:relative;top:-26px;display:inline-block;background:#FFF8EE;color:#1C1410;font-weight:800;font-size:31px;padding:7px 20px 9px;border-radius:14px;box-shadow:0 8px 18px rgba(0,0,0,.35);white-space:nowrap">{name}</span></div>'
    return f"""
    <div class="a" style="left:172px;top:56px;width:960px;transform:perspective(2600px) rotateY(-9deg) rotateX(4deg) rotate(1deg);transform-origin:0 50%;border-radius:34px;overflow:hidden;box-shadow:0 50px 90px rgba(0,0,0,.6)"><img src="{I('command.jpg')}" style="width:100%;display:block"></div>
    {ch('jfk', 34, 36, 224, 'Kennedy', '#3D7A52')}{ch('castro', 20, 314, 196, 'Castro', '#B23A34')}{ch('khrushchev', 54, 566, 224, 'Khrushchev', '#B23A34')}
    <div class="a" style="right:44px;bottom:44px;width:680px;background:#FFFDF8;border-radius:40px;padding:34px 36px 30px;transform:rotate(-2deg);box-shadow:0 30px 60px rgba(0,0,0,.5)">
      <img class="a r" src="{I('excomm.webp')}" style="left:34px;top:-40px;width:104px;height:104px;box-shadow:0 8px 18px rgba(20,20,10,.35)">
      <div style="display:flex;justify-content:space-between;padding-left:126px;font-size:38px;font-weight:800;letter-spacing:-.02em;line-height:1">ExComm<span style="font-size:28px;color:#2F6143">Live</span></div>
      <div style="margin-top:26px;background:#F1F4EF;border-radius:28px;padding:22px 24px;display:flex;gap:22px;align-items:center">
        <img class="r" src="{I('face-rusk.jpg')}" style="width:112px;height:112px;object-position:50% 15%"><div style="flex:1"><div style="font-size:27px;font-weight:700;color:#2F6143">General Speakers' List</div><b style="font-size:46px;letter-spacing:-.03em;line-height:1.1">Dean Rusk</b>
        <div style="display:flex;align-items:center;gap:18px;margin-top:10px"><div style="flex:1;height:12px;border-radius:9px;background:#DCE4DB"><div style="width:42%;height:100%;border-radius:9px;background:linear-gradient(90deg,#4C8A62,#9CC1A8)"></div></div><b style="font-size:29px">1:03 left</b></div></div></div></div>"""

@pic("b-world", 1200, 620, "linear-gradient(180deg,#5E1818,#3A0E0F)")
def _():
    k = 1200 / 1248
    def tag(t, x, y, dx, dy):
        X, Y = x * k, y * k + 34
        return f'<svg class="a" style="inset:0" width="1200" height="620"><path d="M{X} {Y}L{X+dx} {Y+dy}" stroke="#EED98A" stroke-width="4"/><circle cx="{X}" cy="{Y}" r="9" fill="#B23A34" stroke="#EED98A" stroke-width="3"/></svg><b class="a" style="left:{X+dx}px;top:{Y+dy}px;transform:translate(-50%,{"0" if dy > 0 else "-100%"});font-size:37px;color:#EED98A;white-space:nowrap;letter-spacing:-.02em;-webkit-text-stroke:10px #4A1213;paint-order:stroke fill">{t}</b>'
    return f"""<svg class="a" style="inset:0" width="1200" height="620"><defs><pattern id="g" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="rgba(255,240,226,.07)" stroke-width="2"/></pattern></defs><rect width="1200" height="620" fill="url(#g)"/></svg>
    <img class="a" src="{I('map-world.svg')}" style="left:0;top:34px;width:1200px">
    {tag('Madagascar', 790, 417, 70, 96)}{tag('Mauritania', 586, 277, -120, -44)}{tag('Gabon', 665, 351, -76, 118)}{tag('Vanuatu', 1203, 405, -66, 112)}"""

# ── C. The roll call ────────────────────────────────────────────────────────────────────────────────────────────────────
@pic("c-floor", 1200, 1210)
def _():
    ems = ["unsc", "pna", "valhalla", "disec", "unesco", "unhrc", "adhoc"]
    row = "".join(f'<img class="r" src="{I("em-"+e+".webp")}" style="width:112px;height:112px;margin-left:{0 if i == 0 else 20}px;box-shadow:0 6px 14px rgba(40,20,10,.3)">' for i, e in enumerate(ems))
    return f"""<img class="a" src="{I('bus1.jpg')}" style="left:0;top:0;width:1200px;height:660px;object-fit:cover;object-position:50% 30%">
    <div class="a" style="left:0;top:470px;width:1200px;height:200px;background:linear-gradient(rgba(255,255,255,0),#fff 88%)"></div>
    <div class="a" style="left:50px;right:50px;top:520px;height:650px;background:#FBF8F0;border-radius:52px;box-shadow:0 0 0 2px rgba(27,56,40,.07),0 26px 46px -14px rgba(40,30,10,.38);text-align:center;padding-top:136px">
      <div style="font-size:58px;font-weight:800;letter-spacing:-.035em;line-height:1">MUNIK XVII, Karachi</div>
      <div style="font-size:112px;font-weight:900;letter-spacing:-.055em;line-height:1;margin-top:14px">15 to 17 January</div>
      <div style="margin:34px 54px 0;height:12px;border-radius:9px;background:linear-gradient(90deg,#B6871F,#DDBB59)"></div>
      <div style="display:flex;justify-content:center;margin-top:38px">{row}</div><div style="font-size:42px;font-weight:700;color:#4E463C;letter-spacing:-.025em;margin-top:24px">These are 7 of its 15 committees</div></div>
    <img class="a r" src="{I('munik.webp')}" style="left:465px;top:366px;width:270px;height:270px;border:10px solid #fff;box-shadow:0 20px 44px -6px rgba(30,10,10,.6)">"""

UN193 = ("af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf td cl cn co km cg cr ci hr cu cy cz kp cd dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de gh gr gd gt gn gw gy ht hn hu is in id ir iq ie il it jm jp jo kz ke ki kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw pa pg py pe ph pl pt qa kr md ro ru rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so za ss es lk sd sr se ch sy tj tz th tl tg to tt tn tr tm tv ug ua ae gb us uy uz vu ve vn ye zm zw").split()
ABSENT = set("bb bz bj bi cf dj er ga gw mg mr fm lc vc ws sm st sc sb to vu".split())
assert len(UN193) == 193 and len(set(UN193)) == 193 and len(ABSENT) == 21 and ABSENT < set(UN193)

@pic("c-rollcall", 1200, 1040)
def _():
    n, s, g = 15, 66, 11.5
    cells = ""
    for i, c in enumerate(UN193):
        x, y = 24 + (i % n) * (s + g), 26 + (i // n) * (s + g)
        st = "filter:grayscale(1);opacity:.34" if c in ABSENT else "box-shadow:0 0 0 1px rgba(0,0,0,.07),0 4px 9px rgba(40,30,10,.22)"
        ring = f'<div class="a" style="left:{x-5}px;top:{y-5}px;width:{s+10}px;height:{s+10}px;border-radius:50%;border:6px solid #C0362C"></div>' if c in ABSENT else ""
        cells += f'{ring}<img class="a fl" src="{F(c)}" style="left:{x}px;top:{y}px;width:{s}px;height:{s}px;{st}">'
    return cells

@pic("c-placards", 1200, 640, "radial-gradient(90% 90% at 50% 20%,#F8E6AC 0%,#EBCD74 60%,#DDB650 100%)")
def _():
    def card(t, x, y, w, r, z, h=214, f=66):
        return f"""<div class="a" style="left:{x}px;top:{y}px;width:{w}px;height:900px;z-index:{z};transform:rotate({r}deg);transform-origin:50% 700px;filter:drop-shadow(0 22px 20px rgba(90,58,0,.38))">
      <div style="position:absolute;left:calc(50% - 15px);top:120px;width:30px;height:800px;background:linear-gradient(90deg,#B98548,#E7BE86 38%,#C99654 72%,#9A6A33);border-radius:6px"></div>
      <div style="position:absolute;left:5px;right:-5px;top:5px;height:{h}px;background:#CDBF9F;border-radius:10px"></div>
      <div style="position:absolute;left:0;right:0;top:0;height:{h}px;background:linear-gradient(172deg,#FFFFFF 30%,#F4EEDF);border-radius:10px;display:grid;place-items:center;text-align:center"><b style="font-size:{f}px;line-height:1.02;letter-spacing:-.04em">{t}</b></div></div>"""
    return card("The app", 92, 206, 366, -6, 1) + card("Courses", 742, 196, 366, 6, 2) + card("Preparation<br>tool", 375, 62, 450, -1.5, 3, 244, 72)

@pic("c-crisis", 1200, 830, "#FAF3EA")
def _():
    fs = [("jfk", "Kennedy", 1), ("castro", "Castro", 0), ("rusk", "Rusk", 1), ("khrushchev", "Khrushchev", 0), ("stevenson", "Stevenson", 1), ("guevara", "Guevara", 0)]
    faces = "".join(f'<div class="a" style="left:{34+i*190}px;top:590px;width:182px;text-align:center"><img class="r" src="{I("face-"+f+".jpg")}" style="width:182px;height:182px;object-position:50% 15%;border:8px solid {"#3D7A52" if g else "#8E2424"};box-shadow:0 0 0 6px #FAF3EA,0 14px 26px rgba(50,15,10,.3)"><b style="display:block;margin-top:10px;font-size:30px;letter-spacing:-.02em;line-height:1.2">{n}</b></div>' for i, (f, n, g) in enumerate(fs))
    return f"""<div class="a" style="left:70px;top:34px;width:1060px;border-radius:28px;overflow:hidden;box-shadow:0 0 0 1px rgba(70,20,20,.1),0 30px 60px -14px rgba(70,20,20,.45)"><img src="{I('command.jpg')}" style="width:100%;display:block"></div>{faces}"""

# The logo with its background baked in: a see-through dark logo turns into a black box in Gmail's dark mode.
LOGO = lambda f: f'<img class="a" src="{(REPO / "public" / f).as_uri()}" style="left:0;top:10px;height:100px">'
pic("logo-white", 400, 120)(lambda: LOGO("gavelling-lockup.png"))
pic("logo-red", 400, 120, "#3A0E0F")(lambda: LOGO("gavelling-logo-ecosystem-light.webp"))
pic("logo-gold", 400, 120, "#EED98A")(lambda: LOGO("gavelling-lockup.png"))

def faces():
    """The two founders' pictures, a little brighter than the December ones."""
    from PIL import Image, ImageEnhance
    for n in ("peter", "christian"):
        im = Image.open(REPO / f"public/email/brand/face-{n}-2026-12.jpg").convert("RGB").point(lambda v: round(255 * (v / 255) ** .72))
        ImageEnhance.Color(im).enhance(1.05).save(OUT / f"face-{n}.jpg", quality=88)

def render(name):
    w, h, html = PICS[name]
    t = tempfile.mkdtemp()
    try:
        src, png = Path(t) / "p.html", Path(t) / "p.png"; src.write_text(html)
        p = subprocess.Popen([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--no-first-run", f"--user-data-dir={t}/u",
            "--allow-file-access-from-files", "--run-all-compositor-stages-before-draw", "--virtual-time-budget=2500", f"--window-size={w},{h}", f"--screenshot={png}", src.as_uri()],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        last, t0 = -1, time.time()
        while time.time() - t0 < 40:
            size = png.stat().st_size if png.exists() else 0
            if size and size == last: break
            last = size; time.sleep(.3)
        try: os.killpg(p.pid, signal.SIGKILL)
        except OSError: pass  # already gone
        p.wait()
        from PIL import Image
        im = Image.open(png).convert("RGB")
        for q in range(86, 58, -4):
            im.save(OUT / f"{name}.jpg", quality=q, optimize=True, progressive=True)
            if (OUT / f"{name}.jpg").stat().st_size < 230 * 1024: break
        print(name, im.size, q, (OUT / f"{name}.jpg").stat().st_size // 1024, "KB", flush=True)
    finally: shutil.rmtree(t, ignore_errors=True)

if __name__ == "__main__":
    faces()
    for n in sys.argv[1:] or PICS: render(n)
