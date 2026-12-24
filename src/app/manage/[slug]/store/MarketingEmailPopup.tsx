'use client';

// The Email Packs pop-up (prompt 44, gift 14; design canvas "Advent Gifts 8 to 20", board EmailPopup1).
// Step 1 "Email Packs": one email (your city, your country, the whole world) or an email bundle with a
// spotlight; every price comes from marketing_catalog (the gift 14 sale price in wine, the full one struck).
// Step 2 "Write Your Email": the shared AnnouncementForm, sent through request_paid_announcement with the
// Store's useStoreBuy (a short buy opens the credits pop-up and runs once more). A bundle goes back to the Store,
// which opens the spotlight pop-up in bundle mode. An unused email entitlement ("Ready to use") opens straight
// at step 2 and is free. One pop-up, steps replace each other. No reach numbers anywhere (owner rule).

import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { notifyOk } from '@/lib/appNotify';
import { OUTFIT } from '@/components/neu';
import { PurchaseShell, Eyebrow, ErrorLine, GoldButton, INK, INK_SOFT } from '@/components/purchase/purchaseKit';
import { requestMarketingEmail, type EmailOffer, type EmailScope, type Entitlement, type MarketingBundle, type MarketingCatalog } from '@/lib/marketing';
import AnnouncementForm from '../communications/AnnouncementForm';
import { credits as creditsWord, useStoreBuy, weeksLabel, type StoreAnswer } from './storeApi';
import { SalePrice, WINE } from './storeKit';
import { LIGHT_CHIP_CSS } from './SponsorshipPopup';

const SCOPE_TITLE: Record<EmailScope, string> = { city: 'Your city', country: 'Your country', world: 'The whole world' };
const PLACE_NAME: Record<string, string> = { banner: 'Banner', homepage: 'Homepage', explore: 'Explore', region: 'Region', country: 'Country' };
const PLACE_ORDER = ['banner', 'homepage', 'explore', 'region', 'country'];

const CSS = `
.gv-me-rows{display:flex;flex-direction:column;gap:8px}
.gv-me-row{display:flex;align-items:flex-start;gap:12px;width:100%;padding:12px 14px;border-radius:14px;border:1.5px solid rgba(27,56,40,0.2);background:#FFFFFF;text-align:left;font-family:${OUTFIT};color:${INK};cursor:pointer;transition:border-color 140ms ease,background-color 140ms ease}
.gv-me-row:hover:not([aria-disabled="true"]){border-color:#1B3828}
.gv-me-row:focus{outline:none}
.gv-me-row:focus-visible{outline:2px solid #1B3828;outline-offset:2px}
.gv-me-row[aria-checked="true"]{border-color:#1B3828;box-shadow:inset 0 0 0 1.5px #1B3828;background:rgba(27,56,40,0.05)}
.gv-me-row[aria-disabled="true"]{cursor:default;opacity:.55}
.gv-me-dot{flex:none;width:20px;height:20px;margin-top:2px;border-radius:50%;border:2px solid rgba(27,56,40,0.4);display:grid;place-items:center;color:#FFFFFF}
.gv-me-row[aria-checked="true"] .gv-me-dot{background:#1B3828;border-color:#1B3828}
.gv-me-main{flex:1 1 auto;min-width:0}
.gv-me-name{display:block;font-size:15px;font-weight:800}
.gv-me-line{display:block;margin-top:2px;font-size:13px;line-height:1.45;color:${INK_SOFT};overflow-wrap:anywhere}
.gv-me-price{flex:none;text-align:right}
.gv-me-back{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;background:none;border:none;padding:4px 0;font-family:${OUTFIT};font-size:14px;font-weight:700;color:${INK};cursor:pointer}
.gv-me-back:focus{outline:none}
.gv-me-back:focus-visible{outline:2px solid #1B3828;outline-offset:2px;border-radius:4px}
.gv-me-sale{margin:0;padding:9px 12px;border-radius:10px;background:rgba(158,42,43,.08);color:${WINE};font-size:13.5px;font-weight:700;line-height:1.4}
.gv-me-photo{display:none}
@media (min-width:900px){.gv-me-photo{display:block;width:100%;height:220px;object-fit:cover;border-radius:16px}}
`;

type Choice = { kind: 'email'; offer: EmailOffer } | { kind: 'bundle'; bundle: MarketingBundle } | null;

function bundleParts(b: MarketingBundle): string[] {
  const parts = PLACE_ORDER.filter(p => b.spec[p]).map(p => `${weeksLabel(b.spec[p])} ${PLACE_NAME[p]} Spotlight`);
  if (b.email_scope === 'world') parts.push('an email to the whole world');
  if (b.email_scope === 'country') parts.push('an email to your country');
  if (b.social_text) parts.push(b.social_text);
  if (b.unlimited_email) parts.push('unlimited bulk email');
  return parts;
}

