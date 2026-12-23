'use client';

// ─────────────────────────────────────────────────────────────────────────────
// Homepage sections added 24 Sep 2026 (owner's brief), mounted by
// VariantStagefront.tsx. Kept in their own file so the big composition stays a
// thin list of sections.
//
//   LearnMunSection   third on the page: six evergreen guides from
//                     src/app/blog/posts.ts on a FOREST band (owner, 25 Sep
//                     2026), each a real <a href="/blog/<slug>"> in the HTML
//   AboutCards        last before the footer: "What is Model United Nations?"
//                     (the SEO explainer, text unchanged) beside "What is
//                     Gavelling?"
//
// Client module for the guide access read; the rest is static markup.
// ─────────────────────────────────────────────────────────────────────────────

// Hover, tap or focus prefetch, never on sight (Vercel cost, 3 Dec 2026).
import Link from '@/app/conferences/IntentLink';
import { Lock, BookOpen, Clock, GraduationCap, Landmark, MonitorSmartphone } from 'lucide-react';
import { CardPhoto } from '@/components/blog/BlogPhoto';
import type { PhotoId } from '@/components/blog/photos';
import { CREAM, FOREST, GOLD, PALE_GOLD, SANS } from './shared';
import { useGuideAccessMap } from '@/lib/useGuideAccess';
import GuideOwnedMark from '@/components/premiumGuides/GuideOwnedMark';

const INK = '#1C1410';
const INK_70 = '#4A4238';
const INK_55 = '#6B5F52';
const CARD = '#FFFDF8';

const eyebrow: React.CSSProperties = {
  fontFamily: SANS, fontWeight: 700, fontSize: 'clamp(12px, 0.8vw, 14px)', letterSpacing: '0.14em',
  textTransform: 'uppercase', color: GOLD, margin: '0 0 10px 0',
};

// Every text link on the page is bold and underlined (owner, 25 Sep 2026).
const textLink: React.CSSProperties = {
  fontFamily: SANS, fontWeight: 800, textDecoration: 'underline', textUnderlineOffset: '4px', textDecorationThickness: '1.5px',
};

// ── What is Model UN? + What is Gavelling? ───────────────────────────────

