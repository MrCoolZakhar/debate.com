import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, Figure } from '@/components/blog/prose';

const TITLE = 'October 2026: Advisor Board, Topic Picker, Yields and Chair Titles';
const DESCRIPTION =
  'Gavelling Monthly for October 2026: follow every delegate across rooms, pick the topic before you start, yield time properly, give chairs titles and put chairing awards on your MUN CV';
const OG_IMAGE = 'https://gavelling.com/blog/updates/gavelling-october-2026-og.jpg?v=1';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/gavelling-october-2026-update',
  ogDescription: 'Yes, we heard you. Again. Six things you asked for, now live on Gavelling.',
  image: OG_IMAGE,
  imageAlt: 'Gavelling on a laptop running a committee and on a phone in a delegate\'s hand, beside the words You asked. We built it.',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/gavelling-october-2026-update',
  datePublished: '2026-10-09',
  dateModified: '2026-10-09',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: OG_IMAGE,
  isPartOf: { '@type': 'CreativeWorkSeries', name: 'Gavelling Monthly' },
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/gavelling-october-2026-update' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Gavelling Monthly: October 2026', item: 'https://gavelling.com/blog/gavelling-october-2026-update' },
  ],
};

const IMG = '/blog/updates/october-2026';

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="gavelling-october-2026-update"
        pitch="Follow your delegates across every room, and chair with yields, topics and titles, free on Gavelling."
      >
        <p>
          Yes, we heard you. Again. You told us what was missing, and this is what we built in a week. This is the October
          2026 edition of Gavelling Monthly, first sent to our mailing list by Peter and Christian, the two of us behind
          Gavelling.
        </p>

        <Figure
          src={`${IMG}/hero.jpg`}
          alt="Gavelling on a laptop running a committee and on a phone in a delegate's hand, beside the words You asked. We built it."
          width={1120}
          height={720}
        />

        <H2>Follow Every Delegate, in Every Room</H2>
        <p className="gv-note">For faculty advisors and observers</p>
        <p>
          Add the rooms your delegates are in and get one list of who speaks next across all of them, with roughly how
          long until each of yours is up. No more running between committees hoping you made it in time.
        </p>
        <Figure
          src={`${IMG}/advisor.jpg`}
          alt="The advisor board: Japan speaking now in DISEC, then Brazil and Spain next, with India, Indonesia and Germany a few speakers away, across DISEC and UNHRC"
          width={1120}
          height={750}
        />
        <p>
          <Link href="/advisor">Open the advisor board</Link>
        </p>

        <H2>Pick the Topic, Then Start</H2>
        <p className="gv-note">For chairs</p>
        <p>
          Chairing a committee with two or three topics? Choose which one opens debate the moment you start, and switch
          later with one click. Delegates see the change straight away.
        </p>
        <Figure
          src={`${IMG}/topic.jpg`}
          alt="The topic picker: Which topic opens debate? Three DISEC topics numbered 1 to 3, and the Switch topic button under the committee name"
          width={1120}
          height={800}
        />

        <H2>Yields, Done Properly</H2>
        <p className="gv-note">For chairs</p>
        <p>
          When a delegate yields, give their remaining time to the next speaker or to any delegation you choose.
          Gavelling adds it to the next speaker&apos;s clock, or times it for the delegation you pick.
        </p>
        <Figure
          src={`${IMG}/yield.jpg`}
          alt="The chair's floor with Japan on 0:41, and the Yield panel offering that time to Brazil, the next speaker, or to another delegation"
          width={1120}
          height={820}
        />
        <p>
          <Link href="/sessions">Start a session</Link>
        </p>

        <H2>Titles on the Dais</H2>
        <p className="gv-note">For organisers</p>
        <p>
          Invite your chairs as Chair, Vice Chair, Co-Chair or Rapporteur, so delegates always know who is leading the
          room.
        </p>
        <Figure
          src={`${IMG}/chair-roles.jpg`}
          alt="An ECOSOC committee card showing its dais: Sofia Marin, Vice Chair; Peter Zakhar, Chair; Jonas Weber, Rapporteur"
          width={1120}
          height={760}
        />
        <p>
          <Link href="/account/conferences">Invite your chairs</Link>
        </p>

        <H2>Your Chairing Awards, on Your CV</H2>
        <p className="gv-note">For chairs</p>
        <p>
          Add Best Chair, Best Dais or Outstanding Chair to your MUN CV, or write in your own. The work you do on the dais
          finally counts too.
        </p>
        <Figure
          src={`${IMG}/awards-hult.jpg`}
          alt="A MUN CV entry for Hult Model United Nations 2024, Bicameral Crisis, with the Best Chair award"
          width={1120}
          height={700}
        />
        <p>
          <Link href="/account/cv">Update your MUN CV</Link>
        </p>

        <H2>84 Free Guides, and 7 Premium Ones</H2>
        <p className="gv-note">For everyone</p>
        <p>
          From your first conference to a position paper chairs remember, plus premium playbooks like how to fund a
          conference or delegation through sponsorship. Those were the numbers when we sent this edition in October.
        </p>
        <Figure
          src={`${IMG}/blog.jpg`}
          alt="The MUN Guides page: three premium playbooks with Unlock with Unlimited, and three free guides below"
          width={1120}
          height={740}
        />
        <p>
          <Link href="/blog">Read the guides</Link>
        </p>

        <H2>Tell Us What to Build Next</H2>
        <p>
          Write to <a href="mailto:info@gavelling.com">info@gavelling.com</a> with anything: a bug, a feature you wish we
          had, or something you love. It comes straight to us, and we read every one.
        </p>
        <p>
          More from Gavelling Monthly: the{' '}
          <Link href="/blog/gavelling-november-2026-update">November 2026 update</Link> and the{' '}
          <Link href="/blog/gavelling-december-2026-update">December 2026 update</Link>.
        </p>
      </ArticleLayout>
    </>
  );
}
