'use client';

// Gifts and Codes: Gifts for You (prompt 16). Every gift my_received_gifts
// returns (people's gifts and the platform's), filtered Available / Used / All
// (owner: "Available, used, all"; never the word waiting). Each gift is ONE
// horizontal card: the voucher on the left, From, the message, then at the
// bottom the date line and the action, so every card is the same height
// (owner: "the activate button all the way to the bottom always"). A row of
// two (one on a narrower column) with arrows, or "See all" as a grid.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { HoverHint } from '@/components/HoverHint';
import { notifyErr, notifyOk } from '@/lib/appNotify';
import { friendlyError } from '@/lib/friendlyError';
import { refreshCreditsEverywhere } from '@/hooks/useCredits';
import { notifyUnlimitedChanged } from '@/lib/unlimitedStatus';
import { activateMyGift, formatUntil } from '@/lib/gifts';
import { openGift, openGiftPopup, reloadReceivedGifts, type ReceivedGift, type ReceivedGifts } from '@/lib/giftVouchers';
import GiftVoucher from '@/components/gifts/GiftVoucher';
import { OUTFIT, T } from '../../accountUi';
import { CardHead, RaisedCard, FOREST, INK, INK_SOFT, RULE } from '../../accountShell';
import { ManageTabs } from '../manageTabs';

type Tab = 'available' | 'used' | 'all';

const CSS = `
.gv-gfy-wrap{container-type:inline-size}
.gv-gfy-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr;grid-auto-rows:1fr;gap:16px}
.gv-gfy-list[data-two="true"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.gv-gfy-item{height:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:14px;padding:14px;border-radius:18px;background:#FFFFFF;border:1px solid ${RULE}}
@container (min-width:560px){.gv-gfy-item{flex-direction:row;min-height:212px}}
.gv-gfy-details{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1 1 auto}
.gv-gfy-bottom{margin-top:auto;display:flex;flex-direction:column;gap:8px;padding-top:6px}
.gv-gfy-msg{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-family:${OUTFIT};font-size:${T.body}px;line-height:1.45;color:${INK_SOFT}}
.gv-gfy-link{background:none;border:none;padding:0 4px;min-height:44px;cursor:pointer;font-family:${OUTFIT};font-size:${T.body}px;font-weight:800;color:${FOREST};text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1.5px}
.gv-gfy-link:focus{outline:none}
.gv-gfy-link:focus-visible{outline:2px solid ${FOREST};outline-offset:2px;border-radius:4px}
.gv-gfy-row{position:relative;padding:0 6px}
.gv-gfy-arrow{position:absolute;top:50%;width:44px;height:44px;margin-top:-22px;z-index:1}
.gv-gfy-arrow[aria-disabled="true"]{opacity:.35;cursor:default}
`;

function fmt(iso: string | null): string | null {
  return iso ? formatUntil(iso) || null : null;
}

/** Two gifts side by side once the card's column is wide enough. */
function useTwoUp(ref: React.RefObject<HTMLDivElement | null>): boolean {
  const [two, setTwo] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setTwo(e.contentRect.width >= 900));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return two;
}

