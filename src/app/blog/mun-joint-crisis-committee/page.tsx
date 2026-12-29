import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout, ChairScript, FactCard, TableWrap, Figure } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';

const TITLE = 'How to Run a Joint Crisis Committee (JCC) in Model UN';
const DESCRIPTION =
  'How two crisis rooms share one world: staffing, rules for messages between rooms, update timing, what each side can see and a planning checklist';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/mun-joint-crisis-committee',
  ogDescription: 'Run two crisis rooms in one world without letting them drift apart.',
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/mun-joint-crisis-committee',
  datePublished: '2026-12-22',
  dateModified: '2026-12-22',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/og-image.png',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/mun-joint-crisis-committee' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Joint Crisis Committees', item: 'https://gavelling.com/blog/mun-joint-crisis-committee' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'What does JCC mean in Model UN?',
    answer: 'JCC stands for Joint Crisis Committee: two or more crisis committees that sit in separate rooms and share one simulated world, so that what one room does changes what the other room faces.',
  },
  {
    question: 'How many delegates does a joint crisis committee need?',
    answer: 'There is no fixed number. Rooms of roughly 10 to 20 delegates each are a comfortable size, because each delegate needs room to act alone as well as in debate. Count your backroom staff before you set the room sizes.',
  },
  {
    question: 'Do delegates in a JCC ever meet the other room?',
    answer: 'Often only in a joint session, when the story calls for a negotiation or a summit. Some conferences also allow written messages or short meetings between named characters, delivered through the crisis staff.',
  },
  {
    question: 'Is a joint crisis committee suitable for beginners?',
    answer: 'It can be, if each room has an experienced chair and the delegates have already sat in a single crisis room. For a first crisis, one room is easier for delegates and for staff.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="mun-joint-crisis-committee"
        pitch="Two rooms, one world: keep each room's speakers, motions and clocks in order with Gavelling."
      >
        <p>A joint crisis committee is the format delegates talk about for years, and the one that falls apart fastest when staff are not ready. Two rooms sit at the same time. Each one acts, and the other one feels it. This guide is for the people who have to make those two rooms believe in the same world: how to design the sides, staff the backroom, set the rules for contact between rooms and keep the story in step.</p>
        <p>If you have not run a single crisis room yet, start with <Link href="/blog/how-to-run-crisis-committee">how to run a crisis committee</Link>. Everything there still applies. This page covers what changes when there are two rooms.</p>

        <H2>What Is a Joint Crisis Committee?</H2>
        <p>A joint crisis committee (JCC) is two or more crisis committees linked by one scenario. The classic shape is two opposing sides: two governments in a standoff, a government and a rebel council, or two companies fighting over the same market. Larger conferences sometimes link three or more rooms, such as two governments and an international body that neither of them controls.</p>
        <p>What separates a JCC from two crisis committees on the same topic is consequence. In a JCC, a fleet that one room sends out appears on the other room&rsquo;s horizon. If nothing crosses between the rooms, you are running two separate committees and can drop the word joint.</p>

        <H2>Decide These Before You Write Anything Else</H2>
        <p>Most JCC problems are decisions nobody made. Settle these as a staff, write the answers on one page and put that page in front of every backroomer.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Question</th><th>Choose</th></tr>
            </thead>
            <tbody>
              <tr><td>Can characters in one room write to the other?</td><td>Yes through staff, only certain roles, or never</td></tr>
              <tr><td>Are messages delivered word for word?</td><td>Word for word, or summarised and sometimes intercepted</td></tr>
              <tr><td>How long does a message or a troop movement take?</td><td>A stated travel time in the story, the same for both sides</td></tr>
              <tr><td>What does each room know about the other?</td><td>Public actions only, or public actions plus what spies find</td></tr>
              <tr><td>Who has the final word on reality?</td><td>One named crisis director across both rooms</td></tr>
              <tr><td>Is there a joint session?</td><td>Planned, possible if the story earns it, or none</td></tr>
            </tbody>
          </table>
        </TableWrap>

        <H2>Design Two Sides That Want Incompatible Things</H2>
        <p>The sides do not need equal strength. They do need equal things to do. A side with no army can still have the money, the harbour or the world&rsquo;s sympathy. Give each room at least one advantage the other cannot copy, and at least one weakness it knows about and the other side only suspects.</p>
        <FactCard title="Example: The Strait of Veyra">
          <p><strong>Room A, the Veyran Cabinet.</strong> Holds the only deep port on the strait. Has a larger navy, a debt it cannot pay this year and an election in three weeks.</p>
          <p><strong>Room B, the Dorvan Council.</strong> Depends on the strait for fuel. Has a smaller navy, a friendly neighbour with an air force and a general who has stopped returning calls.</p>
          <p><strong>The spark.</strong> A Dorvan tanker is stopped by a Veyran patrol boat at dawn, and each government receives a different account of what happened.</p>
        </FactCard>
        <p>Give every character a reason to deal with someone in the other room. A trade minister with a family business across the water is worth more to the story than a third general.</p>

        <H2>Staff Two Rooms With One Backroom in Mind</H2>
        <p>The backroom can sit in one place or two, but it has to think as one. As a starting point, plan these roles:</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Role</th><th>Job</th></tr>
            </thead>
            <tbody>
              <tr><td>Crisis director</td><td>Rules on reality for both rooms, decides what crosses between them</td></tr>
              <tr><td>Room lead, one per room</td><td>Runs that room&rsquo;s queue, knows its characters, warns the director early</td></tr>
              <tr><td>Backroomers</td><td>Answer directives. Give each one named characters so replies stay consistent</td></tr>
              <tr><td>World keeper</td><td>Keeps the single timeline and the map current. Writes nothing else at busy moments</td></tr>
              <tr><td>Chair, one per room</td><td>Runs procedure and tells the backroom what the room needs</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>The world keeper is the role small conferences skip and then miss. With two rooms, the staffer answering a Veyran submarine order has to know what Dorvan did ten minutes ago. Someone has to make that easy. The day to day work of answering is covered in the <Link href="/blog/mun-crisis-backroom-guide">crisis backroom guide</Link>.</p>

        <H2>Write the Rules for Contact Between Rooms</H2>
        <p>Read these out in both rooms at the start, and print them. Here is a set you can adapt.</p>
        <FactCard title="Cross Room Rules">
          <ol>
            <li>A message to a character in the other room goes to the crisis staff, never directly.</li>
            <li>Staff may deliver it, delay it, or report that it was intercepted. They will not rewrite its words.</li>
            <li>A meeting between characters from different rooms needs both to agree and staff to approve. It has a time limit.</li>
            <li>What is agreed in a meeting binds nobody until a directive carries it out.</li>
            <li>Delegates do not discuss the simulation across rooms outside these channels, including at lunch.</li>
          </ol>
        </FactCard>
        <Callout>Rule five is the one that gets broken. Say why it exists: a plot found out over lunch cannot be found out again in the room.</Callout>

        <H2>Keep the Two Rooms in Step</H2>
        <p>Rooms drift when one of them writes more, moves faster or gets the better backroomer. The fix is a shared update log that records, for every event, what each room is told and when.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>In story time</th><th>What happened</th><th>Veyra is told</th><th>Dorvan is told</th></tr>
            </thead>
            <tbody>
              <tr><td>06:00</td><td>Tanker stopped in the strait</td><td>Patrol boat acted after a warning was ignored</td><td>Unarmed tanker seized without warning</td></tr>
              <tr><td>09:30</td><td>Dorvan moves two ships north</td><td>Radar shows unknown vessels heading north</td><td>Ships under way, arrival at 15:00</td></tr>
              <tr><td>11:00</td><td>Veyran finance minister asks a foreign bank for a loan</td><td>The bank asks for port revenue as security</td><td>Nothing, unless a Dorvan spy asks</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>Release linked updates into both rooms within a few minutes of each other. Each version should be true from where that room is standing, and the two should never be impossible to reconcile. For ready made formats, see these <Link href="/blog/mun-crisis-update-examples">crisis update examples</Link>. If units move, agree how before the conference: our <Link href="/blog/mun-crisis-map">crisis map guide</Link> covers travel times and fog of war.</p>

        <H3>When One Room Is Much Faster</H3>
        <p>Do not punish the fast room. Give it a problem inside its own borders that the other room cannot see: a strike, a leak, a minister who resigns. Meanwhile give the slow room a deadline. Both get something to do, and the shared story waits without anyone noticing.</p>

        <H2>Plan the Joint Session</H2>
        <p>A joint session puts both rooms face to face, as a summit, a ceasefire talk or an emergency conference. It works when both sides have something to trade and a reason it cannot wait. It fails when it is two full rooms giving speeches at each other.</p>
        <ul>
          <li>Limit who speaks. Each side names a delegation of two to four, and everyone else passes notes to them.</li>
          <li>Give it one question to answer and a visible clock.</li>
          <li>Put one chair in charge and tell the other to watch.</li>
          <li>Hold staff updates during the session unless the talks stall.</li>
        </ul>
        <ChairScript>&ldquo;This joint session has thirty minutes and one question: under what terms does the strait reopen? Each delegation may speak through its named representatives. Anything agreed here takes effect only when both cabinets pass it as a directive.&rdquo;</ChairScript>

        <H2>Where Joint Crises Go Wrong</H2>
        <ul>
          <li><strong>Two realities.</strong> Staff in one room approve something the other room has already made impossible. One timeline, checked before answering, prevents it.</li>
          <li><strong>One sided attention.</strong> The director spends the day in the livelier room. Swap rooms on a schedule.</li>
          <li><strong>War in the first hour.</strong> Make early escalation costly, or there is nothing left to do on day two.</li>
          <li><strong>A private side story.</strong> Two delegates run a plot across rooms that nobody else can see. Let it surface through a newspaper or a leak.</li>
        </ul>

        <H2>Running a JCC on Gavelling Crisis</H2>
        <p><Link href="/crisis"><strong>Gavelling Crisis</strong></Link>, the crisis tool we build, opens to every organiser on 24 December 2026 and is free until 24 February 2027. A crisis can have several cabinets, each with its own committee room and chair. Directives from all of them reach one backroom, news can go to every room or to one cabinet only, and each cabinet&rsquo;s map shows what its own units can see. Delegates can ask characters in another cabinet for a meeting, which you can switch off.</p>
        <Figure
          src="/blog/crisis/crisis-chair-room.webp"
          width={1440}
          height={900}
          alt="A chair's screen in one cabinet room of the Cuban Missile Crisis demo, with a cabinet directive card waiting for the chair to decide"
          caption="Each cabinet keeps its own room, and its directives come up for its own chair"
        />

        <H2>A Planning Checklist</H2>
        <ul className="gv-check">
          <li>One crisis director named over both rooms.</li>
          <li>Cross room rules written, printed and read out.</li>
          <li>Each side has an advantage and a weakness.</li>
          <li>Travel times for messages and troops agreed.</li>
          <li>One shared timeline, with a person who owns it.</li>
          <li>Opening scenario written from both points of view.</li>
          <li>A joint session planned, with its question.</li>
          <li>A rehearsal where staff answer directives from both rooms at once.</li>
        </ul>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
