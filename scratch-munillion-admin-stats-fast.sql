-- Admin > Games opens in well under a second again (Peter, 28 Dec 2026).
--
-- Before: admin_munillion_stats read every play since game 1 and scanned the whole
-- answers table (2 million rows) about nine times, 5.2 seconds and growing by the day;
-- the browser is cut off at 8. Now:
--   * one game is read through its own plays (never a scan of all answers);
--   * the row of each finished game in Past days is worked out once, two days after the
--     game ended, and kept in munillion_game_totals. Delete a row to have it counted again.
--   * the list of all games comes only with today's game (no argument), never with one past day.
-- Same name, same arguments, same shape: the page did not need to change.

-- APPLIED 28 Dec 2026, migrations munillion_admin_stats_fast, _stored_totals and _count_once. The index was built on its own first,
-- outside a transaction, so nobody playing was held up:
--   create index concurrently if not exists munillion_plays_device
--     on public.munillion_plays (device_hash) where device_hash is not null and replay is null;

create table if not exists public.munillion_game_totals (
  game_id  uuid primary key references public.munillion_games(id) on delete cascade,
  totals   jsonb not null,
  made_at  timestamptz not null default now()
);
alter table public.munillion_game_totals enable row level security;
revoke all on public.munillion_game_totals from public, anon, authenticated;
comment on table public.munillion_game_totals is
  'Past days of the admin Games tab, counted once per finished game by admin_munillion_stats. No policies: read only inside that function.';

create or replace function public._munillion_count_game(p_game uuid)
returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp' as $function$
  with g as (select id, number from munillion_games where id = p_game),
  per_play as (
    select p.total, p.started_at, p.finished_at, p.user_id,
      (not exists (select 1 from munillion_plays e join munillion_games eg on eg.id = e.game_id
                    where e.player_key = p.player_key and e.replay is null and eg.number < g.number)
       and (p.device_hash is null
            or not exists (select 1 from munillion_plays e join munillion_games eg on eg.id = e.game_id
                            where e.device_hash = p.device_hash and e.replay is null and eg.number < g.number))) is_new,
      (u.created_at >= p.started_at - interval '10 minutes' and u.created_at < p.started_at + interval '1 day') new_account
    from g join munillion_plays p on p.game_id = g.id and p.replay is null
    left join auth.users u on u.id = p.user_id
  )
  select case when count(*) = 0 then null else jsonb_build_object(
    'plays', count(*),
    'finished', count(finished_at),
    'signed_in', count(user_id),
    'new_players', count(*) filter (where is_new),
    'new_accounts', count(*) filter (where new_account),
    'avg_score', round(avg(total) filter (where finished_at is not null))::int,
    'median_score', (percentile_cont(0.5) within group (order by total) filter (where finished_at is not null))::int,
    'best_score', max(total),
    'avg_seconds', round(avg(extract(epoch from finished_at - started_at)) filter (where finished_at is not null))::int) end
  from per_play
$function$;
revoke all on function public._munillion_count_game(uuid) from public, anon, authenticated;

-- Every finished game so far, counted once here so the first visit does not have to.
insert into public.munillion_game_totals (game_id, totals)
select g.id, coalesce(public._munillion_count_game(g.id), '{}'::jsonb)
  from public.munillion_games g where g.game_date <= public._munillion_game_day() - 2
on conflict (game_id) do nothing;

