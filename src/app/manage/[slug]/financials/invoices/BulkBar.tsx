'use client';

// BulkBar — the actions for the people ticked on the Invoices page (prompt 93).
// Mark paid opens MarkPaidDialog directly, its summary at the top of the form
// (prompt 93: one confirmation); mark unpaid goes to MarkUnpaidDialog. Both are decided from what
// financials_people says each person has open or manually paid.

export function BulkBar({ count, canPaid, canUnpaid, onMarkPaid, onMarkUnpaid, onSelectPage, onClear, pageAllSelected }: {
  count: number;
  canPaid: boolean;
  canUnpaid: boolean;
  onMarkPaid: () => void;
  onMarkUnpaid: () => void;
  onSelectPage: () => void;
  onClear: () => void;
  pageAllSelected: boolean;
}) {
  if (count === 0) return null;
  return (
    <div className="gv-inv-bulk" role="region" aria-label="Actions for the selected people">
      <span className="gv-inv-bulk-count">{count} selected</span>
      <button type="button" className="gv-st-btn gv-st-forest" onClick={onMarkPaid} disabled={!canPaid}
        title={canPaid ? undefined : 'Nobody selected owes anything that can be marked paid'}>
        Mark paid
      </button>
      <button type="button" className="gv-st-btn gv-st-outline" onClick={onMarkUnpaid} disabled={!canUnpaid}
        title={canUnpaid ? undefined : 'Nobody selected has anything marked paid'}>
        Mark unpaid
      </button>
      {!pageAllSelected && <button type="button" className="gv-st-link" onClick={onSelectPage}>Select all on this page</button>}
      <button type="button" className="gv-st-link" onClick={onClear}>Clear</button>
    </div>
  );
}
