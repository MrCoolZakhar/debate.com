-- Triple delegations (owner, 3 Dec 2026; Bayernman wants three people on one country in
-- one committee). APPLIED 3 Dec 2026 from Claude Code with Peter's one-off approval,
-- migration triple_delegations. A delegation is 1, 2 or 3 people per country; never more.
-- Nothing existing changes: every current value (1 or 2) stays valid.

alter table public.conference_committees drop constraint conference_committees_delegation_size_check;
alter table public.conference_committees add constraint conference_committees_delegation_size_check
  check (delegation_size = any (array[1, 2, 3]));

alter table public.committee_country_slots drop constraint committee_country_slots_delegation_size_check;
alter table public.committee_country_slots add constraint committee_country_slots_delegation_size_check
  check (delegation_size = any (array[1, 2, 3]));

alter table public.conference_allocations drop constraint conference_allocations_seat_check;
alter table public.conference_allocations add constraint conference_allocations_seat_check
  check (seat >= 1 and seat <= 3);

-- organiser_give_society_seats accepted only seat 1 or 2; it now takes 1 to 3 (the
-- slot's own delegation_size is still the real limit, checked further down).
do $$
declare d text := pg_get_functiondef('public.organiser_give_society_seats'::regproc);
begin
  d := replace(d, $q$'^[12]$'$q$, $q$'^[123]$'$q$);
  d := replace(d, 'a country and seat 1 or 2.', 'a country and a seat.');
  d := replace(d, $q$' has only one seat.'$q$, $q$' has no seat ' || r.seat || '.'$q$);
  execute d;
end $$;

-- my_co_delegates returned one partner per seat (limit 1); a seat of three has two
-- partners, so it now returns one row per partner (still one row with null partner
-- fields when nobody else holds the country). APPLIED 3 Dec 2026, migration
-- co_delegates_every_partner (the same one-off approval).
do $$
declare d text := pg_get_functiondef('public.my_co_delegates'::regproc);
begin
  d := replace(d, E'       order by b.seat nulls last, b.created_at\n       limit 1', E'       order by b.seat nulls last, b.created_at');
  execute d;
end $$;
