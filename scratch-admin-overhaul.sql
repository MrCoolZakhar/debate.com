-- Admin console overhaul (owner, 29 Nov 2026; Peter approved parts 1 to 3 in the session, NOT the session-account log).
-- All three are platform-admin only and read only.

-- 1. APPLIED as migration admin_metrics_emails_sent_by_sent_at.
-- admin_platform_metrics counted 'emails_sent' / 'health.email.sent_24h' as sent rows UPDATED in the last 24 hours, so the
-- nightly trim-sent-email-bodies job (20,000 old rows a night) read as 21K emails sent. Both now count sent_at.
-- (Done with a replace() over the live definition; the two lines now read
--   status = 'sent' and sent_at > now() - interval '24 hours'.)

-- 2. The Games tab: one MUNillion game in detail, plus every game as a short row.
create or replace function public.admin_munillion_stats(p_number int default null)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_game munillion_games; v_prev munillion_games; v_from timestamptz; v_out jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not authorised'; end if;

  select * into v_game from munillion_games g
   where (p_number is null and g.published and g.game_date <= public._munillion_game_day())
      or g.number = p_number
   order by g.number desc limit 1;
  if v_game.id is null then return jsonb_build_object('ok', false); end if;
  select * into v_prev from munillion_games where number = v_game.number - 1;
  -- A game day runs 06:00 UTC to 06:00 UTC (_munillion_game_day).
  v_from := (v_game.game_date::timestamp + interval '6 hours') at time zone 'utc';

  with totals as (
    select g.id, g.number,
      count(p.id) plays,
      count(p.finished_at) finished,
      count(p.user_id) signed_in,
      count(p.id) filter (where u.created_at >= p.started_at - interval '10 minutes') new_accounts,
      round(avg(p.total) filter (where p.finished_at is not null))::int avg_score,
      (percentile_cont(0.5) within group (order by p.total) filter (where p.finished_at is not null))::int median_score,
      max(p.total) best_score,
      round(avg(extract(epoch from p.finished_at - p.started_at)) filter (where p.finished_at is not null))::int avg_seconds
    from munillion_games g
    left join munillion_plays p on p.game_id = g.id
    left join auth.users u on u.id = p.user_id
    where g.id in (v_game.id, v_prev.id)
    group by g.id, g.number
  ), hours as (
    select h.n, h.t,
      (select count(*) from munillion_plays p where p.game_id = v_game.id and p.started_at >= h.t and p.started_at < h.t + interval '1 hour') started,
      (select count(*) from munillion_plays p where p.game_id = v_game.id and p.finished_at >= h.t and p.finished_at < h.t + interval '1 hour') finished,
      case when v_prev.id is not null then
        (select count(*) from munillion_plays p where p.game_id = v_prev.id
            and p.started_at >= h.t - interval '1 day' and p.started_at < h.t - interval '1 day' + interval '1 hour') end prev_started
    from (select n, v_from + make_interval(hours => n) t from generate_series(0, 23) n) h
  ), q as (
    select q.id, q.position, q.prompt, q.kind, q.seconds,
      count(pa.play_id) opened,
      count(pa.answered_at) answered,
      count(pa.answer_id) correct,
      round(avg(pa.tier) filter (where pa.answer_id is not null), 1) avg_tier,
      round(avg(extract(epoch from pa.answered_at - pa.opened_at)) filter (where pa.answered_at is not null))::int avg_seconds,
      round(avg(pa.attempts) filter (where pa.answered_at is not null), 2) avg_attempts
    from munillion_questions q
    left join munillion_play_answers pa on pa.question_id = q.id
    where q.game_id = v_game.id
    group by q.id, q.position, q.prompt, q.kind, q.seconds
  ), prevq as (
    select q.position, count(pa.play_id) opened, count(pa.answer_id) correct
    from munillion_questions q left join munillion_play_answers pa on pa.question_id = q.id
    where q.game_id = v_prev.id group by q.position
  ), scores as (
    select width_bucket(p.total, 0, greatest((select max(total) from munillion_plays where game_id = v_game.id), 1) + 1, 10) b,
           min(p.total) lo, max(p.total) hi, count(*) n
    from munillion_plays p where p.game_id = v_game.id and p.finished_at is not null group by 1
  ), visits as (
    select coalesce(sum(views), 0) n from site_page_views where page = 'games' and day = v_game.game_date
  ), sources as (
    select source, sum(views) n from site_page_views where page = 'games' and day = v_game.game_date group by 1 order by 2 desc limit 6
  )
  select jsonb_build_object(
    'ok', true,
    'game', jsonb_build_object('number', v_game.number, 'date', v_game.game_date, 'published', v_game.published, 'starts_at', v_from),
    'totals', (select to_jsonb(t) - 'id' - 'number' from totals t where t.id = v_game.id),
    'previous', case when v_prev.id is null then null else
      (select to_jsonb(t) - 'id' || jsonb_build_object('date', v_prev.game_date) from totals t where t.id = v_prev.id) end,
    'visits', (select n from visits),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('source', source, 'n', n)) from sources), '[]'::jsonb),
    'hours', (select jsonb_agg(jsonb_build_object('at', t, 'started', started, 'finished', finished, 'prev_started', prev_started) order by n) from hours),
    'scores', coalesce((select jsonb_agg(jsonb_build_object('lo', lo, 'hi', hi, 'n', n) order by b) from scores), '[]'::jsonb),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'position', q.position, 'prompt', q.prompt, 'kind', q.kind, 'seconds', q.seconds,
        'opened', q.opened, 'answered', q.answered, 'correct', q.correct,
        'avg_tier', q.avg_tier, 'avg_seconds', q.avg_seconds, 'avg_attempts', q.avg_attempts,
        'prev_opened', pq.opened, 'prev_correct', pq.correct,
        'top_answers', coalesce((
          select jsonb_agg(jsonb_build_object('label', x.label, 'tier', x.tier, 'n', x.n) order by x.n desc)
          from (select coalesce(pa.answer_label, pa.typed) label, max(pa.tier) tier, count(*) n
                from munillion_play_answers pa where pa.question_id = q.id and pa.answer_id is not null
                group by 1 order by 3 desc limit 8) x), '[]'::jsonb),
        'top_misses', coalesce((
          select jsonb_agg(jsonb_build_object('typed', x.typed, 'n', x.n) order by x.n desc)
          from (select min(m.typed) typed, count(distinct m.player_key) n
                from munillion_misses m where m.question_id = q.id
                group by m.norm_key order by 2 desc limit 8) x), '[]'::jsonb)
      ) order by q.position) from q left join prevq pq on pq.position = q.position), '[]'::jsonb),
    'games', coalesce((select jsonb_agg(jsonb_build_object(
        'number', g.number, 'date', g.game_date, 'published', g.published,
        'plays', (select count(*) from munillion_plays p where p.game_id = g.id),
        'finished', (select count(*) from munillion_plays p where p.game_id = g.id and p.finished_at is not null),
        'signed_in', (select count(*) from munillion_plays p where p.game_id = g.id and p.user_id is not null),
        'new_accounts', (select count(*) from munillion_plays p join auth.users u on u.id = p.user_id
                          where p.game_id = g.id and u.created_at >= p.started_at - interval '10 minutes'),
        'visits', (select coalesce(sum(views), 0) from site_page_views s where s.page = 'games' and s.day = g.game_date)
      ) order by g.number desc) from munillion_games g where g.game_date <= public._munillion_game_day()), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.admin_munillion_stats(int) from public, anon;
grant execute on function public.admin_munillion_stats(int) to authenticated;

-- 3. The people-by-country pop-up: every account (demo accounts left out, like admin_user_origin), each with the country
-- it is from (stated nationality = confirmed; else the country of the conferences they applied to, else their first
-- MUN country = estimated, the same rule as admin_user_origin). Paged rows plus the full country list.
-- p_country: a country name (case-insensitive), '__unknown__' for nobody known, null for everyone.
create or replace function public.admin_people_by_country(
  p_country text default null, p_search text default null, p_sort text default 'country',
  p_limit int default 200, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $$
declare
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_lim int := greatest(1, least(coalesce(p_limit, 200), 500));
  v_off int := greatest(0, coalesce(p_offset, 0));
  v jsonb;
begin
  if not public.is_platform_admin() then raise exception 'not authorised'; end if;
  with p as (
    select pr.id, pr.display_name, pr.email, pr.avatar_url, pr.nationality, pr.mun_countries, pr.date_of_birth, pr.created_at
    from profiles pr where not coalesce(pr.is_demo, false)
  ), conf as (
    select distinct on (x.user_id) x.user_id, x.country from (
      select a.user_id, public.admin_country_canonical(c.country) country, count(*) n, max(a.submitted_at) last_at
      from applications a join conferences c on c.id = a.conference_id
      where a.user_id is not null and nullif(btrim(c.country), '') is not null
      group by a.user_id, public.admin_country_canonical(c.country)) x
    order by x.user_id, x.n desc, x.last_at desc nulls last
  ), resolved as (
    select p.*,
      public.admin_country_canonical(nullif(btrim(p.nationality), '')) confirmed,
      case when nullif(btrim(p.nationality), '') is null then coalesce(conf.country,
        case when jsonb_typeof(p.mun_countries) = 'array' then public.admin_iso2_country(p.mun_countries->>0) end) end estimated
    from p left join conf on conf.user_id = p.id
  ), shaped as (
    select r.*, coalesce(r.confirmed, r.estimated) country
    from resolved r
  ), countries as (
    select min(country) country, count(*) filter (where confirmed is not null) confirmed, count(*) filter (where confirmed is null) estimated
    from shaped where country is not null group by lower(country)
  ), filtered as (
    select s.* from shaped s
    where (p_country is null
           or (p_country = '__unknown__' and s.country is null)
           or lower(s.country) in (lower(p_country), lower(coalesce(public.admin_country_canonical(p_country), p_country))))
      and (v_q is null or s.display_name ilike '%' || v_q || '%' or s.email ilike '%' || v_q || '%' or s.country ilike '%' || v_q || '%')
  ), paged as (
    select f.*,
      (select count(*) from applications a where a.user_id = f.id)::int apps,
      (select count(distinct co.conference_id) from conference_organizers co join conferences cf on cf.id = co.conference_id
        where co.user_id = f.id and cf.listed_by = 'organiser')::int orgs,
      (select au.last_sign_in_at from auth.users au where au.id = f.id) last_seen
    from (
      select f0.*, row_number() over (order by
        case when p_sort = 'country' then lower(coalesce(f0.country, 'zzzz')) end asc,
        case when p_sort = 'name' then lower(f0.display_name) end asc,
        case when p_sort = 'oldest' then f0.created_at end asc,
        case when p_sort = 'age' then f0.date_of_birth end desc nulls last,
        f0.created_at desc, f0.id) rn
      from filtered f0) f
    where f.rn > v_off and f.rn <= v_off + v_lim
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'everyone', (select count(*) from shaped),
    'unknown', (select count(*) from shaped where country is null),
    'countries', coalesce((select jsonb_agg(jsonb_build_object('country', country, 'confirmed', confirmed, 'estimated', estimated)
                   order by confirmed + estimated desc, country) from countries), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', display_name, 'email', email, 'avatar_url', avatar_url,
        'country', country, 'confirmed', confirmed is not null, 'date_of_birth', date_of_birth,
        'created_at', created_at, 'last_seen', last_seen, 'applications', apps, 'organises', orgs) order by rn) from paged), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.admin_people_by_country(text, text, text, int, int) from public, anon;
grant execute on function public.admin_people_by_country(text, text, text, int, int) to authenticated;
