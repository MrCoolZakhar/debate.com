-- MUNillion: play again (replays) and the side scoreboard (owner, 30 Nov 2026).
-- Applied as migration munillion_replays_and_side_board.
--
-- A replay is an ordinary munillion_plays row under the key 'r<run>:<user id>', with replay = run and user_id NULL,
-- so it never reaches the board, the streak, the history, the misses count or the admin numbers. Only signed-in
-- players replay; the first play is the only one that places. _munillion_player picks the replay key while the
-- player has a replay row for the current game, so every play function (open, answer, skip, today, reveal) works on
-- the replay unchanged; base_key is always the first play's key.

alter table public.munillion_plays add column if not exists replay int;

create table if not exists public.munillion_replays (
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id uuid not null references public.munillion_games(id) on delete cascade,
  run int not null,
  started_at timestamptz not null default now(),
  primary key (user_id, game_id, run)
);
alter table public.munillion_replays enable row level security;
revoke all on public.munillion_replays from public, anon, authenticated;

drop function if exists public._munillion_player(text);
create function public._munillion_player(p_token text, out player_key text, out device_hash text, out user_id uuid,
                                         out base_key text, out replay int)
 language plpgsql stable security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare v_uid uuid := auth.uid(); v_game uuid;
begin
  user_id := v_uid;
  if p_token is not null and length(p_token) between 16 and 200 then
    device_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');
  end if;
  if v_uid is not null then
    base_key := 'u:' || v_uid::text;
    select cg.id into v_game from public._munillion_current_game(false) cg;
    if v_game is not null then
      select max(r.run) into replay from public.munillion_replays r where r.user_id = v_uid and r.game_id = v_game;
    end if;
    player_key := case when replay is null then base_key else 'r' || replay || ':' || v_uid::text end;
  elsif device_hash is not null then
    base_key := 'd:' || device_hash;
    player_key := base_key;
  end if;
end $function$;
revoke all on function public._munillion_player(text) from public, anon, authenticated;

-- Text patches on the existing functions, each checked for the exact number of matches.
do $do$
declare r record; d text; v_n int;
begin
  for r in select * from (values
    (1,  'public.munillion_open',  'insert into public.munillion_plays (game_id, player_key, user_id, device_hash)', 'insert into public.munillion_plays (game_id, player_key, user_id, device_hash, replay)', 1),
    (2,  'public.munillion_open',  'values (g.id, v.player_key, v.user_id, v.device_hash)', 'values (g.id, v.player_key, case when v.replay is null then v.user_id end, v.device_hash, v.replay)', 1),
    (3,  'public.munillion_today', 'public._munillion_streak(v.player_key)', 'public._munillion_streak(v.base_key)', 2),
    (4,  'public.munillion_today', '''signed_in'', v.user_id is not null);',
         '''signed_in'', v.user_id is not null, ''replay'', v.replay, ''board_total'', case when v.replay is not null then (select b.total from public.munillion_plays b where b.game_id = g.id and b.player_key = v.base_key) end);', 1),
    (5,  'public.munillion_history', 'v.player_key', 'v.base_key', 5),
    (6,  'public.munillion_answer', 'select q.id, v.player_key, v_typed, k', 'select q.id, v.base_key, v_typed, k', 2),
    (7,  'public.munillion_answer', 'm.player_key = v.player_key and m.norm_key = k', 'm.player_key = v.base_key and m.norm_key = k', 2),
    (8,  'public.munillion_answer', 'public._munillion_auto_add(q, k, v.player_key)', 'public._munillion_auto_add(q, k, v.base_key)', 1),
    (9,  'public.munillion_reveal', 'mm.player_key = v.player_key', 'mm.player_key = v.base_key', 1),
    (10, 'public.admin_munillion_stats', 'left join munillion_plays p on p.game_id = g.id', 'left join munillion_plays p on p.game_id = g.id and p.replay is null', 1),
    (11, 'public.admin_munillion_stats', 'from munillion_plays p where p.game_id = ', 'from munillion_plays p where p.replay is null and p.game_id = ', 7),
    (12, 'public.admin_munillion_stats', '(select max(total) from munillion_plays where game_id = v_game.id)', '(select max(total) from munillion_plays where game_id = v_game.id and replay is null)', 1),
    (13, 'public.admin_munillion_stats', 'left join munillion_play_answers pa on pa.question_id = q.id',
         'left join munillion_play_answers pa on pa.question_id = q.id and pa.play_id not in (select rp.id from munillion_plays rp where rp.replay is not null)', 2),
    (14, 'public.admin_munillion_stats', 'from munillion_play_answers pa where pa.question_id = q.id and pa.answer_id is not null',
         'from munillion_play_answers pa where pa.question_id = q.id and pa.answer_id is not null and pa.play_id not in (select rp.id from munillion_plays rp where rp.replay is not null)', 1),
    (15, 'public.munillion_admin_game', 'from public.munillion_plays where game_id = g.id', 'from public.munillion_plays where replay is null and game_id = g.id', 2),
    (16, 'public.admin_store_stats', 'from munillion_plays where started_at', 'from munillion_plays where replay is null and started_at', 5)
  ) t(i, fn, a, b, n) order by i loop
    d := pg_get_functiondef(r.fn::regproc);
    v_n := (length(d) - length(replace(d, r.a, ''))) / length(r.a);
    if v_n <> r.n then raise exception 'patch % (%): expected % of [%], found %', r.i, r.fn, r.n, r.a, v_n; end if;
    execute replace(d, r.a, r.b);
  end loop;
end $do$;

