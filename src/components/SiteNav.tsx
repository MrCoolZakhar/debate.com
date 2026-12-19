'use client';

// Hover, tap or focus prefetch instead of viewport prefetch (Vercel cost, owner 30 Nov 2026): every page drew
// these links, so each view pre-loaded every route they point at. Same props and look as next/link.
import Link from '@/app/conferences/IntentLink';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useMemo, type CSSProperties } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useLanguage, useT } from '@/contexts/LanguageContext';
import { SESSION_LANGUAGES } from '@/lib/sessionLanguages';
import { Globe, Languages, Plus } from 'lucide-react';
import LanguageRequestDialog from '@/components/LanguageRequestDialog';
import { isSessionsPath } from '@/lib/sessionRoutes';
import ProfileAvatarMenu from '@/components/ProfileAvatar';
import BrandLogo from '@/components/BrandLogo';
import MobileTabBar from '@/components/MobileTabBar';
import NavBubble, { type NavBubbleTone } from '@/components/NavBubble';
import { useCreditDiscount } from '@/lib/creditDiscount';
import { CHRISTMAS_SALE_KEY, useRunningSale } from '@/lib/storeSale';
import AuthLink from '@/components/auth/AuthLink';
import { useCredits } from '@/hooks/useCredits';
import { CreditCoin } from '@/components/CreditCoin';
import { openCreditsPopup } from '@/lib/purchasePopup';
import AdventNavButton from '@/components/advent/AdventNavButton';
import ActivityNotices from '@/components/profile/ActivityNotices';
import { useMyActivity, useOpenSeenState, markActivitySeen, attentionRows, endActivityOpening } from '@/lib/myActivity';

// Six items since 19 Oct 2026: Start Session, List your Conference, Explore,
// Job Board, Pricing, Contact. History: five one-word items (owner, 25 Sep 2026): Sessions, Create,
// Explore, Pricing, Contact (Help until 18 Oct 2026). Sentence case since the owner's taste boards (25 Sep
// 2026: no tracked capitals; the active item is ink with a short forest
// underline, Airbnb's category-rail manner, not a forest pill). No stacked
// kicker words any more. CREATE is a plain link to /create, the chooser page
// (a committee or a conference; since 25 Sep 2026 the session creator lives at
// /create/sessions). Home, About us and Contact left the nav; the footer and
// the profile menu carry them. The five items are EQUAL columns.
// Two items carry a small kicker word stacked above them (owner, 25 Sep 2026:
// "'start' session with the start being smaller on top, the same with 'list
// your' conference"). They replace the old Sessions and Create items: Start /
// Session goes to the sessions landing, List your / Conference straight into
// creating a conference. The /create chooser is still reachable from those.
const NAV_LINKS_CONFIG: ReadonlyArray<{
  en: string; es: string; fr: string; ar: string; pt: string;
  kicker?: { en: string; es: string; fr: string; ar: string; pt: string };
  /** A small pixel bubble over the item (owner, 27 Nov 2026): Daily on Games; on the Store it names the running sale
   *  (Black Friday, or a Santa hat while christmas_2026 runs), shown only while a sale runs. */
  bubble?: { tone: NavBubbleTone; en: string; es: string; fr: string; ar: string; pt: string };
  href: string;
}> = [
  { en: 'Session', es: 'Sesión', fr: 'Session', ar: 'جلسة', pt: 'Sessão', kicker: { en: 'Start', es: 'Iniciar', fr: 'Lancer', ar: 'ابدأ', pt: 'Iniciar' }, href: '/sessions' },
  { en: 'Conference', es: 'Conferencia', fr: 'Conférence', ar: 'مؤتمر', pt: 'Conferência', kicker: { en: 'List your', es: 'Publica tu', fr: 'Publiez votre', ar: 'أضف', pt: 'Publique sua' }, href: '/conferences/new' },
  { en: 'Explore',  es: 'Explorar', fr: 'Explorer', ar: 'استكشف', pt: 'Explorar', href: '/conferences/explore' },
  // The cross-conference job board (prompt 1, 19 Oct 2026). Plain like Explore.
  { en: 'Job Board', es: 'Bolsa de Trabajo', fr: 'Offres', ar: 'الوظائف', pt: 'Vagas', href: '/jobs' },
  // MUNillion, the daily MUN game (prompt 91, 27 Nov 2026).
  { en: 'Games',    es: 'Juegos',   fr: 'Jeux',     ar: 'ألعاب', pt: 'Jogos',  href: '/munillion',
    bubble: { tone: 'daily', en: 'Daily', es: 'Diario', fr: 'Du jour', ar: 'يومي', pt: 'Diário' } },
  // Pricing became the Store (prompt 85, 27 Nov 2026).
  { en: 'Store',    es: 'Tienda',   fr: 'Boutique', ar: 'المتجر', pt: 'Loja',   href: '/store',
    bubble: { tone: 'sale', en: 'Black Friday', es: 'Black Friday', fr: 'Black Friday', ar: 'Black Friday', pt: 'Black Friday' } },
  // Reads Contact and opens the contact page; the help desk is linked from
  // there and from every footer (owner, 18 Oct 2026).
  { en: 'Contact',  es: 'Contacto', fr: 'Contact',  ar: 'اتصل بنا', pt: 'Contato', href: '/contact' },
];

