'use client';

// The conference's paid announcements (the Email Packs), moved out of Communications' AnnounceView on 6 Dec
// 2026 (prompt 44) into the Store's Your purchases tab. Waiting ones can be cancelled for every credit back;
// sent ones show how many people opened the conference page from the email. Reads my_paid_announcements once
// per refreshKey. Draws nothing while it has nothing to show.

import { useCallback, useEffect, useState } from 'react';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { loadMyAnnouncements, cancelAnnouncement, placeName, statusWords, type AnnouncementItem } from '@/lib/paidAnnouncements';
import { StoreCard, INK, DANGER } from './storeKit';

function plural(n: number, one: string, many: string) {
  return n === 1 ? one : many;
}

export default function YourAnnouncements({ conferenceId, refreshKey }: { conferenceId: string; refreshKey: number }) {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const a = await loadMyAnnouncements(conferenceId);
    if (a.kind === 'ok') setItems(a.data);
  }, [conferenceId]);

  useEffect(() => {
    let alive = true;
    void loadMyAnnouncements(conferenceId).then((a) => { if (alive && a.kind === 'ok') setItems(a.data); });
    return () => { alive = false; };
  }, [conferenceId, refreshKey]);

  async function cancel(id: string) {
    if (cancelling) return;
    setCancelling(id);
    const a = await cancelAnnouncement(id);
    setCancelling(null);
    if (a.kind === 'ok') { notifyOk(a.data); void reload(); }
    else notifyErr(a.kind === 'refused' ? a.message : 'Could not cancel it. Try again in a moment.');
  }

  if (items.length === 0) return null;

  return (
    <StoreCard
      title="Your Announcements"
      hint="Waiting ones can be cancelled for every credit back. Sent ones show how many people opened your page from the email."
    >
      <div className="gv-st-rows">
        {items.map(i => (
          <div key={i.id} className="gv-st-row">
            <div className="min-w-0" style={{ flex: '1 1 260px' }}>
              <p className="gv-st-row-title" style={{ overflowWrap: 'anywhere' }}>{i.heading}</p>
              <p className="gv-st-row-sub">
                To {placeName(i.scope, i.target, i.target_country)} · {i.credits.toLocaleString()} {plural(i.credits, 'credit', 'credits')}
              </p>
              {i.status === 'rejected' && i.reject_reason && (
                <p className="gv-st-row-sub" style={{ color: INK }}>Why: {i.reject_reason} Your {i.credits} credits are back</p>
              )}
              {i.status === 'in_review' && (
                <button type="button" className="gv-st-link" style={{ marginTop: 6 }} disabled={!!cancelling} onClick={() => { void cancel(i.id); }}>
                  {cancelling === i.id ? 'Cancelling…' : 'Cancel and get my credits back'}
                </button>
              )}
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="gv-st-status" style={{ color: i.status === 'rejected' ? DANGER : i.status === 'sent' ? '#2F6644' : INK }}>{statusWords(i.status)}</span>
              {(i.status === 'sending' || i.status === 'sent') && (
                <span className="gv-st-stat"><b>{i.clicked.toLocaleString()}</b> {plural(i.clicked, 'person', 'people')} opened your page</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </StoreCard>
  );
}
