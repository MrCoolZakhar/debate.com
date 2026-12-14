'use client';
// Gavelling Crisis: "My Directives", newest first. The biggest line is "11: Title" (the cabinet's own
// number, a colon, the title; it wraps and is never cut). The author's portrait hangs over the top-left
// corner (as on the organiser Live Status card) with the kind as a small tag beneath it; the outcome (or
// the status while there is no answer) is a coloured tag that sticks out on the very top edge. Small
// beneath the title: when the reply came in, then the first lines of the reply (or of the directive).
// A CABINET directive is drawn differently (design B, owner 1 Nov 2026; directives/cabinetStamp.tsx): framed in its cabinet's colour, the
// seal and the number on its top border, the name a small label, the title big with the CABINET stamp inside the card beside it, and the
// author's portrait and name.
// A click opens the conversation, where the author can also edit or withdraw it in place while nobody has answered it.
// On the home page the ones that need more detail come first, then the drafts saved on this device, then changes asked for, waiting,
// answered (newest first) and the rest; the cabinet's other directives follow as read-only rows (crisis_cabinet_directives, read
// with the rest, 14 Dec 2026).

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Clock, Undo2, Pencil } from 'lucide-react';
import { dirNumber, isChairSendBack, timeAgo } from '@/lib/crisis/format';
import type { Directive, DirectiveNote } from '@/lib/crisis/types';
import type { CrisisRef } from '@/lib/crisis/api';
import { Avatar, Btn, Card, CK, Skeleton } from '../../crisisKit';
import { crisisBase, useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import { CARD_GAP_BELOW, CabinetCrest, CabinetFoot, CabinetName, SEAL_ROW, cabinetColorOf, cabinetRing, cabinetWash, crestIndent, isCabinetDirective } from '../directives/cabinetStamp';
import DirectiveDialog from './DirectiveDialog';
import DraftCard from './DraftCard';
import { requestOpenDraft, useSavedDrafts } from './draftStore';
import DirectiveDeepLink from '../notifications/DirectiveDeepLink';
import { isCoauthorOf } from './delegateData';
import { KIND_WORD, kindIcon, verdictOf } from './directiveUi';
import { plainText } from '../directives/attachedImage';

export interface PersonRef { name: string; picture_url: string | null; color: string }

const CARD_HEIGHT = 112; // minimum; a long title makes the card taller
const PORTRAIT = 48;
const OVERHANG = PORTRAIT / 3;

export function DirectiveCard({ d, author, onOpen }: { d: Directive; author: PersonRef; onOpen: () => void }) {
  const { core } = useCrisis();
  const { color: tagColor, word: tagWord, icon: tagIcon } = verdictOf(d, 13);
  const sentBack = isChairSendBack(d);
  // A send-back's stored reply is only a notice; the card shows what the author wrote, and the chair's note is in the conversation.
  const reply = sentBack ? '' : d.reply?.trim() ?? '';
  const text = reply || plainText(d.body).trim();
  const ask = d.status === 'clarify';
  if (isCabinetDirective(d)) {
    const cabinet = d.cabinet_id ? core.cabinets.find((c) => c.id === d.cabinet_id) ?? null : null;
    const color = cabinetColorOf(cabinet);
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Cabinet directive ${dirNumber(d)}: ${d.title}. ${tagWord}`}
        className="relative text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.99]"
        style={{
          display: 'block', minHeight: CARD_HEIGHT, padding: '20px 16px 10px', margin: `${SEAL_ROW / 2 + 2}px 3px ${CARD_GAP_BELOW}px`, width: 'calc(100% - 6px)', cursor: 'pointer', fontFamily: CK.font, color: CK.ink,
          background: cabinetWash(color), borderRadius: 20, border: 0, overflow: 'visible',
          boxShadow: ask ? cabinetRing(color, 3, `${CK.shadow}, 0 0 0 5px rgba(47,95,143,0.35)`) : cabinetRing(color, 3, CK.shadow),
        }}
      >
        <CabinetCrest cabinet={cabinet} sealSize={SEAL_ROW} left={16} stamp="row" />
        <span
          title={tagWord}
          className="inline-flex items-center"
          style={{
            position: 'absolute', zIndex: 2, top: -11, right: 14, gap: 5, height: 22, padding: '0 9px', borderRadius: 9,
            background: tagColor, color: '#FFF', fontSize: 11.5, fontWeight: 800, boxShadow: '0 2px 6px rgba(27,56,40,0.22)', whiteSpace: 'nowrap',
          }}
        >
          {tagIcon}{tagWord}
        </span>
        <CabinetName cabinet={cabinet} size={13} indent={crestIndent(SEAL_ROW)} />
        <b style={{ display: 'block', marginTop: 6, fontSize: 17, lineHeight: 1.28, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>{dirNumber(d)}: {d.title}</b>
        <span
          title={text}
          className="line-clamp-2"
          style={{ display: 'block', marginTop: 5, fontSize: 12.5, lineHeight: 1.4, color: CK.inkSoft, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
        >
          {text}
        </span>
        {/* When it was sent (no submitter on the card). */}
        <CabinetFoot marginTop={6}>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: CK.muted }}>
            {d.answered_at ? `${sentBack ? 'Sent back' : 'Reply'} ${timeAgo(d.answered_at)}` : `Sent ${timeAgo(d.created_at)}`}
          </span>
        </CabinetFoot>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Directive ${dirNumber(d)}: ${d.title}. ${tagWord}`}
      className="relative text-left w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] transition-transform active:scale-[0.99]"
      style={{
        minHeight: CARD_HEIGHT, display: 'flex', gap: 10, padding: 0, marginTop: OVERHANG + 2, cursor: 'pointer', fontFamily: CK.font, color: CK.ink,
        background: CK.card, borderRadius: 20, border: '1px solid rgba(27,56,40,0.14)', overflow: 'visible',
        boxShadow: ask ? `${CK.shadow}, 0 0 0 2px rgba(47,95,143,0.35)` : CK.shadow,
      }}
    >
      <span aria-hidden style={{ position: 'absolute', zIndex: 2, top: -OVERHANG, left: 14 }}>
        <Avatar name={author.name} src={author.picture_url} size={PORTRAIT} color={author.color} />
      </span>
      <span
        title={tagWord}
        className="inline-flex items-center"
        style={{
          position: 'absolute', zIndex: 2, top: -11, right: 14, gap: 5, height: 22, padding: '0 9px', borderRadius: 9,
          background: tagColor, color: '#FFF', fontSize: 11.5, fontWeight: 800, boxShadow: '0 2px 6px rgba(27,56,40,0.22)', whiteSpace: 'nowrap',
        }}
      >
        {tagIcon}{tagWord}
      </span>

      <span className="flex flex-col items-center" style={{ width: 76, flexShrink: 0, paddingTop: PORTRAIT - OVERHANG + 6 }}>
        <span className="inline-flex items-center justify-center text-center" style={{ gap: 4, flexWrap: 'wrap', fontSize: 10.5, lineHeight: 1.2, fontWeight: 700, color: CK.red }}>
          <span style={{ lineHeight: 0 }}>{kindIcon(d.kind, 12)}</span>{KIND_WORD[d.kind]}
        </span>
      </span>

      <span className="flex flex-col min-w-0" style={{ flex: 1, padding: '17px 14px 12px 0' }}>
        <b style={{ fontSize: 17, lineHeight: 1.28, fontWeight: 800, color: CK.ink, overflowWrap: 'anywhere' }}>
          {dirNumber(d)}: {d.title}
        </b>
        <span className="inline-flex items-center" style={{ gap: 4, marginTop: 3, fontSize: 12, fontWeight: 700, color: d.answered_at ? CK.red : CK.muted }}>
          <Clock size={12} strokeWidth={1.6} aria-hidden />
          {d.answered_at ? `${sentBack ? 'Sent back' : 'Reply'} ${timeAgo(d.answered_at)}` : `Sent ${timeAgo(d.created_at)}`}
        </span>
        <span
          title={text}
          className="line-clamp-2"
          style={{ marginTop: 3, fontSize: 12.5, lineHeight: 1.4, color: CK.inkSoft, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}
        >
          {text}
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
                <Btn tone="red" icon={<Pencil size={16} strokeWidth={1.5} />} onClick={() => onEditReturned(d)}>Edit and send again</Btn>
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
        <div className="grid" style={{ gap: 6 }}>
          {clarify.map((d) => <DirectiveCard key={d.id} d={d} author={personOf(d.author_character_id)} onOpen={() => setOpenId(d.id)} />)}
          {drafts.map((e) => (
            <div key={e.id} style={{ marginTop: 6 }}><DraftCard entry={e} onOpen={() => openDraft(e.id)} onDelete={() => removeDraft(e.id)} /></div>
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
