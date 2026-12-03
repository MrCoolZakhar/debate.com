-- Team inbox moves from wearegavelling@gmail.com to info@gavelling.com (owner, 17 Nov 2026).
-- NOT APPLIED. Database objects are changed through the chat's Supabase work (CLAUDE.md), and
-- money_daily_check belongs to Christian's chat, so send this there. Rewrites every public function
-- whose body names the old address. Run the SELECT first to see the list, then the DO block.
--
-- Also check by hand: the email_outbox_rate_cap exemption (the team inbox is exempt from the 2/hour
-- cap; info@gavelling.com must be exempt too), the email burst alarm address, any Resend or edge
-- function secret (VAPID_SUBJECT, REPLY_TO) and any table rows holding the old address.

select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and pg_get_functiondef(p.oid) ilike '%wearegavelling@gmail.com%' order by 1;

do $$
declare r record;
begin
  for r in
    select p.oid, pg_get_functiondef(p.oid) as def
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and pg_get_functiondef(p.oid) ilike '%wearegavelling@gmail.com%'
  loop
    execute replace(r.def, 'wearegavelling@gmail.com', 'info@gavelling.com');
  end loop;
end $$;
