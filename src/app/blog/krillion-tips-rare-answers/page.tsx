import type { Metadata } from 'next';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout, TableWrap } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';
import MunillionPreview from '@/components/blog/MunillionPreview';

// Written for searches like "krillion tips", "krillion strategy", "how to find rare answers", "how does krillion
// scoring work". Facts about Krillion come from krillion.io and its FAQ only. This page never gives a Krillion
// answer for any day; the strategy is general and the worked examples use MUNillion.
const TITLE = 'Krillion Tips: How to Find Rare Answers and Score Higher';
const DESCRIPTION =
  'A strategy guide for rare-answer games like Krillion and MUNillion: how rarity scoring works, why the first answer you think of scores least, and a simple routine for finding the better one in 30 seconds';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/krillion-tips-rare-answers',
  ogDescription: 'How to find the rare answer in games where the less common correct answer scores more.',
  image: 'https://gavelling.com/games/munillion-og.jpg?v=1',
  imageAlt: 'MUNillion, a daily game where the rarer answer scores more',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/krillion-tips-rare-answers',
  datePublished: '2026-12-16',
  dateModified: '2026-12-16',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/games/munillion-og.jpg?v=1',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/krillion-tips-rare-answers' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Krillion Tips', item: 'https://gavelling.com/blog/krillion-tips-rare-answers' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'How do I get a higher score in Krillion?',
    answer:
      'Give a correct answer that few other people would think of. The first answer that comes to mind is usually the common one, so write down a few more that fit the prompt and choose from the later ones, as long as you are sure they are correct.',
  },
  {
    question: 'Is the rarest possible answer always the best?',
    answer:
      'No. A wrong answer scores nothing, and a very obscure answer may simply not be on the list. A correct answer one or two steps past the obvious is usually the safer way to score well.',
  },
  {
    question: 'Does rarity come from what other players typed?',
    answer:
      "Krillion's FAQ says rarity depends on the question: some are scored against a database of how familiar words and names are, and others use AI help plus manual review. In MUNillion the scores are set by Gavelling in advance and are never computed from what players answer.",
  },
  {
    question: 'What if I misspell an answer?',
    answer:
      'Both Krillion and MUNillion can autocorrect near misses. In MUNillion a close answer gets a Did you mean prompt, and you submit again to confirm it. Typing the shorter, common spelling is the safest route.',
  },
  {
    question: 'Do you list the answers to today\'s Krillion?',
    answer:
      'No. Gavelling does not publish daily answers for other games. This guide covers strategy, and MUNillion shows you its whole answer list after you finish each day.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="krillion-tips-rare-answers"
        pitch="Gavelling makes MUNillion, a free daily game where the rarer correct answer scores more."
      >
        <MunillionPreview prompt="Name a country in Africa" answer="Eswatini" />
        <p>
          In a rare-answer game you are not trying to be right. Everybody is right. You are trying to be right in a way
          that nobody else was, and that takes a different kind of thinking. This guide is about that thinking: how the
          scoring works in games like Krillion, why the obvious answer scores least, and a routine for finding the better
          answer inside 30 seconds. You can practise it for free on <Link href="/munillion">today&apos;s MUNillion</Link>,
          a daily game with seven questions and no account needed.
        </p>
        <Callout>
          Gavelling makes MUNillion and is not affiliated with Krillion. We do not list the daily answers to any other
          game. This is about strategy, and every example here is made up for teaching.
        </Callout>

        <H2>How Rare-Answer Scoring Works</H2>
        <p>
          Krillion&apos;s own FAQ explains the idea. Its lists of accepted answers are built from sources such as
          dictionaries, wiki pages and encyclopedias. How rare an answer counts as depends on the question: some are
          judged against a database of how familiar words and names are, and others use AI help and manual review. Guesses
          that are close to an accepted answer or one of its aliases can be autocorrected.
        </p>
        <p>
          MUNillion works the same way in spirit and is stricter about the numbers. Every correct answer sits in a tier
          that Gavelling set before the game went live, and the score is never calculated from what players type on the
          day. The tiers are 10, 30, 60 and 85 points, plus exactly one answer per question worth 100, called The Gavel.
          A wrong answer, a pass or a timeout scores zero.
        </p>
        <p>
          One thing follows from this. Because the tiers are decided by how well known an answer is, not by how many people
          played today, the question to ask is never &quot;what will other players type?&quot; It is &quot;how well known
          is this answer in general?&quot;
        </p>

        <H2>Why Your First Answer Scores Least</H2>
        <p>
          The first answer your brain offers is the most familiar one, and the most familiar answer is the one the scoring
          calls common. For &quot;name a country in Africa&quot; the first countries most people reach for are the biggest
          and the most often in the news. Those sit in the lowest tiers precisely because everybody knows them.
        </p>
        <p>
          That is not a trick. It is the whole game. The first answer is a free signal telling you where the crowd is. Your
          job is to move away from it.
        </p>

        <H2>The 30 Second Routine</H2>
        <p>The routine has four steps, and it fits comfortably inside a 30 second timer.</p>
        <ol>
          <li><strong>Read the prompt twice.</strong> Check the category and any bracket hint. Misreading a prompt is the cheapest way to score zero.</li>
          <li><strong>Note your first answer and discard it.</strong> It is the common one. Do not type it.</li>
          <li><strong>Walk through a structure.</strong> Go region by region, letter by letter or era by era until you have three or four more candidates.</li>
          <li><strong>Pick one you are sure about, from the later half of your list.</strong> Type it before the last five seconds.</li>
        </ol>
        <p>
          The third step is where most of the points come from. A structure is anything that turns &quot;think of
          something&quot; into &quot;look through this&quot;: the map, the alphabet, a timeline, a list of committees. It
          makes your search deliberate, and that is what finds the answer in the long tail.
        </p>

        <H2>A Worked Example</H2>
        <p>
          Take a made-up prompt: &quot;Name a country in Africa.&quot; Your first answer is probably one of the large,
          well known countries. Discard it. Now walk the map. West Africa, then the Sahel, then the Horn, then the south,
          then the islands. At the islands and the small states you start to find countries that few people reach for in
          10 seconds. Pick the one you know best, check the spelling and submit.
        </p>
        <p>
          Now the same prompt in a different shape: &quot;Name a currency.&quot; The first answer is the dollar or the
          euro. Walk through regions of the world and you will find a long list of national currencies. The one you pick
          should be one you are sure exists and one you can spell.
        </p>

        <H2>Rare, Obscure and Wrong Are Different</H2>
        <p>
          The trap in every rare-answer game is going too far. An answer can be rare and correct, obscure and not on the
          list, or simply wrong. Only the first scores well, and it helps to keep the three apart.
        </p>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Kind of answer</th><th>What happens</th><th>What to do</th></tr>
            </thead>
            <tbody>
              <tr><td>Common and correct</td><td>Scores low, but it scores</td><td>Fine as a fallback when time is short</td></tr>
              <tr><td>Rare and correct</td><td>Scores high</td><td>This is the target</td></tr>
              <tr><td>Obscure and not on the list</td><td>May score nothing</td><td>Only use it when you are sure it is a true answer</td></tr>
              <tr><td>Wrong</td><td>Scores zero</td><td>Never worth the risk</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p>
          A good habit is to stay one or two steps past the obvious. That is far enough to beat the crowd and close enough
          that you can still be certain.
        </p>

        <H2>Tips That Work in Any Rare-Answer Game</H2>
        <H3>Use the topics you actually know</H3>
        <p>
          Everyone has a corner they know better than the crowd: a hobby, a region, a language, a sport. When a prompt
          touches your corner, you can reach answers most players never will. When it does not, play safe.
        </p>
        <H3>Type the plain spelling</H3>
        <p>
          Autocorrect helps, but it only helps with near misses. A long name in a rare spelling costs seconds. Type the
          shortest correct form and let the game confirm it.
        </p>
        <H3>Commit early</H3>
        <p>
          A good answer typed at 10 seconds beats a perfect one that arrives at 31. Decide by the halfway point, and use
          the second half to check the spelling.
        </p>
        <H3>Learn from the reveal</H3>
        <p>
          The best practice is the list you see after you finish. MUNillion shows every answer on every question once you
          are done, grouped by score and searchable, and each question has exactly one Gavel answer. Read the tiers
          and you start to feel where &quot;common&quot; ends and &quot;rare&quot; begins. Signed-in players can also replay
          the day for practice, which never changes the score that counts.
        </p>

        <H2>Why Model UN People Are Good at This</H2>
        <p>
          A delegate learns to look for the point other delegates will not make. In a crowded speakers list, the speech
          that stands out is rarely the one every other delegate gave. It is the argument from the corner of the topic
          that only you researched. That is the same move as finding the rare answer, which is why our post on{' '}
          <Link href="/blog/mun-krillion">Krillion for Model UN</Link> argues the format suits debate so well. For more
          games in the same spirit, see <Link href="/blog/games-like-krillion">games like Krillion</Link> and our{' '}
          <Link href="/blog/munillion-daily-mun-game">full guide to MUNillion</Link>.
        </p>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
