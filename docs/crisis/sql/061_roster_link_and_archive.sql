-- 061_roster_link_and_archive.sql
-- 14 Dec 2026. APPLIED. Migration: crisis_roster_auto_sync_and_archive_1 (sections 1 to 4), tested first in one rolled-back
-- DO block (single and bulk inserts, one sync per statement, non-crisis committee, a raising sync, deletes, archive reads).
-- Section 5 was run as a plain UPDATE (5 crises archived, 14 Dec 2026).
--
-- A. Owner: "adding delegates in bulk via import, but that will be done through the organiser dashboard anyways, so that
--    should be linked automatically". Seats (committee_country_slots) and delegates (conference_allocations) written on the
--    organiser dashboard now reach the crisis by themselves; "Bring in seats" stays as a manual refresh.
--    * _crisis_sync_roster_core(p_crisis): the old body of crisis_sync_roster without the caller check, under an advisory
--      lock per crisis. Still ADDITIVE ONLY: it never deletes a character or a member (a delegate who wrote directives is safe).
--      New: a delegate member whose character was not known yet (character_id is null) is linked once the seat exists.
--    * crisis_sync_roster(p_crisis): director check, then the core (same answer as before).
--    * _trg_crisis_roster_sync(): statement-level trigger function (transition table new_rows). One run per statement and per
--      affected crisis, so an import of 200 delegates syncs once. Acts only for committees that are a crisis cabinet of a crisis
--      that is not archived. Swallows every error: it can never block the allocation or the seat write.
--    * Triggers (AFTER INSERT and AFTER UPDATE, each with REFERENCING NEW TABLE) on conference_allocations and
--      committee_country_slots: zz_crisis_roster_alloc_ins / _upd, zz_crisis_roster_slots_ins / _upd. No delete trigger:
--      sync never removes anything, so a delete changes nothing crisis-side. Existing triggers and tables are untouched.
-- B. Owner: "you can hide the previous crises and basically archive them".
--    * crises.archived_at timestamptz (nullable). Nothing is deleted.
--    * crisis_my_list, crisis_my_pending_invites: skip archived crises. crisis_for_room: null for an archived crisis's room, so
--      its delegates go to the normal session room (my_live_rooms never mentioned crises).
--    * crisis_resolve: adds "archived"; staff (director, assistant director, organiser, backroomer) still get in; a delegate or
--      code seat gets { found, allowed:false, archived:true } (the layout shows "This crisis is archived").
--    * crisis_set_archived(p_crisis, p_archived): the crisis's director or an organiser of its conference only.
--    * Not touched: cron crisis-meetings-forward (crisis_meetings_forward_due, meeting functions are another change).

-- 1. The column
alter table public.crises add column if not exists archived_at timestamptz;

-- 2. Sync core and its public wrapper
create or replace function public._crisis_sync_roster_core(p_crisis uuid)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare cab record; s record; a record; chr uuid; added_c int := 0; added_m int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('crisis_roster:' || p_crisis::text));
  for cab in select * from public.crisis_cabinets where crisis_id = p_crisis and conference_committee_id is not null loop
    for s in select * from public.committee_country_slots where conference_committee_id = cab.conference_committee_id order by country_name loop
      if not exists (select 1 from public.crisis_characters where slot_id = s.id) then
        insert into public.crisis_characters(crisis_id, cabinet_id, name, picture_url, slot_id)
        values (p_crisis, cab.id, coalesce(nullif(btrim(s.country_name), ''), s.country_code), s.logo_url, s.id);
        added_c := added_c + 1;
      end if;
    end loop;
    for a in select al.*, p.display_name, u.email
               from public.conference_allocations al
               left join public.profiles p on p.id = al.user_id
               left join auth.users u on u.id = al.user_id
              where al.conference_committee_id = cab.conference_committee_id and al.user_id is not null loop
      chr := null;
      select ch.id into chr from public.crisis_characters ch
        join public.committee_country_slots sl on sl.id = ch.slot_id
       where ch.cabinet_id = cab.id and (sl.country_code = a.country_code or sl.country_name = a.country_name) limit 1;
      if not exists (select 1 from public.crisis_members where crisis_id = p_crisis and user_id = a.user_id) then
        insert into public.crisis_members(crisis_id, user_id, role, cabinet_id, character_id, display_name, email)
        values (p_crisis, a.user_id, 'delegate', cab.id, chr,
                coalesce(nullif(btrim(a.display_name), ''), nullif(btrim(split_part(coalesce(a.email, ''), '@', 1)), ''), 'Delegate'), a.email);
        added_m := added_m + 1;
      elsif chr is not null then
        update public.crisis_members set character_id = chr
         where crisis_id = p_crisis and user_id = a.user_id and role = 'delegate' and character_id is null;
      end if;
    end loop;
    insert into public.crisis_members(crisis_id, user_id, role, cabinet_id, display_name, email)
    select p_crisis, u.id, 'chair', cab.id, coalesce(nullif(btrim(p.display_name), ''), 'Chair'), u.email
      from public.conference_committees cc
      cross join lateral unnest(cc.chair_user_ids) as ch(uid)
      join auth.users u on u.id = ch.uid
      left join public.profiles p on p.id = u.id
     where cc.id = cab.conference_committee_id
       and not exists (select 1 from public.crisis_members m where m.crisis_id = p_crisis and m.user_id = u.id);
  end loop;
  return jsonb_build_object('characters_added', added_c, 'members_added', added_m);
