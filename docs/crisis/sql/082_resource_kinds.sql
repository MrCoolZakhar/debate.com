-- APPLIED 22 Dec 2026 as crisis_resource_kinds, after a rolled-back run as director, delegate and chair.
-- 082 Resource kinds (Peter, 22 Dec 2026): shared totals (one fixed amount split between the cabinets, shown as a pie) and numbers
-- the map sets by itself (land held, unit strength by kind). His choices: the backroom picks who loses, delegates see the full pie,
-- the map counts land and units.
-- kind: 'count'  = what every resource was until now, each holder has its own amount.
--       'shared' = `total` is split between the cabinets; the slices never add up to more; what is left belongs to nobody.
--       'land'   = km2 each cabinet holds on the map (countries it holds, with edited borders, plus its public drawn areas).
--       'units'  = the strength of a cabinet's units of `unit_kinds` on the map.
-- Nobody can type a 'land' or 'units' number: a guard on the table refuses it. The map triggers run once, at the end of the
-- transaction, leave at once in a crisis without these kinds, and can never stop a map change (every error becomes a warning).

alter table public.crisis_resource_types
  add column kind text not null default 'count',
  add column total numeric,
  add column unit_kinds text[],
  add constraint crisis_resource_types_kind_check check (
    (kind = 'count' and total is null and unit_kinds is null)
    or (kind = 'shared' and scope = 'cabinet' and total is not null and total > 0 and unit_kinds is null)
    or (kind = 'land' and scope = 'cabinet' and total is null and unit_kinds is null)
    or (kind = 'units' and scope = 'cabinet' and total is null and unit_kinds is not null and cardinality(unit_kinds) between 1 and 8
        and unit_kinds <@ array['army','navy','air','missile','base','spy','sub','custom']));
create index if not exists crisis_resource_types_crisis_idx on public.crisis_resource_types (crisis_id);

-- The demo's stored copies must know every NOT NULL column, or the hourly reset fails (found in the test).
update public.crisis_demo_snapshots s set data = jsonb_set(s.data, '{crisis_resource_types}', (select coalesce(jsonb_agg('{"kind":"count"}'::jsonb || e), '[]') from jsonb_array_elements(s.data -> 'crisis_resource_types') e)) where jsonb_typeof(s.data -> 'crisis_resource_types') = 'array';

-- The size of every country on every base map, filled from public/crisis/land-areas.json (see the end of this file).
create table public.crisis_land_areas (map_file text not null, region_key text not null, km2 double precision not null, primary key (map_file, region_key));
alter table public.crisis_land_areas enable row level security;

-- ── Sizes on a round earth ──
create function public._crisis_ring_km2(p jsonb) returns double precision language sql immutable set search_path to 'public' as $$
  select coalesce(abs(sum(radians(case when d > 180 then d - 360 when d < -180 then d + 360 else d end) * (2 + sin(radians(y0)) + sin(radians(y1))))) * 6371.0088 ^ 2 / 2, 0)
    from (select y y0, lead(y) over (order by o) y1, lead(x) over (order by o) - x d
            from (select (e ->> 0)::double precision x, (e ->> 1)::double precision y, o from jsonb_array_elements(p) with ordinality t(e, o)) q) z
   where d is not null
$$;
create function public._crisis_geometry_km2(g jsonb) returns double precision language sql immutable set search_path to 'public' as $$
  select coalesce(sum(case when r.o = 1 then 1 else -1 end * public._crisis_ring_km2(r.ring)), 0)
    from jsonb_array_elements(case g ->> 'type' when 'Polygon' then jsonb_build_array(g -> 'coordinates') when 'MultiPolygon' then g -> 'coordinates' else '[]'::jsonb end) poly(p)
   cross join lateral jsonb_array_elements(poly.p) with ordinality r(ring, o)
$$;

-- True for the kinds everyone in the crisis sees in full (the pies).
create function public._crisis_type_open(p_type uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.crisis_resource_types where id = p_type and kind in ('shared', 'land'))
$$;

