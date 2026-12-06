'use client';

// Gavelling staff → Data → Instagram Orders (marketing Store, gift 14, 6 Dec 2026).
// Every Instagram order an organiser places (order_social) waits here: the team
// reads the message and pictures, designs the pieces with the organiser by email,
// then marks the order in progress and posted. "Cancel and refund" gives the
// credits back to the conference. Reads admin_social_orders, writes
// admin_set_social_order; platform admins only, enforced by the functions.
// Raw errors are fine here (admin).

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Camera } from 'lucide-react';
import { NEU, NEU_GRADIENTS, OUTFIT, NeuCard, NeuIconDisc } from '@/components/neu';
import {
  adminSetSocialOrder, fetchAdminSocialOrders, signedSocialImageUrl, SOCIAL_STATUS_WORDS,
  type AdminSocialOrder, type SocialStatus,
} from '@/lib/marketing';

const TABS: { key: SocialStatus | null; label: string }[] = [
  { key: 'ordered', label: 'Waiting' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'posted', label: 'Posted' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: null, label: 'All' },
];

const BTN: CSSProperties = {
  fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, padding: '6px 12px', borderRadius: 10, cursor: 'pointer',
};

function fmtDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function SocialOrdersCard() {
  const [tab, setTab] = useState<SocialStatus | null>('ordered');
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [items, setItems] = useState<AdminSocialOrder[]>([]);
  const [waiting, setWaiting] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [list, open] = await Promise.all([
        fetchAdminSocialOrders(tab),
        tab === 'ordered' ? Promise.resolve(null) : fetchAdminSocialOrders('ordered'),
      ]);
      setItems(list);
      setWaiting(tab === 'ordered' ? list.length : (open?.length ?? null));
      setState('ready');
    } catch (e) {
      setMsg(errText(e));
      setState('error');
    }
  }, [tab]);

  useEffect(() => { void load(); }, [load]);

  async function setStatus(o: AdminSocialOrder, status: SocialStatus) {
    if (busyId) return;
    setBusyId(o.id);
    setMsg('');
    try {
      const a = await adminSetSocialOrder(o.id, status, null);
      if (a.ok === false) setMsg(typeof a.message === 'string' ? a.message : 'That did not work. Try again.');
      else if (typeof a.message === 'string' && a.message) setMsg(a.message);
      setConfirmId(null);
      await load();
    } catch (e) {
      setMsg(errText(e));
    } finally {
      setBusyId(null);
    }
  }

  async function openPicture(path: string) {
    // The tab is opened inside the click so a popup blocker lets it through; its address is set once signed.
    const tabWin = window.open('', '_blank');
    const url = await signedSocialImageUrl(path);
    if (!url) { tabWin?.close(); setMsg('That picture could not be opened.'); return; }
    if (tabWin) tabWin.location.href = url;
    else window.open(url, '_blank', 'noopener');
  }

  return (
    <NeuCard className="p-5">
      <div className="flex items-center gap-3 mb-4">
        <NeuIconDisc gradient={NEU_GRADIENTS.gold} icon={Camera} size={40} />
        <div>
          <h3 style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 18, color: NEU.ink }}>
            Instagram Orders{waiting !== null ? <span style={{ fontWeight: 600, color: NEU.inkSoft }}> · {waiting} waiting</span> : null}
          </h3>
          <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft }}>Agree the design with the organiser by email, then mark it posted. Cancelling returns the credits.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {TABS.map(t => (
          <button
            key={t.label}
            type="button"
            onClick={() => { setTab(t.key); setConfirmId(null); }}
            className="focus:outline-none"
            style={{ ...BTN, border: 'none', backgroundColor: tab === t.key ? '#1B3828' : 'rgba(27,56,40,0.07)', color: tab === t.key ? '#FFFFFF' : NEU.ink }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, marginBottom: 10, overflowWrap: 'anywhere' }}>{msg}</p>}

      {state === 'loading' && <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>Loading…</p>}
      {state === 'error' && <p style={{ fontFamily: OUTFIT, fontSize: 13, color: '#8B2020' }}>Could not load the orders.</p>}
      {state === 'ready' && items.length === 0 && <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>Nothing here.</p>}

      {state === 'ready' && items.length > 0 && (
        <div className="flex flex-col gap-3">
          {items.map(o => {
            const busy = busyId === o.id;
            const price = o.from_bundle ? 'included in a bundle' : `${o.credits} credits${o.full_credits > o.credits ? ' · 75% off' : ''}`;
            return (
              <div key={o.id} className="rounded-xl p-4" style={{ backgroundColor: '#FFFFFF', boxShadow: NEU.ring }}>
                <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, overflowWrap: 'anywhere' }}>
                  {o.slug ? (
                    <a href={`/conferences/${o.slug}`} target="_blank" rel="noopener" style={{ fontWeight: 700, color: NEU.ink, textDecoration: 'underline', textUnderlineOffset: 3 }}>
                      {o.acronym || o.conference}
                    </a>
                  ) : <strong style={{ color: NEU.ink }}>{o.acronym || o.conference}</strong>}
                  {o.is_demo ? <span style={{ marginLeft: 6, padding: '1px 7px', borderRadius: 6, background: 'rgba(27,56,40,0.08)', color: NEU.ink, fontWeight: 700, fontSize: 11 }}>Demo</span> : null}
                  {' · '}{fmtDate(o.created_at)} · {SOCIAL_STATUS_WORDS[o.status]}
                </p>
                <p style={{ fontFamily: OUTFIT, fontWeight: 800, fontSize: 16, color: NEU.ink, overflowWrap: 'anywhere', marginTop: 2 }}>
                  {o.label}{o.items_text ? <span style={{ fontWeight: 600, color: NEU.inkSoft }}> · {o.items_text}</span> : null}
                </p>
                <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, marginTop: 2 }}>{price}</p>
                <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.ink, marginTop: 6, overflowWrap: 'anywhere' }}>
                  {o.requested_by_name || 'Someone'}
                  {o.contact_email ? <> · <a href={`mailto:${o.contact_email}`} style={{ fontWeight: 700, color: NEU.ink, textDecoration: 'underline', textUnderlineOffset: 3 }}>{o.contact_email}</a></> : null}
                </p>
                <p style={{ fontFamily: OUTFIT, fontSize: 13.5, color: NEU.ink, marginTop: 8, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{o.message}</p>
                {o.admin_note ? <p style={{ fontFamily: OUTFIT, fontSize: 12.5, color: NEU.inkSoft, marginTop: 6 }}>Note: {o.admin_note}</p> : null}
                {o.images.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {o.images.map((path, ix) => (
                      <button
                        key={path}
                        type="button"
                        onClick={() => { void openPicture(path); }}
                        style={{ ...BTN, border: '1.5px solid rgba(27,56,40,0.25)', background: '#FFFFFF', color: NEU.ink }}
                      >
                        Picture {ix + 1}
                      </button>
                    ))}
                  </div>
                )}
                {o.status !== 'cancelled' && o.status !== 'posted' && (
                  confirmId === o.id ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 700, color: '#8B2020' }}>Cancel this order? {o.credits} credits go back to the conference.</span>
                      <button type="button" disabled={busy} onClick={() => void setStatus(o, 'cancelled')} style={{ ...BTN, border: 'none', color: '#FFFFFF', background: '#8B2020' }}>{busy ? 'Cancelling' : 'Yes'}</button>
                      <button type="button" disabled={busy} onClick={() => setConfirmId(null)} style={{ ...BTN, border: '1.5px solid #1C1410', background: '#FFFFFF', color: NEU.ink }}>Keep it</button>
                    </div>
                  ) : (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {o.status === 'ordered' && (
                        <button type="button" disabled={busy} onClick={() => void setStatus(o, 'in_progress')} style={{ ...BTN, border: 'none', color: '#FFFFFF', background: 'linear-gradient(90deg,#1B3828,#2A5A3C)' }}>Mark in progress</button>
                      )}
                      <button type="button" disabled={busy} onClick={() => void setStatus(o, 'posted')} style={{ ...BTN, border: 'none', color: '#FFFFFF', background: 'linear-gradient(90deg,#1B3828,#2A5A3C)' }}>Mark posted</button>
                      <button type="button" disabled={busy} onClick={() => setConfirmId(o.id)} style={{ ...BTN, border: '1.5px solid #8B2020', color: '#8B2020', background: '#FFFFFF' }}>Cancel and refund</button>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
    </NeuCard>
  );
}
