-- 065_crisis_price.sql
-- 14 Dec 2026. APPLIED. Migration: crisis_price_one_source, tested first in a rolled-back DO block.
-- One source for what Crisis costs. Nothing is charged: Crisis is free until 24 Feb 2027, then 2 credits per delegate per day
-- (owner decision, not built). Every price line on a crisis page reads this through src/lib/crisis/price.ts.
create or replace function public.crisis_price() returns jsonb language sql stable set search_path to 'public'
as $f$ select jsonb_build_object('free_until', '2027-02-24', 'credits_per_delegate_day', 2, 'free_now', now() < timestamptz '2027-02-24 00:00:00+00') $f$;
revoke all on function public.crisis_price() from public;
grant execute on function public.crisis_price() to anon, authenticated;
