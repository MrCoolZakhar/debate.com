-- Owner, 4 Dec 2026: tell players when their resources change. APPLIED 4 Dec 2026 (migration crisis_resource_change_notices, Peter's go).
-- The notice opens the player's home (link null): delegates and chairs see their resources there, not on a Resources page.
-- One AFTER INSERT trigger on crisis_resource_log, so every path (crisis_adjust_resource,
-- crisis_answer_directive effects, anything later) notifies. Never blocks the change.
-- Skipped: the "Starting amount" row, zero changes, covert directives, the person who made the change.
-- Recipients: cabinet resource -> delegates, chairs and press of that cabinet (same as crisis_notify_cabinets);
--             character resource -> the delegate(s) playing that character. Staff never.

-- 1. The bell's kind check needs 'resource'.
do $$
declare cn text;
begin
  select conname into cn from pg_constraint
   where conrelid = 'public.crisis_notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%directive_answer%';
  if cn is not null then execute format('alter table public.crisis_notifications drop constraint %I', cn); end if;
  alter table public.crisis_notifications add constraint crisis_notifications_kind_check
    check (kind = any (array['directive_answer','directive_new','directive_note','news','unit','reveal','territory','meeting','status','message','resource']));
end $$;

-- 2. The notice.
create or replace function public.crisis_notify_resource_change() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare r record; t record; dcov boolean; dnum text; dtitle text; who text; amt text; nm text; ttl text; bd text; nowtxt text;
begin
  begin
    if new.delta is null or new.delta = 0 or coalesce(new.reason, '') = 'Starting amount' then return new; end if;
    if new.directive_id is not null then
      select covert, coalesce(cabinet_no, no)::text, title into dcov, dnum, dtitle from public.crisis_directives where id = new.directive_id;
      if coalesce(dcov, false) then return new; end if;
    end if;
    select * into r from public.crisis_resources where id = new.resource_id;
    if not found then return new; end if;
    select * into t from public.crisis_resource_types where id = r.type_id;
    amt := trim_scale(abs(new.delta))::text;
    amt := case when t.unit = '%' then amt || '%'
                when t.unit like '$%' then '$' || amt || substr(t.unit, 2)
                when t.unit is not null and btrim(t.unit) <> '' then amt || ' ' || t.unit
                else amt end;
    nm := t.name;
    nowtxt := 'Now ' || case when t.unit = '%' then trim_scale(new.amount_after)::text || '%'
                             when t.unit like '$%' then '$' || trim_scale(new.amount_after)::text || substr(t.unit, 2)
                             else trim_scale(new.amount_after)::text end || '.';
    bd := case when dtitle is not null then 'From directive ' || dnum || ', ' || dtitle || '. ' || nowtxt
               when nullif(btrim(coalesce(new.reason, '')), '') is not null then btrim(new.reason) || '. ' || nowtxt
               else nowtxt end;
    if r.cabinet_id is not null then
      select coalesce(nullif(short_name, ''), name) into who from public.crisis_cabinets where id = r.cabinet_id;
      ttl := who || case when new.delta < 0 then ' lost ' else ' gained ' end || amt || ' ' || nm;
      insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
      select new.crisis_id, m.id, 'resource', left(ttl, 200), left(bd, 600), null, r.id
        from public.crisis_members m
       where m.crisis_id = new.crisis_id and m.role in ('delegate','chair','press') and m.cabinet_id = r.cabinet_id
         and m.id is distinct from new.member_id;
    elsif r.character_id is not null then
      ttl := 'You ' || case when new.delta < 0 then 'lost ' else 'gained ' end || amt || ' ' || nm;
      insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
      select new.crisis_id, m.id, 'resource', left(ttl, 200), left(bd, 600), null, r.id
        from public.crisis_members m
       where m.crisis_id = new.crisis_id and m.role = 'delegate' and m.character_id = r.character_id
         and m.id is distinct from new.member_id;
    end if;
  exception when others then
    raise warning 'crisis resource notice failed: %', sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists crisis_resource_log_notice on public.crisis_resource_log;
create trigger crisis_resource_log_notice after insert on public.crisis_resource_log
  for each row execute function public.crisis_notify_resource_change();
