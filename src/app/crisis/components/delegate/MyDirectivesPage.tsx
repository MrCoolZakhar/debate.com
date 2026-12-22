'use client';
// Gavelling Crisis: the delegate's page of ALL their directives (owner, 1 Nov 2026: "my directives should bring them to the page of all
// directives"). Newest first, every status, filter chips on top (Waiting, Answered, Changes asked for, Withdrawn, All). A card opens the same
// directive pop-up as on the home page, where the author can write a clarification, edit or withdraw it while nobody has answered it.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { crisisError, forgetSharedReads, listCabinetDirectives, listDirectives, loadWorld, type CrisisRef } from '@/lib/crisis/api';
import { notifyErr } from '@/lib/appNotify';
import { useCrisisLive } from '@/lib/crisis/live';
import type { Directive, DirectiveNote, DirectiveStatus } from '@/lib/crisis/types';
import { Card, CK, Skeleton } from '../../crisisKit';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import DirectiveDialog from './DirectiveDialog';
import DirectiveDeepLink from '../notifications/DirectiveDeepLink';
import { DirectiveCard, type PersonRef } from './MyDirectives';
import DraftCard from './DraftCard';
import { splitAttached } from '../directives/attachedImage';
import { openAsNewDraft, requestOpenDraft, useSavedDrafts } from './draftStore';
import { isCoauthorOf, listAllNotes, listCoauthors } from './delegateData';
import { usePastCharacters } from './PastCharacters';
import type { WorldCharacter } from './DirectiveForm';

type FilterKey = 'waiting' | 'answered' | 'changes' | 'withdrawn' | 'drafts' | 'all';

const GROUP: Record<DirectiveStatus, Exclude<FilterKey, 'all' | 'drafts'>> = {
  awaiting_coauthors: 'waiting',
  awaiting_chair: 'waiting',
  queued: 'waiting',
  claimed: 'waiting',
  changes_requested: 'changes',
  clarify: 'changes',
  answered: 'answered',
  rejected: 'answered',
  withdrawn: 'withdrawn',
};

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'waiting', label: 'Waiting' },
  { key: 'answered', label: 'Answered' },
  { key: 'changes', label: 'Changes asked for' },
  { key: 'withdrawn', label: 'Withdrawn' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'all', label: 'All' },
];

