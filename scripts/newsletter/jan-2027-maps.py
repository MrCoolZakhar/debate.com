#!/usr/bin/env python3
"""Draws the two maps of the January 2027 "Crisis update" version as SVG, from the site's own map file.
   python3 scripts/newsletter/jan-2027-maps.py   ->  art/jan-2027/map-karachi.svg and map-world.svg
Countries on the world map are lit when at least one Gavelling profile names that nationality (read 2 Jan 2027)."""
import json, math
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "art" / "jan-2027"
topo = json.loads((HERE.parents[1] / "public/crisis/world-countries-50m.json").read_text())
sx, sy = topo["transform"]["scale"]; tx, ty = topo["transform"]["translate"]

def decode(arc):
    x = y = 0; out = []
    for dx, dy in arc:
        x += dx; y += dy
        out.append((x * sx + tx, y * sy + ty))
    return out
ARCS = [decode(a) for a in topo["arcs"]]

def ring(ids):
    pts = []
    for i in ids:
        a = ARCS[i] if i >= 0 else ARCS[~i][::-1]
        pts += a if not pts else a[1:]
    return pts
def rings(g):
    if g["type"] == "Polygon": return [ring(r) for r in g["arcs"]]
    if g["type"] == "MultiPolygon": return [ring(r) for p in g["arcs"] for r in p]
    return []
GEO = topo["objects"]["countries"]["geometries"]

# The 21 UN members nobody on Gavelling has named as their nationality yet, as the map file spells them.
ABSENT = {"Barbados", "Belize", "Benin", "Burundi", "Central African Rep.", "Djibouti", "Eritrea", "Gabon", "Guinea-Bissau",
          "Madagascar", "Mauritania", "Micronesia", "Saint Lucia", "St. Vin. and Gren.", "Samoa", "San Marino",
          "São Tomé and Principe", "Seychelles", "Solomon Is.", "Tonga", "Vanuatu"}
NOT_COUNTED = {"W. Sahara", "Fr. S. Antarctic Lands", "Somaliland", "N. Cyprus"}

def path(pts, proj, d=1):
    s, last = [], None
    for lon, lat in pts:
        x, y = proj(lon, lat); q = (round(x, d), round(y, d))
        if last is None or abs(q[0] - last[0]) + abs(q[1] - last[1]) > .9: s.append(f"{q[0]:g},{q[1]:g}"); last = q
    return "M" + "L".join(s) + "Z" if len(s) > 2 else ""

def merc(w, lon0, lon1, lat_top):
    k = w / math.radians(lon1 - lon0)
    m = lambda la: math.log(math.tan(math.pi / 4 + math.radians(la) / 2))
    return lambda lo, la: ((math.radians(lo - lon0)) * k, (m(lat_top) - m(max(min(la, 84), -80))) * k)

def karachi(w=1248, h=1240):
    p = merc(w, 2, 128, 62.5)
    land = "".join(path(r, p) for g in GEO for r in rings(g) if any(-20 < a < 150 and -45 < b < 84 for a, b in r))
    print("karachi at", p(67.0, 24.86), {n: tuple(round(v) for v in p(*c)) for n, c in
          dict(london=(0, 51), berlin=(13.4, 52.5), istanbul=(29, 41), cairo=(31.2, 30), nairobi=(36.8, -1.3), singapore=(103.8, 1.35), beijing=(116.4, 39.9), dubai=(55.3, 25.2), kathmandu=(85.3, 27.7), colombo=(79.9, 6.9), tashkent=(69.2, 41.3)).items()})
    (OUT / "map-karachi.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><rect width="{w}" height="{h}" fill="#C3D5DC"/>'
        f'<path d="{land}" fill="#F2E9D6" stroke="#BFA97F" stroke-width="1.6" stroke-linejoin="round" fill-rule="evenodd"/></svg>')

def world(w=1248):
    cut = 168
    def p(lo, la):
        la = max(min(la, 78), -56); f = math.radians(la)
        my = lambda f: 1.25 * math.log(math.tan(math.pi / 4 + 0.4 * f))      # Miller
        k = w / (2 * math.pi)
        return (math.radians(lo + 180) * k, (my(math.radians(78)) - my(f)) * k)
    lit, fog, other, seen = "", "", "", set()
    for g in GEO:
        n = g["properties"]["name"]
        if n == "Antarctica": continue
        d = "".join(path(r, p) for r in rings(g) if max(a for a, _ in r) - min(a for a, _ in r) < 300 or n not in ("Russia", "Fiji"))
        if n in ABSENT: fog += d; seen.add(n)
        elif n in NOT_COUNTED: other += d
        else: lit += d
    print("absent not on this map:", ABSENT - seen)
    h = round(p(0, -56)[1])
    print("world", w, h, {n: tuple(round(v) for v in p(*c)) for n, c in dict(madagascar=(46.7, -19.5), mauritania=(-10.5, 20.3), car=(20.5, 6.6), gabon=(11.7, -0.6), eritrea=(39, 15.3), sanmarino=(12.45, 43.9), barbados=(-59.5, 13.2), belize=(-88.6, 17.2), vanuatu=(167, -16)).items()})
    (OUT / "map-world.svg").write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">'
        f'<path d="{other}" fill="#7A4A42"/><path id="lit" d="{lit}" fill="#F6E7CF" stroke="#8E2424" stroke-width=".9" stroke-linejoin="round" fill-rule="evenodd"/>'
        f'<path d="{fog}" fill="#B23A34" stroke="#F0C9A0" stroke-width="1.2"/></svg>')

karachi(); world()
