'use client';

// Your Team (Peter, 22 Dec 2026, Round 4: "looks genuinely amazing"):
//
//   ┌ Secretariat, left to right by access: super admins, admins, everyone else ┐ ┌ Who applied ┐
//   └ N Chairs: each committee's emblem and its chairs, a plus where none ──────┘ └ Open roles ─┘
//
// It decides nothing new. Accept opens the same pop-up as Team Applications
// (useTeamDecisions); Reject asks in the row, then runs the same reject. The
// people, the listings and the invites are edited where they always were
// (?tab=members, ?tab=jobs, Committees). Reads once when it opens and after a
// decision, never on a timer.

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { Plus, UserPlus } from 'lucide-react';
import AddChairPopup from '@/components/AddChairPopup';
import PersonFace from '@/components/PersonFace';
import CrispButton from '@/components/CrispButton';
import ProfileLink from '@/components/ProfileLink';
import { DraftNoticeList, useDraftNotices } from '@/components/DraftNotice';
import { useManage } from '@/app/manage/[slug]/manageContext';
import type { Conference } from '@/app/manage/[slug]/layout';
import { committeeEmblemSrc } from '@/app/conferences/[slug]/participant/delegation/leaderKit';
import { committeeShort as shortOf } from '@/app/manage/[slug]/applications/delegations/kit';
import { getFreshAuthedClient } from '@/lib/supabase-auth';
import { ORGANIZER_SECTIONS, detectBundle, type PermissionMap } from '@/lib/organizerPermissions';
import { readPanel, type OrgListing } from '../jobs/jobsApi';
import { firstPickTitle, preselectCommittee, type TeamApplicant } from './teamApi';
import { useFitGrid } from '../useFitGrid';
import { useTeamDecisions, type TeamRoleConfig } from './useTeamDecisions';

interface Member {
  id: string;
  role: string;
  user_id: string;
  permissions: PermissionMap | null;
  public_title: string | null;
  profiles: { display_name: string; avatar_url: string | null } | null;
}
interface ChairFace { name: string; avatar_url: string | null; user_id?: string | null }
interface CommitteeRow { id: string; name: string; abbreviation: string | null; logo_url: string | null; display_chairs: ChairFace[] | null }
interface Loaded { members: Member[]; committees: CommitteeRow[]; invited: Record<string, number>; roles: TeamRoleConfig[]; failed: boolean }