-- ── What the map says ──
create function public._crisis_track(p_crisis uuid) returns void language plpgsql security definer set search_path to 'public' as $$
declare t record; c record; r record; f text; land jsonb; v numeric; me uuid;
begin
  if not exists (select 1 from public.crisis_resource_types where crisis_id = p_crisis and kind <> 'count') then return; end if;
  perform pg_advisory_xact_lock(hashtext('crisis_track'), hashtext(p_crisis::text));
  perform set_config('crisis.tracking', 'on', true);
  me := (public.crisis_me(p_crisis)).id;
  if exists (select 1 from public.crisis_resource_types where crisis_id = p_crisis and kind = 'land') then
    select case when settings -> 'baseMap' ->> 'kind' = 'year' then settings -> 'baseMap' ->> 'file' end into f from public.crises where id = p_crisis;
    f := coalesce(f, '/crisis/world-countries-50m.json');
    select jsonb_object_agg(o, km2) into land from (
      select o, sum(km2) km2 from (
        select g.owner_cabinet_id o, case when g.geometry is not null then public._crisis_geometry_km2(g.geometry) else a.km2 end km2
          from public.crisis_map_regions g left join public.crisis_land_areas a on a.map_file = f and a.region_key = g.region_key
         where g.crisis_id = p_crisis and g.owner_cabinet_id is not null
        union all
        select s.owner_cabinet_id, public._crisis_geometry_km2(s.geometry) from public.crisis_shapes s
         where s.crisis_id = p_crisis and s.kind = 'area' and s.public and s.owner_cabinet_id is not null) x group by o) y;
  end if;
  for t in select * from public.crisis_resource_types where crisis_id = p_crisis and kind <> 'count' order by sort, id loop
    for c in select id from public.crisis_cabinets where crisis_id = p_crisis order by sort, id loop
      if t.kind = 'land' then v := round(coalesce((land ->> c.id::text)::numeric, 0));
      elsif t.kind = 'units' then
        select coalesce(sum(strength), 0) into v from public.crisis_units where crisis_id = p_crisis and owner_cabinet_id = c.id and kind = any (t.unit_kinds);
      else v := 0; end if;
      select * into r from public.crisis_resources where type_id = t.id and cabinet_id = c.id;
      if not found then
        insert into public.crisis_resources (crisis_id, type_id, cabinet_id, amount) values (p_crisis, t.id, c.id, v);
      elsif t.kind <> 'shared' and r.amount <> v then
        update public.crisis_resources set amount = v, updated_at = now() where id = r.id;
        insert into public.crisis_resource_log (crisis_id, resource_id, delta, amount_after, reason, member_id)
        values (p_crisis, r.id, v - r.amount, v, 'From the map', me);
      end if;
    end loop;
  end loop;
  perform set_config('crisis.tracking', 'off', true);
end $$;

create function public._crisis_track_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare cid uuid; k text;
begin
  begin
    if current_setting('crisis.restoring', true) = 'on' then return null; end if;
    if tg_table_name = 'crises' then cid := new.id;
    elsif tg_op = 'DELETE' then cid := old.crisis_id; else cid := new.crisis_id; end if;
    k := 'crisis.trk_' || md5(cid::text);
    if current_setting(k, true) = '1' then return null; end if;
    perform set_config(k, '1', true);
    perform public._crisis_track(cid);
  exception when others then
    raise warning 'crisis map tracking failed: %', sqlerrm;
  end;
  return null;
end $$;

create constraint trigger crisis_units_track after insert or delete or update of strength, kind, owner_cabinet_id, crisis_id on public.crisis_units deferrable initially deferred for each row execute function public._crisis_track_trg();
create constraint trigger crisis_regions_track after insert or delete or update of owner_cabinet_id, geometry, crisis_id on public.crisis_map_regions deferrable initially deferred for each row execute function public._crisis_track_trg();
create constraint trigger crisis_shapes_track after insert or delete or update of owner_cabinet_id, geometry, kind, public, crisis_id on public.crisis_shapes deferrable initially deferred for each row execute function public._crisis_track_trg();
create constraint trigger crisis_cabinets_track after insert on public.crisis_cabinets deferrable initially deferred for each row execute function public._crisis_track_trg();
create constraint trigger crisis_types_track after insert on public.crisis_resource_types deferrable initially deferred for each row when (new.kind <> 'count') execute function public._crisis_track_trg();
create constraint trigger crises_track after update on public.crises deferrable initially deferred for each row
  when (old.settings -> 'baseMap' is distinct from new.settings -> 'baseMap') execute function public._crisis_track_trg();

-- ── The guard: a map number is never typed, and slices never add up to more than the total ──
create function public._crisis_resource_guard() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare t record;
begin
  if current_setting('crisis.restoring', true) = 'on' or current_setting('crisis.merging', true) = 'on' then return null; end if;
  select * into t from public.crisis_resource_types where id = new.type_id;
  if not found or t.kind = 'count' then return null; end if;
  if t.kind in ('land', 'units') then
    if current_setting('crisis.tracking', true) is distinct from 'on' then raise exception 'crisis_from_the_map' using errcode = '42501'; end if;
    return null;
  end if;
  perform 1 from public.crisis_resource_types where id = t.id for no key update;
  if new.cabinet_id is null or new.amount < 0 then raise exception 'crisis_share_short' using errcode = '23514'; end if;
  if (select sum(amount) from public.crisis_resources where type_id = t.id) > t.total then raise exception 'crisis_share_total' using errcode = '23514'; end if;
  return null;
