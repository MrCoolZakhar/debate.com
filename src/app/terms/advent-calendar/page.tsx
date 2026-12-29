import Link from '@/app/conferences/IntentLink';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { LegalShell, LegalSection } from '@/components/LegalPage';
import { COMPANY } from '@/lib/companyDetails';

// The Gavelling Advent Calendar terms (owner, 1 Dec 2026). Linked from the calendar's
// "What You Can Win" list and the "You won" pop-up (ADVENT_TERMS_PATH, src/lib/advent.ts).
// The limits live only in the database (advent_prize_caps per day, advent_prize_totals for the
// whole calendar, 2 Dec 2026) and change by day, so this page names no numbers. The odds are
// deliberately not published here (owner, 1 Dec 2026).

export const metadata: Metadata = pageMetadata({
  title: 'Advent Calendar Terms',
  description: 'The rules and prizes of the Gavelling Advent Calendar, 1 to 24 December 2026.',
  path: '/terms/advent-calendar',
});

const EFFECTIVE_DATE = 'December 16, 2026';
const CONTACT_EMAIL = 'info@gavelling.com';
const OPERATOR = COMPANY.name ?? 'Gavelling';

const A = { color: '#1B3828', fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 } as const;
const UL = 'list-disc ps-5 mt-2 space-y-1';

// No odds and no per-prize numbers on this page: the prizes and what each one is.
const PRIZES_TABLE: [string, string][] = [
  ['1 credit', 'One Gavelling credit, added to your account.'],
  ['3 credits', 'Three Gavelling credits, added to your account.'],
  ['1 month of Unlimited', '30 days of Gavelling Unlimited, added after any Unlimited you already have.'],
  ['$10 conference voucher', 'USD 10 off your own delegate fee at a conference hosted on Gavelling.'],
  ['$50 conference voucher', 'USD 50 off your own delegate fee at a conference hosted on Gavelling.'],
  ['A custom gavel', 'A real gavel with a name you choose, sent by the team.'],
  ['Free MUNs for a year', 'Your own delegate fees at conferences hosted on Gavelling for a year.'],
];

const LIMITS_LINE = 'Which prizes can be won changes from gift to gift, each prize has a limit set by Gavelling, and a gift\'s prizes are released in parts through its day. When a limit is reached, the remaining cards do not win that prize.';