export function AboutCards() {
  // Half the text it had, and plain white cards with a soft forest-tinted
  // shadow (owner, 25 Sep 2026: "very text heavy, reduce by 50%", "cards don't
  // follow design rule"). No raised 3D card, no ivory card, no eyebrow.
  const card: React.CSSProperties = {
    borderRadius: 20,
    padding: 'clamp(22px, 2vw, 30px)',
    backgroundColor: '#FFFFFF',
    boxShadow: '0 0 0 1px rgba(27,56,40,0.07), 0 14px 32px rgba(27,56,40,0.09)',
  };
  const h2: React.CSSProperties = { fontFamily: SANS, fontWeight: 900, fontSize: 'clamp(22px, 2vw, 30px)', lineHeight: 1.1, letterSpacing: '-0.02em', color: INK, margin: 0 };
  const lead: React.CSSProperties = { fontFamily: SANS, fontSize: '15px', lineHeight: 1.6, color: INK_70, margin: '10px 0 0 0' };
  const term: React.CSSProperties = { fontFamily: SANS, fontWeight: 800, fontSize: '15px', color: INK };
  const desc: React.CSSProperties = { fontFamily: SANS, fontSize: '13.5px', lineHeight: 1.5, color: INK_70, margin: '2px 0 0 0' };
  return (
    <section
      className="px-5 md:px-14"
      style={{ backgroundColor: CREAM, paddingTop: 'clamp(40px, 4vw, 64px)', paddingBottom: 'clamp(40px, 4vw, 64px)' }}
    >
      <div className="mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5" style={{ maxWidth: '1280px' }}>
        {/* "What is Model UN?", the SEO explainer. */}
        <article style={card}>
          <h2 style={h2}>What is Model United Nations?</h2>
          <p style={lead}>
            Model United Nations, or <strong style={{ color: INK }}>MUN</strong>, is a simulation of
            the real UN. Students represent countries, debate world issues and write
            <strong style={{ color: INK }}> resolutions</strong> together. No experience needed.
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2" style={{ listStyle: 'none', margin: '16px 0 0 0', padding: 0, gap: '12px 18px' }}>
            {[
              ['Pick a committee', 'From the Security Council to a historical crisis'],
              ['Represent a country', 'Speak, vote and negotiate on its behalf'],
              ['Debate and negotiate', 'Speeches, blocs and caucuses'],
              ['Draft resolutions', 'Write them together, then vote'],
            ].map(([t, d]) => (
              <li key={t} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="flex-shrink-0" style={{ width: 7, height: 7, marginTop: 8, borderRadius: 9999, backgroundColor: GOLD }} />
                <div>
                  <div style={term}>{t}</div>
                  <p style={desc}>{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </article>

        {/* "What is Gavelling?" */}
        <article className="flex flex-col" style={card}>
          <h2 style={h2}>What is Gavelling?</h2>
          <p style={lead}>Free software for Model UN, built for the people in the room.</p>
          <dl className="grid grid-cols-1 sm:grid-cols-2" style={{ margin: '16px 0 0 0', gap: '12px 18px' }}>
            {[
              { icon: MonitorSmartphone, t: 'Sessions', d: 'Run a committee live, free, no account' },
              { icon: Landmark, t: 'Conferences', d: 'Applications, allocations and payments' },
              { icon: BookOpen, t: 'Your MUN CV', d: 'Every conference, verified and shareable' },
              { icon: GraduationCap, t: 'Learn MUN', d: 'Guides for your first conference and your tenth' },
            ].map(({ icon: Icon, t, d }) => (
              <div key={t} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="flex flex-shrink-0 items-center justify-center rounded-full" style={{ width: 30, height: 30, backgroundColor: PALE_GOLD, color: FOREST, boxShadow: 'inset 0 0 0 1.5px rgba(27,56,40,0.18)' }}>
                  <Icon size={15} strokeWidth={2.2} />
                </span>
                <div>
                  <dt style={term}>{t}</dt>
                  <dd style={desc}>{d}</dd>
                </div>
              </div>
            ))}
          </dl>
          <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-2" style={{ paddingTop: '16px' }}>
            <Link href="/sessions" className="inline-flex min-h-11 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded" style={{ ...textLink, fontSize: '15px', color: FOREST }}>Sessions</Link>
            <Link href="/organisers" className="inline-flex min-h-11 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded" style={{ ...textLink, fontSize: '15px', color: FOREST }}>For organisers</Link>
            <Link href="/blog" className="inline-flex min-h-11 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] rounded" style={{ ...textLink, fontSize: '15px', color: FOREST }}>Learn MUN</Link>
          </div>
        </article>
      </div>
    </section>
  );
}

// ── 3. Learn MUN (the blog), on forest ──────────────────────────────────────

/** A guide as the homepage needs it, picked on the server from the blog
 *  manifest (src/app/page.tsx), so the client bundle never carries the manifest. */
export interface HomeGuide {
  slug: string;
  title: string;
  description: string;
  readingMinutes: number;
  photo?: PhotoId;
  /** A premium guide (Unlimited): links to /guides/<slug>, shown with its
   *  title and description only, no photo. */
  premium?: boolean;
  /** Cover photo behind the frosted glass of a premium card. */
  cover?: string;
  /** This month's Gavelling Monthly update: drawn with its picture and a
   *  "New" mark beside `label` ("December 2026 update"). */
  update?: { label: string; image: string };
  /** The homepage's own words for a card, when they differ from the post's. */
  homeTitle?: string;
}

/** "How to Write a MUN Position Paper: Format, Tips & Examples" → the part
 *  before the colon, the words a reader scans for. */
function shortTitle(title: string): string {
  const i = title.indexOf(':');
  return i > 0 ? title.slice(0, i) : title;
}

export function LearnMunSection({ guides }: { guides: HomeGuide[] }) {
  // A premium guide the reader can read (Unlimited, or unlocked) is drawn as
  // an ordinary post card with its "Yours" / "Included" mark (26 Sep 2026).
  const access = useGuideAccessMap(guides.filter(g => g.premium).map(g => g.slug));
  if (guides.length === 0) return null;
  return (
    <section
      className="px-5 md:px-14"
      aria-labelledby="hs-learn-heading"
      style={{ backgroundColor: '#FFFFFF', paddingTop: 'clamp(40px, 4vw, 64px)', paddingBottom: 'clamp(40px, 4vw, 64px)' }}
    >
      <style>{`
        .hs-guide { transition: transform 200ms ease, box-shadow 200ms ease; }
        .hs-guide:hover { transform: translateY(-3px); box-shadow: 0 0 0 1px rgba(27,56,40,0.10), 0 26px 48px rgba(27,56,40,0.16) !important; }
        .hs-guide:focus-visible { outline: 2px solid ${FOREST}; outline-offset: 4px; }
        .hs-guide:hover .hs-guide-go { transform: translateX(3px); }
        .hs-guide-go { transition: transform 200ms ease; }
        .hs-learn-all { color: ${FOREST}; transition: color 160ms ease; }
        .hs-learn-all:hover { color: ${INK}; }
        .hs-learn-all:focus-visible { outline: 2px solid ${FOREST}; outline-offset: 3px; border-radius: 4px; }
      `}</style>
      <div className="mx-auto" style={{ maxWidth: '1280px' }}>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2" style={{ ...eyebrow, color: GOLD, margin: '0 0 8px 0' }}>
              <BookOpen size={14} strokeWidth={2.25} aria-hidden="true" /> News and guides
            </p>
            <h2
              id="hs-learn-heading"
              style={{ fontFamily: SANS, fontWeight: 900, fontSize: 'clamp(26px, 2.4vw, 40px)', letterSpacing: '-0.015em', color: INK, margin: '0 0 4px 0', textWrap: 'balance' }}
            >
              Learn MUN
            </h2>
            <p style={{ fontFamily: SANS, fontSize: 'clamp(15px, 1.05vw, 18px)', lineHeight: 1.6, color: INK_70, margin: 0 }}>
              Explore guides written to sharpen your MUN
            </p>
          </div>
          <Link
            href="/blog"
            className="hs-learn-all inline-flex min-h-11 items-center gap-1.5 self-start sm:self-auto focus:outline-none"
            style={{ ...textLink, fontSize: '15px', whiteSpace: 'nowrap' }}
          >
            All guides
          </Link>
        </div>

        <ul
          className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-5"
          style={{ listStyle: 'none', padding: 0, margin: '24px 0 0 0' }}
        >
          {guides.map(g => g.premium && !access[g.slug]?.can_read ? (
            // A premium guide looks premium (owner, 25 Sep 2026): a cover photo
            // under frosted glass, the lock, and "Unlock with Unlimited". Only
            // the title and description are shown; the guide itself is behind
            // the paywall on /guides/<slug>.
            <li key={g.slug} className="flex">
              <a
                href={`/guides/${g.slug}`}
                title={g.title}
                className="hs-guide relative flex w-full flex-col justify-end overflow-hidden focus:outline-none"
                style={{ borderRadius: 18, minHeight: 300, textDecoration: 'none', boxShadow: '0 0 0 1.5px rgba(184,148,58,0.55), 0 16px 34px rgba(27,56,40,0.16)' }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.cover ?? '/landing/organiser-desk.webp'} alt="" aria-hidden="true" loading="lazy" className="absolute inset-0 h-full w-full" style={{ objectFit: 'cover' }} />
                <div
                  className="relative"
                  style={{
                    margin: 12,
                    padding: '18px 18px 16px',
                    borderRadius: 14,
                    background: 'rgba(255, 253, 248, 0.62)',
                    backdropFilter: 'blur(14px) saturate(1.2)',
                    WebkitBackdropFilter: 'blur(14px) saturate(1.2)',
                    boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.6), 0 8px 24px rgba(15,26,19,0.18)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5" style={{ fontFamily: SANS, fontSize: '13px', fontWeight: 800, color: '#8A6414' }}>
                    <Lock size={14} strokeWidth={2.4} aria-hidden="true" /> Premium guide
                  </span>
                  <h3 style={{ fontFamily: SANS, fontWeight: 800, fontSize: 'clamp(18px, 1.35vw, 22px)', lineHeight: 1.2, letterSpacing: '-0.01em', color: INK, margin: '6px 0 0 0', textWrap: 'balance' }}>
                    {g.homeTitle ?? g.title}
                  </h3>
                  <p style={{ fontFamily: SANS, fontSize: '14px', lineHeight: 1.5, color: '#3A3128', margin: '6px 0 0 0', textWrap: 'pretty' }}>
                    {g.description}
                  </p>
                  <span
                    className="inline-flex items-center justify-center gap-2"
                    style={{ marginTop: 14, minHeight: 44, padding: '0 18px', borderRadius: 12, background: 'linear-gradient(135deg, #F4E4A6 0%, #EED98A 38%, #D6B24C 100%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65), 0 1px 2px rgba(120,86,14,0.25), 0 8px 20px -6px rgba(182,135,31,0.55)', color: '#1C1410', fontFamily: SANS, fontWeight: 800, fontSize: '14px', letterSpacing: '0.06em', textTransform: 'uppercase' }}
                  >
                    <Lock size={15} strokeWidth={2.4} aria-hidden="true" /> Unlock with Unlimited
                  </span>
                </div>
              </a>
            </li>
          ) : (
            <li key={g.slug} className="flex">
              <a
                href={g.premium ? `/guides/${g.slug}` : `/blog/${g.slug}`}
                title={g.title}
                className="hs-guide flex w-full flex-col overflow-hidden focus:outline-none"
                style={{ borderRadius: 18, backgroundColor: CARD, textDecoration: 'none', boxShadow: '0 0 0 1px rgba(27,56,40,0.08), 0 14px 30px rgba(27,56,40,0.10)' }}
              >
                {g.update ? (
                  <div style={{ aspectRatio: '2.3 / 1', backgroundColor: '#E4DCCA' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.update.image} alt="" aria-hidden="true" className="h-full w-full" style={{ objectFit: 'cover', display: 'block' }} />
                  </div>
                ) : g.premium ? (
                  <div style={{ aspectRatio: '2.3 / 1', backgroundColor: '#E4DCCA' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g.cover ?? '/landing/organiser-desk.webp'} alt="" aria-hidden="true" loading="lazy" className="h-full w-full" style={{ objectFit: 'cover', display: 'block' }} />
                  </div>
                ) : (
                  <div style={{ aspectRatio: '2.3 / 1', backgroundColor: '#E4DCCA' }}>
                    {g.photo ? (
                      <CardPhoto id={g.photo} />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center" style={{ color: FOREST }}>
                        <BookOpen size={32} strokeWidth={1.6} aria-hidden="true" />
                      </div>
                    )}
                  </div>
                )}
                <div className="flex flex-1 flex-col" style={{ padding: '16px 18px 16px' }}>
                  {g.update && (
                    <span className="inline-flex items-center gap-2" style={{ fontFamily: SANS, fontSize: '13px', fontWeight: 800, color: FOREST, marginBottom: '6px' }}>
                      <span style={{ color: GOLD }}>New</span>
                      <span>{g.update.label}</span>
                    </span>
                  )}
                  {g.premium && (
                    <span className="inline-flex items-center" style={{ fontFamily: SANS, fontSize: '13px', fontWeight: 800, color: GOLD, marginBottom: '6px' }}>
                      Premium guide
                      <GuideOwnedMark slug={g.slug} access={access[g.slug] ?? null} />
                    </span>
                  )}
                  <h3 style={{ fontFamily: SANS, fontWeight: 800, fontSize: 'clamp(16px, 1.1vw, 18px)', lineHeight: 1.25, letterSpacing: '-0.01em', color: INK, margin: 0, textWrap: 'balance' }}>
                    {g.homeTitle ?? (g.premium || g.update ? g.title : shortTitle(g.title))}
                  </h3>
                  <p style={{ fontFamily: SANS, fontSize: '14px', lineHeight: 1.5, color: INK_70, margin: '6px 0 0 0', textWrap: 'pretty' }}>
                    {g.description}
                  </p>
                  <div className="mt-auto flex items-center justify-between" style={{ paddingTop: '12px' }}>
                    <span className="inline-flex items-center gap-1.5" style={{ fontFamily: SANS, fontSize: '13px', fontWeight: 600, color: INK_55, fontVariantNumeric: 'tabular-nums' }}>
                      <Clock size={13} strokeWidth={2.25} aria-hidden="true" /> {g.readingMinutes} min read
                    </span>
                    <span className="hs-guide-go" style={{ fontFamily: SANS, fontSize: '14px', fontWeight: 800, color: FOREST, textDecoration: 'underline', textUnderlineOffset: '3px' }}>
                      Read
                    </span>
                  </div>
                </div>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