end $$;
create trigger crisis_resources_guard after insert or update of amount, type_id on public.crisis_resources for each row execute function public._crisis_resource_guard();

-- ── Make one, and move a slice ──
create function public.crisis_add_special_resource(p_crisis uuid, p_name text, p_unit text, p_kind text, p_total numeric default null, p_unit_kinds text[] default null, p_start jsonb default '{}')
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare tid uuid;
begin
  if not public.crisis_can(p_crisis, 'resources') then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  insert into public.crisis_resource_types (crisis_id, name, unit, scope, kind, total, unit_kinds, sort)
  values (p_crisis, btrim(p_name), nullif(btrim(coalesce(p_unit, '')), ''), 'cabinet', p_kind, case when p_kind = 'shared' then p_total end, case when p_kind = 'units' then p_unit_kinds end,
          (select coalesce(max(sort), 0) + 1 from public.crisis_resource_types where crisis_id = p_crisis))
  returning id into tid;
  if p_kind = 'shared' then
    insert into public.crisis_resources (crisis_id, type_id, cabinet_id, amount)
    select p_crisis, tid, c.id, coalesce((p_start ->> c.id::text)::numeric, 0) from public.crisis_cabinets c where c.crisis_id = p_crisis;
  end if;
  return tid;
end $$;

-- p_from or p_to null = nobody. With p_clamp the move takes what is there instead of refusing (a reply whose numbers went stale).
create function public._crisis_share_move(p_type uuid, p_from uuid, p_to uuid, p_amount numeric, p_reason text, p_directive uuid, p_member uuid, p_clamp boolean)
returns numeric language plpgsql security definer set search_path to 'public' as $$
declare t record; a numeric := p_amount; have numeric; x uuid; r record; d numeric;
begin
  select * into t from public.crisis_resource_types where id = p_type and kind = 'shared' for no key update;
  if not found or a is null or a <= 0 or p_from is not distinct from p_to then raise exception 'crisis_share_bad' using errcode = '22023'; end if;
  foreach x in array array[p_from, p_to] loop
    if x is null then continue; end if;
    if not exists (select 1 from public.crisis_cabinets where id = x and crisis_id = t.crisis_id) then raise exception 'crisis_share_bad' using errcode = '22023'; end if;
    if not exists (select 1 from public.crisis_resources where type_id = t.id and cabinet_id = x) then
      insert into public.crisis_resources (crisis_id, type_id, cabinet_id, amount) values (t.crisis_id, t.id, x, 0);
    end if;
  end loop;
  if p_from is null then select t.total - coalesce(sum(amount), 0) into have from public.crisis_resources where type_id = t.id;
  else select amount into have from public.crisis_resources where type_id = t.id and cabinet_id = p_from; end if;
  if a > have then
    if not p_clamp then raise exception 'crisis_share_short' using errcode = '23514'; end if;
    a := have;
  end if;
  if a <= 0 then return 0; end if;
  foreach x in array array[p_from, p_to] loop
    if x is null then continue; end if;
    d := case when x = p_from then -a else a end;
    update public.crisis_resources set amount = amount + d, updated_at = now() where type_id = t.id and cabinet_id = x returning * into r;
    insert into public.crisis_resource_log (crisis_id, resource_id, delta, amount_after, reason, directive_id, member_id)
    values (t.crisis_id, r.id, d, r.amount, nullif(btrim(coalesce(p_reason, '')), ''), p_directive, p_member);
  end loop;
  return a;
end $$;

create function public.crisis_move_share(p_type uuid, p_from uuid, p_to uuid, p_amount numeric, p_reason text default null)
returns numeric language plpgsql security definer set search_path to 'public' as $$
declare cid uuid;
begin
  select crisis_id into cid from public.crisis_resource_types where id = p_type;
  if cid is null or not public.crisis_can(cid, 'resources') then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  return public._crisis_share_move(p_type, p_from, p_to, p_amount, p_reason, null, (public.crisis_me(cid)).id, false);
end $$;

revoke execute on function public._crisis_track(uuid), public._crisis_track_trg(), public._crisis_resource_guard(),
  public._crisis_share_move(uuid, uuid, uuid, numeric, text, uuid, uuid, boolean) from public, anon, authenticated;

