'use client';
// Gavelling Crisis: "My Directives", newest first, as calm white cards (owner, 14 Dec 2026, round 2): a band across the top says where
// the directive stands (the outcome, or the status while there is no answer) and when; under it the author's portrait, "11: Title" (the
// cabinet's own number, a colon, the title; it wraps and is never cut) and the first lines of the reply (or of the directive). A CABINET
// directive is ringed in its cabinet's colour and carries the cabinet's emblem.
// A click opens the conversation, where the author can also edit or withdraw it in place while nobody has answered it.
// On the home page the ones that need more detail come first, then the drafts saved on this device, then changes asked for, waiting,
// answered (newest first) and the rest; the cabinet's other directives follow as read-only rows (crisis_cabinet_directives, read
// with the rest, 14 Dec 2026).

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Undo2, Pencil } from 'lucide-react';
import { LockedNotice, useCharacterLock } from './characterLock';
import { dirNumber, isChairSendBack, timeAgo } from '@/lib/crisis/format';
import type { Directive, DirectiveNote } from '@/lib/crisis/types';
import type { CrisisRef } from '@/lib/crisis/api';
import { Avatar, Btn, Card, CK, Skeleton } from '../../crisisKit';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { CabinetSeal, cabinetColorOf, cabinetRing, isCabinetDirective } from '../directives/cabinetStamp';
import DirectiveDialog from './DirectiveDialog';
import DraftCard from './DraftCard';
import { requestOpenDraft, useSavedDrafts } from './draftStore';
import DirectiveDeepLink from '../notifications/DirectiveDeepLink';
import { isCoauthorOf } from './delegateData';
import { KIND_WORD, kindIcon, verdictOf } from './directiveUi';
import { plainText } from '../directives/attachedImage';
import { HoverHint } from '@/components/HoverHint';

export interface PersonRef { name: string; picture_url: string | null; color: string }

const CARD_HEIGHT = 104; // skeleton height only

/** One directive as a calm white card: a band across the top says where it stands (status icon and word, and when), then the
 *  author's portrait with "number, title" and the first lines of the reply (or of the directive). A cabinet directive is ringed in its
 *  cabinet's colour and carries the cabinet's emblem at the foot (the emblem, never the name: owner, 14 Dec 2026). */