const CSS = `
.th{--ink:#1C1410;--soft:#5C5248;--gold:#8A6614;display:flex;flex-direction:column;gap:12px;padding:0 14px 14px 0;font-family:var(--font-brand),sans-serif;color:var(--ink)}
.th-top{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:4px 2px 2px 8px;flex:none}
.th-top h1{margin:0;font-size:36px;font-weight:800;letter-spacing:-.04em;line-height:1.1}
.th-grid{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
.th-col{display:flex;flex-direction:column;gap:12px;min-width:0;min-height:0}
.th-card{background:#fff;border-radius:20px;box-shadow:0 1px 2px rgba(60,44,20,.10),0 8px 22px -10px rgba(60,44,20,.22);padding:18px 22px;min-width:0;display:flex;flex-direction:column}
.th-h{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;min-height:24px}
.th-h h2{margin:0;font-size:18px;font-weight:800;letter-spacing:-.015em;line-height:1.2}
.th-link{font:700 14.5px var(--font-brand),sans-serif;color:var(--ink);background:none;border:0;padding:0 0 1px;cursor:pointer;text-decoration:none;box-shadow:0 2px 0 var(--ink);white-space:nowrap;transition:opacity .15s}
.th-link:hover{opacity:.65}
.th-link:focus,.th-cm:focus,.th-add:focus,.th-role:focus{outline:none}
.th-link:focus-visible,.th-cm:focus-visible,.th-add:focus-visible,.th-role:focus-visible{outline:2px solid #B6871F;outline-offset:4px;border-radius:8px}
.th-warn{font-size:14.5px;font-weight:700;color:var(--gold)}

.th-tree{display:flex;flex-direction:column;gap:20px;margin-top:14px}
.th-tier{display:flex;flex-direction:column;min-width:0}
.th-tier h3{margin:0 0 10px;font-size:14px;font-weight:700;color:var(--gold);line-height:1.2}
.th-list{display:grid;gap:12px 18px;flex:1;align-items:center}
.th-p{display:flex;align-items:center;gap:12px;min-width:0}
.th-p>*:first-child{flex:none}
.th-p b{display:block;font-size:16px;font-weight:800;letter-spacing:-.01em;line-height:1.2;overflow-wrap:anywhere}
.th-p span.t{display:block;font-size:14px;color:var(--soft);line-height:1.3;margin-top:1px;overflow-wrap:anywhere}
.th-boss .th-p.one{flex-direction:column;text-align:center;gap:10px}
.th-boss .th-p.one b{font-size:20px;letter-spacing:-.02em}
.th-boss .th-p.one span.t{font-size:15px}
.th-ring{border-radius:50%;box-shadow:0 0 0 4px #fff,0 0 0 7px #EED98A;display:block;line-height:0}
.th-lines{display:none}
.th-add{display:inline-flex;align-items:center;gap:12px;color:var(--ink);text-decoration:none;font-size:16px;font-weight:700}
.th-dash{width:48px;height:48px;border-radius:50%;border:2px dashed #A98A3A;color:var(--gold);display:grid;place-items:center;flex:none;transition:background .15s}
.th-add:hover .th-dash,.th-cm:hover .th-dash{background:#FBF5E2}

.th-cms{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:16px 4px;margin:14px -10px 0}
.th-cm{display:flex;flex-direction:column;align-items:center;text-align:center;text-decoration:none;color:var(--ink);border-radius:12px;min-width:0}
.th-cm .f{display:flex;align-items:center;height:36px;transition:transform .15s}
.th-cm:hover .f{transform:translateY(-2px)}
.th-cm .f>img.e{width:36px;height:36px;object-fit:contain;margin-inline-end:4px}
.th-cm .f .a{border-radius:50%;box-shadow:0 0 0 2.5px #fff;margin-inline-start:-9px;line-height:0;background:#fff}
.th-cm .f .a:first-of-type{margin-inline-start:0}
.th-cm .f.three .a+.a{margin-inline-start:-14px}
.th-cms.few{grid-template-columns:repeat(auto-fit,minmax(150px,220px));justify-content:center;gap:22px 16px}
.th-cms.few .f{zoom:1.6}
.th-cms.few b{font-size:16px}
.th-cm .th-dash{width:34px;height:34px;border-width:2px}
.th-cm b{font-size:13.5px;font-weight:700;line-height:1.2;margin-top:6px;overflow-wrap:anywhere}
.th-cm small{font-size:12.5px;color:var(--gold);font-weight:600;line-height:1.3}

.th-cms.fit{margin:10px -8px -4px;padding:0;gap:0;align-items:start;align-content:space-evenly;overflow:hidden}
.th .th-cms.fit .f{zoom:var(--z)}.th .th-cms.fit b{font-size:var(--f);margin-top:5px}.th .th-cms.fit small{font-size:calc(var(--f) - .5px)}
.th-ap{display:flex;flex-direction:column}
.th-ap+.th-ap{margin-top:18px;padding-top:16px;border-top:1px solid rgba(28,20,16,.09)}
.th-ap h2{margin:0;display:flex;align-items:baseline;gap:7px;font-size:24px;font-weight:800;letter-spacing:-.03em;line-height:1.1}
.th-ap h2 span{font-size:15px;font-weight:600;letter-spacing:0;color:var(--soft)}
.th-rows{list-style:none;margin:6px 0 0;padding:0}
.th-row{display:flex;align-items:center;gap:11px;padding:8px 0;min-height:60px}
.th-row .w{flex:1;min-width:0}
.th-row b{display:block;font-size:15.5px;font-weight:800;letter-spacing:-.01em;line-height:1.2;overflow-wrap:anywhere}
.th-row .w span{display:block;font-size:13.5px;color:var(--soft);line-height:1.3;overflow-wrap:anywhere}
.th-act{display:flex;gap:6px;flex:none}
.th .th-first{flex:1;padding:0;overflow:hidden}
.th-first img{flex:1;min-height:220px;width:100%;object-fit:cover}
.th-first div{padding:22px 24px 24px;display:flex;flex-direction:column;gap:6px}
.th-first b{font-size:24px;font-weight:800;letter-spacing:-.03em;line-height:1.15}
.th-first p{margin:0 0 14px;font-size:15.5px;line-height:1.45;color:var(--soft)}
.th-none{font-size:14.5px;line-height:1.5;color:var(--soft);margin:8px 0 0}
.th-role{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;text-decoration:none;color:var(--ink)}
.th-role b{display:block;font-size:15.5px;font-weight:800;letter-spacing:-.01em;line-height:1.25;overflow-wrap:anywhere}
.th-role span.t{display:block;font-size:13.5px;color:var(--soft);line-height:1.3}
.th-role .n{flex:none;font-size:14px;color:var(--soft);white-space:nowrap}
.th-role .n b{display:inline;font-size:24px;color:#1B3828;letter-spacing:-.03em;margin-inline-end:6px;font-variant-numeric:tabular-nums}
.th-bone{border-radius:14px;background:#F0EADB;animation:th-pulse 1.4s ease-in-out infinite;display:block}
@keyframes th-pulse{50%{opacity:.5}}

@media (min-width:900px){
  .th-tree{flex-direction:row;gap:0;flex:1;min-height:0;align-items:stretch}
  .th-boss{flex:0 0 auto;min-width:190px;max-width:270px}
  .th-adm{flex:0 1 auto;min-width:200px;max-width:330px}
  .th-rest{flex:1 1 0}
  .th-tier{position:relative}
  .th-lines{display:block;position:relative;flex:0 0 52px;margin:27px 4px 0 12px}
  /* One person at the top: the line starts at their picture, which sits on the middle. */
  .th-p.one{transform:translateY(29px)}
  .th-boss.solo+.th-lines{margin-inline-start:-22px;flex-basis:74px}
  .th-lines svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
}
@media (min-width:1100px){
  .th{height:calc(100dvh - var(--gv-mtop));min-height:600px}
  .th-grid{flex:1;min-height:0;grid-template-columns:minmax(0,1fr) minmax(370px,430px)}
  .th-sec{flex:1.06 1 0;min-height:0}
  .th-ch{flex:1 1 0;min-height:0}
  .th-cms{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;align-content:space-evenly;padding-bottom:4px}
  .th-apps{flex:1 1 0;min-height:0}
  .th-scroll{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;margin:0 -4px;padding:0 4px}
  .th-roles{flex:0 1 auto;max-height:42%;min-height:0}
  .th-roles:first-child{flex:1;max-height:none}
  .th-apps.calm{flex:0 0 auto}.th-apps.calm+.th-roles{flex:1;max-height:none}
  /* Both kinds always show; "See all" has the rest. */
  .th-apps.both .th-ap:first-child .th-row:nth-child(n+5),.th-apps.both .th-ap+.th-ap .th-row:nth-child(n+4){display:none}
  .th-tree{overflow-y:auto;scrollbar-width:none;padding:2px 0 4px}
}
@media (min-width:1100px) and (max-height:839px){
  .th-top h1{font-size:30px}.th-card{padding:14px 18px}.th-tree{margin-top:8px}.th-list{gap:7px 16px}.th-cms{margin-top:8px;gap:9px 4px}.th-row{padding:5px 0;min-height:52px}.th-role{padding:6px 0}.th-ap+.th-ap{margin-top:10px;padding-top:12px}
}
@media (min-width:1100px) and (max-height:839px){
  .th-apps.both .th-ap:first-child .th-row:nth-child(n+4),.th-apps.both .th-ap+.th-ap .th-row:nth-child(n+3){display:none}
}
@media (min-width:1100px) and (min-height:1000px){
  .th-apps.both .th-ap:first-child .th-row:nth-child(n+5){display:flex}.th-apps.both .th-ap:first-child .th-row:nth-child(n+7){display:none}
}
@media (min-width:1100px) and (max-width:1380px){
  .th-grid{grid-template-columns:minmax(0,1fr) 370px}
  .th-boss{min-width:150px;max-width:180px}.th-adm{min-width:170px;max-width:240px}
  .th-lines{flex-basis:34px;margin-inline:8px 2px}.th-boss.solo+.th-lines{flex-basis:46px;margin-inline-start:-14px}
  .th-tree .th-p{gap:9px}.th-tree .th-p:not(.one) b{font-size:15px}.th-tree .th-p:not(.one) span.t{font-size:13px}
  .th-tree .th-p:not(.one)>*:first-child{zoom:.8}.th-p.one{zoom:.86}
  .th-cms:not(.few){grid-template-columns:repeat(auto-fill,minmax(88px,1fr));margin-inline:-8px}.th-cms:not(.few) .f{zoom:.86}
}
@media (min-width:1600px) and (min-height:940px){
  .th-cms:not(.few){grid-template-columns:repeat(auto-fill,minmax(146px,1fr))}.th-cms:not(.few) .f{zoom:1.3}.th-cm b{font-size:15.5px}.th-cm small{font-size:14px}
}
/* A laptop: the one person at the top sits in a row like everybody else, or the card cut
   off their face and hid their name (30 Dec 2026). */
@media (min-width:1100px) and (max-height:960px){
  .th-boss .th-p.one{flex-direction:row;text-align:start;gap:10px;zoom:1;transform:none}
  .th-boss .th-p.one>*:first-child{zoom:.52}.th-boss .th-ring{margin:8px}
  .th-boss .th-p.one b{font-size:16px}.th-boss .th-p.one span.t{font-size:13.5px}
  .th-boss.solo+.th-lines{margin-inline:8px 2px;flex-basis:34px}
}
@media (max-width:1099px){.th{padding:14px}}
/* On a phone the people waiting come first. */
@media (max-width:899px){.th-col{display:contents}.th-apps{order:-1}}
@media (max-width:699px){.th-ap .th-row:nth-child(n+5){display:none}.th-ch>.th-h{flex-direction:column;align-items:stretch}.th-ch>.th-h>span{justify-content:space-between!important}.th-top h1{font-size:30px}.th-top>div{width:100%;display:grid!important;grid-template-columns:1fr 1fr}.th-card{padding:18px}.th-row{flex-wrap:wrap}.th-row .w{flex-basis:calc(100% - 60px)}.th-act{width:100%}.th-act>*{flex:1}}
@media (prefers-reduced-motion:reduce){.th *{animation:none!important;transition:none!important}}
`;

