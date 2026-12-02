-- MUNillion "Did you mean" suggestions, tightened (owner, 2 Dec 2026).
-- Toronto was suggested as Turin (alias "torino", 2 letters off). A replay of the 10,374 answers typed by 3+ players
-- over every list question found about 13,000 typo suggestions, many absurd (China -> Shona, Nigeria -> Niger,
-- Yemen -> DePaul MUN via "demun"). List questions now use _munillion_sim_list; _munillion_sim stays as it was for
-- conference questions (_munillion_suggest_conf).

create index if not exists munillion_answers_keys_gin on public.munillion_answers using gin (keys);

-- 1. A typo needs the same first letter and at most 1 wrong letter (2 from 9 letters), against keys of 5+ letters
--    (a 4-letter key only for two swapped letters: chda -> Chad).
-- 2. A word that is itself an answer to any MUNillion question (a real country, city, site...) is never turned into
--    something else; only its own form with a demonym or plural ending is offered (Russia -> Russian, Germany -> German).
create or replace function public._munillion_sim_list(k text, t text, p_known boolean)
 returns numeric
 language plpgsql
 immutable
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare kc text := replace(coalesce(k, ''), ' ', ''); tc text := replace(coalesce(t, ''), ' ', '');
        ks text := ' ' || coalesce(k, '') || ' '; ts text := ' ' || coalesce(t, '') || ' ';
        lk int; lt int; d int; s numeric := 0;
        ends text[] := array['n','an','ian','ians','ese','ish','i','y','s','es','ns'];
begin
  lk := length(kc); lt := length(tc);
  if lk = 0 or lt = 0 then return 0; end if;
  if kc = tc then return 1; end if;
  if p_known then
    if (lt > lk and left(tc, lk) = kc and substr(tc, lk + 1) = any(ends))
       or (lk > lt and left(kc, lt) = tc and substr(kc, lt + 1) = any(ends)) then return 0.9; end if;
    return 0;
  end if;
  if lt >= 3 and kc like tc || '%' then s := greatest(s, 0.75 + 0.2 * lt / lk); end if;
  if lt >= 4 and position(ts in ks) > 0 then s := greatest(s, 0.62 + 0.3 * lt / lk); end if;
  if lk >= 3 and position(ks in ts) > 0 then s := greatest(s, 0.66 + 0.3 * lk / lt); end if;
  if lt >= 2 and position(' ' in coalesce(k, '')) > 0 and tc = public._munillion_initials(k) then s := greatest(s, 0.93); end if;
  if left(kc, 1) = left(tc, 1) and (lk >= 5 or (lk = 4 and public._munillion_is_swap(kc, tc))) then
    if public._munillion_is_swap(kc, tc) then d := 1;
    else d := extensions.levenshtein(left(kc, 255), left(tc, 255)); end if;
    if d <= 1 or (d = 2 and least(lk, lt) >= 9) then s := greatest(s, 1 - d::numeric / greatest(lk, lt)); end if;
  end if;
  return s;
end $function$;

create or replace function public._munillion_suggest_list(p_question uuid, p_key text)
 returns uuid
 language plpgsql
 stable
 set search_path to 'public', 'extensions', 'pg_temp'
as $function$
declare v_c text := replace(coalesce(p_key, ''), ' ', ''); v_t text := public._munillion_strip_mods(coalesce(p_key, ''));
        v_need numeric; v_id uuid; v_known boolean;
begin
  if length(v_c) < 2 then return null; end if;
  v_need := case when length(v_c) <= 3 then 0.74 else 0.6 end;
  v_known := exists (select 1 from public.munillion_answers a where a.keys && array[p_key, v_c, v_t]);
  select s.id into v_id from (
    select a.id, max(greatest(public._munillion_sim_list(k, p_key, v_known), public._munillion_sim_list(k, v_t, v_known))) score,
           max(length(k)) klen
      from public.munillion_answers a, unnest(a.keys) k
     where a.question_id = p_question
     group by a.id) s
   where s.score >= v_need
   order by s.score desc, s.klen desc
   limit 1;
  return v_id;
end $function$;

-- 3. Every suggestion shown is logged (an accepted one used to leave no trace). Read by the chat / admin only.
create table if not exists public.munillion_suggestions (
  id bigserial primary key,
  question_id uuid not null references public.munillion_questions(id) on delete cascade,
  player_key text,
  typed text not null,
  suggestion text not null,
  created_at timestamptz not null default now()
);
create index if not exists munillion_suggestions_q on public.munillion_suggestions (question_id, created_at);
alter table public.munillion_suggestions enable row level security;
revoke all on public.munillion_suggestions from anon, authenticated;

do $do$
declare v_def text; v_old text; v_new text;
begin
  v_def := pg_get_functiondef('public.munillion_answer(text,integer,text,boolean)'::regprocedure);
  v_old := $o$    if v_suggest is not null and lower(v_suggest) <> lower(v_typed) then
      return jsonb_build_object('ok', true, 'status', 'suggest',$o$;
  v_new := $n$    if v_suggest is not null and lower(v_suggest) <> lower(v_typed) then
      insert into public.munillion_suggestions (question_id, player_key, typed, suggestion)
      values (q.id, v.base_key, v_typed, v_suggest);
      return jsonb_build_object('ok', true, 'status', 'suggest',$n$;
  if position(v_old in v_def) = 0 then raise exception 'munillion_answer: suggest block not found'; end if;
  if position('munillion_suggestions' in v_def) = 0 then
    execute replace(v_def, v_old, v_new);
  end if;
end $do$;
