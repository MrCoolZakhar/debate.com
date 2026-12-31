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
// Second round the same evening: nothing is said about what is not there ("No countries yet"), the
// language sits top left opposite the level, topics are always numbered, and the codes share
// one line with Edit.

export const COMMITTEE_CARD_CSS = `
.cmc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,290px),1fr));column-gap:14px;margin-bottom:-14px}
.cmc{position:relative;display:grid;grid-template-rows:subgrid;grid-row:span 4;row-gap:0;margin-bottom:14px;background:#fff;border-radius:20px;padding:18px 16px 14px;color:#1C1410;text-align:center;font-family:var(--font-brand),sans-serif;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.cmc-level{position:absolute;top:16px;inset-inline-end:14px}
.cmc-lang{position:absolute;top:16px;inset-inline-start:14px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;font-weight:700;line-height:13px;max-width:84px;overflow-wrap:anywhere}
.cmc-id{display:flex;flex-direction:column;align-items:center;min-width:0}
.cmc-id>img{width:78px;height:78px;object-fit:contain}
.cmc h2{margin:8px 0 0;font-size:23px;font-weight:800;letter-spacing:-.03em;line-height:1.15;overflow-wrap:anywhere}
.cmc-full{margin:3px 0 0;font-size:14px;line-height:1.35;color:#5C5248;overflow-wrap:anywhere;text-wrap:balance}
.cmc-size{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:3px 14px;margin:6px 0 0;font-size:14px;font-weight:700;font-variant-numeric:tabular-nums}
.cmc-size span{display:inline-flex;align-items:center;gap:5px}
.cmc-topics{list-style:none;margin:12px 0 0;padding:12px 0 0;border-top:1px solid #EFE8DA;display:flex;flex-direction:column;gap:5px;font-size:14.5px;line-height:1.35;text-align:start;overflow-wrap:anywhere}
.cmc-topics li{display:grid;grid-template-columns:14px minmax(0,1fr);gap:8px}
.cmc-topics b{font-weight:800;color:#8A6614;font-variant-numeric:tabular-nums}
.cmc-dais{margin-top:12px;padding-top:12px;border-top:1px solid #EFE8DA;display:flex;justify-content:center;min-width:0}
.cmc-code{flex:none;min-height:44px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 9px;border:0;border-radius:12px;background:#FBF7EE;color:#1C1410;font-family:inherit;cursor:pointer;transition:background .15s}
.cmc-code:hover{background:#F5EEDD}
.cmc-code small{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;line-height:1.3;color:#5C5248}
.cmc-code b{font-size:14px;line-height:1.25;font-weight:700;font-variant-numeric:tabular-nums}
.cmc-code svg{color:#8A6614}
.cmc-code:focus,.cmc-bin:focus{outline:none}
.cmc-code:focus-visible,.cmc-bin:focus-visible{outline:2px solid #B6871F;outline-offset:2px}
.cmc-foot{display:flex;align-items:center;gap:6px;margin-top:12px}
.cmc-foot>.flex-1{min-width:0;padding-inline:10px}
.cmc-bin{width:36px;height:44px;flex:none;display:grid;place-items:center;border:0;border-radius:12px;background:none;color:#8B2020;cursor:pointer;transition:background .15s}
.cmc-bin:hover{background:#F8E9E6}
.cmr{display:grid;grid-template-columns:60px minmax(0,1fr) 84px 176px 160px 118px;align-items:center;gap:16px;padding:14px 18px;border-radius:20px;background:#fff;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22)}
.cmr-logo{width:60px;height:60px;object-fit:contain}
.cmr-name{min-width:0}
.cmr-level{display:flex;justify-content:center}
.cmr-dais{display:flex;justify-content:flex-end;min-width:0}
.cmr-codes{display:flex;gap:6px;justify-content:flex-end}
.cmr-foot{display:flex;align-items:center;gap:6px;justify-content:flex-end}
@media (max-width:639px){.cm-page .gv-title-side{display:contents}}
/* Phones: the same card, shorter, so two fit on a screen (Peter, 30 Dec 2026). */
@media (max-width:639px){.cmc{margin-bottom:10px;padding:12px 14px 10px}.cmc-grid{margin-bottom:-10px}.cmc-level,.cmc-lang{top:12px}.cmc-id>img{width:54px;height:54px}.cmc h2{margin-top:5px;font-size:20px}.cmc-full{margin-top:1px}.cmc-size{margin-top:3px}.cmc-topics{margin-top:8px;padding-top:8px;gap:3px;font-size:14px}.cmc-dais{margin-top:8px;padding-top:8px}.cmc-foot{margin-top:8px}}
@media (max-width:1180px){.cmr{grid-template-columns:60px minmax(0,1fr) auto;gap:12px}.cmr-dais{grid-column:1/-1;justify-content:flex-start}.cmr-codes{grid-column:1/3;justify-content:flex-start}.cmr-codes:empty{display:block}.cmr-foot{grid-column:3}}
@media (max-width:620px){.cmr{grid-template-columns:52px minmax(0,1fr) auto;gap:8px 10px;padding:12px 14px}.cmr-logo{width:52px;height:52px}.cmr-name{grid-column:2/4}.cmr-dais{grid-area:2/1/3/3}.cmr-level{grid-area:2/3/3/4;justify-content:flex-end}.cmr-codes{flex-wrap:wrap}.cmr-codes:empty{display:none}}
@supports not (grid-template-rows:subgrid){.cmc{display:flex;flex-direction:column}.cmc-foot{margin-top:auto;padding-top:12px}}
`;

