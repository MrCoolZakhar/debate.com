import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, Figure } from '@/components/blog/prose';

const TITLE = 'December 2026: Advent Calendar, MUNillion and Merry Crisis';
const DESCRIPTION =
  'Gavelling Monthly for December 2026: a new door every day until 24 December, the daily MUN game MUNillion, and Gavelling Crisis for crisis committees on Christmas Eve';
const OG_IMAGE = 'https://gavelling.com/blog/updates/gavelling-december-2026-og.jpg?v=1';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/gavelling-december-2026-update',
  ogDescription: 'An advent calendar with a door a day, the daily MUN game MUNillion and Gavelling Crisis on 24 December.',
  image: OG_IMAGE,
  imageAlt: 'The Gavelling advent calendar: 24 doors with pixel bows, door 1 open, and a scratch card with three matching prizes',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/gavelling-december-2026-update',
  datePublished: '2026-12-01',
  dateModified: '2026-12-01',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: OG_IMAGE,
  isPartOf: { '@type': 'CreativeWorkSeries', name: 'Gavelling Monthly' },
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/gavelling-december-2026-update' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Gavelling Monthly: December 2026', item: 'https://gavelling.com/blog/gavelling-december-2026-update' },
  ],
};

const IMG = '/blog/updates/december-2026';

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="gavelling-december-2026-update"
        pitch="Open a door a day on Gavelling until Christmas Eve, and play the daily MUN game for free."
      >
        <p>
          Hey hey, Peter and Christian here! December is our favourite month of the year, so we wanted to do something a
          bit special for it. This is the December edition of Gavelling Monthly, first sent to our mailing list on 1
          December 2026.
        </p>

        <H2>Gavelling&apos;s Advent Calendar (1 to 24 December)</H2>
        <p>
          Every day until Christmas Eve there&apos;s a new door on Gavelling. Just sign in and it pops up on the first page
          you open. Behind each door is a little scratch card, and if you get three of the same, it&apos;s yours.
        </p>
        <p>
          And what&apos;s behind them? Think <strong>exclusive stickers</strong>, <strong>conference discounts</strong> and{' '}
          <strong>free applications to ANY conference you want</strong>. Plus a few bigger surprises we&apos;re keeping quiet
          about for now.
        </p>
        <p>
          Missed a day? No worries, door 1 opens any day, and the red gift button next to your credits takes you back to
          the calendar.
        </p>
        <Figure
          src={`${IMG}/advent.jpg`}
          alt="The Gavelling advent calendar: 24 doors with pixel bows, door 1 open, and a scratch card with three matching prizes"
          width={1120}
          height={760}
        />
        <p>
          To open today&apos;s door, sign in at <Link href="/">gavelling.com</Link>.
        </p>

        <H2>Introducing MUNillion</H2>
        <p>
          It&apos;s our new daily MUN game. Every day there are 7 questions, 30 seconds each, and everyone in the world
          gets the same ones. The catch is that you want the answer nobody else thinks of: the rarer your correct answer,
          the more points you get. If you&apos;re the only one who said it, you take The Gavel and 100 points.
        </p>
        <p>
          The questions are about UN member states, committees, clauses, Security Council resolutions and MUN conferences.
          There&apos;s a new set every day at 06:00 UTC, and you don&apos;t even need an account to play.
        </p>
        <Figure
          src={`${IMG}/munillion.jpg`}
          alt="MUNillion: a pixel UN General Assembly hall and a delegate raising a placard that reads The Gavel, plus 100 points"
          width={1200}
          height={630}
        />
        <p>
          <Link href="/munillion">Play today&apos;s MUNillion</Link>, or read{' '}
          <Link href="/blog/munillion-daily-mun-game">how MUNillion works</Link>.
        </p>

        <H2>Merry Crisis (24 December)</H2>
        <p>
          This is the one we&apos;re most excited about. On Christmas Eve we&apos;re releasing{' '}
          <Link href="/crisis">Gavelling Crisis</Link>, made just for crisis committees. A <strong>live map</strong>,{' '}
          <strong>directive management</strong> and <strong>resource tracking</strong>, all connected with the{' '}
          <strong>frontroom</strong>. No more paper notes and ten group chats.
        </p>
        <Figure
          src={`${IMG}/crisis.jpg`}
          alt="Gavelling Crisis, the Crisis Director's screen for a Cuban Missile Crisis committee: the Caribbean map with naval units, directives waiting for a reply and a breaking news card"
          width={1120}
          height={760}
        />
        <p>
          Running a crisis before the 24th? We are trying Crisis out with a few conferences first, for free. Write to{' '}
          <a href="mailto:info@gavelling.com">info@gavelling.com</a> and tell us a bit about your committee.
        </p>
        <p>
          Happy holidays, and enjoy the Advent Calendar rewards!
          <br />
          Peter and Christian, founders of Gavelling
        </p>
        <p>
          More from Gavelling Monthly: the{' '}
          <Link href="/blog/gavelling-october-2026-update">October 2026 update</Link> and the{' '}
          <Link href="/blog/gavelling-november-2026-update">November 2026 update</Link>.
        </p>
      </ArticleLayout>
    </>
  );
}
