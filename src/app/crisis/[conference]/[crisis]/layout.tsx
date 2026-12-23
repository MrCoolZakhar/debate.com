'use client';
// Gavelling Crisis shell: resolves the viewer, then draws the dark red rail and the top bar
// around every page of one crisis. Pages read the shared state with useCrisis().

import { DEMO_HREF, DEMO_ID } from '../../landing/demo';
import DemoPicker from '../../components/command/DemoPicker';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, ScrollText, Map as MapIcon, Newspaper, ContactRound, UsersRound, Settings, Presentation,
  Home, LogOut, KeyRound, CalendarClock, Boxes, Ellipsis, MessagesSquare, FileSpreadsheet,
} from 'lucide-react';
import BrandLogo from '@/components/BrandLogo';
import ProfileAvatarMenu from '@/components/ProfileAvatar';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { clearCrisisToken, readCrisisToken } from '@/lib/crisis/client';
import { codeLogout } from '@/lib/crisis/api';
import { ROLE_LABEL, type CrisisRole } from '@/lib/crisis/types';
import { CK, Btn, MotionStyles } from '../../crisisKit';
import { CrisisProvider, crisisBase, useCrisisGate, type CrisisContextValue } from './CrisisContext';
import NewsPopup from '../../components/news/NewsPopup';
import ApprovalQueue from '../../components/news/ApprovalQueue';
import CabinetDirectivePrompt from '../../components/directives/CabinetDirectivePrompt';
import ChairDirectivePrompt from '../../components/chair/ChairDirectivePrompt';
import DelegateReplyPrompt from '../../components/delegate/DelegateReplyPrompt';
import MeetingInvitePrompt from '../../components/meetings/MeetingInvitePrompt';
import GiftPrompt from '../../components/delegate/GiftPrompt';
import { BarSlotContext } from '../../components/PageBar';
import ViewingAsBanner from '../../components/command/ViewingAsBanner';
import NotificationBell from '../../components/notifications/NotificationBell';
import { HoverHint } from '@/components/HoverHint';
import { CharacterProfileProvider } from '../../components/character/CharacterProfileHost';
import { useBackroomMessages } from '../../components/messages/useBackroomMessages';

interface NavItem { href: string; label: string; icon: React.ReactNode; section?: string }

function navFor(role: CrisisRole, base: string): NavItem[] {
  // The whole sidebar for every role (Peter, 26 Oct 2026).
  const ic = (I: typeof Home) => <I size={19} strokeWidth={1.6} />;
  const map: NavItem = { href: `${base}/map`, label: 'Map', icon: ic(MapIcon) };
  const news = (section?: string): NavItem => ({ href: `${base}/news`, label: 'News', icon: ic(Newspaper), section });
  const meetings = (section?: string): NavItem => ({ href: `${base}/meetings`, label: 'Meetings', icon: ic(CalendarClock), section });
  const characters = (section?: string): NavItem => ({ href: `${base}/characters`, label: 'Characters', icon: ic(ContactRound), section });
  const resources = (section?: string): NavItem => ({ href: `${base}/resources`, label: 'Resources', icon: ic(Boxes), section });
  // Messages between delegates and the crisis team outside a directive (docs/crisis/sql/052).
  const messages = (section?: string): NavItem => ({ href: `${base}/messages`, label: 'Messages', icon: ic(MessagesSquare), section });
  if (role === 'director' || role === 'assistant_director' || role === 'organiser') {
    return [
      { href: base, label: 'Command', icon: ic(LayoutDashboard) },
      map,
      { href: `${base}/directives`, label: 'Directives', icon: ic(ScrollText), section: 'RUN' },
      messages('RUN'), news('RUN'), meetings('RUN'),
      characters('WORLD'), resources('WORLD'),
      { href: `${base}/staff`, label: 'Staff and access', icon: ic(UsersRound), section: 'SET UP' },
      { href: `${base}/settings`, label: 'Settings', icon: ic(Settings), section: 'SET UP' },
      // Export is its own page, for the director and the assistant director only (round 2, 14 Dec 2026).
      ...(role === 'organiser' ? [] : [{ href: `${base}/export`, label: 'Export', icon: ic(FileSpreadsheet), section: 'SET UP' }]),
    ];
  }
  if (role === 'backroomer') {
    return [
      { href: base, label: 'Dashboard', icon: ic(LayoutDashboard) },
      { href: `${base}/directives`, label: 'Directives', icon: ic(ScrollText) },
      messages(),
      map,
      news('RUN'), meetings('RUN'),
      characters('WORLD'), resources('WORLD'),
    ];
  }
  if (role === 'chair') {
    return [{ href: base, label: 'Front room', icon: ic(Presentation) }, { href: `${base}/directives`, label: 'Directives', icon: ic(ScrollText) }, map, news(), meetings(), characters()];
  }
  // Delegates: "Cabinet" (Peter, 26 Oct 2026). History is a tab inside the Map page for everybody (27 Oct 2026).
  return [{ href: base, label: 'My crisis', icon: ic(Home) }, { href: `${base}/directives`, label: 'Directives', icon: ic(ScrollText) }, map, news(), meetings(), characters()];
}

