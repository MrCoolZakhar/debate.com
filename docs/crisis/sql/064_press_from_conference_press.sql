-- 064_press_from_conference_press.sql
-- 14 Dec 2026. APPLIED. Migration: crisis_press_from_conference_press, tested first in one rolled-back DO block on the test crisis
-- a752264b-2a6f-4719-b71d-992a2d6423c4 (press chair and press seat reach the roster, a general-assembly seat does not, a manual press member
-- stays, the new-cabinet function creates the committee and the cabinet, the sync wrapper reports press_added).
--
-- Owner (14 Dec 2026): "press does not belong in it... this might be the full MUN conference press which is not allocated here".
-- Crisis press is the CONFERENCE's own press: whoever holds a seat in, or chairs, a press committee of the crisis's conference
-- (conference_committees.committee_type = 'press'; the same rule as the conference Press Desk, _press_access) is a crisis_members
-- row with role 'press' and no cabinet, written by the database. Nothing in the crisis adds press by hand any more (the Team step
-- no longer offers it); manually added press members keep working and nothing is ever removed (additive, like the roster sync).
--
-- A. _crisis_sync_press(p_crisis): the one writer. For every account that _press_access calls press_seat or press_chair at the crisis's
--    conference and has no member row in this crisis yet, adds role 'press' (one row per account per crisis stays true). Advisory lock
--    per crisis. Returns how many were added.
-- B. crisis_sync_roster(p_crisis) (the "Bring in seats" refresh, and the Team step's one call on open) also runs the press sync and
--    reports press_added. _crisis_sync_roster_core is NOT changed.
-- C. Triggers, statement-level and error-swallowing like 061: zz_crisis_press_alloc_ins / _upd on conference_allocations (a seat in a press
--    committee) and zz_crisis_press_comm_ins / _upd on conference_committees (a press committee's chairs, or a committee made a press
--    one). Acts only for crises that are not archived. Existing triggers and tables are untouched. Honest limit: an application that
--    becomes accepted AFTER its press seat was allocated has no trigger of its own; the next press, allocation or chair change, or one
--    "Bring in seats", picks that person up.
-- D. crisis_create_cabinet(p_crisis, p_name, p_short): "Add a committee" in set-up step 3. Director, assistant director or organiser
--    only. Makes a NEW conference committee of type crisis in the crisis's conference (the room is created by the usual trigger) and
--    adds it as a cabinet (a distinct starting colour, the crisis becomes joint when it has two). Returns the cabinet id.

-- A. The press sync
create or replace function public._crisis_sync_press(p_crisis uuid)
returns int
language plpgsql security definer set search_path to 'public'
as $function$
declare conf uuid; r record; added int := 0;
begin
  select conference_id into conf from public.crises where id = p_crisis;
  if conf is null then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('crisis_press:' || p_crisis::text));
  for r in
    select u.id as user_id, u.email,
           coalesce(nullif(btrim(p.display_name), ''), nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''), 'Press') as nm
      from (
        select a.user_id as uid
          from public.conference_allocations a
          join public.conference_committees cc on cc.id = a.conference_committee_id
         where cc.conference_id = conf and cc.committee_type = 'press' and a.user_id is not null
        union
        select ch.uid
          from public.conference_committees cc
          cross join lateral unnest(cc.chair_user_ids) as ch(uid)
         where cc.conference_id = conf and cc.committee_type = 'press'
      ) cand
      join auth.users u on u.id = cand.uid
      left join public.profiles p on p.id = u.id
     where (public._press_access(conf, u.id) ->> 'role') in ('press_seat', 'press_chair')
       and not exists (select 1 from public.crisis_members m where m.crisis_id = p_crisis and m.user_id = u.id)
  loop
    insert into public.crisis_members(crisis_id, user_id, role, display_name, email)
    values (p_crisis, r.user_id, 'press', left(r.nm, 120), r.email);
    added := added + 1;
  end loop;
  return added;
end $function$;
revoke all on function public._crisis_sync_press(uuid) from public, anon, authenticated;

-- B. The public wrapper also brings press in
create or replace function public.crisis_sync_roster(p_crisis uuid)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare res jsonb; pr int;
begin
  if not public.crisis_is_director(p_crisis) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  res := public._crisis_sync_roster_core(p_crisis);
  pr := public._crisis_sync_press(p_crisis);
  return res || jsonb_build_object('press_added', pr);
