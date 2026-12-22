-- 071: access, secrecy and roster fixes from the pre-launch audit (22 Dec 2026). Applied as migration crisis_071_access_leaks_and_roster_fixes.
-- 1.  Column grants: a director (also a visitor trying the shared demo as one) could point a cabinet at any conference's committee
--     and read that room's chair password. The client only ever writes the columns granted here.
-- 2.  Triggers: a cabinet's committee is in the crisis' own conference; a character's or person's cabinet and character are in their own crisis.
-- 3.  crisis_cabinets_spotting is internal (it told anyone where every unit stands).
-- 4.  History: a delegate gets only the side of a unit or area change their cabinet could see (crisis_map_log.seen_before / seen_after).
-- 5.  crisis_world: positions of other cabinets' characters when "Others' characters on the map" is on.
-- 6.  Map draft: a screen that is behind can no longer bring back a draft that was already sent; a deleted unit or character no longer blocks Send.
-- 7.  Meeting clock: only on an approved meeting; a chair only for a meeting with someone of their cabinet.
-- 8.  Roster: an organiser on the dais keeps the director's rights; a character made in Crisis is linked to the same-named role added in Manage;
--     renaming a role in Manage renames the character; adding a cabinet and a person is checked.
-- 9.  Code login: at most 100 wrong tries per crisis in 10 minutes. 10. News: one lock per crisis for numbers, a deleted cabinet's news goes back
--     to draft, an archived crisis leaves the Press Desk. 11. Old crisis_send_message closed. 12. Staff-only notes come from crisis_staff_notes.

-- 1
revoke insert, update, delete, truncate on public.crises from anon, authenticated;
grant update (name, scenario_at, directives_open, directives_paused_note) on public.crises to anon, authenticated;
revoke insert, update, delete, truncate on public.crisis_cabinets from anon, authenticated;
grant update (name, short_name, color, sort, logo_url, directives_open, directives_paused_note) on public.crisis_cabinets to anon, authenticated;
revoke insert, update, truncate on public.crisis_members from anon, authenticated;
grant update (role, cabinet_id, character_id, display_name) on public.crisis_members to anon, authenticated;

-- 2
create or replace function public._crisis_cabinet_same_conference() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.conference_committee_id is not null and not exists (
       select 1 from public.conference_committees cc join public.crises c on c.conference_id = cc.conference_id
        where cc.id = new.conference_committee_id and c.id = new.crisis_id) then
    raise exception 'crisis_not_found' using errcode = 'P0002';
  end if;
  return new;
end $f$;
drop trigger if exists aa_crisis_cabinet_same_conference on public.crisis_cabinets;
create trigger aa_crisis_cabinet_same_conference before insert or update of conference_committee_id, crisis_id on public.crisis_cabinets
  for each row execute function public._crisis_cabinet_same_conference();

create or replace function public._crisis_refs_same_crisis() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if tg_op = 'UPDATE' and new.crisis_id is distinct from old.crisis_id then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if new.cabinet_id is not null and not exists (select 1 from public.crisis_cabinets where id = new.cabinet_id and crisis_id = new.crisis_id) then
    raise exception 'crisis_not_found' using errcode = 'P0002';
  end if;
  if tg_table_name = 'crisis_members' then
    if new.character_id is not null and not exists (select 1 from public.crisis_characters where id = new.character_id and crisis_id = new.crisis_id) then
      raise exception 'crisis_not_found' using errcode = 'P0002';
    end if;
  end if;
  return new;
end $f$;
drop trigger if exists aa_crisis_refs_same_crisis on public.crisis_members;
create trigger aa_crisis_refs_same_crisis before insert or update of crisis_id, cabinet_id, character_id on public.crisis_members
  for each row execute function public._crisis_refs_same_crisis();
drop trigger if exists aa_crisis_refs_same_crisis on public.crisis_characters;
create trigger aa_crisis_refs_same_crisis before insert or update of crisis_id, cabinet_id on public.crisis_characters
  for each row execute function public._crisis_refs_same_crisis();

