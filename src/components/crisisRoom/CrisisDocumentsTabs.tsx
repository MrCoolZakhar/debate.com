'use client';

// The two extra tabs the Documents dialog shows FIRST in a crisis room (owner, 14 Dec 2026):
//   Directives     the ones waiting for the chair first, then the rest, newest first; a press opens the directive IN PLACE of the list,
//                  in the same card as the pop-up (RoomDirectiveCard), where the Moderator decides it (Peter, 22 Dec 2026);
//   Crisis Updates the crisis news and press releases the room received, newest first, with the outlet, the text and the image.
// Presentation only. The reader itself is mounted by CrisisRoomCards, so it also sits over this dialog.

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowLeft, ChevronRight, Megaphone, Newspaper, ScrollText } from 'lucide-react';
import { timeAgo } from '@/lib/crisis/format';
import type { RoomDirective } from '@/lib/crisis/roomDirectives';
import type { SessionBroadcast } from '@/lib/committeeService';
import type { CrisisRoom } from './useCrisisRoom';
import { BRAND_FONT, FOREST, INK, RED, StatusMark, VisibilityMark, authorLine, directiveNumber, type CrisisRoomRole } from './crisisRoomKit';

// Only a crisis room downloads the crisis design.
const RoomDirectiveCard = dynamic(() => import('./RoomDirectiveCard'), { ssr: false });

export type CrisisDocsTab = 'directives' | 'updates';

/** What the chair page hands the Documents dialog; absent in every room that is not a crisis cabinet's. */
export interface CrisisRoomDocs {
  room: CrisisRoom;
  history: SessionBroadcast[];
  role: CrisisRoomRole;
  /** A Commenter pressed a decision: the one "only the Moderator" notice. */
  onCommenterAttempt?: () => void;
}

/** Same look as the dialog's own tab buttons, with the waiting directives counted on the first. */
export function CrisisTabButtons({ docs, active, onPick }: { docs: CrisisRoomDocs; active: CrisisDocsTab | null; onPick: (tab: CrisisDocsTab) => void }) {
  const waiting = (docs.room.data?.directives ?? []).filter((d) => d.status === 'awaiting_chair').length;
  const tabs: { id: CrisisDocsTab; label: string; count: number }[] = [
    { id: 'directives', label: 'Directives', count: waiting },
    { id: 'updates', label: 'Crisis Updates', count: 0 },
  ];
  return (<>
    {tabs.map(({ id, label, count }) => {
      const on = active === id;
      return (
        <button key={id} type="button" role="tab" aria-selected={on} onClick={() => onPick(id)}
          className="flex-1 py-2.5 px-2 rounded-xl text-sm transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] inline-flex items-center justify-center gap-1.5"
          style={on
            ? { backgroundColor: '#FFFFFF', color: '#1C1410', fontWeight: 700, boxShadow: '0 1px 2px rgba(27,56,40,0.10), 0 4px 10px -4px rgba(27,56,40,0.22)' }
            : { backgroundColor: 'transparent', color: '#5A4A3C', fontWeight: 600 }}>
          {count > 0 && <span className="tabular-nums" style={{ fontWeight: 800, color: on ? FOREST : INK }}>{count}</span>}
          <span>{label}</span>
        </button>
      );
    })}
  </>);
}

export default function CrisisDocumentsTabs({ docs, view }: { docs: CrisisRoomDocs; view: CrisisDocsTab }) {
  return view === 'directives' ? <DirectivesList docs={docs} /> : <UpdatesList docs={docs} />;
}

function Empty({ title, line }: { title: string; line: string }) {
  return (
    <div className="text-center py-10" style={BRAND_FONT}>
      <p className="text-2xl font-black mb-1" style={{ color: FOREST }}>{title}</p>
      <p className="text-sm mt-1" style={{ color: '#6A5A4A' }}>{line}</p>
    </div>
  );
}

