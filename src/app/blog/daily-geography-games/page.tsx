import type { Metadata } from 'next';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout, TableWrap } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';
import MunillionPreview from '@/components/blog/MunillionPreview';

// Written for searches like "daily geography games", "games like Worldle", "geography games like Wordle".
// Facts about other games come from each game's own site (worldle.teuteuf.fr, seterra.com, sporcle.com,
// timeguessr.com) and, for MapTap, from TechCrunch and NPR. Nothing here says a game is unblocked, and no
// daily answer is given for any game.
const TITLE = 'Daily Geography Games Like Wordle: Free Country and Map Puzzles';
const DESCRIPTION =
  'The best free daily geography games to play in a break, from country outlines to map taps, how they differ, and a daily game where the rarer correct answer wins';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/daily-geography-games',
  ogDescription: 'Free daily geography games like Wordle, and one where the rare answer wins.',
  image: 'https://gavelling.com/games/munillion-og.jpg?v=1',
  imageAlt: 'MUNillion, a free daily game with country and world questions',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/daily-geography-games',
  datePublished: '2026-12-16',
  dateModified: '2026-12-16',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/games/munillion-og.jpg?v=1',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/daily-geography-games' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Daily Geography Games', item: 'https://gavelling.com/blog/daily-geography-games' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'What is the best daily geography game like Wordle?',
    answer:
      'Worldle is the closest in shape: one puzzle a day, six guesses and a hint after every guess. MapTap suits you better if you like tapping places on a map, and MUNillion suits you better if you like recalling facts under a timer.',
  },
  {
    question: 'Are daily geography games free?',
    answer:
      'The daily game is free on most of them. Worldle says its puzzle archive needs a paid Premium Membership, and Seterra links to a pricing page. MUNillion at gavelling.com/munillion is free and needs no account.',
  },
  {
    question: 'How do I get better at geography games?',
    answer:
      'Learn countries in groups, by region, and learn their neighbours. Then use the games for practice: Seterra for drilling maps, a daily puzzle for habit, and a recall game such as MUNillion to find the gaps in what you know.',
  },
  {
    question: 'Is there a daily geography game where the rarest answer wins?',
    answer:
      'Yes. In MUNillion the rarer your correct answer, the more points it scores, up to 100 for The Gavel. Many of its questions are about countries, flags and cities. It is made by Gavelling and is free.',
  },
  {
    question: 'Are these games made by Gavelling?',
    answer:
      'Only MUNillion. Worldle, MapTap, TimeGuessr, Seterra and Sporcle are made by other people, and Gavelling is not affiliated with them.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="daily-geography-games"
        pitch="Gavelling makes MUNillion, a free daily game of countries, flags and world questions."
      >
        <MunillionPreview prompt="Name a landlocked country" answer="Bolivia" />
        <p>
          Wordle made one puzzle a day a habit, and geography fits the idea better than almost anything. Countries have
          shapes, neighbours, flags and capitals, so a good game can ask you the same kind of question a thousand ways. This
          guide goes through the free daily geography games worth your break, what each one asks of you, and one that adds a
          twist: <Link href="/munillion">MUNillion</Link>, a free daily game where the rarer your correct answer, the more
          it scores.
        </p>
        <Callout>
          Gavelling makes MUNillion, one of the games below. The other games here are made by other people, and Gavelling is
          not affiliated with any of them.
        </Callout>

        <H2>What Makes a Good Daily Geography Game</H2>
        <p>
          Three things separate a game you play for a week from one you play for a year. It has to be short, because a
          daily game that takes twenty minutes becomes a chore. It has to teach you something, so that losing still leaves
          you knowing a new country. And it has to change shape often enough that you cannot coast on one trick.
        </p>
        <p>
          Geography games come in roughly three kinds. Clue games give you hints and let you narrow the answer down. Map
          games ask you to point at a place. Recall games ask you to name as much as you can from memory. The list below
          has all three.
        </p>

        <H2>Worldle: Guess the Country From Its Outline</H2>
        <p>
          Worldle shows you the silhouette of a mystery country or territory, and you get six guesses. After each guess it
          tells you the distance to the target, an arrow for the direction and a proximity percentage. Its own site says
          the daily game is free in your browser, while the puzzle archive needs a paid Premium Membership and the site
          shows ads. It is made by Teuteuf Games.
        </p>
        <p>
          It rewards a very specific skill: recognising a shape. Islands, long thin countries and countries with an
          unusual border are the easy ones. The hard ones are the round, blocky shapes in the middle of a continent, where
          the distance hint does most of the work.
        </p>

        <H2>MapTap: Tap the Place on the Map</H2>
        <p>
          MapTap is a newer daily game, on the web and as an app. TechCrunch describes five questions a day. Each one names
          a city, or sometimes a historic event or battle site, and you tap where you think it is on a map. Each answer
          earns up to 100 points depending on how close your tap lands, and later questions count for more, so a full game
          is scored out of 1,000. NPR also recommended it in a roundup of daily puzzle games in September 2026.
        </p>
        <p>
          It is the best of the group for building a mental map, because you are not choosing from a list. You are putting
          a pin where you believe a place sits, and the game shows you how far off you were.
        </p>

        <H2>TimeGuessr: Where and When</H2>
        <p>
          TimeGuessr has singleplayer, multiplayer and daily modes. NPR describes the core idea as looking at a photo and
          choosing on a map where it was taken and on a timeline what year it was. That makes it half geography and half
          history, which is a good fit if you like to reason from clues such as clothes, cars and architecture.
        </p>

        <H2>Seterra: Practice With Map Quizzes</H2>
        <p>
          Seterra is not a daily puzzle, and that is the point. It describes itself as a map quiz site with more than 400
          quizzes, covering countries, capitals, flags, rivers, mountains and major cities for every continent, plus a
          World set that includes UN member states. Its site labels playing as free, offers printable versions, lists mobile apps
          and is available in 12 languages. If you keep failing the same part of the map in a daily game, Seterra is where you
          fix it.
        </p>

        <H2>Sporcle: Name Everything You Can</H2>
        <p>
          Sporcle has been running since 2007 and is closer to a library of quizzes than a single game. Its quizzes come in
          formats such as classic lists, map clicks and picture clicks, the listings show a time limit, and it runs a
          handful of daily games as well. Its site says a free account gives unlimited quizzes and puzzle games, and it
          links to a paid membership that can remove ads. The format trains recall: you either have the country in your
          head or you do not.
        </p>

        <H2>MUNillion: Recall, With a Twist</H2>
        <p>
          MUNillion is built by Gavelling for the Model UN community, but anyone can play it. Every day brings seven
          questions with 30 seconds each, the same for every player. Many are about the world: a country in Africa, a
          landlocked country, a flag with a star, an Olympic host city. A few are about Model UN itself.
        </p>
        <p>
          The twist is the scoring. You type one answer, and a correct answer scores from 10 points for the answer
          everyone gives up to 85 for a very rare one. Exactly one answer per question earns 100 points, called The Gavel.
          A wrong answer or a timeout scores zero. A new game opens at 06:00 UTC, it is free and you do not need an
          account. <Link href="/munillion">Play today&apos;s MUNillion</Link>, or read{' '}
          <Link href="/blog/munillion-daily-mun-game">how the scoring works</Link> before you start.
        </p>

        <H2>How the Games Compare</H2>
        <TableWrap>
          <table>
            <thead>
              <tr><th>Game</th><th>What you do</th><th>Cost, as the game says</th></tr>
            </thead>
            <tbody>
              <tr><td>Worldle</td><td>Guess a country from its outline in six tries</td><td>Daily game free, archive Premium</td></tr>
              <tr><td>MapTap</td><td>Tap five places on a map</td><td>Check the site for current options</td></tr>
              <tr><td>TimeGuessr</td><td>Place a photo on a map and a timeline</td><td>Check the site for current options</td></tr>
              <tr><td>Seterra</td><td>Practise map quizzes at your own pace</td><td>Play is free, pricing page for extras</td></tr>
              <tr><td>Sporcle</td><td>Name everything in a timed quiz</td><td>Free account, paid membership for no ads</td></tr>
              <tr><td>MUNillion</td><td>Name one answer to seven questions, rarer scores more</td><td>Free, no account needed</td></tr>
            </tbody>
          </table>
        </TableWrap>
        <p className="gv-note">Prices and features change, so check each site before you rely on a detail.</p>

        <H2>How to Get Better at Geography Games</H2>
        <H3>Learn in regions, not in a list</H3>
        <p>
          A list of nearly 200 countries is hard to hold. Seven or eight countries that touch each other is easy. Pick one
          region, learn the countries and their neighbours, then move on. A daily game will show you quickly which region
          you skipped.
        </p>
        <H3>Use the games for different jobs</H3>
        <p>
          Play a clue game such as Worldle for the habit. Use Seterra to drill the part you keep missing. Use a recall game
          to find out what you actually carry in your head when the clock is running. They are three different muscles.
        </p>
        <H3>Look for the second answer</H3>
        <p>
          In MUNillion the first country you think of is the one most players will type, so it scores least. The skill is
          to keep going: think of the next five countries that fit and pick one of the later ones. Our guide to{' '}
          <Link href="/blog/krillion-tips-rare-answers">finding rare answers</Link> goes through it step by step, and our{' '}
          <Link href="/blog/un-trivia-questions">UN trivia questions</Link> are a good way to warm up.
        </p>

        <H2>Why Delegates Play These Games</H2>
        <p>
          Model UN rewards people who know the world. A delegate who can place a country, name its neighbours and recall its
          alliances writes a stronger speech and spots a bloc faster. Our guides to{' '}
          <Link href="/blog/mun-country-research">researching your country</Link> and{' '}
          <Link href="/blog/mun-games">MUN games for clubs</Link> pick up where a daily game leaves off, and a club can
          start its meeting with one round of MUNillion in four minutes.
        </p>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
