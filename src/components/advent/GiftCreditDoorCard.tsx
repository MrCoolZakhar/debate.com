'use client';

// Gift 8 of the advent calendar (Christian, 6 Dec 2026): A Credit to Give. Opening it gives the person a
// ready-to-send 1-credit gift (a draft in gifts, source platform, listed as Ready in Gifts and Codes); the
// database cancels an unsent one at 00:00 UTC 25 Dec. "Send it to a friend" closes the calendar first
// (a pop-up never opens on top of another), then opens Send a Gift with this credit. Every mount reads the
// person's draw again, so a gift sent from Gifts and Codes shows as sent here. Design canvas "Advent Gifts
// 8 to 20", gift 8 boards. Never odds, limits or counts.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CircleCheck, Gift } from 'lucide-react';
import GiftVoucher from '@/components/gifts/GiftVoucher';
import { openGiftPopup } from '@/lib/giftVouchers';
import { GIFT_CREDIT_DOOR, fetchMyAdventDays, type AdventDraw, type GiftCreditDoor } from '@/lib/advent';
import { GiftFrame, TermsLine } from './giftCardFrame';

const RED = '#C21E2C';
const RIBBON = 'linear-gradient(90deg, #A81F2B, #D52B39 40%, #E4505C 60%, #D52B39)';

function Bow() {
  return (
    <svg width="120" height="90" viewBox="0 0 120 90" aria-hidden>
      <path d="M60 44 C38 14 8 14 10 34 C12 52 40 54 60 46 Z" fill="#D52B39" />
      <path d="M58 44 C40 26 22 26 22 36 C22 46 42 48 58 45 Z" fill="#8E1420" />
      <path d="M60 44 C82 14 112 14 110 34 C108 52 80 54 60 46 Z" fill="#D52B39" />
      <path d="M62 44 C80 26 98 26 98 36 C98 46 78 48 62 45 Z" fill="#8E1420" />
      <path d="M54 50 L40 86 L50 82 L58 88 L60 52 Z" fill="#D52B39" />
      <path d="M66 50 L80 86 L70 82 L62 88 L60 52 Z" fill="#A81F2B" />
      <rect x="51" y="36" width="18" height="18" rx="5" fill="#E4505C" />
    </svg>
  );
}

function Ribbons() {
  return (
    <>
      {/* Two vertical ribbons behind the voucher column, a horizontal one near the bottom, the bow where they cross. */}
      <span style={{ position: 'absolute', top: 0, bottom: 0, left: 'calc(30px + 235px - 21px)', width: 16, background: RIBBON }} className="gf8-rv" />
      <span style={{ position: 'absolute', top: 0, bottom: 0, left: 'calc(30px + 235px + 5px)', width: 16, background: RIBBON }} className="gf8-rv" />
      <span style={{ position: 'absolute', left: 0, right: 0, bottom: 14, height: 18, background: 'linear-gradient(180deg, #A81F2B, #D52B39 40%, #E4505C 60%, #D52B39)' }} />
      <span style={{ position: 'absolute', left: 'calc(30px + 235px - 60px)', bottom: -22 }} className="gf8-bow"><Bow /></span>
    </>
  );
}

