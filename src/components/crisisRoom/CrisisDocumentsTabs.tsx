'use client';

// The two extra tabs the Documents dialog shows FIRST in a crisis room (owner, 14 Dec 2026):
//   Directives     every cabinet directive: number, title, status in plain words, Public or Private, author;
//                  a press opens the full-screen reader (read-only unless it waits for the chair);
//   Crisis Updates the crisis news and press releases the room received, newest first, with the outlet, the text and the image.
// Presentation only. The reader itself is mounted by CrisisRoomCards, so it also sits over this dialog.

import { Megaphone, Newspaper, ScrollText } from 'lucide-react';
import type { SessionBroadcast } from '@/lib/committeeService';
import type { CrisisRoom } from './useCrisisRoom';
import { BRAND_FONT, FOREST, INK, RED, VisibilityMark, authorLine, directiveNumber, directiveStatusWords, type CrisisRoomRole } from './crisisRoomKit';

export type CrisisDocsTab = 'directives' | 'updates';

/** What the chair page hands the Documents dialog; absent in every room that is not a crisis cabinet's. */
export interface CrisisRoomDocs {
  room: CrisisRoom;
  history: SessionBroadcast[];
  role: CrisisRoomRole;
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
  const list = docs.room.data?.directives ?? [];
  if (list.length === 0) return <Empty title="No directives yet" line="Directives from this cabinet show here as they are written." />;
  return (
    <div className="px-7 pb-7 space-y-2.5" style={BRAND_FONT}>
      {list.map((d) => {
        const waiting = d.status === 'awaiting_chair';
        return (
          <button key={d.id} type="button" onClick={() => docs.room.openStage(d.id)}
            className="w-full text-start rounded-2xl bg-white px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B3828] active:scale-[0.99] transition-transform"
            style={{ boxShadow: '0 1px 2px rgba(27,56,40,0.08), 0 6px 16px -8px rgba(27,56,40,0.22)' }}>
            <div className="flex items-start gap-3">
              <ScrollText size={20} strokeWidth={1.5} aria-hidden className="shrink-0 mt-0.5" style={{ color: FOREST }} />
              <div className="min-w-0 flex-1">
                <div className="font-bold [overflow-wrap:anywhere]" style={{ fontSize: 15, color: INK }}>
                  <span className="tabular-nums" style={{ color: FOREST }}>{directiveNumber(d)}</span> {d.title}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5" style={{ fontSize: 12.5, color: '#5A4A3C' }}>
                  <span className="font-semibold" style={{ color: waiting ? RED : FOREST }}>{directiveStatusWords(d.status)}</span>
                  <VisibilityMark visibility={d.visibility} size={12} />
                  <span className="[overflow-wrap:anywhere]">{authorLine(d)}</span>
                </div>
              </div>
            </div>
          </button>
        );
      })}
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
