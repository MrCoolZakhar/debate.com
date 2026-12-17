'use client';

/**
 * Step 2, "Add Your Committees": the committees already added are the very
 * same cards the Committees tab draws (committees/CommitteeCard.tsx), and
 * adding or editing one opens the same editor (CommitteeEditorModal), exactly
 * as the Committees tab does (owner, 17 Dec 2026: "if we have a flow for
 * something already, then have that flow for the same thing"). The live room
 * of a new committee is made by the database in the same step as the
 * committee, so nothing here creates one. The dais is left off the card
 * (chairs have their own step); delete stays in Committees.
 * "Add them later" moves on.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { CommitteeEditorModal } from '@/components/CommitteeEditorModal';
import { CommitteeCard } from '@/app/manage/[slug]/committees/CommitteeCard';
import { loadOpenDaisChairCodes } from '@/app/manage/[slug]/committees/ChairCodeChip';
import { COMMITTEE_ROW_SELECT, type Committee, type CommitteeRow } from '@/app/manage/[slug]/committees/committeeTypes';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NextStepButton } from './launchKit';
import type { LaunchData } from './launchTypes';

export const COMMITTEES_CSS = `
.lt-cmlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(236px,1fr));gap:14px;align-items:stretch}
.lt-cmsk{border-radius:22px;min-height:260px;background:#EDE7D8;animation:lt-popin .3s both}
.lt-cadd{border-radius:22px;border:2px dashed rgba(27,56,40,.3);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:260px;color:#1B3828;font:700 14px var(--font-brand),sans-serif;cursor:pointer;background:rgba(255,255,255,.4);transition:background .2s}
.lt-cadd:hover{background:rgba(255,255,255,.8)}
.lt-cadd:focus{outline:none}
.lt-cadd:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cadd>i{width:58px;height:58px;border-radius:50%;background:linear-gradient(135deg,#1B3828,#2A5A3C);display:grid;place-items:center;box-shadow:0 8px 18px -6px rgba(27,56,40,.55)}
.lt-cadd>i svg{width:28px;height:28px;stroke-width:2.2;color:#EED98A}
.lt-cadd small{font-weight:500;color:var(--lt-soft);font-size:11.5px}
`;

/** The Committees tab's own read: the same columns, the seat count per committee and the chair passwords. */
function useCommitteeCards(conferenceId: string, signature: string) {
  const [rows, setRows] = useState<Committee[] | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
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
      const list = (data ?? []) as unknown as CommitteeRow[];
      const codesPromise = loadOpenDaisChairCodes(client, list);
      const counts = await Promise.all(list.map(async c => {
        const { count } = await client
          .from('committee_country_slots')
          .select('*', { count: 'exact', head: true })
          .eq('conference_committee_id', c.id);
        return count ?? 0;
      }));
      const chairCodes = await codesPromise;
      if (mine !== seq.current) return;
      setRows(list.map((c, i) => ({ ...c, slotCount: counts[i] })));
      setCodes(chairCodes);
    })();
  }, [conferenceId, signature, tick]);

  return { rows, codes, reload: () => setTick(t => t + 1) };
}

export function CommitteesStep({ data, slug, onDone, onSkip, renderFooter }: {
  data: LaunchData;
  slug: string;
  onDone: () => void;
  onSkip: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const [editor, setEditor] = useState<{ committee: Committee | null } | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const signature = data.committees.map(c => c.id).join(',');
  const { rows, codes, reload } = useCommitteeCards(data.conference.id, signature);
  const count = rows ? rows.length : data.committees.length;

  function copyCode(code: string) {
    void navigator.clipboard.writeText(code);
    setCopiedCode(code);
    window.setTimeout(() => setCopiedCode(null), 2000);
  }

  return (
    <>
      <div className="lt-cmlist">
        {rows
          ? rows.map(c => (
              <CommitteeCard
                key={c.id}
                c={c}
                conferenceSlug={slug}
                copiedCode={copiedCode}
                chairCode={codes[c.id] ?? null}
                onCopyCode={copyCode}
                onEdit={cm => setEditor({ committee: cm })}
              />
            ))
          : data.committees.map(c => <div key={c.id} className="lt-cmsk" aria-hidden />)}
        <button type="button" className="lt-cadd" onClick={() => setEditor({ committee: null })}>
          <i><Plus /></i>
          Add a committee
          <small>Name, topic and countries</small>
        </button>
      </div>

      {renderFooter(
        <NextStepButton onClick={onDone} />,
        count > 0
          ? <button type="button" className="lt-link" onClick={() => setEditor({ committee: null })}>Add another</button>
          : <button type="button" className="lt-link" onClick={onSkip}>Add them later</button>,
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