const CSS = `
@media (max-width:759px){.gf8-rv{left:calc(50% - 21px)!important}.gf8-rv+.gf8-rv{left:calc(50% + 5px)!important}.gf8-bow{left:calc(50% - 60px)!important}}
.gf8 .gf-body{padding-bottom:44px}
.gf8-v{position:relative}
/* The opening moment: a small forest box, the lid tips off, the voucher rises out and comes to you. */
.gf8-box{position:absolute;left:50%;bottom:12%;width:150px;height:110px;margin-left:-75px}
.gf8-box-base{position:absolute;left:0;right:0;bottom:0;height:86px;border-radius:8px;background:linear-gradient(160deg,#245039,#163020);box-shadow:0 14px 26px rgba(0,0,0,.45)}
.gf8-box-lid{position:absolute;left:-8px;right:-8px;bottom:80px;height:30px;border-radius:6px;background:linear-gradient(160deg,#2B5A41,#1B3828);transform-origin:10% 100%;animation:gf8Lid 400ms ease-in both}
.gf8-box-rib{position:absolute;top:0;bottom:0;width:10px;background:${RIBBON}}
.gf8-box-bow{position:absolute;left:50%;bottom:100px;margin-left:-30px;width:60px;transform:scale(.5);transform-origin:50% 100%;animation:gf8Bow 400ms ease-in both}
@keyframes gf8Bow{to{transform:translate(70px,-60px) rotate(38deg) scale(.5);opacity:0}}
@keyframes gf8Lid{to{transform:translate(70px,-60px) rotate(38deg);opacity:0}}
.gf8-rise{position:absolute;left:50%;top:56%;z-index:1;transform:translate(-50%,-10%) scale(.35) rotate(-10deg);opacity:0;animation:gf8Rise 900ms cubic-bezier(.2,.9,.3,1.1) 400ms both}
@keyframes gf8Rise{0%{opacity:0;transform:translate(-50%,40%) scale(.35) rotate(-10deg)}15%{opacity:1}100%{opacity:1;transform:translate(-50%,-20%) scale(1) rotate(-3deg)}}
.gf8-v.gone{opacity:.55;filter:saturate(.3)}
.gf8-sent{position:absolute;left:26px;right:26px;top:64px;bottom:62px;z-index:4;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:4px;color:#FFF8EE;background:linear-gradient(135deg,${RED},#A81F2B);border-radius:10px}
.gf8-sent b{font-size:40px;font-weight:900;line-height:1}
.gf8-sent small{font-size:11px;font-weight:800;letter-spacing:.14em}
@media (max-width:759px){.gf8-sent{left:20px;right:20px;top:48px;bottom:46px}.gf8-sent b{font-size:30px}}
`;

function Opening({ narrow }: { narrow: boolean }) {
  return (
    <>
      <div className="gf8-box">
        <span className="gf8-box-base">
          <span className="gf8-box-rib" style={{ left: 'calc(50% - 15px)' }} />
          <span className="gf8-box-rib" style={{ left: 'calc(50% + 5px)' }} />
        </span>
        <span className="gf8-box-lid">
          <span className="gf8-box-rib" style={{ left: 'calc(50% - 7px)' }} />
          <span className="gf8-box-rib" style={{ left: 'calc(50% + 13px)' }} />
        </span>
        <span className="gf8-box-bow"><Bow /></span>
      </div>
      <div className="gf8-rise">
        <GiftVoucher kind="credits" amount={1} color={RED} title={null} message="Merry Christmas" sender="Gavelling" size={narrow ? 'sm' : 'lg'} notchBg="#1E3F2C" />
      </div>
    </>
  );
}