/** One code to copy: the room code or the chair password. */
export function Code({ label, code, copied, onCopy, hint }: { label: string; code: string; copied: boolean; onCopy: (code: string) => void; hint?: string }) {
  return (
    <button type="button" className="cmc-code" title={copied ? 'Copied' : `Copy ${hint ?? label}`} onClick={() => onCopy(code)} aria-label={copied ? 'Copied' : `Copy ${hint ?? label} ${code}`}>
      <small>{label}{copied ? <Check size={11} strokeWidth={3} aria-hidden /> : <Copy size={10} strokeWidth={2.4} aria-hidden />}</small>
      <b>{code}</b>
    </button>
  );
}

/** "48 countries, 2 people each". Empty while there are none: an empty committee says nothing about it. */
export function committeeSizeLabel(c: Committee): string {
  const crisis = c.committee_type === 'crisis', custom = c.committee_type === 'custom';
  if (c.slotCount === 0) return '';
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
  const size = committeeSizeLabel(c);
  return (
    <article className="cmc">
      <div className="cmc-id">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={committeeEmblemSrc(c.logo_url, c.name, c.abbreviation)} alt="" />
        <h2>{short}</h2>
        {short !== c.name && <p className="cmc-full">{c.name}</p>}
        {(size || c.committee_type === 'crisis') && (
          <p className="cmc-size">
            {size && <span>{size}</span>}
            {c.committee_type === 'crisis' && <span style={{ color: '#8B2020' }}>Crisis</span>}
          </p>
        )}
        {c.working_language && <span className="cmc-lang" title="Working language">{flag && <CircleFlag code={flag} size={30} decorative />}{c.working_language}</span>}
        <span className="cmc-level"><DifficultyTile level={c.difficulty} size="sm" /></span>
      </div>
      {topics.length > 0 ? <ol className="cmc-topics">{topics.map((t, i) => <li key={t}><b>{i + 1}</b><span>{t}</span></li>)}</ol> : <span />}
      <div className="cmc-dais">{daisSlot}</div>
      <div>
        {c.committee_type === 'crisis' && <CrisisOnCard conferenceSlug={conferenceSlug} conferenceCommitteeId={c.id} committeeName={c.name} />}
        <div className="cmc-foot">
          {c.session_code && <Code label="Room" hint="room code" code={c.session_code} copied={copiedCode === c.session_code} onCopy={onCopyCode} />}
          {chairCode && <Code label="Chairs" hint="chair password" code={chairCode} copied={copiedCode === chairCode} onCopy={onCopyCode} />}
          <CrispButton tone="line" className="flex-1" onClick={() => onEdit(c)}>Edit</CrispButton>
          <button type="button" className="cmc-bin" onClick={() => onDelete(c)} aria-label={`Delete ${c.name}`} title="Delete"><Trash2 size={18} aria-hidden /></button>
        </div>
      </div>
    </article>
  );
}