const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const dayShort = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** What a person does: their title, else the pages they were given, in words. */
function jobOf(m: Member, tier: 0 | 1 | 2): string {
  if (m.public_title?.trim()) return m.public_title.trim();
  if (m.role === 'owner') return 'Owner';
  if (tier === 0) return 'Opens everything';
  if (tier === 1) return 'Every page, money to read';
  const pages = ORGANIZER_SECTIONS.filter(s => m.permissions?.[s.key] === true).map(s => s.label);
  return pages.length === 0 ? 'No pages yet' : pages.length <= 2 ? pages.join(' and ') : `${pages[0]}, ${pages[1]} and ${pages.length - 2} more`;
}

/** Soft lines from one column of people to the next. Heights are shares of the column. */
function Lines({ from, to }: { from: number[]; to: number[] }) {
  const d: string[] = [];
  if (from.length <= 1) to.forEach(y => d.push(`M0 ${from[0] ?? 50}C50 ${from[0] ?? 50} 50 ${y} 100 ${y}`));
  else {
    // Several people on both sides: they meet in the middle, since access is a level, not a boss.
    from.forEach(y => d.push(`M0 ${y}C30 ${y} 25 50 50 50`));
    to.forEach(y => d.push(`M50 50C75 50 70 ${y} 100 ${y}`));
  }
  return (
    <div className="th-lines" aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d={d.join('')} fill="none" stroke="#DCC88C" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
      </svg>
    </div>
  );
}
const rowsAt = (rows: number) => Array.from({ length: rows }, (_, i) => ((i + 0.5) / rows) * 100);

