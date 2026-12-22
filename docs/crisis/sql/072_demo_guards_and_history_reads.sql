-- 072 APPLIED 22 Dec 2026 (migration crisis_072_demo_guards_and_history_reads). Pre-launch audit: the shared demo survives its
-- visitors, and long histories are complete. "Locked" = the crisis is a demo and the caller is not an organiser of its conference.
--   * nobody locked can delete the demo's people or characters, add or make a cabinet, or archive it ('crisis_demo_keep');
--     "bring in the roster" answers 0 and 0; an email typed for a new person is ignored; uploads are pictures only.
--   * crisis_history answers up to 10,000 rows (the client reads pages of 1,000).
--   * crisis_resource_history keeps the newest 500 changes, not the oldest 500.
-- By hand the same day: the demo's one account member had its email column emptied (staff columns are readable to a visitor-director).

create or replace function public._crisis_demo_locked(p_crisis uuid) returns boolean language sql stable security definer set search_path to 'public' as $f$
  select coalesce((select c.is_demo and not coalesce(public.is_conference_organizer(c.conference_id), false) from public.crises c where c.id = p_crisis), false)
$f$;
create or replace function public._crisis_demo_keep_cast() returns trigger language plpgsql set search_path to 'public' as $f$
begin
  -- Not security definer on purpose: current_user is the API role only for a write from a browser.
  if current_user in ('anon', 'authenticated') and public._crisis_demo_locked(old.crisis_id) then
    raise exception 'crisis_demo_keep' using errcode = '42501';
  end if;
  return old;
end $f$;
create trigger zz_demo_keep_cast before delete on public.crisis_members for each row execute function public._crisis_demo_keep_cast();
create trigger zz_demo_keep_cast before delete on public.crisis_characters for each row execute function public._crisis_demo_keep_cast();

-- First line of crisis_add_cabinet, crisis_create_cabinet and crisis_set_archived:
--   if public._crisis_demo_locked(p_crisis) then raise exception 'crisis_demo_keep' using errcode = '42501'; end if;
-- crisis_sync_roster, after the director check:
--   if public._crisis_demo_locked(p_crisis) then return jsonb_build_object('characters_added', 0, 'members_added', 0); end if;
-- crisis_add_member, before the email is looked up:
--   if public._crisis_demo_locked(p_crisis) then em := null; end if;
-- crisis_history: limit least(greatest(coalesce(p_limit, 200), 1), 10000)
-- crisis_resource_history: from (select * from crisis_resource_log x where x.resource_id = p_resource
--   order by x.created_at desc, x.id desc limit 500) l order by l.created_at, l.id

alter policy crisis_media_insert on storage.objects with check (
  bucket_id = 'crisis-media' and case when public.crisis_exists((storage.foldername(name))[1])
    then public.crisis_is_member(((storage.foldername(name))[1])::uuid)
      and (not public._crisis_demo_locked(((storage.foldername(name))[1])::uuid) or lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp', 'gif'))
    else false end);
