#!/usr/bin/env python3
"""Draws the pictures of the three January 2027 newsletters and renders them with headless Chrome.
   python3 scripts/newsletter/jan-2027-maps.py                 (once, writes the world map)
   python3 scripts/newsletter/jan-2027-art.py [name ...]   ->  out/jan-2027/<name>.jpg
Every picture is 1200 px wide, twice the 600 px email column. Screens are redrawn, people are made up, and the characters are
the public Cuban Missile Crisis demo's own. Karachi photos: A.Savin, Wikimedia Commons, Free Art License."""
import os, random, shutil, signal, subprocess, sys, tempfile, time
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

@pic("a-crisis", 1200, 950)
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

@pic("a-2027", 1200, 640)
def _():
    people = [("India", "in", "Brush Script MT", 92, 54, 62, -6), ("Türkiye", "tr", "SignPainter", 84, 462, 34, 3), ("Pakistan", "pk", "Snell Roundhand;font-weight:900", 74, 786, 84, -5),
              ("Nigeria", "ng", "Bradley Hand", 74, 196, 206, 4), ("Japan", "jp", "Snell Roundhand;font-weight:900", 86, 690, 214, -4),
              ("Mexico", "mx", "Bradley Hand", 74, 30, 360, -5), ("Kenya", "ke", "Brush Script MT", 92, 420, 342, 4), ("Argentina", "ar", "SignPainter", 82, 772, 356, -4),
              ("Brazil", "br", "Brush Script MT", 96, 150, 492, 2)]
    names = "".join(f"""<div class="a" style="left:{x}px;top:{y}px;display:flex;align-items:center;gap:14px;transform:rotate({r}deg);transform-origin:0 50%"><img class="fl" src="{F(c)}" style="width:62px;height:62px;flex:none;box-shadow:0 0 0 4px #fff,0 5px 12px rgba(30,40,50,.3)"><span style="font-family:{f};font-size:{z}px;color:#17356E;white-space:nowrap;letter-spacing:0;line-height:1;-webkit-text-stroke:9px #fff;paint-order:stroke fill">{n}</span></div>""" for n, c, f, z, x, y, r in people)
    return f"""<div class="a" style="left:0;top:0;width:1200px;height:640px;display:grid;place-items:center"><b style="font-size:490px;font-weight:900;letter-spacing:-.055em;line-height:1;color:#8DB4D3;transform:translateX(-13px) scaleY(1.5)">2027</b></div>{names}
    <div class="a" style="left:690px;top:500px;{PEN};font-size:104px;line-height:1;transform:rotate(-5deg);-webkit-text-stroke:9px #fff;paint-order:stroke fill">and you</div>
    <svg class="a" style="left:684px;top:600px" width="400" height="36" fill="none" stroke="#C22B2B" stroke-width="7" stroke-linecap="round"><path d="M8 26C110 8 260 4 388 10"/></svg>"""

# ── B. The crisis update ────────────────────────────────────────────────────────────────────────────────────────────────
@pic("b-munik", 1200, 1000)
def _():
    return f"""<img class="a" src="{I('mohatta.jpg')}" style="left:0;top:0;width:1200px;height:1000px;object-fit:cover;object-position:30% 50%">
    <div class="a" style="inset:0;background:linear-gradient(180deg,rgba(40,10,8,0) 46%,rgba(40,10,8,.62))"></div>
    <div class="a" style="left:70px;right:70px;bottom:50px;background:linear-gradient(165deg,#9A2A2A 0%,#6A1919 52%,#3A0E0F 100%);color:#FFF4E6;border-radius:44px;padding:42px 46px 44px;box-shadow:0 30px 60px -10px rgba(40,5,5,.65),inset 0 2px 0 rgba(255,255,255,.14)">
      <div style="display:flex;align-items:center;gap:16px;font-size:38px;font-weight:800;color:#EED98A">{ico(RADIO, 46, '#EED98A', 1.9)}News from Karachi</div>
      <b style="display:block;font-size:78px;line-height:1.06;letter-spacing:-.035em;margin-top:12px">MUNIK XVII opens<br>on 15 January</b></div>
    <img class="a r" src="{I('munik.webp')}" style="right:112px;bottom:216px;width:250px;height:250px;border:10px solid #fff;box-shadow:0 18px 40px rgba(50,10,10,.5)">"""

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

