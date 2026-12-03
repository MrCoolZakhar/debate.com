-- scratch-admin-advent-stats.sql (2 Dec 2026, Peter: "under games have the calendar opens and what's been given out")
-- APPLIED 2 Dec 2026 as migration admin_advent_stats, from Claude Code with Peter's one-off approval ("Yes, apply it").
-- One read for /admin → Games → Advent calendar: opens per door and per date, prizes
-- given against their caps, and every winner (name, email, prize, door, gavel name).
-- Read only, gated on is_platform_admin(); advent_draws has RLS on and no policies, so this is
-- the only way the console can see it. Client: src/app/admin/games/AdventPanel.tsx.

create or replace function public.admin_advent_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare r jsonb;
begin
  if not public.is_platform_admin() then
    return jsonb_build_object('ok', false);
  end if;

  select jsonb_build_object(
    'ok', true,
    'opens', (select count(*) from advent_draws where year = 2026),
    'people', (select count(distinct user_id) from advent_draws where year = 2026),
    'won', (select count(*) from advent_draws where year = 2026 and prize <> 'none'),
    'doors', coalesce((
      select jsonb_agg(jsonb_build_object('day', day, 'opens', opens, 'won', won, 'prizes', prizes) order by day)
      from (
        select d.day, count(*) opens, count(*) filter (where d.prize <> 'none') won,
               (select coalesce(jsonb_object_agg(p.prize, p.n), '{}'::jsonb)
                  from (select prize, count(*) n from advent_draws x
                         where x.year = 2026 and x.day = d.day and x.prize <> 'none' group by prize) p) prizes
          from advent_draws d where d.year = 2026 group by d.day
      ) t), '[]'::jsonb),
    'dates', coalesce((
      select jsonb_agg(jsonb_build_object('date', dt, 'opens', n, 'people', p) order by dt)
      from (select (created_at at time zone 'utc')::date dt, count(*) n, count(distinct user_id) p
              from advent_draws where year = 2026 group by 1) t), '[]'::jsonb),
    'given', coalesce((
      select jsonb_object_agg(prize, n)
      from (select prize, count(*) n from advent_draws where year = 2026 and prize <> 'none' group by prize) t), '{}'::jsonb),
    'day_caps', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'prize', prize, 'cap', cap)) from advent_prize_caps), '[]'::jsonb),
    'total_caps', coalesce((select jsonb_object_agg(prize, cap) from advent_prize_totals), '{}'::jsonb),
    'winners', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', d.user_id, 'name', pr.display_name, 'email', coalesce(pr.email, u.email),
               'day', d.day, 'prize', d.prize, 'gavel_name', d.gavel_name, 'at', d.created_at)
             order by d.created_at desc)
        from advent_draws d
        left join profiles pr on pr.id = d.user_id
        left join auth.users u on u.id = d.user_id
       where d.year = 2026 and d.prize <> 'none'), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke all on function public.admin_advent_stats() from public, anon;
grant execute on function public.admin_advent_stats() to authenticated;
