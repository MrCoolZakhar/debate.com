'use client';

// The one card behind every emailed or shared invite: chair, organiser, delegation,
// import and crisis (Peter, 23 Dec 2026). The conference's photo and logo, what you
// are invited to, one button. Each page keeps its own calls; this draws the answer
// and holds the one way to change account.

import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { supabaseAuthClient } from '@/lib/supabase-auth';
import { openAuth } from '@/lib/authModal';
import { conferenceAcronymLabel } from '@/lib/conferenceLabels';
import { conferenceImageSrc } from '@/lib/listingImage';
import { coverFor, placeOf } from '@/app/conferences/explore/ExploreCard';
import SiteNav from '@/components/SiteNav';
import CrispButton from '@/components/CrispButton';
import { LogoDisc, discLetters } from '@/components/LogoDisc';

export interface InviteConference {
  slug: string;
  acronym: string | null;
  full_name: string | null;
  logo_url: string | null;
  banner_url: string | null;
  city: string | null;
  country: string | null;
  start_date: string | null;
  listed_by?: string | null;
}

const COLS = 'slug, acronym, full_name, logo_url, banner_url, city, country, start_date, listed_by';

/** The conference's picture, logo and city. `undefined` while reading. A failed read is
 *  null: the card then shows the names the invite itself carries. */
export function useInviteConference(slug: string | null | undefined): InviteConference | null | undefined {
  const [got, setGot] = useState<{ slug: string; conf: InviteConference | null } | null>(null);
  useEffect(() => {
    if (!slug) return;
    let live = true;
    void supabaseAuthClient.from('conferences').select(COLS).eq('slug', slug).maybeSingle()
      .then(({ data }) => { if (live) setGot({ slug, conf: (data as InviteConference | null) ?? null }); });
    return () => { live = false; };
  }, [slug]);
  if (!slug) return null;
  return got?.slug === slug ? got.conf : undefined;
}

/** "PIMUN 2027, Paris" */
export function conferenceLine(conf: InviteConference | null | undefined, fallback?: string | null): string {
  if (!conf) return fallback ?? '';
  const name = conferenceAcronymLabel({ acronym: conf.acronym, start_date: conf.start_date }) || conf.full_name || fallback || '';
  return [name, conf.city?.trim() || placeOf(conf)].filter(Boolean).join(', ');
}

/** Signs out and opens the pop-up, which comes back to this same invite. */
export function useSwitchAccount(next: string, email?: string | null) {
  const { signOut } = useAuth();
  const [switching, setSwitching] = useState(false);
  async function switchAccount() {
    if (switching) return;
    setSwitching(true);
    try {
      await signOut();
      openAuth({ next, email: email || undefined });
    } finally {
      setSwitching(false);
    }
  }
  return { switching, switchAccount };
}

const TEXT_BUTTON = 'min-h-[40px] cursor-pointer border-0 bg-transparent px-2 text-[15px] font-bold underline underline-offset-4 '
  + 'disabled:cursor-default disabled:opacity-50 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]';

interface Action { label: string; onClick?: () => void; href?: string; disabled?: boolean }

function Shell({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: '#E9E1D1', fontFamily: 'var(--font-brand), sans-serif', color: '#1C1410' }}>
      <SiteNav />
      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:py-14" aria-busy={busy || undefined}>
        <div
          className="w-full max-w-[440px] overflow-hidden rounded-[20px] bg-white text-center"
          style={{ boxShadow: '0 1px 2px rgba(60,44,20,0.10), 0 20px 44px -18px rgba(60,44,20,0.36)' }}
        >
          {children}
        </div>
      </main>
    </div>
  );
}

export function InviteLoading() {
  return (
    <Shell busy>
      <span className="sr-only" role="status">Opening your invitation</span>
      <div className="animate-pulse" aria-hidden>
        <div className="h-[190px]" style={{ background: '#E4DCCA' }} />
        <div className="mx-auto -mt-11 h-[88px] w-[88px] rounded-full" style={{ background: '#D9CFBA', boxShadow: '0 0 0 5px #FFFFFF' }} />
        <div className="flex flex-col items-center gap-3 px-6 pb-8 pt-5">
          <div className="h-7 w-3/4 rounded-lg" style={{ background: '#EFE9DB' }} />
          <div className="h-5 w-1/2 rounded-lg" style={{ background: '#EFE9DB' }} />
          <div className="mt-4 h-[52px] w-full rounded-[14px]" style={{ background: '#EFE9DB' }} />
        </div>
      </div>
    </Shell>
  );
}