-- 3
revoke execute on function public.crisis_cabinets_spotting(uuid, double precision, double precision, uuid) from public, anon, authenticated;

-- 4
alter table public.crisis_map_log add column if not exists seen_before uuid[], add column if not exists seen_after uuid[];
create or replace function public._crisis_side_seen(j jsonb, cab uuid) returns boolean language sql immutable as $f$
  select j is not null and cab is not null
     and (coalesce((j ->> 'public')::boolean, false) or j ->> 'owner_cabinet_id' = cab::text or coalesce(j -> 'revealed_to', '[]'::jsonb) ? cab::text)
$f$;
do $mig$
declare s text; b text;
begin
  s := pg_get_functiondef('public.crisis_map_logger'::regproc); b := s;
  s := replace(s, $a$insert into public.crisis_map_log(crisis_id, member_id, action, payload, before, cabinets)
  values (cid, mid, tg_table_name || ':' || lower(tg_op), coalesce(n, o), o, cabs);$a$,
$b$insert into public.crisis_map_log(crisis_id, member_id, action, payload, before, cabinets, seen_before, seen_after)
  values (cid, mid, tg_table_name || ':' || lower(tg_op), coalesce(n, o), o, cabs,
    case when tg_table_name = 'crisis_units' and o is not null and coalesce(o->>'kind','') <> 'spy'
         then public.crisis_cabinets_spotting(cid, (o->>'lng')::float8, (o->>'lat')::float8, (o->>'owner_cabinet_id')::uuid) end,
    case when tg_table_name = 'crisis_units' and n is not null and coalesce(n->>'kind','') <> 'spy'
         then public.crisis_cabinets_spotting(cid, (n->>'lng')::float8, (n->>'lat')::float8, (n->>'owner_cabinet_id')::uuid) end);$b$);
  if s = b then raise exception '071 logger did not match'; end if;
  execute s;
end $mig$;

create or replace function public.crisis_history(p_crisis uuid, p_ref text default null, p_until timestamptz default null, p_limit integer default 200)
 returns table(id bigint, action text, before jsonb, after jsonb, by_name text, created_at timestamptz)
 language plpgsql stable security definer set search_path to 'public' as $f$
declare me public.crisis_members; staff boolean; mycab uuid;
begin
  me := public.crisis_me(p_crisis);
  if me.id is null then return; end if;
  staff := public.crisis_is_staff(p_crisis);
  mycab := me.cabinet_id;
  -- For units and drawn areas a delegate gets only the side of the change their cabinet could see: a unit that moves out of sight
  -- reads as gone, one that moves into sight as new, and the hidden position is never sent.
  return query
  select l.id,
         case when staff or not x.sided or (x.old_ok and x.new_ok) or l.before is null or l.action like '%:delete' then l.action
              when x.old_ok then split_part(l.action, ':', 1) || ':delete'
              else split_part(l.action, ':', 1) || ':insert' end,
         case when staff then l.before when x.sided and not x.old_ok then null else public.crisis_history_safe(l.before) end,
         case when staff then l.payload when x.sided and not x.new_ok then public.crisis_history_safe(l.before) else public.crisis_history_safe(l.payload) end,
         case when staff then (select m.display_name from public.crisis_members m where m.id = l.member_id) end,
         l.created_at
    from public.crisis_map_log l
    cross join lateral (select (l.action like 'crisis_units:%' or l.action like 'crisis_shapes:%') as sided,
        l.before is not null and (coalesce(public._crisis_side_seen(l.before, mycab), false) or coalesce(mycab = any(l.seen_before), false)
          or (l.action like 'crisis_shapes:%' and coalesce((l.before->>'public')::boolean, false))) as old_ok,
        l.action not like '%:delete' and (coalesce(public._crisis_side_seen(l.payload, mycab), false) or coalesce(mycab = any(l.seen_after), false)
          or (l.action like 'crisis_shapes:%' and coalesce((l.payload->>'public')::boolean, false))) as new_ok) x
   where l.crisis_id = p_crisis
     and (staff or ((l.cabinets is null or (mycab is not null and mycab = any(l.cabinets))) and (not x.sided or x.old_ok or x.new_ok)))
     and (p_ref is null or l.payload->>'id' = p_ref or l.payload->>'region_key' = p_ref)
     and (p_until is null or l.created_at <= p_until + interval '2 seconds')
   order by l.id desc
   limit least(greatest(coalesce(p_limit, 200), 1), 3000);
