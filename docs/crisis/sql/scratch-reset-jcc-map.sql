-- Owner, 4 Dec 2026: reset the test crisis's map (The Cuban Missile Crisis, 1962; slug jcc, the shared demo) to a clean default.
-- Map only: units, territory, zones, country ownership, the unsent map, the test parties, character pins and the map history.
-- Characters, members, directives, news and resources are not touched.
do $$
declare
  cid uuid := (select id from crises where slug = 'jcc');
  us uuid := '04651988-6dac-4bd3-95f5-54046c6263ad';   -- ExComm
  su uuid := '26674acd-cdf7-409f-beb7-1e79c1a98898';   -- Soviet Presidium
begin
  if cid is null then raise exception 'jcc not found'; end if;

  delete from crisis_map_drafts where crisis_id = cid;
  delete from crisis_shapes where crisis_id = cid;
  delete from crisis_map_regions where crisis_id = cid;
  delete from crisis_units where crisis_id = cid;
  update crises set settings = jsonb_set(coalesce(settings, '{}'::jsonb), '{thirdParties}', '[]'::jsonb) where id = cid;

  -- Who holds which country: the United States and Turkey for ExComm, the Soviet Union and Cuba for the Presidium.
  insert into crisis_map_regions (crisis_id, region_key, owner_cabinet_id) values
    (cid, '840', us), (cid, '792', us), (cid, '643', su), (cid, '192', su);

  -- A few troops, spread out so no two sit on each other.
  insert into crisis_units (crisis_id, kind, name, strength, lng, lat, owner_cabinet_id, revealed_to) values
    (cid, 'navy',    'USS Essex quarantine group',     3, -72.0, 25.0, us, '{}'),
    (cid, 'base',    'Guantánamo Bay garrison',        2, -75.15, 19.95, us, '{}'),
    (cid, 'air',     'Strategic Air Command, Homestead', 3, -80.4, 25.5, us, '{}'),
    (cid, 'missile', 'Jupiter missiles, İzmir',        2, 27.1, 38.4, us, '{}'),
    (cid, 'missile', 'R-12 missile site, Sagua la Grande', 2, -80.07, 22.81, su, '{}'),
    (cid, 'sub',     'Submarine B-59',                  1, -66.0, 27.5, su, '{}'),
    (cid, 'navy',    'Freighter Aleksandrovsk',         1, -55.0, 32.0, su, '{}'),
    (cid, 'army',    'Soviet Group of Forces, Cuba',    2, -77.9, 21.4, su, '{}');

  -- Six people on the map, the rest off it until the crisis team places them.
  update crisis_characters set location_lng = null, location_lat = null, map_scale = 1 where crisis_id = cid;
  update crisis_characters ch set location_lng = p.lng, location_lat = p.lat from (values
    ('John F. Kennedy', -77.04, 38.90), ('Robert McNamara', -77.06, 38.87), ('Adlai Stevenson', -73.97, 40.75),
    ('Curtis LeMay', -95.92, 41.12), ('Nikita Khrushchev', 37.62, 55.75), ('Fidel Castro', -82.37, 23.13)
  ) as p(name, lng, lat) where ch.crisis_id = cid and ch.name = p.name;

  -- A clean timeline: the history of the old map and the map notices it sent (written again by the triggers above) go.
  delete from crisis_map_log where crisis_id = cid;
  delete from crisis_notifications where crisis_id = cid and kind in ('unit', 'territory', 'reveal');
end $$;
