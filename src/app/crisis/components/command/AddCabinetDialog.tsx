'use client';
// Gavelling Crisis: "Add a Cabinet" (Crisis Director, Characters page). A cabinet IS a committee of the conference, so the pop-up
// lists the conference's committees that are not a cabinet yet and the director picks one. The database (crisis_add_cabinet(p_crisis,
// p_conference_committee), director only) copies the committee's name and short name and gives it a starting colour; the colour, name
// and crest are then changed in Cabinet Settings like any other cabinet. Adding the second cabinet makes the crisis joint.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Plus } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { Btn, CK, Skeleton } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import CrisisDialog from '../delegate/CrisisDialog';

interface CommitteeRow { id: string; name: string; abbreviation: string | null; committee_type: string | null }

export default function AddCabinetDialog({ onClose }: { onClose: () => void }) {
  const { ref, core, conference, reloadCore } = useCrisis();
  const [rows, setRows] = useState<CommitteeRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const client = await getCrisisClient(ref.conf, ref.crisis);
        const r = await client.from('conference_committees').select('id, name, abbreviation, committee_type').eq('conference_id', conference.id).eq('committee_type', 'crisis').order('name');
        if (cancelled) return;
        if (r.error) { setFailed(true); return; }
        // Not this crisis' own committees, and not one that already belongs to another crisis.
        const other = await client.from('crisis_cabinets').select('conference_committee_id').in('conference_committee_id', (r.data ?? []).map((c) => c.id as string));
        if (cancelled) return;
        const taken = new Set([...core.cabinets, ...((other.data ?? []) as Array<{ conference_committee_id: string | null }>)].map((c) => c.conference_committee_id).filter(Boolean));
        const list = ((r.data ?? []) as CommitteeRow[]).filter((c) => !taken.has(c.id));
        setRows(list);
      } catch { if (!cancelled) setFailed(true); }
    })();
    return () => { cancelled = true; };
  }, [ref.conf, ref.crisis, conference.id, core.cabinets]);

  const add = async () => {
    if (!pick || busy) return;
    setBusy(true);
    try {
      const client = await getCrisisClient(ref.conf, ref.crisis);
      const res = await client.rpc('crisis_add_cabinet', { p_crisis: ref.id, p_conference_committee: pick });
      if (res.error) throw res.error;
      notifyOk('Cabinet added', 'crisis-characters');
      await reloadCore();
      onClose();
    } catch (e) {
      notifyErr(crisisError(e, 'Could not add the cabinet.'), 'crisis-characters');
      setBusy(false);
    }
  };

  const committeesHref = `/manage/${conference.slug}/committees`;
  return (
    <CrisisDialog title="Add a Cabinet" onClose={onClose} width={520}>
      <div className="flex flex-col" style={{ gap: 12, fontFamily: CK.font }}>
        <p style={{ margin: 0, fontSize: 13.5, color: CK.inkSoft }}>A cabinet is one crisis committee of your conference. Pick the committee to add.</p>
        {rows === null && !failed && <div className="flex flex-col" style={{ gap: 8 }}><Skeleton h={46} /><Skeleton h={46} /></div>}
        {failed && <p role="alert" style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: CK.danger }}>Could not load the committees. Close this and try again.</p>}
        {rows !== null && rows.length === 0 && (
          <p style={{ margin: 0, fontSize: 13.5, color: CK.ink }}>
            Every crisis committee is already in a crisis. Create another one, with the type Crisis, in{' '}
            <Link href={committeesHref} style={{ fontWeight: 700, color: CK.forest, textDecoration: 'underline' }}>Manage, Committees</Link>.
          </p>
        )}
        {rows !== null && rows.length > 0 && (
          <div role="radiogroup" aria-label="Committee" className="flex flex-col" style={{ gap: 6, maxHeight: 320, overflowY: 'auto', padding: 2 }}>
            {rows.map((c) => {
              const on = pick === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setPick(c.id)}
                  className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                  style={{ gap: 10, textAlign: 'left', border: 0, cursor: 'pointer', fontFamily: CK.font, padding: '9px 12px', borderRadius: 12, background: on ? CK.card : CK.well, boxShadow: on ? `0 0 0 2px ${CK.forest}` : 'none', color: CK.ink }}
                >
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 14, overflowWrap: 'anywhere' }}>{c.abbreviation || c.name}</b>
                    {c.abbreviation && <span style={{ display: 'block', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.name}</span>}
                  </span>
                  {c.committee_type === 'crisis' && <span style={{ fontSize: 12, fontWeight: 700, color: CK.red, flex: 'none' }}>Crisis</span>}
                  {on && <Check size={16} strokeWidth={2} aria-hidden style={{ color: CK.forest, flex: 'none' }} />}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex justify-end" style={{ gap: 8 }}>
          <Btn tone="ghost" onClick={onClose}>Cancel</Btn>
          <Btn icon={<Plus size={15} strokeWidth={1.5} />} onClick={add} disabled={!pick || busy}>Add cabinet</Btn>
        </div>
      </div>
    </CrisisDialog>
  );
}
