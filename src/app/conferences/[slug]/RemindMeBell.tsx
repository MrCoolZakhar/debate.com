'use client';

// "Remind me": one email when this conference opens applications on Gavelling (src/lib/remindMe.ts
// says how and when it can be promised; the caller decides whether to show it). Drawn on the
// main-colour card in the rail.

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BellRing } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { openAuth, useAuthModalOpen } from '@/lib/authModal';
import { notifyErr } from '@/lib/appNotify';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import type { PickConference } from '@/lib/conferencePicks';
import { forgetReminder, readReminder, rememberReminder, reminderIsPending, setReminder } from '@/lib/remindMe';

const FONT = 'var(--font-brand), sans-serif';
const SOFT = 'color-mix(in srgb, var(--gv-on-main) 78%, transparent)';
const linkStyle: React.CSSProperties = {
  color: 'var(--gv-on-main)', fontFamily: FONT, fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3,
};

export default function RemindMeBell({ conference, listing = false, disabled = false }: {
  conference: PickConference;
  /** A Gavelling listing: the email depends on its organisers bringing it to Gavelling. */
  listing?: boolean;
  /** The organiser dashboard's phone: it looks the same and does nothing. */
  disabled?: boolean;
}) {
  const { user, loading } = useAuth();
  const authOpen = useAuthModalOpen();
  const userId = user?.id ?? null;
  const [answer, setAnswer] = useState<{ userId: string; on: boolean; emailsOff: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mine = answer && answer.userId === userId ? answer : null;
  const on = !!mine?.on;

  const save = useCallback(async (next: boolean) => {
    if (busyRef.current || !userId) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const client = await getFreshAuthedClient();
      const result = client ? await setReminder(client, conference, next) : 'failed';
      if (result === 'ok') {
        setAnswer((a) => ({ userId, on: next, emailsOff: a?.userId === userId ? a.emailsOff : false }));
      } else {
        notifyErr(result === 'full'
          ? 'You already picked 60 conferences, the most we can keep.'
          : next
            ? "Couldn't set your reminder. Please try again."
            : "Couldn't remove your reminder. Please try again.");
      }
    } catch {
      notifyErr("Couldn't save your reminder. Please try again.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [conference, userId]);
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);

  // Read the state once signed in, then finish a press made while signed out. Waits for the sign-in
  // pop-up to close: its last step saves this same set of picks. The short wait covers the pop-up
  // opening a moment after a Google redirect comes back.
  useEffect(() => {
    if (disabled || loading || !userId || authOpen) return;
    let cancelled = false;
    const pending = reminderIsPending(conference.id);
    const timer = setTimeout(() => {
      void (async () => {
        const client = await getFreshAuthedClient().catch(() => null);
        if (!client || cancelled) return;
        const state = await readReminder(client, userId, conference.id);
        if (cancelled) return;
        if (state) setAnswer({ userId, ...state });
        if (!pending || !reminderIsPending(conference.id)) return;
        forgetReminder();
        if (!state?.on) void saveRef.current(true);
      })();
    }, pending ? 1500 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [disabled, loading, userId, authOpen, conference.id]);

  function press() {
    if (disabled) return;
    if (!userId) {
      rememberReminder(conference.id);
      openAuth({ next: `/conferences/${conference.slug}`, title: 'Sign In to Get a Reminder' });
      return;
    }
    void save(true);
  }

  if (on) {
    return (
      <div role="status" className="flex items-start gap-3" style={{ color: 'var(--gv-on-main)', fontFamily: FONT }}>
        <BellRing size={24} strokeWidth={1.5} aria-hidden className="shrink-0" style={{ marginTop: 1 }} />
        <div className="min-w-0">
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>
            {mine?.emailsOff
              ? 'Saved, but your emails are off'
              : listing ? 'We will email you if applications open on Gavelling' : 'We will email you when applications open'}
          </p>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>
            {mine?.emailsOff && (
              <>
                <Link href="/account/profile" className="inline-flex items-center min-h-11 md:min-h-8 mr-4" style={linkStyle}>Turn on Conference Announcements</Link>
              </>
            )}
            <button
              type="button"
              onClick={() => void save(false)}
              disabled={busy}
              className="min-h-11 md:min-h-8 focus:outline-none focus-visible:ring-2"
              style={{ ...linkStyle, fontSize: 13, background: 'none', border: 'none', padding: 0, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}
            >
              Undo
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={press}
        disabled={busy}
        className="flex items-center justify-center gap-2 w-full rounded-xl py-3.5 font-bold text-[15px] transition-[filter,transform] hover:brightness-105 active:scale-[0.98] focus:outline-none focus-visible:ring-2"
        style={{
          backgroundColor: 'var(--gv-accent)', color: 'var(--gv-on-accent)', fontFamily: FONT, border: 'none',
          boxShadow: '0 4px 16px rgba(0,0,0,0.2)', cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.7 : 1,
        }}
      >
        <Bell size={18} strokeWidth={1.5} aria-hidden />
        Remind me
      </button>
      <p className="text-center" style={{ margin: '8px 0 0', fontFamily: FONT, fontSize: 12.5, lineHeight: 1.45, color: SOFT }}>
        {listing ? 'Get an email if applications open on Gavelling' : 'Get an email when applications open'}
      </p>
    </div>
  );
}
