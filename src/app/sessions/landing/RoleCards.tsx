'use client';

// "Built for every role in the *room*" (25 Sep 2026). One tall photo panel per
// role in the homepage's role pattern ("Find your seat"): the photo, a dark
// scrim at the foot, the role word big, ONE short line and a real action.
//
//   Chairs            Create your session           -> /create/sessions
//   Delegates         code field + Find a session   -> /join?code=CODE
//   Faculty advisors  code field + Find a session   -> /join?code=CODE&mode=advisor
//                     and the inline link "Open your board" -> /advisor
//
// Three-up from 900px; below that one swipeable scroll-snap row (native
// scrolling, no script), the next panel peeking so the swipe is discoverable.
// The photos are the ones the homepage already uses (public/roles/*,
// public/landing/*). No pills, no check marks, no tags (owner's taste).

import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from '@/app/conferences/IntentLink';
import { useRouter } from 'next/navigation';
import { useT } from '@/contexts/LanguageContext';
import { GoldButton } from '@/components/GoldButton';
import type { TranslationKey } from '@/lib/translations';
import { BRAND, INK, IVORY, GOLD_TEXT, CREAM, WHITE } from './tokens';

type Role = {
  id: 'chairs' | 'delegates' | 'advisors';
  word: TranslationKey;
  line: TranslationKey;
  alt: TranslationKey;
  src: string;
  pos: string;
};

const ROLES: Role[] = [
  { id: 'chairs', word: 'sl_role_chairs', line: 'sl_role_chairs_line', alt: 'sl_role_chairs_alt', src: '/roles/chair-card.webp', pos: '50% 40%' },
  { id: 'delegates', word: 'sl_role_delegates', line: 'sl_role_delegates_line', alt: 'sl_role_delegates_alt', src: '/roles/delegate.webp', pos: '55% 50%' },
  { id: 'advisors', word: 'sl_role_advisors', line: 'sl_role_advisors_line', alt: 'sl_role_advisors_alt', src: '/landing/organiser-desk.webp', pos: '40% 50%' },
];

/** The join-code field beside FIND A SESSION. With a code it opens
 *  /join?code=CODE (plus mode=advisor for the advisor panel); with nothing
 *  typed it still opens /join, so the button is never a dead end. */
function FindSession({ id, advisor }: { id: string; advisor: boolean }) {
  const t = useT();
  const router = useRouter();
  const [code, setCode] = useState('');
  const go = (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    const params = new URLSearchParams();
    if (c) params.set('code', c);
    if (advisor) params.set('mode', 'advisor');
    const q = params.toString();
    router.push(`/join${q ? `?${q}` : ''}`);
  };
  return (
    <form className="rc-find" onSubmit={go}>
      <input
        id={`rc-code-${id}`}
        className="rc-code"
        aria-label={t('sl_code_placeholder')}
        placeholder={t('sl_code_placeholder')}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        maxLength={20}
        autoComplete="off"
        spellCheck={false}
      />
      <GoldButton type="submit" className="rc-cta">{t('sl_role_find')}</GoldButton>
    </form>
  );
}

