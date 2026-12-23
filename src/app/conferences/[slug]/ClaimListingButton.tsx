'use client';

// "Is this your conference?" on a Gavelling listing (owner, 4 Dec 2026; its own large button since 22 Dec 2026).
// Replaces the old mailto: claims came in as loose emails, with optional fields, and
// many were from people who wanted to APPLY. Now:
//   1. A claim needs a signed-in account (the pop-up opens sign-in first and comes
//      back here with ?claim=1).
//   2. First question: "Are you organising <X>?". No = how to reach the conference
//      itself (its website or Instagram), nothing is sent.
//   3. Yes = role and proof, both required, then one message to the team inbox
//      through /api/contact (the existing contact_submissions path; the database
//      trigger sends the alert with reply-to = the claimer's account email).
// Hand-over stays manual: transfer_listing_to_organiser, run on Peter's word.

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import Portal from '@/components/Portal';
import { useAuth } from '@/components/AuthProvider';
import { openAuth } from '@/lib/authModal';
import { notifyErr } from '@/lib/appNotify';

const FONT = 'var(--font-brand), sans-serif';
const INK = '#1C1410';
const SOFT = '#5A4E44';

type Step = 'ask' | 'not-organiser' | 'form' | 'sent';

export default function ClaimListingButton({ fullName, shortName, slug, outbound }: {
  fullName: string;
  shortName: string;
  slug: string;
  outbound: { href: string; label: string } | null;
}) {
  const { user, profile, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('ask');
  const [role, setRole] = useState('');
  const [proof, setProof] = useState('');
  const [sending, setSending] = useState(false);
  const [tried, setTried] = useState(false);

  // Back from sign-in with ?claim=1: open the pop-up once.
  useEffect(() => {
    if (loading || !user) return;
    let want = false;
    try { want = new URLSearchParams(window.location.search).get('claim') === '1'; } catch { want = false; }
    if (!want) return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete('claim');
      window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
    } catch { /* keep the query */ }
    void Promise.resolve().then(() => { setStep('ask'); setOpen(true); });
  }, [loading, user]);

  function start() {
    if (!user) {
      openAuth({ next: `/conferences/${slug}?claim=1`, title: 'Sign In to Claim This Conference' });
      return;
    }
    setStep('ask');
    setOpen(true);
  }

  async function send() {
    setTried(true);
    if (!role.trim() || !proof.trim() || !user) return;
    setSending(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profile?.display_name || user.email || 'Gavelling user',
          email: user.email,
          subject: `Claim: ${fullName}`,
          message: [
            `Conference claim for ${fullName}`,
            `Page: https://gavelling.com/conferences/${slug}`,
            `Organising it: yes`,
            `Role: ${role.trim()}`,
            `Proof: ${proof.trim()}`,
            `Account: ${user.email} (user id ${user.id})`,
            '',
            `Hand over with transfer_listing_to_organiser once the proof checks out.`,
          ].join('\n'),
        }),
      });
      if (!res.ok) throw new Error('send failed');
      setStep('sent');
    } catch {
      notifyErr("Couldn't send your claim. Please try again.");
    } finally {
      setSending(false);
    }
  }

  const field: React.CSSProperties = {
    width: '100%', borderRadius: 12, border: '1px solid rgba(28,20,16,0.18)', padding: '10px 12px',
    fontFamily: FONT, fontSize: 14, color: INK, background: '#fff', outline: 'none',
  };
  const primary: React.CSSProperties = {
    flex: 1, borderRadius: 12, padding: '11px 14px', fontFamily: FONT, fontWeight: 700, fontSize: 14,
    background: '#1B3828', color: '#fff', border: 'none', cursor: 'pointer',
  };
  const secondary: React.CSSProperties = {
    ...primary, background: '#fff', color: INK, border: '1px solid rgba(28,20,16,0.18)',
  };

  return (
    <>
      <button
        type="button"
        onClick={start}
        className="flex items-center gap-4 w-full rounded-[20px] px-6 py-5 text-left transition-transform hover:-translate-y-px active:scale-[0.98] focus:outline-none focus-visible:ring-2"
        style={{
          color: INK, fontFamily: FONT, cursor: 'pointer', backgroundColor: '#fff',
          border: '2px solid var(--gv-main)',
          boxShadow: '0 10px 28px color-mix(in srgb, var(--gv-main) 14%, transparent)',
        }}
      >
        <span className="flex-1 min-w-0">
          <span className="block" style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.25 }}>Is this your conference?</span>
          <span className="block" style={{ fontSize: 14, color: SOFT, lineHeight: 1.45, marginTop: 4 }}>Claim it free and take applications here</span>
        </span>
        <ArrowRight size={24} strokeWidth={1.5} aria-hidden className="shrink-0" />
      </button>

      {open && (
        <Portal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Claim this conference"
            onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
            style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(14,15,13,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          >
            <div style={{ position: 'relative', width: '100%', maxWidth: 440, background: '#fff', borderRadius: 20, padding: 24, boxShadow: '0 24px 60px rgba(27,56,40,0.25)', fontFamily: FONT, color: INK }}>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="focus:outline-none" style={{ position: 'absolute', top: 14, right: 14, background: 'none', border: 'none', cursor: 'pointer', color: SOFT }}>
                <X size={18} strokeWidth={1.6} />
              </button>
              {step !== 'ask' && step !== 'sent' && (
                <button type="button" onClick={() => setStep('ask')} className="focus:outline-none" style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'none', border: 'none', padding: 0, marginBottom: 10, cursor: 'pointer', color: SOFT, fontFamily: FONT, fontSize: 13 }}>
                  <ArrowLeft size={14} strokeWidth={1.6} /> Back
                </button>
              )}

              {step === 'ask' && (
                <>
                  <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 700 }}>Are You Organising {shortName}?</h2>
                  <p style={{ margin: '0 0 18px', fontSize: 14, color: SOFT, lineHeight: 1.55 }}>Claiming is for the conference&apos;s own team. It lets you run the page and take applications on Gavelling.</p>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button type="button" className="focus:outline-none" style={primary} onClick={() => setStep('form')}>Yes, I organise it</button>
                    <button type="button" className="focus:outline-none" style={secondary} onClick={() => setStep('not-organiser')}>No</button>
                  </div>
                </>
              )}

              {step === 'not-organiser' && (
                <>
                  <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 700 }}>Contact {shortName} Directly</h2>
                  <p style={{ margin: '0 0 18px', fontSize: 14, color: SOFT, lineHeight: 1.55 }}>
                    {shortName}{' '}isn&apos;t run on Gavelling, so we can&apos;t take applications or answer questions for it. To apply or ask something, email the conference or visit its website.
                  </p>
                  {outbound && (
                    <a href={outbound.href} target="_blank" rel="noopener noreferrer" className="focus:outline-none" style={{ ...primary, display: 'block', textAlign: 'center', textDecoration: 'none' }}>{outbound.label}</a>
                  )}
                </>
              )}

              {step === 'form' && (
                <>
                  <h2 style={{ margin: '0 0 14px', fontSize: 20, fontWeight: 700 }}>Claim {shortName}</h2>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }} htmlFor="claim-role">Your role in the conference</label>
                  <input id="claim-role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Secretary-General" maxLength={120} style={field} />
                  {tried && !role.trim() && <p style={{ margin: '4px 0 0', fontSize: 12, color: '#B3261E' }}>Tell us your role.</p>}
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, margin: '14px 0 6px' }} htmlFor="claim-proof">How can we confirm it&apos;s you?</label>
                  <textarea id="claim-proof" value={proof} onChange={(e) => setProof(e.target.value)} rows={3} maxLength={1000} style={{ ...field, resize: 'vertical' }}
                    placeholder="I'll send you an email from our official address" />
                  <p style={{ margin: '4px 0 0', fontSize: 12, color: SOFT, lineHeight: 1.5 }}>
                    (An email from the conference&apos;s official address, a page on its website naming you, or an Instagram message from its account to @wearegavelling would confirm it)
                  </p>
                  {tried && !proof.trim() && <p style={{ margin: '4px 0 0', fontSize: 12, color: '#B3261E' }}>Tell us how we can confirm it.</p>}
                  <p style={{ margin: '14px 0 16px', fontSize: 12, color: SOFT }}>We&apos;ll reply to {user?.email} and hand the page to this account.</p>
                  <button type="button" disabled={sending} onClick={() => void send()} className="focus:outline-none" style={{ ...primary, width: '100%', opacity: sending ? 0.6 : 1 }}>
                    {sending ? 'Sending' : 'Send claim'}
                  </button>
                </>
              )}

              {step === 'sent' && (
                <>
                  <h2 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 700 }}>Claim Sent</h2>
                  <p style={{ margin: '0 0 18px', fontSize: 14, color: SOFT, lineHeight: 1.55 }}>We check every claim by hand, usually within a day, and reply to {user?.email}.</p>
                  <button type="button" onClick={() => setOpen(false)} className="focus:outline-none" style={{ ...primary, width: '100%' }}>Done</button>
                </>
              )}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
