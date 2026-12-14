-- 059_open_to_organisers.sql
-- 14 Dec 2026. APPLIED (migration crisis_open_to_organisers_24_dec, owner: "schedule that every organisers will be able to
-- create a crisis from the 24th").
-- Until 24 Dec 2026 00:00 UTC only accounts in crisis_creators may switch Crisis on (part 47); from then on any signed-in
-- account may, and crisis_enable still requires the caller to organise that conference (is_conference_organizer).
-- The client asks crisis_can_create once per page load (Manage's Crisis tab, the committee's "Set up the crisis"), so it
-- opens by itself at that moment with no deploy.
create or replace function public.crisis_can_create()
returns boolean
language sql stable security definer set search_path to 'public'
as $function$
  select auth.uid() is not null and (
    now() >= timestamptz '2026-12-24 00:00:00+00'
    or exists (select 1 from public.crisis_creators where user_id = auth.uid()))
$function$;
