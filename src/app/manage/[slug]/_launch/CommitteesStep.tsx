'use client';

/**
 * Step 2, "Add Your Committees": each committee is just a circle (its emblem,
 * else the same monogram disc the committee editor draws) with its short name
 * under it and the full name small beneath, never cut off. A press on a circle
 * opens the same editor the Committees tab uses (CommitteeEditorModal); the
 * last circle, "Make your own", opens it empty, and a press on a popular one opens it
 * filled in (Round 4, 22 Dec 2026). (Owner, 17 Dec 2026: no chair password, no
 * full card; "if we have a flow for something already, then have that flow for
 * the same thing"). The live room of a new committee is made by the database
 * in the same step as the committee, so nothing here creates one. Delete and
 * the dais stay in Committees. "Add them later" moves on.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { CommitteeEditorModal, MonogramMedallion, medallionTone, type CommitteeStart } from '@/components/CommitteeEditorModal';
import { CONFERENCE_COMMITTEE_PRESETS, type CommitteePreset } from '@/components/ConferenceRosterPicker';
import { usePressCommitteesAvailable } from '@/lib/press';
import { matchPresetEmblem } from '@/lib/presetNames';
import { COMMITTEE_ROW_SELECT, type CommitteeRow } from '@/app/manage/[slug]/committees/committeeTypes';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { NextStepButton, SectionTitle } from './launchKit';
import type { LaunchData } from './launchTypes';

export const COMMITTEES_CSS = `
.lt-cmrow{display:grid;grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:22px 8px;align-items:start}
.lt-cmi{display:flex;flex-direction:column;align-items:center;text-align:center;background:none;border:0;padding:4px 4px 6px;border-radius:16px;cursor:pointer;font-family:inherit;color:#1C1410;min-width:0;animation:lt-popin .3s both}
.lt-cmi .lt-cmd{width:92px;height:92px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(60,44,20,.16),0 10px 18px -8px rgba(27,56,40,.5);display:grid;place-items:center;flex:none;transition:transform .18s var(--lt-ease)}
.lt-cmi:hover .lt-cmd{transform:translateY(-3px)}
.lt-cmi:focus{outline:none}
.lt-cmi:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cmi .lt-cmd img{width:68px;height:68px;object-fit:contain}
.lt-cmi .lt-cmd>:not(img):not(svg){width:100%!important;height:100%!important}
.lt-cmi b{font-size:17px;font-weight:800;line-height:1.2;letter-spacing:-.01em;margin-top:8px;overflow-wrap:anywhere}
.lt-cmi small{font-size:13.5px;font-weight:500;color:#3A2E24;line-height:1.3;margin-top:3px;overflow-wrap:anywhere;text-wrap:balance}
.lt-cmsk{width:84px;height:84px;border-radius:50%;background:#F0EADB;animation:lt-popin .3s both;margin:4px auto}
.lt-cadd .lt-cmd{background:#1B3828;color:#EED98A}
.lt-cadd .lt-cmd svg{width:28px;height:28px;stroke-width:2.2}
.lt-cadd b{color:#1B3828}
.lt-pop9{margin-top:14px}
.lt-pop9 .g{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:14px 4px}
.lt-pp{display:flex;flex-direction:column;align-items:center;gap:8px;background:none;border:0;padding:2px 0;cursor:pointer;font:700 15px var(--font-brand),sans-serif;color:#1C1410;border-radius:14px;min-width:0;overflow-wrap:anywhere;line-height:1.2}
.lt-pp:focus{outline:none}
.lt-pp:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-pp .o{position:relative;width:74px;height:74px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(60,44,20,.16),0 10px 18px -8px rgba(20,50,90,.45);display:grid;place-items:center;transition:transform .18s var(--lt-ease)}
.lt-pp:hover .o{transform:translateY(-3px)}
.lt-pp .o img{width:50px;height:50px;object-fit:contain}
.lt-pp .o i{position:absolute;right:-6px;bottom:-3px;width:28px;height:28px;border-radius:50%;background:#EED98A;box-shadow:0 0 0 3px #CBE2F5;display:grid;place-items:center;color:#1C1410}
.lt-pp:hover .o i{background:#F3E3A1}
@media (max-width:1100px){.lt-pop9 .g{grid-template-columns:repeat(auto-fill,minmax(92px,1fr))}}
@media (max-width:699px){.lt-cmrow{grid-template-columns:repeat(2,minmax(0,1fr))}.lt-pop9 .g{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (min-height:840px) and (max-height:960px) and (min-width:1101px){
  .lt-cmrow{gap:14px 6px}.lt-cmi{padding-block:0}.lt-cmi .lt-cmd,.lt-cmsk{width:74px;height:74px}.lt-cmi .lt-cmd img{width:55px;height:55px}.lt-cmi b{font-size:16.5px;margin-top:6px}.lt-cmi small{font-size:13px;line-height:1.25;margin-top:1px}
  .lt-pp{gap:6px}.lt-pp .o{width:64px;height:64px}.lt-pp .o img{width:43px;height:43px}
  .lt-body .lt-box:has(.lt-cmrow),.lt-pop9{padding-block:14px 14px}.lt-body .lt-sech{margin-bottom:8px}
}
@media (max-height:839px) and (min-width:1101px){
  .lt-cmrow{gap:14px 4px;grid-template-columns:repeat(auto-fill,minmax(118px,1fr))}.lt-cmi .lt-cmd,.lt-cmsk{width:72px;height:72px}.lt-cmi .lt-cmd img{width:54px;height:54px}.lt-cmi b{font-size:15.5px;margin-top:6px}.lt-cmi small{font-size:12.5px}
  .lt-pop9{margin-top:12px}.lt-pp{font-size:14px;gap:6px}.lt-pp .o{width:62px;height:62px}.lt-pp .o img{width:42px;height:42px}
}
`;

/** What most conferences run, in the order they are offered. A press opens the real editor
 *  filled in (name, emblem and, where the body has a fixed membership, its countries), so the
 *  organiser only checks it and saves. One that is already added is not offered again. */
