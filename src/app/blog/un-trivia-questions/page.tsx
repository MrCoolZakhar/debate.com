import type { Metadata } from 'next';
// Hover, tap or focus prefetch, never on sight (Vercel cost, 30 Nov 2026).
import Link from '@/app/conferences/IntentLink';
import { pageMetadata, JSONLD_PUBLISHER } from '@/lib/seo';
import ArticleLayout from '@/components/blog/ArticleLayout';
import { H2, Callout } from '@/components/blog/prose';
import Faq, { type FaqItem } from '@/components/blog/Faq';
import MunillionPreview from '@/components/blog/MunillionPreview';

// Written for searches like "UN trivia questions", "United Nations quiz", "UN quiz questions and answers".
// Every question here is original wording about long-settled UN facts; none is a question from MUNillion's
// daily games, and nothing here depends on who holds an office today.
const TITLE = 'UN Trivia Questions: 30 Questions and Answers for Students';
const DESCRIPTION =
  'Thirty original United Nations trivia questions with answers, grouped by history, structure and agencies, plus how to run them as a class or club quiz and a free daily game to play after';

export const metadata: Metadata = pageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: '/blog/un-trivia-questions',
  ogDescription: 'Thirty UN trivia questions with answers, and a free daily game to keep playing.',
  image: 'https://gavelling.com/games/munillion-og.jpg?v=1',
  imageAlt: 'MUNillion, a free daily game with UN and world questions',
  imageSize: { width: 1200, height: 630 },
  type: 'article',
});

const articleSchema = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: TITLE,
  description: DESCRIPTION,
  url: 'https://gavelling.com/blog/un-trivia-questions',
  datePublished: '2026-12-16',
  dateModified: '2026-12-16',
  author: { '@type': 'Organization', name: 'Gavelling', url: 'https://gavelling.com' },
  publisher: JSONLD_PUBLISHER,
  image: 'https://gavelling.com/games/munillion-og.jpg?v=1',
  mainEntityOfPage: { '@type': 'WebPage', '@id': 'https://gavelling.com/blog/un-trivia-questions' },
};

const breadcrumbSchema = {
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://gavelling.com' },
    { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://gavelling.com/blog' },
    { '@type': 'ListItem', position: 3, name: 'UN Trivia Questions', item: 'https://gavelling.com/blog/un-trivia-questions' },
  ],
};

const FAQ: FaqItem[] = [
  {
    question: 'How many countries are in the United Nations?',
    answer:
      'There are 193 member states. The Holy See and the State of Palestine are non-member observer states.',
  },
  {
    question: 'What is the best way to run a UN quiz in class?',
    answer:
      'Split the room into teams, read each question once, give 20 seconds to write an answer, then reveal. Score one point per correct answer and play a tiebreaker if teams finish level.',
  },
  {
    question: 'Is there a daily UN trivia game?',
    answer:
      'MUNillion at gavelling.com/munillion has seven questions every day, many about the UN, countries and Model UN. You get 30 seconds a question, and the rarer your correct answer, the more it scores. It is free and needs no account.',
  },
  {
    question: 'Which UN facts do Model UN delegates need most?',
    answer:
      'The six principal organs, how the Security Council votes and which five members hold a veto, the role of the General Assembly, and the work of the big agencies. The quiz below covers all of them.',
  },
];

