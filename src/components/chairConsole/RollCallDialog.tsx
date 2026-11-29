'use client';

// ─────────────────────────────────────────────────────────────────────────────
// RollCallDialog: the mid-session Roll Call as a POP-UP (chair console R7, Nov 2026).
//
// The top bar's Roll Call tab used to switch the sidebar into status mode. It now opens this
// dialog (GrowDialog, growing out of the tab): today's roll call, unchanged, moved into a
// scrollable forest pop-up. The rows ARE the existing RollCallPanel in its roll-call mode
// (`isRollCallPhase`: the full-screen sizes, 56px flags, 22px names, the large StatusPicker,
// the observer megaphone, A to Z, the list's own edge fades), so every write is today's:
// setStatus -> the chair page's handleStatusChange (the roll-call chain; going absent
// mid-session still drops the delegation from both lists), the join-request admit, the
// observer placard. Begin Session, the bulk buttons and the resume line belong to the
// pre-session phase only and never show here. The header carries the sidebar's own quorum
// gauges (QuorumGauges, observers counted); the footer says how the slider moves. There is
// no Done (owner, 29 Nov 2026): the round X just outside the corner closes, as does Escape. A Commenter reads it: RollCallPanel
// keeps every control inert and raises the "only the Moderator" notice on a press.
// This dialog opens nothing on top of itself.
// ─────────────────────────────────────────────────────────────────────────────

import { X } from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import RollCallPanel from '@/components/RollCallPanel';
import QuorumGauges from '@/components/chairConsole/QuorumGauges';
import type { Committee, DelegateStatus } from '@/lib/types';
import { useT } from '@/contexts/LanguageContext';

const OUTFIT = "var(--font-brand), sans-serif";

export default function RollCallDialog({
  committee,
  onClose,
  onStatusChange,
  onCycleStatus,
  onJoinRequestResolved,
  onRemoveDelegate,
  isViewOnly = false,
  isReadOnly = false,
  onCommenterAttempt,
}: {
  committee: Committee;
  onClose: () => void;
  /** The chair page's handleStatusChange (the same write the sidebar's Roll Call tab made). */
  onStatusChange: (delegateId: string, status: DelegateStatus) => void;
  onCycleStatus?: (delegateId: string) => void;
  onJoinRequestResolved?: (country: string) => void;
  /** Roll Call's hover X on a flag: remove the seat (the chair page's handleDelegateRemove). */
  onRemoveDelegate?: (delegateId: string, country: string) => void;
  isViewOnly?: boolean;
  isReadOnly?: boolean;
  /** Must be stable (RollCallPanel's memo comparator). */
  onCommenterAttempt?: () => void;
}) {
  const t = useT();
  const present = committee.delegates.filter((d) => d.status !== 'absent').length;
  const total = committee.delegates.length;

  return (
    <GrowDialog
      originSelector='[data-tutorial="tab-rollcall"]'
      onClose={onClose}
      ariaLabel={t('tab_roll_call')}
      // overflow visible: the close button sits just outside the corner (owner, 29 Nov 2026);
      // the inner card does the clipping.
      panelClassName="relative w-full flex flex-col max-w-[700px]"
      panelStyle={{ height: '94%', fontFamily: OUTFIT }}
    >
      {(requestClose) => (
        <>
          <div
            className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-[28px]"
            style={{ backgroundColor: '#1B3828', boxShadow: '0 30px 80px rgba(10,20,14,0.5), inset 0 0 0 1px rgba(238,217,138,0.14)' }}
          >
            <div className="shrink-0 flex items-end gap-4" style={{ padding: '22px 26px 14px' }}>
              <h2 className="m-0 flex-1 min-w-0 self-center" style={{ fontSize: 28, fontWeight: 900, color: '#EED98A' }}>{t('tab_roll_call')}</h2>
              {/* The same gauges as the sidebar masthead (QuorumGauges): observers counted. */}
              {/* A fixed width: the gauges row is a size container, which has no width of its own. */}
              <div className="shrink-0" style={{ width: 196 }}>
                <QuorumGauges present={present} total={total} />
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <RollCallPanel
                committee={committee}
                hideIdentity
                isRollCallPhase
                onCycleStatus={onCycleStatus}
                onStatusChange={onStatusChange}
                onJoinRequestResolved={onJoinRequestResolved}
                onRemoveDelegate={onRemoveDelegate}
                isReadOnly={isReadOnly}
                isViewOnly={isViewOnly}
                onCommenterAttempt={onCommenterAttempt}
              />
            </div>

            <p className="m-0 shrink-0 border-t" style={{ padding: '12px 26px 16px', borderColor: 'rgba(237,231,216,0.10)', fontSize: 13, fontWeight: 600, color: 'rgba(237,231,216,0.72)' }}>
              {t('cc_rc_cycle_hint')}
            </p>
          </div>

          <button
            type="button"
            onClick={requestClose}
            aria-label={t('cc_rc_close')}
            title={t('cc_rc_close')}
            className="absolute rounded-full flex items-center justify-center transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.95] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]"
            style={{ top: -14, insetInlineEnd: -14, width: 42, height: 42, backgroundColor: '#FAF8F3', color: '#1C1410', boxShadow: '0 6px 18px rgba(10,20,14,0.35), 0 0 0 1px rgba(27,56,40,0.12)' }}
          >
            <X size={20} strokeWidth={2.2} aria-hidden />
          </button>
        </>
      )}
    </GrowDialog>
  );
}
