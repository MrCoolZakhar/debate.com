'use client';
// Gavelling Crisis: "Waiting for a Reply" on Crisis Command, and the right-side drawer that opens a directive.
// Order (owner, 14 Dec 2026): dead characters, meeting requests, delegates' unanswered messages to the backroom, then the directives
// (cabinet ones first).

import { useMemo } from 'react';
import { Hourglass, Pencil } from 'lucide-react';
import type { Directive, Meeting } from '@/lib/crisis/types';
import { CK, Card, Skeleton, waitLabel, waitSeverity } from '../../crisisKit';
import { useCrisis } from '../../[conference]/[crisis]/CrisisContext';
import DirectivePopup from '../directives/DirectivePopup';
import { buildNames, isOpenStatus, lastAnsweredByAuthor, sortDirectives } from '../directives/directiveKit';
import QueueRow from '../directives/QueueRow';
import { MeetingTopRow, MessageTopRow, SpareGrid } from '../directives/InboxExtraCards';
import { buildExtras, extraInLane, useInboxMessages, type MeetingItem, type MessageItem, type SpareItem } from '../directives/inboxItems';
import { isCabinetDirective } from '../directives/cabinetStamp';
import AssignControl from './commandAssign';
import { beingWritten, isStaffRow, staffLoads } from './commandData';
import { EmptyLine, LinkBtn } from './commandParts';

