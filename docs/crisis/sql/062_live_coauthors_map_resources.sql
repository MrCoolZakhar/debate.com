-- Gavelling Crisis 062: live co-authors, map log and resource log.
-- 14 Dec 2026, APPLIED (migration crisis_live_coauthors_map_resources) after a rolled-back test on crisis a752264b-2a6f-4719-b71d-992a2d6423c4.
-- Owner, 14 Dec 2026: "Yes, make them live" about (1) a delegate being added as a co-author of a directive (and accept / decline),
-- (2) map changes by the backroom / director (borders, drawn shapes, units, the map log), (3) resource changes (amounts, added /
-- removed resources, the resource log).
--
-- Already live before this file (crisis_ping row triggers from part 3 and later): crisis_map_regions, crisis_map_drafts,
-- crisis_units, crisis_shapes, crisis_resources, crisis_resource_types. Missing, and added here: crisis_directive_coauthors
-- (no crisis_id column), crisis_map_log and crisis_resource_log.
--
-- Same ping as every other table: { t, op, id, cab } on the public topic crisis:<crisis id>, event 'change'. Never row content.
-- crisis_ping() already sends at most ONE ping per transaction per (crisis, table, cabinet) (the transaction-local flag), so a
-- statement that writes many rows sends one ping. A ping failure is swallowed and never blocks the write.
-- Co-authors: the ping carries the cabinet of the directive AND the cabinet of the invited character (two pings when they differ),
-- so a delegate's page (setLiveViewerCabinet) drops it unless it is theirs; staff have no viewer cabinet and get every one.

create or replace function public.crisis_ping_coauthor() returns trigger
language plpgsql security definer set search_path = public as $$
declare did uuid; cid uuid; dcab uuid; ccab uuid; cab uuid; k text; rid text;
begin
  begin
    did := coalesce(new.directive_id, old.directive_id);
    select d.crisis_id, d.cabinet_id into cid, dcab from public.crisis_directives d where d.id = did;
    if cid is not null then   -- a cascade from a deleted directive: the directive's own ping covers it
      select ch.cabinet_id into ccab from public.crisis_characters ch where ch.id = coalesce(new.character_id, old.character_id);
      rid := did::text || ':' || coalesce(new.character_id, old.character_id)::text;
      for cab in select distinct x from unnest(case when dcab is null and ccab is null then array[null::uuid] else array[dcab, ccab] end) as x
                 where x is not null or (dcab is null and ccab is null) loop
        k := 'crisis.p_' || md5(cid::text || tg_table_name || coalesce(cab::text, ''));
        if current_setting(k, true) is distinct from '1' then
          perform set_config(k, '1', true);
          perform realtime.send(jsonb_build_object('t', tg_table_name, 'op', lower(tg_op), 'id', rid, 'cab', cab), 'change', 'crisis:' || cid::text, false);
        end if;
      end loop;
    end if;
  exception when others then null;
  end;
  return coalesce(new, old);
end $$;

drop trigger if exists crisis_directive_coauthors_ping on public.crisis_directive_coauthors;
create trigger crisis_directive_coauthors_ping after insert or update or delete on public.crisis_directive_coauthors
  for each row execute function public.crisis_ping_coauthor();

drop trigger if exists crisis_map_log_ping on public.crisis_map_log;
create trigger crisis_map_log_ping after insert or update or delete on public.crisis_map_log
  for each row execute function public.crisis_ping();

drop trigger if exists crisis_resource_log_ping on public.crisis_resource_log;
create trigger crisis_resource_log_ping after insert or update or delete on public.crisis_resource_log
  for each row execute function public.crisis_ping();
