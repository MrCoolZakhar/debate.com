-- 067_delegate_email_and_invite_copy.sql
-- 14 Dec 2026. APPLIED. Migration: crisis_delegate_email_and_invite_copy, tested first in one rolled-back block on a copy of the
-- Hult crisis (un-archived inside the block): the email is queued once for a new delegate whose allocation is SENT, never twice,
-- never for an archived, demo or test-conference crisis, never for a delegate whose allocation is not sent, never for an existing member.
--
-- Delegate email (owner, 14 Dec 2026): a delegate put into a crisis by the roster sync gets ONE email: the conference, the crisis, their
-- cabinet and character when known, a link to the crisis and the line that they sign in with their Gavelling account.
--  * crisis_members.crisis_email_at: when that email was queued. Every member that existed at this migration is stamped now (so nobody
--    is ever back-filled); a new member starts empty.
--  * The email waits for the allocation to be SENT (conference_allocations.allocation_sent), like the allocation reveal: an unsent
--    allocation is never announced early. The roster core runs on every allocation insert AND update (061), so the moment the organiser
--    sends the allocation the sweep finds the member and queues the email.
--  * _crisis_send_delegate_emails(p_crisis): the one sender. Skips archived crises, is_demo crises and conferences conference_is_test
--    says are test. A row into email_outbox, exactly as _crisis_staff_invite_email does (no template, body_html from
--    gavelling_email_html); the 2 an hour cap and the burst alarm are the database's own. An error inside it never blocks the sync.
--  * _crisis_sync_roster_core is the 061 body plus one call to the sweep at the end.
-- Staff invite email now names the committee (the crisis, and the cabinet when the person has one); the 'press' role line is gone.

alter table public.crisis_members add column if not exists crisis_email_at timestamptz default now();
alter table public.crisis_members alter column crisis_email_at drop default;

create or replace function public._crisis_send_delegate_emails(p_crisis uuid)
returns int
language plpgsql security definer set search_path to 'public'
as $function$
declare c record; r record; n int := 0; v_url text; v_paras text[]; v_html text; v_hi text; v_where text;
begin
  select cr.id, cr.name, cr.slug, cr.archived_at, cr.is_demo, cr.conference_id, co.full_name as conference_name, co.slug as conference_slug,
         public.conference_is_test(co.slug, co.full_name, co.is_demo) as is_test
    into c
    from public.crises cr join public.conferences co on co.id = cr.conference_id
   where cr.id = p_crisis;
  if not found or c.archived_at is not null or coalesce(c.is_demo, false) or coalesce(c.is_test, false) then return 0; end if;
  v_url := 'https://gavelling.com/crisis/' || c.conference_slug || '/' || c.slug;
  for r in
    select m.id, m.email, nullif(btrim(m.display_name), '') as display_name, cb.name as cabinet_name, nullif(btrim(ch.name), '') as character_name
      from public.crisis_members m
      left join public.crisis_cabinets cb on cb.id = m.cabinet_id
      left join public.crisis_characters ch on ch.id = m.character_id
     where m.crisis_id = p_crisis and m.role = 'delegate' and m.crisis_email_at is null
       and m.user_id is not null and nullif(btrim(coalesce(m.email, '')), '') is not null
       and cb.conference_committee_id is not null
       and exists (select 1 from public.conference_allocations al
                    where al.user_id = m.user_id and al.conference_committee_id = cb.conference_committee_id and al.allocation_sent)
  loop
    begin
      update public.crisis_members set crisis_email_at = now() where id = r.id;
      if public.is_sendable_email(lower(btrim(r.email))) then
        v_hi := r.display_name;
        v_where := case
          when r.cabinet_name is not null and r.character_name is not null then 'Your committee is ' || r.cabinet_name || ' and your character is ' || r.character_name || '.'
          when r.cabinet_name is not null then 'Your committee is ' || r.cabinet_name || '.'
          when r.character_name is not null then 'Your character is ' || r.character_name || '.'
          else null end;
        v_paras := array_remove(array[
          case when v_hi is not null then 'Hi ' || v_hi || ',' else 'Hi,' end,
          c.conference_name || ' has put you in the crisis ' || c.name || '.',
          v_where,
          'Sign in with your Gavelling account, the same one you applied with, and your crisis opens. There is no separate password.'], null);
        v_html := public.gavelling_email_html(c.conference_id, 'You are in the crisis', v_paras, null, 'Open your crisis', v_url, null, null, null);
        insert into public.email_outbox (conference_id, recipient_email, subject, body, body_html, status)
        values (c.conference_id, lower(btrim(r.email)), 'You are in ' || c.name,
                array_to_string(v_paras, E'\n\n') || E'\n\nOpen your crisis: ' || v_url, v_html, 'pending');
        n := n + 1;
      end if;
    exception when others then
      raise warning 'crisis delegate email failed: %', sqlerrm;
    end;
  end loop;
  return n;
