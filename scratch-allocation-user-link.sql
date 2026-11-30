-- scratch-allocation-user-link.sql  (29 Nov 2026, for Christian's chat; NOT applied)
--
-- PROBLEM
-- 57 seats (conference_allocations) have user_id NULL although their application
-- has an account: UIMUN 23 (seated 29 Nov 06:21-08:18), KRMUN 26 (13 Nov),
-- YOMUN 8 (Aug). Every participant page reads the delegate's own seat by
-- conference_allocations.user_id (ConferenceDetailClient, useDelegationOverview,
-- /account/conferences) and the RLS rule "Users read own allocations" is
-- user_id = auth.uid(), so these delegates see NO allocation at all.
-- Example: Srishty Chaudhary, UIMUN, Spain in UNSC, application 6a5608a1-...
--
-- CAUSE
-- Several client paths can write a seat with user_id NULL even when the
-- application already has an account:
--   * allocations/page.tsx insertAllocation (line ~349) and findExistingSeat /
--     splitAlreadySeated take the account from the embedded profile
--     (app.profiles?.id), not from applications.user_id (not even selected).
--   * import/page.tsx writes user_id: null on every allocation it creates
--     (line ~499) and in "Repair allocations" (line ~229), also for rows whose
--     application is already claimed.
-- The claim functions (claim_import_invite, claim_imported_for) DO copy the
-- account onto the seat, but only when the seat exists at claim time. All 57
-- were claimed (account linked) BEFORE the seat was written, so nothing ever
-- fixed them.
-- Side effect: with user_id NULL the unique index
-- conference_allocations_one_seat_per_delegate does not protect these rows.
--
-- FIX (one database rule covers every path, old bundles included)

-- 1. Fill the seat's account from its application on every write.
create or replace function public._alloc_fill_user_from_application()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is null and new.application_id is not null then
    select a.user_id into new.user_id
    from applications a
    where a.id = new.application_id;
  end if;
  return new;
end
$$;

drop trigger if exists aa_alloc_fill_user on public.conference_allocations;
create trigger aa_alloc_fill_user
  before insert or update of application_id, user_id
  on public.conference_allocations
  for each row execute function public._alloc_fill_user_from_application();

-- Note: a seat for someone who already holds another seat in the same
-- conference will now fail on conference_allocations_one_seat_per_delegate
-- (23505) instead of silently creating a second, unlinked seat. That is the
-- intended rule; insertAllocation already turns 23505 into a sentence.

-- 2. Backfill the 57 existing rows. Check first (expect 57, and 0 conflicts):
select count(*) as to_fix
from conference_allocations al
join applications a on a.id = al.application_id
where al.user_id is null and a.user_id is not null;

select count(*) as would_conflict
from conference_allocations al
join applications a on a.id = al.application_id
where al.user_id is null and a.user_id is not null
  and exists (select 1 from conference_allocations o
              where o.conference_id = al.conference_id
                and o.user_id = a.user_id and o.id <> al.id);

-- Then (no email trigger fires on user_id: the co-delegate notice is on
-- allocation_sent, zz_alloc_sync_application and the seat guard are on other
-- columns):
update conference_allocations al
set user_id = a.user_id
from applications a
where a.id = al.application_id
  and al.user_id is null
  and a.user_id is not null;

-- 3. Client tidy-up (Christian's files, optional once 1 is live):
--    allocations/page.tsx: select user_id in the accepted-applications query
--    and use `app.user_id ?? app.profiles?.id ?? null` in insertAllocation,
--    findExistingSeat and splitAlreadySeated.
--    import/page.tsx: drop the hard-coded user_id: null (the trigger fills it).