const PAGE_TITLE: Record<string, string> = {
  map: 'Map', history: 'Map', directives: 'Directives', messages: 'Messages', news: 'News', meetings: 'Meetings', characters: 'Characters',
  resources: 'Resources', staff: 'Staff and Access', settings: 'Settings', export: 'Export', setup: 'Set Up',
};
const HOME_TITLE: Partial<Record<CrisisRole, string>> = {
  director: 'Command', assistant_director: 'Command', organiser: 'Command', backroomer: 'Dashboard', chair: 'Front Room',
};

/** From this width the bar has room for a page's own buttons. */
const BAR_ROOM = '(min-width: 1200px)';
const watchBarRoom = (cb: () => void) => {
  const m = window.matchMedia(BAR_ROOM);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};

/** The red count on a rail or phone-bar icon (unread messages). */
function NavBadge({ n }: { n: number | undefined }) {
  if (!n) return null;
  return (
    <span aria-label={`${n} unread`} style={{ position: 'absolute', top: -6, right: -8, minWidth: 17, height: 17, padding: '0 4px', borderRadius: 9, background: '#E5484D', color: '#FFFFFF', fontSize: 10.5, fontWeight: 800, lineHeight: '17px', textAlign: 'center', boxShadow: '0 0 0 2px #6A1919' }}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

/** The top bar and the rail, with the unread count on Messages (one read for both). */
function ShellNav({ v, items, onSlot }: { v: CrisisContextValue; items: NavItem[]; onSlot: (el: HTMLElement | null) => void }) {
  const canMessage = v.staff || (v.role === 'delegate' && !!v.characterId);
  const box = useBackroomMessages(v.ref, { enabled: canMessage, staff: v.staff, memberId: v.memberId });
  const badges = useMemo(() => ({ [`${crisisBase(v.ref)}/messages`]: box.unreadTotal }), [v.ref, box.unreadTotal]);
  return (
    <>
      <TopBar v={v} items={items} badges={badges} onSlot={onSlot} />
      <Rail v={v} items={items} badges={badges} />
    </>
  );
}

function Rail({ v, items, badges }: { v: CrisisContextValue; items: NavItem[]; badges: Record<string, number> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // A new page closes the rail (adjusted while rendering, so no effect sets state).
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) { setShownPath(pathname); setOpen(false); }
  // Opens on hover, on focus and on a tap (a touch screen has no hover); a tap anywhere else closes it again.
  const rail = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (rail.current && !rail.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  // The active page's highlight slides between items (one transform, set from the active link's position; no state, no tick).
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const armed = useRef(false);
  useLayoutEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[data-rail-active="true"]');
    const p = pill.current;
    if (!p) return undefined;
    if (!el) { p.style.opacity = '0'; return undefined; }
    p.style.opacity = '1';
    // Measured against the nav: the hint around a folded link is positioned, so the link's own offsetTop is always 0 there.
    const box = nav.current as HTMLElement;
    p.style.transform = `translateY(${el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop}px)`;
    if (armed.current) return undefined;
    const f = requestAnimationFrame(() => { armed.current = true; p.style.transition = 'transform 260ms cubic-bezier(0.22,1,0.36,1), opacity 160ms ease'; });
    return () => cancelAnimationFrame(f);
  }, [pathname, items, open]);
  return (
    <aside
      ref={rail}
      aria-label="Crisis navigation"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onClick={(e) => { if (!(e.target as Element).closest('a')) setOpen(true); }}
      onFocus={(e) => { if (e.target instanceof Element && e.target.matches(':focus-visible')) setOpen(true); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}
      className="hidden md:flex flex-col fixed"
      style={{
        left: 14, top: 66, bottom: 14, width: open ? 256 : 68, zIndex: 25, background: CK.redGrad, borderRadius: 26,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), 0 14px 32px rgba(58,14,15,0.32), 0 2px 6px rgba(58,14,15,0.2)',
        overflow: 'hidden', transition: 'width 280ms cubic-bezier(0.22,1,0.36,1)', fontFamily: CK.font,
      }}
    >
      <div className="flex items-center" style={{ gap: 12, padding: 14, borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
        <span className="flex-shrink-0 grid place-items-center" style={{ width: 40, height: 40, borderRadius: '50%', background: 'rgba(0,0,0,0.25)', boxShadow: '0 0 0 2px rgba(238,217,138,0.55)' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v.conference.logo_url || '/committee-emblems/crisis.svg'} alt="" width={40} height={40} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }} />
        </span>
        <div style={{ opacity: open ? 1 : 0, transition: 'opacity 200ms ease 60ms', whiteSpace: open ? 'normal' : 'nowrap', overflowWrap: 'anywhere', minWidth: 0 }}>
          <b style={{ display: 'block', fontSize: 15, fontWeight: 800, color: '#FFF4E6' }}>{v.core.crisis.name}</b>
          <span style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'rgba(255,232,214,0.7)' }}>
            {v.core.crisis.kind === 'joint' ? `Joint crisis · ${v.core.cabinets.length} cabinets` : 'Single cabinet'}
          </span>
        </div>
      </div>
      <nav ref={nav} className="flex-1 overflow-y-auto overflow-x-hidden" style={{ padding: '8px 12px', scrollbarWidth: 'none', position: 'relative' }}>
        <span ref={pill} aria-hidden className="motion-reduce:!transition-none" style={{ position: 'absolute', left: 12, right: 12, top: 0, height: 42, borderRadius: 12, background: '#F8EFE5', boxShadow: '0 4px 14px rgba(20,4,4,0.3)', opacity: 0, pointerEvents: 'none' }} />
        {items.map((it, i) => {
          const active = it.href === pathname || (it.href !== crisisBase(v.ref) && pathname?.startsWith(it.href + '/'));
          const header = it.section && it.section !== items[i - 1]?.section ? it.section : null;
          return (
            <div key={it.href}>
              {header && <div aria-hidden style={{ margin: '9px 0 7px', borderTop: '1px solid rgba(255,255,255,0.1)' }} />}
              {(() => {
                const link = (
                  <Link
                    href={it.href}
                    data-rail-active={active ? 'true' : undefined}
                    onClick={() => setOpen(false)}
                    className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]"
                    style={{
                      position: 'relative', zIndex: 1, gap: 12, height: 42, padding: '0 11px', margin: '2px 0', borderRadius: 12, textDecoration: 'none', fontWeight: 600, fontSize: 14.5,
                      background: 'transparent', color: active ? CK.red2 : 'rgba(255,232,214,0.78)', transition: 'color 200ms ease',
                    }}
                  >
                    <span className="flex-shrink-0" style={{ lineHeight: 0, position: 'relative' }}>{it.icon}<NavBadge n={badges[it.href]} /></span>
                    <span style={{ whiteSpace: 'nowrap', opacity: open ? 1 : 0, transition: 'opacity 200ms ease 60ms' }}>{it.label}</span>
                  </Link>
                );
                return open ? link : <HoverHint text={it.label} side="bottom">{link}</HoverHint>;
              })()}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}

function TopBar({ v, items, badges, onSlot }: { v: CrisisContextValue; items: NavItem[]; badges: Record<string, number>; onSlot: (el: HTMLElement | null) => void }) {
  const router = useRouter();
  const pathname = usePathname();
  // No background at rest (house rule); a soft one once the page scrolls under the bar.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const { user } = useAuth();
  // Phone bar: the first five pages, then "More" for the rest (opened in place above the bar, closed by a tap elsewhere or a new page).
  const [more, setMore] = useState(false);
  const [moreAt, setMoreAt] = useState(pathname);
  if (moreAt !== pathname) { setMoreAt(pathname); setMore(false); }
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!more) return;
    const away = (e: PointerEvent) => { if (bar.current && !bar.current.contains(e.target as Node)) setMore(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [more]);
  const shown = items.length <= 6 ? items : items.slice(0, 5);
  const rest = items.length <= 6 ? [] : items.slice(5);
  const restActive = rest.some((it) => it.href === pathname || (pathname?.startsWith(it.href + '/') ?? false));
  const codeUser = !v.memberId ? false : !!readCrisisToken(v.ref.conf, v.ref.crisis);
  // A token on a device that is also signed in to an account is a director's "View as".
  const viewingAs = codeUser && !!user;
  const page = pathname?.slice(crisisBase(v.ref).length).split('/')[1] ?? '';
  const title = page ? PAGE_TITLE[page] ?? '' : HOME_TITLE[v.role] ?? 'My Crisis';
  // Command and the backroom's dashboard have the crisis's own name as their heading.
  const Title = !page && v.staff ? 'p' : 'h1';
  // In a test view the "Test view" strip floats over the middle of the bar, so the buttons stay on the page.
  const barRoom = useSyncExternalStore(watchBarRoom, () => window.matchMedia(BAR_ROOM).matches, () => false) && !viewingAs;
  const signOutCode = async () => {
    try { await codeLogout(v.ref); } catch { /* the token is cleared below anyway */ }
    clearCrisisToken(v.ref.conf, v.ref.crisis);
    // In the demo this lands on "Who Do You Want to Be?" again.
    if (viewingAs) window.location.assign(`/crisis/${v.ref.conf}/${v.ref.crisis}`);
    else router.replace('/crisis');
  };
  return (
    <>
    {/* Never a fixed height: a long name, a "Back to my account" button or a narrow window wraps the bar onto a second row
        instead of pushing the bell and the account menu off the edge. 56px is the one-row height (--crisis-bar-h, which the
        "Trying it as" banner and the page heights below it read). */}
    <header className="sticky z-30 flex items-center flex-wrap gap-x-2.5 sm:gap-x-3.5" style={{ top: 'env(safe-area-inset-top, 0px)', minHeight: 'var(--crisis-bar-h, 56px)', rowGap: 2, padding: '6px 18px', fontFamily: CK.font, background: scrolled ? 'rgba(239,227,218,0.86)' : 'transparent', backdropFilter: scrolled ? 'blur(12px) saturate(1.2)' : 'none', boxShadow: scrolled ? '0 1px 0 rgba(110,30,30,0.10)' : 'none', transition: 'background 160ms ease' }}>
      {/* A code or test view has a wide button on the right: on a phone the title takes the logo's place there. */}
      <span className={codeUser ? 'hidden sm:inline-flex' : 'inline-flex'}><BrandLogo height={22} priority /></span>
      <Title className="text-[15px] sm:text-[17px]" style={{ margin: 0, fontWeight: 800, lineHeight: 1.2, color: CK.ink }}>{title}</Title>
      <div className="flex items-center flex-wrap justify-end gap-y-1 gap-x-2.5 sm:gap-x-3.5" style={{ marginLeft: 'auto', minWidth: 0 }}>
        {barRoom && <div ref={onSlot} className="flex items-center empty:hidden" style={{ gap: 8 }} />}
        <span className="hidden sm:inline" style={{ fontSize: 12.5, fontWeight: 600, color: CK.inkSoft, overflowWrap: 'anywhere' }}>
          {v.displayName ? `${v.displayName} · ` : ''}{ROLE_LABEL[v.role]}
        </span>
        <NotificationBell />
        {viewingAs ? (
          <Btn tone="red" size="sm" onClick={signOutCode} icon={<LogOut size={14} strokeWidth={1.6} />}>{v.core.crisis.is_demo ? 'Change person' : 'Back to my account'}</Btn>
        ) : codeUser ? (
          <Btn tone="ghost" size="sm" onClick={signOutCode} icon={<LogOut size={14} strokeWidth={1.6} />}>Sign out</Btn>
        ) : (
          <ProfileAvatarMenu size={36} tone="light" panelStyle={{ zIndex: 60 }} />
        )}
      </div>
    </header>
    {/* Phone navigation: the rail is hidden under 768px. */}
      <nav ref={bar} aria-label="Crisis pages" className="md:hidden fixed left-0 right-0 bottom-0 flex justify-around" style={{ background: CK.redGrad, padding: '6px 8px calc(6px + env(safe-area-inset-bottom, 0px))', zIndex: 40 }}>
        {more && rest.length > 0 && (
          <div role="menu" aria-label="More pages" style={{ position: 'absolute', right: 8, bottom: 'calc(100% + 8px)', minWidth: 200, background: CK.redGrad, borderRadius: 16, padding: 6, boxShadow: '0 14px 32px rgba(58,14,15,0.32)' }}>
            {rest.map((it) => {
              const active = it.href === pathname || (pathname?.startsWith(it.href + '/') ?? false);
              return (
                <Link key={it.href} href={it.href} role="menuitem" className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]" style={{ gap: 12, height: 44, padding: '0 12px', borderRadius: 11, textDecoration: 'none', fontWeight: 600, fontSize: 14.5, background: active ? '#F8EFE5' : 'transparent', color: active ? CK.red2 : 'rgba(255,232,214,0.9)' }}>
                  <span style={{ position: 'relative', lineHeight: 0 }}>{it.icon}<NavBadge n={badges[it.href]} /></span><span>{it.label}</span>
                </Link>
              );
            })}
          </div>
        )}
        {shown.map((it) => {
          const active = it.href === pathname;
          return (
            <Link key={it.href} href={it.href} className="flex flex-col items-center focus:outline-none" style={{ gap: 2, fontSize: 10.5, fontWeight: 700, textDecoration: 'none', color: active ? CK.gold : 'rgba(255,232,214,0.78)', padding: '4px 6px' }}>
              <span style={{ position: 'relative', lineHeight: 0 }}>{it.icon}<NavBadge n={badges[it.href]} /></span>
              <span>{it.label}</span>
            </Link>
          );
        })}
        {rest.length > 0 && (
          <button type="button" onClick={() => setMore((o) => !o)} aria-expanded={more} aria-haspopup="menu" className="flex flex-col items-center focus:outline-none" style={{ gap: 2, fontSize: 10.5, fontWeight: 700, border: 0, background: 'transparent', cursor: 'pointer', fontFamily: 'inherit', color: more || restActive ? CK.gold : 'rgba(255,232,214,0.78)', padding: '4px 6px' }}>
            <Ellipsis size={19} strokeWidth={1.6} />
            <span>More</span>
          </button>
        )}
      </nav>
    </>
  );
}

function GateScreen({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <main className="min-h-screen grid place-items-center" style={{ background: CK.pageBg, fontFamily: CK.font, padding: 16 }}>
      <div style={{ background: CK.card, borderRadius: 24, boxShadow: CK.shadow, padding: 28, maxWidth: 440, width: '100%', textAlign: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/committee-emblems/crisis.svg" alt="" width={56} height={56} style={{ margin: '0 auto 12px' }} />
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: CK.ink }}>{title}</h1>
        <p style={{ margin: '8px 0 18px', color: CK.inkSoft, fontSize: 14.5 }}>{body}</p>
        <div className="flex flex-wrap justify-center" style={{ gap: 8 }}>{children}</div>
      </div>
    </main>
  );
}

export default function CrisisLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ conference: string; crisis: string }>();
  const conf = params?.conference ?? '';
  const crisisSlug = params?.crisis ?? '';
  const { user, loading } = useAuth();
  const router = useRouter();
  // Re-resolve when the viewer changes: their account, or a personal code entered on this device.
  const identityKey = `${loading ? 'loading' : user?.id ?? 'anon'}:${typeof window !== 'undefined' && readCrisisToken(conf, crisisSlug) ? 'code' : ''}`;
  const [barSlot, setBarSlot] = useState<HTMLElement | null>(null);
  const { gate, retry } = useCrisisGate(conf, crisisSlug, identityKey);
  const value = gate.state === 'ready' ? gate.value : null;
  const items = useMemo(() => (value ? navFor(value.role, crisisBase(value.ref)) : []), [value]);

  if (gate.state === 'loading' || loading) {
    return (
      <main className="min-h-screen" style={{ background: CK.pageBg }} aria-busy="true">
        <div style={{ padding: '80px 18px 18px 98px' }}>
          <div className="animate-pulse" style={{ height: 28, width: 280, borderRadius: 10, background: 'rgba(110,30,30,0.08)' }} />
        </div>
      </main>
    );
  }
  if (gate.state === 'not_found') {
    return <GateScreen title="Crisis Not Found" body="This link does not lead to a crisis. Check the address with your Crisis Director."><Btn onClick={() => router.push('/crisis')}>Go to Gavelling Crisis</Btn></GateScreen>;
  }
  if (gate.state === 'denied' && !user && `/crisis/${conf}/${crisisSlug}` === DEMO_HREF) {
    // The shared demo (Try it now on /crisis): any signed-in account can open it.
    return (
      <GateScreen title="Sign In to Try the Demo" body="Sign in or make a free Gavelling account, then play the Cuban Missile Crisis as anyone in it.">
        <Btn onClick={() => openAuth({ next: DEMO_HREF, variant: 'crisis' })}>Sign in</Btn>
      </GateScreen>
    );
  }
  if ((gate.state === 'denied' || gate.state === 'removed') && user && `/crisis/${conf}/${crisisSlug}` === DEMO_HREF) {
    // Signed in: pick who to be. Also where an expired two-hour test token lands.
    return (
      <main className="min-h-screen grid place-items-center" style={{ background: CK.pageBg, fontFamily: CK.font, padding: 16 }}>
        <DemoPicker cref={{ conf, crisis: crisisSlug, id: DEMO_ID }} />
      </main>
    );
  }
  if (gate.state === 'denied') {
    return (
      <GateScreen
        title="You Are Not in This Crisis"
        body={user ? 'Your account is not on this crisis. Ask your Crisis Director to add you, or enter with your personal code.' : 'Sign in with your Gavelling account, or enter with the personal code and password your Crisis Director gave you.'}
      >
        {!user && <Btn onClick={() => openAuth({ next: `/crisis/${conf}/${crisisSlug}`, variant: 'crisis' })}>Sign in</Btn>}
        <Btn tone="ghost" icon={<KeyRound size={15} strokeWidth={1.6} />} onClick={() => router.push(`/crisis?next=${encodeURIComponent(`/crisis/${conf}/${crisisSlug}`)}`)}>Use a personal code</Btn>
      </GateScreen>
    );
  }
  if (gate.state === 'archived') {
    return <GateScreen title="This Crisis Is Archived" body="This crisis has ended and was put away by its organisers. Ask your Crisis Director if you need something from it."><Btn onClick={() => router.push('/crisis')}>Go to Gavelling Crisis</Btn></GateScreen>;
  }
  if (gate.state === 'removed') {
    return <GateScreen title="You No Longer Have Access" body="You were taken off this crisis, or it was closed. Ask your Crisis Director if you think this is a mistake."><Btn onClick={() => router.push('/crisis')}>Go to Gavelling Crisis</Btn></GateScreen>;
  }
  if (gate.state === 'error') {
    return <GateScreen title="Could Not Open the Crisis" body={gate.message}><Btn onClick={retry}>Try again</Btn></GateScreen>;
  }

  const v = gate.value;
  return (
    <CrisisProvider value={v}>
      <CharacterProfileProvider>
      <BarSlotContext.Provider value={barSlot}>
      <div className="min-h-screen" style={{ ['--crisis-bar-h' as string]: '56px', background: CK.pageBg, backgroundAttachment: 'fixed', color: CK.ink, fontFamily: CK.font }}>
        <ShellNav v={v} items={items} onSlot={setBarSlot} />
        <main className="crisis-main" style={{ padding: '4px 18px 90px', marginLeft: 0 }}>
          <MotionStyles />
          <style>{'@media (min-width: 768px) { .crisis-main { padding-left: 98px !important; padding-bottom: 18px !important; } }'}</style>
          <ViewingAsBanner />
          {children}
        </main>
        <NewsPopup />
        <ApprovalQueue />
        <CabinetDirectivePrompt />
        <ChairDirectivePrompt />
        <DelegateReplyPrompt />
        <MeetingInvitePrompt />
        <GiftPrompt />
      </div>
      </BarSlotContext.Provider>
      </CharacterProfileProvider>
    </CrisisProvider>
  );
}