-- The board: the first play only, the caller's own place with their name, and hidden while either the first play or
-- a replay is mid-game.
create or replace function public.munillion_leaderboard(p_token text, p_preview boolean default false, p_limit integer default 50)
 returns jsonb
 language plpgsql stable security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  v record; g public.munillion_games; pl public.munillion_plays; cur public.munillion_plays;
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_rows jsonb; v_me jsonb; v_count int;
begin
  select * into v from public._munillion_player(p_token);
  if v.user_id is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;
  g := public._munillion_current_game(p_preview);
  if g.id is null then return jsonb_build_object('ok', false, 'reason', 'no_game'); end if;

  select * into pl from public.munillion_plays where game_id = g.id and player_key = v.base_key;
  if v.player_key <> v.base_key then
    select * into cur from public.munillion_plays where game_id = g.id and player_key = v.player_key;
  end if;
  if (pl.id is not null and pl.finished_at is null) or (cur.id is not null and cur.finished_at is null) then
    return jsonb_build_object('ok', false, 'reason', 'in_play');
  end if;

  with s as (
    select p.id, p.user_id, p.total, p.device_hash, p.started_at,
           count(*) filter (where a.tier = 100) as gavels,
           percentile_cont(0.5) within group (order by extract(epoch from a.answered_at - a.opened_at))
             filter (where a.answer_id is not null) as med,
           coalesce(sum(extract(epoch from a.answered_at - a.opened_at)), 0) as secs
      from public.munillion_plays p
      join public.munillion_play_answers a on a.play_id = p.id
     where p.game_id = g.id and p.finished_at is not null and p.user_id is not null and p.replay is null
     group by p.id
  ), ok as (
    select s.*, pr.display_name, pr.avatar_url,
           case when coalesce(pr.cv_hide_nationality, false) then null else nullif(trim(pr.nationality), '') end as country
      from s
      join public.profiles pr on pr.id = s.user_id
     where s.total < 700
       and s.gavels <= 3
       and coalesce(s.med, 99) >= 3
       and nullif(trim(pr.display_name), '') is not null
       and not public._munillion_is_blocked_text(pr.display_name)
       and not exists (select 1 from public.munillion_board_hidden h where h.user_id = s.user_id)
       and not (s.device_hash is not null and exists (
             select 1 from public.munillion_plays o
              where o.game_id = g.id and o.device_hash = s.device_hash and o.id <> s.id
                and o.finished_at is not null and o.started_at < s.started_at
                and o.player_key <> 'u:' || s.user_id::text))
  ), ranked as (
    select ok.*, rank() over (order by total desc) as place,
           row_number() over (order by total desc, secs asc, started_at asc) as n
      from ok
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'place', r.place, 'id', r.user_id, 'name', trim(r.display_name), 'avatar', r.avatar_url,
           'country', r.country, 'total', r.total, 'me', r.user_id = v.user_id) order by r.n)
           filter (where r.n <= v_limit), '[]'::jsonb),
         count(*)::int,
         (select jsonb_build_object('place', m.place, 'total', m.total, 'id', m.user_id, 'name', trim(m.display_name),
                                    'avatar', m.avatar_url, 'country', m.country, 'listed', m.n <= v_limit)
            from ranked m where m.user_id = v.user_id)
    into v_rows, v_count, v_me
    from ranked r;

  return jsonb_build_object('ok', true,
    'game', jsonb_build_object('number', g.number, 'date', g.game_date),
    'players', v_count,
    'rows', v_rows,
    'played', pl.id is not null,
    'me', case when pl.id is null then null
               when v_me is not null then v_me
               else (select jsonb_build_object('place', null, 'total', pl.total, 'off_board', true, 'id', v.user_id,
                                               'name', nullif(trim(pr.display_name), ''), 'avatar', pr.avatar_url,
                                               'country', case when coalesce(pr.cv_hide_nationality, false) then null else nullif(trim(pr.nationality), '') end)
                       from public.profiles pr where pr.id = v.user_id) end);
end $function$;
revoke all on function public.munillion_leaderboard(text, boolean, integer) from public, anon;
grant execute on function public.munillion_leaderboard(text, boolean, integer) to authenticated;

-- Play again: signed-in players only, once their first play of today's game is finished. Opens the next run;
-- a run that was opened but not finished is simply carried on (no new row).
create or replace function public.munillion_replay_start(p_token text)
 returns jsonb
 language plpgsql security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare v record; g public.munillion_games; b public.munillion_plays; c public.munillion_plays; v_run int;
begin
  select * into v from public._munillion_player(p_token);
  if v.user_id is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;
  if v.device_hash is not null then perform public._munillion_claim(v.user_id, v.device_hash); end if;
  g := public._munillion_current_game(false);
  if g.id is null then return jsonb_build_object('ok', false, 'reason', 'no_game'); end if;
  select * into b from public.munillion_plays where game_id = g.id and player_key = v.base_key;
  if b.id is null or b.finished_at is null then return jsonb_build_object('ok', false, 'reason', 'not_finished'); end if;
  if v.replay is not null then
    select * into c from public.munillion_plays where game_id = g.id and player_key = v.player_key;
    if c.id is null or c.finished_at is null then return jsonb_build_object('ok', true, 'run', v.replay); end if;
  end if;
  select coalesce(max(r.run), 0) + 1 into v_run from public.munillion_replays r where r.user_id = v.user_id and r.game_id = g.id;
  if v_run > 50 then return jsonb_build_object('ok', false, 'reason', 'limit'); end if;
  insert into public.munillion_replays (user_id, game_id, run) values (v.user_id, g.id, v_run) on conflict do nothing;
  return jsonb_build_object('ok', true, 'run', v_run);
end $function$;
revoke all on function public.munillion_replay_start(text) from public, anon;
grant execute on function public.munillion_replay_start(text) to authenticated;
