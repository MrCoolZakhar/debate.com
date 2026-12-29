import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout, TableWrap, Figure } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';

const TITLE = 'MUN Crisis Software and Tools Compared for 2027';
const DESCRIPTION =
  'Paper, Google Forms and Sheets, Gavelling Crisis, MaxiMUN and Master of Disaster: what each does for a crisis committee and how to choose';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/mun-crisis-software',
  ogDescription: 'The ways to run a MUN crisis committee, from paper to dedicated software.',
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/mun-crisis-software',
  datePublished: '2026-12-22',
  dateModified: '2026-12-22',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/og-image.png',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/mun-crisis-software' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'MUN Crisis Software', item: 'https://gavelling.com/blog/mun-crisis-software' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'Do you need special software to run a MUN crisis committee?',
    answer: 'No. Paper notes and a shared document have run crisis committees for years. Software earns its place when the backroom can no longer see who is waiting, what was decided and what each side has.',
  },
  {
    question: 'Is there free MUN crisis software?',
    answer: 'You can build a free set up from forms, spreadsheets and a chat app. Gavelling Crisis is free until 24 February 2027, and after that costs 2 credits per delegate per day.',
  },
  {
    question: 'What should crisis software do?',
    answer: 'At the least it should take directives, show which are waiting and who is answering them, return the reply to the right delegate and keep a record. A map, resources and news are worth having if your crisis uses them.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="mun-crisis-software"
        pitch="Whatever your backroom uses, Gavelling runs the committee room: speakers, motions, documents and voting."
      >
        <p>A crisis committee is a small office with a deadline every few minutes. Orders come in, someone has to answer them and the world has to stay consistent. This page compares the ways conferences do that. We make one of the tools listed, so read our entry with that in mind.</p>

        <H2>What a Crisis Set Up Has to Do</H2>
        <ul className="gv-check">
          <li>Receive directives with a sender and a time.</li>
          <li>Show what is waiting, and who has picked it up.</li>
          <li>Return the answer to that delegate and nobody else.</li>
          <li>Remember what was decided, so staff stay consistent.</li>
          <li>Publish news to the right rooms.</li>
          <li>Track resources and positions, if your crisis has them.</li>
          <li>Keep working when a laptop dies or a staffer goes to lunch.</li>
        </ul>

        <H2>Paper</H2>
        <p>Notepads, a runner and a folder for each delegate. It costs almost nothing, needs no accounts or Wi-Fi and keeps delegates looking up. The limits are handwriting, lost slips and the fact that only the person holding a note knows it exists. For one room with an experienced team it is still a sound choice.</p>

        <H2>Forms, Spreadsheets and a Chat App</H2>
        <p>The common home made set up: a form collects directives, a spreadsheet holds the queue and resources, a map app or slide holds positions and a chat carries the staff talk. It is free and everyone already knows the parts. The weakness is the joins. A reply has to be typed in one place, a resource changed in another and a unit moved in a third, and whichever one gets forgotten becomes the contradiction delegates find.</p>
        <p>If you go this way, give the queue a status column, a named owner per row and one staffer who checks the oldest row every ten minutes.</p>

        <H2>Dedicated Crisis Tools</H2>
        <p>These entries describe what each product&rsquo;s own public pages said on 22 December 2026. We have not tested the two we do not make.</p>

        <H3>Gavelling Crisis</H3>
        <p><Link href="/crisis"><strong>Gavelling Crisis</strong></Link> is ours. It opens to every organiser on 24 December 2026, is free until 24 February 2027 and then costs 2 credits per delegate per day. Delegates send personal, joint and cabinet directives. The backroom replies with an outcome, and the same reply can change resources, move units and publish news. There is a map with fog of war, meeting requests between characters, a Crisis Director screen and an Excel export at the end. The front room runs in Gavelling&rsquo;s own chair console, and a signed in visitor can try a Cuban Missile Crisis demo as anyone in it.</p>
        <p>Where it may not fit: it is for crisis committees inside a conference run on Gavelling, it runs in the browser, its crisis screens are in English and it is new.</p>
        <Figure
          src="/blog/crisis/crisis-directive-reply.webp"
          width={1440}
          height={900}
          alt="A directive open in the Gavelling Crisis backroom during the demo: the delegate's order, the reply being written, the outcome choices and what can change when the reply is sent"
          caption="One reply carries the outcome and the changes that go with it"
        />

        <H3>MaxiMUN</H3>
        <p>MaxiMUN (maximun.app) describes a workspace for directors, crisis teams and delegates. Its features page lists committee set up, a crisis clock, role permissions and announcements. It also lists directives that staff claim, discuss, clarify, grant, modify or deny, joint directives with signatures, an interactive map, a resource index, committee updates and announcements. We saw no price on that page.</p>

        <H3>Master of Disaster</H3>
        <p>Master of Disaster (masterofdisaster.co.uk) describes tools for organisers, the backroom and delegates. Its page lists directive filtering and replies, messages between delegates with backroom approval, a directive timer, character profiles, real time news and cabinet announcements, chairs&rsquo; notes on delegates and crisis statistics. It does not mention a map. It shows a price per participant per day in pounds, so check the current figure on the site before you budget.</p>

        <H2>Side by Side</H2>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Need</th><th>Paper</th><th>Forms and sheets</th><th>Gavelling Crisis</th><th>MaxiMUN</th><th>Master of Disaster</th></tr>
            </thead>
            <tbody>
              <tr><td>Directive queue</td><td>By hand</td><td>Build it</td><td>Yes</td><td>Yes</td><td>Yes</td></tr>
              <tr><td>Map</td><td>Printed</td><td>Separate app</td><td>Yes, with fog of war</td><td>Listed</td><td>Not mentioned</td></tr>
              <tr><td>Resources</td><td>By hand</td><td>Build it</td><td>Yes</td><td>Listed</td><td>Not mentioned</td></tr>
              <tr><td>News to delegates</td><td>Read aloud</td><td>Chat or screen</td><td>Yes</td><td>Listed</td><td>Listed</td></tr>
              <tr><td>Price</td><td>Printing</td><td>Usually free</td><td>Free until 24 February 2027</td><td>Not shown</td><td>Per participant per day</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p className="gv-note">&ldquo;Not mentioned&rdquo; means we did not find it on the public page, not that it does not exist. If something here has changed, <Link href="/contact">tell us</Link> and we will correct it.</p>
        <p>An older tool you may see recommended, the Deus Crisis Platform, is marked as gone by the guide site WiseMee.</p>

        <H2>Rehearse Before You Commit</H2>
        <p>Whichever you pick, spend an hour on a dry run with your real staff. Send a burst of directives, including two that conflict and one joint one. Answer them, change a resource, move a unit and publish a story. Then ask three questions. Could anyone see the oldest unanswered directive? Could a second staffer explain what was decided? Could a delegate find their reply without help?</p>
        <Callout>Keep a paper fallback whatever you choose. Decide in advance who says &ldquo;we are on paper now&rdquo;.</Callout>

        <H2>Which to Choose</H2>
        <ul>
          <li><strong>One small room, experienced staff:</strong> paper is enough.</li>
          <li><strong>One room, people who like spreadsheets:</strong> forms and sheets, with a strict queue.</li>
          <li><strong>Several rooms, a map or many private directives:</strong> a dedicated tool saves the most work.</li>
        </ul>
        <p>For the people side of the job, which no tool does for you, read <Link href="/blog/how-to-run-crisis-committee">how to run a crisis committee</Link> and the <Link href="/blog/mun-crisis-director-guide">crisis director guide</Link>. For committee software that is not about crisis, see <Link href="/blog/best-mun-software-2027">the best MUN software in 2027</Link>.</p>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
