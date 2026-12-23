'use client';

// Shown on somebody's own page at a conference when our emails cannot reach
// them because they switched them off, usually by pressing Unsubscribe on a
// newsletter (23 Dec 2026). Without it they wait for a committee nobody can
// tell them about. One tiny read, once per visit; draws nothing otherwise.

import { useEffect, useState } from 'react';
import { MailX } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import CrispButton from '@/components/CrispButton';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { friendlyError } from '@/lib/friendlyError';
import { notifyErr, notifyOk } from '@/lib/appNotify';

export default function EmailReachNote({ conferenceName }: { conferenceName: string }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [off, setOff] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    (async () => {
      const supabase = await getFreshAuthedClient();
      if (!supabase) return;
      const { data } = await supabase.from('profiles').select('notify_email_applications').eq('id', userId).maybeSingle();
      if (alive) setOff((data as { notify_email_applications: boolean | null } | null)?.notify_email_applications === false);
    })().catch(() => { /* the note is a courtesy */ });
    return () => { alive = false; };
  }, [userId]);

  async function turnOn() {
    if (busy) return;
    setBusy(true);
    try {
      const supabase = await getFreshAuthedClient();
      if (!supabase) { notifyErr('Your session has expired. Refresh and sign in again.'); return; }
      const { data, error } = await supabase.rpc('my_emails_back_on');
      if (error || !(data as { ok?: boolean } | null)?.ok) { notifyErr(friendlyError(error, 'That did not work. Try again in a moment.')); return; }
      setOff(false);
      notifyOk('Your emails are on');
    } finally {
      setBusy(false);
    }
  }

  if (!off) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-x-4 gap-y-3"
      style={{ background: '#FFFFFF', borderRadius: 20, padding: '16px 20px', boxShadow: '0 1px 0 rgba(27,56,40,0.06), 0 18px 36px -28px rgba(60,40,20,0.5)' }}
    >
      <MailX size={24} strokeWidth={2} aria-hidden style={{ color: 'var(--gv-main, #1B3828)', flexShrink: 0 }} />
      <div style={{ flex: '1 1 260px', minWidth: 0, fontFamily: 'var(--font-brand), sans-serif', color: '#1C1410' }}>
        <p style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Your Emails Are Off</p>
        <p style={{ margin: '2px 0 0', fontSize: 14.5, lineHeight: 1.45, color: '#544B3E' }}>
          {`${conferenceName} can't email you when there is news about your application`}
        </p>
      </div>
      <CrispButton onClick={turnOn} disabled={busy}>{busy ? 'Turning on' : 'Turn them on'}</CrispButton>
    </div>
  );
}
