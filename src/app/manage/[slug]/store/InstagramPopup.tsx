'use client';

// InstagramPopup: the Instagram Packs pop-up of the marketing Store (gift 14, 6 Dec 2026; boards SocialPopup1
// to 3 of the canvas "Advent Gifts 8 to 20"). One pop-up, three steps that replace each other, never a second
// modal: 1 pick a piece or a social bundle, 2 tell us what you want (message and pictures), 3 order received.
// Every price comes from marketing_catalog; the order is order_social through the Store's useStoreBuy, so a
// conference short of credits gets the credits pop-up for exactly the difference and the order runs once more.
// With an entitlement (a bundle's Instagram pieces) it opens at step 2 and the order is free. The database
// emails the team; the client sends nothing.

import { useState } from 'react';
import { ArrowLeft, Check, Film, Images, Square } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { OUTFIT } from '@/components/neu';
import { PurchaseShell, ErrorLine, GoldButton, CREAM, FOREST, INK, INK_SOFT } from '@/components/purchase/purchaseKit';
import {
  orderSocial, type Entitlement, type MarketingCatalog, type SocialOffer, type SocialPackage,
} from '@/lib/marketing';
import InstagramBrief, { type BriefValue } from './InstagramBrief';
import { credits as creditsWord, useStoreBuy, type StoreAnswer } from './storeApi';
import { SalePrice, WINE } from './storeKit';

const PIECE_NOTE: Record<string, string> = { story: 'Up for 24 hours', post: 'Stays on our grid', reel: 'A short video' };
const PIECE_ICON = { story: Images, post: Square, reel: Film } as const;

const CSS = `
.gv-buy-panel.gv-ig{max-width:640px;min-height:0}
.gv-buy-panel.gv-ig .gv-buy-body{flex-direction:column}
.gv-buy-panel.gv-ig .gv-buy-left{flex:1 1 auto;gap:16px;padding:30px 28px 0}
.gv-ig-title{margin:0;font-family:${OUTFIT};font-size:26px;font-weight:900;letter-spacing:-0.02em;color:${INK};padding-right:40px}
.gv-ig-line{margin:4px 0 0;font-size:14.5px;line-height:1.5;color:${INK_SOFT}}
.gv-ig-gift{margin:0;padding:9px 12px;border-radius:10px;background:rgba(158,42,43,.08);color:${WINE};font-size:13.5px;font-weight:700;line-height:1.4}
.gv-ig-pieces{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.gv-ig-piece{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:14px;border-radius:14px;border:1.5px solid rgba(27,56,40,0.22);background:#FFFFFF;cursor:pointer;text-align:left;font-family:${OUTFIT};color:${INK}}
.gv-ig-piece:hover{border-color:${FOREST}}
.gv-ig-piece:focus{outline:none}
.gv-ig-piece:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-ig-piece[aria-checked="true"]{border-color:${FOREST};box-shadow:inset 0 0 0 1.5px ${FOREST};background:rgba(27,56,40,0.05)}
.gv-ig-piece b{font-size:16px;font-weight:800}
.gv-ig-piece small{font-size:12.5px;color:${INK_SOFT}}
.gv-ig-rows{display:flex;flex-direction:column;gap:8px}
.gv-ig-row{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:12px;border:1.5px solid rgba(27,56,40,0.22);background:#FFFFFF;cursor:pointer;text-align:left;font-family:${OUTFIT};color:${INK}}
.gv-ig-row:hover{border-color:${FOREST}}
.gv-ig-row:focus{outline:none}
.gv-ig-row:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-ig-row[aria-checked="true"]{border-color:${FOREST};box-shadow:inset 0 0 0 1.5px ${FOREST};background:rgba(27,56,40,0.05)}
.gv-ig-radio{flex:none;width:18px;height:18px;border-radius:50%;border:2px solid rgba(27,56,40,0.4);display:grid;place-items:center}
.gv-ig-row[aria-checked="true"] .gv-ig-radio{border-color:${FOREST}}
.gv-ig-row[aria-checked="true"] .gv-ig-radio::after{content:'';width:8px;height:8px;border-radius:50%;background:${FOREST}}
.gv-ig-row-main{flex:1 1 auto;min-width:0}
.gv-ig-row-main b{display:block;font-size:15px;font-weight:800}
.gv-ig-row-main small{display:block;font-size:12.5px;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-ig-row-price{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:2px;text-align:right}
.gv-ig-row-price small{font-size:12px;color:${INK_SOFT}}
.gv-ig-back{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;min-height:36px;padding:0 10px 0 6px;border:none;border-radius:10px;background:transparent;color:${FOREST};font-family:${OUTFIT};font-size:13.5px;font-weight:700;cursor:pointer}
.gv-ig-back:hover{background:rgba(27,56,40,0.06)}
.gv-ig-back:focus{outline:none}
.gv-ig-back:focus-visible{outline:2px solid ${FOREST};outline-offset:2px}
.gv-ig-foot{position:sticky;bottom:0;margin:4px -28px 0;padding:14px 28px 22px;background:${CREAM};border-top:1px solid rgba(27,56,40,0.12);display:flex;flex-direction:column;gap:10px;z-index:2}
.gv-ig-sum{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.gv-ig-sum small{font-size:13px;color:${INK_SOFT}}
.gv-buy-panel.gv-ig .gv-buy-gold{text-transform:none;letter-spacing:0.01em}
.gv-ig-done{display:flex;flex-direction:column;align-items:center;text-align:center;gap:12px;padding:20px 0 6px}
.gv-ig-disc{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;background:${FOREST};color:#EED98A}
.gv-ig-btns{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
@media (max-width:743px){
  .gv-buy-panel.gv-ig .gv-buy-left{padding:22px 16px 0}
  .gv-ig-foot{margin:4px -16px 0;padding:12px 16px calc(16px + env(safe-area-inset-bottom))}
  .gv-ig-pieces{grid-template-columns:1fr}
  .gv-ig-piece{flex-direction:row;align-items:center;flex-wrap:wrap}
  .gv-ig-title{font-size:22px}
}
`;