function GiftItem({ g, uid }: { g: ReceivedGift; uid: string | null }) {
  const [side, setSide] = useState<'front' | 'back'>('front');
  const [busy, setBusy] = useState(false);
  const available = g.state === 'available';
  const until = fmt(g.open_by);

  async function activate() {
    if (busy) return;
    setBusy(true);
    try {
      if (g.origin === 'platform') {
        const r = await activateMyGift(g.id, uid ?? undefined);
        if (!r.ok) { notifyErr(r.message); return; }
        notifyOk(r.message);
      } else {
        notifyOk(await openGift(g.id));
      }
      refreshCreditsEverywhere();
      notifyUnlimitedChanged(uid ?? undefined);
      reloadReceivedGifts();
    } catch (e) {
      notifyErr(friendlyError(e, 'Could not add your gift. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const message = g.message?.trim() ?? '';
  const msgEl = <p className="gv-gfy-msg" style={{ margin: 0 }}>{message}</p>;

  return (
    <article className="gv-gfy-item" aria-label={`Gift from ${g.sender_name}`}>
      <GiftVoucher
        kind={g.kind}
        amount={g.amount}
        color={g.color}
        title={g.title}
        message={g.message}
        sender={g.sender_name}
        size="sm"
        notchBg="#FFFFFF"
        side={side}
        code={g.code}
        until={until}
      />
      <div className="gv-gfy-details">
        <p className="[overflow-wrap:anywhere]" style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body + 1, fontWeight: 800, color: INK }}>
          From {g.sender_name}
        </p>
        {message ? (message.length > 80 ? <HoverHint text={message}>{msgEl}</HoverHint> : msgEl) : null}
        <div className="gv-gfy-bottom">
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.caption + 1, fontWeight: 600, color: INK_SOFT }}>
            {available ? (until ? `Open by ${until}` : 'Ready to open') : (fmt(g.claimed_at) ? `Used on ${fmt(g.claimed_at)}` : 'Used')}
          </p>
          {available ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button type="button" className="gv-acct-btn" style={{ minHeight: 44, padding: '0 18px' }} onClick={() => void activate()} disabled={busy} aria-busy={busy}>
                {busy ? 'Activating' : 'Activate'}
              </button>
              {g.code && (
                <button type="button" className="gv-gfy-link" onClick={() => setSide((s) => (s === 'front' ? 'back' : 'front'))}>
                  {side === 'front' ? 'Show code' : 'Hide code'}
                </button>
              )}
            </div>
          ) : g.sender_id ? (
            <div>
              <button
                type="button"
                className="gv-acct-btn2"
                style={{ minHeight: 44, padding: '0 18px' }}
                onClick={() => openGiftPopup({ recipient: { id: g.sender_id!, name: g.sender_name } })}
              >
                Send one back
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default function GiftsForYou({ received, uid }: { received: ReceivedGifts | null; uid: string | null }) {
  const [tab, setTab] = useState<Tab>('available');
  const [grid, setGrid] = useState(false);
  const [start, setStart] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const two = useTwoUp(wrapRef);
  const per = two ? 2 : 1;

  const all = useMemo(
    () => [...(received?.gifts ?? [])].sort((a, b) => (Date.parse(b.sent_at ?? '') || 0) - (Date.parse(a.sent_at ?? '') || 0)),
    [received],
  );
  const lists: Record<Tab, ReceivedGift[]> = useMemo(() => ({
    available: all.filter((g) => g.state === 'available'),
    used: all.filter((g) => g.state === 'used'),
    all,
  }), [all]);
  const list = lists[tab];
  const maxStart = Math.max(0, list.length - per);
  const from = Math.min(start, maxStart);
  const shown = grid ? list : list.slice(from, from + per);
  const atStart = from <= 0;
  const atEnd = from >= maxStart;

  const move = (d: number) => setStart(Math.min(maxStart, Math.max(0, from + d)));
  const rangeText = list.length === 0 ? '' : per === 1 || list.length === 1
    ? `${from + 1} of ${list.length}`
    : `${from + 1} to ${Math.min(from + per, list.length)} of ${list.length}`;

  return (
    <RaisedCard aria-labelledby="gv-gfy-title">
      <style>{CSS}</style>
      <CardHead
        title={<span id="gv-gfy-title">Gifts for You</span>}
        aside={list.length > per || grid ? (
          <button type="button" className="gv-gfy-link" onClick={() => setGrid((v) => !v)}>{grid ? 'Show as a row' : 'See all'}</button>
        ) : undefined}
      />
      <div className="mb-4">
        <ManageTabs
          label="Show"
          value={tab}
          onChange={(k) => { setTab(k); setStart(0); }}
          tabs={[
            { key: 'available', label: 'Available', count: lists.available.length },
            { key: 'used', label: 'Used', count: lists.used.length },
            { key: 'all', label: 'All', count: lists.all.length },
          ]}
        />
      </div>

      <div ref={wrapRef} className="gv-gfy-wrap">
        {!received ? (
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>Reading your gifts</p>
        ) : list.length === 0 ? (
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>No gifts here yet</p>
        ) : grid ? (
          <ul className="gv-gfy-list" data-two={two ? 'true' : 'false'}>
            {shown.map((g) => <li key={g.id}><GiftItem g={g} uid={uid} /></li>)}
          </ul>
        ) : (
          <>
            <div className="gv-gfy-row">
              {list.length > per && (
                <button
                  type="button"
                  className="gv-acct-rim gv-gfy-arrow"
                  style={{ left: -22 }}
                  aria-label="Previous gift"
                  aria-disabled={atStart}
                  onClick={() => { if (!atStart) move(-1); }}
                >
                  <ChevronLeft size={20} strokeWidth={1.5} aria-hidden />
                </button>
              )}
              <ul className="gv-gfy-list" data-two={two ? 'true' : 'false'}>
                {shown.map((g) => <li key={g.id}><GiftItem g={g} uid={uid} /></li>)}
              </ul>
              {list.length > per && (
                <button
                  type="button"
                  className="gv-acct-rim gv-gfy-arrow"
                  style={{ right: -22 }}
                  aria-label="Next gift"
                  aria-disabled={atEnd}
                  onClick={() => { if (!atEnd) move(1); }}
                >
                  <ChevronRight size={20} strokeWidth={1.5} aria-hidden />
                </button>
              )}
            </div>
            <p aria-live="polite" style={{ margin: '12px 0 0', textAlign: 'center', fontFamily: OUTFIT, fontSize: T.caption + 1, fontWeight: 600, color: INK_SOFT, fontVariantNumeric: 'tabular-nums' }}>
              {rangeText}
            </p>
          </>
        )}
      </div>
    </RaisedCard>
  );
}
