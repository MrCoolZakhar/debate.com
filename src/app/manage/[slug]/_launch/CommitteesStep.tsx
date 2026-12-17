'use client';

/**
 * Step 2, "Add Your Committees": each committee is just a circle (its emblem,
 * else the same monogram disc the committee editor draws) with its short name
 * under it and the full name small beneath, never cut off. A press on a circle
 * opens the same editor the Committees tab uses (CommitteeEditorModal); the
 * last circle, "+", opens it empty (owner, 17 Dec 2026: no chair password, no
 * full card; "if we have a flow for something already, then have that flow for
 * the same thing"). The live room of a new committee is made by the database
 * in the same step as the committee, so nothing here creates one. Delete and
 * the dais stay in Committees. "Add them later" moves on.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { CommitteeEditorModal, MonogramMedallion, medallionTone } from '@/components/CommitteeEditorModal';
import { COMMITTEE_ROW_SELECT, type CommitteeRow } from '@/app/manage/[slug]/committees/committeeTypes';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NextStepButton } from './launchKit';
import type { LaunchData } from './launchTypes';

export const COMMITTEES_CSS = `
.lt-cmrow{display:flex;flex-wrap:wrap;gap:22px 18px;align-items:flex-start}
.lt-cmi{width:118px;display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;background:none;border:0;padding:6px 4px;border-radius:16px;cursor:pointer;font-family:inherit;color:#1C1410;transition:background .2s,transform .2s;animation:lt-popin .3s both}
.lt-cmi:hover{background:rgba(255,255,255,.7);transform:translateY(-2px)}
.lt-cmi:focus{outline:none}
.lt-cmi:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cmi .lt-cmd{width:76px;height:76px;display:grid;place-items:center;flex:none}
.lt-cmi .lt-cmd img{width:76px;height:76px;object-fit:contain;filter:drop-shadow(0 6px 12px rgba(27,56,40,.24))}
.lt-cmi b{font-size:14px;font-weight:800;line-height:1.2;overflow-wrap:anywhere}
.lt-cmi small{font-size:11px;font-weight:500;color:var(--lt-soft);line-height:1.3;overflow-wrap:anywhere}
.lt-cmsk{width:76px;height:76px;border-radius:50%;background:#EDE7D8;animation:lt-popin .3s both;margin:6px 21px}
.lt-cadd .lt-cmd{border-radius:50%;border:2px dashed rgba(27,56,40,.35);background:rgba(255,255,255,.5);color:#1B3828}
.lt-cadd .lt-cmd svg{width:28px;height:28px;stroke-width:1.5}
.lt-cadd b{color:#1B3828}
`;

/** The committees' own rows: the same read the Committees tab starts from. */
function useCommitteeRows(conferenceId: string, signature: string) {
  const [rows, setRows] = useState<CommitteeRow[] | null>(null);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    void (async () => {
      const client = await getFreshAuthedClient();
      if (!client || mine !== seq.current) return;
      const { data, error } = await client
        .from('conference_committees')
        .select(COMMITTEE_ROW_SELECT)
        .eq('conference_id', conferenceId)
        .order('name', { ascending: true });
      if (mine !== seq.current || error) return; // a failed read keeps what we had
      setRows((data ?? []) as unknown as CommitteeRow[]);
    })();
  }, [conferenceId, signature, tick]);

  return { rows, reload: () => setTick(t => t + 1) };
}

const flat = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '');

export function CommitteesStep({ data, onDone, onSkip, renderFooter }: {
  data: LaunchData;
  slug: string;
  onDone: () => void;
  onSkip: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const [editor, setEditor] = useState<{ committee: CommitteeRow | null } | null>(null);
  const signature = data.committees.map(c => c.id).join(',');
  const { rows, reload } = useCommitteeRows(data.conference.id, signature);
  const count = rows ? rows.length : data.committees.length;

  return (
    <>
      <div className="lt-cmrow">
        {rows
          ? rows.map(c => {
              const short = c.abbreviation || c.name;
              const showFull = !!c.abbreviation && flat(c.abbreviation) !== flat(c.name);
              return (
                <button key={c.id} type="button" className="lt-cmi" onClick={() => setEditor({ committee: c })} aria-label={`Edit ${c.name}`}>
                  <span className="lt-cmd">
                    {c.logo_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={c.logo_url} alt="" />
                      : <MonogramMedallion text={short} tone={medallionTone(c.committee_type)} size={72} />}
                  </span>
                  <b>{short}</b>
                  {showFull && <small>{c.name}</small>}
                </button>
              );
            })
          : data.committees.map(c => <div key={c.id} className="lt-cmsk" aria-hidden />)}
        <button type="button" className="lt-cmi lt-cadd" onClick={() => setEditor({ committee: null })}>
          <span className="lt-cmd"><Plus aria-hidden /></span>
          <b>Add a committee</b>
        </button>
      </div>

      {renderFooter(
        <NextStepButton onClick={onDone} />,
        count === 0 ? <button type="button" className="lt-link" onClick={onSkip}>Add them later</button> : undefined,
      )}

      {editor && (
        <CommitteeEditorModal
          conference={data.conference}
          committee={editor.committee}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); reload(); data.reload(); }}
        />
      )}
    </>
  );
}
