-- 074 (22 Dec 2026, Peter): one cast, two screens. Crisis follows Manage and Manage follows Crisis.
-- 1 a delegate moved in Manage plays the new character at once; one taken out of their seat loses the character and waits
-- 2 no character = no directives ('inactive' / 'waiting'), past characters stay readable (crisis_my_past)
-- 3 a spare, a swap or a placement in Crisis moves the person's EXISTING allocation; nothing is ever allocated from here
-- 4 a character made in Crisis gets a seat in Manage; a rename goes both ways; a deleted character stays deleted
-- 5 a renamed committee renames its cabinet, a chair taken off the dais leaves the crisis, a deleted committee archives a crisis with nothing left
-- 6 a joint directive cannot be edited once sent
-- Loop guards: crisis.from_manage (Manage is writing Crisis), crisis.from_crisis (Crisis is writing Manage).

create table if not exists public.crisis_dismissed_slots (
  slot_id uuid primary key references public.committee_country_slots(id) on delete cascade,
  crisis_id uuid not null references public.crises(id) on delete cascade,
  at timestamptz not null default now());
alter table public.crisis_dismissed_slots enable row level security;
revoke all on public.crisis_dismissed_slots from anon, authenticated;

-- The total shown for a committee follows its seats when seats are added or removed from Crisis.
create or replace function public._crisis_retotal(p_cc uuid) returns void language plpgsql security definer set search_path to 'public' as $f$
begin
  update public.conference_committees cc set total_slots = greatest(1, (select coalesce(sum(s.delegation_size), 0) from public.committee_country_slots s where s.conference_committee_id = p_cc))
   where cc.id = p_cc;
exception when others then raise warning 'crisis retotal failed: %', sqlerrm;
end $f$;

-- The seat of a character in Manage: the one it has, a free one with its name, or a new one.
create or replace function public._crisis_ensure_slot(p_character uuid) returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare ch record; cc uuid; s uuid; code text;
begin
  select * into ch from public.crisis_characters where id = p_character;
  if not found then return null; end if;
  select conference_committee_id into cc from public.crisis_cabinets where id = ch.cabinet_id;
  if cc is null then return null; end if;
  if ch.slot_id is not null and exists (select 1 from public.committee_country_slots where id = ch.slot_id and conference_committee_id = cc) then return ch.slot_id; end if;
  if ch.slot_id is not null then return null; end if;
  select sl.id into s from public.committee_country_slots sl
   where sl.conference_committee_id = cc and lower(btrim(sl.country_name)) = lower(btrim(ch.name))
     and not exists (select 1 from public.crisis_characters x where x.slot_id = sl.id) limit 1;
  if s is null then
    select sl.country_code into code from public.committee_country_slots sl
     where lower(sl.country_name) = lower(btrim(ch.name)) and char_length(sl.country_code) = 2 limit 1;
    code := coalesce(code, btrim(ch.name));
    if exists (select 1 from public.committee_country_slots where conference_committee_id = cc and country_code = code) then code := btrim(ch.name); end if;
    if exists (select 1 from public.committee_country_slots where conference_committee_id = cc and country_code = code) then return null; end if;
    insert into public.committee_country_slots (conference_committee_id, country_code, country_name, logo_url)
    values (cc, code, btrim(ch.name), ch.picture_url) returning id into s;
    perform public._crisis_retotal(cc);
  end if;
  update public.crisis_characters set slot_id = s where id = p_character and slot_id is null;
  delete from public.crisis_dismissed_slots where slot_id = s;
  return s;
end $f$;