-- ── Everyone in the crisis reads the pies ──
drop policy resources_read on public.crisis_resources;
create policy resources_read on public.crisis_resources for select using (
  crisis_is_staff(crisis_id)
  or (cabinet_id is not null and cabinet_id = crisis_my_cabinet(crisis_id))
  or (character_id is not null and character_id = (crisis_me(crisis_id)).character_id)
  or (character_id is not null and crisis_role(crisis_id) = 'chair' and exists (select 1 from crisis_characters ch where ch.id = crisis_resources.character_id and ch.cabinet_id = crisis_my_cabinet(crisis_resources.crisis_id)))
  or (cabinet_id is not null and crisis_is_member(crisis_id) and _crisis_type_open(type_id)));

-- ── Small changes inside functions that exist (each must find its place, or the whole change stops) ──
do $do$
declare p record; s text; n text;
begin
  for p in select * from (values
    ('crisis_ping', E'  -- A joint directive: its co-authors',
     E'  -- A pie is everyone''s: its ping names no cabinet (082).\n  if tg_table_name = ''crisis_resources'' and cab is not null and public._crisis_type_open((row ->> ''type_id'')::uuid) then cab := null; end if;\n  -- A joint directive: its co-authors'),
    ('crisis_notify_resource_change', E'    amt := trim_scale(abs(new.delta))::text;',
     E'    -- The map sends its own notices (082).\n    if t.kind in (''land'', ''units'') then return new; end if;\n    amt := trim_scale(abs(new.delta))::text;'),
    ('crisis_resource_history', E'or (r.character_id is not null and r.character_id = me.character_id))',
     E'or (r.character_id is not null and r.character_id = me.character_id) or public._crisis_type_open(r.type_id))'),
    ('crisis_merge', E'where x.crisis_id = p_into and lower(btrim(x.name))',
     E'where x.crisis_id = p_into and x.kind = b.kind and b.kind <> ''shared'' and x.unit_kinds is not distinct from b.unit_kinds and lower(btrim(x.name))'),
    ('crisis_answer_directive', E'       where id = (e ->> ''id'')::uuid and crisis_id = d.crisis_id returning * into r;\n      if r.id is not null then',
     E'       where id = (e ->> ''id'')::uuid and crisis_id = d.crisis_id\n         and type_id in (select id from public.crisis_resource_types where crisis_id = d.crisis_id and kind in (''count'', ''shared'')) returning * into r;\n      if r.id is not null then'),
    ('crisis_answer_directive', E'  if public.crisis_is_director(d.crisis_id) or public.crisis_can(d.crisis_id, ''characters'') then',
     E'  -- Slices of a shared total: from one cabinet to another (082).\n  if public.crisis_can(d.crisis_id, ''resources'') then\n    for e in select * from jsonb_array_elements(coalesce(p_effects -> ''shares'', ''[]''::jsonb)) loop\n      if exists (select 1 from public.crisis_resource_types where id = (e ->> ''type'')::uuid and crisis_id = d.crisis_id and kind = ''shared'') then\n        perform public._crisis_share_move((e ->> ''type'')::uuid, nullif(e ->> ''from'', '''')::uuid, nullif(e ->> ''to'', '''')::uuid, (e ->> ''amount'')::numeric,\n                                          ''Directive '' || coalesce(d.cabinet_no, d.no), d.id, me.id, true);\n      end if;\n    end loop;\n  end if;\n\n  if public.crisis_is_director(d.crisis_id) or public.crisis_can(d.crisis_id, ''characters'') then')
  ) v(fn, old_text, new_text) loop
    select pg_get_functiondef(oid) into s from pg_proc where pronamespace = 'public'::regnamespace and proname = p.fn;
    n := replace(s, p.old_text, p.new_text);
    if n = s then raise exception '082: place not found in %', p.fn; end if;
    execute n;
  end loop;
end $do$;
-- Loader: the sizes are measured on our side from the map files themselves (public/crisis/land-areas.json, one number per country and map).
-- NEVER measure the map files inside the database: a trial read on 22 Dec 2026 carried a whole file through a sort and filled its temporary disk.
-- After a new map file: write its sizes into land-areas.json, deploy, then
--   select net.http_get('https://gavelling.com/crisis/land-areas.json');   -- answers an id
--   insert into public.crisis_land_areas select f.key, r.key, r.value::float8 from net._http_response h, jsonb_each(h.content::jsonb) f, jsonb_each_text(f.value) r
--    where h.id = <id> and h.status_code = 200 on conflict (map_file, region_key) do update set km2 = excluded.km2;
