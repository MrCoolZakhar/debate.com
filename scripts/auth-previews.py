"""The floating previews in the sign-up pop-up (Peter, 29 Dec 2026): real Gavelling screens as
tilted slabs with an edge and a shadow, saved to public/auth/preview/.

The screens come from the marketing chat's redrawn ones (made-up people, live design):
~/Documents/Videos & Recordings/edit/munik/posts/highlights/in (ui.py) and carousels/pinned.
Run: python3 scripts/auth-previews.py [name ...]
"""
import base64, io, os, sys
from PIL import Image
from playwright.sync_api import sync_playwright

EDIT = os.path.expanduser('~/Documents/Videos & Recordings/edit/')
SHOTS = EDIT + 'munik/posts/highlights/in/shots/'
PIN = EDIT + 'carousels/pinned/'
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public/auth/preview/')

def pop(n): return Image.open(f'{SHOTS}{n}_pop.png').convert('RGBA')
def stack(names, gap=30, bg='#FFFFFF', pad=36):
    ims = [pop(n) for n in names]; w = max(i.width for i in ims)
    c = Image.new('RGBA', (w + 2*pad, sum(i.height for i in ims) + gap*(len(ims)-1) + 2*pad), bg); y = pad
    for i in ims: c.alpha_composite(i, (pad, y)); y += i.height + gap
    return c
def cut(path, box): return Image.open(path).convert('RGBA').crop(box)

# name: (picture, drawn width, corner, edge colour, rotateX, rotateY, rotateZ, saved width)
P = {
    'clock':     (lambda: clock(), 440, 24, '#CFC5B0', 10, -24, 4, 440),
    'motion':    (lambda: pop('h4_a'), 420, 22, '#D8D2C6', 10, 24, -4, 420),
    'phone':     (lambda: Image.open(SHOTS + 'seat.png').convert('RGBA'), 330, 46, '#17130F', 8, 26, -5, 340),
    'spain':     (lambda: pop('reveal'), 330, 26, '#D8D2C6', 8, -24, 5, 340),
    'graph':     (lambda: pop('h_app'), 400, 24, '#D8D2C6', 8, 24, -4, 380),
    'coming':    (lambda: pop('h_del'), 440, 24, '#D8D2C6', 8, -24, 4, 400),
    'ranks':     (lambda: stack(['a4_a', 'a4_b', 'a4_c'], bg='#EFE7D6'), 400, 26, '#D8CDB6', 9, 24, -4, 380),
    'awards':    (lambda: stack(['c2_a', 'c2_b'], bg='#EFE7D6'), 560, 24, '#D8CDB6', 10, -22, 4, 460),
    'game':      (lambda: Image.open(PIN + 'shots/munillion.png').convert('RGBA'), 330, 46, '#17130F', 8, 26, -5, 340),
    'leaders':   (lambda: leaders(), 330, 6, '#0B0907', 8, -24, 4, 340),
}
def clock():  # the same speaker as on the laptop beside it
    im = Image.open(PIN + 'img/v208-card-console.png').convert('RGBA'); w, h = im.size
    return im.crop((round(w*.372), round(h*.262), round(w*.93), round(h*.893)))
def leaders():
    im = Image.open(PIN + 'img/v208-card-munillion.png').convert('RGBA'); w, h = im.size
    return im.crop((round(w*.646), round(h*.315), round(w*.973), round(h*.815)))

def uri(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

def slab(im, w, r, edge, x, y, z, phone):
    h = w*im.height/im.width; pad = 9 if phone else 0; deep = 20 if phone else 11
    side = ''.join(f'<i style="transform:translateZ({-d}px);background:{edge}"></i>' for d in range(1, deep))
    isl = '<b></b>' if phone else ''
    return f'''<style>*{{margin:0;box-sizing:border-box}}body{{background:transparent}}#w{{padding:110px 90px;display:inline-block;perspective:1300px}}
#s{{position:relative;width:{w+2*pad}px;height:{h+2*pad}px;transform-style:preserve-3d;transform:rotateX({x}deg) rotateY({y}deg) rotateZ({z}deg)}}
#s i,#s div{{position:absolute;inset:0;border-radius:{r+pad}px}}#s div{{background:{'#0E0C0A' if phone else '#fff'};padding:{pad}px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(28,20,16,.10)}}
#s img{{display:block;width:100%;height:100%;border-radius:{r}px}}#s b{{position:absolute;left:50%;top:18px;width:84px;height:24px;margin-left:-42px;border-radius:14px;background:#0E0C0A}}</style>
<div id=w><div id=s>{side}<div><img src="{uri(im)}">{isl}</div></div></div>'''

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); want = sys.argv[1:]
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get('X')); g = b.new_page(viewport=dict(width=1100, height=1100), device_scale_factor=2)
        for n, (get, w, r, edge, x, y, z, save) in P.items():
            if want and n not in want: continue
            im = get()
            if n in ('phone', 'game'):  # the status bar's room, so the island covers nothing
                c = Image.new('RGBA', (im.width, im.height + 130), im.getpixel((8, 8))); c.alpha_composite(im, (0, 130)); im = c
            g.set_content(slab(im, w, r, edge, x, y, z, n in ('phone', 'game'))); g.wait_for_timeout(150)
            o = Image.open(io.BytesIO(g.locator('#w').screenshot(omit_background=True))).convert('RGBA'); o = o.crop(o.getchannel('A').getbbox())
            o = o.resize((save, round(save*o.height/o.width)), Image.LANCZOS); o.save(f'{OUT}{n}.webp', quality=86, method=6); print(n, o.size, os.path.getsize(f'{OUT}{n}.webp')//1024, 'KB')
        b.close()
    # The laptop is the pinned cover's: a rendered one with the live console on its screen.
    if not want or 'laptop' in want:
        o = Image.open(PIN + 'ai/dev_laptop_console.png').convert('RGBA'); o = o.crop(o.getbbox()); s = 560
        o = o.resize((s, round(s*o.height/o.width)), Image.LANCZOS); o.save(OUT + 'laptop.webp', quality=86, method=6); print('laptop', o.size)