create or replace function public._trg_crisis_character_slot() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare sl record; v_code text;
begin
  begin
    if exists (select 1 from public.crises where id = new.crisis_id and (is_demo or archived_at is not null)) then return null; end if;
    if new.slot_id is null then
      if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'spare' or new.cabinet_id is distinct from old.cabinet_id) then
        perform public._crisis_ensure_slot(new.id);
      end if;
    elsif tg_op = 'UPDATE' and btrim(new.name) <> btrim(old.name) then
      select * into sl from public.committee_country_slots where id = new.slot_id;
      if found and lower(btrim(sl.country_name)) = lower(btrim(old.name)) then
        v_code := case when lower(btrim(sl.country_code)) = lower(btrim(old.name))
                        and not exists (select 1 from public.committee_country_slots x where x.conference_committee_id = sl.conference_committee_id and x.country_code = btrim(new.name) and x.id <> sl.id)
                       then btrim(new.name) else sl.country_code end;
        perform set_config('crisis.from_crisis', 'on', true);
        update public.committee_country_slots set country_name = btrim(new.name), country_code = v_code where id = sl.id;
        update public.conference_allocations set country_name = btrim(new.name), country_code = v_code
         where conference_committee_id = sl.conference_committee_id and country_code = sl.country_code;
        perform set_config('crisis.from_crisis', 'off', true);
      end if;
    end if;
  exception when others then
    raise warning 'crisis character seat in Manage failed for %: %', new.id, sqlerrm;
  end;
  return null;
end $f$;
drop trigger if exists crisis_characters_slot on public.crisis_characters;
create trigger crisis_characters_slot after insert or update of name, cabinet_id, status on public.crisis_characters
  for each row execute function public._trg_crisis_character_slot();

-- A deleted character stays deleted: its empty seat in Manage goes too; a seat someone sits in stays and is remembered.
create or replace function public._trg_crisis_character_deleted() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare sl record;
begin
  begin
    if old.slot_id is null or current_setting('crisis.keep_slots', true) = 'on' then return null; end if;
    if not exists (select 1 from public.crises where id = old.crisis_id) then return null; end if;
    select * into sl from public.committee_country_slots where id = old.slot_id;
    if not found then return null; end if;
    if not public.crisis_is_demo(old.crisis_id)
       and not exists (select 1 from public.conference_allocations a where a.conference_committee_id = sl.conference_committee_id and a.country_code = sl.country_code) then
      delete from public.committee_country_slots where id = sl.id;
      perform public._crisis_retotal(sl.conference_committee_id);
    else
      insert into public.crisis_dismissed_slots (slot_id, crisis_id) values (sl.id, old.crisis_id) on conflict (slot_id) do nothing;
    end if;
  exception when others then
    raise warning 'crisis character removal in Manage failed for %: %', old.id, sqlerrm;
  end;
  return null;
end $f$;
drop trigger if exists crisis_characters_slot_gone on public.crisis_characters;
create trigger crisis_characters_slot_gone after delete on public.crisis_characters
  for each row execute function public._trg_crisis_character_deleted();

-- Manage to Crisis: what this person plays is what their allocation says. Called ONLY for people whose allocation just changed
-- (a crisis may have delegates placed by hand who never had one: they are never touched).
create or replace function public._crisis_place_from_allocation(p_crisis uuid, p_user uuid) returns void language plpgsql security definer set search_path to 'public' as $f$
declare m record; a record; chr uuid; nm text;
begin
  select * into m from public.crisis_members where crisis_id = p_crisis and user_id = p_user and role = 'delegate' for update;
  if not found then return; end if;
  select al.country_code, al.country_name, cb.id as cabinet_id into a
    from public.conference_allocations al join public.crisis_cabinets cb on cb.conference_committee_id = al.conference_committee_id
   where cb.crisis_id = p_crisis and al.user_id = p_user limit 1;
  perform set_config('crisis.from_manage', 'on', true);
  if found then
    select ch.id, ch.name into chr, nm from public.crisis_characters ch join public.committee_country_slots sl on sl.id = ch.slot_id
     where ch.cabinet_id = a.cabinet_id and (sl.country_code = a.country_code or sl.country_name = a.country_name)
     order by (sl.country_code = a.country_code) desc limit 1;
    if m.character_id is distinct from chr or m.cabinet_id is distinct from a.cabinet_id then
      update public.crisis_members set character_id = chr, cabinet_id = a.cabinet_id where id = m.id;
      if chr is not null and m.character_id is distinct from chr then
        insert into public.crisis_notifications (crisis_id, member_id, kind, title, body)
        values (p_crisis, m.id, 'status', 'You now play ' || left(nm, 160), case when m.character_id is not null then 'Your earlier directives stay with you.' end);
      end if;
    end if;
  elsif m.character_id is not null or m.cabinet_id is not null then
    update public.crisis_members set character_id = null, cabinet_id = null where id = m.id;
  end if;
  perform set_config('crisis.from_manage', 'off', true);
