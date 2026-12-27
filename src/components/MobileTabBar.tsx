'use client';

// The phone tab bar (owner's taste board two, 25 Sep 2026: Airbnb's bottom bar,
// "no saved but rather join"). Phones and tablets only (below lg), on every page
// that has the site nav. Five tabs: Explore, Join, Games, Conferences, Profile. Games is a raised
// round picture in the middle (Peter, 22 Dec 2026: "oh my god so good"); it took Create's place,
// and starting a session or listing a conference stays in the menu.
// An Inbox tab waits for a participant inbox page (there is none yet).
// The page gets bottom padding so the bar never covers the footer.

// Hover, tap or focus prefetch instead of viewport prefetch (Vercel cost, owner 30 Nov 2026): every page drew
// these links, so each view pre-loaded every route they point at. Same props and look as next/link.
import Link from '@/app/conferences/IntentLink';
import { usePathname } from 'next/navigation';
import { Search, Ticket, Landmark, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import AuthLink from '@/components/auth/AuthLink';

const BAR_H = 62;

type Tab = { label: string; href: string; icon?: LucideIcon; active: (p: string) => boolean; needsAuth?: boolean };

const TABS: Tab[] = [
  { label: 'Explore', href: '/explore', icon: Search, active: (p) => p === '/explore' || p === '/explore/conferences' || p.startsWith('/explore/conferences/') || p === '/explore/jobs' || p.startsWith('/explore/jobs/') },
  { label: 'Join', href: '/join', icon: Ticket, active: (p) => p === '/join' || p === '/sessions' },
  { label: 'Games', href: '/munillion', active: (p) => p === '/munillion' || p.startsWith('/munillion/') },
  { label: 'Conferences', href: '/account/conferences', icon: Landmark, active: (p) => p.startsWith('/account/conferences'), needsAuth: true },
  { label: 'Profile', href: '/account/profile', icon: UserRound, active: (p) => p.startsWith('/account') && !p.startsWith('/account/conferences'), needsAuth: true },
];

export default function MobileTabBar() {
  const pathname = usePathname() ?? '';
  const { user, loading } = useAuth();

  // The creation flow has its own buttons at the foot: the Games picture covered Continue (Christian, 22 Dec 2026).
  if (pathname === '/conferences/new') return null;

  return (
    <>
      <style>{`
        @media (max-width: 1023px) { body { padding-bottom: calc(${BAR_H}px + env(safe-area-inset-bottom, 0px)); } }
        .gv-tab-games { width: 54px; height: 54px; margin-top: -30px; border-radius: 9999px; border: 3px solid #FFFFFF; background: #0B1220 url(/games/munillion-icon-192.webp) center / 118%; box-shadow: 0 6px 16px rgba(28,20,16,0.32); }
        .gv-tab-games.is-on { box-shadow: 0 0 0 2.5px #EED98A, 0 6px 16px rgba(28,20,16,0.32); animation: gv-tab-bump 500ms ease-out; }
        a:active > .gv-tab-games { transform: scale(0.94); }
        @keyframes gv-tab-bump { 0% { transform: scale(1); } 35% { transform: scale(1.22) translateY(-7px); } 100% { transform: scale(1); } }
        @media (prefers-reduced-motion: reduce) { .gv-tab-games.is-on { animation: none; } }
        .gv-tabbar a:focus-visible { outline: 2px solid #1B3828; outline-offset: -4px; border-radius: 10px; }
      `}</style>
      <nav
        aria-label="Main"
        className="gv-tabbar lg:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5"
        style={{
          height: `calc(${BAR_H}px + env(safe-area-inset-bottom, 0px))`,
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid rgba(28,20,16,0.10)',
          boxShadow: '0 -6px 20px rgba(27,56,40,0.06)',
        }}
      >
        {TABS.map(({ label, href, icon: Icon, active, needsAuth }) => {
          const on = active(pathname);
          const inner = (
            <>
              {Icon
                ? <Icon size={23} strokeWidth={on ? 2.3 : 1.8} aria-hidden="true" />
                : <span aria-hidden="true" className={`gv-tab-games${on ? ' is-on' : ''}`} />}
              {/* While auth loads the Profile / Log in word keeps its space but is hidden, so it never flips (prompt 94). */}
              <span style={{ fontSize: 11, fontWeight: on ? 800 : 600, lineHeight: 1, visibility: loading && label === 'Profile' ? 'hidden' : undefined }}>
                {needsAuth && !user && !loading && label === 'Profile' ? 'Log in' : label}
              </span>
            </>
          );
          const cls = 'flex flex-col items-center justify-center gap-1 focus:outline-none';
          // Inactive labels at 0.72 ink: about 7:1 on the white bar (0.55 was ~3.8:1).
          const style = { color: on ? '#1B3828' : 'rgba(28,20,16,0.72)', fontFamily: 'var(--font-brand), sans-serif', textDecoration: 'none' } as const;
          // Signed out, "Conferences" is a way to find conferences, not a login wall:
          // it goes to Explore. Profile still asks to log in.
          if (needsAuth && !user && !loading && label === 'Conferences') {
            return (
              <Link key={label} href="/explore" className={cls} style={style}>
                {inner}
              </Link>
            );
          }
          if (needsAuth && !user && !loading) {
            return <AuthLink key={label} next={href} className={cls} style={style}>{inner}</AuthLink>;
          }
          return (
            <Link key={label} href={href} aria-current={on ? 'page' : undefined} className={cls} style={style}>
              {inner}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