const POPULAR: { short: string; preset: CommitteePreset; press?: boolean }[] = ([
  ['UNSC', 'UNSC'], ['DISEC', 'DISEC'], ['WHO', 'WHO'], ['UNHRC', 'UNHRC'], ['SOCHUM', 'SOCHUM'],
  ['ECOFIN', { name: 'Economic and Financial Committee', acronym: 'ECOFIN', logoPath: '/logos/un.svg', members: [] }],
  ['UNICEF', 'UNICEF'], ['UNESCO', 'UNESCO'], ['ICJ', 'ICJ'], ['NATO', 'NATO'], ['EU', 'EU'], ['G20', 'G20'], ['IMF', 'IMF'],
  ['Press', 'IPC'], ['UNEP', 'UNEP'], ['Arab League', 'LAS'], ['African Union', 'AU'], ['ECOSOC', 'ECOSOC'], ['World Bank', 'WB'], ['FAO', 'FAO'],
] as [string, string | CommitteePreset][]).flatMap(([short, p]) => {
  const preset = typeof p === 'string' ? CONFERENCE_COMMITTEE_PRESETS.find(x => x.acronym === p) : p;
  return preset ? [{ short, preset, press: short === 'Press' }] : [];
});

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
  const [editor, setEditor] = useState<{ committee: CommitteeRow | null; start?: CommitteeStart } | null>(null);
  const pressAvailable = usePressCommitteesAvailable();
  const signature = data.committees.map(c => c.id).join(',');
  const { rows, reload } = useCommitteeRows(data.conference.id, signature);
  const count = rows ? rows.length : data.committees.length;

  const have = new Set((rows ?? data.committees).flatMap(c => [flat(c.name), flat(c.abbreviation ?? '')]));
  const popular = rows ? POPULAR.filter(p => (!p.press || pressAvailable) && !have.has(flat(p.short)) && !have.has(flat(p.preset.acronym)) && !have.has(flat(p.preset.name))).slice(0, 9) : [];

  return (
    <>
      <div className="lt-box" data-tone="sage"><SectionTitle art="flags" title="Your Committees" /><div className="lt-cmrow">
        {rows
          ? rows.map(c => {
              const short = c.abbreviation || c.name;
              const showFull = !!c.abbreviation && flat(c.abbreviation) !== flat(c.name);
              return (
                <button key={c.id} type="button" className="lt-cmi" onClick={() => setEditor({ committee: c })} aria-label={`Edit ${c.name}`}>
                  <span className="lt-cmd">
                    {c.logo_url || matchPresetEmblem(c.name, c.abbreviation)
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={c.logo_url || matchPresetEmblem(c.name, c.abbreviation)!} alt="" />
                      : <MonogramMedallion text={short} tone={medallionTone(c.committee_type)} size={92} />}
                  </span>
                  <b>{short}</b>
                  {showFull && <small>{c.name}</small>}
                </button>
              );
            })
          : data.committees.map(c => <div key={c.id} className="lt-cmsk" aria-hidden />)}
        <button type="button" className="lt-cmi lt-cadd" onClick={() => setEditor({ committee: null })}>
          <span className="lt-cmd"><Plus aria-hidden /></span>
          <b>Make your own</b>
        </button>
      </div></div>
      {popular.length > 0 && (
        <div className="lt-box lt-pop9" data-tone="sky">
          <SectionTitle art="medal" title="Popular Ones" />
          <div className="g">
            {popular.map(p => (
              <button key={p.short} type="button" className="lt-pp" aria-label={`Add ${p.preset.name}`}
                onClick={() => setEditor({ committee: null, start: { type: p.press ? 'press' : 'general-assembly', preset: p.preset } })}>
                <span className="o">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.preset.logoPath} alt="" />
                  <i><Plus size={17} strokeWidth={2.6} aria-hidden /></i>
                </span>
                {p.short}
              </button>
            ))}
          </div>
        </div>
      )}

      {renderFooter(
        <NextStepButton onClick={onDone} />,
        count === 0 ? <button type="button" className="lt-link" onClick={onSkip}>Add them later</button> : undefined,
      )}

      {editor && (
        <CommitteeEditorModal
          conference={data.conference}
          committee={editor.committee}
          start={editor.start}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); reload(); data.reload(); }}
        />
      )}
    </>
  );
}