end $f$;

do $mig$
declare s text; b text;
begin
  -- 5
  s := pg_get_functiondef('public.crisis_world'::regproc); b := s;
  s := replace(s, 'declare vis text; mine uuid; staff boolean;', 'declare vis text; mine uuid; staff boolean; seemap boolean;');
  s := replace(s, $a$select coalesce(settings ->> 'otherCabinets', 'hidden') into vis from$a$,
    $b$select coalesce(settings ->> 'otherCabinets', 'hidden'), coalesce((settings ->> 'delegatesSeeOtherCharacters')::boolean, false) into vis, seemap from$b$);
  s := replace(s, $a$'picture_url', case when staff or ch.cabinet_id = mine or vis <> 'hidden' then ch.picture_url end)$a$,
    $b$'picture_url', case when staff or ch.cabinet_id = mine or vis <> 'hidden' or seemap then ch.picture_url end,
      'location_lng', case when staff or ch.cabinet_id = mine or seemap then ch.location_lng end,
      'location_lat', case when staff or ch.cabinet_id = mine or seemap then ch.location_lat end)$b$);
  s := replace(s, $a$and (staff or ch.cabinet_id = mine or vis <> 'hidden'))$a$,
    $b$and (staff or ch.cabinet_id = mine or vis <> 'hidden' or (seemap and ch.location_lat is not null)))$b$);
  if (length(s) - length(replace(s, 'seemap', ''))) / 6 <> 6 then raise exception '071 world did not match'; end if;
  execute s;

  -- 6
  s := pg_get_functiondef('public.crisis_save_map_draft'::regproc); b := s;
  s := replace(s, $a$  insert into public.crisis_map_drafts(crisis_id, payload, updated_by, updated_at, version) values (p_crisis, p_payload, me.id, now(), 1);
$a$, $b$  -- No draft any more, but this screen was working on one: it was sent or cleared meanwhile. It re-reads and keeps only its own change.
  if coalesce(p_base, 0) <> 0 then
    return jsonb_build_object('ok', false, 'reason', 'newer', 'version', 0, 'payload', null, 'updated_by', null);
  end if;
  insert into public.crisis_map_drafts(crisis_id, payload, updated_by, updated_at, version) values (p_crisis, p_payload, me.id, now(), 1)
    on conflict (crisis_id) do nothing;
  if not found then
    select * into cur from public.crisis_map_drafts where crisis_id = p_crisis;
    return jsonb_build_object('ok', false, 'reason', 'newer', 'version', cur.version, 'payload', cur.payload, 'updated_by', cur.updated_by);
  end if;
$b$);
  if s = b then raise exception '071 draft did not match'; end if;
  execute s;
  s := pg_get_functiondef('public.crisis_apply_map_set_v2'::regproc); b := s;
  s := replace(s, $a$if n = 0 then raise exception 'crisis_not_found' using errcode = 'P0002'; end if;$a$, 'if n = 0 then continue; end if;');
  if s = b then raise exception '071 apply did not match'; end if;
  execute s;

  -- 7
  s := pg_get_functiondef('public.crisis_meeting_clock'::regproc); b := s;
  s := replace(s, $a$  if p_action = 'start' then
$a$, $b$  if not public.crisis_is_staff(m.crisis_id) and not public.crisis_chair_sees_all(m.crisis_id) and not exists (
       select 1 from public.crisis_characters ch where ch.id = any(m.character_ids) and ch.cabinet_id = public.crisis_my_cabinet(m.crisis_id)) then
    raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if p_action in ('start', 'stop', 'reset') and m.status <> 'approved' then
    raise exception 'crisis_meeting_decided' using errcode = '22023'; end if;
  if p_action = 'start' and m.started_at is not null and m.ended_at is null then return true; end if;
  if p_action = 'start' then
$b$);
  if s = b then raise exception '071 clock did not match'; end if;
  execute s;

  -- 8
  s := pg_get_functiondef('public._crisis_sync_roster_core'::regproc); b := s;
  s := replace(s, $a$      if not exists (select 1 from public.crisis_characters where slot_id = s.id) then
$a$, $b$      if not exists (select 1 from public.crisis_characters where slot_id = s.id) then
        -- A character made in Crisis first: the role added in Manage under the same name is that character, not a second one.
        update public.crisis_characters set slot_id = s.id
         where id = (select ch.id from public.crisis_characters ch
                      where ch.crisis_id = p_crisis and ch.cabinet_id = cab.id and ch.slot_id is null
                        and lower(btrim(ch.name)) = lower(btrim(coalesce(nullif(btrim(s.country_name), ''), s.country_code)))
                      order by ch.created_at limit 1);
        if found then continue; end if;
$b$);
  if s = b then raise exception '071 core a did not match'; end if; b := s;
  s := replace(s, $a$     where cc.id = cab.conference_committee_id
       and not exists ($a$, $b$     where cc.id = cab.conference_committee_id
       and not exists (select 1 from public.conference_organizers o where o.user_id = u.id and o.conference_id = cc.conference_id)
       and not exists ($b$);
  if s = b then raise exception '071 core b did not match'; end if;
  execute s;

  s := pg_get_functiondef('public._crisis_link_accepted_chair'::regproc); b := s;
  s := replace(s, $a$      v_mid := null;
$a$, $b$      if exists (select 1 from public.crises c join public.conference_organizers o on o.conference_id = c.conference_id
                  where c.id = cab.crisis_id and o.user_id = new.invited_user_id) then continue; end if;
      v_mid := null;
$b$);
  if s = b then raise exception '071 link did not match'; end if;
  execute s;

  s := pg_get_functiondef('public.crisis_add_member'::regproc); b := s;
  s := replace(s, $a$    if mid is not null then
$a$, $b$    if p_role not in ('director','assistant_director') and (
         exists (select 1 from public.crisis_members where id = mid and role in ('director','assistant_director'))
         or (mid is null and uid = auth.uid())) then
      raise exception 'crisis_already_director' using errcode = '22023';
    end if;
    if mid is not null then
$b$);
  if s = b then raise exception '071 add member did not match'; end if;
  execute s;

  s := pg_get_functiondef('public.crisis_add_cabinet'::regproc); b := s;
  s := replace(s, $a$  insert into public.crisis_cabinets($a$, $b$  if cc.committee_type is distinct from 'crisis' then raise exception 'crisis_not_a_crisis_committee' using errcode = '22023'; end if;
  if exists (select 1 from public.crisis_cabinets where conference_committee_id = cc.id) then raise exception 'crisis_committee_taken' using errcode = '22023'; end if;
  insert into public.crisis_cabinets($b$);
  if s = b then raise exception '071 add cabinet did not match'; end if;
  execute s;

  s := pg_get_functiondef('public.crisis_enable'::regproc); b := s;
  s := replace(s, $a$if v_name ~* '$a$, $b$if (v_name ~* 'lorem|asdf|qwert' or array_length(regexp_split_to_array(btrim(v_name), '\s+'), 1) <= 2) and v_name ~* '$b$);
  if s = b then raise exception '071 enable did not match'; end if;
  execute s;

  -- 9
  s := pg_get_functiondef('public.crisis_code_login'::regproc); b := s;
  s := replace(s, $a$    select cm.*, cr.slug as crisis_slug, f.slug as conference_slug into m
      from public.crisis_members cm join public.crises cr on cr.id = cm.crisis_id join public.conferences f on f.id = cr.conference_id
     where cm.crisis_id = cid$a$, $b$    if (select count(*) from public.crisis_login_failures where crisis_id = cid and at > now() - interval '10 minutes') >= 100 then
      return jsonb_build_object('ok', false, 'reason', 'locked', 'wait_seconds', 600);
    end if;
    select cm.*, cr.slug as crisis_slug, f.slug as conference_slug into m
      from public.crisis_members cm join public.crises cr on cr.id = cm.crisis_id join public.conferences f on f.id = cr.conference_id
     where cm.crisis_id = cid$b$);
  if s = b then raise exception '071 login did not match'; end if;
  execute s;

  -- 10
  s := pg_get_functiondef('public.crisis_publish_news'::regproc); b := s;
  s := replace(s, $a$  me := public.crisis_me(n.crisis_id);
$a$, $b$  perform pg_advisory_xact_lock(hashtext('crisis_news:' || n.crisis_id::text));
  me := public.crisis_me(n.crisis_id);
$b$);
  if s = b then raise exception '071 news did not match'; end if;
  execute s;
  s := pg_get_functiondef('public.press_crisis_updates'::regproc); b := s;
  s := replace(s, $a$where c.conference_id = p_conference
$a$, $b$where c.conference_id = p_conference
           and c.archived_at is null
$b$);
  if s = b then raise exception '071 press did not match'; end if;
  execute s;
end $mig$;

create or replace function public._trg_crisis_slot_renamed() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.country_name is distinct from old.country_name and nullif(btrim(new.country_name), '') is not null then
    begin
      update public.crisis_characters set name = btrim(new.country_name)
       where slot_id = new.id and lower(btrim(name)) = lower(btrim(old.country_name));
    exception when others then null;  -- the organiser's save never fails because of the crisis
    end;
  end if;
  return null;
end $f$;
drop trigger if exists zz_crisis_slot_renamed on public.committee_country_slots;
create trigger zz_crisis_slot_renamed after update of country_name on public.committee_country_slots
  for each row execute function public._trg_crisis_slot_renamed();

create or replace function public._crisis_cabinet_news_private() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  update public.crisis_news set status = 'draft', published_at = null where audience_cabinet_id = old.id and status = 'published';
  return old;
end $f$;
drop trigger if exists crisis_cabinet_news_private on public.crisis_cabinets;
create trigger crisis_cabinet_news_private before delete on public.crisis_cabinets
  for each row execute function public._crisis_cabinet_news_private();

-- 11
revoke execute on function public.crisis_send_message(uuid, uuid, text) from public, anon, authenticated;

-- 12
create or replace function public.crisis_staff_notes(p_crisis uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
begin
  if not public.crisis_is_staff(p_crisis) then return jsonb_build_object('units', '{}'::jsonb, 'meetings', '{}'::jsonb); end if;
  return jsonb_build_object(
    'units', coalesce((select jsonb_object_agg(id, note) from public.crisis_units where crisis_id = p_crisis and nullif(btrim(note), '') is not null), '{}'::jsonb),
    'meetings', coalesce((select jsonb_object_agg(id, outcome_note) from public.crisis_meetings where crisis_id = p_crisis and nullif(btrim(outcome_note), '') is not null), '{}'::jsonb));
end $f$;
revoke execute on function public.crisis_staff_notes(uuid) from public;
grant execute on function public.crisis_staff_notes(uuid) to anon, authenticated;

select cron.schedule('crisis-meetings-forward', '* * * * *', 'select public.crisis_meetings_forward_due()');