end $f$;

create or replace function public._trg_crisis_follow_allocation() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare r record;
begin
  if current_setting('crisis.from_crisis', true) = 'on' then return null; end if;
  begin
    if tg_op = 'UPDATE' and (new.user_id, new.conference_committee_id, new.country_code) is not distinct from (old.user_id, old.conference_committee_id, old.country_code) then return null; end if;
    for r in select distinct cb.crisis_id, x.uid
               from (select case when tg_op <> 'INSERT' then old.conference_committee_id end cc, case when tg_op <> 'INSERT' then old.user_id end uid
                     union select case when tg_op <> 'DELETE' then new.conference_committee_id end, case when tg_op <> 'DELETE' then new.user_id end) x
               join public.crisis_cabinets cb on cb.conference_committee_id = x.cc
               join public.crises c on c.id = cb.crisis_id and c.archived_at is null and not c.is_demo
              where x.uid is not null loop
      perform public._crisis_place_from_allocation(r.crisis_id, r.uid);
    end loop;
  exception when others then
    raise warning 'crisis follow allocation failed: %', sqlerrm;
  end;
  return null;
end $f$;
drop trigger if exists zy_crisis_follow_allocation on public.conference_allocations;
create trigger zy_crisis_follow_allocation after insert or delete or update of user_id, conference_committee_id, country_code on public.conference_allocations
  for each row execute function public._trg_crisis_follow_allocation();

-- Crisis to Manage: the person's allocation in this crisis moves to the seat of the character they now play.
create or replace function public._trg_crisis_member_to_manage() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare al record; sl record; v_seat int;
begin
  if new.role <> 'delegate' or new.user_id is null or new.character_id is null or new.character_id is not distinct from old.character_id
     or current_setting('crisis.from_manage', true) = 'on' or current_setting('crisis.swapping', true) = 'on' then return null; end if;
  begin
    if exists (select 1 from public.crises where id = new.crisis_id and (is_demo or archived_at is not null)) then return null; end if;
    select a.* into al from public.conference_allocations a join public.crisis_cabinets cb on cb.conference_committee_id = a.conference_committee_id
     where cb.crisis_id = new.crisis_id and a.user_id = new.user_id limit 1;
    if not found then return null; end if;
    select * into sl from public.committee_country_slots where id = public._crisis_ensure_slot(new.character_id);
    if not found or (sl.conference_committee_id = al.conference_committee_id and sl.country_code = al.country_code) then return null; end if;
    select g into v_seat from generate_series(1, sl.delegation_size) g
     where not exists (select 1 from public.conference_allocations x where x.conference_committee_id = sl.conference_committee_id and x.country_code = sl.country_code and x.seat = g)
     order by g limit 1;
    if v_seat is null then return null; end if;
    perform set_config('crisis.from_crisis', 'on', true);
    update public.conference_allocations set conference_committee_id = sl.conference_committee_id, country_code = sl.country_code, country_name = sl.country_name, seat = v_seat where id = al.id;
    perform set_config('crisis.from_crisis', 'off', true);
  exception when others then
    raise warning 'crisis placement in Manage failed for member %: %', new.id, sqlerrm;
  end;
  return null;
end $f$;
drop trigger if exists crisis_members_to_manage on public.crisis_members;
create trigger crisis_members_to_manage after update of character_id on public.crisis_members
  for each row execute function public._trg_crisis_member_to_manage();

