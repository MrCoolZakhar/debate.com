import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, Callout, ChairScript, FactCard, TableWrap, Figure } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';

const TITLE = 'How to Be a MUN Crisis Director: Preparation and First Day';
const DESCRIPTION =
  'What a crisis director does, how to get the job and how to prepare: a four week plan, character sheets, the staff briefing and the first hour';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/mun-crisis-director-guide',
  ogDescription: 'The crisis director job, from the application to the first hour in the room.',
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/mun-crisis-director-guide',
  datePublished: '2026-12-22',
  dateModified: '2026-12-22',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/og-image.png',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/mun-crisis-director-guide' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'MUN Crisis Director', item: 'https://gavelling.com/blog/mun-crisis-director-guide' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'What is the difference between a crisis director and a chair?',
    answer: 'The chair runs procedure in the committee room: speakers, motions, votes and order. The crisis director runs the world outside it: what is true, what happens next and how directives turn out.',
  },
  {
    question: 'Do you need to have been a crisis delegate first?',
    answer: 'No rule requires it, but it helps a great deal. Sit in at least one crisis committee, as a delegate or a backroomer, so you know what waiting for a reply feels like.',
  },
  {
    question: 'How many backroom staff should a crisis director ask for?',
    answer: 'Two to four for a single room of around twenty delegates is a workable start. Ask for more if delegates may send private directives at any time or if you run more than one room.',
  },
  {
    question: 'How long should a crisis arc be written in advance?',
    answer: 'Write the opening in full, a handful of escalations in outline and a list of what each outside character wants. Leave the rest open, because delegates will change it.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="mun-crisis-director-guide"
        pitch="Spend your attention on the world, and let Gavelling hold the room's speakers, motions and clocks."
      >
        <p>A crisis director is the person who decides what happens. Delegates give speeches and send orders, and you turn those orders into a world that answers back. It is the most creative staff job in Model UN and one of the easiest to be unready for. This guide covers the role, how to get it, what to prepare in the month before and how to open the first session.</p>
        <p>For the craft of the arc itself, including pacing and how to rescue a dead committee, read the companion piece on <Link href="/blog/how-to-run-crisis-committee">how to run a crisis committee</Link>.</p>

        <H2>What a Crisis Director Does</H2>
        <p>Before the conference you choose the crisis, write the background and the characters and build the team. During it you rule on reality, decide what each important directive causes, release news and keep the story moving. Afterwards you usually help the chairs with awards, because you saw everything delegates did in private.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Person</th><th>Decides</th><th>Does not decide</th></tr>
            </thead>
            <tbody>
              <tr><td>Crisis director</td><td>Facts, consequences, the arc</td><td>Who speaks next</td></tr>
              <tr><td>Chair</td><td>Procedure and order in the room</td><td>Whether a plan works</td></tr>
              <tr><td>Backroomer</td><td>Routine replies in an agreed voice</td><td>Anything that reshapes the story alone</td></tr>
              <tr><td>Delegate</td><td>What their character tries</td><td>What results</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>Some conferences add an assistant crisis director. Give them a clear half of the job, such as one room or the news desk, so two people are not both waiting for the other to rule.</p>

        <H2>How to Get the Job</H2>
        <p>Crisis staff applications usually open with chair applications, months ahead, so read the advice on <Link href="/blog/how-to-become-a-mun-chair">applying to chair</Link>. A strong application shows that you can design something people can play. Attach a one page sample: the opening situation, six characters with what each wants, and the first two things that could go wrong. Two pages of history with no decisions in it is the common weak sample.</p>

        <H2>A Four Week Preparation Plan</H2>
        <TableWrap>
          <table>
            <thead>
              <tr><th>When</th><th>Finish</th></tr>
            </thead>
            <tbody>
              <tr><td>Four weeks out</td><td>Scenario, date in the story, committee size, list of characters</td></tr>
              <tr><td>Three weeks out</td><td>Background guide and character sheets sent to delegates</td></tr>
              <tr><td>Two weeks out</td><td>Escalations in outline, resources per character or cabinet, map</td></tr>
              <tr><td>One week out</td><td>Staff briefed, reply templates written, a rehearsal with real directives</td></tr>
              <tr><td>The night before</td><td>Read the opening aloud, print the rules, charge everything</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>The guide your delegates read deserves real time. Our structure for a <Link href="/blog/mun-background-guide-writing">background guide</Link> works for crisis if you add a section on what each character can order.</p>

        <H2>Write Character Sheets That Can Be Played</H2>
        <p>A character sheet is what lets a delegate send a first directive without asking permission. One page is enough if it answers these.</p>
        <FactCard title="Character Sheet Template">
          <p><strong>Name and office.</strong> Who they are in one line.</p>
          <p><strong>What you control.</strong> Named people, units, money or institutions, with rough numbers.</p>
          <p><strong>What you can do alone, and what needs the cabinet.</strong></p>
          <p><strong>Public aim.</strong> What you tell the room you want.</p>
          <p><strong>Private aim.</strong> What you want that others must not learn yet.</p>
          <p><strong>Two people you can write to.</strong> Outside the room, each with their own interest.</p>
          <p><strong>One weakness.</strong> A debt, a rumour or a rival the backroom can use.</p>
        </FactCard>
        <p>Check the sheets against each other. Two characters who both command the navy will spend the first session arguing about it, which is only good if you meant it.</p>

        <H2>Brief Your Staff in Forty Minutes</H2>
        <p>Run one meeting with everyone, chairs included, and cover it in this order:</p>
        <ol>
          <li>The story in two minutes, and where you hope it can go.</li>
          <li>Who answers which characters.</li>
          <li>What a short reply and a full reply look like, with an example of each.</li>
          <li>Which directives must come to you before anyone answers: war, a death, a coup, anything that cannot be undone.</li>
          <li>What is out of bounds, and who a staffer tells when a delegate crosses it.</li>
          <li>Ten practice directives, answered against the clock.</li>
        </ol>
        <Callout>The practice round is not optional. It is the only time your team can disagree about what is plausible without delegates waiting.</Callout>

        <H2>The First Hour</H2>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Minute</th><th>What happens</th></tr>
            </thead>
            <tbody>
              <tr><td>0 to 10</td><td>Rules of the room and how to send a directive</td></tr>
              <tr><td>10 to 15</td><td>Read the opening scenario</td></tr>
              <tr><td>15 to 40</td><td>Debate opens. Answer the first directives fast, even with two lines</td></tr>
              <tr><td>40 to 45</td><td>First update, small and clearly caused by something</td></tr>
              <tr><td>45 to 60</td><td>Send a note to anyone who has not written yet</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <ChairScript>&ldquo;You may send a private directive at any time. Say who receives it and what they do. You will hear back, though not always with good news. Cabinet directives are debated here and take effect only when the crisis staff accept them.&rdquo;</ChairScript>

        <H2>How to Make a Ruling</H2>
        <p>A staffer will ask you every few minutes whether something works. Answer with three questions. Can this character order it? Is there time for it to happen? What does it change for someone else? Then give a result and, where you can, a price. A clear ruling in thirty seconds beats a perfect one after the session break. Write it in the timeline so the next staffer rules the same way.</p>
        <p>Delegates will argue with a ruling. Let the character answer them inside the story. Only step out of character for safety, taste or a real mistake by staff, and admit the mistake plainly.</p>

        <H2>Keep the Team and Yourself Working</H2>
        <p>Rotate who handles the queue, send one person for food before anyone asks and agree a time when new directives stop. A backroom that is still answering at the closing ceremony missed that last point. End the story with enough time for delegates to see what their choices caused.</p>

        <H2>Tools for a Crisis Director</H2>
        <p>Paper, a shared document and a spreadsheet will carry a small room. The strain shows when you have to see every waiting directive, the map and the resources at once. That is what <Link href="/crisis"><strong>Gavelling Crisis</strong></Link> is built for: it opens to every organiser on 24 December 2026, free until 24 February 2027, and puts the queue, the map, cabinet resources and each committee room on one Crisis Director screen. You can also use it to view the crisis as any person in it before delegates do. For other options, see our <Link href="/blog/mun-crisis-software">comparison of crisis tools</Link>.</p>
        <Figure
          src="/blog/crisis/crisis-command.webp"
          width={1440}
          height={900}
          alt="The Crisis Director's Command screen in the Cuban Missile Crisis demo: the Caribbean map, cabinet resources, directives waiting for a reply and the live committee rooms"
          caption="The director's screen: what is waiting, what each cabinet has and what each room is doing"
        />
        <Figure
          src="/blog/crisis/crisis-resources.webp"
          width={1440}
          height={900}
          alt="The resources page of the Cuban Missile Crisis demo, with each cabinet's counters and the history graph of one resource"
          caption="Resources as counted numbers, with a reason recorded for every change"
        />

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