type Step = 'pick' | 'write' | 'done';

export default function InstagramPopup({
  conferenceId, conferenceName, catalog, entitlement = null, conferenceCredits, yourCredits, onClose, onOrdered, onSeeOrder,
}: {
  conferenceId: string;
  conferenceName: string;
  catalog: MarketingCatalog;
  entitlement?: Entitlement | null;
  conferenceCredits: number;
  yourCredits: number;
  onClose: () => void;
  onOrdered: () => void;
  onSeeOrder: () => void;
}) {
  const { user } = useAuth();
  const pieces = catalog.social.filter((s) => !s.is_bundle);
  const bundles = catalog.social.filter((s) => s.is_bundle);
  const [step, setStep] = useState<Step>(entitlement ? 'write' : 'pick');
  const [pkg, setPkg] = useState<SocialPackage | null>(pieces.find((p) => p.package === 'post')?.package ?? pieces[0]?.package ?? bundles[0]?.package ?? null);
  // The message and pictures live in the shared brief (InstagramBrief, prompt 52), which reports them here.
  const [brief, setBrief] = useState<BriefValue>({ message: '', images: [], uploading: false, ready: false });
  const [err, setErr] = useState('');
  const { busy, run, ownOffer, acceptOwn } = useStoreBuy(yourCredits);

  const chosen: SocialOffer | null = catalog.social.find((s) => s.package === pkg) ?? null;
  const free = !!entitlement;
  const label = free ? (entitlement?.items_text || 'Your Instagram pieces') : (chosen?.label ?? '');
  const uploading = brief.uploading;
  const msgOk = brief.ready;

  const order = () => {
    if (busy || uploading || !msgOk || (!free && !pkg)) return;
    setErr('');
    const call = async (topUp: boolean) => (await orderSocial({
      conferenceId, pkg: (pkg ?? 'post') as SocialPackage, message: brief.message.trim(), images: brief.images, topUp, entitlementId: entitlement?.id ?? null,
    })) as StoreAnswer;
    run(call, {
      onDone: () => { setStep('done'); onOrdered(); },
      onRefused: (m) => setErr(m),
    });
  };

  const price = chosen?.price ?? 0;

  return (
    <PurchaseShell tone="light" label="Instagram Packs" onClose={onClose} testId="store-instagram" panelClass="gv-st-pop gv-ig">
      <style>{CSS}</style>
      <div className="gv-buy-left">
        {step === 'pick' ? (
          <>
            <div>
              <h2 className="gv-ig-title">Instagram Packs</h2>
              <p className="gv-ig-line">We design every piece with you, in Gavelling&apos;s style, and post it on our Instagram.</p>
            </div>
            {catalog.sale.open ? <p className="gv-ig-gift">Gift 14: everything here is 75% off, once for this conference</p> : null}
            {pieces.length > 0 ? (
              <>
                <h3 className="gv-buy-rtitle">One piece</h3>
                <div className="gv-ig-pieces" role="radiogroup" aria-label="One piece">
                  {pieces.map((p) => {
                    const Icon = PIECE_ICON[p.package as keyof typeof PIECE_ICON] ?? Square;
                    return (
                      <button key={p.package} type="button" role="radio" aria-checked={pkg === p.package} className="gv-ig-piece" onClick={() => { setPkg(p.package); setErr(''); }}>
                        <Icon size={22} strokeWidth={1.6} aria-hidden style={{ color: FOREST }} />
                        <b>{p.label}</b>
                        <small>{PIECE_NOTE[p.package] ?? p.items_text}</small>
                        <SalePrice price={p.price} credits={p.credits} size={16} pct={catalog.sale.pct} />
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
            {bundles.length > 0 ? (
              <>
                <h3 className="gv-buy-rtitle" style={{ marginTop: 6 }}>Bundles</h3>
                <div className="gv-ig-rows" role="radiogroup" aria-label="Bundles">
                  {bundles.map((b) => (
                    <button key={b.package} type="button" role="radio" aria-checked={pkg === b.package} className="gv-ig-row" onClick={() => { setPkg(b.package); setErr(''); }}>
                      <span className="gv-ig-radio" aria-hidden />
                      <span className="gv-ig-row-main">
                        <b>{b.label}</b>
                        <small>{b.items_text}</small>
                      </span>
                      <span className="gv-ig-row-price">
                        <SalePrice price={b.price} credits={b.credits} size={16} pct={catalog.sale.pct} />
                        {b.alone ? <small>{b.alone} credits bought one by one</small> : null}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : null}
            <div className="gv-ig-foot">
              <GoldButton onClick={() => { if (pkg) setStep('write'); }} disabled={!pkg}>Next: tell us what you want</GoldButton>
            </div>
          </>
        ) : step === 'write' ? (
          <>
            {!free ? (
              <button type="button" className="gv-ig-back" onClick={() => { setStep('pick'); setErr(''); }}>
                <ArrowLeft size={16} strokeWidth={1.8} aria-hidden />
                Back
              </button>
            ) : null}
            <div>
              <h2 className="gv-ig-title">Tell Us What You Want</h2>
              <p className="gv-ig-line">
                {label} for {conferenceName}. We email you at <b style={{ color: INK }}>{user?.email ?? 'your account email'}</b> within 2 days to agree the design and when it goes up.
              </p>
            </div>
            <InstagramBrief conferenceId={conferenceId} onChange={(v) => { setBrief(v); setErr(''); }} />
            <div className="gv-ig-foot">
              <div className="gv-ig-sum">
                {free ? (
                  <span style={{ fontSize: 15, fontWeight: 800, color: FOREST }}>Included in your bundle</span>
                ) : chosen ? (
                  <>
                    <SalePrice price={chosen.price} credits={chosen.credits} size={22} pct={catalog.sale.pct} />
                    <small>From your {conferenceCredits.toLocaleString('en-US')} conference credits</small>
                  </>
                ) : null}
              </div>
              {err ? <ErrorLine>{err}</ErrorLine> : null}
              {ownOffer !== null && (
                <p className="gv-buy-note">The conference is short by {creditsWord(ownOffer)}. <button type="button" onClick={acceptOwn}>Use {ownOffer} of your own</button> and order now.</p>
              )}
              <GoldButton onClick={order} busy={busy} busyText="Ordering…" disabled={!msgOk || uploading || (!free && !chosen)}>
                {free ? 'Order, included in your bundle' : `Order for ${price} credits`}
              </GoldButton>
            </div>
          </>
        ) : (
          <div className="gv-ig-done" style={{ paddingBottom: 26 }}>
            <span className="gv-ig-disc" aria-hidden><Check size={34} strokeWidth={2.2} /></span>
            <h2 className="gv-ig-title" style={{ paddingRight: 0 }}>Order Received</h2>
            <p className="gv-ig-line" style={{ maxWidth: 440 }}>
              We have received your message. We will email you within 2 days to agree on the design and the date it goes up.
            </p>
            <div className="gv-ig-btns">
              <button type="button" className="gv-st-btn gv-st-forest" onClick={onSeeOrder}>See your order</button>
              <button type="button" className="gv-st-btn gv-st-outline" onClick={onClose}>Back to the Store</button>
            </div>
          </div>
        )}
      </div>
    </PurchaseShell>
  );
}
