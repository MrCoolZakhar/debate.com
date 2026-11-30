-- Game 4, question 2 ("Name a country with a star on its flag"): Croatia added at 85 (owner, 30 Nov 2026).
-- The crown on Croatia's coat of arms carries two six-pointed gold stars (the ancient Croatian arms and Slavonia).
-- Players who typed it earlier and scored 0 are re-scored like _munillion_auto_add does; no email.
do $do$
declare q public.munillion_questions; v_ans public.munillion_answers; r record; v_n int := 0;
begin
  select qq.* into q from public.munillion_questions qq join public.munillion_games g on g.id = qq.game_id
   where g.number = 4 and qq.position = 2;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country)
  values (q.id, 'Croatia', 85, array['Hrvatska'], 'Two gold stars in the crown on the coat of arms', 'Croatia')
  on conflict (question_id, answer) do nothing
  returning * into v_ans;
  if v_ans.id is null then raise exception 'Croatia already there'; end if;
  for r in
    select distinct pa.play_id, m.typed
      from public.munillion_misses m
      join public.munillion_plays p on p.player_key = m.player_key and p.game_id = q.game_id
      join public.munillion_play_answers pa on pa.play_id = p.id and pa.question_id = q.id
     where m.question_id = q.id and m.norm_key in ('croatia', 'hrvatska') and pa.tier = 0
  loop
    update public.munillion_play_answers
       set tier = 85, answer_id = v_ans.id, answer_label = v_ans.answer, answer_sub = v_ans.note, typed = coalesce(typed, r.typed)
     where play_id = r.play_id and question_id = q.id and tier = 0;
    perform public._munillion_settle(r.play_id);
    v_n := v_n + 1;
  end loop;
  raise notice 'rescored %', v_n;
end $do$;

-- Then: players who typed Croatia, were refused and went on to a lower answer (60) were moved to Croatia at 85.
do $do$
declare q public.munillion_questions; v_ans public.munillion_answers; r record;
begin
  select qq.* into q from public.munillion_questions qq join public.munillion_games g on g.id = qq.game_id where g.number = 4 and qq.position = 2;
  select * into v_ans from public.munillion_answers where question_id = q.id and answer = 'Croatia';
  for r in
    select distinct pa.play_id from public.munillion_misses m
      join public.munillion_plays p on p.player_key = m.player_key and p.game_id = q.game_id
      join public.munillion_play_answers pa on pa.play_id = p.id and pa.question_id = q.id
     where m.question_id = q.id and m.norm_key = 'croatia' and pa.tier < 85 and pa.answer_id is not null
  loop
    update public.munillion_play_answers set tier = 85, answer_id = v_ans.id, answer_label = v_ans.answer, answer_sub = v_ans.note
     where play_id = r.play_id and question_id = q.id and tier < 85;
    perform public._munillion_settle(r.play_id);
  end loop;
end $do$;
-- Result: 8 plays now hold Croatia at 85 (2 from 0, 6 from 60).
