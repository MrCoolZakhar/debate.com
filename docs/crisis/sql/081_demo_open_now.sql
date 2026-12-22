-- 081 APPLIED 22 Dec 2026 (migration crisis_081_demo_open_now): the demo opened to everyone two days early (Peter), so it resets
-- every hour from now to the end of 24 Dec, every 2 hours on the 25th, then daily at 04:03 UTC (cron crisis-demo-reset, '3 * * * *').
CREATE OR REPLACE FUNCTION public.crisis_demo_reset_tick()
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare h int := extract(hour from now() at time zone 'utc'); d date := (now() at time zone 'utc')::date;
begin
  -- Every hour until the end of 24 Dec 2026 (the demo opened to everyone on 22 Dec, Peter), every 2 hours on the 25th, then daily.
  if d = date '2026-12-25' and h % 2 <> 0 then return jsonb_build_object('skipped', 'every 2 hours'); end if;
  if d > date '2026-12-25' and h <> 4 then return jsonb_build_object('skipped', 'daily'); end if;
  return public.crisis_demo_restore('baseline');
end $function$;
