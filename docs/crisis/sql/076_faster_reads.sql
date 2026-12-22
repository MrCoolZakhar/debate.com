-- 076: faster reads and smaller fan-out before the public launch (22 Dec 2026). APPLIED (migration crisis_076_faster_reads),
-- after 077 and 078. The migration itself compared what every member of the two crises can read before and after: no difference.
-- Three independent parts. The app code of 22 Dec works with or without them.
--
-- Part A. directives_read and notes_read called a chain of functions for every row. Now the viewer is worked out once per
--         query. Proved in a rolled-back transaction on the demo and the largest crisis: 110 viewers (every member by token,
--         accounts, organisers, strangers, nobody), 6,236 visible directive rows and 3,059 note rows, co-author rows too:
--         0 differences. Warm EXPLAIN ANALYZE, largest crisis (271 directives), before -> after:
--           chair    closed directives 51.2 -> 3.5 ms   notes 62.1 -> 5.4 ms
--           delegate closed directives 32.6 -> 3.6 ms   notes 43.5 -> 5.7 ms
--           director closed directives 20.3 -> 1.9 ms   notes 21.7 -> 4.1 ms
--           demo chair closed 8.9 -> 3.2 ms; one directive's notes 0.5 -> 1.5 ms (the fixed cost of working the viewer out)
--         The qualified column names matter: crisis_my_access() has its own cabinet_id and crisis_id.
--
-- Part B. A notification is for one person, but every screen in the crisis re-read its bell for it (and for every
--         "mark as read"). The ping now names the people (up to 100), and live.ts drops it on everyone else's screen.
--
-- Part C. The demo's 40 new writes in 10 minutes did not apply to "Try it as" visitors: their token client has no
--         auth.uid(). crisis_actor() is the account that made the token.

begin;

-- ─────────── A ───────────

create or replace function public.crisis_my_access()
returns table(crisis_id uuid, member_id uuid, role text, cabinet_id uuid, character_id uuid,
              staff boolean, director boolean, see_all boolean, chair_reads_personal boolean)
language sql stable security definer set search_path to 'public' rows 3 as $$
  with mine as materialized (
    select m.crisis_id, m.id as member_id, m.role, m.cabinet_id, m.character_id
      from public.crisis_members m where m.id in (select public.crisis_my_member_ids())
  ), x as (
    select * from mine
    union all
    -- an organiser of the conference with no member row (crisis_role)
    select c.id, null::uuid, 'organiser'::text, null::uuid, null::uuid from public.crises c
     where auth.uid() is not null
       and ((select public.is_platform_admin())
            or c.conference_id in (select o.conference_id from public.conference_organizers o where o.user_id = auth.uid()))
       and not exists (select 1 from mine where mine.crisis_id = c.id)
  )
  select x.crisis_id, x.member_id, x.role, x.cabinet_id, x.character_id,
         x.role in ('director', 'assistant_director', 'organiser', 'backroomer'),
         x.role in ('director', 'assistant_director', 'organiser'),
         case when x.role in ('director', 'assistant_director', 'organiser') then true
              when x.role = 'backroomer' then coalesce((c.settings -> 'backroomPowers' ->> 'seeAll')::boolean, true)
              else false end,
         coalesce((c.settings ->> 'chairReadsPersonal')::boolean, true)
    from x join public.crises c on c.id = x.crisis_id
$$;

create or replace function public.crisis_my_coauthored_ids() returns setof uuid
language sql stable security definer set search_path to 'public' rows 10 as $$
  select x.directive_id
    from public.crisis_my_access() a
    join public.crisis_directive_coauthors x on x.character_id = a.character_id
    join public.crisis_directives d on d.id = x.directive_id and d.crisis_id = a.crisis_id
$$;

grant execute on function public.crisis_my_access(), public.crisis_my_coauthored_ids() to anon, authenticated;

alter policy directives_read on public.crisis_directives using (
  exists (select 1 from public.crisis_my_access() a where a.crisis_id = crisis_directives.crisis_id and (
    (a.staff and crisis_directives.status <> 'awaiting_coauthors'
      and (crisis_directives.status <> all (array['awaiting_chair', 'changes_requested', 'rejected']) or a.director)
      and (a.see_all or crisis_directives.assigned_member_id = a.member_id or crisis_directives.assigned_member_id is null))
    or crisis_directives.author_member_id = a.member_id
    or (a.role = 'chair' and crisis_directives.status <> 'awaiting_coauthors'
      and ((crisis_directives.cabinet_id is null and public.crisis_chair_sees_all(crisis_directives.crisis_id)) or crisis_directives.cabinet_id = a.cabinet_id)
      and (crisis_directives.kind = any (array['committee', 'communique', 'press_release']) or a.chair_reads_personal))))
  or crisis_directives.id in (select public.crisis_my_coauthored_ids())
);

alter policy notes_read on public.crisis_directive_notes using (
  crisis_directive_notes.directive_id in (select d.id from public.crisis_directives d
      where d.crisis_id in (select a.crisis_id from public.crisis_my_access() a))
  and ((not crisis_directive_notes.internal)
       or crisis_directive_notes.crisis_id in (select a.crisis_id from public.crisis_my_access() a where a.staff))
);

