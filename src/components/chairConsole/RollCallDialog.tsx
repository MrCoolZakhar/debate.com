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
// pre-session phase only and never show here. The header carries the quorum numbers
// (Present, 2/3, 1/2+1, observers counted, the same maths as the sidebar's gauges); the
// footer says how the slider moves, and Done closes. A Commenter reads it: RollCallPanel
// keeps every control inert and raises the "only the Moderator" notice on a press.
// This dialog opens nothing on top of itself.
// ─────────────────────────────────────────────────────────────────────────────

import { X } from 'lucide-react';
import GrowDialog from '@/components/GrowDialog';
import RollCallPanel from '@/components/RollCallPanel';
import type { Committee, DelegateStatus } from '@/lib/types';
import { useT } from '@/contexts/LanguageContext';

const OUTFIT = "var(--font-brand), sans-serif";

export default function RollCallDialog({
  committee,
  onClose,
  onStatusChange,
  onCycleStatus,
  onJoinRequestResolved,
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
  isViewOnly?: boolean;
  isReadOnly?: boolean;
  /** Must be stable (RollCallPanel's memo comparator). */
  onCommenterAttempt?: () => void;
}) {
  const t = useT();
  const present = committee.delegates.filter((d) => d.status !== 'absent').length;
  const total = committee.delegates.length;
  const cells = [
    { key: 'present', n: present, label: t('identity_present'), dot: '#5FA877', aria: t('identity_present_aria', { n: present, total }) },
    { key: 'two', n: Math.ceil((present * 2) / 3), label: t('identity_tab_two_thirds'), dot: '#E3C166', aria: t('identity_two_thirds_aria', { n: Math.ceil((present * 2) / 3) }) },
    { key: 'maj', n: Math.floor(present / 2) + 1, label: t('identity_tab_majority'), dot: 'rgba(237,231,216,0.65)', aria: t('identity_majority_aria', { n: Math.floor(present / 2) + 1 }) },
  ];

  return (
    <GrowDialog
      originSelector='[data-tutorial="tab-rollcall"]'
      onClose={onClose}
      ariaLabel={t('tab_roll_call')}
      panelClassName="rounded-[28px] w-full flex flex-col overflow-hidden max-w-[700px]"
      panelStyle={{ height: '94%', backgroundColor: '#1B3828', boxShadow: '0 30px 80px rgba(10,20,14,0.5), inset 0 0 0 1px rgba(238,217,138,0.14)', fontFamily: OUTFIT }}
    >
      {(requestClose) => (
        <>
          <div className="shrink-0 flex items-center gap-3.5" style={{ padding: '22px 22px 14px' }}>
            <h2 className="m-0 flex-1 min-w-0" style={{ fontSize: 28, fontWeight: 900, color: '#EED98A' }}>{t('tab_roll_call')}</h2>
            <ul
              aria-label={t('identity_quorum_group')}
              title={t('identity_observers_counted')}
              className="m-0 p-0 list-none flex shrink-0"
              style={{ borderRadius: 16, backgroundColor: 'rgba(237,231,216,0.08)', boxShadow: 'inset 0 0 0 1px rgba(237,231,216,0.12)' }}
            >
              {cells.map((c, i) => (
                <li key={c.key} aria-label={c.aria} className="flex">
                  {i > 0 && <span aria-hidden style={{ width: 1, margin: '10px 0', backgroundColor: 'rgba(237,231,216,0.14)' }} />}
                  <span aria-hidden className="block text-center" style={{ width: 84, padding: '9px 0' }}>
                    <span className="block tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: '#F4EFE3', lineHeight: 1 }}>{c.n}</span>
                    <span className="flex items-center justify-center whitespace-nowrap" style={{ marginTop: 5, gap: 5, fontSize: 11.5, fontWeight: 700, color: 'rgba(237,231,216,0.8)' }}>
                      <span className="rounded-full" style={{ width: 7, height: 7, backgroundColor: c.dot }} />
                      {c.label}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={requestClose}
              aria-label={t('cc_rc_close')}
              title={t('cc_rc_close')}
              className="shrink-0 rounded-xl flex items-center justify-center transition-colors hover:bg-[rgba(237,231,216,0.16)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A]/70"
              style={{ width: 42, height: 42, backgroundColor: 'rgba(237,231,216,0.10)', color: '#F4EFE3' }}
            >
              <X size={20} strokeWidth={2.1} aria-hidden />
            </button>
          </div>

          <div className="flex-1 min-h-0">
            <RollCallPanel
              committee={committee}
              hideIdentity
              isRollCallPhase
              onCycleStatus={onCycleStatus}
              onStatusChange={onStatusChange}
              onJoinRequestResolved={onJoinRequestResolved}
              isReadOnly={isReadOnly}
              isViewOnly={isViewOnly}
              onCommenterAttempt={onCommenterAttempt}
            />
          </div>

          <div className="shrink-0 flex items-center gap-3 border-t" style={{ padding: '14px 22px 20px', borderColor: 'rgba(237,231,216,0.10)' }}>
            <span className="flex-1 min-w-0" style={{ fontSize: 13.5, fontWeight: 600, color: 'rgba(237,231,216,0.72)' }}>{t('cc_rc_cycle_hint')}</span>
            <button
              type="button"
              onClick={requestClose}
              className="shrink-0 rounded-[14px] transition-[filter,transform] duration-150 hover:brightness-105 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EED98A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1B3828]"
              style={{ height: 48, paddingInline: 30, backgroundColor: '#EED98A', color: '#1B3828', fontSize: 16, fontWeight: 900 }}
            >
              {t('voting_rc_done')}
            </button>
          </div>
        </>
      )}
    </GrowDialog>
  );
}