@pic("b-world", 1200, 900, "linear-gradient(180deg,#221B1A 55%,#3A0E0F)")
def _():
    k = 1200 / 1248
    def tag(t, x, y, dx, dy):
        X, Y = x * k, y * k + 34
        return f'<svg class="a" style="inset:0" width="1200" height="620"><path d="M{X} {Y}L{X+dx} {Y+dy}" stroke="#EED98A" stroke-width="4"/><circle cx="{X}" cy="{Y}" r="9" fill="#F0443C" stroke="#EED98A" stroke-width="3"/></svg><b class="a" style="left:{X+dx}px;top:{Y+dy}px;transform:translate(-50%,{"0" if dy > 0 else "-100%"});font-size:37px;color:#EED98A;white-space:nowrap;letter-spacing:-.02em;-webkit-text-stroke:10px #221B1A;paint-order:stroke fill">{t}</b>'
    return f"""<svg class="a" style="inset:0" width="1200" height="620"><defs><pattern id="g" width="100" height="100" patternUnits="userSpaceOnUse"><path d="M100 0H0V100" fill="none" stroke="rgba(255,240,226,.07)" stroke-width="2"/></pattern></defs><rect width="1200" height="620" fill="url(#g)"/></svg>
    <img class="a" src="{I('map-world.svg')}" style="left:0;top:34px;width:1200px">
    {tag('Madagascar', 790, 417, 70, 96)}{tag('Mauritania', 586, 277, -120, -44)}{tag('Gabon', 665, 351, -76, 118)}{tag('Vanuatu', 1203, 405, -66, 112)}
    <div class="a" style="left:70px;right:70px;bottom:50px;background:#FFF9F0;border-radius:44px;padding:36px 46px 40px;box-shadow:0 30px 60px -6px rgba(20,2,2,.7)">
      <div style="display:flex;align-items:center;gap:16px;font-size:40px;font-weight:800;color:#8E2424">{ico(RADIO, 48, '#8E2424', 1.9)}Crisis update</div>
      <b style="display:block;font-size:124px;font-weight:900;line-height:1;letter-spacing:-.05em;margin-top:12px">It is now 2027</b></div>"""

# ── C. The roll call ────────────────────────────────────────────────────────────────────────────────────────────────────
@pic("c-floor", 1200, 900)
def _():
    return f"""<img class="a" src="{I('bus1.jpg')}" style="left:0;top:0;width:1200px;height:660px;object-fit:cover;object-position:50% 30%">
    <div class="a" style="left:50px;right:50px;top:520px;height:340px;background:#FBF8F0;border-radius:52px;box-shadow:0 0 0 2px rgba(27,56,40,.07),0 26px 46px -14px rgba(40,30,10,.38);text-align:center;padding-top:136px">
      <div style="font-size:58px;font-weight:800;letter-spacing:-.035em;line-height:1">MUNIK XVII, Karachi</div>
      <div style="font-size:112px;font-weight:900;letter-spacing:-.055em;line-height:1;margin-top:14px">15 to 17 January</div></div>
    <img class="a r" src="{I('munik.webp')}" style="left:465px;top:366px;width:270px;height:270px;border:10px solid #fff;box-shadow:0 20px 44px -6px rgba(30,10,10,.6)">"""

UN193 = ("af al dz ad ao ag ar am au at az bs bh bd bb by be bz bj bt bo ba bw br bn bg bf bi cv kh cm ca cf td cl cn co km cg cr ci hr cu cy cz kp cd dk dj dm do ec eg sv gq er ee sz et fj fi fr ga gm ge de gh gr gd gt gn gw gy ht hn hu is in id ir iq ie il it jm jp jo kz ke ki kw kg la lv lb ls lr ly li lt lu mg mw my mv ml mt mh mr mu mx fm mc mn me ma mz mm na nr np nl nz ni ne ng mk no om pk pw pa pg py pe ph pl pt qa kr md ro ru rw kn lc vc ws sm st sa sn rs sc sl sg sk si sb so za ss es lk sd sr se ch sy tj tz th tl tg to tt tn tr tm tv ug ua ae gb us uy uz vu ve vn ye zm zw").split()
ABSENT = set("bb bz bj bi cf dj er ga gw mg mr fm lc vc ws sm st sc sb to vu".split())
assert len(UN193) == 193 and len(set(UN193)) == 193 and len(ABSENT) == 21 and ABSENT < set(UN193)

