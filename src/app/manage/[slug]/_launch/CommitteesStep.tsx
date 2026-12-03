'use client';

/**
 * Step 2, "Add Your Committees": one card per committee and a big plus that
 * opens the one-page Add a Committee pop-up (AddCommitteePopup: name, short
 * name, topic, countries; Peter, 4 Dec 2026, replacing the full committee
 * editor here, which was "way too much"). The committees are no longer asked
 * in the creation wizard, so this is where most are added. Everything else
 * about a committee is edited in Committees. "Add them later" moves on.
 */

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, Plus, Users } from 'lucide-react';
import { AddCommitteePopup } from './AddCommitteePopup';
import { CircleFlag } from '@/components/CircleFlag';
import { committeeDisplayName } from '@/lib/presetNames';
import { GoButton, MarkDisc } from './launchKit';
import type { LaunchData } from './launchTypes';

export const COMMITTEES_CSS = `
.lt-cmlist{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px}
.lt-cmc{border-radius:16px;background:#FAF8F3;box-shadow:var(--lt-outSm),0 0 0 1px rgba(27,56,40,.08);padding:14px;display:flex;flex-direction:column;gap:7px;min-height:200px;animation:lt-popin .3s both}
.lt-cmc .lt-hd{display:flex;align-items:center;gap:10px;margin-bottom:2px}
.lt-cmc .lt-hd b{font-size:15px;font-weight:800;line-height:1.15;display:block;overflow-wrap:anywhere}
.lt-cmc .lt-hd small{display:block;font-size:11.5px;color:var(--lt-soft);font-weight:500;line-height:1.3;overflow-wrap:anywhere}
.lt-cmc .lt-ln{font-size:12px;color:#4A4238;display:flex;gap:7px;align-items:flex-start;font-weight:500;line-height:1.35}
.lt-cmc .lt-ln svg{width:14px;height:14px;color:#1B3828;flex:none;margin-top:1px}
.lt-cmc .lt-fl3{display:flex;gap:3px;align-items:center;font-size:11px;color:var(--lt-soft);font-weight:600}
.lt-cmc .lt-ed{margin-top:auto;font-size:12px;font-weight:700;color:#1B3828;text-decoration:underline;text-underline-offset:3px}
.lt-cadd{border-radius:16px;border:2px dashed rgba(27,56,40,.3);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:200px;color:#1B3828;font:700 14px var(--font-brand),sans-serif;cursor:pointer;background:rgba(255,255,255,.4);transition:background .2s}
.lt-cadd:hover{background:rgba(255,255,255,.8)}
.lt-cadd:focus{outline:none}
.lt-cadd:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.lt-cadd>i{width:58px;height:58px;border-radius:50%;background:linear-gradient(135deg,#1B3828,#2A5A3C);display:grid;place-items:center;box-shadow:0 8px 18px -6px rgba(27,56,40,.55)}
.lt-cadd>i svg{width:28px;height:28px;stroke-width:2.2;color:#EED98A}
.lt-cadd small{font-weight:500;color:var(--lt-soft);font-size:11.5px}
`;

export function CommitteesStep({ data, slug, onDone, onSkip, renderFooter }: {
  data: LaunchData;
  slug: string;
  onDone: () => void;
  onSkip: () => void;
  renderFooter: (primary: ReactNode, secondary?: ReactNode) => ReactNode;
}) {
  const [adding, setAdding] = useState(false);
  const list = data.committees;

  return (
    <>
      <div className="lt-cmlist">
        {list.map(cm => {
          const primary = committeeDisplayName(cm.name, cm.abbreviation);
          const secondary = primary !== cm.name ? cm.name : null;
          const topic = (cm.topics ?? []).filter(Boolean)[0];
          const shown = cm.countries.filter(x => x.code).slice(0, 3);
          const more = cm.countries.length - shown.length;
          return (
            <div key={cm.id} className="lt-cmc">
              <div className="lt-hd">
                <MarkDisc src={cm.logo_url} label={cm.abbreviation || cm.name} size={38} />
                <div className="min-w-0"><b>{primary}</b>{secondary && <small>{secondary}</small>}</div>
              </div>
              <div className="lt-ln"><Users strokeWidth={1.5} />{cm.seats} seat{cm.seats === 1 ? '' : 's'}{cm.delegation_size && cm.delegation_size > 1 ? ` · ${cm.delegation_size} delegates per country` : ' · 1 delegate per country'}</div>
              {topic && <div className="lt-ln"><FileText strokeWidth={1.5} /><span>Topic: {topic}</span></div>}
              {cm.countries.length > 0 && (
                <div className="lt-fl3">
                  {shown.map(x => <CircleFlag key={`${x.code}-${x.name}`} code={x.code ?? ''} country={x.name} size={16} decorative />)}
                  {more > 0 && <span style={{ marginLeft: 4 }}>and {more} more</span>}
                </div>
              )}
              <Link href={`/manage/${slug}/committees`} className="lt-ed focus:outline-none">Edit in Committees</Link>
            </div>
          );
        })}
        <button type="button" className="lt-cadd" onClick={() => setAdding(true)}>
          <i><Plus /></i>
          Add a committee
          <small>Name, topic and countries</small>
        </button>
      </div>

      {renderFooter(
        list.length > 0
          ? <GoButton onClick={onDone}><ArrowRight strokeWidth={1.8} />Continue</GoButton>
          : <GoButton onClick={() => setAdding(true)}><Plus strokeWidth={1.8} />Add a committee</GoButton>,
        list.length > 0
          ? <button type="button" className="lt-link" onClick={() => setAdding(true)}>Add another</button>
          : <button type="button" className="lt-link" onClick={onSkip}>Add them later</button>,
      )}

      {adding && (
        <AddCommitteePopup
          conferenceId={data.conference.id}
          existingNames={list.map((c) => c.name)}
          onSaved={() => data.reload()}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  );
}
