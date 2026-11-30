-- MUNillion: places among ALL players (owner, 30 Nov 2026). Applied as migration munillion_places_among_all.
-- Every finished first play gets munillion_plays.clean when it ends (_munillion_settle): false for a 700, more than
-- 3 Gavels, a median correct answer under 3 seconds, or a browser that already finished today's game under another
-- key. A place is 1 + the clean plays that scored more (guests included, manual removals in munillion_board_hidden
-- left out); the players count is every clean play. The board still names signed-in players only, each at their
-- place among everyone. munillion_my_place gives a guest their place for the end-of-game pop-up.
-- munillion_today: a replay that was opened but never played (no question opened) is ignored on load, so a refresh
-- shows the first play's results and answers again.

alter table public.munillion_plays add column if not exists clean boolean;

create or replace function public._munillion_play_clean(p_play uuid)
 returns boolean
 language sql stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select p.finished_at is not null and p.replay is null and p.total < 700
     and (select count(*) from public.munillion_play_answers a where a.play_id = p.id and a.tier = 100) <= 3
     and coalesce((select percentile_cont(0.5) within group (order by extract(epoch from a.answered_at - a.opened_at))
                     from public.munillion_play_answers a where a.play_id = p.id and a.answer_id is not null), 99) >= 3
     and not (p.device_hash is not null and exists (
           select 1 from public.munillion_plays o
            where o.game_id = p.game_id and o.device_hash = p.device_hash and o.id <> p.id
              and o.finished_at is not null and o.started_at < p.started_at and o.player_key <> p.player_key))
    from public.munillion_plays p where p.id = p_play
$function$;
revoke all on function public._munillion_play_clean(uuid) from public, anon, authenticated;

create or replace function public._munillion_settle(p_play uuid)
 returns void
 language plpgsql security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare v_total int; v_done int; v_n int; v_game uuid;
begin
  select game_id into v_game from public.munillion_plays where id = p_play;
  select coalesce(sum(tier), 0), count(*) filter (where tier is not null)
    into v_total, v_done from public.munillion_play_answers where play_id = p_play;
  select count(*) into v_n from public.munillion_questions where game_id = v_game;
  update public.munillion_plays
     set total = v_total,
         finished_at = case when v_done >= v_n and v_n > 0 then coalesce(finished_at, now()) else finished_at end
   where id = p_play;
  update public.munillion_plays set clean = public._munillion_play_clean(id)
   where id = p_play and finished_at is not null and replay is null;
end $function$;

create index if not exists munillion_plays_clean_total on public.munillion_plays (game_id, total) where clean and replay is null;

-- a replay opened but never played does not count on load
do $do$
declare d text; a text := 'select * into v from public._munillion_player(p_token);'; v_n int;
begin
  d := pg_get_functiondef('public.munillion_today'::regproc);
  v_n := (length(d) - length(replace(d, a, ''))) / length(a);
  if v_n <> 1 then raise exception 'munillion_today: expected 1 match, found %', v_n; end if;
  execute replace(d, a, a || '
  if v.replay is not null and not exists (
       select 1 from public.munillion_plays rp join public.munillion_play_answers ra on ra.play_id = rp.id
        where rp.player_key = v.player_key and rp.game_id = (select cg.id from public._munillion_current_game(false) cg)) then
    v.player_key := v.base_key;
    v.replay := null;
  end if;');
end $do$;

create or replace function public.munillion_leaderboard(p_token text, p_preview boolean default false, p_limit integer default 50)
 returns jsonb
 language plpgsql stable security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  v record; g public.munillion_games; pl public.munillion_plays; cur public.munillion_plays;
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_rows jsonb; v_count int; v_place int; v_me jsonb;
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

  with c as (
    select p.id, p.user_id, p.total, p.started_at, rank() over (order by p.total desc) as place
      from public.munillion_plays p
     where p.game_id = g.id and p.clean and p.replay is null
       and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id)
  ), named as (
    select c.*, pr.display_name, pr.avatar_url,
           case when coalesce(pr.cv_hide_nationality, false) then null else nullif(trim(pr.nationality), '') end as country,
           (select coalesce(sum(extract(epoch from a.answered_at - a.opened_at)), 0)
              from public.munillion_play_answers a where a.play_id = c.id) as secs
      from c join public.profiles pr on pr.id = c.user_id
     where nullif(trim(pr.display_name), '') is not null
       and not public._munillion_is_blocked_text(pr.display_name)
  ), ordered as (
    select named.*, row_number() over (order by place, secs, started_at) as n from named
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'place', o.place, 'id', o.user_id, 'name', trim(o.display_name), 'avatar', o.avatar_url,
           'country', o.country, 'total', o.total, 'me', o.user_id = v.user_id) order by o.n)
           filter (where o.n <= v_limit), '[]'::jsonb)
    into v_rows from ordered o;

  select count(*)::int into v_count from public.munillion_plays p
   where p.game_id = g.id and p.clean and p.replay is null
     and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id);

  if pl.id is not null and coalesce(pl.clean, false)
     and not exists (select 1 from public.munillion_board_hidden h where h.user_id = v.user_id) then
    select 1 + count(*)::int into v_place from public.munillion_plays p
     where p.game_id = g.id and p.clean and p.replay is null and p.total > pl.total
       and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id);
  end if;

  if pl.id is not null then
    select jsonb_build_object('place', v_place, 'total', pl.total, 'off_board', v_place is null, 'id', v.user_id,
             'name', nullif(trim(pr.display_name), ''), 'avatar', pr.avatar_url,
             'country', case when coalesce(pr.cv_hide_nationality, false) then null else nullif(trim(pr.nationality), '') end,
             'listed', exists (select 1 from jsonb_array_elements(v_rows) e where (e->>'me')::boolean))
      into v_me from public.profiles pr where pr.id = v.user_id;
  end if;

  return jsonb_build_object('ok', true,
    'game', jsonb_build_object('number', g.number, 'date', g.game_date),
    'players', v_count, 'rows', v_rows, 'played', pl.id is not null, 'me', v_me);
end $function$;

-- A guest's (or anyone's) own place in today's game, for the end-of-game pop-up.
create or replace function public.munillion_my_place(p_token text, p_preview boolean default false)
 returns jsonb
 language plpgsql stable security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare v record; g public.munillion_games; pl public.munillion_plays; v_count int; v_place int;
begin
  select * into v from public._munillion_player(p_token);
  if v.base_key is null then return jsonb_build_object('ok', false, 'reason', 'no_player'); end if;
  g := public._munillion_current_game(p_preview);
  if g.id is null then return jsonb_build_object('ok', false, 'reason', 'no_game'); end if;
  select * into pl from public.munillion_plays where game_id = g.id and player_key = v.base_key;
  if pl.id is null or pl.finished_at is null then return jsonb_build_object('ok', false, 'reason', 'not_finished'); end if;
  select count(*)::int into v_count from public.munillion_plays p
   where p.game_id = g.id and p.clean and p.replay is null
     and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id);
  if coalesce(pl.clean, false) and not exists (select 1 from public.munillion_board_hidden h where h.user_id = v.user_id) then
    select 1 + count(*)::int into v_place from public.munillion_plays p
     where p.game_id = g.id and p.clean and p.replay is null and p.total > pl.total
       and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id);
  end if;
  return jsonb_build_object('ok', true, 'place', v_place, 'players', v_count, 'total', pl.total);
end $function$;
revoke all on function public.munillion_my_place(text, boolean) from public;
grant execute on function public.munillion_my_place(text, boolean) to anon, authenticated;