def digits():
    """193 places, one per member state, in the shape of 2027: 6 by 13 places a digit."""
    def rows(n):
        out = []
        for r in range(13):
            if n == "0": out.append([1, 2, 3, 4] if r in (0, 12) else range(6) if r in (1, 11) else [0, 1, 4, 5])
            elif n == "2": out.append([1, 2, 3, 4] if r == 0 else range(6) if r in (1, 6, 7, 11, 12) else [0, 1, 4, 5] if r == 2 else [4, 5] if r < 6 else [0, 1])
            else: out.append(range(6) if r < 2 else {2: [4, 5], 3: [4, 5], 4: [3, 4, 5], 5: [3, 4], 6: [3, 4], 7: [2, 3, 4], 8: [2, 3], 9: [2, 3], 10: [1, 2, 3], 11: [1, 2], 12: [1, 2]}[r])
        return out
    return [(d * 7 + c, r) for d, n in enumerate("2027") for r, cs in enumerate(rows(n)) for c in cs]

@pic("c-2027", 1200, 640)
def _():
    spots = digits(); assert len(spots) == 193, len(spots)
    k, s, cells = 43.4, 39, ""
    here, away = [c for c in UN193 if c not in ABSENT], [c for c in UN193 if c in ABSENT]      # the absent ones spread out, so no digit has a hole
    order = []
    for i in range(193): order.append(away.pop(0) if away and i % 9 == 4 else here.pop(0))
    for c, (x, y) in zip(order, spots):
        X, Y = 16 + x * k, 38 + y * k
        cells += (f'<div class="a" style="left:{X}px;top:{Y}px;width:{s}px;height:{s}px;border-radius:50%;border:6px solid #C0362C;background:#fff"></div>' if c in ABSENT else
                  f'<img class="a fl" src="{F(c)}" style="left:{X}px;top:{Y}px;width:{s}px;height:{s}px;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 3px 6px rgba(40,30,10,.25)">')
    return cells



@pic("c-crisis", 1200, 830, "#FAF3EA")
def _():
    fs = [("jfk", "Kennedy", 1), ("castro", "Castro", 0), ("rusk", "Rusk", 1), ("khrushchev", "Khrushchev", 0), ("stevenson", "Stevenson", 1), ("guevara", "Guevara", 0)]
    faces = "".join(f'<div class="a" style="left:{34+i*190}px;top:590px;width:182px;text-align:center"><img class="r" src="{I("face-"+f+".jpg")}" style="width:182px;height:182px;object-position:50% 15%;border:8px solid {"#3D7A52" if g else "#8E2424"};box-shadow:0 0 0 6px #FAF3EA,0 14px 26px rgba(50,15,10,.3)"><b style="display:block;margin-top:10px;font-size:30px;letter-spacing:-.02em;line-height:1.2">{n}</b></div>' for i, (f, n, g) in enumerate(fs))
    return f"""<div class="a" style="left:70px;top:34px;width:1060px;border-radius:28px;overflow:hidden;box-shadow:0 0 0 1px rgba(70,20,20,.1),0 30px 60px -14px rgba(70,20,20,.45)"><img src="{I('command.jpg')}" style="width:100%;display:block"></div>{faces}"""

# The logo with its background baked in: a see-through dark logo turns into a black box in Gmail's dark mode.
LOGO = lambda f: f'<img class="a" src="{(REPO / "public" / f).as_uri()}" style="left:0;top:10px;height:100px">'
pic("logo-white", 400, 120)(lambda: LOGO("gavelling-lockup.png"))
pic("logo-red", 400, 120, "#3A0E0F")(lambda: LOGO("gavelling-logo-ecosystem-light.webp"))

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
    for n in sys.argv[1:] or PICS: render(n)