export default function AdventCalendarTermsPage() {
  return (
    <LegalShell
      title="Advent Calendar"
      italicWord="Terms"
      effectiveDate={EFFECTIVE_DATE}
      intro={
        <>
          <p>
            These terms cover the Gavelling Advent Calendar, the daily scratch card on gavelling.com from 1 to 24 December
            2026. They add to our <Link href="/terms" style={A}>Terms of Service</Link> and{' '}
            <Link href="/privacy" style={A}>Privacy Policy</Link>; where they differ, these terms win for the calendar.
          </p>
          <p className="mt-3" style={{ color: '#6B5F52' }}>
            In short: it is free, one card a day per person, and the conference prizes pay delegate fees of conferences
            hosted on Gavelling, nothing else. Questions:{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} style={A}>{CONTACT_EMAIL}</a>.
          </p>
        </>
      }
    >
      <LegalSection n={1} title="Who Runs It">
        <p>
          The calendar is run by {OPERATOR}{' '}(&quot;we&quot;, &quot;us&quot;). It is free. Nothing has to be bought to
          take part, and buying credits, Unlimited or anything else does not change anyone&apos;s chances.
        </p>
      </LegalSection>

      <LegalSection n={2} title="Who Can Take Part">
        <ul className={UL}>
          <li>Anyone with a Gavelling account, signed in. One account per person.</li>
          <li>
            Members of the Gavelling team and the people they live with can open gifts but cannot win the prizes the team
            sends by hand (sections 6 to 8).
          </li>
          <li>
            If you are under 18, we may ask a parent or guardian to confirm before we send a prize that the team sends by
            hand.
          </li>
        </ul>
      </LegalSection>

      <LegalSection n={3} title="How It Works">
        <ul className={UL}>
          <li>There are 24 gifts, one for each day from 1 to 24 December 2026.</li>
          <li>
            Each gift opens at 06:00 UTC on its own date, for everyone in the world at once. Each account can open every gift once. A gift you did not open on its date
            stays open for you until the calendar closes at 06:00 UTC on 1 January 2027. No new gift comes out after 24
            December, and gift 15 ended on 24 December.
          </li>
          <li>
            The result is decided by our server at the moment the gift is opened. Scratching the card only shows it;
            how or how much you scratch changes nothing. Opening the same gift again shows the same card.
          </li>
          <li>Three of the same picture on your card wins that prize. Our record of the draw is final.</li>
        </ul>
      </LegalSection>

      <LegalSection n={4} title="Prizes">
        <p>These are the prizes a gift can hold. {LIMITS_LINE}</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ textAlign: 'start', color: '#6B5F52' }}>
                <th className="py-2 pe-4 text-start font-semibold">Prize</th>
                <th className="py-2 text-start font-semibold">What it is</th>
              </tr>
            </thead>
            <tbody>
              {PRIZES_TABLE.map(([name, what]) => (
                <tr key={name} style={{ borderTop: '1px solid #E4DCCB' }}>
                  <td className="py-2 pe-4 font-semibold">{name}</td>
                  <td className="py-2">{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className={UL}>
          <li>
            The conference vouchers and the custom gavel can only be won on some gifts, and Free MUNs for a year may be
            added on a later date. A draw that would give a prize that is not available is a card with no prize.
          </li>
          <li>When a prize has reached its limit, a draw that would have given it is a card with no prize.</li>
          <li>One prize per gift. Prizes are for the account that won them and cannot be transferred, sold or swapped.</li>
          <li>
            Each person can win at most 2 prizes across the whole calendar, and at most one of them can be a conference
            voucher or the custom gavel. After that, cards show no prize.
          </li>
          <li>No prize can be exchanged for cash, except where the law says it must be.</li>
        </ul>
      </LegalSection>

      <LegalSection n={5} title="Credits and Unlimited">
        <ul className={UL}>
          <li>
            Credits are added to your account the moment you win and work like any other credit on Gavelling (for
            example one application, or one premium guide). They cannot be refunded, moved to another account or turned
            into money.
          </li>
          <li>
            A month of Unlimited starts the moment you win and lasts 30 days, added after any Unlimited you already have.
            It does not renew, needs no payment details and cannot be paused or moved.
          </li>
        </ul>
      </LegalSection>

      <LegalSection n={6} title="Conference Vouchers ($10, $30 and $50)">
        <ul className={UL}>
          <li>
            A voucher pays up to its amount (USD 10, USD 30 or USD 50) towards <strong>your own delegate fee</strong> (a delegate
            or head delegate place) at <strong>a conference hosted on Gavelling</strong>, anywhere in the world.
          </li>
          <li>
            To claim a voucher, email <a href={`mailto:${CONTACT_EMAIL}`} style={A}>{CONTACT_EMAIL}</a> from the address
            on your Gavelling account within 30 days of winning it. A voucher that is not claimed in time lapses, and we
            do not send reminders.
          </li>
          <li>
            &quot;Hosted on Gavelling&quot; means the conference takes its applications and payments through Gavelling.
            Conferences marked &quot;Added by Gavelling&quot;, and conferences that take applications or payments
            somewhere else, do not count.
          </li>
          <li>
            It covers the delegate fee only. It does not cover accommodation, travel, food, socials, merchandise, add-ons,
            deposits, faculty advisor or observer fees, or anyone else&apos;s fee.
          </li>
          <li>
            Your application must be accepted and the fee paid through Gavelling. We then pay the voucher amount either
            to the conference or back to you against that payment; we choose which.
          </li>
          <li>
            The amount is converted into the conference&apos;s currency at our rate on the day we pay it. If the fee is
            lower than the voucher, the rest is lost. One voucher per conference fee.
          </li>
          <li>
            It cannot be used at a conference you organise, own or are on the team of, or one run by someone you live
            with. We can refuse a conference whose fee looks set up to use the voucher, for example a fee raised after
            the win or above the conference&apos;s published price.
          </li>
          <li>
            Use it for a fee paid by <strong>31 December 2027</strong>. If the conference is cancelled and your fee is
            refunded, the voucher can be used again until that date.
          </li>
        </ul>
      </LegalSection>

      <LegalSection n={7} title="Free MUNs for a Year">
        <ul className={UL}>
          <li>
            We pay <strong>your own delegate fees</strong> (a delegate or head delegate place) at{' '}
            <strong>conferences hosted on Gavelling</strong>, anywhere in the world, for 12 months, up to 12 conferences.
            &quot;Hosted on Gavelling&quot; means the same as in section 6.
          </li>
          <li>
            The 12 months start on the day you confirm the prize by email, which must be by 31 January 2027.
          </li>
          <li>
            Delegate fees only, with the same exclusions as the vouchers: no accommodation, travel, food, socials,
            merchandise, add-ons, deposits, faculty advisor or observer fees, or anyone else&apos;s fee.
          </li>
          <li>
            Each application must be accepted and paid through Gavelling, and we pay the fee to the conference or back to
            you, as in section 6. The same rule on conferences you organise or help run, and on fees set up to use the
            prize, applies.
          </li>
          <li>There is one Free MUNs for a Year prize in the whole calendar.</li>
        </ul>
      </LegalSection>

      <LegalSection n={8} title="The Custom Gavel">
        <ul className={UL}>
          <li>
            One gavel engraved with a name of up to 40 characters that you give us. We can refuse a name that is offensive
            or belongs to someone else (a brand, for example) and ask for another.
          </li>
          <li>
            We pay for the gavel and normal delivery to an address you give us. Import duties or taxes in your country,
            if any, are yours to pay. If we cannot deliver to your country, we offer a prize of similar value instead.
          </li>
        </ul>
      </LegalSection>

      <LegalSection n={9} title="Claiming a Prize the Team Sends">
        <ul className={UL}>
          <li>
            Conference vouchers ($10, $30 and $50): you email us at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} style={A}>{CONTACT_EMAIL}</a> within 30 days of winning, as in section 6.
          </li>
          <li>A voucher won before 16 December 2026 can be claimed until 15 January 2027.</li>
          <li>
            The gavel and Free MUNs for a Year: we email the address on your account within 7 days of the win. Reply
            within 30 days of our email, or the prize lapses.
          </li>
          <li>We may ask you to confirm who you are.</li>
        </ul>
      </LegalSection>

      <LegalSection n={10} id="competitive-munillion" title="Competitive MUNillion (Gifts 4 and 16)">
        <ul className={UL}>
          <li>
            Gift 4 is Competitive MUNillion, game 8, open from 06:00 UTC on 4 December 2026 to 06:00 UTC on 5 December
            2026. Gift 16 is a second round, game 20, open from 06:00 UTC on 16 December 2026 to 06:00 UTC on 17 December
            2026.
          </li>
          <li>
            You must be signed in to play. Each account gets one play, with 20 seconds a question and no replays. One
            person, one account: playing on more than one account disqualifies every one of them.
          </li>
          <li>
            Players are ranked by score. On the same score, the player with the lower total answering time places
            higher; if that is equal too, the player who finished first. Only finished games count, and only players
            with a name shown on the leaderboard.
          </li>
          <li>
            Prizes for the top 10 of each round when it closes: 1st, a $30 conference voucher; 2nd, 1 year of Gavelling
            Unlimited; 3rd, 6 months of Gavelling Unlimited; 4th to 10th, 3 months of Gavelling Unlimited.
          </li>
          <li>
            Unlimited is added to the winner&apos;s account automatically, after any time they already have, and ends
            by itself. The $30 voucher works like the vouchers in section 6, for USD 30. The winner emails us at{' '}
            <a href={`mailto:${CONTACT_EMAIL}`} style={A}>{CONTACT_EMAIL}</a> within 30 days to claim it, as in section 9.
          </li>
          <li>Answers to a competitive game are never published. Winners are told by a pop-up on Gavelling and by email.</li>
        </ul>
      </LegalSection>

      <LegalSection n={11} id="christmas-discount" title="Christmas Discount (Gift 6)">
        <ul className={UL}>
          <li>
            Gift 6 opens on 6 December 2026. Opening it gives you a Christmas discount on Gavelling credits, shown by
            the wheel. Every signed-in person who opens gift 6 gets one discount, and opening it again shows the same one.
          </li>
          <li>
            The discount applies to every purchase of Gavelling credits for your own account, of any amount, until
            06:00 UTC on 1 January 2027. It comes off the normal price of the bundle you buy, after the bundle saving,
            and the lowest card payment is USD 0.50.
          </li>
          <li>
            It does not apply to Gavelling Unlimited, to credits bought as a gift, or to anything else in the Store, and
            it cannot be exchanged for cash or moved to another account.
          </li>
          <li>
            Credits bought with the discount are ordinary Gavelling credits: they never expire and follow the same rules
            as section 5.
          </li>
          <li>
            Your checkout and receipt show the discount, for example &quot;10 Gavelling Credits - Christmas Discount (30%)&quot;.
          </li>
        </ul>
      </LegalSection>

      <LegalSection n={12} id="gift-day" title="A Credit to Give (Gift 8)">
        <ul className={UL}>
          <li>Everyone who opens gift 8 gets 1 Gavelling credit to give to someone else, by email or to a Gavelling account.</li>
          <li>It cannot be kept or sent to yourself.</li>
          <li>It waits in Gifts and Codes until 06:00 UTC on 1 January 2027, and it is gone if it is not sent by then.</li>
          <li>Once the person you send it to opens it, it is added to their account and follows the normal credit rules in section 5.</li>
        </ul>
      </LegalSection>

      <LegalSection n={13} id="sponsored-day" title="Sponsored Day (Gift 10)">
        <ul className={UL}>
          <li>From 06:00 UTC on 10 December 2026 to 06:00 UTC on 11 December 2026, an application sent on Gavelling in that time takes no Gavelling credit.</li>
          <li>It does not change a conference&apos;s own fees.</li>
          <li>An application sent in that time that is withdrawn or turned down returns nothing, because nothing was taken.</li>
        </ul>
      </LegalSection>

      <LegalSection n={14} id="free-guides-day" title="Free Guides Day (Gift 21)">
        <ul className={UL}>
          <li>From 06:00 UTC on 21 December 2026 to 06:00 UTC on 22 December 2026, every premium guide is open to every signed-in person.</li>
          <li>Afterwards, guides follow the normal rules again.</li>
        </ul>
      </LegalSection>

      <LegalSection n={15} id="marketing-days" title="Marketing Days (Gift 14)">
        <ul className={UL}>
          <li>From 06:00 UTC on 14 December 2026 to 06:00 UTC on 1 January 2027, the Store&apos;s marketing items and bundles are 75% off: email packs, Instagram packs, spotlights and bundles.</li>
          <li>Each conference gets one discounted order in that time, and everything in that order is 75% off.</li>
          <li>Discounted prices are rounded up to the whole credit.</li>
          <li>If an item of a discounted order is cancelled or rejected, that item comes back to be used or its credits are returned; the discount itself is used once the order is placed.</li>
          <li>Credits spent in the Store follow the Store&apos;s own terms.</li>
        </ul>
      </LegalSection>

      <LegalSection n={16} id="ambassadors" title="Ambassadors (Gift 12)">
        <ul className={UL}>
          <li>Applications to be a Gavelling Ambassador are open to everyone until 23:59 UTC on 15 January 2027.</li>
          <li>Applying does not guarantee a place. Gavelling picks ambassadors at its own discretion.</li>
          <li>The perks last while the person is an ambassador.</li>
        </ul>
      </LegalSection>

      <LegalSection n={17} id="gift-15" title="Gift 15: Harvard WorldMUN Wheel">
        <p>
          Everyone who opens gift 15 wins a discount of 10%, 30%, 50% or 100% on their own Harvard WorldMUN 2027 ticket,
          for any role. A limited number of larger discounts are released at random times between 15 and 17 December.
          The discount applies only to the ticket for the person who opened the gift, never to tickets bought for a
          delegation or to add-ons. It is added to an unpaid ticket automatically and must be paid by 23:59 UTC on 24
          December; after that an unpaid ticket returns to its normal price. A ticket already paid is not refunded or
          discounted. One discount per person; it can&apos;t be combined with another discount code, transferred or
          exchanged for cash. Harvard WorldMUN covers the cost of the discount.
        </p>
      </LegalSection>

      <LegalSection n={18} id="unlimited-for-life" title="Unlimited for Life (Gift 20)">
        <ul className={UL}>
          <li>
            From 06:00 UTC on 20 December 2026 to 06:00 UTC on 1 January 2027, Gavelling Unlimited can be bought for life
            with one payment of USD 30. It never renews. One per account.
          </li>
          <li>
            It gives your account everything Gavelling Unlimited includes, for as long as Gavelling runs. Features we say
            are coming have no promised date.
          </li>
          <li>
            If you already pay monthly or yearly, that plan stops renewing at the end of its period and Unlimited for life
            starts at once. Time left on the old plan is not refunded.
          </li>
          <li>
            It belongs to the account that bought it and cannot be moved, given or exchanged. The Christmas discount (gift
            6) does not apply to it.
          </li>
          <li>Nothing here takes away the rights the law gives you as a buyer.</li>
        </ul>
      </LegalSection>

      <LegalSection n={19} title="Fair Play">
        <ul className={UL}>
          <li>
            Using more than one account, scripts or bots, or exploiting a fault to open more gifts or change a result is
            not allowed. We can cancel prizes won that way and take back credits and Unlimited.
          </li>
          <li>
            If a technical fault shows a prize that our server did not draw, the prize is the one in our record of the
            draw.
          </li>
        </ul>
      </LegalSection>

      <LegalSection n={20} title="Changes, Taxes and Your Data">
        <ul className={UL}>
          <li>
            We can change, pause or end the calendar if something outside our control or misuse makes it necessary.
            Prizes already won are kept.
          </li>
          <li>Any tax on a prize where you live is yours to pay.</li>
          <li>
            We use your account details only to run the calendar and send prizes, as our{' '}
            <Link href="/privacy" style={A}>Privacy Policy</Link> describes. We never publish a winner&apos;s name
            without asking first.
          </li>
          <li>
            These terms are governed by the laws of England and Wales, as in our{' '}
            <Link href="/terms#governing-law" style={A}>Terms of Service</Link>.
          </li>
        </ul>
      </LegalSection>
    </LegalShell>
  );
}