function Person({ m, tier, size, one = false }: { m: Member; tier: 0 | 1 | 2; size: number; one?: boolean }) {
  const name = m.profiles?.display_name ?? 'Someone on your team';
  const face = <PersonFace url={m.profiles?.avatar_url ?? null} name={name} size={size} />;
  return (
    <div className={`th-p${one ? ' one' : ''}`}>
      <ProfileLink userId={m.user_id} name={name}>{one ? <span className="th-ring">{face}</span> : face}</ProfileLink>
      <div className="min-w-0"><b>{name}</b><span className="t">{jobOf(m, tier)}</span></div>
    </div>
  );
}

function Tier({ title, people, tier, cols, size, add }: { title: string; people: Member[]; tier: 0 | 1 | 2; cols: number; size: number; add?: ReactNode }) {
  const rows = Math.max(1, Math.ceil((people.length + (add ? 1 : 0)) / cols));
  return (
    <div className={`th-tier ${tier === 0 ? `th-boss${people.length === 1 ? ' solo' : ''}` : tier === 1 ? 'th-adm' : 'th-rest'}`}>
      <h3>{title}</h3>
      {/* Every row the same height, so the lines meet the faces. */}
      <div className="th-list" style={{ gridTemplateColumns: `repeat(${cols},minmax(0,1fr))`, gridTemplateRows: `repeat(${rows},minmax(0,1fr))` }}>
        {people.map(m => <Person key={m.id} m={m} tier={tier} size={size} one={tier === 0 && people.length === 1} />)}
        {add}
      </div>
    </div>
  );
}

