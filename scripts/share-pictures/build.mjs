#!/usr/bin/env node
/**
 * Draws the fixed share pictures in public/og/ (1200x630 JPG, under 300 KB for WhatsApp):
 * jobs, organisers, join, about, guides and one per premium guide (guide-<slug>).
 *
 *   node scripts/share-pictures/build.mjs            all of them
 *   node scripts/share-pictures/build.mjs jobs about only these
 *
 * Preview apps keep a URL's picture for good: after changing one, raise the `?v=` where the page
 * names it (src/app/jobs, organisers, about, guides). A new guide needs a line in GUIDES and a run.
 * What must be read stays in the middle 630 px, because chat lists crop to a square.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(join(root, 'package.json'));
const sharp = require('sharp');
const { ImageResponse } = require('next/og');

const W = 1200, H = 630, MAX_BYTES = 300 * 1024;
const el = (type, style, children, props = {}) => ({ type, props: { style, children, ...props } });
const box = (style, children) => el('div', { display: 'flex', ...style }, children);
const img = (src, width, height, style = {}) => el('img', style, undefined, { src, width, height });
const uri = (buf, type) => `data:image/${type};base64,${buf.toString('base64')}`;
const file = (p) => join(root, 'public', p);
const fonts = [['ExtraBold', 800], ['Bold', 700]].map(([n, weight]) => {
  const b = readFileSync(join(root, `src/app/api/og/_shared/Inter-${n}.ttf`));
  return { name: 'Inter', weight, style: 'normal', data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
});

const logo = async (name) => uri(await sharp(file(name)).png().toBuffer(), 'png');

/** The family of public/og/gavelling.jpg: a photo under a dark layer, the logo, big white words. */
async function photoPicture({ photo, position = 'centre', lines, size = 104 }) {
  const back = uri(await sharp(file(photo)).resize(W, H, { fit: 'cover', position }).jpeg({ quality: 88 }).toBuffer(), 'jpeg');
  return box({ width: W, height: H, position: 'relative', fontFamily: 'Inter', backgroundColor: '#111' }, [
    img(back, W, H, { position: 'absolute', top: 0, left: 0 }),
    box({ position: 'absolute', top: 0, left: 0, width: W, height: H, backgroundColor: 'rgba(8,14,11,0.58)' }),
    box({ position: 'absolute', top: 0, left: 0, width: W, height: H, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }, [
      img(await logo('gavelling-logo-ecosystem-light.webp'), 362, 90, { marginBottom: 34 }),
      ...lines.map((l) => box({ color: '#fff', fontSize: size, fontWeight: 800, letterSpacing: -size * 0.035, lineHeight: 1.06 }, l)),
    ]),
  ]);
}

