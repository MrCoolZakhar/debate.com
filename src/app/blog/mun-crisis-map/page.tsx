import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, Callout, FactCard, TableWrap, Figure } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';

const TITLE = 'MUN Crisis Maps: Troop Tracking, Movement and Fog of War';
const DESCRIPTION =
  'How to run a map in a crisis committee: what to put on it, travel times, combat without dice, fog of war and a troop tracker you can copy';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/mun-crisis-map',
  ogDescription: 'Track troops, set travel times and run fog of war in a MUN crisis committee.',
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/mun-crisis-map',
  datePublished: '2026-12-22',
  dateModified: '2026-12-22',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/og-image.png',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/mun-crisis-map' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'MUN Crisis Maps', item: 'https://gavelling.com/blog/mun-crisis-map' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'Does every crisis committee need a map?',
    answer: 'No. A corporate board or a press scandal rarely needs one. Use a map when distance and position change what is possible, as in a war, a blockade, an evacuation or a disaster.',
  },
  {
    question: 'How do you track troop movements in MUN?',
    answer: 'Keep one list of units with an owner, strength, position and current order, and one map drawn from that list. One staffer updates both, so they never disagree.',
  },
  {
    question: 'What is fog of war in a crisis committee?',
    answer: 'Fog of war means each side sees only what its own people could know. Its units and territory are visible to it, and the other side appears only where something can observe it.',
  },
  {
    question: 'How do you decide who wins a battle in MUN crisis?',
    answer: 'Most crisis staff rule on it rather than roll for it. Compare strength, position, supply, surprise and the quality of the order, then give a result with losses on both sides.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="mun-crisis-map"
        pitch="While the backroom moves the units, Gavelling keeps the committee's speakers, motions and clocks."
      >
        <p>A map changes how delegates think. &ldquo;Send reinforcements&rdquo; is a sentence anyone can write. A delegate who can see that the only road runs through a town the other side holds has to plan. This guide covers when a map is worth the work, what to put on it and how to keep it honest, whether you use a printed sheet or software.</p>

        <H2>Decide What the Map Is For</H2>
        <p>Pick the one question your map answers: who holds which land, where the forces are, or how far help has to travel. A map that tries to show trade, alliances, weather and public opinion at once is read by nobody. Keep those in a resource sheet.</p>
        <p>Then choose the scale. A civil war needs towns, roads and rivers. A naval standoff needs sea, ports and ranges. Choose the date too, since a historical crisis on a modern map puts borders where none existed.</p>

        <H2>Keep a Unit List Beside the Map</H2>
        <p>The map shows where things are. The list says what they are. Update the list first and draw from it.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Unit</th><th>Owner</th><th>Strength</th><th>Position</th><th>Current order</th><th>Arrives</th></tr>
            </thead>
            <tbody>
              <tr><td>1st Coastal Brigade</td><td>Veyra</td><td>4,000 men</td><td>Port of Sel</td><td>Hold the docks</td><td>In place</td></tr>
              <tr><td>Northern Squadron</td><td>Veyra</td><td>5 ships</td><td>Strait, west side</td><td>Guard the tanker</td><td>In place</td></tr>
              <tr><td>Corvette group</td><td>Dorvan</td><td>2 ships</td><td>South of the strait</td><td>Escort shipping north</td><td>14:00</td></tr>
              <tr><td>Fighter wing</td><td>Dorvan&rsquo;s ally</td><td>24 aircraft</td><td>Across the border</td><td>Waiting for a request</td><td>Not moving</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>Name units as delegates would. A general who is told the Coastal Brigade has mutinied cares more than one told that Unit 3 has.</p>

        <H2>Set Travel Times Before the Conference</H2>
        <p>Staff argue about movement when nobody has fixed it. Write house rules in story time and tell delegates what they are. These are example rules for a small theatre, not historical facts, so set your own.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Moving</th><th>Example house rule</th></tr>
            </thead>
            <tbody>
              <tr><td>Infantry on foot</td><td>About 25 km a day</td></tr>
              <tr><td>Troops by road or rail</td><td>Across the country in one to two days, if the line is held</td></tr>
              <tr><td>Ships</td><td>Across the strait in half a day</td></tr>
              <tr><td>Aircraft</td><td>Anywhere on the map within the hour, if they have a base in range</td></tr>
              <tr><td>A written message</td><td>Ten minutes of real time</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>Also decide how story time runs against real time. Many rooms simply announce the date when it moves, which is easier than a running clock.</p>

        <H2>Turn an Order Into a Movement</H2>
        <ol>
          <li>Check that the sender can give the order.</li>
          <li>Check the route: distance, who holds the ground, fuel and food.</li>
          <li>Add one piece of friction if the order was vague.</li>
          <li>Mark the departure on the list with an arrival time.</li>
          <li>Move the map when it arrives, and tell whoever could see it.</li>
        </ol>
        <FactCard title="A Movement Order Delegates Can Copy">
          <p><strong>To:</strong> Commander, 1st Coastal Brigade.</p>
          <p><strong>Order:</strong> Move two battalions from Sel to the Orrin bridge by the coast road, leaving tonight.</p>
          <p><strong>On arrival:</strong> Hold the bridge. Fire only if fired on.</p>
          <p><strong>If blocked:</strong> Halt, report to me and do not force the road.</p>
        </FactCard>
        <p>Delegates who write like this get the result they meant. The <Link href="/blog/mun-crisis-directive-guide">directive writing guide</Link> explains why.</p>

        <H2>Resolve Fighting Without Dice</H2>
        <p>Dice are fine if your delegates want a war game. Most crisis committees want a story, so rule on it. Score the two sides on a few things and say which decided the result.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Factor</th><th>Ask</th></tr>
            </thead>
            <tbody>
              <tr><td>Strength</td><td>How many, and with what?</td></tr>
              <tr><td>Ground</td><td>Who is defending a bridge, a port or a hill?</td></tr>
              <tr><td>Supply</td><td>Who can keep this up for a week?</td></tr>
              <tr><td>Surprise</td><td>Did the other side know, and did anyone warn them?</td></tr>
              <tr><td>The order</td><td>Was it specific, with a plan for failure?</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <Callout>Give losses to the winner too. A victory that costs nothing teaches a room to attack again.</Callout>

        <H2>Run Fog of War</H2>
        <p>Fog of war is what makes intelligence worth buying. With paper, keep a master map in the backroom and a separate map for each side, showing its own forces and only the enemy it has spotted. Mark old sightings with the time they were made and let them go stale. Never update a delegate&rsquo;s map with something nobody on their side could have seen.</p>
        <p>This matters even more in a <Link href="/blog/mun-joint-crisis-committee">joint crisis committee</Link>, where the other side sits next door.</p>

        <H2>Paper, Slides or Software</H2>
        <p>A large printed map with coloured pins is quick, visible and hard to break, and it cannot hide anything from anyone who walks past. A slide or shared drawing is easy to copy for each side and tedious to keep current. Crisis software ties the map to the units and can apply the fog for you, in exchange for setting it up first.</p>
        <p>In <Link href="/crisis"><strong>Gavelling Crisis</strong></Link>, which opens to every organiser on 24 December 2026, the map can be the modern world, the borders of a year from 1815 to 2010, or your own picture. Units carry a strength, each cabinet sees what its own units can see, and changes wait in a draft until staff send them to delegates. A history tab replays what moved.</p>
        <Figure
          src="/blog/crisis/crisis-map.webp"
          width={1440}
          height={900}
          alt="The staff map of the Cuban Missile Crisis demo: Cuba and the Caribbean with units from both cabinets and one unit selected"
          caption="The staff map shows every unit on both sides"
        />
        <Figure
          src="/blog/crisis/crisis-map-fog.webp"
          width={1440}
          height={900}
          alt="The same Cuban Missile Crisis map seen by a delegate of one cabinet, showing only their own forces and what those can see"
          caption="The same moment as one cabinet sees it"
        />

        <H2>Common Map Mistakes</H2>
        <ul>
          <li><strong>Armies that teleport.</strong> Fix travel times and keep to them.</li>
          <li><strong>A map that lags the story.</strong> Give it to one person who does nothing else when fighting starts.</li>
          <li><strong>Too many units.</strong> A dozen named ones are more playable than sixty counters.</li>
          <li><strong>A war only the military can play.</strong> Make roads, food and ports matter, so the other ministers have moves.</li>
        </ul>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
