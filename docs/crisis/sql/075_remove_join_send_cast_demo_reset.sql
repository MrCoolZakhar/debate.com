-- 075 (22 Dec 2026, Peter): remove a cabinet, join two crises, send the map draft once, a delegate's cast without
-- colleagues' powers / guides / hidden positions, and the public demo's reset (hourly on 24 Dec, every 2 hours on 25 Dec, then daily).

-- 1. One guard for restores and joins: these flags are set only inside the functions below, never by a browser.
do $do$ declare d text; o text; f text; begin
  d := pg_get_functiondef('public._crisis_refs_same_crisis()'::regprocedure); o := d;
  d := replace(d, E'begin\n  if tg_op = ''UPDATE'' and new.crisis_id', E'begin\n  if current_setting(''crisis.merging'', true) = ''on'' then return new; end if;\n  if tg_op = ''UPDATE'' and new.crisis_id');
  if d = o then raise exception 'refs did not match'; end if; execute d;
  foreach f in array array['_crisis_block_hate', '_crisis_demo_text_guard', '_crisis_demo_room_text_guard'] loop
    d := pg_get_functiondef(('public.' || f || '()')::regprocedure); o := d;
    d := regexp_replace(d, E'\nbegin\n', E'\nbegin\n  if current_setting(''crisis.restoring'', true) = ''on'' then return new; end if;\n');
    if d = o then raise exception '% did not match', f; end if; execute d;
  end loop;
  d := pg_get_functiondef('public._crisis_demo_log()'::regprocedure); o := d;
  d := regexp_replace(d, E'\nbegin\n', E'\nbegin\n  if current_setting(''crisis.restoring'', true) = ''on'' then return null; end if;\n');
  if d = o then raise exception 'log did not match'; end if; execute d;
end $do$;

-- 2. The cast as this viewer may see it.
create or replace function public.crisis_cast(p_crisis uuid) returns jsonb language plpgsql stable security definer set search_path to 'public' as $f$
declare me public.crisis_members; whole boolean; hide boolean; cab uuid;
begin
  me := public.crisis_me(p_crisis);
  whole := public.crisis_is_staff(p_crisis) or public.crisis_chair_sees_all(p_crisis);
  cab := public.crisis_my_cabinet(p_crisis);
  hide := public.crisis_setting_bool(p_crisis, 'hideCabinetLocations', false);
  return coalesce((select jsonb_agg(
      case when whole or me.role = 'chair' or ch.id = me.character_id then to_jsonb(ch)
           else to_jsonb(ch) || jsonb_build_object('powers', null, 'guide_url', null, 'guide_name', null)
                || case when hide then jsonb_build_object('location', null, 'location_lng', null, 'location_lat', null) else '{}'::jsonb end end
      order by ch.sort, ch.name)
    from public.crisis_characters ch where ch.crisis_id = p_crisis and (whole or (cab is not null and ch.cabinet_id = cab))), '[]'::jsonb);
end $f$;
revoke all on function public.crisis_cast(uuid) from public; grant execute on function public.crisis_cast(uuid) to anon, authenticated;

-- 3. The team's unsent map changes leave once.
create or replace function public.crisis_send_map_draft(p_crisis uuid, p_base integer, p_set jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare cur record; res jsonb;
begin
  if not (public.crisis_can(p_crisis, 'map') or public.crisis_can(p_crisis, 'units')) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  select * into cur from public.crisis_map_drafts where crisis_id = p_crisis for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'already_sent'); end if;
  if cur.version <> coalesce(p_base, 0) then
    return jsonb_build_object('ok', false, 'reason', 'newer', 'version', cur.version, 'payload', cur.payload, 'updated_by', cur.updated_by);
  end if;
  res := public.crisis_apply_map_set_v2(p_crisis, p_set);
  delete from public.crisis_map_drafts where crisis_id = p_crisis;
  return res;
end $f$;
revoke all on function public.crisis_send_map_draft(uuid, integer, jsonb) from public; grant execute on function public.crisis_send_map_draft(uuid, integer, jsonb) to anon, authenticated;