export function DirectiveCard({ d, author, onOpen }: { d: Directive; author: PersonRef; onOpen: () => void }) {
  const { core, memberId, characterId } = useCrisis();
  // One of my own, written as a character I no longer play: the card says who.
  const writtenAs = !!memberId && d.author_member_id === memberId && !!d.author_character_id && d.author_character_id !== characterId && author.name !== '?';
  const { color: tagColor, word: tagWord, icon: tagIcon } = verdictOf(d, 15);
  const sentBack = isChairSendBack(d);
  // A send-back's stored reply is only a notice; the card shows what the author wrote, and the chair's note is in the conversation.
  const reply = sentBack ? '' : d.reply?.trim() ?? '';
  const text = reply || plainText(d.body).trim();
  const ask = d.status === 'clarify';
  const cab = isCabinetDirective(d);
  const cabinet = cab && d.cabinet_id ? core.cabinets.find((c) => c.id === d.cabinet_id) ?? null : null;
  const ring = cab ? cabinetRing(cabinetColorOf(cabinet), 2, CK.shadow) : ask ? `${CK.shadow}, 0 0 0 2px rgba(47,95,143,0.4)` : CK.shadow;
  const when = d.answered_at ? `${sentBack ? 'Sent back' : 'Reply'} ${timeAgo(d.answered_at)}` : `Sent ${timeAgo(d.created_at)}`;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${cab ? 'Cabinet directive' : 'Directive'} ${dirNumber(d)}: ${d.title}. ${tagWord}${writtenAs ? `, written as ${author.name}` : ''}`}
      className="text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.99]"
      style={{ display: 'block', padding: 0, margin: '0 0 12px', cursor: 'pointer', fontFamily: CK.font, color: CK.ink, background: CK.card, borderRadius: 18, border: 0, overflow: 'hidden', boxShadow: ring }}
    >
      <span
        className="flex items-center justify-between"
        style={{ gap: 10, padding: '7px 14px', background: `color-mix(in srgb, ${tagColor} 13%, #fff)`, color: tagColor }}
      >
        <span className="inline-flex items-center" style={{ gap: 6, fontSize: 13, fontWeight: 800 }}>{tagIcon}{tagWord}</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: CK.inkSoft, whiteSpace: 'nowrap' }}>{when}</span>
      </span>
      <span className="flex" style={{ gap: 12, padding: '12px 14px 12px', alignItems: 'flex-start' }}>
        <Avatar name={author.name} src={author.picture_url} size={42} color={author.color} />
        <span className="flex flex-col min-w-0" style={{ flex: 1 }}>
          <b style={{ fontSize: 16, lineHeight: 1.3, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{dirNumber(d)}: {d.title}</b>
          <HoverHint text={text}><span className="line-clamp-2" style={{ marginTop: 3, fontSize: 13, lineHeight: 1.42, color: CK.inkSoft, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{text}</span></HoverHint>
          <span className="inline-flex items-center" style={{ gap: 6, marginTop: 7, fontSize: 12, fontWeight: 700, color: CK.muted }}>
            {cab ? <span role="img" aria-label={cabinet?.name ?? 'Cabinet'} style={{ lineHeight: 0 }}><CabinetSeal cabinet={cabinet} size={20} /></span> : kindIcon(d.kind, 14)}
            {KIND_WORD[d.kind]}{writtenAs ? `, as ${author.name}` : ''}
          </span>
        </span>
      </span>
    </button>
  );
}

/** Where a directive sits on the home page: more detail needed first, then changes asked for, waiting, answered, the rest. */
function priorityOf(d: Directive): number {
  if (d.status === 'clarify') return 0;
  if (d.status === 'changes_requested') return 1;
  if (d.status === 'awaiting_chair' || d.status === 'queued' || d.status === 'claimed') return 2;
  if (d.status === 'answered') return 3;
  return 4;
}
const sortStamp = (d: Directive) => (d.status === 'answered' ? d.answered_at ?? d.created_at : d.created_at);

export default function MyDirectives({
  cref, directives, cabinetDirectives, notes, coauthors, personOf, memberName, myMemberId, onChanged, onSendAgain, onEditReturned, onOpenDraft,
}: {
  cref: CrisisRef;
  directives: Directive[] | null;
  /** Every directive of this delegate's cabinet (read once with the rest); listed read-only beneath their own. */
  cabinetDirectives?: Directive[] | null;
  notes: DirectiveNote[];
  coauthors: Array<{ directive_id: string; character_id: string }>;
  personOf: (characterId: string | null) => PersonRef;
  memberName: (memberId: string | null) => string | null;
  myMemberId: string | null;
  onChanged: () => void;
  /** Copy a directive its chair sent back into the Send a Directive form. */
  onSendAgain?: (d: Directive) => void;
  /** Open a directive the chair asked changes for in the send form, in edit mode. */
  onEditReturned?: (d: Directive) => void;
  /** Open a saved draft in the Send a Directive form. */
  onOpenDraft?: (id: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const { drafts, remove: removeDraft } = useSavedDrafts(cref.id, myMemberId);
  const lock = useCharacterLock();
  const { core, characterId: ctxCharacterId } = useCrisis();
  const liveMember = core.members.find((m) => m.id === myMemberId) ?? null;
  const myCharacterId = liveMember ? liveMember.character_id : ctxCharacterId;
  // May this person write to the backroom about this directive: its author and, on a cabinet directive, its co-authors.
  const canReplyTo = (d: Directive): boolean => (!!myMemberId && d.author_member_id === myMemberId) || (d.kind === 'committee' && isCoauthorOf(coauthors, d.id, myCharacterId));
  // Cabinet directives are not shown here, except one the backroom needs more detail on that this person can answer (they must act
  // on it); the order is the priority above.
  const shown = useMemo(() => {
    const mine = (directives ?? []).filter((d) => !isCabinetDirective(d) || (d.status === 'clarify' && ((!!myMemberId && d.author_member_id === myMemberId) || isCoauthorOf(coauthors, d.id, myCharacterId))));
    return mine.sort((a, b) => priorityOf(a) - priorityOf(b) || sortStamp(b).localeCompare(sortStamp(a)));
  }, [directives, coauthors, myCharacterId, myMemberId]);
  const clarify = shown.filter((d) => d.status === 'clarify');
  const rest = shown.filter((d) => d.status !== 'clarify');
  // The rest of the cabinet's directives, newest first, never one already listed above.
  const cabinetRows = useMemo(() => {
    const listed = new Set(shown.map((d) => d.id));
    return (cabinetDirectives ?? []).filter((d) => !listed.has(d.id)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [cabinetDirectives, shown]);
  const openDraft = (id: string) => (onOpenDraft ? onOpenDraft(id) : requestOpenDraft(cref.id, myMemberId, id));
  const returned = (directives ?? []).filter((d) => d.status === 'changes_requested' && d.author_member_id === myMemberId && !!myMemberId);
  const openOne = openId ? (directives ?? []).find((d) => d.id === openId) ?? (cabinetDirectives ?? []).find((d) => d.id === openId) ?? null : null;

  return (
    <section aria-labelledby="my-directives-title">
      <DirectiveDeepLink onId={setOpenId} />
      <div className="flex items-baseline justify-between flex-wrap" style={{ gap: '2px 12px', margin: '0 0 12px' }}>
        <h2 id="my-directives-title" style={{ margin: 0, fontSize: 17, fontWeight: 800, color: CK.ink }}>My Directives</h2>
        {directives !== null && directives.length > 0 && (
          <Link
            href={`${crisisBase(cref)}/directives`}
            className="inline-flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]"
            style={{ gap: 4, fontSize: 13.5, fontWeight: 800, color: CK.red, textDecoration: 'underline', borderRadius: 6 }}
          >
            See all ({directives.length})<ChevronRight size={15} strokeWidth={1.5} aria-hidden />
          </Link>
        )}
      </div>
      {returned.length > 0 && onEditReturned && (
        <div className="grid" style={{ gap: 12, marginBottom: 24 }}>
          {returned.map((d) => (
            <div key={d.id} role="alert" style={{ background: CK.redWash, borderRadius: 18, padding: '12px 14px', boxShadow: `${CK.shadow}, 0 0 0 2px rgba(142,36,36,0.55)` }}>
              <p className="flex items-center gap-2" style={{ margin: 0, fontSize: 14.5, fontWeight: 800, color: CK.red }}>
                <Undo2 size={18} strokeWidth={1.5} aria-hidden />Your chair asked for changes
              </p>
              <p style={{ margin: '6px 0 0', fontSize: 14, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{dirNumber(d)}: {d.title}</p>
              {d.reply?.trim() && (
                <p style={{ margin: '4px 0 0', fontSize: 13.5, lineHeight: 1.45, color: CK.inkSoft, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{d.reply.trim()}</p>
              )}
              <div style={{ marginTop: 10 }}>
                {lock ? <LockedNotice lock={lock} compact /> : <Btn tone="red" icon={<Pencil size={16} strokeWidth={1.5} />} onClick={() => onEditReturned(d)}>Edit and send again</Btn>}
              </div>
            </div>
          ))}
        </div>
      )}
      {directives === null ? (
        <div className="grid gap-3"><Skeleton h={CARD_HEIGHT} r={20} /><Skeleton h={CARD_HEIGHT} r={20} /></div>
      ) : shown.length === 0 && drafts.length === 0 && cabinetRows.length === 0 ? (
        <Card><p style={{ margin: 0, fontSize: 14, color: CK.inkSoft }}>{directives.length === 0 ? 'You have not sent a directive yet.' : 'Nothing here. Your cabinet directives are on the Directives page.'}</p></Card>
      ) : (
        <div className="grid" style={{ gap: 0 }}>
          {clarify.map((d) => <DirectiveCard key={d.id} d={d} author={personOf(d.author_character_id)} onOpen={() => setOpenId(d.id)} />)}
          {drafts.map((e) => (
            <div key={e.id} style={{ marginBottom: 12 }}><DraftCard entry={e} onOpen={() => openDraft(e.id)} onDelete={() => removeDraft(e.id)} /></div>
          ))}
          {rest.map((d) => <DirectiveCard key={d.id} d={d} author={personOf(d.author_character_id)} onOpen={() => setOpenId(d.id)} />)}
          {cabinetRows.map((d) => <DirectiveCard key={d.id} d={d} author={personOf(d.author_character_id)} onOpen={() => setOpenId(d.id)} />)}
        </div>
      )}
      {openOne && (
        <DirectiveDialog
          key={openOne.id}
          cref={cref}
          d={openOne}
          notes={notes.filter((n) => n.directive_id === openOne.id)}
          withNames={coauthors
            .filter((c) => c.directive_id === openOne.id)
            .map((c) => personOf(c.character_id).name)
            .filter((n) => n !== '?')}
          myMemberId={myMemberId}
          author={personOf(openOne.author_character_id)}
          isAuthor={openOne.author_member_id === myMemberId}
          canReply={canReplyTo(openOne)}
          answeredBy={memberName(openOne.answered_by)}
          onChanged={onChanged}
          onClose={() => setOpenId(null)}
          onSendAgain={onSendAgain ? () => { setOpenId(null); onSendAgain(openOne); } : undefined}
        />
      )}
    </section>
  );
}