end $function$;

-- C. Triggers
create or replace function public._trg_crisis_press_sync()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare r record;
begin
  begin
    for r in select distinct cr.id as crisis_id
               from public.crises cr
              where cr.archived_at is null
                and cr.conference_id in (
                  select cc.conference_id from public.conference_committees cc
                   where cc.committee_type = 'press'
                     and cc.id in (select n.conference_committee_id from new_rows n)) loop
      begin
        perform public._crisis_sync_press(r.crisis_id);
      exception when others then null;
      end;
    end loop;
  exception when others then null;
  end;
  return null;
end $function$;
revoke all on function public._trg_crisis_press_sync() from public, anon, authenticated;

create or replace function public._trg_crisis_press_sync_committees()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare r record;
begin
  begin
    for r in select distinct cr.id as crisis_id
               from public.crises cr
              where cr.archived_at is null
                and cr.conference_id in (select n.conference_id from new_rows n where n.committee_type = 'press') loop
      begin
        perform public._crisis_sync_press(r.crisis_id);
      exception when others then null;
      end;
    end loop;
  exception when others then null;
  end;
  return null;
end $function$;
revoke all on function public._trg_crisis_press_sync_committees() from public, anon, authenticated;

drop trigger if exists zz_crisis_press_alloc_ins on public.conference_allocations;
create trigger zz_crisis_press_alloc_ins after insert on public.conference_allocations
  referencing new table as new_rows for each statement execute function public._trg_crisis_press_sync();
drop trigger if exists zz_crisis_press_alloc_upd on public.conference_allocations;
create trigger zz_crisis_press_alloc_upd after update on public.conference_allocations
  referencing new table as new_rows for each statement execute function public._trg_crisis_press_sync();
drop trigger if exists zz_crisis_press_comm_ins on public.conference_committees;
create trigger zz_crisis_press_comm_ins after insert on public.conference_committees
  referencing new table as new_rows for each statement execute function public._trg_crisis_press_sync_committees();
drop trigger if exists zz_crisis_press_comm_upd on public.conference_committees;
create trigger zz_crisis_press_comm_upd after update on public.conference_committees
  referencing new table as new_rows for each statement execute function public._trg_crisis_press_sync_committees();

-- D. "Add a committee": a new crisis committee of the conference, added as a cabinet of this crisis
create or replace function public.crisis_create_cabinet(p_crisis uuid, p_name text, p_short text default null)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare conf uuid; nm text; sh text; cc uuid; cab uuid; n int;
  palette text[] := array['#3E6A9A', '#3D7A52', '#8E2424', '#B6871F', '#6B4E8F', '#2E7D86', '#A3412F', '#4F5D75'];
begin
  if not public.crisis_is_director(p_crisis) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  select conference_id into conf from public.crises where id = p_crisis;
  if conf is null then raise exception 'crisis_not_found' using errcode = 'P0002'; end if;
  nm := btrim(coalesce(p_name, ''));
  sh := nullif(btrim(coalesce(p_short, '')), '');
  if char_length(nm) < 1 or char_length(nm) > 120 or char_length(coalesce(sh, '')) > 20 then
    raise exception 'crisis_bad_cabinet_name' using errcode = '22023';
  end if;
  insert into public.conference_committees(conference_id, name, abbreviation, committee_type, total_slots)
  values (conf, nm, sh, 'crisis', 1) returning id into cc;
  select count(*) into n from public.crisis_cabinets where crisis_id = p_crisis;
  insert into public.crisis_cabinets(crisis_id, conference_committee_id, name, short_name, color, sort)
  values (p_crisis, cc, nm, sh, palette[(n % array_length(palette, 1)) + 1],
          (select coalesce(max(sort), 0) + 1 from public.crisis_cabinets where crisis_id = p_crisis))
  returning id into cab;
  update public.crises set kind = 'joint' where id = p_crisis and (select count(*) from public.crisis_cabinets where crisis_id = p_crisis) > 1;
  return cab;
end $function$;
revoke all on function public.crisis_create_cabinet(uuid, text, text) from public, anon;
grant execute on function public.crisis_create_cabinet(uuid, text, text) to authenticated;
