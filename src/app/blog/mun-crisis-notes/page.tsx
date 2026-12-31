import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout, FactCard, TableWrap, Figure } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';

const TITLE = 'MUN Crisis Notes: Examples and How to Build a Crisis Arc';
const DESCRIPTION =
  'For crisis delegates: what goes in a crisis note, three notes to send first, a worked six note arc and what to do when the backroom says no';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/mun-crisis-notes',
  ogDescription: 'Crisis note examples and a worked personal arc for MUN crisis delegates.',
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/mun-crisis-notes',
  datePublished: '2026-12-22',
  dateModified: '2026-12-22',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/og-image.png',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/mun-crisis-notes' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'MUN Crisis Notes', item: 'https://gavelling.com/blog/mun-crisis-notes' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'What is a crisis note in MUN?',
    answer: 'A crisis note is a private message to the crisis staff in which your character acts alone: giving an order, asking a question or writing to someone outside the room. Some conferences call it a personal or private directive.',
  },
  {
    question: 'What is a crisis arc?',
    answer: 'A crisis arc is a chain of connected notes that builds toward one goal of your own, where each note uses what the earlier ones gained.',
  },
  {
    question: 'How many crisis notes should you send?',
    answer: 'As many as you can write well while still taking part in debate. A few connected notes usually achieve more than many unrelated ones, and some conferences limit how often you may send.',
  },
  {
    question: 'Who should a crisis note be addressed to?',
    answer: 'To a person in the story who would carry it out, such as your deputy, your banker or a commander. Do not address it to the crisis staff unless your conference asks you to.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="mun-crisis-notes"
        pitch="Chairing the room while delegates write? Gavelling holds the speakers list, the motions and the clocks."
      >
        <p>In a crisis committee you play two games. One is out loud, in debate. The other happens on paper or on your phone, in notes only the crisis staff read. This guide is about the second: what a note needs, what to send first and how to string notes into an arc that changes the weekend.</p>
        <p>New to the format? Read <Link href="/blog/mun-crisis-committee-guide">how crisis committees work</Link> first. For committee directives and the wording of orders, see <Link href="/blog/mun-crisis-directive-guide">how to write a crisis directive</Link>.</p>

        <H2>What Goes in a Crisis Note</H2>
        <FactCard title="Crisis Note Template">
          <p><strong>Number and time.</strong></p>
          <p><strong>To:</strong> a named person who can do this.</p>
          <p><strong>From:</strong> your character.</p>
          <p><strong>Do this:</strong> the action, with a quantity and a deadline.</p>
          <p><strong>Why:</strong> one line, so staff can help you when details go wrong.</p>
          <p><strong>If it fails:</strong> your fallback.</p>
          <p><strong>Reply with:</strong> what you want to know.</p>
        </FactCard>
        <p>The &ldquo;why&rdquo; line is the one new delegates skip. A backroomer who knows your aim can offer you a better route than the one you asked for.</p>

        <H2>Three Notes to Send First</H2>
        <p>Before you try anything bold, find out what you have. The examples below come from an invented crisis in which you are the Minister of Transport of a country called Veyra.</p>
        <H3>The Inventory</H3>
        <FactCard title="Note 1">
          <p>To my permanent secretary. Send me by 10:00 a list of what this ministry controls: rail stock, port contracts, fuel reserves and the names of the three managers who would act on my word without asking the Prime Minister.</p>
        </FactCard>
        <H3>The Contact</H3>
        <FactCard title="Note 2">
          <p>To my cousin who chairs the dock workers&rsquo; union, by private letter. Lunch this week, somewhere quiet. I can get the new pension terms in front of cabinet, and I would like to know the port will stay open whatever happens in it.</p>
        </FactCard>
        <H3>The Listener</H3>
        <FactCard title="Note 3">
          <p>To my driver, who served in signals. Find out, without approaching anyone directly, which ministers have met the Dorvan attach&eacute; this month. Report to me in person. If anyone notices you, stop.</p>
        </FactCard>

        <H2>Build an Arc, One Note at a Time</H2>
        <p>Pick one goal you could explain in a sentence, such as &ldquo;I want to control the port before the government falls&rdquo;. Then work backwards: what would you need the day before that, and before that? Each note should use something the last one gave you.</p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Note</th><th>What you do</th><th>What it buys</th></tr>
            </thead>
            <tbody>
              <tr><td>1</td><td>Ask what your ministry controls</td><td>A list of assets and loyal managers</td></tr>
              <tr><td>2</td><td>Win over the dock union</td><td>A port that answers to you</td></tr>
              <tr><td>3</td><td>Learn who is talking to the other side</td><td>Something to use on a rival</td></tr>
              <tr><td>4</td><td>Move port security under a manager you trust</td><td>Physical control, explained as safety</td></tr>
              <tr><td>5</td><td>Give a newspaper the story about your rival</td><td>Attention pointed somewhere else</td></tr>
              <tr><td>6</td><td>Propose in debate that Transport runs the port in the emergency</td><td>The cabinet makes it official</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>Notice the last step happens out loud. Arcs that win usually surface in the room, where the chair and the other delegates see them.</p>

        <H2>Read the Reply Like Evidence</H2>
        <p>Replies often carry hints. A manager who &ldquo;agrees, for now&rdquo; wants something. A bill you did not expect is a resource you are running short of. A named person you have never heard of is the backroom offering you a thread. Pull it.</p>

        <H3>When the Answer Is No</H3>
        <p>A refusal tells you where the wall is. Ask what it would take, send the same aim to a different person, or pay the price the reply hinted at. Do not send the identical note again. If you think staff misread you, add a short clarification that says what you meant.</p>
        <Callout>Never write your whole plan in one note. It gives the backroom a single thing to refuse, and a single piece of paper to leak.</Callout>

        <H2>Mistakes That End an Arc Early</H2>
        <ul>
          <li>Writing what you want to be true instead of what someone should do.</li>
          <li>Ordering people who do not work for you.</li>
          <li>Ten unrelated plots, none with a second step.</li>
          <li>A coup announced in writing on the first morning.</li>
          <li>Going silent in debate. Chairs judge what they can see.</li>
        </ul>

        <H2>Keep a Log</H2>
        <p>Draw four columns on one page: number, what you asked, what came back, what it lets you do next. By the second day it is the difference between &ldquo;I think my cousin agreed&rdquo; and &ldquo;my cousin agreed in reply 2, on condition of the pension&rdquo;.</p>
        <p>Some conferences run notes on software, which keeps the log for you. In <Link href="/crisis"><strong>Gavelling Crisis</strong></Link>, open to every organiser from 24 December 2026, delegates send directives from a phone or laptop, see the outcome and reply under each one, and can add clarifications to the same thread. Your conference has to run the crisis on it, so check how notes are sent before you arrive.</p>
        <Figure
          src="/blog/crisis/crisis-delegate-directive.webp"
          width={390}
          height={844}
          narrow
          alt="A delegate's phone in the Cuban Missile Crisis demo showing the Send a Directive form with its kind, themes, title and text"
          caption="Sending a directive from a phone"
        />

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
