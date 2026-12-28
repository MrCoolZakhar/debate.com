-- 085, APPLIED 28 Dec 2026 (Peter: "Fix the dashboard faults and reset the demo every 3 hours? Yes, both").
-- Since 26 Dec the demo reset once a day, so by midday every waiting time said "9 h" and the demo looked abandoned.
-- The job crisis-demo-reset still wakes at minute 3 of every hour; this decides which hours do the work (UTC 0, 3, 6 ... 21).
-- Cost: 8 restores a day instead of 1, and a restore writes only the rows that differ. To go back to daily: `<> 4` in place of `% 3 <> 0`.
create or replace function public.crisis_demo_reset_tick() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  -- Every 3 hours (Peter, 28 Dec 2026): once a day left every waiting time in the hours. The job wakes at minute 3 of every hour.
  if extract(hour from now() at time zone 'utc')::int % 3 <> 0 then return jsonb_build_object('skipped', 'every 3 hours'); end if;
  return public.crisis_demo_restore('baseline');
end $function$;
