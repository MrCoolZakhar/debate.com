'use client';

// Gifts and Codes: Gifts You Sent (prompt 16). First, every gift the person
// owns and has not sent yet (my_sent_gifts state 'ready': the year to give from
// a yearly plan, or an Unlimited gift that came back), highlighted, with Send it.
// Then the table of everything sent: All / Not opened / Opened / Came back, six
// rows at a time.

import { useMemo, useState } from 'react';
import { Gift } from 'lucide-react';
import { formatUsd } from '@/lib/creditPricing';
import { formatUntil } from '@/lib/gifts';
import { giftLabel, openGiftPopup, type SentGift } from '@/lib/giftVouchers';
import { OUTFIT, T, W } from '../../accountUi';
import { CardHead, RaisedCard, DEEP_GOLD, FOREST_MID, INK, INK_SOFT, IVORY, RULE } from '../../accountShell';
import { ManageTabs } from '../manageTabs';

type Tab = 'all' | 'not_opened' | 'opened' | 'came_back';
const PAGE = 6;

function day(iso: string | null): string {
  return iso ? formatUntil(iso) : '';
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function Status({ g }: { g: SentGift }) {
  if (g.state === 'not_opened') {
    return <span style={{ color: DEEP_GOLD, fontWeight: 700 }}>Not opened yet{g.returns_on ? ` · comes back to you on ${day(g.returns_on)}` : ''}</span>;
  }
  if (g.state === 'opened') return <span style={{ color: FOREST_MID, fontWeight: 700 }}>Opened{g.claimed_at ? ` on ${day(g.claimed_at)}` : ''}</span>;
  if (g.state === 'came_back') return <span style={{ color: INK_SOFT, fontWeight: 700 }}>Came back{g.returned_at ? ` on ${day(g.returned_at)}` : ''}</span>;
  return <span style={{ color: INK, fontWeight: 700 }}>Scheduled</span>;
}

function paidText(g: SentGift): string {
  if (g.source === 'card') return g.paid_cents !== null ? formatUsd(g.paid_cents) : 'By card';
  if (g.source === 'balance') return 'From your credits';
  return 'Free';
}

export default function GiftsYouSent({ sent, error }: { sent: SentGift[] | null; error: string }) {
  const [tab, setTab] = useState<Tab>('all');
  const [shown, setShown] = useState(PAGE);

  const ready = useMemo(() => (sent ?? []).filter((g) => g.state === 'ready'), [sent]);
  const rows = useMemo(() => (sent ?? []).filter((g) => g.state !== 'ready'), [sent]);
  const counts = useMemo(() => ({
    all: rows.length,
    not_opened: rows.filter((g) => g.state === 'not_opened').length,
    opened: rows.filter((g) => g.state === 'opened').length,
    came_back: rows.filter((g) => g.state === 'came_back').length,
  }), [rows]);
  const filtered = tab === 'all' ? rows : rows.filter((g) => g.state === tab);
  const visible = filtered.slice(0, shown);

  const th: React.CSSProperties = { padding: '12px 16px', fontWeight: W.section, fontSize: T.caption, color: DEEP_GOLD, letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap', textAlign: 'left' };
  const td: React.CSSProperties = { padding: '12px 16px', verticalAlign: 'top', lineHeight: 1.45 };

  return (
    <RaisedCard aria-labelledby="gv-gys-title">
      <CardHead title={<span id="gv-gys-title">Gifts You Sent</span>} />

      {error && <p role="alert" style={{ margin: '0 0 12px', fontFamily: OUTFIT, fontSize: T.body, color: '#C13515' }}>{error}</p>}

      {ready.length > 0 && (
        <ul className="flex flex-col gap-3 mb-6" style={{ listStyle: 'none', margin: '0 0 24px', padding: 0 }}>
          {ready.map((g) => (
            <li
              key={g.id}
              className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-[16px] px-4 py-3.5"
              style={{ background: 'rgba(238,217,138,0.22)', boxShadow: 'inset 0 0 0 1px rgba(182,135,31,0.35)' }}
            >
              <Gift size={26} strokeWidth={1.5} aria-hidden style={{ color: DEEP_GOLD, flexShrink: 0 }} />
              <span className="flex-1 min-w-0" style={{ fontFamily: OUTFIT }}>
                <span style={{ display: 'block', fontSize: T.body + 1, fontWeight: 800, color: INK }}>{capital(giftLabel(g.kind, g.amount))} to give</span>
                <span style={{ display: 'block', fontSize: T.caption + 1, color: INK_SOFT }}>
                  {g.source === 'year_gift' ? 'Your year to give, from your yearly plan' : 'Came back to you, send it again'}
                </span>
              </span>
              <button type="button" className="gv-acct-btn" style={{ alignSelf: 'flex-start' }} onClick={() => openGiftPopup({ draftGiftId: g.id, kind: g.kind, amount: g.amount })}>
                Send it
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mb-4">
        <ManageTabs
          label="Show"
          value={tab}
          onChange={(k) => { setTab(k); setShown(PAGE); }}
          tabs={[
            { key: 'all', label: 'All', count: counts.all },
            { key: 'not_opened', label: 'Not opened', count: counts.not_opened },
            { key: 'opened', label: 'Opened', count: counts.opened },
            { key: 'came_back', label: 'Came back', count: counts.came_back },
          ]}
        />
      </div>

      {sent === null && !error ? (
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>Reading the gifts you sent</p>
      ) : filtered.length === 0 ? (
        <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: T.body, color: INK_SOFT }}>No gifts here yet</p>
      ) : (
        <div className="overflow-x-auto rounded-[16px]" style={{ border: `1px solid ${RULE}`, backgroundColor: '#FFFFFF' }}>
          <table className="w-full" style={{ borderCollapse: 'collapse', fontFamily: OUTFIT, fontSize: T.body, color: INK, minWidth: 720 }}>
            <thead>
              <tr style={{ backgroundColor: IVORY, borderBottom: `1px solid ${RULE}` }}>
                <th scope="col" style={th}>Gift</th>
                <th scope="col" style={th}>To</th>
                <th scope="col" style={th}>Sent</th>
                <th scope="col" style={th}>Status</th>
                <th scope="col" style={{ ...th, textAlign: 'right' }}>Paid</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((g, i) => (
                <tr key={g.id} style={{ borderTop: i === 0 ? 'none' : '1px solid rgba(221,212,192,0.6)' }}>
                  <td style={td}>
                    <span className="inline-flex items-center gap-2.5">
                      <span aria-hidden style={{ width: 14, height: 14, borderRadius: 4, background: g.color, boxShadow: 'inset 0 0 0 1px rgba(28,20,16,0.18)', flexShrink: 0 }} />
                      <span style={{ fontWeight: 700 }}>{capital(giftLabel(g.kind, g.amount))}</span>
                    </span>
                  </td>
                  <td style={{ ...td, overflowWrap: 'anywhere' }}>{g.to}</td>
                  <td style={{ ...td, whiteSpace: 'nowrap', color: INK_SOFT }}>
                    {g.state === 'scheduled' && g.send_at ? `Scheduled for ${day(g.send_at)}` : day(g.sent_at ?? g.created_at)}
                  </td>
                  <td style={td}><Status g={g} /></td>
                  <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{paidText(g)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > shown && (
        <div className="mt-4">
          <button type="button" className="gv-acct-btn2" onClick={() => setShown((s) => s + PAGE)}>Show more</button>
        </div>
      )}
    </RaisedCard>
  );
}
