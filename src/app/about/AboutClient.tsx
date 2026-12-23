'use client';

// /about (Peter, 23 Dec 2026): the ambassadors' world map is the opening, with the title over the
// Pacific and the two founders' cards on its lower edge. Below 1024 px the same pieces stack, and
// the ambassadors are also listed by country, because their pins are small on a phone.

import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import CrispButton from '@/components/CrispButton';
import PersonFace from '@/components/PersonFace';
import { useT } from '@/contexts/LanguageContext';
import AmbassadorMap, { AmbassadorList } from './AmbassadorMap';

const CSS = `
.ab-page { min-height: 100vh; display: flex; flex-direction: column; background: #E9E1D1; color: #1C1410; font-family: var(--font-brand), sans-serif; overflow-x: clip; }
.ab-in { width: 100%; max-width: 1440px; margin: 0 auto; padding: 0 16px 64px; }
.ab-title { margin: 0 0 22px; font-weight: 800; letter-spacing: -0.04em; line-height: 1.02; font-size: clamp(40px, 11vw, 64px); text-wrap: balance; }
.ab-open { padding-top: 20px; }
.ab-map { margin: 30px 0 28px; }
.ab-card { background: #FFFFFF; border-radius: 20px; box-shadow: 0 1px 2px rgba(60,44,20,0.10), 0 14px 30px -14px rgba(60,44,20,0.32); }
.ab-founders { display: grid; gap: 14px; }
.ab-founder { display: flex; flex-direction: column; gap: 14px; padding: 20px; }
.ab-name { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.025em; line-height: 1.1; }
.ab-role { margin: 5px 0 10px; font-size: 14.5px; font-weight: 700; line-height: 1.35; color: #1B3828; }
.ab-bio { margin: 0; font-size: 15px; line-height: 1.5; color: #4A4238; text-wrap: pretty; }
.ab-list { margin-top: 48px; }
@media (min-width: 640px) {
  .ab-in { padding: 0 28px 72px; }
  .ab-founder { flex-direction: row; gap: 20px; }
}
@media (min-width: 1024px) {
  .ab-in { padding: 0 40px 72px; }
  .ab-open { position: relative; padding-top: 0; }
  .ab-say { position: absolute; z-index: 90; left: 0; top: clamp(28px, 4vw, 64px); width: min(34%, 460px); }
  .ab-title { font-size: clamp(42px, 4.4vw, 62px); }
  .ab-map { width: 82%; margin: 0 0 0 18%; }
  .ab-founders { position: relative; z-index: 95; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: clamp(-64px, -4vw, -36px); }
  .ab-founder { padding: 20px 22px; }
  .ab-list { display: none; }
}
`;

export default function AboutClient() {
  const t = useT();
  const line = [t('about_banner_tagline'), t('about_banner_love'), t('about_banner_mun')].join(' ');
  // The translations start in lower case: they used to follow a logo.
  const title = line.charAt(0).toLocaleUpperCase() + line.slice(1);

  const founders = [
    { name: 'Peter Zakhar', photo: '/PeterPic.webp', role: t('about_peter_role'), bio: t('about_peter_bio') },
    { name: 'Christian Galindo', photo: '/Christian.webp', role: t('about_christian_role'), bio: t('about_christian_bio') },
  ];

  return (
    <div className="ab-page">
      <style>{CSS}</style>
      <SiteNav />

      <main className="ab-in">
        <section className="ab-open">
          <div className="ab-say">
            <h1 className="ab-title">{title}</h1>
            {/* The one application form for ambassadors, which also says when a round is closed. */}
            <CrispButton href="/ambassadors/apply" large>{t('about_become_btn')}</CrispButton>
          </div>
          <div className="ab-map"><AmbassadorMap /></div>
        </section>

        <section className="ab-founders">
          {founders.map((f) => (
            <article key={f.name} className="ab-card ab-founder">
              <PersonFace name={f.name} url={f.photo} size={112} />
              <div style={{ minWidth: 0 }}>
                <h2 className="ab-name">{f.name}</h2>
                <p className="ab-role">{t('about_cofounder')}, {f.role}</p>
                <p className="ab-bio">{f.bio}</p>
              </div>
            </article>
          ))}
        </section>

        <section className="ab-list">
          <h2 className="ab-title" style={{ fontSize: 34, marginBottom: 18 }}>{t('about_ambassadors_title')}</h2>
          <AmbassadorList />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
