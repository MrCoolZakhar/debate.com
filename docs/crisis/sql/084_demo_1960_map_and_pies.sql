-- 084, APPLIED 28 Dec 2026 (Peter: "Load the country sizes and finish the demo examples? Yes, do it"). Data only, nothing in the schema.
-- 1. The country sizes (end of 082) are loaded: 1,338 rows in crisis_land_areas, from https://gavelling.com/crisis/land-areas.json.
-- 2. The demo: the 1960 map instead of today's (the Presidium holds the Soviet Union), every resource set for both cabinets,
--    "Missiles in Cuba" renamed "Missiles" (ExComm has them too), World opinion and Land held as pies. Numbers follow the picture on /crisis.
-- The copy from before is the snapshot 'before-1960-map-2026-12-28'. To go back: copy its data into 'baseline' and restore.
-- This block is also the pattern for any later demo change: restore, change, settle the triggers, tidy the traces, snapshot, all in one go.
do $$
declare d uuid := 'a752264b-2a6f-4719-b71d-992a2d6423c4'; ex uuid := '04651988-6dac-4bd3-95f5-54046c6263ad'; pr uuid := '26674acd-cdf7-409f-beb7-1e79c1a98898';
  t0 timestamptz; maxlog bigint; wo uuid := gen_random_uuid(); lh uuid := gen_random_uuid(); r1 jsonb;
begin
  r1 := crisis_demo_restore('baseline');
  if not (r1->>'ok')::boolean then raise exception 'restore busy'; end if;
  perform set_config('crisis.batch', 'on', true);
  insert into crisis_demo_snapshots(name, crisis_id, data, taken_at) select 'before-1960-map-2026-12-28', crisis_id, data, taken_at from crisis_demo_snapshots where name = 'baseline';
  select coalesce(max(id),0) into maxlog from crisis_map_log where crisis_id = d;
  select min(created_at) into t0 from crisis_resource_log where crisis_id = d and reason = 'Starting amount';
  update crises set settings = settings || jsonb_build_object('baseMap', jsonb_build_object('kind','year','year',1960,'file','/crisis/basemaps/1960.json','attribution','Borders: Cliopatria (Seshat), CC BY 4.0')) where id = d;
  delete from crisis_map_regions where crisis_id = d;
  insert into crisis_map_regions(crisis_id, region_key, owner_cabinet_id) values (d,'y1960:united-states',ex),(d,'y1960:turkey',ex),(d,'y1960:soviet-union',pr),(d,'y1960:cuba',pr);
  update crisis_resource_types set name = 'Missiles' where crisis_id = d and name = 'Missiles in Cuba';
  insert into crisis_resources(crisis_id, type_id, cabinet_id, amount)
    select d, t.id, v.c, v.a from (values ('Budget', pr, 8), ('Aircraft ready', pr, 42), ('Missiles', ex, 142)) v(n, c, a) join crisis_resource_types t on t.crisis_id = d and t.name = v.n;
  insert into crisis_resource_types(id, crisis_id, name, unit, scope, sort, kind, total) values (wo, d, 'World opinion', '%', 'cabinet', 5, 'shared', 100), (lh, d, 'Land held', 'km²', 'cabinet', 6, 'land', null);
  insert into crisis_resources(crisis_id, type_id, cabinet_id, amount) values (d, wo, ex, 46), (d, wo, pr, 31);
  perform _crisis_track(d);
  set constraints all immediate;  -- the map's own triggers run now, before the snapshot
  update crisis_resource_log set created_at = t0 where crisis_id = d and reason = 'Starting amount';
  delete from crisis_map_log where crisis_id = d and id > maxlog;
  delete from crisis_notifications where crisis_id = d;
  perform crisis_demo_take_snapshot(d, 'baseline');
  perform set_config('crisis.batch', 'off', true);
end $$;