-- 4. Remove a cabinet. Its committee, seats and allocations in Manage stay; its delegates wait for a new character.
create or replace function public.crisis_remove_cabinet(p_cabinet uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare cab public.crisis_cabinets; n_ch int; n_p int;
begin
  select * into cab from public.crisis_cabinets where id = p_cabinet for update;
  if not found then raise exception 'crisis_not_found' using errcode = 'P0002'; end if;
  if public.crisis_role(cab.crisis_id) is null or public.crisis_role(cab.crisis_id) not in ('director', 'organiser') then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if public.crisis_is_demo(cab.crisis_id) then return jsonb_build_object('ok', false, 'reason', 'demo'); end if;
  perform 1 from public.crises where id = cab.crisis_id for update;
  if (select count(*) from public.crisis_cabinets where crisis_id = cab.crisis_id) < 2 then return jsonb_build_object('ok', false, 'reason', 'last'); end if;
  if exists (select 1 from public.crisis_map_drafts where crisis_id = cab.crisis_id) then return jsonb_build_object('ok', false, 'reason', 'draft'); end if;
  perform set_config('crisis.batch', 'on', true); perform set_config('crisis.keep_slots', 'on', true);
  delete from public.crisis_members where crisis_id = cab.crisis_id and role = 'chair' and cabinet_id = cab.id;
  update public.crisis_members set character_id = null, cabinet_id = null where crisis_id = cab.crisis_id and cabinet_id = cab.id;
  get diagnostics n_p = row_count;
  delete from public.crisis_characters where cabinet_id = cab.id;
  get diagnostics n_ch = row_count;
  delete from public.crisis_cabinets where id = cab.id;
  perform set_config('crisis.keep_slots', 'off', true); perform set_config('crisis.batch', 'off', true);
  return jsonb_build_object('ok', true, 'characters', n_ch, 'people_kept', n_p);
end $f$;
revoke all on function public.crisis_remove_cabinet(uuid) from public; grant execute on function public.crisis_remove_cabinet(uuid) to anon, authenticated;

-- 5. Join two crises of one conference.
create or replace function public.crisis_merge(p_into uuid, p_from uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare i public.crises; f public.crises; off int; r record; k text; st jsonb; fk record; srt int;
  ranks text[] := array['press','delegate','chair','backroomer','assistant_director','director'];
begin
  if p_into = p_from then return jsonb_build_object('ok', false, 'reason', 'same'); end if;
  perform 1 from public.crises where id in (p_into, p_from) order by id for update;
  select * into i from public.crises where id = p_into; select * into f from public.crises where id = p_from;
  if i.id is null or f.id is null then raise exception 'crisis_not_found' using errcode = 'P0002'; end if;
  if not (coalesce(public.crisis_role(p_into), '') in ('director', 'organiser') and coalesce(public.crisis_role(p_from), '') in ('director', 'organiser')) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if i.conference_id <> f.conference_id then return jsonb_build_object('ok', false, 'reason', 'other_conference'); end if;
  if i.archived_at is not null or f.archived_at is not null then return jsonb_build_object('ok', false, 'reason', 'archived'); end if;
  if i.is_demo or f.is_demo then return jsonb_build_object('ok', false, 'reason', 'demo'); end if;
  if exists (select 1 from public.crisis_map_drafts where crisis_id in (p_into, p_from)) then return jsonb_build_object('ok', false, 'reason', 'draft'); end if;
  perform set_config('crisis.merging', 'on', true); perform set_config('crisis.batch', 'on', true); perform set_config('crisis.from_manage', 'on', true);

  -- Lists in the settings (third parties, zone types, own themes) are joined; every other setting stays as it is here.
  st := i.settings;
  for k in select jsonb_object_keys(f.settings) loop
    if jsonb_typeof(f.settings -> k) = 'array' then
      st := jsonb_set(st, array[k], (select coalesce(jsonb_agg(v order by o), '[]') from (
        select v, min(o) o from (select value v, ordinality o from jsonb_array_elements(case when jsonb_typeof(st -> k) = 'array' then st -> k else '[]' end) with ordinality
          union all select value, 100000 + ordinality from jsonb_array_elements(f.settings -> k) with ordinality) z group by v) y), true);
    end if;
  end loop;
  update public.crises set settings = st, kind = 'joint' where id = p_into;

  select coalesce(max(sort), 0) + 1 into srt from public.crisis_cabinets where crisis_id = p_into;
  update public.crisis_cabinets set crisis_id = p_into, sort = least(sort + srt, 32000) where crisis_id = p_from;
  update public.crisis_characters set crisis_id = p_into where crisis_id = p_from;

  -- Someone in both crises becomes one person: the higher role, and the seat they hold.
  for r in select a.id keep, b.id gone, a.role ar, b.role br, a.cabinet_id ac, a.character_id ah, b.cabinet_id bc, b.character_id bh
             from public.crisis_members a join public.crisis_members b on b.crisis_id = p_from and b.user_id = a.user_id where a.crisis_id = p_into loop
    update public.crisis_members set character_id = null where id = r.gone and character_id is not null;
    for fk in select c.conrelid::regclass t, att.attname col from pg_constraint c join pg_attribute att on att.attrelid = c.conrelid and att.attnum = c.conkey[1]
               where c.contype = 'f' and c.confrelid = 'public.crisis_members'::regclass loop
      execute format('update %s set %I = $1 where %I = $2', fk.t, fk.col, fk.col) using r.keep, r.gone;
    end loop;
    delete from public.crisis_members where id = r.gone;
    if array_position(ranks, r.br) > array_position(ranks, r.ar) then
      update public.crisis_members set role = r.br, cabinet_id = r.bc, character_id = r.bh where id = r.keep;
    elsif r.br = r.ar and r.ah is null and r.ac is null then
      update public.crisis_members set cabinet_id = r.bc, character_id = r.bh where id = r.keep;
    end if;
  end loop;
  update public.crisis_members set crisis_id = p_into where crisis_id = p_from;

  for r in select a.id keep, b.id gone from public.crisis_resource_types b
             join lateral (select x.id from public.crisis_resource_types x where x.crisis_id = p_into and lower(btrim(x.name)) = lower(btrim(b.name)) and x.scope = b.scope
                             and coalesce(lower(btrim(x.unit)), '') = coalesce(lower(btrim(b.unit)), '') order by x.sort limit 1) a on true
            where b.crisis_id = p_from loop
    if exists (select 1 from public.crisis_resources x join public.crisis_resources y on y.type_id = r.gone and coalesce(y.character_id, y.cabinet_id) = coalesce(x.character_id, x.cabinet_id) where x.type_id = r.keep) then continue; end if;
    update public.crisis_resources set type_id = r.keep where type_id = r.gone;
    delete from public.crisis_resource_types where id = r.gone;
  end loop;

  select greatest(i.next_directive_no - 1, coalesce(max(no), 0)) into off from public.crisis_directives where crisis_id = p_into;
  update public.crisis_directives set no = no + off, crisis_id = p_into where crisis_id = p_from;
  update public.crises set next_directive_no = greatest(off + 1, (select coalesce(max(no), 0) + 1 from public.crisis_directives where crisis_id = p_into)) where id = p_into;

  -- A country both crises gave an owner stays as it is here.
  delete from public.crisis_map_regions a using public.crisis_map_regions b
   where a.crisis_id = p_into and b.crisis_id = p_from and b.region_key = a.region_key and a.owner_cabinet_id is null and a.geometry is null;
  delete from public.crisis_map_regions a using public.crisis_map_regions b where a.crisis_id = p_from and b.crisis_id = p_into and b.region_key = a.region_key;
  delete from public.crisis_staff_invites a using public.crisis_staff_invites b
   where a.crisis_id = p_from and b.crisis_id = p_into and a.status = 'pending' and b.status = 'pending' and lower(a.email) = lower(b.email);
  for r in select c.relname from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'crisis_id' and not a.attisdropped
            where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname like 'crisis\_%'
              and c.relname not in ('crisis_activity', 'crisis_gifts', 'crisis_login_failures', 'crisis_map_drafts') loop
    execute format('update public.%I set crisis_id = $1 where crisis_id = $2', r.relname) using p_into, p_from;
  end loop;
  -- Two open "plays" of one character by one person become one.
  delete from public.crisis_character_players a using public.crisis_character_players b
   where a.crisis_id = p_into and a.member_id = b.member_id and a.character_id = b.character_id and a.ended_at is null and b.ended_at is null
     and (a.started_at, a.id) > (b.started_at, b.id);
  update public.crises set archived_at = now() where id = p_from;
  perform set_config('crisis.merging', 'off', true); perform set_config('crisis.batch', 'off', true); perform set_config('crisis.from_manage', 'off', true);
  return jsonb_build_object('ok', true, 'slug', i.slug);
end $f$;
revoke all on function public.crisis_merge(uuid, uuid) from public, anon; grant execute on function public.crisis_merge(uuid, uuid) to authenticated;

-- 5b. Self-test of 1 to 5, all rolled back.
do $t$
declare demo uuid := 'a752264b-2a6f-4719-b71d-992a2d6423c4'; conf uuid; j jsonb; a jsonb; b jsonb; k text; u uuid; u2 uuid; rm uuid;
  c1 uuid; c2 uuid; k1 uuid; k2 uuid; k3 uuid; cc uuid; h1 uuid; h2 uuid; d1 uuid; d2 uuid; m1 uuid; m2 uuid; dl uuid; t1 uuid; t2 uuid; un uuid; org uuid; tok text := 'selftest-075';
begin
  begin
    select conference_id into conf from public.crises where id = demo;
    -- join two crises, then remove a cabinet, as the demo conference's organiser
    select o.user_id into org from public.conference_organizers o where o.conference_id = conf limit 1;
    perform set_config('request.jwt.claims', json_build_object('sub', org, 'role', 'authenticated')::text, true);
    select id into u from public.profiles where id not in (select user_id from public.conference_organizers where conference_id = conf) order by id limit 1;
    insert into public.crises (conference_id, slug, name, settings, next_directive_no) values (conf, 'st-075-a', 'ST A', '{"thirdParties":[{"id":"1"}],"wordLimit":100}', 1) returning id into c1;
    insert into public.crises (conference_id, slug, name, settings, next_directive_no) values (conf, 'st-075-b', 'ST B', '{"thirdParties":[{"id":"2"}],"wordLimit":50}', 1) returning id into c2;
    insert into public.crisis_cabinets (crisis_id, name) values (c1, 'A1') returning id into k1;
    insert into public.crisis_cabinets (crisis_id, name) values (c2, 'B1') returning id into k2;
    insert into public.crisis_characters (crisis_id, cabinet_id, name, powers, guide_url) values (c1, k1, 'Ann', 'secret', 'https://x.y') returning id into h1;
    insert into public.crisis_characters (crisis_id, cabinet_id, name) values (c2, k2, 'Bob') returning id into h2;
    insert into public.crisis_characters (crisis_id, cabinet_id, name) values (c1, k1, 'Amy') returning id into d2;
    insert into public.crisis_members (crisis_id, role, display_name, user_id) values (c1, 'delegate', 'U', u) returning id into m1;
    insert into public.crisis_members (crisis_id, role, display_name, user_id, character_id) values (c2, 'delegate', 'U', u, h2) returning id into m2;
    insert into public.crisis_members (crisis_id, role, display_name, character_id) values (c1, 'delegate', 'Amy P', d2) returning id into dl;
    insert into public.crisis_directives (crisis_id, no, kind, cabinet_id, author_member_id, author_character_id, title, body) values (c1, 1, 'personal', k1, dl, h1, 'one', 'b'), (c2, 1, 'personal', k2, m2, h2, 'two', 'b');
    insert into public.crisis_resource_types (crisis_id, name, scope) values (c1, 'Gold', 'cabinet') returning id into t1;
    insert into public.crisis_resource_types (crisis_id, name, scope) values (c2, 'gold', 'cabinet') returning id into t2;
    insert into public.crisis_resources (crisis_id, type_id, cabinet_id, amount) values (c1, t1, k1, 5), (c2, t2, k2, 7);
    insert into public.crisis_map_regions (crisis_id, region_key, owner_cabinet_id) values (c1, '840', k1), (c2, '840', k2), (c2, '192', k2);
    insert into public.crisis_units (crisis_id, owner_cabinet_id, kind, name, lng, lat, strength) values (c2, k2, 'army', 'U1', 1, 1, 1) returning id into un;
    -- one send
    insert into public.crisis_map_drafts (crisis_id, payload, version) values (c1, '{}', 3);
    j := public.crisis_merge(c1, c2); if j ->> 'reason' is distinct from 'draft' then raise exception 'M0 %', j; end if;
    j := public.crisis_send_map_draft(c1, 2, '{}'); if j ->> 'reason' is distinct from 'newer' then raise exception 'S1 %', j; end if;
    j := public.crisis_send_map_draft(c1, 3, jsonb_build_object('addUnits', jsonb_build_array(jsonb_build_object('name', 'New', 'kind', 'army', 'lng', 1, 'lat', 2)))); if j ->> 'ok' <> 'true' or jsonb_array_length(j -> 'addedUnits') <> 1 then raise exception 'S2 %', j; end if;
    j := public.crisis_send_map_draft(c1, 3, '{}'); if j ->> 'reason' is distinct from 'already_sent' then raise exception 'S3 %', j; end if;
    j := public.crisis_merge(c1, c2); if j ->> 'ok' <> 'true' then raise exception 'M1 %', j; end if;
    if (select string_agg(title || no, ',' order by no) from public.crisis_directives where crisis_id = c1) <> 'one1,two2' then raise exception 'M2 numbers'; end if;
    if (select character_id from public.crisis_members where id = m1) is distinct from h2 or exists (select 1 from public.crisis_members where id = m2) then raise exception 'M3 person'; end if;
    if (select author_member_id from public.crisis_directives where title = 'two' and crisis_id = c1) <> m1 then raise exception 'M3b author'; end if;
    if (select count(*) from public.crisis_resource_types where crisis_id = c1) <> 1 or (select sum(amount) from public.crisis_resources where type_id = t1) <> 12 then raise exception 'M4 resources'; end if;
    if (select owner_cabinet_id from public.crisis_map_regions where crisis_id = c1 and region_key = '840') <> k1 or (select count(*) from public.crisis_map_regions where crisis_id = c1) <> 2 then raise exception 'M5 map'; end if;
    if (select jsonb_array_length(settings -> 'thirdParties') || '/' || (settings ->> 'wordLimit') from public.crises where id = c1) <> '2/100' then raise exception 'M6 settings'; end if;
    if (select archived_at from public.crises where id = c2) is null or exists (select 1 from public.crisis_units where crisis_id = c2) then raise exception 'M7 emptied'; end if;
    -- the cast of a delegate
    perform set_config('request.jwt.claims', '', true);
    insert into public.crisis_view_tokens (token_hash, member_id, expires_at) values (encode(extensions.digest(tok, 'sha256'), 'hex'), dl, now() + interval '5 minutes');
    perform set_config('request.headers', json_build_object('x-crisis-token', tok)::text, true);
    j := public.crisis_cast(c1);
    if jsonb_array_length(j) <> 2 or exists (select 1 from jsonb_array_elements(j) v where v ->> 'powers' is not null or v ->> 'guide_url' is not null) then raise exception 'C1 %', j; end if;
    perform set_config('request.headers', '', true);
    perform set_config('request.jwt.claims', json_build_object('sub', org, 'role', 'authenticated')::text, true);
    j := public.crisis_remove_cabinet(k1); if j ->> 'ok' <> 'true' or (j ->> 'people_kept')::int <> 1 then raise exception 'R1 %', j; end if;
    if not exists (select 1 from public.crisis_members where id = dl and character_id is null) or not exists (select 1 from public.crisis_directives where title = 'one' and crisis_id = c1) then raise exception 'R2 kept'; end if;
    j := public.crisis_remove_cabinet(k2); if j ->> 'reason' is distinct from 'last' then raise exception 'R3 %', j; end if;
    raise exception 'ALL_OK';
  exception when others then if sqlerrm <> 'ALL_OK' then raise; end if;
  end;
end $t$;

-- (applied as a second migration from here: crisis_075b_demo_reset)
-- 6. The public demo's reset: a stored copy, and a restore that touches only what differs from it.
create table if not exists public.crisis_demo_snapshots (name text primary key, crisis_id uuid not null, taken_at timestamptz not null default now(), data jsonb not null);
alter table public.crisis_demo_snapshots enable row level security;
revoke all on public.crisis_demo_snapshots from anon, authenticated;

-- Tables in the order they can be put back, with the condition that picks the demo's rows ($1 crisis, $2 its rooms).
create or replace function public._crisis_demo_tables() returns table (ord int, t text, cond text, skip text[]) language sql immutable as $f$
  values
  (1, 'crises', 'x.id = $1', array['updated_at','archived_at','is_demo','slug','conference_id','created_by','created_at']),
  (2, 'crisis_cabinets', 'x.crisis_id = $1', '{}'::text[]),
  (3, 'crisis_characters', 'x.crisis_id = $1', array['updated_at']),
  (4, 'crisis_members', 'x.crisis_id = $1', array['updated_at','last_seen_at','token_hash','token_hashes','failed_logins','locked_until','crisis_email_at','password_hash','access_code']),
  (5, 'crisis_character_secrets', 'x.crisis_id = $1', array['updated_at']),
  (6, 'crisis_directives', 'x.crisis_id = $1', array['updated_at']),
  (7, 'crisis_directive_coauthors', 'x.directive_id in (select id from public.crisis_directives where crisis_id = $1)', '{}'),
  (8, 'crisis_directive_notes', 'x.crisis_id = $1', '{}'),
  (9, 'crisis_news', 'x.crisis_id = $1', array['updated_at']),
  (10, 'crisis_resource_types', 'x.crisis_id = $1', '{}'),
  (11, 'crisis_resources', 'x.crisis_id = $1', array['updated_at']),
  (12, 'crisis_map_regions', 'x.crisis_id = $1', array['updated_at']),
  (13, 'crisis_shapes', 'x.crisis_id = $1', array['updated_at']),
  (14, 'crisis_units', 'x.crisis_id = $1', array['updated_at']),
  (15, 'crisis_map_drafts', 'x.crisis_id = $1', array['updated_at']),
  (16, 'crisis_messages', 'x.crisis_id = $1', '{}'),
  (17, 'crisis_backroom_messages', 'x.crisis_id = $1', '{}'),
  (18, 'crisis_backroom_message_reads', 'x.crisis_id = $1', array['read_at']),
  (19, 'crisis_meetings', 'x.crisis_id = $1', array['updated_at']),
  (20, 'crisis_meeting_responses', 'x.crisis_id = $1', array['responded_at']),
  (21, 'crisis_staff_invites', 'x.crisis_id = $1', '{}'),
  (22, 'committees', 'x.id = any($2)', array['updated_at','created_at']),
  (23, 'delegates', 'x.committee_id = any($2)', '{}'),
  (24, 'speakers_list', 'x.committee_id = any($2)', '{}'),
  (25, 'current_speaker', 'x.committee_id = any($2)', array['updated_at']),
  (26, 'motions', 'x.committee_id = any($2)', '{}'),
  (27, 'documents', 'x.committee_id = any($2)', array['updated_at']),
  (28, 'messages', 'x.committee_id = any($2)', '{}'),
  (29, 'feedback', 'x.committee_id = any($2)', array['updated_at']),
  (30, 'session_broadcasts', 'x.committee_id = any($2)', '{}'),
  (31, 'crisis_resource_log', 'x.crisis_id = $1', '{}'),
  (32, 'crisis_map_log', 'x.crisis_id = $1', '{}'),
  (33, 'crisis_character_players', 'x.crisis_id = $1', '{}'),
  (34, 'crisis_notifications', 'x.crisis_id = $1', '{}')
$f$;

create or replace function public._crisis_demo_state(p_crisis uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare r record; rooms uuid[]; one jsonb; res jsonb := '{}';
begin
  select coalesce(array_agg(cc.session_id), '{}') into rooms from public.crisis_cabinets cb join public.conference_committees cc on cc.id = cb.conference_committee_id where cb.crisis_id = p_crisis and cc.session_id is not null;
  for r in select * from public._crisis_demo_tables() order by ord loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text), ''[]'') from public.%I x where %s', r.t, r.cond) into one using p_crisis, rooms;
    res := res || jsonb_build_object(r.t, one);
  end loop;
  return res;
end $f$;

create or replace function public.crisis_demo_take_snapshot(p_crisis uuid, p_name text default 'baseline') returns text language plpgsql security definer set search_path to 'public' as $f$
begin
  if not public.crisis_is_demo(p_crisis) then raise exception 'only a demo crisis'; end if;
  insert into public.crisis_demo_snapshots (name, crisis_id, data) values (p_name, p_crisis, public._crisis_demo_state(p_crisis))
  on conflict (name) do update set crisis_id = excluded.crisis_id, data = excluded.data, taken_at = now();
  return p_name;
end $f$;

create or replace function public.crisis_demo_restore(p_name text default 'baseline') returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare s record; r record; rooms uuid[]; pks text[]; cols text[]; sets text; pass int; n int; tot int := 0; keep text; dif text;
begin
  select * into s from public.crisis_demo_snapshots where name = p_name;
  if not found or not public.crisis_is_demo(s.crisis_id) then raise exception 'no demo snapshot %', p_name; end if;
  if not pg_try_advisory_xact_lock(hashtext('crisis_demo_restore')) then return jsonb_build_object('ok', false); end if;
  perform set_config('crisis.restoring', 'on', true); perform set_config('crisis.batch', 'on', true); perform set_config('request.headers', '', true);
  select coalesce(array_agg(cc.session_id), '{}') into rooms from public.crisis_cabinets cb join public.conference_committees cc on cc.id = cb.conference_committee_id where cb.crisis_id = s.crisis_id and cc.session_id is not null;
  for pass in 1..2 loop
    -- What visitors added goes, last table first.
    for r in select * from public._crisis_demo_tables() where t not in ('crises', 'committees') order by ord desc loop
      select array_agg(a.attname::text order by a.attnum) into pks from pg_index ix join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = any(ix.indkey) where ix.indrelid = ('public.' || r.t)::regclass and ix.indisprimary;
      select string_agg(format('s.%I = x.%I', p, p), ' and ') into keep from unnest(pks) p;
      execute format('delete from public.%I x where %s and not exists (select 1 from jsonb_populate_recordset(null::public.%I, $3) s where %s) %s', r.t, r.cond, r.t, keep,
                     case when r.t = 'crisis_members' then 'and x.user_id is null' else '' end) using s.crisis_id, rooms, s.data -> r.t;
      get diagnostics n = row_count; tot := tot + n;
    end loop;
    -- What they changed or removed comes back.
    for r in select * from public._crisis_demo_tables() order by ord loop
      select array_agg(a.attname::text order by a.attnum) into pks from pg_index ix join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = any(ix.indkey) where ix.indrelid = ('public.' || r.t)::regclass and ix.indisprimary;
      select array_agg(a.attname::text order by a.attnum) into cols from pg_attribute a where a.attrelid = ('public.' || r.t)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
      select string_agg(format('s.%I = x.%I', p, p), ' and ') into keep from unnest(pks) p;
      -- Again just before the rows come back: putting a character back makes its room seat anew under another id.
      if r.t not in ('crises', 'committees', 'crisis_members') then
        execute format('delete from public.%I x where %s and not exists (select 1 from jsonb_populate_recordset(null::public.%I, $3) s where %s)', r.t, r.cond, r.t, keep) using s.crisis_id, rooms, s.data -> r.t;
      end if;
      select string_agg(format('%I = s.%I', c, c), ', '), string_agg(format('x.%I is distinct from s.%I', c, c), ' or ') into sets, dif
        from unnest(cols) c where c <> all (pks) and c <> all (r.skip);
      if r.t not in ('crisis_map_log') and sets is not null then
        execute format('update public.%I x set %s from jsonb_populate_recordset(null::public.%I, $1) s where %s and (%s)', r.t, sets, r.t, keep, dif) using s.data -> r.t;
        get diagnostics n = row_count; tot := tot + n;
      end if;
      if r.t not in ('crises', 'committees', 'crisis_map_log') then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) s where not exists (select 1 from public.%I x where %s) on conflict do nothing', r.t,
          (select string_agg(quote_ident(c), ', ') from unnest(cols) c),
          (select string_agg(case when r.t = 'crisis_characters' and c = 'owner_member_id' and pass = 1 then 'case when exists (select 1 from public.crisis_members m where m.id = s.owner_member_id) then s.owner_member_id end' else 's.' || quote_ident(c) end, ', ') from unnest(cols) c),
          r.t, r.t, keep) using s.data -> r.t;
        get diagnostics n = row_count; tot := tot + n;
      end if;
    end loop;
  end loop;
  perform set_config('crisis.restoring', 'off', true); perform set_config('crisis.batch', 'off', true);
  return jsonb_build_object('ok', true, 'rows', tot);
