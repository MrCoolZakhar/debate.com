import type { ReactNode } from 'react';
import { CircleFlag } from '@/components/CircleFlag';
import CrispButton from '@/components/CrispButton';
import { DifficultyTile } from '@/components/DifficultyTile';
import { committeeLanguageFlag } from '@/lib/committeeLanguage';
import { committeeEmblemSrc } from '@/app/conferences/[slug]/participant/delegation/leaderKit';
import { committeeShort } from '@/app/manage/[slug]/applications/delegations/kit';
import CrisisEnableButton from '@/app/crisis/components/manage/CrisisEnableButton';
import { Check, Copy, Trash2 } from 'lucide-react';
import type { Committee } from './committeeTypes';

// One committee on the Committees page (Peter, 23 Dec 2026: the page was "quite
// outdated"): the emblem and the short name big, the full name under it, what is
// being debated, who chairs it, the room's codes. Nothing in capitals, nothing on
// a tile. The chairs row comes in as `daisSlot`: it needs the page's invites.

export const COMMITTEE_CARD_CSS = `
.cmc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,310px),1fr));gap:12px;align-items:stretch}
.cmc{display:flex;flex-direction:column;background:#fff;border-radius:20px;padding:18px 18px 14px;color:#1C1410;font-family:var(--font-brand),sans-serif;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.cmc-top{display:flex;align-items:flex-start;gap:14px}
.cmc-top>img{width:60px;height:60px;object-fit:contain;flex:none}
.cmc-id{flex:1;min-width:0}
.cmc h2{margin:0;font-size:21px;font-weight:800;letter-spacing:-.03em;line-height:1.15;overflow-wrap:anywhere}
.cmc-full{margin:2px 0 0;font-size:14px;line-height:1.3;color:#5C5248;overflow-wrap:anywhere}
.cmc-size{display:flex;align-items:center;flex-wrap:wrap;gap:3px 12px;margin:6px 0 0;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.cmc-size span{display:inline-flex;align-items:center;gap:5px}
.cmc-topics{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-direction:column;gap:5px;font-size:14px;line-height:1.35}
.cmc-topics li{padding-inline-start:11px;box-shadow:inset 3px 0 0 #EED98A}
.cmc-dais{margin-top:14px}
.cmc-foot{display:flex;align-items:center;gap:8px 18px;flex-wrap:wrap;margin-top:auto;padding-top:14px}
.cmc-code{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:0;border:0;background:none;color:#1C1410;font-family:inherit;text-align:start;cursor:pointer}
.cmc-code small{font-size:12.5px;color:#5C5248}
.cmc-code b{display:inline-flex;align-items:center;gap:6px;font-size:16px;font-weight:800;letter-spacing:.04em;font-variant-numeric:tabular-nums}
.cmc-code svg{color:#8A6614}
.cmc-code:hover b{text-decoration:underline;text-underline-offset:3px}
.cmc-code:focus,.cmc-bin:focus{outline:none}
.cmc-code:focus-visible,.cmc-bin:focus-visible{outline:2px solid #B6871F;outline-offset:3px;border-radius:8px}
.cmc-act{display:flex;align-items:center;gap:4px;margin-inline-start:auto}
.cmc-bin{width:40px;height:40px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:#8B2020;cursor:pointer;transition:background .15s}
.cmc-bin:hover{background:#F8E9E6}
`;

function Code({ label, code, copied, onCopy, hint }: { label: string; code: string; copied: boolean; onCopy: (code: string) => void; hint?: string }) {
  return (
    <button type="button" className="cmc-code" title={hint} onClick={() => onCopy(code)} aria-label={`Copy ${label.toLowerCase()} ${code}`}>
      <small>{label}</small>
      <b>{copied ? <>Copied<Check size={14} strokeWidth={2.6} aria-hidden /></> : <>{code}<Copy size={13} aria-hidden /></>}</b>
    </button>
  );
}

/** "48 countries, 2 people each" */
export function committeeSizeLabel(c: Committee): string {
  const crisis = c.committee_type === 'crisis', custom = c.committee_type === 'custom';
  if (c.slotCount === 0) return crisis ? 'No roles yet' : custom ? 'No members yet' : 'No countries yet';
  const n = c.slotCount || c.total_slots;
  const word = crisis ? (n === 1 ? 'role' : 'roles') : custom ? (n === 1 ? 'member' : 'members') : (n === 1 ? 'country' : 'countries');
  return `${n} ${word}${!crisis && c.delegation_size >= 2 ? `, ${c.delegation_size} people each` : ''}`;
}

export function CommitteeCard({ c, conferenceSlug, copiedCode, chairCode, onCopyCode, onEdit, onDelete, daisSlot }: {
  c: Committee;
  conferenceSlug: string;
  /** The code last copied (the page's own copy feedback). */
  copiedCode: string | null;
  /** The chair password, or null when there is no room. */
  chairCode: string | null;
  onCopyCode: (code: string) => void;
  onEdit: (c: Committee) => void;
  onDelete: (c: Committee) => void;
  daisSlot: ReactNode;
}) {
  const topics = c.topics ?? [];
  const short = committeeShort(c.name, c.abbreviation);
  const flag = c.working_language ? committeeLanguageFlag(c.working_language) : null;
  return (
    <article className="cmc">
      <div className="cmc-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={committeeEmblemSrc(c.logo_url, c.name, c.abbreviation)} alt="" />
        <div className="cmc-id">
          <h2>{short}</h2>
          {short !== c.name && <p className="cmc-full">{c.name}</p>}
          <p className="cmc-size">
            <span>{committeeSizeLabel(c)}</span>
            {c.committee_type === 'crisis' && <span style={{ color: '#8B2020' }}>Crisis</span>}
            {c.working_language && <span title="Working language">{flag && <CircleFlag code={flag} size={15} decorative />}{c.working_language}</span>}
          </p>
        </div>
        <DifficultyTile level={c.difficulty} size="sm" />
      </div>
      {topics.length > 0 && <ul className="cmc-topics">{topics.map(t => <li key={t}>{t}</li>)}</ul>}
      <div className="cmc-dais">{daisSlot}</div>
      {c.committee_type === 'crisis' && <CrisisEnableButton layout="tile" conferenceSlug={conferenceSlug} conferenceCommitteeId={c.id} committeeName={c.name} />}
      <div className="cmc-foot">
        {c.session_code && <Code label="Room code" code={c.session_code} copied={copiedCode === c.session_code} onCopy={onCopyCode} />}
        {chairCode && <Code label="Chair password" code={chairCode} copied={copiedCode === chairCode} onCopy={onCopyCode}
          hint="Chairs added with their Gavelling account go in without it. A last-minute chair uses it on the join page." />}
        <div className="cmc-act">
          <button type="button" className="cmc-bin" onClick={() => onDelete(c)} aria-label={`Delete ${c.name}`} title="Delete"><Trash2 size={17} aria-hidden /></button>
          <CrispButton size={40} tone="line" onClick={() => onEdit(c)}>Edit</CrispButton>
        </div>
      </div>
    </article>
  );
}
