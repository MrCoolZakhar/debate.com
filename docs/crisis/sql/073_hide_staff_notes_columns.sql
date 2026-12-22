-- 073 APPLIED 22 Dec 2026 (migration crisis_073_staff_only_columns), right after production got the client that names its columns: the older one read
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

-- With the same production push (added 22 Dec 2026): a delegate reads colleagues through crisis_cast only, so the table itself
-- stops giving away powers, guides and hidden positions.
drop policy characters_read on public.crisis_characters;
create policy characters_read on public.crisis_characters for select using (
  crisis_is_staff(crisis_id) or crisis_chair_sees_all(crisis_id)
  or (crisis_role(crisis_id) = 'chair' and cabinet_id = crisis_my_cabinet(crisis_id))
  or id = (crisis_me(crisis_id)).character_id);
