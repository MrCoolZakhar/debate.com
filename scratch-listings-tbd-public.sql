-- APPLIED 17 Nov 2026 by Claude with Peter's direct instruction (function change plus the publish of 7 TBD listings). Kept as the record.
-- Lets a Gavelling listing with dates to be decided go public, like organiser conferences
-- (hasNoDates / DATES_TO_BE_DECIDED in src/lib/conferenceDates.ts). Everything else in the bar stays.
-- Spotlights stay dated only (unchanged: listings are never spotlights).

create or replace function public.gavelling_listing_meets_bar(p_conference uuid)
 returns boolean language sql stable security definer
 set search_path to 'public', 'pg_temp'
as $$
  select coalesce((
    select c.listed_by = 'gavelling'
       and (coalesce(c.dates_tbd, false) or c.start_date is not null)
       and (c.format = 'online' or (btrim(c.city) <> '' and btrim(c.country) <> ''))
       and (c.website_url is not null or c.instagram_url is not null)
       and ((select count(*) from public.conference_committees cc where cc.conference_id = c.id) >= 2
            or coalesce(array_length(regexp_split_to_array(btrim(coalesce(c.description, '')), '\s+'), 1), 0) >= 60)
      from public.conferences c
     where c.id = p_conference), false);
$$;

-- Publish the TBD listings already written (they were private only because of the old bar).
update public.conferences c
   set is_public = true, status = 'public'
 where c.listed_by = 'gavelling' and c.dates_tbd and not c.is_public and c.status <> 'archived'
   and public.gavelling_listing_meets_bar(c.id) and public.listings_live();

-- Before applying, check: (1) Explore, the hubs and the sitemap treat a TBD listing like an organiser TBD
-- conference (no date in lastmod, "Dates to be decided"); (2) outreach drafts and "Added by Gavelling" copy
-- never show a date for it; (3) the sort puts TBD last.