export default function InviteCard({ conference, title, line, children, error, primary, secondary, account }: {
  /** Null when the link names no conference: a hall and the Gavelling mark. */
  conference: InviteConference | null;
  title: string;
  line?: ReactNode;
  /** Anything more the person has to know before pressing. */
  children?: ReactNode;
  error?: string;
  primary?: Action;
  secondary?: Action;
  /** Signed in: which account answers, and the way to another one. */
  account?: { email: string; switching: boolean; onSwitch: () => void };
}) {
  const [badPhoto, setBadPhoto] = useState<string | null>(null);
  const photo = conference ? conferenceImageSrc(conference, 'banner', conference.banner_url) : '/onboarding/hall-01.webp';
  const [c0, c1] = coverFor(conference?.acronym || conference?.slug || 'gavelling');
  return (
    <Shell>
      <div className="relative h-[190px]" style={{ background: `linear-gradient(135deg, ${c0}, ${c1})` }}>
        {photo && photo !== badPhoto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" onError={() => setBadPhoto(photo)} className="block h-full w-full object-cover" />
        )}
      </div>
      <div className="relative -mt-11 flex justify-center">
        <LogoDisc
          src={conference ? conferenceImageSrc(conference, 'logo', conference.logo_url) : '/gavel-mark.png'}
          size={88}
          fallbackText={discLetters(conference?.acronym || 'G')}
          style={{ boxShadow: '0 0 0 5px #FFFFFF, 0 8px 18px -6px rgba(60,44,20,0.4)', ...(conference ? null : { padding: 16 }) }}
        />
      </div>
      <div className="px-5 pb-7 pt-4 sm:px-8">
        <h1 className="m-0 text-[27px] font-extrabold leading-[1.14] tracking-[-0.022em] [overflow-wrap:anywhere] [text-wrap:balance]">{title}</h1>
        {line && <p className="m-0 mt-2 text-[17px] leading-[1.45] [overflow-wrap:anywhere] [text-wrap:pretty]" style={{ color: '#55483C' }}>{line}</p>}
        {children && <div className="mt-4 text-[16px] leading-[1.5] [overflow-wrap:anywhere] [text-wrap:pretty]">{children}</div>}
        {error && <p role="alert" className="m-0 mt-4 text-[15.5px] font-semibold leading-[1.45] [overflow-wrap:anywhere]" style={{ color: '#8B2020' }}>{error}</p>}
        {primary && (
          <CrispButton
            tone="forest" size={52} href={primary.href} onClick={primary.onClick} disabled={primary.disabled}
            className="mt-6 w-full" style={{ whiteSpace: 'normal', height: 'auto', minHeight: 52, paddingBlock: 10, textAlign: 'center' }}
          >
            {primary.label}
          </CrispButton>
        )}
        {secondary && (
          secondary.href
            ? <CrispButton tone="line" size={48} href={secondary.href} className="mt-3 w-full">{secondary.label}</CrispButton>
            : <button type="button" onClick={secondary.onClick} disabled={secondary.disabled} className={`${TEXT_BUTTON} mt-3`} style={{ color: '#55483C' }}>{secondary.label}</button>
        )}
        {account && (
          <p className="m-0 mt-4 text-[14.5px] leading-[1.5] [overflow-wrap:anywhere]" style={{ color: '#55483C' }}>
            Signed in as {account.email}
            <br />
            <button type="button" onClick={account.onSwitch} disabled={account.switching} className={TEXT_BUTTON} style={{ color: '#1B3828' }}>
              {account.switching ? 'Signing out…' : 'Not you? Switch account'}
            </button>
          </p>
        )}
      </div>
    </Shell>
  );
}
