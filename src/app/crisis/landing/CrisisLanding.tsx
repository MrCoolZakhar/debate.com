// /crisis: the public page of Gavelling Crisis (owner, 14 Dec 2026; reworked 15 Dec 2026). Server-rendered; only the visitor's own
// crises, the price and the hero's tilt run on the client.
//   1. Hero, one screen on the launch film's dark red set from the very top (the site nav floats over it), fading into the page:
//      the title, the price (crossed out after the launch, free until then), Try it now and Get in touch, then Crisis Command
//      redrawn (CommandRedraw) leaning toward the pointer (TiltStage), sized so all of it fits the screen. No "your crises" strip;
//      CodeFromLink opens the personal code card for /crisis?next= and ?code= links.
//   2. How It Works: the four things a crisis runs on (Features: directives, the map and troops, meetings, live alerts), drawn
//      as overlapping product pieces with red shadows, over a large step number.
//   4. Built for Everyone in the Crisis: the four roles as a staggered collage, no cards.
//   5. The Crisis Guide (Guide): short questions in one simple list.
//   6. The closing band with the same two buttons, then the site footer.

import { Suspense } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import styles from './landing.module.css';
import { DEMO_HREF, EXCOMM_PEOPLE, MAILTO, PRESIDIUM_PEOPLE, face } from './demo';
import CommandRedraw from './CommandRedraw';
import TiltStage from './TiltStage';
import PriceLine from './PriceLine';
import CodeFromLink from './CodeFromLink';
import Tools from './Tools';
import HeroVideo from './HeroVideo';
import { FeatureAlerts, FeatureDirectives, FeatureMap, FeatureMeetings } from './Features';
import Guide from './Guide';
import { MiniBackroom, MiniChair, MiniDelegate, MiniDirector } from './Minis';

function Ctas() {
  return (
    <div className={styles.ctas}>
      <Link href={DEMO_HREF} className={styles.cta}>Try it now</Link>
      <a href={MAILTO} className={styles.ctaGhost}>Get in touch</a>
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
    title: 'The Map Moves With Every Answer',
    line: 'One reply moves troops, ships and planes, redraws borders and changes resources. Every unit is tracked on the live map.',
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
];

const ROLES = [
  {
    title: 'Crisis Director',
    line: 'Every room, every waiting directive and every cabinet’s resources on one screen. Hand directives to your backroom, pause them, or try the crisis as anyone in it.',
    art: <MiniDirector />,
  },
  {
    title: 'Backroom',
    line: 'Each directive opens with its character in focus. One answer can approve it, change resources, move units and borders and publish crisis news.',
    art: <MiniBackroom />,
  },
  {
    title: 'Chair',
    line: 'You run the front room in Gavelling’s chair console. Cabinet directives and crisis updates come up in your room, and you decide or the committee votes.',
    art: <MiniChair />,
  },
  {
    title: 'Delegate',
    line: 'Delegates play their character from any phone or laptop: directives, the map, resources, news and meeting requests, on their Gavelling account.',
    art: <MiniDelegate />,
  },
];

const CLOSING_FACES = [EXCOMM_PEOPLE[0], PRESIDIUM_PEOPLE[0], PRESIDIUM_PEOPLE[1], EXCOMM_PEOPLE[1], PRESIDIUM_PEOPLE[2], EXCOMM_PEOPLE[2], PRESIDIUM_PEOPLE[3]];

export default function CrisisLanding() {
  return (
    <div className={styles.page}>
      <main>
        <section className={styles.hero} aria-labelledby="crisis-title">
          <div className={styles.heroBg}>
            <HeroVideo />
            <div className={styles.heroGlow} />
          </div>
          <SiteNav overlay />
          <div className={`${styles.wrap} ${styles.heroInner}`}>
            <h1 id="crisis-title" className={styles.heroTitle}>
              The #1 MUN Crisis Tool in the World
            </h1>
            <PriceLine />
            <Ctas />
            <TiltStage>
              <CommandRedraw />
            </TiltStage>
          </div>
        </section>

        <Suspense fallback={null}>
          <CodeFromLink />
        </Suspense>

        <Tools />

        <section className={`${styles.wrap} ${styles.section} ${styles.howSection}`} aria-labelledby="crisis-how">
          <div className={styles.sectionHead}>
            <h2 id="crisis-how" className={`${styles.h2} ${styles.h2Big}`}>How a Crisis Committee Runs on Gavelling</h2>
            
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

        <section className={styles.rolesSection} aria-labelledby="crisis-roles">
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <h2 id="crisis-roles" className={styles.h2}>Built for Everyone in the Crisis</h2>
              <p className={styles.lead}>The Crisis Director, the backroom, the chairs and the delegates each get a screen made for them.</p>
            </div>
            <div className={styles.roles}>
              {ROLES.map((r) => (
                <article key={r.title} className={styles.role}>
                  <div className={styles.roleArt}>{r.art}</div>
                  <h3>{r.title}</h3>
                  <p>{r.line}</p>
                </article>
              ))}
            </div>
          </div>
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
    </div>
  );
}
