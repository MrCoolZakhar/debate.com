-- scratch-admin-data-tab-speed.sql
-- APPLIED 15 Nov 2026 as migration admin_platform_metrics_unconfirmed_hash, from Claude Code with Peter's one-off approval ("Yes, apply it").
-- 15 Nov 2026. The admin Data tab failed with "canceling statement due to statement timeout".
-- admin_platform_metrics(30) took 8.3 s; 7.6 s of it was the unconfirmed-accounts check, which looked up
-- every unconfirmed account's name in profiles one by one (a correlated EXISTS, 182 sequential scans).
-- The fix changes only that one expression to an IN (...) the planner hashes once. Same numbers
-- (raw 182, signed_up_again 95 on 15 Nov), whole function 0.8 s in a rolled-back test.
-- Nothing else in the function changes: the block below rewrites the live definition in place.
-- compose_daily_platform_report has the same expression but runs from cron with no API timeout; left alone.

do $$
declare d text;
begin
  d := pg_get_functiondef('public.admin_platform_metrics(integer)'::regprocedure);
  d := replace(d,
    '(u.dn <> '''' and exists (select 1 from confirmed_names c where c.dn = u.dn)) got_in_anyway',
    '(u.dn <> '''' and u.dn in (select c.dn from confirmed_names c)) got_in_anyway');
  if position('u.dn in (select c.dn from confirmed_names c)' in d) = 0 then
    raise exception 'admin_platform_metrics: expression not found, nothing changed';
  end if;
  execute d;
end $$;