/** The About page's map with the ambassadors' faces, on the page's own ground. */
async function aboutPicture() {
  const src = readFileSync(join(root, 'src/app/about/ambassadors.ts'), 'utf8');
  const points = Object.fromEntries([...src.matchAll(/^ {2}'([^']+)':\s+\[(-?[\d.]+), (-?[\d.]+)\]/gm)].map((m) => [m[1], [Number(m[2]), Number(m[3])]]));
  const people = [...src.matchAll(/country: '([^']+)',.*photo: '([^']+)'/g)].map((m) => ({ country: m[1], photo: m[2] }));
  const mw = 1240, mh = mw / (182 / 78), left = -20, top = 76, d = 60;
  const map = uri(await sharp(Buffer.from(readFileSync(file('about/world-dots.svg'), 'utf8').replace('<svg ', '<svg width="1240" height="531" '))).png().toBuffer(), 'png');
  const round = Buffer.from(`<svg width="${d * 2}" height="${d * 2}"><circle cx="${d}" cy="${d}" r="${d}"/></svg>`);
  // One face per country, and none closer than a face's width to another.
  const placed = [];
  for (const p of people) {
    const at = points[p.country];
    if (!at) continue;
    const x = left + ((at[1] + 175.601) / 0.13848 / 2548) * mw, y = top + (((at[0] - 99.482) / -0.126977 - 130) / 1092) * mh;
    if (y > 392 || placed.some((q) => Math.hypot(q.x - x, q.y - y) < d * 0.98)) continue;
    placed.push({ x, y, face: uri(await sharp(file(p.photo)).resize(d * 2, d * 2).composite([{ input: round, blend: 'dest-in' }]).png().toBuffer(), 'png') });
  }
  return box({ width: W, height: H, position: 'relative', fontFamily: 'Inter', backgroundColor: '#E9E1D1' }, [
    img(map, mw, Math.round(mh), { position: 'absolute', left, top, opacity: 0.5 }),
    ...placed.map((p) => box({ position: 'absolute', left: p.x - d / 2, top: p.y - d / 2, width: d, height: d, borderRadius: 99, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 16px rgba(60,44,20,0.35)' }, [img(p.face, d - 8, d - 8)])),
    box({ position: 'absolute', top: 34, left: 0, width: W, justifyContent: 'center' }, [img(await logo('gavelling-logo-ecosystem.webp'), 306, 78)]),
    box({ position: 'absolute', bottom: 34, left: 0, width: W, flexDirection: 'column', alignItems: 'center' }, ['Made by Those', 'Who Love MUN'].map((l) => box({ color: '#1C1410', fontSize: 82, fontWeight: 800, letterSpacing: -3, lineHeight: 1.04 }, l))),
  ]);
}

/** The covers are the ones the guides wear on the site (src/lib/premiumGuides/covers.ts). */
const GUIDES = {
  'best-delegate-playbook': { photo: 'roles/delegate.jpg', lines: ['The Best', 'Delegate', 'Playbook'] },
  'chairing-playbook': { photo: 'roles/chair-cover.webp', lines: ['Chairing So', 'the Room', 'Loves You'] },
  'sponsorship-playbook': { photo: 'landing/organiser-desk.jpg', lines: ['300+ MUN', 'Sponsors'] },
  'regional-growth-playbook': { photo: 'landing/podium-speaker.jpg', lines: ['Growing Your', 'Conference'] },
  'clause-bank': { photo: 'roles/secretariat-cover.webp', lines: ['The Clause', 'Bank'] },
  'committee-design': { photo: 'roles/chair-card.webp', lines: ['Designing Your', 'Committees'] },
  'specialised-committees': { photo: 'roles/secretariat.webp', lines: ['Specialised', 'Committees'] },
  'partnerships-playbook': { photo: 'onboarding/handshake-01.jpg', lines: ['The', 'Partnerships', 'Playbook'] },
  'paid-chairing-playbook': { photo: 'onboarding/lecture-01.jpg', lines: ['The Paid', 'Chairing', 'Playbook'] },
};

const PICTURES = {
  jobs: () => photoPicture({ photo: 'onboarding/podium-01.jpg', lines: ['MUN', 'Job Board'], size: 122 }),
  organisers: () => photoPicture({ photo: 'onboarding/hall-01.jpg', lines: ['Run your', 'conference', 'free'], size: 108 }),
  join: () => photoPicture({ photo: 'blog/photos/mun-bratislava-vote.webp', lines: ['Join your', 'committee'], size: 118 }),
  guides: () => photoPicture({ photo: 'roles/secretariat-cover.webp', lines: ['Premium', 'MUN Guides'], size: 100 }),
  about: aboutPicture,
  ...Object.fromEntries(Object.entries(GUIDES).map(([slug, g]) => [`guide-${slug}`, () => photoPicture({ ...g, size: g.lines.length > 2 ? 94 : 86 })])),
};

const only = process.argv.slice(2);
for (const [name, draw] of Object.entries(PICTURES)) {
  if (only.length && !only.includes(name)) continue;
  const png = Buffer.from(await new ImageResponse(await draw(), { width: W, height: H, fonts }).arrayBuffer());
  const jpg = await sharp(png).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  if (jpg.length > MAX_BYTES) throw new Error(`${name} is ${jpg.length} bytes, over the 300 KB WhatsApp allows`);
  writeFileSync(file(`og/${name}.jpg`), jpg);
  console.log(`public/og/${name}.jpg`, `${Math.round(jpg.length / 1024)} KB`);
}