-- Two people exchange seats: B steps aside onto a spare place of its own seat (made for the moment), then two ordinary moves.
create or replace function public._crisis_swap_allocations(p_crisis uuid, p_user_a uuid, p_user_b uuid) returns void language plpgsql security definer set search_path to 'public' as $f$
declare a record; b record; sz int;
begin
  select al.* into a from public.conference_allocations al join public.crisis_cabinets cb on cb.conference_committee_id = al.conference_committee_id where cb.crisis_id = p_crisis and al.user_id = p_user_a limit 1;
  select al.* into b from public.conference_allocations al join public.crisis_cabinets cb on cb.conference_committee_id = al.conference_committee_id where cb.crisis_id = p_crisis and al.user_id = p_user_b limit 1;
  if a.id is null or b.id is null then return; end if;
  if (a.conference_committee_id, a.country_code) = (b.conference_committee_id, b.country_code) then return; end if;
  select delegation_size into sz from public.committee_country_slots where conference_committee_id = b.conference_committee_id and country_code = b.country_code for update;
  if sz is null or sz >= 3 then return; end if;
  perform set_config('crisis.from_crisis', 'on', true);
  update public.committee_country_slots set delegation_size = sz + 1 where conference_committee_id = b.conference_committee_id and country_code = b.country_code;
  update public.conference_allocations set seat = sz + 1 where id = b.id;
  update public.conference_allocations set conference_committee_id = b.conference_committee_id, country_code = b.country_code, country_name = b.country_name, seat = b.seat where id = a.id;
  update public.conference_allocations set conference_committee_id = a.conference_committee_id, country_code = a.country_code, country_name = a.country_name, seat = a.seat where id = b.id;
  update public.committee_country_slots set delegation_size = sz where conference_committee_id = b.conference_committee_id and country_code = b.country_code;
  perform set_config('crisis.from_crisis', 'off', true);
end $f$;