// The eight languages added on 19 Dec 2026: [label, kicker, bubble] per nav item, by href.
// A missing word reads English. Black Friday is a name and stays as it is.
const NAV_MORE: Record<string, Partial<Record<string, readonly [string, string?, string?]>>> = {
  '/sessions': { zh: ['会议', '开始'], ru: ['Заседание', 'Начать'], ko: ['회의', '시작'], ja: ['会議', '開始'], de: ['Sitzung', 'Starten'], cs: ['Zasedání', 'Zahájit'], sk: ['Zasadnutie', 'Spustiť'], tr: ['Oturum', 'Başlat'] },
  '/conferences/new': { zh: ['大会', '发布你的'], ru: ['Конференция', 'Добавьте свою'], ko: ['컨퍼런스', '등록하기'], ja: ['大会', '掲載する'], de: ['Konferenz', 'Deine'], cs: ['Konference', 'Přidejte svou'], sk: ['Konferencia', 'Pridajte svoju'], tr: ['Konferans', 'Ekle:'] },
  '/conferences/explore': { zh: ['探索'], ru: ['Обзор'], ko: ['둘러보기'], ja: ['さがす'], de: ['Entdecken'], cs: ['Procházet'], sk: ['Preskúmať'], tr: ['Keşfet'] },
  '/jobs': { zh: ['职位'], ru: ['Вакансии'], ko: ['채용'], ja: ['募集'], de: ['Stellen'], cs: ['Pozice'], sk: ['Pozície'], tr: ['İlanlar'] },
  '/munillion': { zh: ['游戏', undefined, '每日'], ru: ['Игры', undefined, 'Сегодня'], ko: ['게임', undefined, '매일'], ja: ['ゲーム', undefined, '毎日'], de: ['Spiele', undefined, 'Täglich'], cs: ['Hry', undefined, 'Denně'], sk: ['Hry', undefined, 'Denne'], tr: ['Oyunlar', undefined, 'Günlük'] },
  '/store': { zh: ['商店'], ru: ['Магазин'], ko: ['스토어'], ja: ['ストア'], de: ['Shop'], cs: ['Obchod'], sk: ['Obchod'], tr: ['Mağaza'] },
  '/contact': { zh: ['联系'], ru: ['Контакты'], ko: ['문의'], ja: ['お問い合わせ'], de: ['Kontakt'], cs: ['Kontakt'], sk: ['Kontakt'], tr: ['İletişim'] },
};

/** A nav word in the active language: the item's own five, then NAV_MORE, then English. */
function navWord(words: { en: string }, language: string, more?: string): string {
  return (words as Record<string, string>)[language] ?? more ?? words.en;
}

/** SESSIONS lights on every sessions path (isSessionsPath), CREATE on the
 *  chooser and the creator under it, EXPLORE on /conferences/explore only
 *  (owner, 12 Oct 2026: it stayed lit on a conference's own page; a
 *  conference page, /conferences/all and /conferences/in/* light nothing),
 *  JOB BOARD on /jobs and everything under it, GAMES on /munillion and under it, STORE on /store and /store/credits,
 *  CONTACT on /contact only. */
function isExplorePath(pathname: string): boolean {
  return pathname === '/conferences/explore' || pathname.startsWith('/conferences/explore/');
}

function isNavLinkActive(pathname: string | null, href: string | null): boolean {
  if (!pathname || !href) return false;
  if (href === '/sessions') return isSessionsPath(pathname) && !pathname.startsWith('/create');
  if (href === '/conferences/new') return pathname.startsWith('/conferences/new');
  if (href === '/conferences/explore') return isExplorePath(pathname);
  if (href === '/jobs') return pathname === '/jobs' || pathname.startsWith('/jobs/');
  if (href === '/munillion') return pathname === '/munillion' || pathname.startsWith('/munillion/');
  if (href === '/store') return pathname === '/store' || pathname.startsWith('/store/');
  if (href === '/contact') return pathname === '/contact';
  return pathname === href;
}

interface SiteNavProps {
  /** No-op since 25 Sep 2026: there is ONE wordmark (BrandLogo). Still
   *  accepted because other pages pass it. */
  logoOverride?: { src: string; alt: string };
  /** No-op since 25 Sep 2026: the Conferences / Sessions lockups are retired
   *  and every header shows the one Gavelling wordmark. Still accepted because
   *  other pages pass it. */
  brand?: 'conferences' | 'sessions';
  /**
   * Overlay mode: the header floats transparently over the page's hero media
   * instead of occupying a 72px ivory strip that cuts the hero off at the top.
   * Ink-colored controls switch to light-on-dark treatment.
   */
  overlay?: boolean;
  /**
   * Hide the language (globe) toggle. Used on conference-side surfaces that
   * are not translated yet, so the toggle would offer no working choices.
   */
  hideLanguage?: boolean;
}