/** The parts joined, only the line's first letter capitalised. */
function partsLine(b: MarketingBundle): string {
  const line = bundleParts(b).join(', ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function offerLine(o: EmailOffer): string {
  if (!o.available) return o.target ?? 'Not available for this conference';
  if (o.scope === 'world') return 'Every MUNer on our list';
  return `MUNers who took part in a conference in ${o.target ?? (o.scope === 'city' ? 'your city' : 'your country')}`;
}

export default function MarketingEmailPopup({ conference, catalog, entitlement = null, conferenceCredits, yourCredits, onClose, onSent, onPickBundle }: {
  conference: { id: string; slug: string; full_name: string; acronym: string | null };
  catalog: MarketingCatalog;
  entitlement?: Entitlement | null;
  conferenceCredits: number;
  yourCredits: number;
  onClose: () => void;
  onSent: () => void;
  onPickBundle: (b: MarketingBundle) => void;
}) {
  const fromEntitlement = !!entitlement && entitlement.kind === 'email' && !!entitlement.scope;
  const [step, setStep] = useState<'pick' | 'write'>(fromEntitlement ? 'write' : 'pick');
  const [choice, setChoice] = useState<Choice>(() => {
    if (!fromEntitlement) return null;
    const offer = catalog.email.find(o => o.scope === entitlement!.scope);
    return offer ? { kind: 'email', offer } : null;
  });
  const [err, setErr] = useState('');
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const { busy, run, ownOffer, acceptOwn } = useStoreBuy(yourCredits);

  const sale = catalog.sale;
  const emailBundles = catalog.bundles.filter(b => b.group === 'email');
  const scope: EmailScope = choice?.kind === 'email' ? choice.offer.scope : (entitlement?.scope ?? 'world');
  const offer = choice?.kind === 'email' ? choice.offer : catalog.email.find(o => o.scope === scope) ?? null;
  const cityOffer = catalog.email.find(o => o.scope === 'city');
  const countryOffer = catalog.email.find(o => o.scope === 'country');
  const city = cityOffer?.available ? cityOffer.target : null;
  const country = countryOffer?.available ? countryOffer.target : null;

  const next = () => {
    if (!choice) return;
    if (choice.kind === 'bundle') { onPickBundle(choice.bundle); return; }
    setErr('');
    setFieldError(null);
    setStep('write');
  };

  const send = (v: { heading: string; body: string; buttonLabel: string; buttonUrl: string }) => {
    setErr('');
    setFieldError(null);
    run(
      async (topUp) => (await requestMarketingEmail({
        conferenceId: conference.id, scope, heading: v.heading, body: v.body, buttonLabel: v.buttonLabel, buttonUrl: v.buttonUrl,
        topUp, entitlementId: fromEntitlement ? entitlement!.id : null,
      })) as unknown as StoreAnswer,
      {
        onDone: (a) => {
          notifyOk(typeof a.message === 'string' ? a.message : 'Sent for review', 'store');
          onSent();
          onClose();
        },
        onRefused: (message, a) => {
          if (a.need_credits) return; // the credits pop-up or the "use your own" offer handles it
          if (typeof a.field === 'string') setFieldError({ field: a.field, message });
          else setErr(message);
        },
      },
    );
  };

  const saleLine = sale.open ? <p className="gv-me-sale">Gift 14: everything here is 75% off, once for this conference</p> : null;

  const left = (
    <div className="gv-buy-left">
      {step === 'write' && !fromEntitlement ? (
        <button type="button" className="gv-me-back" onClick={() => { setStep('pick'); setErr(''); setFieldError(null); }}>
          <ArrowLeft size={16} strokeWidth={2.2} aria-hidden />Back
        </button>
      ) : null}
      <div>
        <h2 className="gv-buy-title"><span className="gv-buy-title-text">{step === 'pick' ? 'Email Packs' : 'Write Your Email'}</span></h2>
        <p className="gv-buy-sub">
          {step === 'pick'
            ? 'A newsletter about your conference, sent by Gavelling to MUNers who chose to hear about conferences. We check every email before it goes out.'
            : 'Plain words only. Links and email addresses go next to the button, not in the text.'}
        </p>
      </div>
      {step === 'pick' ? saleLine : null}
      {step === 'pick' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="gv-me-photo" src="/store/email-packs.jpg" alt="" loading="lazy" />
      ) : null}
      {step === 'write' && offer ? (
        <div className="gv-buy-balance">
          <Eyebrow>Who gets it</Eyebrow>
          <p style={{ margin: 0, fontFamily: OUTFIT, fontSize: 16, fontWeight: 800, color: INK }}>{SCOPE_TITLE[offer.scope]}</p>
          <p style={{ margin: '4px 0 0', fontFamily: OUTFIT, fontSize: 13.5, lineHeight: 1.45, color: INK_SOFT }}>{offerLine(offer)}</p>
          <p style={{ margin: '10px 0 0', fontFamily: OUTFIT, fontSize: 14 }}>
            {fromEntitlement
              ? <b>Included in your {entitlement!.source_label ?? 'bundle'}</b>
              : <SalePrice price={offer.price} credits={offer.credits} pct={sale.pct} size={22} />}
          </p>
          {!fromEntitlement ? (
            <p style={{ margin: '6px 0 0', fontFamily: OUTFIT, fontSize: 12.5, color: INK_SOFT }}>From your {creditsWord(conferenceCredits)} conference credits</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <PurchaseShell tone="light" label={step === 'pick' ? 'Email Packs' : 'Write your email'} onClose={onClose} testId="store-email-packs" panelClass="gv-st-pop">
      <style>{LIGHT_CHIP_CSS}</style>
      <style>{CSS}</style>
      {left}
      <div className="gv-buy-right">
        {step === 'pick' ? (
          <>
            <h3 className="gv-buy-rtitle">One Email</h3>
            <div className="gv-me-rows" role="radiogroup" aria-label="One email">
              {catalog.email.map(o => {
                const on = choice?.kind === 'email' && choice.offer.scope === o.scope;
                return (
                  <button
                    key={o.scope}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-disabled={!o.available || undefined}
                    className="gv-me-row"
                    onClick={() => { if (o.available) setChoice({ kind: 'email', offer: o }); }}
                  >
                    <span className="gv-me-dot" aria-hidden>{on ? <Check size={12} strokeWidth={3.2} /> : null}</span>
                    <span className="gv-me-main">
                      <span className="gv-me-name">{SCOPE_TITLE[o.scope] ?? o.label}</span>
                      <span className="gv-me-line">{offerLine(o)}</span>
                    </span>
                    <span className="gv-me-price"><SalePrice price={o.price} credits={o.credits} pct={sale.pct} size={16} /></span>
                  </button>
                );
              })}
            </div>
            {emailBundles.length > 0 ? (
              <>
                <h3 className="gv-buy-rtitle" style={{ marginTop: 6 }}>With a Spotlight</h3>
                <div className="gv-me-rows" role="radiogroup" aria-label="With a spotlight">
                  {emailBundles.map(b => {
                    const on = choice?.kind === 'bundle' && choice.bundle.kind === b.kind;
                    return (
                      <button key={b.kind} type="button" role="radio" aria-checked={on} className="gv-me-row" onClick={() => setChoice({ kind: 'bundle', bundle: b })}>
                        <span className="gv-me-dot" aria-hidden>{on ? <Check size={12} strokeWidth={3.2} /> : null}</span>
                        <span className="gv-me-main">
                          <span className="gv-me-name">{b.label}</span>
                          <span className="gv-me-line">{partsLine(b)}</span>
                        </span>
                        <span className="gv-me-price">
                          <SalePrice price={b.price} credits={b.credits} pct={sale.pct} size={16} />
                          {b.alone ? <span className="gv-me-line">{b.alone} credits bought one by one</span> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
            {err ? <ErrorLine>{err}</ErrorLine> : null}
            <GoldButton onClick={next} disabled={!choice}>
              {choice?.kind === 'bundle' ? 'Next: pick the dates' : 'Next: write your email'}
            </GoldButton>
          </>
        ) : (
          <AnnouncementForm
            conferenceName={conference.full_name}
            acronym={conference.acronym}
            slug={conference.slug}
            scope={scope}
            city={city}
            country={country}
            busy={busy}
            blocked={!fromEntitlement && !!offer && !offer.available}
            submitLabel={fromEntitlement ? 'Send for review, included in your bundle' : offer ? `Send for review · ${creditsWord(offer.price)}` : 'Send for review'}
            busyLabel="Sending for review…"
            fieldError={fieldError}
            onEdit={() => { if (fieldError) setFieldError(null); }}
            onSubmit={send}
            extra={(
              <>
                {err ? <ErrorLine>{err}</ErrorLine> : null}
                {ownOffer !== null && (
                  <p className="gv-buy-note">The conference is short by {creditsWord(ownOffer)}. <button type="button" onClick={acceptOwn}>Use {ownOffer} of your own</button> and send now.</p>
                )}
              </>
            )}
          />
        )}
      </div>
    </PurchaseShell>
  );
}
