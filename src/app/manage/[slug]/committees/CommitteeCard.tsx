import type { ReactNode } from 'react';
import { CircleFlag } from '@/components/CircleFlag';
import CrispButton from '@/components/CrispButton';
import { DifficultyTile } from '@/components/DifficultyTile';
import { committeeLanguageFlag } from '@/lib/committeeLanguage';
import { committeeEmblemSrc } from '@/app/conferences/[slug]/participant/delegation/leaderKit';
import { committeeShort } from '@/app/manage/[slug]/applications/delegations/kit';
import CrisisOnCard from '@/app/manage/[slug]/crisis/CrisisOnCard';
import { Check, Copy, Trash2 } from 'lucide-react';
import type { Committee } from './committeeTypes';

// One committee on the Committees page. Centred again (Peter, 29 Dec 2026: the side-by-side
// card of 23 Dec was "a little bit too much" of a change and its facts were jumbled): the emblem,
// the short name, the full name, then what is debated, who chairs it and the codes, each on its
// own line. The rows are a subgrid, so the same fact sits at the same height on every card.

export const COMMITTEE_CARD_CSS = `
.cmc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));column-gap:14px;margin-bottom:-14px}
.cmc{position:relative;display:grid;grid-template-rows:subgrid;grid-row:span 5;row-gap:0;margin-bottom:14px;background:#fff;border-radius:20px;padding:20px 18px 16px;color:#1C1410;text-align:center;font-family:var(--font-brand),sans-serif;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.cmc-level{position:absolute;top:16px;inset-inline-end:14px}
.cmc-id{display:flex;flex-direction:column;align-items:center;min-width:0}
.cmc-id>img{width:78px;height:78px;object-fit:contain}
.cmc h2{margin:10px 0 0;font-size:23px;font-weight:800;letter-spacing:-.03em;line-height:1.15;overflow-wrap:anywhere}
.cmc-full{margin:3px 0 0;font-size:14px;line-height:1.35;color:#5C5248;overflow-wrap:anywhere;text-wrap:balance}
.cmc-size{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:3px 14px;margin:8px 0 0;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.cmc-size span{display:inline-flex;align-items:center;gap:5px}
.cmc-topics{list-style:none;margin:14px 0 0;padding:12px 0 0;border-top:1px solid #EFE8DA;display:flex;flex-direction:column;gap:6px;font-size:14.5px;line-height:1.35;overflow-wrap:anywhere}
.cmc-topics li{text-wrap:balance}
.cmc-dais{margin-top:14px;padding-top:14px;border-top:1px solid #EFE8DA;display:flex;justify-content:center;min-width:0}
.cmc-codes{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.cmc-codes:empty{margin-top:0}
.cmc-code{flex:1 1 112px;display:flex;flex-direction:column;align-items:center;gap:1px;padding:8px 6px 9px;border:0;border-radius:12px;background:#FBF7EE;color:#1C1410;font-family:inherit;cursor:pointer;transition:background .15s}
.cmc-code:hover{background:#F5EEDD}
.cmc-code small{font-size:12.5px;color:#5C5248}
.cmc-code b{display:inline-flex;align-items:center;gap:6px;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
.cmc-code svg{color:#8A6614}
.cmc-code:focus,.cmc-bin:focus{outline:none}
.cmc-code:focus-visible,.cmc-bin:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.cmc-foot{display:flex;align-items:center;gap:8px;margin-top:12px}
.cmc-bin{width:44px;height:44px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;background:none;color:#8B2020;cursor:pointer;transition:background .15s}
.cmc-bin:hover{background:#F8E9E6}
.cmr{display:grid;grid-template-columns:60px minmax(0,1fr) 84px 176px 272px 118px;align-items:center;gap:16px;padding:14px 18px;border-radius:20px;background:#fff;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.cmr-logo{width:60px;height:60px;object-fit:contain}
.cmr-name{min-width:0}
.cmr-level{display:flex;justify-content:center}
.cmr-dais{display:flex;justify-content:flex-end;min-width:0}
.cmr-codes{display:flex;flex-wrap:wrap;gap:8px}
.cmr-foot{display:flex;align-items:center;gap:6px;justify-content:flex-end}
@media (max-width:1180px){.cmr{grid-template-columns:60px minmax(0,1fr) auto;gap:12px}.cmr-dais{grid-column:1/-1;justify-content:flex-start}.cmr-codes{grid-column:1/3}.cmr-codes:empty{display:block}.cmr-foot{grid-column:3}}
@media (max-width:620px){.cmr-codes{grid-column:1/-1}.cmr-codes:empty{display:none}.cmr-foot{grid-column:1/-1}.cmr-foot>:first-child{flex:1}}
@supports not (grid-template-rows:subgrid){.cmc{display:flex;flex-direction:column}.cmc-foot{margin-top:auto;padding-top:12px}}
`;

/** One code to copy: the room code or the chair password. */
export function Code({ label, code, copied, onCopy, hint }: { label: string; code: string; copied: boolean; onCopy: (code: string) => void; hint?: string }) {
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
      <div className="cmc-id">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={committeeEmblemSrc(c.logo_url, c.name, c.abbreviation)} alt="" />
        <h2>{short}</h2>
        {short !== c.name && <p className="cmc-full">{c.name}</p>}
        <p className="cmc-size">
          <span>{committeeSizeLabel(c)}</span>
          {c.committee_type === 'crisis' && <span style={{ color: '#8B2020' }}>Crisis</span>}
          {c.working_language && <span title="Working language">{flag && <CircleFlag code={flag} size={15} decorative />}{c.working_language}</span>}
        </p>
        <span className="cmc-level"><DifficultyTile level={c.difficulty} size="sm" /></span>
      </div>
      {topics.length > 0 ? <ul className="cmc-topics">{topics.map(t => <li key={t}>{t}</li>)}</ul> : <span />}
      <div className="cmc-dais">{daisSlot}</div>
      <div className="cmc-codes">
        {c.session_code && <Code label="Room code" code={c.session_code} copied={copiedCode === c.session_code} onCopy={onCopyCode} />}
        {chairCode && <Code label="Chair password" code={chairCode} copied={copiedCode === chairCode} onCopy={onCopyCode}
          hint="Chairs added with their Gavelling account go in without it. A last-minute chair uses it on the join page." />}
      </div>
      <div>
        {c.committee_type === 'crisis' && <CrisisOnCard conferenceSlug={conferenceSlug} conferenceCommitteeId={c.id} committeeName={c.name} />}
        <div className="cmc-foot">
          <CrispButton tone="line" className="flex-1" onClick={() => onEdit(c)}>Edit</CrispButton>
          <button type="button" className="cmc-bin" onClick={() => onDelete(c)} aria-label={`Delete ${c.name}`} title="Delete"><Trash2 size={18} aria-hidden /></button>
        </div>
      </div>
    </article>
  );
}