export default function SiteNav(props: SiteNavProps = {}) {
  // `logoOverride` and `brand` are still accepted (other pages pass them) but
  // no longer read: there is ONE wordmark since 25 Sep 2026.
  const { overlay = false, hideLanguage: hideLanguageProp = false } = props;
  const pathname = usePathname();
  // Languages are a sessions feature: every conferences-side page is English
  // only and shows no switcher (owner, 18 Sep 2026).
  const hideLanguage = hideLanguageProp || !isSessionsPath(pathname);
  const [requestLangOpen, setRequestLangOpen] = useState(false);
  const router = useRouter();
  const [hovered, setHovered] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const { user, profile, session, signOut, loading: authLoading } = useAuth();
  const { language, setLanguage } = useLanguage();
  const { balance: creditBalance, loading: creditsLoading } = useCredits();
  // The hamburger sheet is where a phone user looks first, and the avatar menu
  // beside it is easy to miss, so the sheet hand-rolls its own account block
  // with the unfinished-application entries too (with its own lazy fetch, gated on the sheet being open).
  //
  // Mirrors the dropdown's treatment: one gold-washed row PER draft, tagged
  // UNFINISHED and linking straight back into that application's wizard —
  // never an aggregate row, and never something that reads like attendance.
  //
  // Since 23 Sep 2026 that block is the same "Needs your attention" section as
  // the avatar menu (src/lib/myActivity.ts, components/profile/ActivityNotices),
  // drafts included, and opening the sheet stamps news as seen just as the menu does.
  const activityUid = authLoading ? null : user?.id ?? null;
  const activityToken = session?.access_token ?? null;
  const { items: activity } = useMyActivity(activityUid, activityToken, { maxAgeMs: menuOpen ? 60_000 : Infinity });
  const sheetSeen = useOpenSeenState(activityUid);
  const sheetStamped = useRef(false);
  useEffect(() => {
    if (!menuOpen) {
      // Closing ends the opening: rows seen in it leave the list and the bubble together.
      if (sheetStamped.current && activityUid) endActivityOpening(activityUid);
      sheetStamped.current = false;
      return;
    }
    if (!activityUid || sheetStamped.current || !activity) return;
    sheetStamped.current = true;
    markActivitySeen(activityUid, activityToken);
  }, [menuOpen, activityUid, activity, activityToken]);
  const sheetAttention = useMemo(
    () => attentionRows(activity, sheetSeen),
    [activity, sheetSeen],
  );
  const t = useT();
  // The Store bubble shows only while the Store's sale is running (the same read as the sale bar),
  // Black Friday for every sale but Christmas, which gets the Santa hat (prompt 19).
  const runningSale = useRunningSale();
  // Christmas draws a pixel Santa hat instead of words (prompt 19).
  const xmasHat = runningSale?.key === CHRISTMAS_SALE_KEY;
  // The person's Christmas discount (advent gift 6) takes the Store's bubble while it is live.
  const { pct: discountPct } = useCreditDiscount();
  const navLinks = NAV_LINKS_CONFIG.map(l => ({
    label: navWord(l, language, NAV_MORE[l.href]?.[language]?.[0]),
    kicker: l.kicker ? navWord(l.kicker, language, NAV_MORE[l.href]?.[language]?.[1]) : null,
    bubble: discountPct && l.href === '/store'
      ? { tone: 'discount' as const, text: `${discountPct}% OFF` }
      : l.bubble && (l.bubble.tone !== 'sale' || runningSale)
      ? { tone: l.bubble.tone === 'sale' && xmasHat ? 'xmas' as const : l.bubble.tone, text: navWord(l.bubble, language, NAV_MORE[l.href]?.[language]?.[2]) }
      : null,
    href: l.href,
  }));

  // The sheet animates on max-height, so it needs a PIXEL height — but that
  // height used to be hand-computed arithmetic (480px plus a per-draft
  // allowance). Anything the arithmetic did not know about was simply cut off:
  // on a sessions path the language block (four locale buttons plus "Request a
  // language", ~150px) pushed the content to 537px against the 480px cap, so
  // SIGN OUT / SIGN IN — the last row, and the only way out of an account —
  // was clipped and untappable at EVERY phone size. Measure the content
  // instead, and clamp it to the room left under the 72px bar so a short phone
  // scrolls the sheet rather than losing its last row.
  const sheetRef = useRef<HTMLDivElement>(null);
  const [sheetMax, setSheetMax] = useState(0);
  const [sheetScrolls, setSheetScrolls] = useState(false);
  useEffect(() => {
    // A closed sheet needs no measurement, and `sheetScrolls` is only ever read
    // together with `menuOpen`, so there is nothing to reset on the way out.
    if (!menuOpen) return;
    const el = sheetRef.current;
    if (!el) return;
    const measure = () => {
      const content = el.scrollHeight;
      // Leave the bar itself plus a little breathing room below the sheet.
      const room = Math.max(200, window.innerHeight - 72 - 12);
      setSheetMax(Math.min(content, room));
      setSheetScrolls(content > room);
    };
    measure();
    // Drafts and the credit balance arrive after the sheet is already open, so
    // re-measure on content growth rather than guessing at a dependency list.
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, [menuOpen]);

  useEffect(() => {
    function handleMouseDown(e: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangMenu(false);
      }
    }
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, []);

  async function handleSignOut() {
    await signOut();
    setMenuOpen(false);
    window.location.href = '/';
  }

  /*
    The desktop pill nav. It sits in the MIDDLE of the header row, between the
    logo (left) and the language/auth controls (right).

    It used to be `position: fixed; top: 0; z-40`, so it stayed pinned to the
    viewport while the rest of its own header scrolled away — a translucent
    object floating over whatever the page put in its top 72px. That is a
    collision machine, and it collided: the conference detail page's sticky
    section tabs stick at `top: 12px` under a `z-30`, so the pill covered them
    outright; the public CV bar is `sticky top-0 z-20`; the apply wizard's step
    rail (PREFERENCES / EXPERIENCE ...) scrolled straight under it. Raising the
    pill's z-index is the wrong direction — it is the thing doing the covering.
    Giving pages an opt-out (a data attribute, an observer that hides the nav
    when a sticky bar is in view) means the nav vanishes and reappears as you
    scroll, which is the "controls that vanish or move" the rulebook rules out,
    and it would still need every page to cooperate.

    UPDATE 24 Sep 2026 (owner: "the nav pill now doesn't move with the page as it
    scrolls, fix"): the pill is FIXED again, at the same 72px band it sits in at scroll
    top, z-40. The collisions below are handled at the sticky bars instead: on desktop
    (lg+, the only widths the pill exists at: six items (Start Session, List your Conference,
    Explore, Job Board, Pricing, Contact since 19 Oct 2026) fit from 1024px with the 28px logo,
    12px items and, below 1200px, the language toggle as its globe alone; under 1024 the phone
    menu takes over, as it did for five; see the arithmetic at itemStyle) every sticky bar on a page with this nav
    sticks at 84px or lower (conference page tabs and rail, explore filters; roles and
    account already did). A NEW sticky bar on a page with SiteNav must do the same.

    Before that (20 Sep): the pill was simply part of the header, like the two things beside it:
    absolutely centred inside `<nav>` (which is `relative`, or `absolute` in
    overlay mode — both are positioning contexts), at the exact y it already
    occupied at scroll top, so nothing moves visually. Nothing in the document
    is fixed to the top any more, so NO page can be covered by it, today or
    when a page grows a sticky bar tomorrow. The header is reachable the way
    the brand mark and the account menu already were: at the top of the page.

    Pointer events stay limited to the pill itself so the centred band cannot
    swallow a click meant for the logo row behind it.
  */
  const desktopPill = (
    <div
      className="hidden lg:flex fixed top-0 left-1/2 -translate-x-1/2 items-center pointer-events-none"
      // The Motion to Save bar (src/components/store/SaleBar.tsx) publishes how much of it is on screen.
      style={{ zIndex: 40, height: 72, top: 'var(--gv-sale-bar-offset, 0px)' }}
    >
        <div
          className="rounded-full pointer-events-auto"
          // EQUAL COLUMNS, six since 19 Oct 2026 (owner, 25 Sep 2026: shorter words bunched up on
          // the right). A grid of `1fr` columns on an auto-width pill sizes
          // every column to the widest label, so each item has the same hit
          // area and the same spacing, whatever the language.
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${navLinks.length}, 1fr)`,
            alignItems: 'center',
            backgroundColor: 'rgba(250, 248, 243, 0.72)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            border: '1px solid rgba(221, 212, 192, 0.85)',
            boxShadow: '0 8px 32px rgba(27, 56, 40, 0.12), 0 2px 8px rgba(27, 56, 40, 0.08)',
            padding: '3px 8px',
          }}
        >
          {navLinks.map((link) => {
            const active = isNavLinkActive(pathname, link.href);
            const hl = hovered === link.label;
            // One style for every item. Six labels in equal columns, each as
            // wide as "Conference" (about 5.7em bold) plus its side padding.
            // At 1024px: 12px type, about 7px padding, about 83px a column, a
            // 515px pill (half 258). Beside it: the logo group (56px gutter +
            // 142px logo, + a 38px globe-only language toggle on a sessions
            // path = 240px) and the account group (56px gutter + 76px credit
            // chip + 12px gap + 60px avatar = 204px), so from the centre there
            // is 512 - 240 = 272px: about 14px clear on a sessions path, 56px
            // elsewhere. 1280: 13.4px / 9px, a 583px pill with the full toggle
            // (264px group), 85px clear. 1440: 15px / 10px. 1920: 15px / 13px.
            // Never wrap. Spanish ("Bolsa de Trabajo", sessions paths only) is
            // the widest label and is tight below 1440.
            // Seven items since prompt 91 (Games, 27 Nov 2026): the side padding
            // is a little smaller (about 4px at 1024, 7px at 1280, 9px at 1440,
            // 14px at 1920), the type unchanged, so the pill is about 548px at
            // 1024, 652px at 1280 (326 from the centre against 376 free) and
            // 737px at 1440, still one line.
            const itemStyle: CSSProperties = {
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              gap: '4px',
              position: 'relative',
              whiteSpace: 'nowrap',
              minHeight: 36,
              padding: '4px clamp(4px, calc(1.1vw - 7px), 14px)',
              fontSize: 'clamp(12px, 1.05vw, 15px)',
              fontWeight: active ? 800 : 600,
              letterSpacing: '0',
              fontFamily: "var(--font-brand), sans-serif",
              color: active ? '#1C1410' : hl ? '#1C1410' : 'rgba(28, 20, 16, 0.62)',
              textDecoration: 'none',
              borderRadius: '9999px',
              transition: 'color 200ms cubic-bezier(0.22,1,0.36,1), background-color 200ms cubic-bezier(0.22,1,0.36,1), transform 200ms cubic-bezier(0.22,1,0.36,1)',
              backgroundColor: hl && !active ? 'rgba(27, 56, 40, 0.06)' : 'transparent',
              transform: hl && !active ? 'translateY(-1px)' : 'translateY(0)',
              border: 'none',
              cursor: 'pointer',
              lineHeight: 1.2,
            };
            const itemClass = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]';
            const underline = (
              <span aria-hidden style={{
                position: 'absolute',
                bottom: '1px',
                left: '30%',
                right: '30%',
                height: '2px',
                backgroundColor: '#1B3828',
                transform: active ? 'scaleX(1)' : 'scaleX(0)',
                transformOrigin: 'left',
                transition: 'transform 200ms ease',
                borderRadius: '2px',
              }} />
            );
            return (
              <Link
                key={link.label}
                href={link.href}
                onMouseEnter={() => setHovered(link.label)}
                onMouseLeave={() => setHovered(null)}
                aria-current={active ? 'page' : undefined}
                className={itemClass}
                style={link.kicker ? { ...itemStyle, flexDirection: 'column', gap: 0, lineHeight: 1, paddingTop: 2, paddingBottom: 4 } : itemStyle}
              >
                {link.kicker && (
                  <span style={{ fontSize: '10.5px', fontWeight: 600, color: 'rgba(28, 20, 16, 0.5)', letterSpacing: 0 }}>{link.kicker}</span>
                )}
                {link.label}
                {link.bubble && <NavBubble floating tone={link.bubble.tone} text={link.bubble.text} />}
                {underline}
              </Link>
            );
          })}
        </div>
    </div>
  );

  return (
    <>
      <nav
        className={`${overlay ? 'absolute top-0 left-0 right-0' : 'relative'} z-30 flex items-center justify-between px-6 md:px-14 shrink-0`}
        style={{ height: '72px' }}
      >
        {desktopPill}
        {/* Logo + language toggle (left side) */}
        <div className="flex items-center gap-1">
          {/* ONE wordmark (BrandLogo, /gavelling-logo.png), linked to /, white
              over hero media. `height` is the height of the visible WORD (the
              file carries large transparent margins that BrandLogo crops), so
              28px here (32 until 19 Oct 2026, made a little smaller so six nav
              items fit) is a normal, legible site logo in the 72px header. */}
          <span
            className="inline-flex items-center"
            onClick={() => setMenuOpen(false)}
            style={{ filter: overlay ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.35))' : undefined }}
          >
            <BrandLogo priority height={28} tone={overlay ? 'white' : 'ink'} />
          </span>

          {/* Language toggle (desktop only — mobile keeps its own toggle in the hamburger menu) */}
          {!hideLanguage && (
          <div className="hidden lg:block relative" ref={langMenuRef}>
            <div className="relative" suppressHydrationWarning>
              <button
                onClick={() => setShowLangMenu((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl transition-colors focus:outline-none"
                style={{ color: overlay ? '#EDE7D8' : '#1B3828', fontSize: '12px', fontWeight: 700, letterSpacing: '0.06em', textShadow: overlay ? '0 1px 4px rgba(0,0,0,0.35)' : undefined }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = overlay ? 'rgba(250,248,243,0.14)' : 'rgba(27,56,40,0.07)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
              >
                <Globe size={14} strokeWidth={2} aria-label={language.toUpperCase()} />
                {/* The code shows from 1200px; below it the globe alone, so six nav items fit at 1024. */}
                <span className="hidden min-[1200px]:inline" style={{ fontFamily: "var(--font-brand), sans-serif", fontWeight: 700, letterSpacing: '0.06em' }}>{language.toUpperCase()}</span>
              </button>
            </div>
            {showLangMenu && (
              <div
                className="absolute left-0 mt-1 w-36 rounded-xl overflow-y-auto"
                style={{
                  maxHeight: 'min(70vh, 560px)',
                  backgroundColor: '#FAF8F3',
                  border: '1px solid #DDD4C0',
                  boxShadow: '0 8px 24px rgba(27,56,40,0.12)',
                  zIndex: 50,
                }}
              >
                {SESSION_LANGUAGES.map(({ code: lang, nativeName }) => (
                  <button
                    key={lang}
                    onClick={() => { setLanguage(lang); setShowLangMenu(false); }}
                    className="w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none"
                    style={{
                      color: language === lang ? '#1B3828' : '#9A8A78',
                      fontWeight: language === lang ? 800 : 600,
                      fontFamily: "var(--font-brand), sans-serif",
                      letterSpacing: '0.04em',
                      backgroundColor: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                  >
                    {nativeName}
                    {language === lang && <span className="ml-1" style={{ color: '#B6871F' }}>✓</span>}
                  </button>
                ))}
                <div style={{ height: 1, backgroundColor: '#DDD4C0' }} />
                <button
                  type="button"
                  onClick={() => { setShowLangMenu(false); setRequestLangOpen(true); }}
                  className="w-full flex items-center gap-2 text-start px-4 py-2.5 text-sm transition-colors focus:outline-none"
                  style={{ color: '#1B3828', fontWeight: 700, fontFamily: "var(--font-brand), sans-serif", backgroundColor: 'transparent', border: 'none', cursor: 'pointer' }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(27,56,40,0.06)'; }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                >
                  <Languages size={14} strokeWidth={2.2} aria-hidden />
                  {t('lang_request_open')}
                </button>
              </div>
            )}
          </div>
          )}
        </div>

        {/* Desktop right actions */}
        <div className="hidden lg:flex items-center gap-3">

          {/* Credit chip: ONE button. The coin and the number are the whole
              pill, and a click anywhere on it opens the buy-credits pop-up
              without leaving the page (owner, 25 Sep 2026: it no longer links to
              Manage account, which the profile menu still does). The small gold
              + on its top-right corner is a signifier only (aria-hidden, takes no
              pointer). `data-credits-chip` stays on the button for the
              CreditsWelcomeModal spotlight. */}
          {/* The advent calendar, 1 to 24 December 2026 (owner, 1 Dec 2026). */}
          {user && <AdventNavButton />}

          {user && (
            <button
              type="button"
              data-credits-chip
              aria-label="Buy credits"
              title="Buy credits"
              onClick={() => openCreditsPopup({ context: 'header' })}
              // 30px pill; on a touch screen a pseudo-element widens the hit
              // area to 44px without changing what is drawn.
              className="relative flex items-center gap-1.5 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2 [@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:-inset-y-[7px] [@media(pointer:coarse)]:before:inset-x-0 [@media(pointer:coarse)]:before:content-['']"
              style={{
                backgroundColor: '#1B3828',
                color: '#EED98A',
                border: 'none',
                cursor: 'pointer',
                padding: '7px 16px 7px 14px',
                fontSize: '13px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                fontFamily: "var(--font-brand), sans-serif",
                transition: 'background-color 150ms ease',
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#2A5A3C'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.backgroundColor = '#1B3828'; }}
            >
              <CreditCoin size={16} />
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>{creditsLoading || creditBalance === null ? '…' : creditBalance}</span>
              {/* The + badge: 18px gold disc with an ivory ring, overlapping the
                  pill's top-right edge. Purely a signifier. */}
              <span
                aria-hidden
                className="absolute flex items-center justify-center rounded-full pointer-events-none"
                style={{
                  top: -6,
                  right: -6,
                  width: 18,
                  height: 18,
                  backgroundColor: '#EED98A',
                  color: '#1B3828',
                  boxShadow: '0 0 0 1.5px #FAF8F3',
                }}
              >
                <Plus size={12} strokeWidth={3} />
              </span>
            </button>
          )}

          {/* Auth section */}
          {user ? (
            /* Account button + shared dropdown */
            /* The avatar alone (picture, else initials) opens the shared menu. */
            <ProfileAvatarMenu size={60} />
          ) : (
            /* Signed-out: SIGN IN as a text link, the way the site draws links
               (owner, 25 Sep 2026: the gradient pill was hard to see over the
               dark hero). Light over the overlay, forest ink on light pages. */
            <AuthLink
              className="inline-flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A] focus-visible:ring-offset-2 rounded"
              style={{
                color: overlay ? '#FAF8F3' : '#1B3828',
                height: 42,
                padding: '0 6px',
                fontSize: '13px',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                fontFamily: "var(--font-brand), sans-serif",
                textDecoration: 'underline',
                textUnderlineOffset: '4px',
                textDecorationThickness: '1.5px',
                textShadow: overlay ? '0 1px 8px rgba(0,0,0,0.35)' : undefined,
                transition: 'color 150ms ease',
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.color = overlay ? '#EED98A' : '#B6871F'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.color = overlay ? '#FAF8F3' : '#1B3828'; }}
            >
              Sign in
            </AuthLink>
          )}
        </div>

        {/* Mobile: avatar (signed in) + hamburger */}
        <div className="lg:hidden flex items-center gap-2">
        {user && <ProfileAvatarMenu size={56} />}
        <button
          // 44x44: the tap-target floor. This button only ever renders on a
          // phone (the wrapper is lg:hidden), so desktop is untouched.
          className="flex flex-col justify-center items-center w-11 h-11 gap-1.5"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
        >
          <span
            className="block w-6 h-0.5 rounded-full transition-[transform,background-color] duration-300 origin-center"
            style={{
              backgroundColor: overlay ? '#EDE7D8' : '#1B3828',
              transform: menuOpen ? 'translateY(4px) rotate(45deg)' : 'none',
            }}
          />
          <span
            className="block w-6 h-0.5 rounded-full transition-[opacity,background-color] duration-300"
            style={{
              backgroundColor: overlay ? '#EDE7D8' : '#1B3828',
              opacity: menuOpen ? 0 : 1,
            }}
          />
          <span
            className="block w-6 h-0.5 rounded-full transition-[transform,background-color] duration-300 origin-center"
            style={{
              backgroundColor: overlay ? '#EDE7D8' : '#1B3828',
              transform: menuOpen ? 'translateY(-4px) rotate(-45deg)' : 'none',
            }}
          />
        </button>
        </div>
      </nav>
      <MobileTabBar />

      {/* Mobile dropdown menu.
          In overlay mode the <nav> is absolutely positioned (out of flow), so a
          normal-flow dropdown would collapse to the top of the hero and the
          floating logo/hamburger would sit on top of its first item (SESSIONS).
          Pin it just below the 72px nav bar so every tab is visible. */}
      <div
        className={`lg:hidden overflow-hidden transition-[max-height] duration-300 ${overlay ? 'absolute left-0 right-0 z-40' : 'relative z-20'}`}
        // Closed, the sheet is only max-height 0: take its links out of the
        // tab order and the accessibility tree too.
        inert={!menuOpen}
        aria-hidden={!menuOpen}
        style={{
          top: overlay ? '72px' : undefined,
          // Measured, never guessed — see the sheetMax effect above.
          maxHeight: menuOpen ? `${sheetMax}px` : '0px',
          // Only a sheet that genuinely does not fit scrolls; `overflow-hidden`
          // (the class) still handles the closed state and the X axis.
          overflowY: menuOpen && sheetScrolls ? 'auto' : undefined,
          overscrollBehavior: 'contain',
          WebkitOverflowScrolling: 'touch',
          backgroundColor: '#FAF8F3',
          borderBottom: menuOpen ? '1px solid #DDD4C0' : 'none',
        }}
      >
        <div ref={sheetRef} className="flex flex-col px-6 py-4 gap-1">
          {navLinks.map((link) => {
            const active = isNavLinkActive(pathname, link.href);
            const rowStyle: CSSProperties = {
              display: 'flex',
              alignItems: 'center',
              width: '100%',
              minHeight: 44,
              padding: '12px 16px',
              fontSize: '16px',
              fontWeight: active ? 800 : 600,
              color: active ? '#1C1410' : 'rgba(28, 20, 16, 0.7)',
              textDecoration: 'none',
              borderRadius: '10px',
              backgroundColor: active ? 'rgba(27, 56, 40, 0.07)' : 'transparent',
              borderLeft: active ? '3px solid #1B3828' : '3px solid transparent',
              transition: 'color 150ms ease, background-color 150ms ease, border-left-color 150ms ease',
              fontFamily: "var(--font-brand), sans-serif",
              textAlign: 'start',
            };
            const rowClass = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-inset';
            return (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={rowClass}
                style={rowStyle}
              >
                {link.kicker ? `${link.kicker} ${link.label.toLowerCase()}` : link.label}
                {link.bubble && <NavBubble tone={link.bubble.tone} text={link.bubble.text} />}
              </Link>
            );
          })}

          {!hideLanguage && (
            <>
              <div style={{ height: '1px', backgroundColor: '#DDD4C0', margin: '8px 0' }} />

              {/* Mobile language toggle */}
              <div className="grid grid-cols-3 gap-2 px-2 pb-1">
                {SESSION_LANGUAGES.map(({ code: lang, nativeName }) => (
                  <button
                    key={lang}
                    onClick={() => setLanguage(lang)}
                    className="py-2.5 rounded-xl text-sm font-bold focus:outline-none transition-colors"
                    style={{
                      backgroundColor: language === lang ? '#1B3828' : 'rgba(27,56,40,0.07)',
                      color: language === lang ? '#EED98A' : '#1B3828',
                      border: language === lang ? 'none' : '1px solid rgba(27,56,40,0.18)',
                      fontFamily: "var(--font-brand), sans-serif",
                      letterSpacing: '0.06em',
                      cursor: 'pointer',
                    }}
                  >
                    {nativeName}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => { setMenuOpen(false); setRequestLangOpen(true); }}
                className="mx-2 mt-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold focus:outline-none"
                style={{ width: 'calc(100% - 16px)', color: '#1B3828', fontFamily: "var(--font-brand), sans-serif", backgroundColor: 'transparent', border: '1px dashed rgba(27,56,40,0.3)', cursor: 'pointer' }}
              >
                <Languages size={15} strokeWidth={2.2} aria-hidden />
                {t('lang_request_open')}
              </button>
            </>
          )}

          <div style={{ height: '1px', backgroundColor: '#DDD4C0', margin: '8px 0' }} />

          {user ? (
            <>
              <div className="px-4 py-2">
                <p className="text-sm font-bold" style={{ color: '#1C1410', fontFamily: "var(--font-brand), sans-serif" }}>
                  {profile?.display_name ?? user.email?.split('@')[0]}
                </p>
                <p className="text-xs mt-0.5" style={{ color: '#9A8A78', fontFamily: "var(--font-brand), sans-serif" }}>
                  {profile?.email ?? user.email}
                </p>
              </div>

              {/* Needs your attention: invitations, payments, replies, drafts and
                  organiser work, each row a link to where it is done. */}
              <ActivityNotices items={sheetAttention} variant="sheet" onNavigate={() => setMenuOpen(false)} />

              {/* The phone's credit counter: the same one control as the desktop
                  chip. The whole row is a button that closes the sheet and opens
                  the buy-credits pop-up; the + badge on its corner is a signifier. */}
              <button
                type="button"
                aria-label="Buy credits"
                title="Buy credits"
                onClick={() => { setMenuOpen(false); openCreditsPopup({ context: 'header' }); }}
                className="relative flex w-full items-center gap-2 rounded-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] focus-visible:ring-offset-2"
                style={{
                  margin: '0 0 4px',
                  padding: '12px 16px',
                  minHeight: 44,
                  backgroundColor: 'rgba(27, 56, 40, 0.07)',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'start',
                }}
              >
                <CreditCoin size={16} />
                <span style={{ fontSize: '13px', fontWeight: 800, color: '#1B3828', fontFamily: "var(--font-brand), sans-serif", fontVariantNumeric: 'tabular-nums' }}>
                  {creditsLoading || creditBalance === null ? '…' : creditBalance}
                </span>
                <span style={{ marginLeft: 'auto', fontSize: '14px', fontWeight: 700, color: '#1B3828', fontFamily: "var(--font-brand), sans-serif" }}>
                  Buy credits
                </span>
                <span
                  aria-hidden
                  className="absolute flex items-center justify-center rounded-full pointer-events-none"
                  style={{
                    top: -6,
                    right: -6,
                    width: 18,
                    height: 18,
                    backgroundColor: '#EED98A',
                    color: '#1B3828',
                    boxShadow: '0 0 0 1.5px #FAF8F3',
                  }}
                >
                  <Plus size={12} strokeWidth={3} />
                </span>
              </button>

              <AdventNavButton variant="sheet" onOpen={() => setMenuOpen(false)} />

              <button
                onClick={handleSignOut}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '13px 16px',
                  fontSize: '15px',
                  fontWeight: 700,
                  color: '#8B2020',
                  backgroundColor: 'rgba(139, 32, 32, 0.08)',
                  border: '1px solid rgba(139, 32, 32, 0.2)',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  textAlign: 'center',
                  fontFamily: "var(--font-brand), sans-serif",
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <AuthLink
              onClick={() => setMenuOpen(false)}
              style={{
                display: 'block',
                padding: '13px 16px',
                fontSize: '14px',
                fontWeight: 800,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#1B3828',
                background: 'transparent',
                border: 'none',
                textAlign: 'center',
                textDecoration: 'underline',
                textUnderlineOffset: '4px',
                textDecorationThickness: '1.5px',
                fontFamily: "var(--font-brand), sans-serif",
              }}
            >
              Sign in
            </AuthLink>
          )}
        </div>
      </div>
      {!hideLanguage && <LanguageRequestDialog open={requestLangOpen} onClose={() => setRequestLangOpen(false)} />}
    </>
  );
}
