// /crisis: the public page of Gavelling Crisis (owner, 14 Dec 2026). Server-rendered; only the strip of the visitor's own crises,
// the price and the hero's tilt run on the client.
//   0. YourCrises: signed in, the crises you are in, your invites, the demo's Try it as and "Use a personal code" (the old /crisis).
//   1. Hero on the launch film's dark red set: the title, one line, Set up a crisis committee and Get in touch, then Crisis
//      Command redrawn (CommandRedraw) leaning toward the pointer (TiltStage).
//   2. The price, from crisis_price().
//   3. How It Works, five steps with small redraws (Minis).
//   4. One card per role.
//   5. The Crisis Guide (Guide).
//   6. The closing band with the same two buttons, then the site footer.

import { Suspense } from 'react';
import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { GoldWord } from '@/components/BrandHeading';
import styles from './landing.module.css';
import { EXCOMM_PEOPLE, MAILTO, PRESIDIUM_PEOPLE, SETUP_HREF, face } from './demo';
import CommandRedraw from './CommandRedraw';
import TiltStage from './TiltStage';
import PriceLine from './PriceLine';
import YourCrises from './YourCrises';
import Guide from './Guide';
import {
  MiniBackroom, MiniChair, MiniCommittee, MiniDelegate, MiniDirector, MiniExport, MiniLive, MiniRoster, MiniSetup,
} from './Minis';

function Ctas() {
  return (
    <div className={styles.ctas}>
      <Link href={SETUP_HREF} className={styles.cta}>Set up a crisis committee</Link>
      <a href={MAILTO} className={styles.ctaGhost}>Get in touch</a>
    </div>
  );
}

const STEPS = [
  {
    title: 'Add a Crisis Committee',
    line: 'In Manage, add a committee with the type Crisis and press Set up the crisis. Its live room comes with it, like any committee.',
    art: <MiniCommittee />,
  },
  {
    title: 'Set It Up in Five Steps',
    line: 'Name and date, the map, the characters of every cabinet, their resources and your team, ready before anyone arrives.',
    art: <MiniSetup />,
  },
  {
    title: 'Staff and Delegates Arrive',
    line: 'Delegates you allocate in Manage reach the crisis by themselves and sign in with their Gavelling account. Backroomers and chairs join by invite.',
    art: <MiniRoster />,
  },
  {
    title: 'Run It Live',
    line: 'Delegates send directives, the backroom answers and moves the map and the resources in the same reply, and crisis updates reach every room at once.',
    art: <MiniLive />,
  },
  {
    title: 'Export the Record',
    line: 'When it is over, every directive, update, map change, troop movement and resource change comes out in one Excel file, with a version for delegates.',
    art: <MiniExport />,
  },
];

const ROLES = [
  {
    title: 'Crisis Director',
    line: 'Command shows every room, every waiting directive and every cabinet’s resources on one screen. Hand directives to your backroom, pause them, or try the crisis as anyone in it.',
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
      <SiteNav />
      <div id="your-crises">
        <Suspense fallback={<div className={styles.strip} />}>
          <YourCrises />
        </Suspense>
      </div>

      <main>
        <section className={styles.hero} aria-labelledby="crisis-title">
          <div className={styles.heroBg} />
          <div className={styles.wrap}>
            <h1 id="crisis-title" className={styles.heroTitle}>
              Crisis Committees, Run <GoldWord tone="dark">Live</GoldWord>
            </h1>
            <p className={styles.heroLine}>
              Directives, a live map, the backroom and every cabinet on one screen, built into your Gavelling conference.
            </p>
            <Ctas />
            <TiltStage>
              <CommandRedraw />
            </TiltStage>
          </div>
        </section>

        <section className={`${styles.wrap} ${styles.price}`} aria-label="Price">
          <PriceLine />
          <p className={styles.lead}>The full crisis package for every crisis committee you run.</p>
        </section>

        <section className={`${styles.wrap} ${styles.section}`} aria-labelledby="crisis-how">
          <div className={styles.sectionHead}>
            <h2 id="crisis-how" className={styles.h2}>How It Works</h2>
            <p className={styles.lead}>From a committee in Manage to the final export, in five steps.</p>
          </div>
          <ol className={styles.steps} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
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

        <section className={`${styles.wrap} ${styles.section}`} aria-labelledby="crisis-roles">
          <div className={styles.sectionHead}>
            <h2 id="crisis-roles" className={styles.h2}>Built for Everyone in the Crisis</h2>
            <p className={styles.lead}>The Crisis Director, the backroom, the chairs and the delegates each get a screen made for them.</p>
          </div>
          <div className={styles.roles}>
            {ROLES.map((r) => (
              <article key={r.title} className={styles.role}>
                <div className={styles.roleArt}>{r.art}</div>
                <div className={styles.roleText}>
                  <h3>{r.title}</h3>
                  <p>{r.line}</p>
                </div>
              </article>
            ))}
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
              Add a crisis committee to your conference, or write to us about the crisis you have in mind.
            </p>
            <Ctas />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