end $f$;

create or replace function public.crisis_demo_reset_tick() returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare h int := extract(hour from now() at time zone 'utc'); d date := (now() at time zone 'utc')::date;
begin
  if d < date '2026-12-24' then return jsonb_build_object('skipped', 'before launch'); end if;
  if d = date '2026-12-25' and h % 2 <> 0 then return jsonb_build_object('skipped', 'every 2 hours'); end if;
  if d > date '2026-12-25' and h <> 4 then return jsonb_build_object('skipped', 'daily'); end if;
  return public.crisis_demo_restore('baseline');
end $f$;
revoke all on function public._crisis_demo_state(uuid), public.crisis_demo_take_snapshot(uuid, text), public.crisis_demo_restore(text), public.crisis_demo_reset_tick(), public._crisis_demo_tables() from public, anon, authenticated;

-- 7. Self-test, all rolled back.
do $t$
declare demo uuid := 'a752264b-2a6f-4719-b71d-992a2d6423c4'; conf uuid; j jsonb; a jsonb; b jsonb; k text; u uuid; u2 uuid; rm uuid;
  c1 uuid; c2 uuid; k1 uuid; k2 uuid; k3 uuid; cc uuid; h1 uuid; h2 uuid; d1 uuid; d2 uuid; m1 uuid; m2 uuid; dl uuid; t1 uuid; t2 uuid; un uuid; org uuid; tok text := 'selftest-075';
