import type { Metadata } from 'next';
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, Figure } from '@/components/blog/prose';

const TITLE = 'November 2026: 300+ Sponsors, Smart Allocations and WorldMUN Chairs';
const DESCRIPTION =
  'Gavelling Monthly for November 2026: a directory of 300+ MUN sponsors for verified conferences, listing your conference for free, and chair applications at Harvard WorldMUN 2027';
const OG_IMAGE = 'https://gavelling.com/blog/updates/gavelling-november-2026-og.jpg?v=1';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/gavelling-november-2026-update',
  ogDescription: 'A sponsor directory for verified conferences, free conference listings and chairing at Harvard WorldMUN.',
  image: OG_IMAGE,
  imageAlt: 'A peek at the Gavelling MUN sponsor directory in Google Sheets: Red Bull, Hilton, Lufthansa, Domino\'s Pizza and Turkish Airlines with the MUN conferences they sponsored',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/gavelling-november-2026-update',
  datePublished: '2026-11-14',
  dateModified: '2026-11-14',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: OG_IMAGE,
  isPartOf: { '@type': 'CreativeWorkSeries', name: 'Gavelling Monthly' },
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/gavelling-november-2026-update' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Gavelling Monthly: November 2026', item: 'https://gavelling.com/blog/gavelling-november-2026-update' },
  ],
};

const IMG = '/blog/updates/november-2026';

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="gavelling-november-2026-update"
        pitch="List your conference on Gavelling for free, or find your next chair role on the Job Board."
      >
        <p>
          Hi, it&apos;s Peter and Christian, the two of us behind Gavelling. Here is what we worked on in November 2026,
          and one question we would love you to answer. This is the November edition of Gavelling Monthly, first sent to
          our mailing list.
        </p>

        <H2>300+ Sponsors, Yours With the Blue Checkmark</H2>
        <p className="gv-note">For verified conferences</p>
        <p>
          We put together a directory of over 300 companies and brands that have sponsored or partnered with MUN
          conferences: what they do, where they are and which conferences they backed. 227 of them work across two or
          more continents, and 41 are universities that recruit internationally. Every verified conference gets it from
          us.
        </p>
        <Figure
          src={`${IMG}/sponsors.jpg`}
          alt="A peek at the Gavelling MUN sponsor directory in Google Sheets: Red Bull, Hilton, Lufthansa, Domino's Pizza and Turkish Airlines with the MUN conferences they sponsored, the rest unlocked by the blue checkmark"
          width={1120}
          height={640}
          caption="A sneak peek at the sponsor directory."
        />
        <p>
          The checkmark comes with finishing the seven setup steps on your conference dashboard.{' '}
          <Link href="/account/conferences">Get the blue checkmark for your conference</Link>
        </p>

        <H2>Running a Conference? List It With Us</H2>
        <p className="gv-note">For organisers</p>
        <p>
          Organisers pay nothing and there is no platform fee. Delegate payments go straight into your own account, by
          card or bank transfer.
        </p>
        <p>
          Applications, smart allocations, position papers, study guides, awards and a live room for every committee all
          sit in one place. Your page comes in your own colours and is listed on Explore.
        </p>
        <Figure
          src={`${IMG}/allocations.jpg`}
          alt="Gavelling Smart Allocations: three applicants with their suggested country and committee, a match score and the reasons, each with an Assign button"
          width={540}
          height={640}
          narrow
        />
        <p>
          <Link href="/conferences/new">List your conference</Link>
        </p>

        <H2>Chair at Harvard WorldMUN</H2>
        <p className="gv-note">For chairs</p>
        <p>
          <Link href="/conferences/worldmun">Harvard WorldMUN 2027</Link> (Riga, Latvia, 14 to 18 March 2027) had Assistant
          Chair applications open on Gavelling until 23 November, for all ten committees (applications closed on 23
          November). Every one of them was listed on the <Link href="/explore/jobs">Job Board</Link>.
        </p>
        <Figure
          src={`${IMG}/worldmun-apply.jpg`}
          alt="The Harvard WorldMUN 2027 Assistant Chair application on Gavelling, open on a phone"
          width={540}
          height={770}
          narrow
        />
        <p>
          The advice still holds for the next conference you apply to:{' '}
          <Link href="/account/cv">complete your MUN CV</Link>. When you apply for a chair or secretariat role, it fills in
          what it can, and with Open to team roles on, organisers can find you.
        </p>

        <H2>How Are You Liking Gavelling?</H2>
        <p className="gv-note">For everyone</p>
        <p>
          Write to <a href="mailto:info@gavelling.com">info@gavelling.com</a>: it comes straight to the two of us. Tell us
          what works, what doesn&apos;t, and send us pictures from your committee if you have them. When we sent this
          edition, we said we would give a few of you Gavelling Unlimited for free.
        </p>
        <Figure
          src={`${IMG}/unlimited.jpg`}
          alt="The Gavelling Unlimited plan: apply to as many conferences as you like, premium MUN guides, applications shown first to organizers and job alerts"
          width={540}
          height={540}
          narrow
        />
        <p>
          Thanks for being part of this,
          <br />
          Peter and Christian, founders of Gavelling
        </p>
        <p>
          More from Gavelling Monthly: the{' '}
          <Link href="/blog/gavelling-october-2026-update">October 2026 update</Link> and the{' '}
          <Link href="/blog/gavelling-december-2026-update">December 2026 update</Link>.
        </p>
      </ArticleLayout>
    </>
  );
}