create or replace function public.admin_munillion_stats(p_number integer default null)
returns jsonb language plpgsql volatile security definer set search_path to 'public', 'pg_temp' as $function$
declare
  v_game munillion_games; v_prev munillion_games; v_from timestamptz; v_out jsonb;
  v_now jsonb; v_before jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not authorised'; end if;

  select * into v_game from munillion_games g
   where (p_number is null and g.published and g.game_date <= public._munillion_game_day())
      or g.number = p_number
   order by g.number desc limit 1;
  if v_game.id is null then return jsonb_build_object('ok', false); end if;
  select * into v_prev from munillion_games where number = v_game.number - 1;
  v_from := (v_game.game_date::timestamp + interval '6 hours') at time zone 'utc';

  -- Finished games are counted once: a day runs to 06:00 UTC the next morning, and an
  -- account counts as new up to a day after the play.
  insert into munillion_game_totals (game_id, totals)
  select g.id, coalesce(public._munillion_count_game(g.id), '{}'::jsonb)
    from munillion_games g
   where g.game_date <= public._munillion_game_day() - 2
     and not exists (select 1 from munillion_game_totals t where t.game_id = g.id)
  on conflict (game_id) do nothing;

  v_now := coalesce((select nullif(t.totals, '{}'::jsonb) from munillion_game_totals t where t.game_id = v_game.id), public._munillion_count_game(v_game.id));
  v_before := case when v_prev.id is not null then coalesce((select nullif(t.totals, '{}'::jsonb) from munillion_game_totals t where t.game_id = v_prev.id), public._munillion_count_game(v_prev.id)) end;

  with hours as (
    select h.n, v_from + make_interval(hours => h.n) t,
      coalesce(s.c, 0) started, coalesce(f.c, 0) finished,
      case when v_prev.id is not null then coalesce(b.c, 0) end prev_started
    from generate_series(0, 23) h(n)
    left join (select floor(extract(epoch from started_at - v_from) / 3600)::int n, count(*) c from munillion_plays
                where replay is null and game_id = v_game.id group by 1) s on s.n = h.n
    left join (select floor(extract(epoch from finished_at - v_from) / 3600)::int n, count(*) c from munillion_plays
                where replay is null and game_id = v_game.id and finished_at is not null group by 1) f on f.n = h.n
    left join (select floor(extract(epoch from started_at - (v_from - interval '1 day')) / 3600)::int n, count(*) c from munillion_plays
                where replay is null and game_id = v_prev.id group by 1) b on b.n = h.n
  ), ans as materialized (
    select pa.question_id, pa.tier, pa.attempts, pa.opened_at, pa.answered_at, coalesce(pa.answer_label, pa.typed) label
      from munillion_plays p join munillion_play_answers pa on pa.play_id = p.id
     where p.game_id = v_game.id and p.replay is null
  ), q as (
    select q.id, q.position, q.prompt, q.kind, q.seconds,
      count(a.question_id) opened,
      count(a.answered_at) answered,
      count(a.question_id) filter (where a.tier > 0) correct,
      round(avg(a.tier) filter (where a.tier > 0), 1) avg_tier,
      round(avg(extract(epoch from a.answered_at - a.opened_at)) filter (where a.answered_at is not null))::int avg_seconds,
      round(avg(a.attempts) filter (where a.answered_at is not null), 2) avg_attempts
    from munillion_questions q left join ans a on a.question_id = q.id
    where q.game_id = v_game.id
    group by q.id, q.position, q.prompt, q.kind, q.seconds
  ), top as (
    select question_id, jsonb_agg(jsonb_build_object('label', label, 'tier', tier, 'n', n) order by n desc) j
      from (select question_id, label, max(tier) tier, count(*) n,
                   row_number() over (partition by question_id order by count(*) desc) r
              from ans where tier > 0 group by question_id, label) x
     where r <= 8 group by question_id
  ), prevq as (
    select q.position, count(a.question_id) opened, count(a.question_id) filter (where a.tier > 0) correct
      from munillion_questions q
      left join (select pa.question_id, pa.tier from munillion_plays p join munillion_play_answers pa on pa.play_id = p.id
                  where p.game_id = v_prev.id and p.replay is null) a on a.question_id = q.id
     where q.game_id = v_prev.id group by q.position
  ), scores as (
    select width_bucket(p.total, 0, greatest((select max(total) from munillion_plays where game_id = v_game.id and replay is null), 1) + 1, 10) b,
           min(p.total) lo, max(p.total) hi, count(*) n
    from munillion_plays p where p.replay is null and p.game_id = v_game.id and p.finished_at is not null group by 1
  ), sources as (
    select source, sum(views) n from site_page_views where page = 'games' and day = v_game.game_date group by 1 order by 2 desc limit 6
  ), visits as (
    select day, sum(views) n from site_page_views where page = 'games' group by day
  )
  select jsonb_build_object(
    'ok', true,
    'game', jsonb_build_object('number', v_game.number, 'date', v_game.game_date, 'published', v_game.published, 'starts_at', v_from),
    'totals', v_now,
    'previous', case when v_prev.id is null then null else
      v_before || jsonb_build_object('number', v_prev.number, 'date', v_prev.game_date) end,
    'visits', coalesce((select n from visits where day = v_game.game_date), 0),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'n', n)) from sources), '[]'::jsonb),
    'hours', (select jsonb_agg(jsonb_build_object('at', t, 'started', started, 'finished', finished, 'prev_started', prev_started) order by n) from hours),
    'scores', coalesce((select jsonb_agg(jsonb_build_object('lo', lo, 'hi', hi, 'n', n) order by b) from scores), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'position', q.position, 'prompt', q.prompt, 'kind', q.kind, 'seconds', q.seconds,
        'opened', q.opened, 'answered', q.answered, 'correct', q.correct,
        'avg_tier', q.avg_tier, 'avg_seconds', q.avg_seconds, 'avg_attempts', q.avg_attempts,
        'prev_opened', pq.opened, 'prev_correct', pq.correct,
        'top_answers', coalesce(top.j, '[]'::jsonb),
        'top_misses', coalesce((
          select jsonb_agg(jsonb_build_object('typed', x.typed, 'n', x.n) order by x.n desc)
          from (select min(m.typed) typed, count(distinct m.player_key) n
                from munillion_misses m where m.question_id = q.id
                group by m.norm_key order by 2 desc limit 8) x), '[]'::jsonb)
      ) order by q.position) from q left join prevq pq on pq.position = q.position left join top on top.question_id = q.id), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(jsonb_build_object(
        'number', g.number, 'date', g.game_date, 'published', g.published,
        'plays', coalesce((c.t->>'plays')::int, 0),
        'finished', coalesce((c.t->>'finished')::int, 0),
        'signed_in', coalesce((c.t->>'signed_in')::int, 0),
        'new_players', coalesce((c.t->>'new_players')::int, 0),
        'new_accounts', coalesce((c.t->>'new_accounts')::int, 0),
        'visits', coalesce(v.n, 0)
      ) order by g.number desc)
      from munillion_games g
      left join visits v on v.day = g.game_date
      left join munillion_game_totals gt on gt.game_id = g.id
      cross join lateral (select coalesce(gt.totals,
          case when g.id = v_game.id then v_now when g.id = v_prev.id then v_before
               else public._munillion_count_game(g.id) end) t offset 0) c  -- offset 0: counted once, not once per number
      where p_number is null and g.game_date <= public._munillion_game_day()), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $function$;
revoke all on function public.admin_munillion_stats(integer) from public, anon;
grant execute on function public.admin_munillion_stats(integer) to authenticated, service_role;