export default function GiftCreditDoorCard({ draw, onClose, intro = false }: { draw: AdventDraw; onClose: () => void; intro?: boolean }) {
  const [gc, setGc] = useState<GiftCreditDoor>(() => draw.giftCredit ?? { giftId: null, state: 'ready', to: null, expiresAt: '2026-12-25T00:00:00Z' });
  const [narrow, setNarrow] = useState(false);

  // Read the draw again on every mount: a gift sent from Gifts and Codes shows as sent here.
  useEffect(() => {
    if (draw.preview) return undefined;
    let cancelled = false;
    void fetchMyAdventDays().then((days) => {
      const d = days?.find((x) => x.day === GIFT_CREDIT_DOOR && x.kind === 'gift_credit');
      if (!cancelled && d?.giftCredit) setGc(d.giftCredit);
    });
    return () => { cancelled = true; };
  }, [draw.preview]);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 759px)');
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  /** Close the calendar first, then open Send a Gift (a pop-up never opens on top of another). */
  const thenGift = (req: Parameters<typeof openGiftPopup>[0]) => {
    onClose();
    window.setTimeout(() => openGiftPopup(req), 60);
  };

  const sent = gc.state === 'sent';
  const gone = gc.state === 'expired';
  const toLine = sent ? (gc.to ? `To ${gc.to}` : null) : 'Merry Christmas';
  const voucher = (
    <div className={`gf8-v${!sent && !gone ? ' gf-float' : ''}${gone ? ' gone' : ''}`}>
      <GiftVoucher
        kind="credits"
        amount={1}
        color={RED}
        title={null}
        message={toLine}
        sender={sent ? 'Merry Christmas' : 'Gavelling'}
        size={narrow ? 'sm' : 'lg'}
        notchBg="#1E3F2C"
      />
      {sent ? (
        <span className="gf8-sent" aria-hidden style={{ paddingLeft: 4 }}>
          <CircleCheck size={narrow ? 44 : 64} strokeWidth={1.6} />
          <b>Gift sent</b>
          <small>1 GAVELLING CREDIT</small>
        </span>
      ) : null}
    </div>
  );

  const gold = { background: '#EED98A', color: '#2A2205', boxShadow: '0 4px 0 #B9A24B' };
  const ring = { color: '#FFF8EE', boxShadow: 'inset 0 0 0 2px rgba(255,248,238,.7)' };

  return (
    <>
      <style>{CSS}</style>
      <GiftFrame
        background="radial-gradient(85% 75% at 28% 45%, #245039 0%, #1B3828 55%, #0F2318 100%)"
        ink="#FFF8EE"
        eyebrow="GIFT 8 · GIFT DAY"
        eyebrowColor="#EED98A"
        title="A Credit to"
        accent="Give"
        accentColor="#EED98A"
        deco={<Ribbons />}
        className="gf8"
        intro={intro ? <Opening narrow={narrow} /> : null}
        introName={{ eyebrow: 'GIFT 8', name: 'A Credit to Give' }}
        visual={voucher}
        panelStyle={{ background: '#1B3828' }}
      >
        {gone ? (
          <>
            <p className="av-px" style={{ color: '#EED98A' }}>A CREDIT TO GIVE</p>
            <h3 className="gf-h">This credit has gone</h3>
            <p className="gf-p" style={{ color: '#D6E6DA' }}>It was not sent by 25 December.</p>
            <div className="gf-btns">
              <Link className="gf-btn" href="/account/manage/gifts" onClick={onClose} style={gold}>See your gifts</Link>
            </div>
          </>
        ) : sent ? (
          <>
            <p className="av-px" style={{ color: '#EED98A' }}>SENT</p>
            <h3 className="gf-h">{gc.to ? `Your credit is on its way to ${gc.to}` : 'Your credit is on its way to your friend'}</h3>
            <p className="gf-p" style={{ color: '#D6E6DA' }}>We emailed them. You can see when they open it in Gifts and Codes.</p>
            <div className="gf-btns">
              <button type="button" className="gf-btn" style={gold} onClick={() => thenGift({ kind: 'credits' })}>
                <Gift size={18} strokeWidth={1.8} aria-hidden />
                Send another gift
              </button>
              <Link className="gf-btn ghost" href="/account/manage/gifts" onClick={onClose} style={ring}>See your gifts</Link>
            </div>
          </>
        ) : (
          <>
            <p className="av-px" style={{ color: '#EED98A' }}>A CREDIT TO GIVE</p>
            <h3 className="gf-h">We gave you 1 credit for a friend</h3>
            <p className="gf-p" style={{ color: '#D6E6DA' }}>
              Send it to any friend by email, or to any account on Gavelling. When they open it, the credit is added to their account automatically.
            </p>
            <div className="gf-btns">
              <button type="button" className="gf-btn" style={gold} onClick={() => thenGift(gc.giftId ? { draftGiftId: gc.giftId } : { kind: 'credits' })}>
                <Gift size={18} strokeWidth={1.8} aria-hidden />
                Send it to a friend
              </button>
              <button type="button" className="gf-btn ghost" style={ring} onClick={() => thenGift({ kind: 'credits' })}>Buy more gifts</button>
            </div>
            <p className="gf-small" style={{ color: '#B9CDBF' }}>It waits in Gifts and Codes. Send it by 25 December.</p>
          </>
        )}
        <TermsLine id="gift-day" />
      </GiftFrame>
    </>
  );
}
