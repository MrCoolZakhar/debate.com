-- 066_press_switchover.sql
-- 14 Dec 2026. APPLIED. Migration: crisis_press_switchover, tested first in one rolled-back block.
-- Owner (14 Dec 2026): press "don't have anything to do with crisis". The only link left is the conference Press Desk, where press can
-- read the earlier crisis updates of that conference's crises so they can refer to them.
--
-- A. Nothing adds press to a crisis any more: the 064 triggers and _crisis_sync_press are dropped, crisis_sync_roster is back to the
--    roster core only (no press_added), crisis_add_member and crisis_invite_staff refuse role 'press'.
-- B. The 5 placeholder press members (no account, no news, no directives, no notifications: "Press (test)" and "Guest Press" in the demo
--    crisis, "Press" in the three archived crises) are deleted.
-- C. crisis_submit_press_release and crisis_my_press_releases are dropped (no caller left in src/).
--    crisis_review_press_release is KEPT: the crisis news, approval queue and command pages (UI files another agent is editing) still
--    import api.ts rejectPressRelease for a news item written by a press member; no such item can exist any more. Drop it, with
--    rejectPressRelease and its three callers, in the next UI pass.
-- D. press_crisis_updates(p_conference): the published, everyone-visible crisis news of that conference's crises, newest first, for a
--    caller the Press Desk already lets in (_press_access eligible). Read only, no authors, no cabinet-only news.

drop trigger if exists zz_crisis_press_alloc_ins on public.conference_allocations;
drop trigger if exists zz_crisis_press_alloc_upd on public.conference_allocations;
drop trigger if exists zz_crisis_press_comm_ins on public.conference_committees;
drop trigger if exists zz_crisis_press_comm_upd on public.conference_committees;
drop function if exists public._trg_crisis_press_sync();
drop function if exists public._trg_crisis_press_sync_committees();

create or replace function public.crisis_sync_roster(p_crisis uuid)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
begin
  if not public.crisis_is_director(p_crisis) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  return public._crisis_sync_roster_core(p_crisis);
end $function$;

drop function if exists public._crisis_sync_press(uuid);

create or replace function public.crisis_add_member(p_crisis uuid, p_role text, p_name text, p_email text default null::text, p_cabinet uuid default null::uuid, p_character uuid default null::uuid)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare uid uuid; mid uuid; em text; cab uuid;
begin
  if not public.crisis_is_director(p_crisis) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if p_role not in ('director','assistant_director','backroomer','chair','delegate') then
    raise exception 'crisis_bad_role' using errcode = '22023';
  end if;
  cab := p_cabinet;
  if p_character is not null then
    select cabinet_id into cab from public.crisis_characters where id = p_character and crisis_id = p_crisis;
  end if;
  em := nullif(lower(btrim(coalesce(p_email, ''))), '');
  if em is not null then select id into uid from auth.users where lower(email) = em limit 1; end if;
  if uid is not null then
    select id into mid from public.crisis_members where crisis_id = p_crisis and user_id = uid;
    if mid is not null then
      update public.crisis_members set role = p_role, cabinet_id = coalesce(cab, cabinet_id),
             character_id = coalesce(p_character, character_id) where id = mid;
      return mid;
    end if;
  end if;
  insert into public.crisis_members(crisis_id, user_id, role, cabinet_id, character_id, display_name, email)
  values (p_crisis, uid, p_role, cab, p_character, btrim(p_name), em)
  returning id into mid;
  return mid;
end $function$;

create or replace function public.crisis_invite_staff(p_crisis uuid, p_role text, p_email text, p_name text default null::text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_email text := lower(public.clean_email_text(p_email));
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_user uuid; v_profile_name text; v_member record; v_inv record; v_crisis record;
begin
  if not public.crisis_is_director(p_crisis) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if p_role not in ('director', 'assistant_director', 'backroomer') then
    return jsonb_build_object('ok', false, 'reason', 'bad_role');
  end if;
  if v_email is null or v_email = '' or not public.is_sendable_email(v_email) then
    return jsonb_build_object('ok', false, 'reason', 'bad_email');
  end if;
  if v_name is not null and char_length(v_name) > 120 then v_name := left(v_name, 120); end if;

  select c.id, c.name, c.slug, c.conference_id, co.full_name, co.slug as conference_slug
    into v_crisis from public.crises c join public.conferences co on co.id = c.conference_id where c.id = p_crisis;

  select u.id, nullif(btrim(p.display_name), '') into v_user, v_profile_name
    from auth.users u left join public.profiles p on p.id = u.id where lower(u.email) = v_email limit 1;

  if v_user is not null then
    select id, role into v_member from public.crisis_members where crisis_id = p_crisis and user_id = v_user limit 1;
    if v_member.id is not null then
      return jsonb_build_object('ok', false, 'reason', 'already_member', 'role', v_member.role);
    end if;
  end if;

  select * into v_inv from public.crisis_staff_invites
   where crisis_id = p_crisis and status = 'pending' and lower(email) = v_email limit 1;
  if v_inv.id is not null then
    update public.crisis_staff_invites
       set role = p_role, invited_name = coalesce(v_name, invited_name), invited_user_id = coalesce(v_user, invited_user_id)
     where id = v_inv.id returning * into v_inv;
  else
    insert into public.crisis_staff_invites (crisis_id, role, email, invited_user_id, invited_name)
    values (p_crisis, p_role, v_email, v_user, coalesce(v_name, v_profile_name))
    returning * into v_inv;
  end if;

  perform public._crisis_staff_invite_email(v_inv.id);

  return jsonb_build_object('ok', true, 'invite_id', v_inv.id, 'token', v_inv.token, 'role', v_inv.role,
    'invited_email', v_inv.email,
    'invited_name', coalesce(v_profile_name, v_inv.invited_name, split_part(v_inv.email, '@', 1)),
    'account_exists', v_user is not null,
    'conference_id', v_crisis.conference_id, 'conference_name', v_crisis.full_name, 'crisis_name', v_crisis.name);
end $function$;

delete from public.crisis_members where role = 'press';

drop function if exists public.crisis_submit_press_release(uuid, jsonb);
drop function if exists public.crisis_my_press_releases(uuid);

create or replace function public.press_crisis_updates(p_conference uuid)
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or p_conference is null then return '[]'::jsonb; end if;
  if not coalesce((public._press_access(p_conference, v_uid) ->> 'eligible')::boolean, false) then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(x.item order by x.at desc)
      from (
        select coalesce(n.published_at, n.created_at) as at,
               jsonb_build_object(
                 'id', n.id,
                 'title', n.title,
                 'body', n.body,
                 'source', nullif(btrim(coalesce(n.source_label, '')), ''),
                 'image_url', coalesce(n.banner_url, n.image_url),
                 'published_at', coalesce(n.published_at, n.created_at),
                 'crisis_name', c.name,
                 'committees', coalesce((select jsonb_agg(cb.name order by cb.sort) from public.crisis_cabinets cb where cb.crisis_id = c.id), '[]'::jsonb)
               ) as item
          from public.crisis_news n
          join public.crises c on c.id = n.crisis_id
         where c.conference_id = p_conference
           and n.status = 'published'
           and n.audience_cabinet_id is null
         order by coalesce(n.published_at, n.created_at) desc
         limit 150
      ) x
  ), '[]'::jsonb);
end $function$;
revoke all on function public.press_crisis_updates(uuid) from public, anon;
grant execute on function public.press_crisis_updates(uuid) to authenticated;
