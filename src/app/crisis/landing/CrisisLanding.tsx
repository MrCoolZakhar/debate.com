// /crisis: the public page of Gavelling Crisis (owner, 14 Dec 2026; reworked 15 Dec 2026). Server-rendered; only the visitor's own
// crises, the price and the hero's tilt run on the client.
//   1. Hero, one screen on the launch film's dark red set (the site nav floats over it): the title, Try a demo, Get in touch (an i says why) and
//      what it costs today beside them, then Crisis Command redrawn (CommandRedraw), leaning toward the
//      pointer (TiltStage). It runs on past the first screen on purpose. The ten rules the page follows: decisions.md, Part 67.
//      CodeFromLink opens the personal code card for /crisis?next= and ?code= links.
//   2. One Tab for All Crisis (Tools): the four real apps behind the one browser tab.
//   3. How a Crisis Runs (Features): directives, the map, meetings, live alerts, resources, over a large step number.
//   4. Act Straight From the Reply (ActOnReply): the six actions of a reply and what they change.
//   5. Built for Everyone in the Crisis: four full-width bands, each role's name massive and in its own colour.
//   6. The Crisis Guide (Guide), then the closing band with the same buttons, then the site footer.

import { Suspense } from 'react';
import Link from '@/app/conferences/IntentLink';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { InfoHint } from '@/components/HoverHint';
import styles from './landing.module.css';
import { DEMO_HREF, EXCOMM_PEOPLE, PRESIDIUM_PEOPLE, face } from './demo';
import CommandRedraw, { NewsFloat } from './CommandRedraw';
import TiltStage from './TiltStage';
import PriceLine from './PriceLine';
import CodeFromLink from './CodeFromLink';
import Tools from './Tools';
import ActOnReply from './ActOnReply';
import { ContactButton, ContactHost } from './ContactCrisis';
import HeroVideo from './HeroVideo';
import { FeatureAlerts, FeatureDirectives, FeatureMap, FeatureMeetings, FeatureResources } from './Features';
import Guide from './Guide';
import { MiniBackroom, MiniChair, MiniDelegate, MiniDirector } from './Minis';

function Ctas() {
  return (
    <div className={styles.ctas}>
      <Link href={DEMO_HREF} className={styles.cta}>Try a demo</Link>
      <span className={styles.contactWithHint}>
        <ContactButton className={styles.ctaGhost}>Get in touch</ContactButton>
        <InfoHint text="Get in touch with us today so we can help you set up the crisis for your conference." label="Why get in touch" side="bottom" />
      </span>
      <PriceLine />
    </div>
  );
}

const STEPS = [
  {
    title: 'Delegates Send Directives',
    line: 'Personal, joint or cabinet. Every directive waits in one queue until the backroom answers.',
    art: <FeatureDirectives />,
  },
  {
    title: 'Everyone Plays on One Map',
    line: 'Troops, ships and planes move for every delegate at once, and each cabinet sees only what its units can see.',
    art: <FeatureMap />,
  },
  {
    title: 'Characters Ask to Meet',
    line: 'A delegate asks to meet other characters. Once they agree, the backroom approves it and runs the meeting clock.',
    art: <FeatureMeetings />,
  },
  {
    title: 'Everyone Hears It at Once',
    line: 'Crisis updates, answers and meetings ring every room, laptop and phone the moment they happen.',
    art: <FeatureAlerts />,
  },
  {
    title: 'Resources Keep the Score',
    line: 'Money, troops and world opinion for every cabinet on one dashboard. Each change carries its reason, and a graph shows how it got there.',
    art: <FeatureResources />,
  },
];

