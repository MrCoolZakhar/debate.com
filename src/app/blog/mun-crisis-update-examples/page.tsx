import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout, FactCard, TableWrap, Figure } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';

const TITLE = 'MUN Crisis Update Examples: Eight Formats You Can Copy';
const DESCRIPTION =
  'Eight worked crisis updates, from a news flash to an ultimatum, with a blank template and a check to run before you read one out';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/mun-crisis-update-examples',
  ogDescription: 'Eight crisis update examples and a template for MUN backrooms.',
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/mun-crisis-update-examples',
  datePublished: '2026-12-22',
  dateModified: '2026-12-22',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/og-image.png',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/mun-crisis-update-examples' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Crisis Update Examples', item: 'https://gavelling.com/blog/mun-crisis-update-examples' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'What is a crisis update in MUN?',
    answer: 'A crisis update is news from the crisis staff that changes the situation the committee is debating. It can be read out, shown on a screen, handed over on paper or sent to delegates directly.',
  },
  {
    question: 'How long should a crisis update be?',
    answer: 'Short enough to hold a room that is mid argument. About 60 to 150 words read aloud is a good target. Put longer detail in a document delegates can read afterwards.',
  },
  {
    question: 'How often should crisis updates arrive?',
    answer: 'Often enough that the committee always has something to act on, and rarely enough that it can finish acting. Many rooms work well with one every 20 to 30 minutes, adjusted to how fast delegates move.',
  },
  {
    question: 'Who writes crisis updates?',
    answer: 'The crisis director or a backroom staffer writes them, and the director approves anything that cannot be undone, such as a death, an invasion or a change of government.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="mun-crisis-update-examples"
        pitch="Deliver the news, then let the room answer it, with speakers, motions and clocks on Gavelling."
      >
        <p>A good crisis update stops a room mid sentence and gives it something to decide. A weak one is a paragraph of bad weather that everyone nods at. Below are eight formats with a worked example of each, all from one invented scenario so you can see how they build on each other. Copy the shape and change the world.</p>
        <p>The scenario: two states, Veyra and Dorvan, share a narrow strait. Delegates sit as the Veyran cabinet. Every name and event here is fictional.</p>

        <H2>What Every Crisis Update Needs</H2>
        <FactCard title="Blank Template">
          <p><strong>Source and time:</strong> who is telling us, and when in the story.</p>
          <p><strong>What happened:</strong> one concrete sentence.</p>
          <p><strong>Why it matters to this room:</strong> a person, place or resource they control.</p>
          <p><strong>What is now urgent:</strong> a deadline, a demand or a question.</p>
          <p><strong>What is still unknown:</strong> the gap a delegate can investigate.</p>
        </FactCard>
        <p>The last line is the one most updates leave out. A gap invites a directive. A complete story invites silence.</p>

        <H2>Example 1: The Opening Scenario</H2>
        <FactCard title="Cabinet Briefing, Monday 06:40">
          <p>At 05:55 a Veyran patrol boat stopped the Dorvan tanker Halle inside the strait. Shots were fired across her bow. Dorvan calls it piracy and has given until noon to release the ship. The Veyran captain reports cargo that does not match the manifest. The holds have not yet been opened. The President expects a recommendation from this cabinet before 11:00.</p>
        </FactCard>
        <p><strong>Why it works:</strong> a problem already under way, two deadlines and an unopened hold that several ministers will want to control.</p>

        <H2>Example 2: The News Flash</H2>
        <FactCard title="Radio Meridian, Breaking, 08:15">
          <p>Crowds have gathered at the port of Sel after footage showed Veyran sailors boarding the Halle. Dock workers say they will not unload any ship until the government explains. The port handles most of the country&rsquo;s fuel. Police have not moved.</p>
        </FactCard>
        <p><strong>Why it works:</strong> it gives the interior and economy ministers a problem of their own, and &ldquo;police have not moved&rdquo; asks a question without stating it.</p>

        <H2>Example 3: The Intelligence Report</H2>
        <FactCard title="Restricted, Naval Intelligence, 09:05">
          <p>Two Dorvan corvettes left Arn harbour at 08:30 heading north. At current speed they reach the strait at about 14:00. A signal from the lead ship was partly decoded and includes the words &ldquo;recover&rdquo; and &ldquo;before inspection&rdquo;. Confidence: moderate.</p>
        </FactCard>
        <p><strong>Why it works:</strong> an arrival time the room can plan around, and a fragment that can be read two ways. State the confidence, so delegates learn that reports can be wrong.</p>

        <H2>Example 4: The Ultimatum</H2>
        <FactCard title="Note From the Government of Dorvan, 10:00">
          <p>The Government of Dorvan requires the release of the Halle, her crew and her cargo, unopened, by 12:00 today. If this is done, Dorvan will treat the matter as a navigation error. If it is not, Dorvan will escort its own shipping through the strait by whatever means are necessary.</p>
        </FactCard>
        <p><strong>Why it works:</strong> it offers a way out with a price. The word &ldquo;unopened&rdquo; does the most work.</p>

        <H2>Example 5: The Newspaper Front Page</H2>
        <FactCard title="The Sel Courier, Tuesday">
          <p><strong>WHO OPENED THE HOLD?</strong> A port official tells the Courier that crates were removed from the Halle during the night on the signature of a cabinet member. The government has said the ship was not inspected. The official declined to name the minister but said the paper has it in writing.</p>
        </FactCard>
        <p><strong>Why it works:</strong> it turns a private directive into a public problem without telling anyone who sent it. Use this format to surface secret actions.</p>

        <H2>Example 6: The Intercepted Message</H2>
        <FactCard title="Intercept, Delivered to One Delegate Only">
          <p>&ldquo;The finance minister has agreed to the meeting. Same hotel. He says the loan can wait if the ship is released quietly.&rdquo;</p>
        </FactCard>
        <p><strong>Why it works:</strong> it rewards the delegate who set up surveillance, and hands them a choice between using it in the room or holding it. Send private material privately.</p>

        <H2>Example 7: The Report With Numbers</H2>
        <FactCard title="Ministry of Energy, 16:00">
          <p>With the port closed, fuel reserves stand at nine days. Hospitals are provided for. Bus services in the capital will be cut by a third from Thursday unless deliveries resume. The army holds a separate reserve of its own.</p>
        </FactCard>
        <p><strong>Why it works:</strong> a number that counts down, and a second reserve that someone will propose taking. If you state a number, record it, because delegates will quote it back.</p>

        <H2>Example 8: The Final Hour</H2>
        <FactCard title="Joint Statement Deadline, Sunday 11:00">
          <p>The mediator&rsquo;s aircraft lands at noon. She will sign an agreement that both governments can accept, or she will report to the Security Council that none exists. Dorvan&rsquo;s draft is attached. It does not mention the cargo.</p>
        </FactCard>
        <p><strong>Why it works:</strong> it gives the committee a way to end. Nothing new explodes. The room has a document, a silence in it and one hour.</p>

        <H2>Match the Format to the Job</H2>
        <TableWrap>
          <table>
            <thead>
              <tr><th>You want the room to</th><th>Send</th></tr>
            </thead>
            <tbody>
              <tr><td>Act together, now</td><td>Ultimatum or cabinet briefing</td></tr>
              <tr><td>Think about public opinion</td><td>News flash or front page</td></tr>
              <tr><td>Investigate</td><td>Intelligence report with a gap in it</td></tr>
              <tr><td>Turn on each other</td><td>Leak or intercept</td></tr>
              <tr><td>Manage a shortage</td><td>Report with numbers</td></tr>
              <tr><td>Reach an ending</td><td>A deadline with a draft attached</td></tr>
            </tbody>
          </table>
        </TableWrap>

        <H2>Check an Update Before You Read It Out</H2>
        <ul className="gv-check">
          <li>Does it follow from something a delegate did or failed to do?</li>
          <li>Does it agree with the timeline and every number already stated?</li>
          <li>Can at least two characters do something about it in the next ten minutes?</li>
          <li>Is the source clear, and could it be wrong?</li>
          <li>Is it within the limits your conference set on violence and real people?</li>
        </ul>
        <Callout>Read it aloud once in the backroom. If the reader stumbles or a staffer asks what it means, the room will do both.</Callout>

        <H2>How to Deliver an Update</H2>
        <H3>In the Room</H3>
        <p>Warn the chair, wait for the speaker to finish, then deliver it standing up and hand over a written copy. Vary the delivery now and then: a staffer arriving as a messenger or a recorded broadcast gets attention once, and stops working the fourth time.</p>
        <H3>On Screens and Phones</H3>
        <p>With <Link href="/crisis"><strong>Gavelling Crisis</strong></Link>, which opens to every organiser on 24 December 2026, the crisis team writes a headline, a story and a source, chooses every room or one cabinet, and publishes. It appears in the live room and on delegates&rsquo; own screens, numbered, with the older stories still there to reread. An image or a file can go with it.</p>
        <Figure
          src="/blog/crisis/crisis-news-composer.webp"
          width={1440}
          height={900}
          alt="The crisis news composer in the Cuban Missile Crisis demo, with a headline, story, source and the choice of who sees it"
          caption="Writing an update: the story, its source and which rooms see it"
        />
        <Figure
          src="/blog/crisis/crisis-delegate-news.webp"
          width={390}
          height={844}
          narrow
          alt="A published crisis news story as a delegate sees it on a phone, with its number, source, headline and picture"
          caption="The same story on a delegate's phone"
        />
        <p>Whatever you use, keep a numbered log of every update. It is how staff stay consistent, and how you answer a delegate who says that never happened. More on that in the <Link href="/blog/mun-crisis-backroom-guide">crisis backroom guide</Link>. If your updates move troops or ships, pair them with a <Link href="/blog/mun-crisis-map">crisis map</Link>.</p>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
