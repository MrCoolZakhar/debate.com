-- APPLIED 22 Dec 2026 (Peter, from Claude Code; migration money_reads_fast_and_worldmun_gift_fix). For Christian to know:
-- no money rule changed. Exactly the same people see exactly the same invoices and payments (compared row for row for
-- organisers, payers, platform admins and strangers); the four read rules are only written so the database works out
-- "my invoices" once instead of once per row (3 to 4.5 s became 5 to 17 ms).
create or replace function public._my_organised_invoice_ids() returns setof uuid language sql stable security definer set search_path to 'public','pg_temp' as $f$
  select i.id from public.invoices i
   where (select public.is_platform_admin())
      or i.conference_id in (select o.conference_id from public.conference_organizers o where o.user_id = (select auth.uid())) $f$;
create or replace function public._my_own_invoice_ids() returns setof uuid language sql stable security definer set search_path to 'public','pg_temp' as $f$
  select i.id from public.applications a join public.invoices i on i.application_id = a.id where a.user_id = (select auth.uid()) $f$;
grant execute on function public._my_organised_invoice_ids(), public._my_own_invoice_ids() to anon, authenticated, service_role;
alter policy "Organizers read conference invoices" on public.invoices using (id in (select public._my_organised_invoice_ids()));
alter policy "Payers read own invoices" on public.invoices using (id in (select public._my_own_invoice_ids()));
alter policy "Organizers read conference payments" on public.payments using (invoice_id in (select public._my_organised_invoice_ids()));
alter policy "Payers read own payments" on public.payments using (invoice_id in (select public._my_own_invoice_ids()));
-- sync_conference_invoices: one sync per conference at a time (added right after its organiser check):
--   if not pg_try_advisory_xact_lock(hashtext('sync_conference_invoices'), hashtext(p_conference_id::text)) then return; end if;
-- my_worldmun_gift: the price is kept in v_price before the invoice record is read again (it raised "record i is not assigned").