end $function$;
revoke all on function public._crisis_send_delegate_emails(uuid) from public, anon, authenticated;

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
  -- New delegates whose allocation is sent get their one email (never blocks the sync).
  begin
    perform public._crisis_send_delegate_emails(p_crisis);
  exception when others then
    raise warning 'crisis delegate emails failed: %', sqlerrm;
  end;
  return jsonb_build_object('characters_added', added_c, 'members_added', added_m);
end $function$;

create or replace function public._crisis_staff_invite_email(p_invite uuid)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare v record; v_role text; v_url text; v_subject text; v_heading text; v_paras text[]; v_html text; v_id uuid; v_hi text; v_in text;
begin
  select i.*, c.name as crisis_name, c.conference_id, co.full_name as conference_name,
         nullif(btrim(p.display_name), '') as account_name, ch.name as character_name, cb.name as cabinet_name
    into v
    from public.crisis_staff_invites i
    join public.crises c on c.id = i.crisis_id
    join public.conferences co on co.id = c.conference_id
    left join public.profiles p on p.id = i.invited_user_id
    left join public.crisis_members cm on cm.id = i.member_id
    left join public.crisis_characters ch on ch.id = cm.character_id
    left join public.crisis_cabinets cb on cb.id = cm.cabinet_id
   where i.id = p_invite and i.status = 'pending';
  if not found then return null; end if;
  v_role := case v.role
    when 'backroomer' then 'a backroomer'
    when 'director' then 'a Crisis Director'
    when 'assistant_director' then 'an Assistant Crisis Director'
    when 'chair' then coalesce('the chair of ' || v.cabinet_name, 'a chair')
    else coalesce(nullif(btrim(v.character_name), ''), 'a delegate') end;
  -- The committee: the crisis itself, and the cabinet too when the person has one and it is not already in their role.
  v_in := case when v.cabinet_name is not null and v.role <> 'chair' then ', in ' || v.cabinet_name else '' end;
  v_url := 'https://gavelling.com/invites/crisis/' || v.token::text;
  v_hi := coalesce(v.account_name, v.invited_name);
  v_subject := 'You''re invited to ' || v.crisis_name || ' at ' || v.conference_name;
  v_heading := case v.role when 'backroomer' then 'You''re invited to the backroom' else 'You''re invited to the crisis' end;
  v_paras := array[
    case when v_hi is not null then 'Hi ' || v_hi || ',' else 'Hi,' end,
    v.conference_name || ' has invited you to join the crisis committee ' || v.crisis_name || ' as ' || v_role || v_in || '.',
    case when v.invited_user_id is not null
      then 'Accept on your Gavelling account and the crisis opens straight away.'
      else 'Accept with a Gavelling account. If you don''t have one yet, you can make one in a minute, ideally with this email address.' end,
    'If you weren''t expecting this, you can ignore it. Nothing happens until you accept.'];
  v_html := public.gavelling_email_html(v.conference_id, v_heading, v_paras, null, 'Accept the invitation', v_url, null, null, null);
  insert into public.email_outbox (conference_id, recipient_email, subject, body, body_html, status)
  values (v.conference_id, v.email, v_subject, array_to_string(v_paras, E'\n\n') || E'\n\nAccept the invitation: ' || v_url, v_html, 'pending')
  returning id into v_id;
  return v_id;
end $function$;
