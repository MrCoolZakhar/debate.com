import type { Metadata } from 'next';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, H3, Callout } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';
import MunillionPreview from '@/components/blog/MunillionPreview';

// Written for the searches around Krillion we show for but rarely win (owner, 1 Dec 2026):
// krillion unlimited, krillion free, krillion io, one in a krillion, krillion type games,
// make your own krillion. Facts about Krillion come from krillion.io and its FAQ only.
const TITLE = 'Games Like Krillion: Daily Games Where the Rare Answer Wins';
const DESCRIPTION =
  "Played today's Krillion and want more? Krillion Unlimited and the archive, free daily games with the same rarer-is-better idea, and how to make your own";

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/games-like-krillion',
  ogDescription: 'Daily games where the rare answer wins, and how to make your own.',
  image: 'https://gavelling.com/games/munillion-og.jpg?v=2',
  imageAlt: 'MUNillion, a daily game where the rarer answer scores more',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/games-like-krillion',
  datePublished: '2026-12-01',
  dateModified: '2026-12-01',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/games/munillion-og.jpg?v=2',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/games-like-krillion' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'Games Like Krillion', item: 'https://gavelling.com/blog/games-like-krillion' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'Is there a Krillion Unlimited?',
    answer:
      'Yes. Alongside the daily game, krillion.io lists an Unlimited mode, an Archive of past days and themed packs. If you want a different set of rare-answer questions, MUNillion at gavelling.com/munillion has a new game every day and signed-in players can replay it up to 50 times.',
  },
  {
    question: 'Is Krillion free?',
    answer:
      "You can play Krillion's daily game in your browser. Its FAQ says that unlocking any themed pack removes ads across the site, so some extras are paid. MUNillion is completely free, with no sign-up needed.",
  },
  {
    question: 'What games are like Krillion?',
    answer:
      'The closest are games that reward the answer other people did not think of: MUNillion, the TV quiz Pointless and the party game Scattergories. For a daily habit next to them, Wordle, Worldle, Globle and Flagle are free browser games with a new puzzle every day.',
  },
  {
    question: 'How do I make my own Krillion-style game?',
    answer:
      'Pick a prompt with many correct answers, have everyone write one answer in secret, then reveal them together. Score a correct answer nobody else gave highest, an answer two people gave lower, and a common one lowest. A wrong answer scores nothing.',
  },
  {
    question: 'Is MUNillion made by Krillion?',
    answer: 'No. MUNillion is made by Gavelling and is not affiliated with Krillion.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="games-like-krillion"
        pitch="Gavelling makes MUNillion, a free daily game where the rarer answer scores more."
      >
        <p>
          Want a free daily game with the same rare-answer idea right now? <Link href="/munillion">Play today&apos;s MUNillion</Link>,
          no sign-up needed.
        </p>
        <MunillionPreview prompt="Name a country in Africa" answer="Eswatini" />
        <p>
          Krillion turned a simple idea into a daily habit: you get a prompt, you give one answer, and the rarer your
          correct answer, the more it scores. Once today&apos;s round is done, the wait until tomorrow feels long. This
          guide covers the rest of Krillion itself, the games that share its rarer-is-better idea, and how to run your
          own version with friends or a class.
        </p>
        <Callout>
          Gavelling makes MUNillion, one of the games below. Neither Gavelling nor MUNillion is affiliated with Krillion.
        </Callout>

        <H2>How Krillion Works</H2>
        <p>
          Krillion lives at krillion.io under the tagline &quot;one in a krillion&quot;. Its FAQ says the lists of accepted answers are put together from dictionaries
          and wiki pages, and that how rare an answer is gets judged against data on how familiar people are with it
          where that data exists, with AI help and manual review where it does not. That is the whole trick: two
          players can both be right, and the one who found the less obvious answer wins.
        </p>

        <H2>More Krillion: Unlimited, the Archive and Themed Packs</H2>
        <p>
          If you want more Krillion rather than something new, look at the menu on krillion.io. Next to the daily game
          it lists Unlimited, an Archive of past days, My Krillion, Friends and themed packs. You can play the daily game
          in your browser, and the FAQ says that unlocking any themed pack removes ads across the site.
        </p>

        <H2>Games Like Krillion</H2>
        <H3>MUNillion</H3>
        <p>
          MUNillion is the closest relative, built by Gavelling for the Model UN community but playable by anyone. Every
          day there are seven questions with 30 seconds each, such as a country in Africa, an Olympic host city or a
          landlocked country, plus a question about Model UN. Answers score from 10 points up to 100, and exactly one
          answer per question earns the top prize, called The Gavel. A new game starts at 06:00 UTC, there is a global
          leaderboard, and signed-in players can replay the day&apos;s questions. It is free and needs no account.{' '}
          <Link href="/munillion">Play today&apos;s MUNillion</Link>, or read{' '}
          <Link href="/blog/munillion-daily-mun-game">how MUNillion scores</Link>.
        </p>
        <H3>Pointless</H3>
        <p>
          The BBC quiz show Pointless has run since 2009 on the same instinct. Before each show, 100 people are asked
          the questions, and a correct answer scores one point for every person who gave it, so the lowest score wins.
          A correct answer nobody gave is &quot;pointless&quot; and scores zero, the best result there is. There is an
          official Pointless app.
        </p>
        <H3>Scattergories</H3>
        <p>
          The classic party game rewards the same thing from a different angle. Everyone writes an answer for each
          category starting with the same letter, and you only score for answers no other player wrote. It is the
          easiest way to get the Krillion feeling around a table.
        </p>
        <H3>Family Feud, the opposite</H3>
        <p>
          Family Feud flips the rule. A survey of 100 people sets the board, and the more people gave an answer, the
          more it is worth. Playing it straight after Krillion is a good test of how differently you think when the
          obvious answer suddenly wins.
        </p>

        <H2>Daily Games to Play Alongside It</H2>
        <p>
          These are not rare-answer games, but they share the one-puzzle-a-day rhythm and they are all free in the
          browser:
        </p>
        <ul>
          <li>Wordle: guess a five-letter word in six tries, with coloured hints after each guess</li>
          <li>Worldle: guess a country from its outline in six tries, with distance and direction hints</li>
          <li>Globle: find the mystery country on a globe, with a daily game and an unlimited mode</li>
          <li>Flagle: work out a new flag each day, with hints after every wrong guess</li>
        </ul>
        <p>
          If flags and countries are your strength, MUNillion asks about them most days too.
        </p>

        <H2>Make Your Own Krillion-Style Game</H2>
        <p>
          You do not need an app to play the idea with friends, a class or a club. Here is a version that takes five
          minutes to set up:
        </p>
        <ol>
          <li>Pick a prompt with many correct answers, such as a country that borders France or a fruit that is red</li>
          <li>Give everyone 30 seconds to write one answer in secret</li>
          <li>Reveal all the answers at once</li>
          <li>Score 100 for a correct answer nobody else gave, 60 if two people gave it, 30 if three or more did, and 0 for a wrong answer</li>
          <li>Play seven prompts and add up the totals</li>
        </ol>
        <p>
          The prompts that work best have one famous answer everyone reaches for and a long tail behind it. For more
          ideas aimed at debaters, see our list of <Link href="/blog/mun-games">MUN games for delegates and clubs</Link>,
          and if your group already plays MUNillion together, our{' '}
          <Link href="/blog/mun-krillion">Krillion for Model UN</Link> page explains where the game came from.
        </p>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