function Secretariat({ slug, members, canInvite }: { slug: string; members: Member[] | null; canInvite: boolean }) {
  const tiers = useMemo(() => {
    const t: [Member[], Member[], Member[]] = [[], [], []];
    for (const m of members ?? []) {
      const b = m.role === 'owner' ? 'super_admin' : detectBundle(m.permissions ?? undefined);
      t[b === 'super_admin' ? 0 : b === 'admin' ? 1 : 2].push(m);
    }
    t[0].sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner'));
    return t;
  }, [members]);
  const [top, admins, rest] = tiers;
  const invite = `/manage/${slug}/team?tab=members&invite=1`;
  const addAdmin = canInvite && admins.length === 0
    ? <Link href={invite} className="th-add"><span className="th-dash"><Plus size={20} strokeWidth={2.4} aria-hidden /></span>Add an admin</Link> : undefined;
  const addMember = canInvite && rest.length === 0
    ? <Link href={invite} className="th-add"><span className="th-dash"><Plus size={20} strokeWidth={2.4} aria-hidden /></span>Add someone for one job</Link> : undefined;
  const aCols = admins.length > 5 ? 2 : 1, rCols = rest.length > 10 ? 3 : rest.length > 5 ? 2 : 1;
  const at = (n: number, cols: number) => rowsAt(Math.max(1, Math.ceil(n / cols)));
  const showAdm = admins.length > 0 || !!addAdmin, showRest = rest.length > 0 || !!addMember;
  // A small team leaves the room to the chairs.
  const depth = Math.max(top.length > 1 ? top.length : 2, Math.ceil(admins.length / aCols), Math.ceil(rest.length / rCols));
  const topAt = at(top.length, 1), admAt = at(admins.length || 1, aCols), restAt = at(rest.length || 1, rCols);
  return (
    <section className="th-card th-sec" style={{ flexGrow: depth <= 2 ? 0.62 : depth === 3 ? 0.84 : undefined }}>
      <div className="th-h"><h2>Secretariat</h2><Link href={`/manage/${slug}/team?tab=members`} className="th-link">Edit</Link></div>
      {!members ? <span className="th-bone" style={{ flex: 1, minHeight: 220, marginTop: 14 }} /> : (
        <div className="th-tree">
          <Tier title={top.length > 1 ? 'Super admins' : 'Super admin'} people={top} tier={0} cols={1} size={top.length === 1 ? 112 : top.length > 3 ? 44 : 60} />
          {showAdm && <Lines from={topAt} to={admAt} />}
          {showAdm && <Tier title="Admins" people={admins} tier={1} cols={aCols} size={admins.length > 4 ? 46 : 60} add={addAdmin} />}
          {showRest && <Lines from={showAdm ? admAt : topAt} to={restAt} />}
          {showRest && <Tier title="Members" people={rest} tier={2} cols={rCols} size={rest.length > 5 ? 42 : 48} add={addMember} />}
        </div>
      )}
    </section>
  );
}