export default function MyDirectivesPage() {
  const { ref, memberId, characterId, cabinetId, core } = useCrisis();
  const router = useRouter();
  const { drafts, remove: removeDraft } = useSavedDrafts(ref.id, memberId);
  const liveMember = core.members.find((m) => m.id === memberId) ?? null;
  const myCharacterId = liveMember ? liveMember.character_id : characterId;
  const me = useMemo(() => core.characters.find((c) => c.id === myCharacterId) ?? null, [core.characters, myCharacterId]);
  const myCabinetId = liveMember ? liveMember.cabinet_id : cabinetId;
  const past = usePastCharacters(ref, myCharacterId);

  const [directives, setDirectives] = useState<Directive[] | null>(null);
  const [notes, setNotes] = useState<DirectiveNote[]>([]);
  const [coauthors, setCoauthors] = useState<Array<{ directive_id: string; character_id: string }>>([]);
  const [world, setWorld] = useState<WorldCharacter[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  // My Directives, or every cabinet directive of my cabinet (owner, 4 Dec 2026), approved or not.
  const [view, setView] = useState<'mine' | 'cabinet'>('mine');
  const [cabinetDirs, setCabinetDirs] = useState<Directive[] | null>(null);
  const seq = useRef(0);

  const read = useCallback(async (r: CrisisRef) => {
    const mine = ++seq.current;
    try {
      const [d, n, c, w, cd] = await Promise.all([listDirectives(r), listAllNotes(r), listCoauthors(r), loadWorld(r), listCabinetDirectives(r).catch(() => null)]);
      if (mine !== seq.current) return;
      setDirectives(d); setNotes(n); setCoauthors(c); setWorld(w); setLoadError(null);
      if (cd) setCabinetDirs(cd);
    } catch (e) {
      if (mine === seq.current) setLoadError(crisisError(e, 'Could not refresh this page.'));
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => { void read(ref); }, 0);
    return () => window.clearTimeout(t);
  }, [ref, read]);

  // Moved to another character or cabinet: what may be seen changed with it.
  const seat = `${myCharacterId ?? ''}|${myCabinetId ?? ''}`;
  const seatRead = useRef(seat);
  useEffect(() => {
    if (seatRead.current === seat) return undefined;
    const t = window.setTimeout(() => {
      seatRead.current = seat;
      forgetSharedReads(ref.id);
      setCabinetDirs(myCabinetId ? null : []);
      void read(ref);
    }, 0);
    return () => window.clearTimeout(t);
  }, [seat, myCabinetId, ref, read]);

  useCrisisLive(ref.id, ['crisis_directives', 'crisis_directive_notes', 'crisis_directive_coauthors', 'crisis_characters', 'crisis_members'], (changed) => {
    if (changed?.has('crisis_directive_coauthors')) forgetSharedReads(ref.id);
    void read(ref);
  });

  const cabinetColor = useMemo(() => Object.fromEntries(core.cabinets.map((c) => [c.id, c.color])) as Record<string, string>, [core.cabinets]);
  const everyone = useMemo<WorldCharacter[]>(() => {
    const byId = new Map<string, WorldCharacter>();
    for (const c of world) byId.set(c.id, c);
    for (const c of core.characters) byId.set(c.id, c);
    return [...byId.values()];
  }, [world, core.characters]);
  const personOf = useCallback((id: string | null): PersonRef => {
    const c = id ? everyone.find((x) => x.id === id) : undefined;
    if (c) return { name: c.name, picture_url: c.picture_url ?? null, color: (c.cabinet_id && cabinetColor[c.cabinet_id]) || CK.red };
    const was = id ? past.find((x) => x.character_id === id) : undefined;
    if (was) return { name: was.name, picture_url: was.picture_url, color: was.color ?? CK.red };
    if (!id && me) return { name: me.name, picture_url: me.picture_url, color: (me.cabinet_id && cabinetColor[me.cabinet_id]) || CK.red };
    return { name: '?', picture_url: null, color: CK.red };
  }, [everyone, past, cabinetColor, me]);
  const memberName = useCallback((id: string | null) => (id ? core.members.find((m) => m.id === id)?.display_name ?? null : null), [core.members]);

  const all = useMemo(() => [...(directives ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [directives]);
  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { waiting: 0, answered: 0, changes: 0, withdrawn: 0, drafts: drafts.length, all: all.length + drafts.length };
    for (const d of all) c[GROUP[d.status]] += 1;
    return c;
  }, [all, drafts.length]);
  const shown = filter === 'all' ? all : filter === 'drafts' ? [] : all.filter((d) => GROUP[d.status] === filter);
  const shownDrafts = filter === 'all' || filter === 'drafts' ? drafts : [];
  // A draft opens in the Send a Directive form, which lives on the home page.
  const openDraft = (id: string) => { requestOpenDraft(ref.id, memberId, id); router.push(crisisBase(ref)); };
  // "Edit and send again" on a directive the chair rejected: its text becomes a new draft, opened in the form on the home page.
  const sendAgain = (d: Directive) => {
    const { text, image } = splitAttached(d.body);
    const kept = openAsNewDraft(ref.id, memberId, {
      kind: d.kind === 'joint' || d.kind === 'committee' ? d.kind : 'personal', title: d.title, body: text, image: image ?? null, themes: d.themes,
      coauthors: coauthors.filter((x) => x.directive_id === d.id).map((x) => x.character_id),
    });
    if (kept) router.push(crisisBase(ref)); else notifyErr('This browser could not copy the text. Open the directive from Home to send it again.');
  };
  const cabinetList = useMemo(() => [...(cabinetDirs ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [cabinetDirs]);
  const openOne = openId ? all.find((d) => d.id === openId) ?? cabinetList.find((d) => d.id === openId) ?? null : null;
  const openIsMine = !!openOne && all.some((d) => d.id === openOne.id);

  return (
    <div style={{ paddingTop: 4, fontFamily: CK.font }}>
      <DirectiveDeepLink onId={setOpenId} />
      {loadError && <p role="status" style={{ margin: '0 0 10px', fontSize: 13, color: CK.danger }}>{loadError}</p>}
      <div className="flex items-center flex-wrap" style={{ gap: '8px 16px', margin: '0 0 12px' }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: CK.ink }}>{view === 'mine' ? 'My Directives' : 'Cabinet Directives'}</h1>
        <div role="tablist" aria-label="Which directives" className="inline-flex" style={{ background: CK.well, borderRadius: 13, padding: 3, gap: 2 }}>
          {([['mine', 'My directives', all.length], ['cabinet', 'Cabinet directives', cabinetList.length]] as const).map(([key, label, n]) => {
            const on = view === key;
            return (
              <button key={key} type="button" role="tab" aria-selected={on} onClick={() => setView(key)}
                className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
                style={{ border: 0, gap: 6, padding: '6px 12px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: CK.font,
                  background: on ? CK.card : 'transparent', color: on ? CK.forest : CK.inkSoft, boxShadow: on ? CK.shadowSm : 'none' }}>
                {label}<b style={{ fontVariantNumeric: 'tabular-nums', color: on ? CK.red : CK.ink }}>{n}</b>
              </button>
            );
          })}
        </div>
      </div>
      {view === 'cabinet' ? (
        cabinetDirs === null ? (
          <div className="grid gap-3"><Skeleton h={112} r={20} /><Skeleton h={112} r={20} /></div>
        ) : cabinetList.length === 0 ? (
          <Card><p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>Your cabinet has not sent a cabinet directive yet.</p></Card>
        ) : (
          <div className="grid" style={{ gap: '0 16px', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))', alignItems: 'start' }}>
            {cabinetList.map((d) => <DirectiveCard key={d.id} d={d} author={personOf(d.author_character_id)} onOpen={() => setOpenId(d.id)} />)}
          </div>
        )
      ) : (<>
      <div className="flex flex-wrap" role="group" aria-label="Filter directives" style={{ gap: 4, marginBottom: 16 }}>
        {FILTERS.map((f) => {
          const on = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              aria-pressed={on}
              className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.97]"
              style={{
                gap: 6, height: 34, padding: '0 12px', borderRadius: 10, border: 0, cursor: 'pointer', fontFamily: CK.font, fontSize: 13.5, fontWeight: 700,
                background: on ? CK.well : 'transparent', color: on ? CK.red : CK.inkSoft,
              }}
            >
              {f.label}<b style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: on ? CK.red : CK.muted }}>{counts[f.key]}</b>
            </button>
          );
        })}
      </div>

      {directives === null ? (
        <div className="grid gap-3"><Skeleton h={112} r={20} /><Skeleton h={112} r={20} /></div>
      ) : shown.length === 0 && shownDrafts.length === 0 ? (
        <Card><p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>{all.length === 0 && drafts.length === 0 ? 'You have not sent a directive yet.' : filter === 'drafts' ? 'No saved drafts. Press Save as draft when you write a directive to keep it here.' : 'No directives here.'}</p></Card>
      ) : (
        <div className="grid" style={{ gap: '0 16px', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))', alignItems: 'start' }}>
          {shownDrafts.map((e) => (
            <div key={e.id} style={{ marginBottom: 12 }}><DraftCard entry={e} onOpen={() => openDraft(e.id)} onDelete={() => removeDraft(e.id)} /></div>
          ))}
          {shown.map((d) => <DirectiveCard key={d.id} d={d} author={personOf(d.author_character_id)} onOpen={() => setOpenId(d.id)} />)}
        </div>
      )}
      </>)}

      {openOne && (
        <DirectiveDialog
          key={openOne.id}
          cref={ref}
          d={openOne}
          notes={notes.filter((n) => n.directive_id === openOne.id)}
          withNames={coauthors.filter((c) => c.directive_id === openOne.id).map((c) => personOf(c.character_id).name).filter((n) => n !== '?')}
          myMemberId={memberId}
          author={personOf(openOne.author_character_id)}
          isAuthor={openIsMine && openOne.author_member_id === memberId}
          canReply={openIsMine && (openOne.author_member_id === memberId || (openOne.kind === 'committee' && isCoauthorOf(coauthors, openOne.id, myCharacterId)))}
          answeredBy={memberName(openOne.answered_by)}
          onChanged={() => { void read(ref); }}
          onClose={() => setOpenId(null)}
          onSendAgain={openIsMine ? () => sendAgain(openOne) : undefined}
        />
      )}
    </div>
  );
}
