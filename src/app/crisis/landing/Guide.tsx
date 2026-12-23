// The Crisis Guide at the bottom of /crisis (simplified 15 Dec 2026): eight short questions, one list, plain short answers.
// Native <details>, so every answer is in the server HTML and opens without JavaScript. Keep every answer true to the product
// (docs/crisis/decisions.md, src/app/crisis/components/setup/): change it in the same commit as the feature.

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './landing.module.css';
import { DEMO_HREF } from './demo';
import { ContactButton } from './ContactCrisis';
import { PriceSentence } from './PriceLine';

type Item = { title: string; answer: ReactNode };

// Exported for the FAQPage JSON-LD in ../page.tsx, which reads the same words.
export const ITEMS: Item[] = [
  {
    title: 'How do I add a crisis committee?',
    answer: <p>Open your conference in Manage, go to Committees and add a committee with the type Crisis. Its live room is made with it. Then press Set up the crisis on its card. Every organiser has that button from 24 December 2026; before then, <ContactButton>get in touch</ContactButton> and we switch it on for you.</p>,
  },
  {
    title: 'What does the set-up ask for?',
    answer: <p>Five steps: Name and Date, Map, Characters, Resources and Team. Only a Crisis Director is required, and you can stop and come back at any time. A crisis can have one cabinet or several, each with its own room and chair.</p>,
  },
  {
    title: 'How do delegates get in?',
    answer: <p>Allocate them to the crisis committee in Manage, the same way as any committee, imports included. They reach the crisis by themselves and sign in with their Gavelling account. The Crisis Director gives each one a character.</p>,
  },
  {
    title: 'How are directives answered?',
    answer: <p>Delegates send personal, joint and cabinet directives. The backroom answers with an outcome, and the same reply can change resources, move units and borders and publish crisis news. Cabinet directives can go to the room, where the chair decides or the committee votes.</p>,
  },
  {
    title: 'What can the map do?',
    answer: <p>The modern world, the world in any year from 1815 to 2010, or your own picture. Units, borders and characters move on a draft until you send it to delegates, and each cabinet sees only what its units can see.</p>,
  },
  {
    title: 'Can I see it as a delegate would?',
    answer: <p>Yes. Try it as opens the crisis exactly as anyone in it sees it, in that tab only. <a href={DEMO_HREF}>Try the demo</a> to play the Cuban Missile Crisis as anyone in it.</p>,
  },
  {
    title: 'What happens when it is over?',
    answer: <p>Export everything gives one Excel file of directives, crisis updates, map changes, troop movements, resource changes and meetings, plus a version for delegates. Archive the crisis from Manage; nothing is deleted.</p>,
  },
  {
    title: 'What does it cost?',
    answer: <PriceSentence />,
  },
];

export default function Guide() {
  return (
    <section className={`${styles.wrap} ${styles.section} ${styles.guide}`} aria-labelledby="crisis-guide">
      <div className={styles.guideHead}>
        <h2 id="crisis-guide" className={styles.h2}>The Crisis Guide</h2>
        <p className={styles.lead}>The short answers. Anything else, <ContactButton>write to us</ContactButton>.</p>
      </div>
      <ol className={styles.guideList}>
        {ITEMS.map((it) => (
          <li key={it.title}>
            <details className={styles.item}>
              <summary>
                <span className={styles.itemTitle}>{it.title}</span>
                <ChevronDown className={styles.chev} size={18} strokeWidth={1.5} aria-hidden="true" />
              </summary>
              <div className={styles.answer}>{it.answer}</div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
