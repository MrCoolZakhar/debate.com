'use client';
// Gavelling Crisis, set-up step 3: "Add a committee". A cabinet IS a committee of the conference, so this adds one of two ways on one
// screen: make a NEW crisis committee (crisis_create_cabinet: the database creates the conference committee with its live room and
// adds it as a cabinet of this crisis) or add a crisis committee the conference already has (crisis_add_cabinet, the same call the
// Characters page's "Add a cabinet" makes). Director, assistant director or organiser only, checked in the database.

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { crisisError } from '@/lib/crisis/api';
import { getCrisisClient } from '@/lib/crisis/client';
import { Btn, CK, FieldLabel, Skeleton, fieldStyle } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import CrisisDialog from '../delegate/CrisisDialog';

const KEY = 'crisis-setup';

export interface ConferenceCrisisCommittee { id: string; name: string; abbreviation: string | null }

/** The conference's crisis committees that are not a cabinet of this crisis yet. */
export async function loadFreeCrisisCommittees(conf: string, crisis: string, conferenceId: string, taken: Set<string>): Promise<ConferenceCrisisCommittee[]> {
  const client = await getCrisisClient(conf, crisis);
  const r = await client.from('conference_committees').select('id, name, abbreviation').eq('conference_id', conferenceId).eq('committee_type', 'crisis').order('name');
  if (r.error) throw r.error;
  const list = ((r.data ?? []) as ConferenceCrisisCommittee[]).filter((c) => !taken.has(c.id));
  if (list.length === 0) return list;
  // A committee that already belongs to another crisis cannot be added here.
  const other = await client.from('crisis_cabinets').select('conference_committee_id').in('conference_committee_id', list.map((c) => c.id));
  const elsewhere = new Set(((other.data ?? []) as Array<{ conference_committee_id: string | null }>).map((x) => x.conference_committee_id));
  return list.filter((c) => !elsewhere.has(c.id));
}

export default function AddCommitteeDialog({ free, onClose }: { free: ConferenceCrisisCommittee[] | null; onClose: () => void }) {
  const { ref, reloadCore } = useCrisis();
  const [name, setName] = useState('');
  const [short, setShort] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const done = async (text: string) => {
    notifyOk(text, KEY);
    await reloadCore();
    onClose();
  };

  const create = async () => {
    const n = name.trim();
    if (!n || busy) return;
    setBusy('new');
    try {
      const client = await getCrisisClient(ref.conf, ref.crisis);
      const res = await client.rpc('crisis_create_cabinet', { p_crisis: ref.id, p_name: n, p_short: short.trim() || null });
      if (res.error) throw res.error;
      await done('Committee added');
    } catch (e) {
      notifyErr(crisisError(e, 'Could not add the committee.'), KEY);
      setBusy(null);
    }
  };

  const addExisting = async (id: string) => {
    if (busy) return;
    setBusy(id);
    try {
      const client = await getCrisisClient(ref.conf, ref.crisis);
      const res = await client.rpc('crisis_add_cabinet', { p_crisis: ref.id, p_conference_committee: id });
      if (res.error) throw res.error;
      await done('Committee added');
    } catch (e) {
      notifyErr(crisisError(e, 'Could not add the committee.'), KEY);
      setBusy(null);
    }
  };

  return (
    <CrisisDialog title="Add a Committee" onClose={onClose} width={520}>
      <div className="flex flex-col" style={{ gap: 14, fontFamily: CK.font }}>
        <form onSubmit={(e) => { e.preventDefault(); void create(); }} className="flex flex-col" style={{ gap: 10 }}>
          <div className="flex" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div style={{ flex: '2 1 220px', minWidth: 0 }}>
              <FieldLabel htmlFor="new-committee-name">Name</FieldLabel>
              <input id="new-committee-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="For example: Soviet Presidium" style={fieldStyle} autoFocus />
            </div>
            <div style={{ flex: '1 1 110px', minWidth: 0 }}>
              <FieldLabel htmlFor="new-committee-short">Short name</FieldLabel>
              <input id="new-committee-short" value={short} onChange={(e) => setShort(e.target.value)} maxLength={20} placeholder="SP" style={fieldStyle} />
            </div>
          </div>
          <div className="flex justify-end">
            <Btn type="submit" icon={<Plus size={15} strokeWidth={1.5} aria-hidden />} disabled={!name.trim() || !!busy}>{busy === 'new' ? 'Adding' : 'Create committee'}</Btn>
          </div>
        </form>

        {free === null && <div className="flex flex-col" style={{ gap: 8 }}><Skeleton h={44} /></div>}
        {free !== null && free.length > 0 && (
          <div>
            <p style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700, color: CK.inkSoft }}>Already in your conference</p>
            <div className="flex flex-col" style={{ gap: 6, maxHeight: 240, overflowY: 'auto', padding: 2 }}>
              {free.map((c) => (
                <div key={c.id} className="flex items-center" style={{ gap: 10, padding: '8px 12px', borderRadius: 12, background: CK.well }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <b style={{ display: 'block', fontSize: 14, color: CK.ink, overflowWrap: 'anywhere' }}>{c.abbreviation || c.name}</b>
                    {c.abbreviation && <span style={{ display: 'block', fontSize: 12.5, color: CK.inkSoft, overflowWrap: 'anywhere' }}>{c.name}</span>}
                  </span>
                  <Btn size="sm" tone="ghost" disabled={!!busy} onClick={() => { void addExisting(c.id); }}>{busy === c.id ? 'Adding' : 'Add'}</Btn>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </CrisisDialog>
  );
}
