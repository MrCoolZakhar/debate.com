'use client';

// "Built for every role in the room". One white card per role: the photo on top,
// then the role, ONE short line and a real action (Peter, 29 Dec 2026: the cards
// of version A of the drawings, over the dark photo panels of 25 Sep).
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
import CrispButton from '@/components/CrispButton';
import type { TranslationKey } from '@/lib/translations';
import { BRAND, INK, INK_SOFT, IVORY, FOREST, GOLD, WHITE } from './tokens';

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
      <CrispButton type="submit" tone="line" size={48}>{t('sl_role_find')}</CrispButton>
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
            <div className="rc-photo">
              <Image src={src} alt={t(alt)} fill sizes="(max-width: 899px) 84vw, 33vw" style={{ objectFit: 'cover', objectPosition: pos }} />
            </div>
            <div className="rc-foot">
              <div className="rc-head">
                <h3 className="rc-word">{t(word)}</h3>
                {id === 'advisors' && <Link href="/advisor" className="rc-link">{t('sl_role_advisors_link')}</Link>}
              </div>
              <p className="rc-line">{t(line)}</p>
              <div className="rc-act">
                {id === 'chairs' && (
                  <CrispButton href="/create/sessions" size={48}>{t('sl_role_chairs_cta')}</CrispButton>
                )}
                {id === 'delegates' && <FindSession id={id} advisor={false} />}
                {id === 'advisors' && <FindSession id={id} advisor />}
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
.rc-panel { display: flex; flex-direction: column; overflow: hidden; border-radius: 20px; background: ${WHITE};
  box-shadow: 0 1px 2px rgba(60,44,20,.10), 0 14px 34px -14px rgba(60,44,20,.28); }
.rc-photo { position: relative; aspect-ratio: 16 / 9; background: ${IVORY}; }
.rc-photo img { user-select: none; }
.rc-foot { flex: 1; display: flex; flex-direction: column; padding: 20px 22px 22px; }
.rc-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0 16px; min-height: 34px; }
.rc-word { margin: 0; font-weight: 800; font-size: clamp(24px, 2vw, 30px); line-height: 1.05; letter-spacing: -0.03em; color: ${INK}; }
.rc-line { margin: 8px 0 18px; font-size: 16px; line-height: 1.45; color: ${INK_SOFT}; text-wrap: pretty; }
.rc-act { margin-top: auto; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.rc-find { display: flex; align-items: stretch; gap: 8px; width: 100%; flex-wrap: wrap; }
.rc-code { flex: 1 1 120px; min-width: 0; height: 48px; padding: 0 14px; border: 0; border-radius: 13px; background: ${WHITE}; color: ${INK};
  font: 700 16px/1 ${BRAND}; letter-spacing: .02em; text-transform: uppercase; outline: none; box-shadow: inset 0 0 0 1px rgba(28,20,16,.18); }
.rc-code::placeholder { letter-spacing: 0; text-transform: none; font-weight: 500; color: ${INK_SOFT}; }
.rc-code:focus { box-shadow: inset 0 0 0 2px ${FOREST}; }
.rc-link { display: inline-flex; align-items: center; min-height: 34px; color: ${INK}; font-weight: 700; font-size: 15px; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1.5px; }
.rc-link:focus-visible { outline: 2px solid ${GOLD}; outline-offset: 3px; border-radius: 6px; }
@media (max-width: 899px) {
  .rc { padding-inline: 0; }
  .rc-h2 { padding-inline: 16px; }
  .rc-row { display: flex; gap: 12px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; padding: 4px 16px 20px;
    -webkit-overflow-scrolling: touch; scrollbar-width: none; }
  .rc-row::-webkit-scrollbar { display: none; }
  .rc-panel { flex: 0 0 82vw; max-width: 380px; scroll-snap-align: center; }
}
@media (prefers-reduced-motion: reduce) { .rc-row { scroll-behavior: auto; } }
`;