-- ─────────── B ───────────
-- Still one ping per transaction and crisis, as today: each row notes its member, one deferred trigger sends at commit.

create or replace function public.crisis_notifications_ping_note()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k text := 'crisis.nm_' || md5(new.crisis_id::text); v text;
begin
  v := coalesce(current_setting(k, true), '');
  -- past 100 names the ping goes to everyone, so stop collecting
  if length(v) <= 3700 and position(new.member_id::text in v) = 0 then
    perform set_config(k, v || new.member_id::text || ',', true);
  end if;
  return null;
end $$;

create or replace function public.crisis_notifications_ping_send()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare k text := 'crisis.nm_' || md5(new.crisis_id::text); ids text[];
begin
  if current_setting(k || '_sent', true) = '1' then return null; end if;
  perform set_config(k || '_sent', '1', true);
  ids := string_to_array(rtrim(coalesce(current_setting(k, true), ''), ','), ',');
  begin
    perform realtime.send(jsonb_build_object('t', 'crisis_notifications', 'op', lower(tg_op), 'id', null, 'cab', null,
                                             'm', case when cardinality(ids) <= 100 then to_jsonb(ids) end),
                          'change', 'crisis:' || new.crisis_id::text, false);
  exception when others then null;
  end;
  return null;
end $$;

drop trigger if exists crisis_notifications_ping on public.crisis_notifications;
drop trigger if exists crisis_notifications_ping_note on public.crisis_notifications;
drop trigger if exists crisis_notifications_ping_send on public.crisis_notifications;
create trigger crisis_notifications_ping_note after insert or update on public.crisis_notifications
  for each row execute function public.crisis_notifications_ping_note();
create constraint trigger crisis_notifications_ping_send after insert or update on public.crisis_notifications
  deferrable initially deferred for each row execute function public.crisis_notifications_ping_send();

-- ─────────── C ───────────
-- The same function as today with auth.uid() replaced by crisis_actor() in the pace check.

create or replace function public._crisis_demo_text_guard()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  cols text[] := array(select unnest(tg_argv)); -- tg_argv counts from 0; this list counts from 1
  pace boolean := false;
  v_new text; v_old text; n int; who uuid;
begin
  if current_setting('crisis.restoring', true) = 'on' then return new; end if;
  if not public.crisis_is_demo(new.crisis_id) then return new; end if;
  if cols[1] = 'pace' then pace := true; cols := cols[2:]; end if;
  select string_agg(value, ' ') into v_new from jsonb_each_text(to_jsonb(new)) where key = any(cols);
  if tg_op = 'UPDATE' then
    select string_agg(value, ' ') into v_old from jsonb_each_text(to_jsonb(old)) where key = any(cols);
  end if;
  if v_new is distinct from v_old and public._crisis_demo_text_bad(v_new) then
    raise exception 'crisis_demo_text_not_allowed' using errcode = '23514';
  end if;
  if pace and tg_op = 'INSERT' then
    who := public.crisis_actor();
    if who is not null then
      select count(*) into n from public.crisis_demo_writes where user_id = who and at > now() - interval '10 minutes';
      if n >= 40 then raise exception 'crisis_demo_slow_down' using errcode = '54000'; end if;
      insert into public.crisis_demo_writes (user_id) values (who);
      if n = 0 then delete from public.crisis_demo_writes where user_id = who and at < now() - interval '1 hour'; end if;
    end if;
  end if;
  return new;
end $$;

commit;

-- ─────────── Undo ───────────
-- begin;
-- alter policy directives_read on public.crisis_directives using (
--   ((crisis_is_staff(crisis_id) and status <> 'awaiting_coauthors'
--       and (status <> all (array['awaiting_chair','changes_requested','rejected']) or crisis_is_director(crisis_id))
--       and (crisis_can(crisis_id, 'seeAll') or assigned_member_id = (crisis_me(crisis_id)).id or assigned_member_id is null))
--    or author_member_id = (crisis_me(crisis_id)).id
--    or crisis_is_coauthor(id, crisis_id)
--    or (crisis_role(crisis_id) = 'chair' and status <> 'awaiting_coauthors'
--        and (cabinet_id is null or cabinet_id = crisis_my_cabinet(crisis_id))
--        and (kind = any (array['committee','communique','press_release'])
--             or coalesce((select (c.settings ->> 'chairReadsPersonal')::boolean from crises c where c.id = crisis_directives.crisis_id), true)))));
-- alter policy notes_read on public.crisis_directive_notes using (crisis_directive_visible(directive_id) and ((not internal) or crisis_is_staff(crisis_id)));
-- drop trigger crisis_notifications_ping_note on public.crisis_notifications;
-- drop trigger crisis_notifications_ping_send on public.crisis_notifications;
-- create trigger crisis_notifications_ping after insert or update on public.crisis_notifications for each row execute function public.crisis_ping();
-- (and _crisis_demo_text_guard with auth.uid() back in place of who)
-- commit;