export default function RoleCards() {
  const t = useT();
  return (
    <section className="rc relative z-10 mx-auto w-full" style={{ fontFamily: BRAND }} aria-labelledby="rc-title">
      <style>{CSS}</style>
      <h2 id="rc-title" className="rc-h2">
        {t('sl_roles_lead')}{' '}
        {t('sl_roles_accent')}
      </h2>

      <div className="rc-row">
        {ROLES.map(({ id, word, line, alt, src, pos }) => (
          <article key={id} className="rc-panel">
            <Image src={src} alt={t(alt)} fill sizes="(max-width: 899px) 84vw, 33vw" style={{ objectFit: 'cover', objectPosition: pos }} />
            <div className="rc-scrim" aria-hidden />
            <div className="rc-foot">
              <h3 className="rc-word">{t(word)}</h3>
              <p className="rc-line">{t(line)}</p>
              <div className="rc-act">
                {id === 'chairs' && (
                  <GoldButton href="/create/sessions" className="rc-cta">{t('sl_role_chairs_cta')}</GoldButton>
                )}
                {id === 'delegates' && <FindSession id={id} advisor={false} />}
                {id === 'advisors' && (
                  <>
                    <FindSession id={id} advisor />
                    <Link href="/advisor" className="rc-link">{t('sl_role_advisors_link')}</Link>
                  </>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

const CSS = `
.rc { max-width: 1320px; padding: clamp(28px, 3vw, 48px) clamp(16px, 4vw, 64px); }
.rc-h2 { margin: 0; text-align: center; font-weight: 800; font-size: clamp(22px, 2vw, 32px); line-height: 1.05; letter-spacing: -0.03em; color: ${INK}; }
.rc-row { margin-top: clamp(16px, 1.8vw, 24px); display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(14px, 1.6vw, 24px); }
.rc-panel { position: relative; overflow: hidden; border-radius: 24px; background: ${IVORY}; aspect-ratio: 1 / 1; min-height: 340px;
  box-shadow: 0 30px 60px -38px rgba(27,56,40,.6), 0 2px 6px rgba(27,56,40,.08); transition: transform .25s cubic-bezier(.22,1,.36,1); }
@media (hover: hover) { .rc-panel:hover { transform: translateY(-3px); } }
.rc-panel img { user-select: none; }
.rc-scrim { position: absolute; inset: 0; background: linear-gradient(to bottom, rgba(20,48,31,0) 30%, rgba(20,48,31,.42) 55%, rgba(20,48,31,.9) 78%, rgba(20,48,31,.97) 100%); }
.rc-foot { position: absolute; inset-inline: 0; bottom: 0; padding: 0 clamp(18px, 1.8vw, 26px) clamp(18px, 1.8vw, 26px); display: flex; flex-direction: column; }
.rc-word { margin: 0; font-weight: 800; font-size: clamp(28px, 2.3vw, 36px); line-height: 1; letter-spacing: -0.03em; color: ${CREAM}; }
.rc-line { margin: 8px 0 0; font-size: clamp(14px, 0.95vw, 15.5px); line-height: 1.45; color: rgba(250,248,243,.9); max-width: 26em; }
.rc-act { margin-top: 14px; display: flex; flex-direction: column; align-items: flex-start; gap: 14px; }
.rc-find { display: flex; align-items: stretch; gap: 8px; width: 100%; flex-wrap: wrap; }
.rc-code { flex: 1 1 120px; min-width: 0; height: 46px; padding: 0 14px; border: 0; border-radius: 12px; background: rgba(255,255,255,.92); color: ${INK};
  font: 700 15px/1 ${BRAND}; letter-spacing: .1em; text-transform: uppercase; outline: none; box-shadow: inset 0 0 0 1.5px rgba(27,56,40,.14); }
.rc-code::placeholder { letter-spacing: 0; text-transform: none; font-weight: 500; color: #5A5046; }
.rc-code:focus { background: ${WHITE}; box-shadow: inset 0 0 0 2px ${GOLD_TEXT}; }
.rc-cta.gv-gold-cta { white-space: nowrap; text-transform: none; letter-spacing: 0; font-weight: 700; min-height: 46px; height: 46px; padding-top: 0; padding-bottom: 0; font-size: 15px; }
.rc-link { display: inline-flex; align-items: center; min-height: 44px; color: ${GOLD_TEXT}; font-weight: 800; font-size: 15px; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1.5px; }
.rc-link:hover { color: ${WHITE}; }
.rc-link:focus-visible { outline: 2px solid ${GOLD_TEXT}; outline-offset: 3px; border-radius: 6px; }
@media (max-width: 899px) {
  .rc { padding-inline: 0; }
  .rc-h2 { padding-inline: 16px; }
  .rc-row { display: flex; gap: 12px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; padding: 4px 16px 20px;
    -webkit-overflow-scrolling: touch; scrollbar-width: none; }
  .rc-row::-webkit-scrollbar { display: none; }
  .rc-panel { flex: 0 0 80vw; max-width: 380px; min-height: 340px; aspect-ratio: 1 / 1; scroll-snap-align: center; }
  .rc-panel:hover { transform: none; }
}
/* 16px on phones and tablets: iOS zooms into any focused field under 16px. */
@media (max-width: 743px) { .rc-code { font-size: 16px; } }
@media (prefers-reduced-motion: reduce) { .rc-panel { transition: none; } .rc-row { scroll-behavior: auto; } }
`;
