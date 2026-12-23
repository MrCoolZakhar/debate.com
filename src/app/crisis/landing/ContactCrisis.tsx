'use client';
// "Get in touch" on /crisis (Peter, 22 Dec 2026): a small pop-up that sends the team a request, only for a signed-in account.
// Signed out, the button opens sign-in first and comes back with ?contact=1, which opens the pop-up. The message goes through
// /api/contact (contact_submissions; the database emails the team inbox), like ClaimListingButton. Every button on the page
// opens the ONE pop-up mounted by <ContactHost />.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import Portal from '@/components/Portal';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { notifyErr } from '@/lib/appNotify';
import styles from './landing.module.css';

const OPEN_EVENT = 'gv-crisis-contact';

export function ContactButton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <button type="button" className={className ?? styles.contactLink} onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>
      {children}
    </button>
  );
}

export function ContactHost() {
  const { user, profile, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const onOpen = () => {
      if (loading) return;
      if (!user) { openAuth({ next: '/crisis?contact=1', title: 'Sign In to Get in Touch' }); return; }
      setSent(false); setTried(false); setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [loading, user]);

  // Back from sign-in: open once and clean the address.
  useEffect(() => {
    if (loading || !user) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('contact') !== '1') return;
    url.searchParams.delete('contact');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    void Promise.resolve().then(() => setOpen(true));
  }, [loading, user]);

  useEffect(() => {
    if (!open) return;
    field.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  async function send() {
    setTried(true);
    if (!message.trim() || !user?.email || sending) return;
    setSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile?.display_name || user.email,
          email: user.email,
          subject: 'Gavelling Crisis request',
          message: `${message.trim()}\n\nSent from the Gavelling Crisis page by a signed-in account (user id ${user.id}).`,
        }),
      });
      if (!res.ok) throw new Error('send failed');
      setMessage('');
      setSent(true);
    } catch {
      notifyErr("Couldn't send your message. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (!open || !user) return null;
  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-labelledby="crisis-contact-title" className={styles.contactBack}
        onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
        <div className={styles.contactCard}>
          <button type="button" className={styles.contactClose} onClick={() => setOpen(false)} aria-label="Close"><X size={20} strokeWidth={1.6} /></button>
          {sent ? (
            <>
              <h2 id="crisis-contact-title">Message Sent</h2>
              <p>We&apos;ll reply to {user.email}.</p>
              <button type="button" className={styles.contactSend} onClick={() => setOpen(false)}>Done</button>
            </>
          ) : (
            <>
              <h2 id="crisis-contact-title">Tell Us About Your Crisis</h2>
              <label htmlFor="crisis-contact-message">Your message</label>
              <textarea id="crisis-contact-message" ref={field} rows={5} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder="Which conference is it for, when is it, and how many cabinets do you have?" />
              {tried && !message.trim() && <p className={styles.contactError}>Write a message first.</p>}
              <p>We&apos;ll reply to {user.email}.</p>
              <button type="button" className={styles.contactSend} disabled={sending} onClick={() => void send()}>{sending ? 'Sending' : 'Send message'}</button>
            </>
          )}
        </div>
      </div>
    </Portal>
  );
}