end $function$;
revoke all on function public._crisis_sync_roster_core(uuid) from public, anon, authenticated;

create or replace function public.crisis_sync_roster(p_crisis uuid)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not public.crisis_is_director(p_crisis) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  return public._crisis_sync_roster_core(p_crisis);
end $function$;

-- 3. Statement-level triggers
create or replace function public._trg_crisis_roster_sync()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare r record;
begin
  begin
    for r in select distinct cb.crisis_id
               from public.crisis_cabinets cb
               join public.crises c on c.id = cb.crisis_id
              where c.archived_at is null
                and cb.conference_committee_id in (select n.conference_committee_id from new_rows n) loop
      begin
        perform public._crisis_sync_roster_core(r.crisis_id);
      exception when others then null;
      end;
    end loop;
  exception when others then null;
  end;
  return null;
end $function$;
revoke all on function public._trg_crisis_roster_sync() from public, anon, authenticated;

drop trigger if exists zz_crisis_roster_alloc_ins on public.conference_allocations;
create trigger zz_crisis_roster_alloc_ins after insert on public.conference_allocations
  referencing new table as new_rows for each statement execute function public._trg_crisis_roster_sync();
drop trigger if exists zz_crisis_roster_alloc_upd on public.conference_allocations;
create trigger zz_crisis_roster_alloc_upd after update on public.conference_allocations
  referencing new table as new_rows for each statement execute function public._trg_crisis_roster_sync();
drop trigger if exists zz_crisis_roster_slots_ins on public.committee_country_slots;
create trigger zz_crisis_roster_slots_ins after insert on public.committee_country_slots
  referencing new table as new_rows for each statement execute function public._trg_crisis_roster_sync();
drop trigger if exists zz_crisis_roster_slots_upd on public.committee_country_slots;
create trigger zz_crisis_roster_slots_upd after update on public.committee_country_slots
  referencing new table as new_rows for each statement execute function public._trg_crisis_roster_sync();

-- 4. Archive: reads and the switch
create or replace function public.crisis_my_list()
returns table(crisis_id uuid, crisis_slug text, crisis_name text, conference_slug text, conference_name text, conference_acronym text, logo_url text, start_date date, role text)
language sql stable security definer set search_path to 'public'
as $function$
  select c.id, c.slug, c.name, f.slug, f.full_name, f.acronym, f.logo_url, f.start_date,
         coalesce(m.role, case when c.created_by = auth.uid() or exists (select 1 from public.conference_organizers o where o.conference_id = c.conference_id and o.user_id = auth.uid()) then 'organiser' else 'visitor' end)
  from public.crises c join public.conferences f on f.id = c.conference_id
  left join public.crisis_members m on m.crisis_id = c.id and m.user_id = auth.uid()
  where auth.uid() is not null and c.archived_at is null and (m.id is not null or c.created_by = auth.uid() or c.is_demo
      or exists (select 1 from public.conference_organizers o where o.conference_id = c.conference_id and o.user_id = auth.uid()))
  order by c.is_demo, f.start_date desc nulls last, c.name $function$;

create or replace function public.crisis_my_pending_invites()
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_uid uuid := auth.uid(); v_email text;
begin
  if v_uid is null then return '[]'::jsonb; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid and u.email_confirmed_at is not null;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'token', i.token, 'role', i.role, 'crisis_name', c.name, 'crisis_slug', c.slug,
             'conference_slug', co.slug, 'acronym', co.acronym, 'logo_url', co.logo_url,
             'character_name', ch.name, 'cabinet_name', cb.name) order by i.created_at desc)
      from public.crisis_staff_invites i
      join public.crises c on c.id = i.crisis_id
      join public.conferences co on co.id = c.conference_id
      left join public.crisis_members cm on cm.id = i.member_id
      left join public.crisis_characters ch on ch.id = cm.character_id
      left join public.crisis_cabinets cb on cb.id = cm.cabinet_id
     where i.status = 'pending' and c.archived_at is null
       and (i.invited_user_id = v_uid or (i.invited_user_id is null and v_email is not null and lower(i.email) = v_email))
       and not exists (select 1 from public.crisis_members x where x.crisis_id = i.crisis_id and x.user_id = v_uid)
  ), '[]'::jsonb);
