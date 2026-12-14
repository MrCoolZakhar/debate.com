// The Crisis Guide at the bottom of /crisis: what an organiser and a Crisis Director can do, step by step, in plain short answers.
// Native <details>, so every answer is in the server HTML and opens without JavaScript. Keep every answer true to the product
// (docs/crisis/decisions.md, src/app/crisis/components/setup/): change it in the same commit as the feature.

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './landing.module.css';
import { PriceSentence } from './PriceLine';

type Item = { title: string; answer: ReactNode };

const ORGANISER: Item[] = [
  {
    title: 'Add a crisis committee',
    answer: <p>Open your conference in Manage, go to Committees and add a committee with the type Crisis. Its live room is made with it, like any committee. Then press Set up the crisis on its card. If you do not see that button yet, <a href="mailto:info@gavelling.com?subject=Gavelling%20Crisis">get in touch</a> and we switch it on for you.</p>,
  },
  {
    title: 'Choose one cabinet or several',
    answer: <p>A crisis has one cabinet or several. Each cabinet is a committee of your conference with its own room and its own chair, and you can add another from the set-up with Add a committee.</p>,
  },
  {
    title: 'Name your Crisis Director',
    answer: <p>Every crisis needs a Crisis Director, the one thing the set-up requires. In the Team step, press Make me the Crisis Director or invite someone by email. Assistant directors, backroomers and chairs are optional.</p>,
  },
  {
    title: 'Bring in your delegates',
    answer: <p>Allocate delegates to the crisis committee in Manage, the same way as any committee, imports included. Seats and delegates reach the crisis by themselves, and the Crisis Director gives each delegate a character. Delegates sign in with their Gavelling account.</p>,
  },
  {
    title: 'Keep your press on the Press Desk',
    answer: <p>Press stays your conference&apos;s own press committee and is not part of the crisis team. On the conference Press Desk, press can read the crisis updates published to everyone, so their stories can follow the crisis.</p>,
  },
  {
    title: 'Know the price',
    answer: <PriceSentence />,
  },
  {
    title: 'Archive it when it is over',
    answer: <p>From Manage, Crisis, archive a finished crisis. Nothing is deleted: it leaves every list, the crisis staff can still open it, and you can restore it.</p>,
  },
];

const DIRECTOR: Item[] = [
  {
    title: 'Set the crisis up in five steps',
    answer: <p>Name and Date, Map, Characters, Resources and Team. Each step counts as done from what the crisis already holds, so you can stop and come back at any time.</p>,
  },
  {
    title: 'Pick the map',
    answer: <p>The modern world, the world in a year from 1815 to 2010, or your own picture placed over the world. Quick starts set the view, and unit presets from six eras fill it with armies, fleets and aircraft.</p>,
  },
  {
    title: 'Write the characters',
    answer: <p>Each character has a picture, a bio, powers, secret goals and a spot on the map. When a character dies or is arrested, you give their delegate a spare character.</p>,
  },
  {
    title: 'Set the resources',
    answer: <p>Counters for each cabinet, such as ships at sea or public standing, from a ready set or your own. Every change carries a reason, and each resource shows its history as a graph.</p>,
  },
  {
    title: 'Bring in your team',
    answer: <p>Backroomers and chairs join by email invite on their Gavelling account. Someone without an account can enter with a personal code and their own password. By default backroomers own the delegates they know best and still see every directive, and you can hand any directive to anyone.</p>,
  },
  {
    title: 'Answer directives',
    answer: <p>Delegates send personal, joint and cabinet directives. The backroom answers with an outcome (approved, partly works, denied, more detail needed or answer coming later), and the same reply can change resources, move units and borders and publish crisis news.</p>,
  },
  {
    title: 'Decide cabinet directives in the room',
    answer: <p>A cabinet directive goes to its cabinet&apos;s chair first when someone is in the chair seat. In the room the chair decides, or the committee votes one by one, as you choose in Settings.</p>,
  },
  {
    title: 'Move the map',
    answer: <p>Units, borders and characters change on a shared draft until you press Send to delegates. Each cabinet sees its own land and what its units can see, and History brings the map back to an earlier point.</p>,
  },
  {
    title: 'Publish crisis updates',
    answer: <p>Crisis news reaches every room as a pop-up, numbered per cabinet, and everyone can read the history of all news.</p>,
  },
  {
    title: 'Hold meetings',
    answer: <p>Delegates ask for meetings, the backroom or you approve them, chairs see them, and each meeting is marked held with what was agreed.</p>,
  },
  {
    title: 'Try it as anyone',
    answer: <p>Try it as opens the crisis exactly as any person in it sees it, or the live room as its chair or a delegate, in this tab only. Nobody is signed out. To try it on the demo, <a href="#your-crises">sign in at the top of this page</a> and pick anyone in the Cuban Missile Crisis.</p>,
  },
  {
    title: 'Follow the statistics',
    answer: <p>Performance blends a delegate&apos;s points in the room with their directive points, and Statistics compares every delegate on that one total.</p>,
  },
  {
    title: 'Export the record',
    answer: <p>Export everything gives one Excel file of directives, crisis updates, map changes, troop movements, resource changes and meetings. Download for delegates keeps only what delegates were allowed to read.</p>,
  },
];

function List({ items }: { items: Item[] }) {
  return (
    <ol className={styles.guideList}>
      {items.map((it, i) => (
        <li key={it.title}>
          <details className={styles.item}>
            <summary>
              <span className={styles.itemNum}>{i + 1}</span>
              <span className={styles.itemTitle}>{it.title}</span>
              <ChevronDown className={styles.chev} size={18} strokeWidth={1.5} aria-hidden="true" />
            </summary>
            <div className={styles.answer}>{it.answer}</div>
          </details>
        </li>
      ))}
    </ol>
  );
}

export default function Guide() {
  return (
    <section className={`${styles.wrap} ${styles.section}`} aria-labelledby="crisis-guide">
      <div className={styles.sectionHead}>
        <h2 id="crisis-guide" className={styles.h2}>The Crisis Guide</h2>
        <p className={styles.lead}>Everything an organiser and a Crisis Director can do, step by step.</p>
      </div>
      <div className={styles.guideCols}>
        <div className={styles.guideCol}>
          <h3>For Organisers</h3>
          <List items={ORGANISER} />
        </div>
        <div className={styles.guideCol}>
          <h3>For Crisis Directors</h3>
          <List items={DIRECTOR} />
        </div>
      </div>
    </section>
  );
}