begin
  begin
    select conference_id into conf from public.crises where id = demo;
    -- the demo comes back
    perform public.crisis_demo_take_snapshot(demo, 'selftest'); a := (select data from public.crisis_demo_snapshots where name = 'selftest');
    delete from public.crisis_directives where id = (select id from public.crisis_directives where crisis_id = demo and title = 'god kill me');
    update public.crisis_units set lng = lng + 3, name = 'Moved' where crisis_id = demo and kind = 'navy';
    insert into public.crisis_news (crisis_id, title, body, status, published_at) values (demo, 'Selftest', 'x', 'published', now());
    update public.crises set directives_open = false, name = 'Changed' where id = demo;
    update public.crisis_characters set status = 'dead' where crisis_id = demo and name = 'John F. Kennedy';
    delete from public.crisis_characters where crisis_id = demo and name = 'Dean Rusk';
    select session_id into rm from public.conference_committees x join public.crisis_cabinets y on y.conference_committee_id = x.id where y.crisis_id = demo limit 1;
    update public.committees set phase = 'pre-session' where id = rm; delete from public.delegates where committee_id = rm;
    insert into public.messages (committee_id, sender, recipient, content) values (rm, 'Dean Rusk', 'Everyone', 'hello');
    j := public.crisis_demo_restore('selftest'); if j ->> 'ok' <> 'true' then raise exception 'D1 %', j; end if;
    b := public._crisis_demo_state(demo);
    for k in select t from public._crisis_demo_tables() where t <> 'crisis_map_log' loop
      if (select jsonb_agg(v - 'updated_at' - 'last_seen_at' order by (v - 'updated_at' - 'last_seen_at')::text) from jsonb_array_elements(a -> k) v)
         is distinct from (select jsonb_agg(v - 'updated_at' - 'last_seen_at' order by (v - 'updated_at' - 'last_seen_at')::text) from jsonb_array_elements(b -> k) v) then raise exception 'D2 % differs', k; end if;
    end loop;
    j := public.crisis_demo_restore('selftest'); if (j ->> 'rows')::int > 0 then raise exception 'D3 not settled %', j; end if;

    raise exception 'ALL_OK';
  exception when others then if sqlerrm <> 'ALL_OK' then raise; end if;
  end;
end $t$;

-- 8. The copy the demo goes back to, and the clock. (The ExComm room's speaker clock had been running since November.)
update public.current_speaker set started_at = null, time_remaining = coalesce(time_granted, time_remaining) where started_at < now() - interval '1 day'
  and committee_id in (select cc.session_id from public.conference_committees cc join public.crisis_cabinets cb on cb.conference_committee_id = cc.id where cb.crisis_id = 'a752264b-2a6f-4719-b71d-992a2d6423c4');
select public.crisis_demo_take_snapshot('a752264b-2a6f-4719-b71d-992a2d6423c4', 'baseline');
select cron.schedule('crisis-demo-reset', '3 * * * *', 'select public.crisis_demo_reset_tick()');
