'use client';

/**
 * "You Already Have a Conference" (owner, 19 Oct 2026): before the creation
 * wizard, a signed-in organiser who already runs a conference that is not
 * taking applications yet is asked whether to finish that one instead. Some
 * people simply create a second conference instead of setting up the first.
 *
 * What counts is defined once in src/lib/unstartedConferences.ts (created
 * conferences only, never a wizard draft). It never blocks: "Create a new
 * conference anyway" (or Escape, or the backdrop) closes it and the wizard
 * carries on, because a second conference can be a real thing (next year's
 * edition). That choice is kept for this browser session, per account, so it
 * does not come back on a reload or a later step.
 *
 * NEVER shown:
 *   - to a visitor who opened the wizard signed out: they have nothing yet, and
 *     if they sign in at "Sign in to publish" the create runs at once. The
 *     visit is remembered for the session, so the remount after signing in
 *     cannot open it either.
 *   - while a "Sign in to publish" create is pending (readPendingCreate), on
 *     the reload after a redirect sign-in too
 *   - while the wizard is creating or its committee pop-up is open (`suppressed`)
 *   - while a root gate or the sign-in pop-up is deciding or open
 *     (useBasicsGateBlocking) or any other dialog is on screen: it waits, and
 *     opens only once nothing else is
 *   - when the read fails
 */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import PopupCard, { POPUP_INNER_RADIUS } from '@/components/PopupCard';
import CrispButton from '@/components/CrispButton';
import { LogoDisc } from '@/components/LogoDisc';
import { NEU, OUTFIT } from '@/components/neu';
import { monogramFor } from '@/app/account/accountUi';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { usePopupGatesBlocking } from '@/lib/basicsGateState';
import { readPendingCreate } from '@/lib/conferenceDrafts';
import { serverNow } from '@/lib/serverClock';
import { fetchUnstartedConferences, type UnstartedConference } from '@/lib/unstartedConferences';

const KEY_PREFIX = 'gavelling-existing-conference-prompt:';
const SIGNED_OUT_KEY = KEY_PREFIX + 'signed-out';

function readFlag(key: string): boolean {
  try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
}

function writeFlag(key: string): void {
  try { sessionStorage.setItem(key, '1'); } catch { /* private mode: it just may show again */ }
}

/** Any other dialog or full-screen layer on screen right now. */
function otherModalOnScreen(): boolean {
  if (typeof document === 'undefined') return false;
  const dialogs = document.querySelectorAll('[aria-modal="true"], [role="dialog"], [role="alertdialog"]');
  for (const el of Array.from(dialogs)) {
    if ((el as HTMLElement).getClientRects().length > 0) return true;
  }
  return false;
}

/** The short form a button can carry: the acronym, else the full name. */
function shortName(c: UnstartedConference): string {
  return c.acronym || c.full_name;
}

export function ExistingConferencePrompt({
  userId,
  suppressed,
}: {
  userId: string | null;
  suppressed: boolean;
}) {
  const router = useRouter();
  const gatesBlocking = usePopupGatesBlocking();
  const [found, setFound] = useState<UnstartedConference[] | null>(null);
  const [open, setOpen] = useState(false);
  const [closed, setClosed] = useState(false);

  // The read, keyed on the user id only (never the token or the session).
  useEffect(() => {
    if (!userId) {
      // Opened signed out: this session's wizard visit is theirs to finish.
      writeFlag(SIGNED_OUT_KEY);
      return;
    }
    if (readFlag(SIGNED_OUT_KEY) || readFlag(KEY_PREFIX + userId)) return;
    if (readPendingCreate()) return;
    let cancelled = false;
    (async () => {
      const sb = await getFreshAuthedClient();
      if (!sb || cancelled) return;
      const list = await fetchUnstartedConferences(sb, userId, serverNow());
      if (cancelled || !list || list.length === 0) return;
      setFound(list);
    })();
    return () => { cancelled = true; };
  }, [userId]);

  // Open only when nothing else is on screen; check again every second until then.
  useEffect(() => {
    if (!found || open || closed || suppressed || gatesBlocking) return;
    const tryOpen = () => {
      if (readPendingCreate()) { setClosed(true); return true; }
      if (otherModalOnScreen()) return false;
      setOpen(true);
      return true;
    };
    if (tryOpen()) return;
    const id = window.setInterval(() => { if (tryOpen()) window.clearInterval(id); }, 1000);
    return () => window.clearInterval(id);
  }, [found, open, closed, suppressed, gatesBlocking]);

  function createAnyway() {
    if (userId) writeFlag(KEY_PREFIX + userId);
    setOpen(false);
    setClosed(true);
  }

  if (!open || !found || found.length === 0) return null;

  const first = found[0];
  const several = found.length > 1;

  return (
    <PopupCard
      title={several ? 'You Already Have Conferences' : 'You Already Have a Conference'}
      onClose={createAnyway}
      footer={
        <>
          <CrispButton tone="line" onClick={createAnyway}>Create a new conference anyway</CrispButton>
          <CrispButton
            tone="forest"
            onClick={() => router.push(`/manage/${first.slug}`)}
            style={{ height: 'auto', minHeight: 44, padding: '10px 18px', whiteSpace: 'normal', overflowWrap: 'anywhere' }}
          >
            {`Continue setting up ${shortName(first)}`}
          </CrispButton>
        </>
      }
    >
      <p className="[overflow-wrap:anywhere]" style={{ margin: '0 6px 14px', fontSize: 15, lineHeight: 1.5, color: NEU.inkSoft }}>
        {several
          ? 'These are not taking applications yet. Finish setting one up instead of starting a new one?'
          : `${first.full_name} is not taking applications yet. Finish setting it up instead of starting a new one?`}
      </p>
      <div className="flex flex-col" style={{ gap: 8 }}>
        {found.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => router.push(`/manage/${c.slug}`)}
            className="flex w-full items-center text-left bg-[#FAF8F3] hover:bg-[#F1ECE1] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F]"
            style={{ gap: 12, padding: '11px 14px', border: 'none', borderRadius: POPUP_INNER_RADIUS, cursor: 'pointer', fontFamily: OUTFIT }}
          >
            <LogoDisc src={c.logo_url} alt="" size={38} fallbackText={monogramFor(c.acronym || c.full_name)} />
            <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">
              <span className="block" style={{ fontSize: 15, fontWeight: 800, color: NEU.ink, lineHeight: 1.3 }}>
                {shortName(c)}
              </span>
              {c.acronym && c.acronym !== c.full_name && (
                <span className="block" style={{ fontSize: 13, fontWeight: 600, color: NEU.inkSoft, lineHeight: 1.35 }}>
                  {c.full_name}
                </span>
              )}
            </span>
            <ArrowRight size={16} strokeWidth={2.4} className="flex-shrink-0" style={{ color: NEU.forest }} aria-hidden />
          </button>
        ))}
      </div>
    </PopupCard>
  );
}
