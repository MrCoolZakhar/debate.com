'use client';

// One game in full: the numbers at a glance with the change against the
// previous game, plays through the day, a card per question, the score spread
// and where the traffic came from. Used for today's game and for every row of
// Past days (admin_munillion_stats returns the same shape for both).

import { Clock, Compass, Gauge, ListChecks } from 'lucide-react';
import { NEU, OUTFIT } from '@/components/neu';
import { NUM } from '../staffBits';
import { Block, RankList, Tile } from './kit';
import { ColumnChart, HourChart } from './charts';
import { QuestionCard } from './QuestionCard';
import {
  diffChange, fmtDuration, fmtNum, fmtPct, HOUR_MS, isLive, pctChange, ppChange, rate, type GameStats,
} from './stats';

const DEFINITIONS =
  'Finish rate is finished plays over plays. Sign-in rate is signed-in plays over plays. Conversion is new accounts over first-time players: a new account is one created from 10 minutes before a play started to a day after it, and a first-time player is a player and device that never played an earlier game. A question is answered right when the answer scored. Comparisons are with the game before.';

export default function GameDetail({ data, now }: { data: GameStats; now: number }) {
  const { totals: t, previous: p, game, hours, questions } = data;
  const live = isLive(game, now);
  const prevLabel = p ? `#${p.number}` : null;

  // While the game is running, plays are compared with the previous game's same
  // first hours (completed hours only). Rates and averages are already fair.
  const elapsed = hours.filter((h) => Date.parse(h.at) + HOUR_MS <= now);
  const likeForLike = live && p != null && elapsed.length > 0 && elapsed.every((h) => h.prev_started != null);
  const startedSoFar = elapsed.reduce((n, h) => n + h.started, 0);
  const prevSoFar = elapsed.reduce((n, h) => n + (h.prev_started ?? 0), 0);
  const playsDelta = !p ? null : live ? (likeForLike ? pctChange(startedSoFar, prevSoFar) : null) : pctChange(t.plays, p.plays);

  const finishRate = rate(t.finished, t.plays);
  const signInRate = rate(t.signed_in, t.plays);
  const conversion = rate(t.new_accounts, t.new_players);
  const pFinish = p ? rate(p.finished, p.plays) : null;
  const pSignIn = p ? rate(p.signed_in, p.plays) : null;
  const pConversion = p ? rate(p.new_accounts, p.new_players) : null;

  const playsVs = !p ? '' : live
    ? likeForLike ? `vs ${prevLabel} by this hour` : `vs ${prevLabel} (too early to compare)`
    : `vs ${prevLabel}`;
  const vs = prevLabel ? `vs ${prevLabel}` : '';

  // The hardest question and the biggest drop-off.
  const answeredQs = questions.filter((q) => q.answered > 0);
  const hardest = answeredQs.length > 1
    ? answeredQs.reduce((a, b) => ((rate(b.correct, b.answered) ?? 100) < (rate(a.correct, a.answered) ?? 100) ? b : a)).position
    : null;
  const drops = questions.map((q, i) => ({ position: q.position, rate: i > 0 ? rate(Math.max(0, questions[i - 1].opened - q.opened), questions[i - 1].opened) ?? 0 : -1 }));
  const dropTop = drops.reduce((a, b) => (b.rate > a.rate ? b : a), { position: -1, rate: -1 });
  const biggestDrop = dropTop.rate > 0 ? dropTop.position : null;

  const visitsToPlays = data.visits > 0 ? rate(t.plays, data.visits) : null;
  const scoreCols = data.scores.map((s) => ({
    key: `${s.lo}`,
    label: `${s.lo}`,
    value: s.n,
    tip: `${fmtNum(s.lo)} to ${fmtNum(s.hi)} points: ${fmtNum(s.n)} ${s.n === 1 ? 'player' : 'players'}`,
  }));

  return (
    <div className="flex flex-col gap-4">
      <Block
        icon={Gauge}
        title="Numbers at a Glance"
        kicker={
          !p ? 'The first game, nothing to compare with'
            : live
              ? `Changes are against ${prevLabel}. Plays are compared at the same hour of its day, the rest as rates.`
              : `Changes are against ${prevLabel}, the full day. pp means percentage points.`
        }
        hint={DEFINITIONS}
        hintLabel="How these numbers are worked out"
      >
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,200px),1fr))' }}>
          <Tile
            label="Plays"
            value={fmtNum(t.plays)}
            sub={p ? `${prevLabel} had ${fmtNum(p.plays)} in total` : undefined}
            delta={p ? playsDelta : undefined}
            vs={playsVs}
          />
          <Tile
            label="Finished"
            value={fmtNum(t.finished)}
            sub={`${fmtPct(finishRate)} finish rate`}
            delta={p ? ppChange(finishRate, pFinish) : undefined}
            vs={vs}
          />
          <Tile
            label="Signed in"
            value={fmtNum(t.signed_in)}
            sub={`${fmtPct(signInRate)} of plays`}
            delta={p ? ppChange(signInRate, pSignIn) : undefined}
            vs={vs}
          />
          <Tile
            label="New accounts"
            value={fmtNum(t.new_accounts)}
            sub={`${fmtPct(conversion)} of ${fmtNum(t.new_players)} first-time players`}
            hint="Accounts made while playing: created from 10 minutes before a play started to a day after it. Conversion counts them against first-time players, since returning players already have an account."
            delta={p ? ppChange(conversion, pConversion) : undefined}
            vs={vs}
          />
          <Tile
            label="Average score"
            value={fmtNum(t.avg_score)}
            sub={`Median ${fmtNum(t.median_score)}, best ${fmtNum(t.best_score)}`}
            delta={p ? diffChange(t.avg_score, p.avg_score, ' pts') : undefined}
            vs={vs}
          />
          <Tile
            label="Average time"
            value={fmtDuration(t.avg_seconds)}
            sub="Per play"
            delta={p ? diffChange(t.avg_seconds, p.avg_seconds, 's') : undefined}
            vs={vs}
            tone="neutral"
          />
        </div>
      </Block>

      <Block icon={Clock} title="Plays Through the Day" kicker="Per hour, in your local time. The day runs from 06:00 UTC to 06:00 UTC.">
        <HourChart hours={hours} now={now} prevLabel={prevLabel} />
      </Block>

      <div>
        <div className="flex items-center gap-2.5" style={{ margin: '4px 2px 10px' }}>
          <ListChecks size={20} strokeWidth={1.5} aria-hidden style={{ color: NEU.ink }} />
          <h2 style={{ fontFamily: OUTFIT, fontSize: 16, fontWeight: 900, color: NEU.ink, margin: 0, letterSpacing: '-0.01em' }}>Questions</h2>
          <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: 0 }}>
            Success rate is right answers over answers given{prevLabel ? `, changes are against the same question in ${prevLabel}` : ''}
          </p>
        </div>
        {questions.length === 0 ? (
          <p style={{ fontFamily: OUTFIT, fontSize: 13, color: NEU.inkSoft }}>No questions in this game.</p>
        ) : (
          <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,430px),1fr))' }}>
            {questions.map((q, i) => (
              <QuestionCard
                key={q.position}
                q={q}
                before={i > 0 ? questions[i - 1] : null}
                prevLabel={prevLabel}
                hardest={hardest === q.position}
                biggestDrop={biggestDrop === q.position}
              />
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))' }}>
        <Block icon={Gauge} title="Score Spread" kicker={`${fmtNum(t.finished)} finished plays, out of 700 points`}>
          <ColumnChart
            columns={scoreCols}
            idle="Hover or touch a column to see how many players scored in it."
            ariaLabel="How many finished plays scored in each band"
          />
          <p style={{ fontFamily: OUTFIT, fontSize: 12, color: NEU.inkSoft, margin: '8px 0 0', ...NUM }}>
            Average {fmtNum(t.avg_score)}, median {fmtNum(t.median_score)}, best {fmtNum(t.best_score)}.
          </p>
        </Block>

        <Block
          icon={Compass}
          title="Traffic"
          kicker="Visits to /munillion on this game's calendar day"
          hint="Visits are anonymous page views of /munillion on the game's calendar day (midnight to midnight UTC), not the 06:00 game day, so they are approximate. Plays per visit is plays over visits."
          hintLabel="How visits are counted"
        >
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,150px),1fr))', marginBottom: 14 }}>
            <Tile label="Visits" value={fmtNum(data.visits)} />
            <Tile label="Plays per visit" value={fmtPct(visitsToPlays)} sub={data.visits > 0 ? `${fmtNum(t.plays)} plays` : 'No visits counted'} />
          </div>
          <p style={{ fontFamily: OUTFIT, fontSize: 13, fontWeight: 900, color: NEU.ink, margin: '0 0 8px' }}>Where visits came from</p>
          <RankList rows={data.sources.map((s) => ({ key: s.source, label: s.source, n: s.n }))} empty="No sources counted" />
        </Block>
      </div>
    </div>
  );
}
