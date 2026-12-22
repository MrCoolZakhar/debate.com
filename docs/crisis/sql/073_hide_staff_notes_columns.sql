-- 073 NOT APPLIED. Apply only once production runs the client that names its columns (22 Dec 2026): the older one reads
-- select('*') on both tables and would lose the map and the meetings. Closes the staff-only notes in the network data.
begin;
revoke select on public.crisis_units from anon, authenticated;
grant select (id, crisis_id, owner_cabinet_id, kind, name, strength, lng, lat, revealed_to, suspected_by, created_at, updated_at,
  sight_km, custom_type, picture_url, details) on public.crisis_units to anon, authenticated;
revoke select on public.crisis_meetings from anon, authenticated;
grant select (id, crisis_id, requested_by_member, requested_by_character, character_ids, intention, duration_minutes, wanted_time,
  status, decided_by, decided_at, staff_note, created_at, updated_at, started_at, ended_at, paused_at, paused_seconds,
  delegates_due_at) on public.crisis_meetings to anon, authenticated;
commit;
