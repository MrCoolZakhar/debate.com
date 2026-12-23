-- APPLIED 23 Dec 2026 (munillion_stored_lists, munillion_reveal_uses_stored_lists).
-- MUNillion: keep work the database already did (Peter, 23 Dec 2026, "mn-answer"). Display only: no score, tier or
-- accepted answer is read from here. Competitive games never use it. Every row carries the question's version, which any change to
-- its answers, the question itself or the conference list raises, so a stale row is recomputed, never shown.
create table if not exists public.munillion_question_cache (
  question_id uuid primary key references public.munillion_questions(id) on delete cascade,
  version bigint not null default 0, list_version bigint, list jsonb);
alter table public.munillion_question_cache enable row level security;
revoke all on public.munillion_question_cache from anon, authenticated;

create or replace function public._munillion_cache_bump_answers() returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $f$
begin
  insert into munillion_question_cache as c (question_id, version) select distinct question_id, 1 from changed where question_id in (select id from munillion_questions)
  on conflict (question_id) do update set version = c.version + 1;
  return null;
end $f$;
create or replace function public._munillion_cache_bump_question() returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $f$
begin update munillion_question_cache set version = version + 1 where question_id = new.id; return null; end $f$;
create or replace function public._munillion_cache_bump_conf() returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $f$
begin if exists (select 1 from changed) then update munillion_question_cache set version = version + 1; end if; return null; end $f$;

create trigger munillion_answers_cache_i after insert on public.munillion_answers referencing new table as changed for each statement execute function public._munillion_cache_bump_answers();
create trigger munillion_answers_cache_u after update on public.munillion_answers referencing new table as changed for each statement execute function public._munillion_cache_bump_answers();
create trigger munillion_answers_cache_d after delete on public.munillion_answers referencing old table as changed for each statement execute function public._munillion_cache_bump_answers();
create trigger munillion_questions_cache_u after update on public.munillion_questions for each row execute function public._munillion_cache_bump_question();
create trigger munillion_conf_index_cache_i after insert on public.munillion_conf_index referencing new table as changed for each statement execute function public._munillion_cache_bump_conf();
create trigger munillion_conf_index_cache_u after update on public.munillion_conf_index referencing new table as changed for each statement execute function public._munillion_cache_bump_conf();
create trigger munillion_conf_index_cache_d after delete on public.munillion_conf_index referencing old table as changed for each statement execute function public._munillion_cache_bump_conf();

-- The full answer list and the gavel answer of one question, exactly as munillion_reveal built them.
create or replace function public._munillion_reveal_list(p_question uuid) returns jsonb language plpgsql security definer set search_path to 'public','extensions','pg_temp' as $f$
declare v_ver bigint; v_list jsonb; q public.munillion_questions;
begin
  select version, case when list_version = version then list end into v_ver, v_list from munillion_question_cache where question_id = p_question;
  if v_list is not null then return v_list; end if;
  if v_ver is null then
    insert into munillion_question_cache (question_id) values (p_question) on conflict do nothing;
    select version into v_ver from munillion_question_cache where question_id = p_question;
  end if;
  select * into q from munillion_questions where id = p_question;
  select jsonb_build_object(
    'gavel', (select jsonb_build_object('answer', a.answer, 'note', a.note, 'slug', a.link_slug,
                       'country', coalesce(a.country, (select i2.country from munillion_conf_index i2 where i2.slug = a.link_slug)))
                from munillion_answers a where a.question_id = q.id and a.tier = 100),
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('answer', z.answer, 'tier', z.tier, 'note', z.note, 'slug', z.slug, 'country', z.country)
                                          order by z.tier desc, z.sort), '[]')
                  from (select a.answer, a.tier, a.note, a.link_slug slug,
                               coalesce(a.country, (select i2.country from munillion_conf_index i2 where i2.slug = a.link_slug)) country,
                               case when q.kind = 'number' then lpad(a.answer, 8, '0') else lower(a.answer) end sort
                          from munillion_answers a where a.question_id = q.id
                        union all
                        select i.label, public._munillion_conf_tier(q, i.country), i.full_name, i.slug, i.country, lower(i.label)
                          from munillion_conf_index i
                         where q.kind = 'conference' and (q.conf_countries is null or i.country = any(q.conf_countries))
                           and not exists (select 1 from munillion_answers o where o.question_id = q.id and o.link_slug = i.slug)) z)) into v_list;
  -- Stored only if nothing changed while it was built.
  update munillion_question_cache set list = v_list, list_version = v_ver where question_id = p_question and version = v_ver;
  return v_list;
end $f$;

-- "Did you mean" (_munillion_suggest_list): its look-up in all answers took about 1.1 s when the database reused a general plan and
-- 3 ms when planned for the word. 250 real words, same answer on every one, 52 ms before and 24 ms after.
alter function public._munillion_suggest_list(uuid,text) set plan_cache_mode to force_custom_plan;

-- munillion_reveal: 'gavel' and 'answers' now read _munillion_reveal_list(q.id) once per question (never for a competitive game).
-- Checked on all 182 questions and on 15 to 25 real players: identical output.
revoke all on function public._munillion_reveal_list(uuid), public._munillion_cache_bump_answers(), public._munillion_cache_bump_question(), public._munillion_cache_bump_conf() from public, anon, authenticated;