export function WaitingCard({ directives, base, now, onOpen, onChanged, big = false, mine = null, meetings = null, setup = null }: {
  directives: Directive[] | null; base: string; now: number; onOpen: (d: Directive) => void;
  /** Command: the "Get Your Crisis Ready" checklist. It takes the card's place while nothing is waiting, so the page gains no band. */
  setup?: React.ReactNode;
  /** The backroomer's dashboard: the full-size directive cards instead of the compact ones. */
  big?: boolean;
  /** After a directive was moved to someone else: re-read the directives. */
  onChanged?: () => void;
  /** The backroomer's dashboard: only what is assigned to this member (directives they are responsible for, the characters and
   *  meetings of characters they look after). Empty is fine. */
  mine?: string | null;
  /** Meeting requests waiting on staff (useInboxMeetings); listed only with `mine`. */
  meetings?: Meeting[] | null;
}) {
  const { core, settings, ref, staff: isStaff } = useCrisis();
  // Delegates' messages to the backroom nobody has answered (live): they sit after the meeting requests.
  const { threads } = useInboxMessages(ref, isStaff);
  const names = useMemo(() => buildNames(core.cabinets, core.characters, core.members), [core]);
  const staff = useMemo(() => core.members.filter(isStaffRow), [core.members]);

  // Delegates whose character is dead, arrested or missing and who need a new one: the very top of the list.
  const { spares, meetingRows, messageRows } = useMemo(() => {
    const extras = buildExtras(mine ? meetings : null, core.characters, core.members, threads).filter((x) => !mine || extraInLane(x, 'mine', mine));
    return {
      spares: extras.filter((x): x is SpareItem => x.extra === 'spare').sort((a, b) => a.member.display_name.localeCompare(b.member.display_name)),
      meetingRows: extras.filter((x): x is MeetingItem => x.extra === 'meeting').sort((a, b) => a.m.created_at.localeCompare(b.m.created_at)),
      messageRows: extras.filter((x): x is MessageItem => x.extra === 'message').sort((a, b) => a.thread.since.localeCompare(b.thread.since)),
    };
  }, [core.characters, core.members, mine, meetings, threads]);

  // A directive someone is writing a reply to right now is being dealt with: it leaves the waiting list and is counted apart.
  const { waiting, writing, counts } = useMemo(() => {
    const all = directives ?? [];
    const openList = all.filter((d) => isOpenStatus(d) && (!mine || d.assigned_member_id === mine));
    const written = openList.filter((d) => beingWritten(d, now));
    const still = openList.filter((d) => !beingWritten(d, now));
    const sorted = sortDirectives(still, settings.queueOrder, 'open', lastAnsweredByAuthor(all));
    return {
      waiting: sorted,
      writing: written.length,
      counts: new Map(staffLoads(core.members, all, now).map((l) => [l.member.id, l.open.length])),
    };
  }, [directives, settings.queueOrder, now, core.members, mine]);

  if (setup && directives !== null && waiting.length === 0 && writing === 0 && spares.length === 0 && meetingRows.length === 0 && messageRows.length === 0) {
    return <Card warm className="cmd-card cmd-wait">{setup}</Card>;
  }

  return (
    <Card warm className="cmd-card cmd-wait">
      {/* One line: the title left, the open count right (never wraps under the title). */}
      <div className="flex items-center justify-between" style={{ gap: 8, marginBottom: 10 }}>
        <h2 className="flex items-center" style={{ gap: 7, margin: 0, fontSize: 15, fontWeight: 800, color: CK.ink, whiteSpace: 'nowrap', minWidth: 0 }}>
          <span style={{ color: CK.red, lineHeight: 0 }}><Hourglass size={17} strokeWidth={1.5} /></span>
          Waiting for a Reply
        </h2>
        {directives !== null && (
          <span className="inline-flex items-baseline" style={{ gap: 5, whiteSpace: 'nowrap', flex: 'none' }}>
            <b style={{ fontSize: 22, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{waiting.length}</b>
            <span style={{ fontSize: 12, fontWeight: 600, color: CK.inkSoft }}>open</span>
          </span>
        )}
      </div>
      {directives === null ? (
        <div className="flex flex-col" style={{ gap: 8 }}><Skeleton h={58} /><Skeleton h={58} /><Skeleton h={58} /></div>
      ) : (
        <>
          {/* Every open directive nobody is writing to yet; the list scrolls inside the card (Command shows whole cards only), the footer stays. */}
          {waiting.length === 0 && spares.length === 0 && meetingRows.length === 0 && messageRows.length === 0 ? (
            !mine && writing === 0 && (directives ?? []).length === 0 ? (
              <>
                <EmptyLine><b style={{ color: CK.ink }}>No directives yet</b></EmptyLine>
              </>
            ) : <EmptyLine>{writing > 0 ? 'Everything open is being written.' : mine ? 'Nothing assigned to you is waiting.' : 'Every directive has an answer.'}</EmptyLine>
          ) : (
            <div className="cmd-scroll flex flex-col" style={{ gap: 2 }}>
              {spares.length > 0 && <div className="cmd-spares"><SpareGrid items={spares} onChanged={() => onChanged?.()} /></div>}
              {meetingRows.map((x) => <MeetingTopRow key={x.id} item={x} now={now} onChanged={() => onChanged?.()} />)}
              {messageRows.map((x) => <MessageTopRow key={x.id} item={x} now={now} />)}
              {waiting.map((d) => (
                <div key={d.id} className="cmd-row" style={{ position: 'relative' }}>
                  <QueueRow d={d} names={names} sev={waitSeverity(d.waiting_since, now)} whenLabel={waitLabel(d.waiting_since, now)} onOpen={() => onOpen(d)} compact={!big} tight={big} />
                  {/* Change the backroomer right here. Other directives: hangs on the top edge, opposite the number badge. A cabinet directive: the
                      assignee's avatar hangs over the card's top right border, half outside (the card starts 12px down, the room its seal needs above it,
                      so the 30px avatar's centre is on the border). */}
                  <span style={{ position: 'absolute', zIndex: 3, top: isCabinetDirective(d) ? -1 : (big ? 3 : -1), right: isCabinetDirective(d) ? 16 : 10, lineHeight: 0 }}>
                    <AssignControl cref={ref} directive={d} staff={staff} openCounts={counts} onChanged={() => onChanged?.()} hanging={isCabinetDirective(d)} />
                  </span>
                </div>
              ))}
            </div>
          )}
          {writing > 0 && (
            <p className="flex items-baseline" style={{ gap: 5, margin: '8px 0 0', flex: 'none', color: CK.inkSoft }}>
              <Pencil size={13} strokeWidth={1.5} aria-hidden style={{ alignSelf: 'center', color: CK.forest2 }} />
              <b style={{ fontSize: 18, fontWeight: 800, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: CK.ink }}>{writing}</b>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>being written</span>
            </p>
          )}
          <div style={{ marginTop: 8, flex: 'none' }}>
            <LinkBtn href={`${base}/directives`} style={{ width: '100%', justifyContent: 'center' }}>
              See all in Directives
            </LinkBtn>
          </div>
        </>
      )}
    </Card>
  );
}

/** A directive opened from Command: the same pop-up the backroom uses (main pop-up + changes panel). */
export function DirectiveDrawer({ directive, directives, onSelect, onClose }: {
  directive: Directive; directives: Directive[] | null; onSelect: (id: string) => void; onClose: () => void;
}) {
  const { settings } = useCrisis();
  // The reader moves through the same open queue Waiting for a Reply shows; answering moves on to the next one.
  const queue = useMemo(() => {
    const all = directives ?? [];
    return sortDirectives(all.filter(isOpenStatus), settings.queueOrder, 'open', lastAnsweredByAuthor(all));
  }, [directives, settings.queueOrder]);
  const inQueue = queue.some((d) => d.id === directive.id) ? queue : [directive, ...queue];
  return (
    <DirectivePopup
      directive={directive}
      queue={inQueue}
      onSelect={onSelect}
      onClose={onClose}
      onChanged={(what) => {
        if (what !== 'answered') return;
        const at = inQueue.findIndex((x) => x.id === directive.id);
        const next = at < 0 ? null : (inQueue[at + 1] ?? inQueue[at - 1] ?? null);
        if (next) onSelect(next.id); else onClose();
      }}
    />
  );
}
