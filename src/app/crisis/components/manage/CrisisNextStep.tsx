'use client';
// Right after a Crisis committee is created (Christian, 24 Dec 2026): the committee editor's own pop-up turns into this step, so
// nobody has to find the button on the card. Pressed, never automatic: "Set up the crisis" switches the crisis on and opens the
// step-by-step flow; "Later" closes, and the committee's card keeps the same button. An account that may not make a crisis, or a
// failed check, closes the editor as before.

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import CrispButton from '@/components/CrispButton';
import { ModalOverlay } from '@/components/ModalOverlay';
import { notifyErr } from '@/lib/appNotify';
import { crisisCanCreate, crisisError, enableCrisis } from '@/lib/crisis/api';
import { SETUP_STEPS, setupHref } from '../setup/setupSteps';

export default function CrisisNextStep({ committeeId, committeeName, onDone }: {
  committeeId: string; committeeName: string;
  /** The committee is saved: close the editor and read the list again. */
  onDone: () => void;
}) {
  const router = useRouter();
  const params = useParams<{ slug: string }>();
  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });

  useEffect(() => {
    let off = false;
    crisisCanCreate().then(ok => { if (off) return; if (ok && slug) setReady(true); else done.current(); }, () => { if (!off) done.current(); });
    return () => { off = true; };
  }, [slug]);

  const setUp = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await enableCrisis(committeeId, 'full', committeeName);
      router.push(setupHref(slug, r.slug));
    } catch (e) {
      notifyErr(crisisError(e, 'Could not set up the crisis. Try again from the committee.'), 'crisis-enable');
      setBusy(false);
    }
  };
  const close = () => { if (!busy) onDone(); };

  return (
    <ModalOverlay onClose={close}>
      <div className="relative flex flex-col items-center rounded-[24px] bg-white px-6 pb-7 pt-8 text-center sm:px-8" role="document"
        style={{ width: 460, maxWidth: 'calc(100vw - 32px)', color: '#1C1410', boxShadow: '0 30px 70px -20px rgba(60,44,20,0.45)', fontFamily: 'var(--font-brand), sans-serif' }}>
        <button type="button" onClick={close} aria-label="Close" className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-[#544B3E] hover:bg-[#1B3828]/[0.07] focus:outline-none focus-visible:shadow-[0_0_0_2px_#1B3828]">
          <X size={18} />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/committee-emblems/crisis.svg" alt="" width={84} height={84} />
        <h2 style={{ margin: '16px 0 0', fontSize: 25, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.12 }}>Now Set Up the Crisis</h2>
        <p style={{ margin: '8px 0 0', fontSize: 15.5, lineHeight: 1.5, color: '#55483C', overflowWrap: 'anywhere' }}>
          <b style={{ color: '#1C1410' }}>{committeeName}</b> is saved. Next: {SETUP_STEPS.slice(1).map(s => s.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1')}.
        </p>
        <div className="mt-6 flex w-full flex-col gap-2.5">
          <CrispButton size={52} tone="forest" className="w-full" disabled={!ready || busy} onClick={() => { void setUp(); }}>{busy ? 'Getting ready' : 'Set up the crisis'}</CrispButton>
          <CrispButton size={46} tone="line" className="w-full" disabled={busy} onClick={close}>Later</CrispButton>
        </div>
      </div>
    </ModalOverlay>
  );
}