function DirectivesList({ docs }: { docs: CrisisRoomDocs }) {
  const { room, role } = docs;
  const [openId, setOpenId] = useState<string | null>(null);
  const list = room.data?.directives ?? [];
  const opened = openId ? list.find((d) => d.id === openId) ?? null : null;

  // One directive, in place of the list: the same card as the pop-up.
  if (opened) {
    return (
      <div className="px-7 pb-7" style={BRAND_FONT}>
        <button type="button" onClick={() => setOpenId(null)}
          className="inline-flex items-center gap-1 rounded-lg py-1 pe-2 font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828]" style={{ fontSize: 14, color: FOREST }}>
          <ArrowLeft size={17} strokeWidth={1.5} aria-hidden /> All directives
        </button>
        <RoomDirectiveCard key={opened.id} room={room} d={opened} role={role} flat onCommenterAttempt={docs.onCommenterAttempt} onDone={() => setOpenId(null)} />
      </div>
    );
  }
  if (list.length === 0) return <Empty title="No directives yet" line="Directives from this cabinet show here as they are written." />;

  const waiting = list.filter((d) => d.status === 'awaiting_chair').sort((a, b) => a.created_at.localeCompare(b.created_at));
  const rest = list.filter((d) => d.status !== 'awaiting_chair');
  const color = room.data?.cabinet_color || RED;
  const row = (d: RoomDirective) => {
    const mine = d.status === 'awaiting_chair';
    return (
      <button key={d.id} type="button"
        // Read here = seen: it does not pop up as well once this dialog closes.
        onClick={() => { if (mine) room.putAway([d]); setOpenId(d.id); }}
        className="w-full text-start rounded-2xl bg-white px-4 py-3 flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.99] transition-transform"
        style={{ boxShadow: `${mine ? `0 0 0 2px ${RED}, ` : ''}inset 5px 0 0 ${color}, 0 1px 2px rgba(27,56,40,0.08), 0 6px 16px -8px rgba(27,56,40,0.22)` }}>
        <span aria-hidden className="shrink-0 grid place-items-center overflow-hidden" style={{ width: 44, height: 44, borderRadius: '50%', background: color, color: '#FFF4E6' }}>
          {d.author_picture
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={d.author_picture} alt="" className="w-full h-full object-cover" />
            : <ScrollText size={20} strokeWidth={1.5} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold [overflow-wrap:anywhere]" style={{ fontSize: 16, lineHeight: 1.25, color: INK }}>{directiveNumber(d)}: {d.title}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ fontSize: 12.5, color: '#5A4A3C' }}>
            <StatusMark d={d} />
            <VisibilityMark visibility={d.visibility} size={12} />
            <span className="[overflow-wrap:anywhere]">{authorLine(d)}</span>
            <span>{timeAgo(d.created_at)}</span>
          </span>
        </span>
        <ChevronRight size={18} strokeWidth={1.5} aria-hidden className="shrink-0 rtl:rotate-180" style={{ color: '#6A5A4A' }} />
      </button>
    );
  };
  return (
    <div className="px-7 pb-7" style={BRAND_FONT}>
      {waiting.length > 0 && (<>
        <h3 className="font-black mb-2" style={{ fontSize: 17, color: RED }}>Waiting for You</h3>
        <div className="space-y-2.5">{waiting.map(row)}</div>
      </>)}
      {rest.length > 0 && (<>
        {waiting.length > 0 && <h3 className="font-black mt-5 mb-2" style={{ fontSize: 17, color: INK }}>Already Decided</h3>}
        <div className="space-y-2.5">{rest.map(row)}</div>
      </>)}
    </div>
  );
}

function UpdatesList({ docs }: { docs: CrisisRoomDocs }) {
  const items = docs.history
    .filter((b) => b.source === 'crisis' || b.source === 'press')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (items.length === 0) return <Empty title="No updates yet" line="Crisis news and press releases show here as they come in." />;
  return (
    <div className="px-7 pb-7 space-y-2.5" style={BRAND_FONT}>
      {items.map((b) => {
        const press = b.source === 'press';
        const Icon = press ? Newspaper : Megaphone;
        return (
          <article key={b.id} className="rounded-2xl bg-white px-4 py-3" style={{ boxShadow: '0 1px 2px rgba(27,56,40,0.08), 0 6px 16px -8px rgba(27,56,40,0.22)' }}>
            <div className="flex items-center gap-2" style={{ fontSize: 12.5, color: '#5A4A3C' }}>
              <Icon size={16} strokeWidth={1.5} aria-hidden className="shrink-0" style={{ color: FOREST }} />
              <span className="font-bold [overflow-wrap:anywhere]" style={{ color: FOREST }}>
                {press ? 'Press release' : 'Crisis update'}{b.authorLabel ? `, ${b.authorLabel}` : ''}
              </span>
              <span className="ms-auto shrink-0 tabular-nums">{new Date(b.createdAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <p className="mt-1.5 whitespace-pre-wrap [overflow-wrap:anywhere]" style={{ fontSize: 14.5, color: INK, lineHeight: 1.4 }}>{b.message}</p>
            {b.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.imageUrl} alt="" className="mt-2 rounded-xl max-h-60 w-auto max-w-full" />
            )}
          </article>
        );
      })}
    </div>
  );
}