function Chairs({ slug, committees, invited, canFind, onAdd }: { slug: string; committees: CommitteeRow[] | null; invited: Record<string, number>; canFind: boolean; onAdd?: (c: CommitteeRow) => void }) {
  const list = [...(committees ?? [])].sort((a, b) => shortOf(a.name, a.abbreviation).localeCompare(shortOf(b.name, b.abbreviation)));
  const n = new Set(list.flatMap(c => (c.display_chairs ?? []).map(d => d.user_id || d.name))).size;
  // A committee with people is the widest picture: the emblem and up to three faces beside it.
  const { ref, fit } = useFitGrid(list.map(c => shortOf(c.name, c.abbreviation) + ((c.display_chairs?.length ?? 0) > 3 || invited[c.id] ? ' 4 chairs' : '')), list.some(c => (c.display_chairs?.length ?? 0) > 1) ? 3 : 2.1, 72);
  const without = list.filter(c => !c.display_chairs?.length && !invited[c.id]).length;
  return (
    <section className="th-card th-ch">
      <div className="th-h">
        <h2>{!committees ? 'Chairs' : n === 0 ? 'No Chairs Yet' : plural(n, 'Chair')}</h2>
        {list.length > 0 && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {without > 0 && <span className="th-warn">{without === 1 ? '1 committee has no chair' : `${without} committees have no chair`}</span>}
            {canFind && <CrispButton size={36} tone={without > 0 ? 'forest' : 'line'} href={`/manage/${slug}/team?tab=jobs&open=find`}>Find chairs</CrispButton>}
          </span>
        )}
      </div>
      {!committees ? <span className="th-bone" style={{ flex: 1, minHeight: 180, marginTop: 14 }} />
        : list.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: '20px 0' }}>
            <b style={{ fontSize: 19, letterSpacing: '-.015em' }}>Add a committee first</b>
            <CrispButton size={42} tone="forest" href={`/manage/${slug}/committees`}>Open committees</CrispButton>
          </div>
        ) : (
          <div ref={ref} className={`th-cms${fit ? ' fit' : list.length <= 8 ? ' few' : ''}`}
            style={fit ? { gridTemplateColumns: `repeat(${fit.cols},minmax(0,1fr))`, '--z': fit.size / 36, '--f': `${fit.font}px` } as CSSProperties : undefined}>
            {list.map(c => {
              const dais = c.display_chairs ?? [];
              const wait = invited[c.id] ?? 0;
              const face = (
                <>
                  <span className={`f${dais.length > 2 ? ' three' : ''}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="e" src={committeeEmblemSrc(c.logo_url, c.name, c.abbreviation)} alt="" />
                    {dais.slice(0, 3).map((d, i) => <span key={i} className="a"><PersonFace url={d.avatar_url} name={d.name} size={34} /></span>)}
                    {dais.length === 0 && <span className="th-dash"><Plus size={16} strokeWidth={2.4} aria-hidden /></span>}
                  </span>
                  <b>{shortOf(c.name, c.abbreviation)}</b>
                  {(dais.length > 3 || wait > 0) && <small>{dais.length > 3 ? `${dais.length} chairs` : `${wait} invited`}</small>}
                </>
              );
              // No chair yet: the plus opens the box here instead of sending them to another page.
              return dais.length === 0 && onAdd ? (
                <button key={c.id} type="button" className="th-cm" style={{ border: 0, padding: 0, background: 'none', font: 'inherit', cursor: 'pointer' }} onClick={() => onAdd(c)} aria-label={`Add a chair to ${c.name}`}>{face}</button>
              ) : (
                <Link key={c.id} href={`/manage/${slug}/committees`} className="th-cm" aria-label={`${c.name}: ${dais.length ? dais.map(d => d.name).join(', ') : 'no chair yet'}`}>{face}</Link>
              );
            })}
          </div>
        )}
    </section>
  );
}

/** One kind of application: the kind big, "applications" small (his words). */
function Applied({ slug, kind, people, committeeName, canAccept, onAccept, onReject }: {
  slug: string; kind: 'Chair' | 'Staff'; people: TeamApplicant[]; committeeName: (id: string) => string | null; canAccept: boolean;
  onAccept: (a: TeamApplicant) => void; onReject: (id: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const wants = (a: TeamApplicant) => {
    const id = preselectCommittee(a);
    const committee = id ? committeeName(id) : null;
    if (a.role === 'chair') return committee ?? 'Any committee';
    return firstPickTitle(a) ?? (a.role === 'secretariat' ? 'Secretariat' : 'Staff');
  };
  return (
    <div className="th-ap">
      <div className="th-h">
        <h2>{kind}<span>{people.length === 1 ? 'application' : 'applications'}</span></h2>
        <Link href={`/manage/${slug}/team?tab=applications`} className="th-link">{people.length > 1 ? `See all ${people.length}` : 'Open'}</Link>
      </div>
      <ul className="th-rows">
        {people.slice(0, 8).map(a => {
          const name = a.name ?? 'Someone new';
          const ask = asking === a.application_id;
          return (
            <li key={a.application_id} className="th-row">
              <ProfileLink userId={a.user_id} name={name}><PersonFace url={a.avatar_url} name={name} size={44} /></ProfileLink>
              <div className="w"><b>{ask ? `Reject ${name}?` : name}</b><span>{ask ? 'They get an email' : wants(a)}</span></div>
              <div className="th-act">
                {ask ? (
                  <>
                    <CrispButton size={36} tone="line" disabled={busy} onClick={() => setAsking(null)}>Cancel</CrispButton>
                    <CrispButton size={36} tone="forest" disabled={busy} onClick={async () => { setBusy(true); await onReject(a.application_id); setBusy(false); setAsking(null); }}>Reject</CrispButton>
                  </>
                ) : (
                  <>
                    <CrispButton size={36} tone="line" onClick={() => setAsking(a.application_id)}>Reject</CrispButton>
                    {(canAccept || a.role === 'chair') && <CrispButton size={36} tone="forest" onClick={() => onAccept(a)}>Accept</CrispButton>}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function TeamHome({ conference }: { conference: Conference }) {
  const { id, slug } = conference;
  // The same access as the Applications page and the Job Board: without it, neither is read or shown.
  const { canOpen } = useManage();
  const canApps = canOpen('applications'), canJobs = canOpen('job_board');
  const [data, setData] = useState<Loaded | null>(null);
  const [listings, setListings] = useState<OrgListing[] | null>(null);
  const [rolesFailed, setRolesFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [addChairTo, setAddChairTo] = useState<CommitteeRow | null>(null);
  const { draftNotices, pushDraftNotice, dismissDraftNotice } = useDraftNotices();

  useEffect(() => {
    let off = false;
    void (async () => {
      const db = await getFreshAuthedClient();
      if (!db || off) return;
      const [m, c, i, r] = await Promise.all([
        db.from('conference_organizers').select('id, role, user_id, permissions, public_title, profiles(display_name, avatar_url)')
          .eq('conference_id', id).order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
        db.from('conference_committees').select('id, name, abbreviation, logo_url, display_chairs').eq('conference_id', id).order('name', { ascending: true }),
        db.from('conference_chair_invites').select('committee_id').eq('conference_id', id).eq('status', 'pending'),
        db.from('application_role_configs').select('role, payment_timing, custom_questions').eq('conference_id', id).in('role', ['chair', 'secretariat', 'staff']),
      ]);
      if (off) return;
      const invited: Record<string, number> = {};
      for (const row of (i.data ?? []) as { committee_id: string }[]) invited[row.committee_id] = (invited[row.committee_id] ?? 0) + 1;
      const failed = !!(m.error || c.error || i.error);
      // A failed read keeps what is on screen, and says so when there is nothing yet.
      setData(prev => (failed && prev ? prev : {
        members: (m.data ?? []) as unknown as Member[], committees: (c.data ?? []) as unknown as CommitteeRow[], invited,
        roles: (r.data ?? []) as unknown as TeamRoleConfig[], failed,
      }));
    })();
    if (canJobs) void readPanel(id).then(p => { if (off) return; setRolesFailed(!p.ok); if (p.ok) setListings(p.listings.filter(l => l.shown === 'live')); });
    return () => { off = true; };
  }, [id, tick, canJobs]);

  const reload = useCallback(() => setTick(t => t + 1), []);
  const team = useTeamDecisions({ enabled: canApps, conferenceId: id, roleConfigs: data?.roles ?? [], pushDraftNotice, onChanged: reload });
  const waiting = useMemo(() => (team.applicants ?? []).filter(a => a.status === 'submitted'), [team.applicants]);
  const chairs = waiting.filter(a => a.role === 'chair'), staff = waiting.filter(a => a.role !== 'chair');
  const names = useMemo(() => new Map(team.committees.map(c => [c.id, shortOf(c.name, c.abbreviation)] as const)), [team.committees]);
  const group = { slug, canAccept: team.canAccept, committeeName: (cid: string) => names.get(cid) ?? null, onReject: team.rejectById, onAccept: (a: TeamApplicant) => team.openFor(a.application_id, a.role === 'chair' ? 'seat' : 'access') };

  // Chairs for several committees are one line, like one job with several places.
  const roles = useMemo(() => {
    const live = listings ?? [];
    const chair = live.filter(l => l.role === 'chair');
    const other = live.filter(l => l.role !== 'chair').map(l => ({ key: l.id, title: l.title, line: l.closes_at ? `Closes ${dayShort(l.closes_at)}` : 'Open', n: l.applicants }));
    if (chair.length === 0) return other;
    const last = chair.map(l => l.closes_at).filter((d): d is string => !!d).sort()[0];
    return [{
      key: 'chairs', title: chair.length === 1 ? chair[0].title : 'Committee chairs',
      line: chair.length > 1 ? `${chair.length} committees` : last ? `Closes ${dayShort(last)}` : 'Open',
      n: chair.reduce((s, l) => s + l.applicants, 0),
    }, ...other];
  }, [listings]);
  const jobs = `/manage/${slug}/team?tab=jobs`;
  const nothing = !!team.applicants && team.applicants.length === 0 && !!listings && roles.length === 0;

  return (
    <div className="th">
      <style>{CSS}</style>
      <div className="th-top">
        <h1>Your Team</h1>
        <div style={{ display: 'flex', gap: 10 }}>
          <CrispButton tone="line" size={44} href={`/manage/${slug}/team?tab=members&invite=1`}><UserPlus size={18} aria-hidden />Invite someone</CrispButton>
          {canJobs && <CrispButton size={44} href={`${jobs}&open=post`}><Plus size={18} strokeWidth={2.4} aria-hidden />Post a role</CrispButton>}
        </div>
      </div>
      <DraftNoticeList notices={draftNotices} conferenceSlug={slug} onDismiss={dismissDraftNotice} />
      {data?.failed && <p className="th-none" role="alert" style={{ margin: '0 8px' }}>We could not load your whole team. <button type="button" className="th-link" onClick={reload}>Try again</button></p>}
      <div className="th-grid" style={canApps || canJobs ? undefined : { gridTemplateColumns: 'minmax(0,1fr)' }}>
        <div className="th-col">
          <Secretariat slug={slug} members={data?.members ?? null} canInvite={team.canAccept || canOpen('team')} />
          <Chairs slug={slug} committees={data?.committees ?? null} invited={data?.invited ?? {}} canFind={canJobs} onAdd={canOpen('committees') ? setAddChairTo : undefined} />
        </div>
        {(canApps || canJobs) && <div className="th-col">
          {nothing ? (
            <section className="th-card th-first">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/onboarding/hall-01.webp" alt="" />
              <div>
                <b>Find People for Your Team</b>
                <p>Post a role, and everyone who applies shows up here.</p>
                <CrispButton size={48} href={`${jobs}&open=post`} style={{ width: '100%' }}>Post your first role</CrispButton>
              </div>
            </section>
          ) : <>
          {canApps && <section className={`th-card th-apps${team.applicants && waiting.length === 0 ? ' calm' : ''}${chairs.length > 0 && staff.length > 0 ? ' both' : ''}`}>
            <div className="th-scroll">
              {!team.applicants ? <><span className="th-bone" style={{ width: 190, height: 24 }} />{[0, 1, 2, 3].map(i => <span key={i} className="th-bone" style={{ height: 44, marginTop: 14 }} />)}</>
                : waiting.length === 0 ? (
                  <>
                    <div className="th-h"><h2>Applications</h2><Link href={`/manage/${slug}/team?tab=applications`} className="th-link">Open</Link></div>
                    <p className="th-none">Nobody is waiting for an answer.</p>
                  </>
                ) : (
                  <>
                    {chairs.length > 0 && <Applied kind="Chair" people={chairs} {...group} />}
                    {staff.length > 0 && <Applied kind="Staff" people={staff} {...group} />}
                  </>
                )}
            </div>
          </section>}
          {canJobs && <section className="th-card th-roles">
            <div className="th-h"><h2>{listings && roles.length === 0 ? 'No Open Roles' : roles.length > 0 ? plural(roles.length, 'Open Role') : 'Open Roles'}</h2><Link href={jobs} className="th-link">{roles.length > 0 ? 'Edit' : 'Job Board'}</Link></div>
            {!listings && rolesFailed ? <p className="th-none" role="alert">Could not load your roles. <button type="button" className="th-link" onClick={reload}>Try again</button></p>
              : !listings ? <span className="th-bone" style={{ height: 90, marginTop: 12 }} /> : roles.length > 0 && (
              <div className="th-scroll" style={{ marginTop: 6 }}>
                {roles.map(r => (
                  <Link key={r.key} href={jobs} className="th-role">
                    <span className="min-w-0"><b>{r.title}</b><span className="t">{r.line}</span></span>
                    <span className="n"><b>{r.n}</b>applied</span>
                  </Link>
                ))}
              </div>
            )}
          </section>}
          </>}
        </div>}
      </div>
      {team.popup}
      {addChairTo && (
        <AddChairPopup conferenceId={id} committee={addChairTo} pushDraftNotice={pushDraftNotice} onDone={reload} onClose={() => setAddChairTo(null)} />
      )}
    </div>
  );
}