export default function Article() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <ArticleLayout
        slug="un-trivia-questions"
        pitch="Gavelling makes MUNillion, a free daily game with questions about the UN and the world."
      >
        <MunillionPreview prompt="Name a UN member state in Asia" answer="Bhutan" />
        <p>
          Here are 30 United Nations trivia questions with answers, written for students, teachers and Model UN clubs. They
          start easy and get harder, and they cover history, how the UN is built and what its agencies do. When you have
          finished, you can keep going with <Link href="/munillion">MUNillion</Link>, a free daily game with seven new
          questions every day, many about the UN and the countries in it.
        </p>
        <Callout>
          To use this as a quiz, copy the questions without the answers, or fold the answers away. Every answer here is a
          settled fact, so the quiz will not go out of date.
        </Callout>

        <H2>Round 1: Founding and History</H2>
        <ol>
          <li>In which year was the United Nations founded? <strong>1945.</strong></li>
          <li>Which organisation did the UN replace as the world&apos;s main international body? <strong>The League of Nations.</strong></li>
          <li>In which US city was the UN Charter signed in June 1945? <strong>San Francisco.</strong></li>
          <li>How many original member states did the UN have? <strong>51.</strong></li>
          <li>On which date is United Nations Day marked each year? <strong>24 October.</strong></li>
          <li>How many member states does the UN have today? <strong>193.</strong></li>
          <li>Which country is the newest UN member, having joined in 2011? <strong>South Sudan.</strong></li>
          <li>Which two states are non-member observer states of the UN? <strong>The Holy See and the State of Palestine.</strong></li>
          <li>In 1971, which government took China&apos;s seat at the UN? <strong>The People&apos;s Republic of China.</strong></li>
          <li>Which country took over the Soviet Union&apos;s seat at the UN after 1991? <strong>Russia.</strong></li>
        </ol>

        <H2>Round 2: How the UN Is Built</H2>
        <ol>
          <li>In which city is the UN headquarters? <strong>New York City.</strong></li>
          <li>The UN has six principal organs. Name the one where every member state has one vote. <strong>The General Assembly.</strong></li>
          <li>Which principal organ has 15 members? <strong>The Security Council.</strong></li>
          <li>Which five countries are permanent members of the Security Council? <strong>China, France, Russia, the United Kingdom and the United States.</strong></li>
          <li>How many elected, non-permanent members sit on the Security Council, and for how long? <strong>Ten, for two-year terms.</strong></li>
          <li>How many votes does an ordinary Security Council resolution need to pass? <strong>Nine, with no permanent member voting against.</strong></li>
          <li>Which principal organ sits in The Hague rather than New York? <strong>The International Court of Justice.</strong></li>
          <li>Name the UN&apos;s six official languages. <strong>Arabic, Chinese, English, French, Russian and Spanish.</strong></li>
          <li>Which principal organ stopped meeting in 1994 after the last trust territory became independent? <strong>The Trusteeship Council.</strong></li>
          <li>Besides New York, name one other major UN office city. <strong>Geneva, Vienna or Nairobi.</strong></li>
        </ol>

        <H2>Round 3: Agencies and Big Ideas</H2>
        <ol>
          <li>Which agency leads on global health? <strong>The World Health Organization.</strong></li>
          <li>Which UN fund works for children&apos;s rights and health? <strong>UNICEF.</strong></li>
          <li>Which agency covers education, science and culture and is based in Paris? <strong>UNESCO.</strong></li>
          <li>Which agency, based in Rome, works on food and agriculture? <strong>The Food and Agriculture Organization.</strong></li>
          <li>Which agency protects refugees? <strong>The UN Refugee Agency, UNHCR.</strong></li>
          <li>Which UN programme won the Nobel Peace Prize in 2020? <strong>The World Food Programme.</strong></li>
          <li>In which year did the General Assembly adopt the Universal Declaration of Human Rights? <strong>1948.</strong></li>
          <li>How many Sustainable Development Goals are there, and what is the target year? <strong>17, with a target of 2030.</strong></li>
          <li>Which Sustainable Development Goal is number 13? <strong>Climate action.</strong></li>
          <li>What colour are the helmets and berets of UN peacekeepers? <strong>Light blue.</strong></li>
        </ol>

        <H2>How to Run It as a Class or Club Quiz</H2>
        <p>
          Teams of three or four work best. Read each question once, give 20 seconds to write an answer, then reveal and
          score one point for each correct answer. Keep a tiebreaker ready, such as &quot;name the six official
          languages&quot;, where teams earn a point for each language.
        </p>
        <p>
          For a Model UN club, use Round 2 as a warm-up before teaching{' '}
          <Link href="/blog/mun-committee-types">committee types</Link> or the{' '}
          <Link href="/blog/mun-security-council-guide">Security Council</Link>. For new members, our{' '}
          <Link href="/blog/mun-for-beginners">beginner&apos;s guide to MUN</Link> and the{' '}
          <Link href="/blog/mun-glossary">MUN glossary</Link> cover the vocabulary the questions use.
        </p>

        <H2>Keep Playing: A Daily UN Game</H2>
        <p>
          A fixed list of questions runs out. MUNillion does not: it is a free daily game made by Gavelling, with seven new
          questions every day and 30 seconds for each. Some ask about countries, committees and the Security Council. You
          type one answer, and the rarer your correct answer, the more it scores, with exactly one 100 point answer per
          question. A new game opens at 06:00 UTC and you do not need an account.{' '}
          <Link href="/munillion">Play today&apos;s MUNillion</Link>, or read{' '}
          <Link href="/blog/munillion-daily-mun-game">how it works</Link>.
        </p>
        <p>
          If you like the idea of a game where the less common answer wins, see{' '}
          <Link href="/blog/krillion-tips-rare-answers">our guide to finding rare answers</Link>, and for more games your
          club can play together, <Link href="/blog/mun-games">MUN games for delegates and clubs</Link>.
        </p>

        <H2>Frequently Asked Questions</H2>
        <Faq items={FAQ} />
      </ArticleLayout>
    </>
  );
}