end $function$;

create or replace function public.crisis_for_room(p_code text)
returns jsonb
language sql stable security definer set search_path to 'public'
as $function$
  select coalesce((select jsonb_build_object('conference_slug', f.slug, 'crisis_slug', cr.slug, 'name', cr.name)
    from public.crisis_cabinets cb
    join public.conference_committees cc on cc.id = cb.conference_committee_id
    join public.crises cr on cr.id = cb.crisis_id
    join public.conferences f on f.id = cr.conference_id
   where upper(cc.session_code) = upper(btrim(coalesce(p_code, ''))) and cr.archived_at is null limit 1), 'null'::jsonb)
$function$;

create or replace function public.crisis_resolve(p_conference_slug text, p_crisis_slug text)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare c record; r text; me public.crisis_members;
begin
  select cr.*, f.slug as conf_slug, f.full_name as conf_name, f.acronym as conf_acronym, f.logo_url as conf_logo
    into c from public.crises cr join public.conferences f on f.id = cr.conference_id
   where f.slug = p_conference_slug and cr.slug = p_crisis_slug;
  if not found then return jsonb_build_object('found', false); end if;
  r := public.crisis_role(c.id);
  if r is null then return jsonb_build_object('found', true, 'allowed', false); end if;
  if c.archived_at is not null and r not in ('director', 'assistant_director', 'organiser', 'backroomer') then
    return jsonb_build_object('found', true, 'allowed', false, 'archived', true);
  end if;
  me := public.crisis_me(c.id);
  return jsonb_build_object('found', true, 'allowed', true, 'archived', c.archived_at is not null, 'crisis_id', c.id, 'role', r,
    'member_id', me.id, 'cabinet_id', me.cabinet_id, 'character_id', me.character_id, 'display_name', me.display_name,
    'conference', jsonb_build_object('id', c.conference_id, 'slug', c.conf_slug, 'name', c.conf_name, 'acronym', c.conf_acronym, 'logo_url', c.conf_logo));
end $function$;

create or replace function public.crisis_set_archived(p_crisis uuid, p_archived boolean)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if coalesce(public.crisis_role(p_crisis) in ('director', 'organiser'), false) is not true then
    raise exception 'crisis_forbidden' using errcode = '42501';
  end if;
  update public.crises
     set archived_at = case when p_archived then coalesce(archived_at, now()) else null end
   where id = p_crisis;
  return jsonb_build_object('ok', true, 'archived', p_archived);
end $function$;
revoke all on function public.crisis_set_archived(uuid, boolean) from public, anon;
grant execute on function public.crisis_set_archived(uuid, boolean) to authenticated;

-- 5. Data (plain UPDATE, 14 Dec 2026; owner named these as past or abandoned. NOT archived: The Cuban Missile Crisis 1962
--    (test crisis) and A Face, A Fleet, A War (upcoming, Feb 2027)).
-- (run, kept as the record)
-- update public.crises set archived_at = now() where archived_at is null and id in (
--   '999a9606-2fb1-41fa-8343-aab3b91a4da9', '6fbbd27d-8fea-41c4-a9f1-a15bc1b555a2', 'bfaa19f7-3d67-482c-8ffa-aa438a71f05b',
--   '50e596cc-da00-452d-98cc-6a45e9cc0b43', 'aeab9112-6ec0-468f-8e32-07d9f15f0bb2');

-- Added by the lead, 14 Dec 2026 (migration crisis_meetings_forward_skips_archived): the meetings cron skips archived crises.
create or replace function public.crisis_meetings_forward_due()
returns integer
language plpgsql security definer set search_path to 'public'
as $function$
declare r record; n int := 0;
begin
  for r in select m.id from public.crisis_meetings m join public.crises c on c.id = m.crisis_id
            where m.status = 'awaiting_delegates' and m.delegates_due_at <= now() and c.archived_at is null loop
    perform public.crisis_meeting_to_backroom(r.id); n := n + 1;
  end loop;
  return n;
end $function$;
