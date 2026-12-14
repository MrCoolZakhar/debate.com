'use client';
// Gavelling Crisis: the organiser's entry point, a small button on a crisis committee's card in Manage > Committees.
// Already on: a link to the crisis. Not yet: "Set up the crisis", which switches the crisis on (always the full package, there
// is no package question any more) when it is PRESSED and opens the step-by-step set-up flow. Never on load.
// Part 47: only the accounts allowed to create a crisis see the button; everyone else sees nothing unless the committee
// already has a crisis.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { notifyErr } from '@/lib/appNotify';
import { crisisCanCreate, crisisError, crisisForCommittee, enableCrisis } from '@/lib/crisis/api';
import { setupHref } from '../setup/setupSteps';

const FOREST = '#1B3828';
const FONT = 'var(--font-brand), sans-serif';

export default function CrisisEnableButton({ conferenceSlug, conferenceCommitteeId, committeeName, layout = 'row' }: {
  conferenceSlug: string; conferenceCommitteeId: string; committeeName: string; layout?: 'row' | 'tile';
}) {
  const router = useRouter();
  // undefined: still looking. null: not switched on. Otherwise the crisis slug.
  const [slug, setSlug] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // false until we know this account may create a crisis.
  const [canCreate, setCanCreate] = useState(false);

  useEffect(() => {
    let cancelled = false;
    crisisForCommittee(conferenceCommitteeId)
      .then((r) => { if (!cancelled) setSlug(r ? r.slug : null); })
      .catch(() => { if (!cancelled) setSlug(null); });
    crisisCanCreate().then((ok) => { if (!cancelled) setCanCreate(ok); });
    return () => { cancelled = true; };
  }, [conferenceCommitteeId]);

  const buttonStyle = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: layout === 'tile' ? 40 : 32,
    padding: '0 14px', borderRadius: layout === 'tile' ? 12 : 9999, border: '1.5px solid rgba(27,56,40,0.35)',
    background: 'transparent', color: FOREST, fontFamily: FONT, fontSize: 12, fontWeight: 800, cursor: 'pointer', textDecoration: 'none',
    whiteSpace: 'nowrap' as const, width: layout === 'tile' ? '100%' : undefined,
  };
  const wrap = (node: React.ReactNode) => (layout === 'tile' ? <div className="px-3.5 pt-3">{node}</div> : node);

  if (slug === undefined) return null;
  if (!slug && !canCreate) return null;

  if (slug) {
    return wrap(
      <Link href={`/crisis/${conferenceSlug}/${slug}`} style={buttonStyle} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]/40">
        <ShieldAlert size={14} strokeWidth={1.5} aria-hidden />
        Open Gavelling Crisis
      </Link>,
    );
  }

  const setUp = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await enableCrisis(conferenceCommitteeId, 'full', committeeName);
      router.push(setupHref(conferenceSlug, r.slug));
    } catch (e) {
      notifyErr(crisisError(e, 'Could not set up the crisis.'), 'crisis-enable');
      setBusy(false);
    }
  };

  return wrap(
    <button type="button" onClick={() => { void setUp(); }} disabled={busy} style={{ ...buttonStyle, opacity: busy ? 0.6 : 1 }} className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]/40">
      <ShieldAlert size={14} strokeWidth={1.5} aria-hidden />
      {busy ? 'Getting ready' : 'Set up the crisis'}
    </button>,
  );
}
