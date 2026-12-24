'use client';

// A crisis committee's card on the Committees page (Peter, 23 Dec 2026): how far the crisis
// set-up is, the button that carries on with it, and the door to the Crisis Set-Up page, where
// it is archived, restored or joined with another. The steps are the set-up flow's own
// (setupSteps.ts), so the card, that page and the flow never disagree.

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import CrispButton from '@/components/CrispButton';
import { notifyErr } from '@/lib/appNotify';
import { crisisCanCreate, crisisError, enableCrisis } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { computeSetup, setupHref, type SetupProgress } from '@/app/crisis/components/setup/setupSteps';

interface Found { slug: string; archived: boolean; progress: SetupProgress | null }
type State = Found | 'loading' | 'none' | 'failed';

/** The committee's crisis and its progress, null when it has none. Throws when it cannot be read. */
async function readCrisis(committeeId: string): Promise<Found | null> {
  const client = await getCrisisClient('', '');
  const cab = await client.from('crisis_cabinets').select('crisis_id, crises(slug, name, scenario_at, settings, archived_at)')
    .eq('conference_committee_id', committeeId).maybeSingle();
  if (cab.error) throw cab.error;
  const row = cab.data as unknown as { crisis_id: string; crises: { slug: string; name: string; scenario_at: string | null; settings: Record<string, unknown>; archived_at: string | null } | null } | null;
  if (!row?.crises) return null;
  const crisis = row.crises;
  if (crisis.archived_at) return { slug: crisis.slug, archived: true, progress: null };
  const count = (table: string) => client.from(table).select('crisis_id', { count: 'exact', head: true }).eq('crisis_id', row.crisis_id);
  const [chars, types, dirs] = await Promise.all([
    count('crisis_characters').neq('status', 'spare'), count('crisis_resource_types'), count('crisis_members').eq('role', 'director'),
  ]);
  const progress = chars.error || types.error || dirs.error ? null : computeSetup({
    crisis,
    characters: chars.count ? [{ status: 'active' }] : [],
    resourceTypes: types.count ?? 0,
    members: dirs.count ? [{ role: 'director' }] : [],
  });
  return { slug: crisis.slug, archived: false, progress };
}

const link = 'text-[14px] font-bold text-[#1C1410] underline underline-offset-[3px] hover:opacity-70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B6871F] focus-visible:ring-offset-2 rounded-[4px]';
const line = { margin: 0, fontSize: 14, fontWeight: 700 } as const;

export default function CrisisOnCard({ conferenceSlug, conferenceCommitteeId, committeeName }: {
  conferenceSlug: string; conferenceCommitteeId: string; committeeName: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<State>('loading');
  const [canCreate, setCanCreate] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    readCrisis(conferenceCommitteeId)
      .then(async found => {
        // Only a committee with no crisis needs to know whether this account may make one.
        const may = found ? false : await crisisCanCreate();
        if (off) return;
        setCanCreate(may);
        setState(found ?? 'none');
      })
      .catch(() => { if (!off) setState('failed'); });
    return () => { off = true; };
  }, [conferenceCommitteeId]);

  // Pressed, never automatic: switches the crisis on, then opens the step-by-step flow.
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

  const manage = `/manage/${conferenceSlug}/crisis`;
  if (state === 'loading') return <div aria-hidden className="mt-4 h-[96px] animate-pulse rounded-[12px] bg-[#F0EADB]" />;
  if (state === 'none') {
    return canCreate ? <CrispButton size={42} tone="forest" className="mt-4 w-full" disabled={busy} onClick={() => { void setUp(); }}>{busy ? 'Getting ready' : 'Set up the crisis'}</CrispButton> : null;
  }
  if (state === 'failed') {
    return <div className="mt-4 flex flex-col items-start gap-2"><p style={line}>Could not load its crisis</p><Link href={manage} className={link}>Manage crisis</Link></div>;
  }
  if (state.archived) {
    return <div className="mt-4 flex flex-col items-start gap-3"><p style={line}>Its crisis is archived</p><CrispButton size={42} tone="line" className="w-full" href={manage}>Restore it</CrispButton></div>;
  }
  const p = state.progress;
  const open = `/crisis/${conferenceSlug}/${state.slug}`;
  const going = !!p && !p.complete;
  return (
    <div className="mt-4 flex flex-col gap-3">
      {p && (
        <div>
          <p style={{ ...line, fontVariantNumeric: 'tabular-nums' }}>{p.complete ? 'Crisis set-up done' : `${p.doneCount} of ${p.total} steps done`}</p>
          <div aria-hidden className="mt-2 h-2 overflow-hidden rounded-full bg-[#E9E1CF]">
            <div className="h-full rounded-full bg-[#1B3828]" style={{ width: `${(p.doneCount / p.total) * 100}%` }} />
          </div>
        </div>
      )}
      <CrispButton size={42} tone="forest" className="w-full" href={going ? setupHref(conferenceSlug, state.slug, p.next) : open}>{going ? 'Keep setting up' : 'Open crisis'}</CrispButton>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {going && <Link href={open} className={link}>Open crisis</Link>}
        <Link href={manage} className={link}>Manage crisis</Link>
      </div>
    </div>
  );
}