const ROLES = [
  {
    title: 'Crisis Director',
    look: styles.roleDirector,
    line: 'Every room, every waiting directive and every cabinet’s resources on one screen.',
    art: <MiniDirector />,
  },
  {
    title: 'Backroom',
    look: styles.roleBackroom,
    line: 'Every directive opens with its character in focus, ready to answer.',
    art: <MiniBackroom />,
  },
  {
    title: 'Chair',
    look: styles.roleChair,
    line: 'Cabinet directives come up in your room. You decide, or the committee votes.',
    art: <MiniChair />,
  },
  {
    title: 'Delegate',
    look: styles.roleDelegate,
    line: 'Play your character from any phone or laptop: directives, the map, resources, news and meetings.',
    art: <MiniDelegate />,
  },
];

const CLOSING_FACES = [EXCOMM_PEOPLE[0], PRESIDIUM_PEOPLE[0], PRESIDIUM_PEOPLE[1], EXCOMM_PEOPLE[1], PRESIDIUM_PEOPLE[2], EXCOMM_PEOPLE[2], PRESIDIUM_PEOPLE[3]];

export default function CrisisLanding() {
  return (
    <div className={styles.page}>
      {/* Outside every section: a section with its own stacking (the hero's isolation) would trap the top bar and the phone's
          bottom bar under the sections after it. */}
      <SiteNav overlay />
      <main>
        <section className={styles.hero} aria-labelledby="crisis-title">
          <div className={styles.heroBg}>
            <HeroVideo />
            <div className={styles.heroDawn} />
          </div>
          <div className={`${styles.wrap} ${styles.heroInner}`}>
            <h1 id="crisis-title" className={styles.heroTitle}>
The #1 MUN Crisis Tool in the World
            </h1>
            <Ctas />
            <TiltStage front={<NewsFloat />}>
              <CommandRedraw />
            </TiltStage>
          </div>
        </section>

        <Suspense fallback={null}>
          <CodeFromLink />
        </Suspense>

        <Tools />

        <section className={`${styles.wrap} ${styles.section} ${styles.howSection}`} aria-labelledby="crisis-how">
          <div className={`${styles.sectionHead} ${styles.sectionHeadBig}`}>
            <h2 id="crisis-how" className={`${styles.h2} ${styles.h2Big}`}>How a Crisis Runs</h2>
          </div>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => (
              <li key={s.title} className={styles.step}>
                <div className={styles.stepText}>
                  <span className={styles.stepNum} aria-hidden="true">{i + 1}</span>
                  <h3 className={styles.h3}>{s.title}</h3>
                  <p className={styles.stepLine}>{s.line}</p>
                </div>
                <div className={styles.miniStage}>{s.art}</div>
              </li>
            ))}
          </ol>
        </section>

        <ActOnReply />

        <section aria-labelledby="crisis-roles">
          <div className={`${styles.wrap} ${styles.rolesHead}`}>
            <h2 id="crisis-roles" className={`${styles.h2} ${styles.h2Big}`}>Built for Everyone in the Crisis</h2>
          </div>
          {ROLES.map((r) => (
            <article key={r.title} className={`${styles.role} ${r.look}`}>
              <div className={styles.wrap}>
                <h3 className={styles.roleName}>{r.title}</h3>
                <div className={styles.roleRow}>
                  <p>{r.line}</p>
                  <div className={styles.roleArt}>{r.art}</div>
                </div>
              </div>
            </article>
          ))}
        </section>

        <Guide />

        <section className={styles.closing} aria-labelledby="crisis-closing">
          <div className={styles.wrap}>
            <span className={styles.faces} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {CLOSING_FACES.map(([, f]) => <img key={f} src={face(f)} alt="" />)}
            </span>
            <h2 id="crisis-closing" className={styles.h2} style={{ color: '#FFF4E6' }}>Run Your Next Crisis on Gavelling</h2>
            <p className={styles.lead} style={{ color: 'rgba(255,240,226,0.78)', marginBottom: 30 }}>
              Try the Cuban Missile Crisis as anyone in it, or write to us about the crisis you have in mind.
            </p>
            <Ctas />
          </div>
        </section>
      </main>

      <SiteFooter />
      <ContactHost />
    </div>
  );
}
