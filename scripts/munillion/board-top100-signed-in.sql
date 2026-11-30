-- MUNillion board, third shape (owner, 30 Nov 2026). Applied as migration munillion_board_top100_signed_in.
-- The list is the top 100 ranked among signed-in players only (places 1 to 100, ties share a place). A player in
-- that list sees that place; anyone outside it sees their place among every player who finished, guests
-- included, cheaters left out. The players count is still every clean play.

create or replace function public.munillion_leaderboard(p_token text, p_preview boolean default false, p_limit integer default 50)
 returns jsonb
 language plpgsql stable security definer
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare
  v record; g public.munillion_games; pl public.munillion_plays; cur public.munillion_plays;
  v_limit int := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_rows jsonb; v_count int; v_place int; v_me jsonb; v_named int;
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
    select named.*, rank() over (order by total desc) as named_place,
           row_number() over (order by total desc, secs, started_at) as n from named
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'place', o.named_place, 'id', o.user_id, 'name', trim(o.display_name), 'avatar', o.avatar_url,
           'country', o.country, 'total', o.total, 'me', o.user_id = v.user_id) order by o.n)
           filter (where o.n <= v_limit), '[]'::jsonb),
         max(o.named_place) filter (where o.id = pl.id and o.n <= v_limit)
    into v_rows, v_named from ordered o;

  select count(*)::int into v_count from public.munillion_plays p
   where p.game_id = g.id and p.clean and p.replay is null
     and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id);

  if v_named is not null then
    v_place := v_named;
  elsif pl.id is not null and coalesce(pl.clean, false)
     and not exists (select 1 from public.munillion_board_hidden h where h.user_id = v.user_id) then
    select 1 + count(*)::int into v_place from public.munillion_plays p
     where p.game_id = g.id and p.clean and p.replay is null and p.total > pl.total
       and not exists (select 1 from public.munillion_board_hidden h where h.user_id = p.user_id);
  end if;

  if pl.id is not null then
    select jsonb_build_object('place', v_place, 'total', pl.total, 'off_board', v_place is null, 'id', v.user_id,
             'name', nullif(trim(pr.display_name), ''), 'avatar', pr.avatar_url,
             'country', case when coalesce(pr.cv_hide_nationality, false) then null else nullif(trim(pr.nationality), '') end,
             'listed', v_named is not null)
      into v_me from public.profiles pr where pr.id = v.user_id;
  end if;

  return jsonb_build_object('ok', true,
    'game', jsonb_build_object('number', g.number, 'date', g.game_date),
    'players', v_count, 'rows', v_rows, 'played', pl.id is not null, 'me', v_me);
end $function$;