do $do$ declare d text; o text; begin
  d := pg_get_functiondef('public.crisis_swap_delegate_characters(uuid,uuid)'::regprocedure); o := d;
  d := replace(d, '  update public.crisis_members set character_id = b.character_id where id = a.id;
  update public.crisis_members set character_id = a.character_id where id = b.id;', '  perform set_config(''crisis.swapping'', ''on'', true);
  update public.crisis_members set character_id = b.character_id where id = a.id;
  update public.crisis_members set character_id = a.character_id where id = b.id;
  perform set_config(''crisis.swapping'', ''off'', true);
  if a.user_id is not null and b.user_id is not null and not public.crisis_is_demo(a.crisis_id) then
    begin
      perform public._crisis_swap_allocations(a.crisis_id, a.user_id, b.user_id);
    exception when others then raise warning ''crisis swap in Manage failed: %'', sqlerrm;
    end;
  end if;');
  if d = o then raise exception 'swap did not match'; end if; execute d;

  d := pg_get_functiondef('public._crisis_sync_roster_core(uuid)'::regprocedure); o := d;
  d := replace(d, '        if found then continue; end if;
', '        if found then delete from public.crisis_dismissed_slots where slot_id = s.id; continue; end if;
        -- Deleted in Crisis on purpose: it is not made again (074).
        if exists (select 1 from public.crisis_dismissed_slots ds where ds.slot_id = s.id) then continue; end if;
');
  if d = o then raise exception 'core 1 did not match'; end if; o := d;
  d := replace(d, 'and role = ''delegate'' and character_id is null;', 'and role = ''delegate'' and character_id is null
           -- Someone who already played a character here waits for the crisis team (074).
           and not exists (select 1 from public.crisis_character_players pl where pl.member_id = crisis_members.id);');
  if d = o then raise exception 'core 2 did not match'; end if; execute d;

  d := pg_get_functiondef('public.crisis_submit_directive(uuid,jsonb)'::regprocedure); o := d;
  d := replace(d, '  if chst in (''dead''', '  if me.character_id is null or chst is null then return jsonb_build_object(''ok'', false, ''reason'', ''inactive'', ''status'', ''waiting''); end if;
  if chst in (''dead''');
  if d = o then raise exception 'submit did not match'; end if; execute d;

  d := pg_get_functiondef('public.crisis_resend_directive(uuid,jsonb)'::regprocedure); o := d;
  d := replace(d, '  select * into cab from public.crisis_cabinets where id = d.cabinet_id;', '  declare chst text; begin
    select status into chst from public.crisis_characters where id = me.character_id;
    if chst is null then return jsonb_build_object(''ok'', false, ''reason'', ''inactive'', ''status'', ''waiting''); end if;
    if chst in (''dead'',''arrested'',''missing'') then return jsonb_build_object(''ok'', false, ''reason'', ''inactive'', ''status'', chst); end if;
  end;
  select * into cab from public.crisis_cabinets where id = d.cabinet_id;');
  if d = o then raise exception 'resend did not match'; end if; execute d;

  d := pg_get_functiondef('public.crisis_edit_directive(uuid,jsonb)'::regprocedure); o := d;
  d := replace(d, '  if d.kind = ''committee'' and', '  -- Others put their name to a joint directive: its words never change once it is sent (Peter, 22 Dec 2026).
  if d.kind = ''joint'' then return jsonb_build_object(''ok'', false, ''reason'', ''joint''); end if;
  if d.kind = ''committee'' and');
  if d = o then raise exception 'edit did not match'; end if; execute d;

  -- A delegate is told only about their own cabinet and the crisis team.
  d := pg_get_functiondef('public.crisis_people(uuid)'::regprocedure); o := d;
  d := replace(d, 'AS $function$
begin', 'AS $function$
declare me public.crisis_members;
begin'); 
  d := replace(d, '  return coalesce((select', '  me := public.crisis_me(p_crisis);
  return coalesce((select');
  d := replace(d, 'where m.crisis_id = p_crisis)', 'where m.crisis_id = p_crisis
     and (me.id is null or me.role <> ''delegate'' or m.id = me.id or m.cabinet_id = me.cabinet_id
          or m.role in (''director'', ''assistant_director'', ''backroomer'')))');
  if position('me.role <>' in d) = 0 or position('declare me' in d) = 0 then raise exception 'people did not match'; end if; execute d;
end $do$;

-- The characters this person played before, with the private conversation of that time. Their directives are already theirs.
create or replace function public.crisis_my_past(p_crisis uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare me public.crisis_members;
begin
  me := public.crisis_me(p_crisis);
  if me.id is null then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'character_id', ch.id, 'name', ch.name, 'title', ch.title, 'picture_url', ch.picture_url, 'bio', ch.bio, 'status', ch.status,
      'cabinet', cb.name, 'color', cb.color, 'from', p.started_at, 'to', p.ended_at,
      'messages', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'mine', x.author_member_id = me.id, 'from_staff', x.from_staff, 'body', x.body, 'created_at', x.created_at) order by x.created_at)
                    from public.crisis_backroom_messages x where x.character_id = ch.id and x.created_at >= p.started_at and x.created_at <= p.ended_at), '[]'::jsonb)) order by p.ended_at desc)
    from (select character_id, min(started_at) started_at, max(ended_at) ended_at from public.crisis_character_players
           where member_id = me.id and ended_at is not null and character_id is distinct from me.character_id group by 1) p
    join public.crisis_characters ch on ch.id = p.character_id left join public.crisis_cabinets cb on cb.id = ch.cabinet_id), '[]'::jsonb);
end $f$;
revoke all on function public.crisis_my_past(uuid) from public; grant execute on function public.crisis_my_past(uuid) to anon, authenticated;

-- "Old - New" for the conference's own screens: the earlier characters that count (they died, were arrested or missing, or sent directives).
create or replace function public.crisis_allocation_trails(p_conference uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare org boolean := coalesce(public.is_conference_organizer(p_conference), false);
begin
  if auth.uid() is null then return '{}'::jsonb; end if;
  return coalesce((select jsonb_object_agg(user_id, names) from (
    select m.user_id, jsonb_agg(ch.name order by p.ended_at) names
      from public.crises c join public.crisis_members m on m.crisis_id = c.id and m.role = 'delegate' and m.user_id is not null
      join (select member_id, character_id, max(ended_at) ended_at from public.crisis_character_players where ended_at is not null group by 1, 2) p on p.member_id = m.id
      join public.crisis_characters ch on ch.id = p.character_id
     where c.conference_id = p_conference and c.archived_at is null and (org or m.user_id = auth.uid())
       and p.character_id is distinct from m.character_id
       and (ch.status in ('dead','arrested','missing') or exists (select 1 from public.crisis_directives d where d.author_member_id = m.id and d.author_character_id = ch.id))
     group by m.user_id) q), '{}'::jsonb);
end $f$;
revoke all on function public.crisis_allocation_trails(uuid) from public; grant execute on function public.crisis_allocation_trails(uuid) to authenticated;

-- The committee in Manage: a rename renames its cabinet, a chair taken off the dais leaves the crisis, a new one joins it.
create or replace function public._trg_crisis_follow_committee() returns trigger language plpgsql security definer set search_path to 'public' as $f$
declare cab record;
begin
  begin
    select cb.* into cab from public.crisis_cabinets cb join public.crises c on c.id = cb.crisis_id where cb.conference_committee_id = new.id and c.archived_at is null and not c.is_demo;
    if not found then return null; end if;
    if new.name is distinct from old.name or new.abbreviation is distinct from old.abbreviation then
      update public.crisis_cabinets set name = case when lower(btrim(name)) = lower(btrim(old.name)) then left(btrim(new.name), 120) else name end,
             short_name = case when coalesce(lower(btrim(short_name)), '') = coalesce(lower(btrim(old.abbreviation)), '') then nullif(btrim(new.abbreviation), '') else short_name end
       where id = cab.id;
      update public.crises c set name = left(btrim(new.name), 120) where c.id = cab.crisis_id and lower(btrim(c.name)) = lower(btrim(old.name));
    end if;
    if new.chair_user_ids is distinct from old.chair_user_ids then
      delete from public.crisis_members m where m.crisis_id = cab.crisis_id and m.role = 'chair' and m.cabinet_id = cab.id
         and m.user_id = any (coalesce(old.chair_user_ids, '{}')) and not (m.user_id = any (coalesce(new.chair_user_ids, '{}')));
      perform public._crisis_sync_roster_core(cab.crisis_id);
    end if;
  exception when others then raise warning 'crisis follow committee failed: %', sqlerrm;
  end;
  return null;
end $f$;
drop trigger if exists zz_crisis_follow_committee on public.conference_committees;
create trigger zz_crisis_follow_committee after update of name, abbreviation, chair_user_ids on public.conference_committees
  for each row execute function public._trg_crisis_follow_committee();

-- A deleted committee: a crisis with no other committee is put away with everything in it (Restore stays possible).
create or replace function public._trg_crisis_committee_deleted() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  begin
    update public.crises c set archived_at = coalesce(c.archived_at, now())
     where c.id in (select crisis_id from public.crisis_cabinets where conference_committee_id = old.id)
       and not exists (select 1 from public.crisis_cabinets x where x.crisis_id = c.id and x.conference_committee_id is not null and x.conference_committee_id <> old.id);
  exception when others then raise warning 'crisis committee delete failed: %', sqlerrm;
  end;
  return old;
end $f$;
drop trigger if exists zz_crisis_committee_deleted on public.conference_committees;
create trigger zz_crisis_committee_deleted before delete on public.conference_committees
  for each row execute function public._trg_crisis_committee_deleted();

revoke all on function public._crisis_retotal(uuid), public._crisis_ensure_slot(uuid), public._crisis_place_from_allocation(uuid,uuid), public._crisis_swap_allocations(uuid,uuid,uuid) from public, anon, authenticated;

-- Self-test on made-up rows, undone.
do $t$
declare conf uuid := (select conference_id from public.crises where id = 'a752264b-2a6f-4719-b71d-992a2d6423c4');
  us uuid[]; cc1 uuid; cc2 uuid; cr uuid; cb1 uuid; cb2 uuid; u1 uuid; u2 uuid; m1 uuid; m2 uuid; al uuid; a1 uuid; r record; chn text; j jsonb; ch uuid; sp uuid; s1 uuid; tok text := 'selftest-074';
begin
  begin
    select array_agg(id) into us from (select p.id from public.profiles p join auth.users u on u.id = p.id where not exists (select 1 from public.conference_allocations a where a.user_id = p.id and a.conference_id = conf) and not exists (select 1 from public.conference_organizers o where o.user_id = p.id) order by p.id limit 2) q;
    u1 := us[1]; u2 := us[2];
    insert into public.conference_committees (conference_id, name, abbreviation, committee_type, total_slots) values (conf, 'Selftest Cabinet One', 'STO', 'crisis', 2) returning id into cc1;
    insert into public.conference_committees (conference_id, name, abbreviation, committee_type, total_slots) values (conf, 'Selftest Cabinet Two', 'STT', 'crisis', 1) returning id into cc2;
    insert into public.crises (conference_id, slug, name) values (conf, 'selftest-074', 'Selftest Cabinet One') returning id into cr;
    insert into public.crisis_cabinets (crisis_id, conference_committee_id, name, short_name) values (cr, cc1, 'Selftest Cabinet One', 'STO') returning id into cb1;
    insert into public.crisis_cabinets (crisis_id, conference_committee_id, name, short_name) values (cr, cc2, 'Selftest Cabinet Two', 'STT') returning id into cb2;
    insert into public.committee_country_slots (conference_committee_id, country_code, country_name) values (cc1, 'Alpha', 'Alpha'), (cc1, 'Beta', 'Beta'), (cc2, 'Gamma', 'Gamma');
    if (select count(*) from public.crisis_characters where crisis_id = cr) <> 3 then raise exception 'T0 characters'; end if;
    insert into public.conference_allocations (conference_id, conference_committee_id, user_id, country_code, country_name) values (conf, cc1, u1, 'Alpha', 'Alpha') returning id into al;
    insert into public.conference_allocations (conference_id, conference_committee_id, user_id, country_code, country_name) values (conf, cc1, u2, 'Beta', 'Beta') returning id into a1;
    select id into m1 from public.crisis_members where crisis_id = cr and user_id = u1; select id into m2 from public.crisis_members where crisis_id = cr and user_id = u2;
    if (select c.name from public.crisis_members m join public.crisis_characters c on c.id = m.character_id where m.id = m1) is distinct from 'Alpha' then raise exception 'T1 first seat'; end if;
    -- moved in Manage
    update public.conference_allocations set conference_committee_id = cc2, country_code = 'Gamma', country_name = 'Gamma' where id = al;
    select c.name into chn from public.crisis_members m join public.crisis_characters c on c.id = m.character_id where m.id = m1 and m.cabinet_id = cb2;
    if chn is distinct from 'Gamma' then raise exception 'T2 moved: %', chn; end if;
    -- the submit lock, as the person
    insert into public.crisis_view_tokens (token_hash, member_id, expires_at) values (encode(extensions.digest(tok, 'sha256'), 'hex'), m1, now() + interval '5 minutes');
    perform set_config('request.headers', json_build_object('x-crisis-token', tok)::text, true);
    delete from public.conference_allocations where id = al;
    if exists (select 1 from public.crisis_members where id = m1 and (character_id is not null or cabinet_id is not null)) then raise exception 'T3 unallocated'; end if;
    j := public.crisis_submit_directive(cr, '{"title":"x","body":"y"}'); if j->>'status' is distinct from 'waiting' then raise exception 'T4 lock %', j; end if;
    j := public.crisis_my_past(cr); if jsonb_array_length(j) <> 2 then raise exception 'T5 past %', j; end if;
    if jsonb_array_length(public.crisis_people(cr)) <> 1 then raise exception 'T5b people %', public.crisis_people(cr); end if;
    perform set_config('request.headers', '', true);
    -- back, then a swap in Crisis reaches Manage
    insert into public.conference_allocations (conference_id, conference_committee_id, user_id, country_code, country_name) values (conf, cc2, u1, 'Gamma', 'Gamma') returning id into al;
    if (select character_id from public.crisis_members where id = m1) is null then raise exception 'T6 back'; end if;
    insert into public.crisis_members (crisis_id, role, display_name) values (cr, 'director', 'Selftest') returning id into sp;
    insert into public.crisis_view_tokens (token_hash, member_id, expires_at) values (encode(extensions.digest(tok || 'd', 'sha256'), 'hex'), sp, now() + interval '5 minutes');
    perform set_config('request.headers', json_build_object('x-crisis-token', tok || 'd')::text, true);
    j := public.crisis_swap_delegate_characters(m1, m2); if j->>'ok' <> 'true' then raise exception 'T7 swap %', j; end if;
    if (select country_name from public.conference_allocations where id = al) <> 'Beta' or (select country_name from public.conference_allocations where id = a1) <> 'Gamma'
       or (select conference_committee_id from public.conference_allocations where id = a1) <> cc2 then raise exception 'T8 swap in Manage'; end if;
    if (select cabinet_id from public.crisis_members where id = m1) <> cb1 then raise exception 'T8b cabinet'; end if;
    -- a spare: no seat until used, then the allocation moves to it
    insert into public.crisis_characters (crisis_id, cabinet_id, name, status) values (cr, cb1, 'Delta', 'spare') returning id into ch;
    if (select slot_id from public.crisis_characters where id = ch) is not null then raise exception 'T9 spare has a seat'; end if;
    j := public.crisis_give_spare(m1, ch);
    if (select country_name from public.conference_allocations where id = al) <> 'Delta' then raise exception 'T10 spare in Manage'; end if;
    if (select total_slots from public.conference_committees where id = cc1) <> 3 then raise exception 'T10b total'; end if;
    -- made in Crisis, renamed, deleted
    insert into public.crisis_characters (crisis_id, cabinet_id, name) values (cr, cb1, 'Epsilon') returning id, slot_id into ch, s1;
    select slot_id into s1 from public.crisis_characters where id = ch; if s1 is null then raise exception 'T11 no seat'; end if;
    update public.crisis_characters set name = 'Zeta' where id = ch;
    if (select country_name || country_code from public.committee_country_slots where id = s1) <> 'ZetaZeta' then raise exception 'T12 rename'; end if;
    delete from public.crisis_characters where id = ch;
    if exists (select 1 from public.committee_country_slots where id = s1) then raise exception 'T13 seat stays'; end if;
    delete from public.crisis_characters where crisis_id = cr and name = 'Gamma';
    perform public._crisis_sync_roster_core(cr);
    if exists (select 1 from public.crisis_characters where crisis_id = cr and name = 'Gamma') then raise exception 'T14 came back'; end if;
    -- committee rename, chairs, delete
    update public.conference_committees set name = 'Selftest Renamed', chair_user_ids = array[(select user_id from public.platform_admins where user_id not in (select user_id from public.conference_organizers where conference_id = conf) and user_id <> all(array[u1, u2]) limit 1)] where id = cc1;
    if (select name from public.crisis_cabinets where id = cb1) <> 'Selftest Renamed' or (select name from public.crises where id = cr) <> 'Selftest Renamed' then raise exception 'T15 rename'; end if;
    update public.conference_committees set chair_user_ids = '{}' where id = cc1;
    if exists (select 1 from public.crisis_members where crisis_id = cr and role = 'chair') then raise exception 'T16 chair stays'; end if;
    delete from public.conference_committees where id = cc2;
    if (select archived_at from public.crises where id = cr) is not null then raise exception 'T17 archived too early'; end if;
    delete from public.conference_committees where id = cc1;
    if (select archived_at from public.crises where id = cr) is null then raise exception 'T18 not archived'; end if;
    raise exception 'ALL_OK';
  exception when others then if sqlerrm <> 'ALL_OK' then raise; end if;
  end;
end $t$;
