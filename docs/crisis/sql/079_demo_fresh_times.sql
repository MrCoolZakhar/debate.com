-- 079, 22 Dec 2026: the demo's clean copy, dated from the moment of each reset (owner: "clean the demo").
-- The clean-up itself was a one-off rewrite of the 'baseline' snapshot, then a restore; the demo as it was before
-- is kept as snapshot 'before-cleanup-2026-12-22' (put it back: select crisis_demo_restore('before-cleanup-2026-12-22'); the old map history does not come back).
-- STATUS: APPLIED 22 Dec 2026 (migration crisis_079_demo_fresh_times).

create or replace function public._crisis_demo_shift(p_data jsonb, p_by interval) returns jsonb language sql stable set search_path to 'public' as $f$
  select jsonb_object_agg(t.key, case when t.key = any (array['crisis_directives','crisis_directive_coauthors','crisis_directive_notes','crisis_news','crisis_messages','crisis_backroom_messages',
      'crisis_backroom_message_reads','crisis_meetings','crisis_meeting_responses','crisis_resource_log','crisis_map_log','crisis_character_players','crisis_notifications'])
    then (select coalesce(jsonb_agg(e.value || coalesce((select jsonb_object_agg(k.key, to_jsonb((k.value #>> '{}')::timestamptz + p_by)) from jsonb_each(e.value) k
            where jsonb_typeof(k.value) = 'string' and k.key = any (array['created_at','updated_at','claimed_at','answered_at','waiting_since','drafting_at','responded_at','edited_at','published_at',
              'read_at','decided_at','started_at','ended_at','paused_at','delegates_due_at'])), '{}') order by e.ordinality), '[]') from jsonb_array_elements(t.value) with ordinality e)
    else t.value end)
  from jsonb_each(p_data) t
$f$;
revoke all on function public._crisis_demo_shift(jsonb, interval) from public, anon, authenticated;

create or replace function public.crisis_demo_restore(p_name text default 'baseline') returns jsonb language plpgsql security definer set search_path to 'public' as $f$
declare s record; r record; rooms uuid[]; pks text[]; cols text[]; sets text; pass int; n int; tot int := 0; keep text; dif text;
begin
  select * into s from public.crisis_demo_snapshots where name = p_name;
  if not found or not public.crisis_is_demo(s.crisis_id) then raise exception 'no demo snapshot %', p_name; end if;
  -- The demo always looks as if it is happening now: every time in the clean copy moves by the age of the copy.
  if p_name = 'baseline' then s.data := public._crisis_demo_shift(s.data, now() - s.taken_at); end if;
  if not pg_try_advisory_xact_lock(hashtext('crisis_demo_restore')) then return jsonb_build_object('ok', false); end if;
  perform set_config('crisis.restoring', 'on', true); perform set_config('crisis.batch', 'on', true); perform set_config('request.headers', '', true);
  select coalesce(array_agg(cc.session_id), '{}') into rooms from public.crisis_cabinets cb join public.conference_committees cc on cc.id = cb.conference_committee_id where cb.crisis_id = s.crisis_id and cc.session_id is not null;
  for pass in 1..2 loop
    -- What visitors added goes, last table first.
    for r in select * from public._crisis_demo_tables() where t not in ('crises', 'committees') order by ord desc loop
      select array_agg(a.attname::text order by a.attnum) into pks from pg_index ix join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = any(ix.indkey) where ix.indrelid = ('public.' || r.t)::regclass and ix.indisprimary;
      select string_agg(format('s.%I = x.%I', p, p), ' and ') into keep from unnest(pks) p;
      execute format('delete from public.%I x where %s and not exists (select 1 from jsonb_populate_recordset(null::public.%I, $3) s where %s) %s', r.t, r.cond, r.t, keep,
                     case when r.t = 'crisis_members' then 'and x.user_id is null' else '' end) using s.crisis_id, rooms, s.data -> r.t;
      get diagnostics n = row_count; tot := tot + n;
    end loop;
    -- What they changed or removed comes back.
    for r in select * from public._crisis_demo_tables() order by ord loop
      select array_agg(a.attname::text order by a.attnum) into pks from pg_index ix join pg_attribute a on a.attrelid = ix.indrelid and a.attnum = any(ix.indkey) where ix.indrelid = ('public.' || r.t)::regclass and ix.indisprimary;
      select array_agg(a.attname::text order by a.attnum) into cols from pg_attribute a where a.attrelid = ('public.' || r.t)::regclass and a.attnum > 0 and not a.attisdropped and a.attgenerated = '';
      select string_agg(format('s.%I = x.%I', p, p), ' and ') into keep from unnest(pks) p;
      -- Again just before the rows come back: putting a character back makes its room seat anew under another id.
      if r.t not in ('crises', 'committees', 'crisis_members') then
        execute format('delete from public.%I x where %s and not exists (select 1 from jsonb_populate_recordset(null::public.%I, $3) s where %s)', r.t, r.cond, r.t, keep) using s.crisis_id, rooms, s.data -> r.t;
      end if;
      select string_agg(format('%I = s.%I', c, c), ', '), string_agg(format('x.%I is distinct from s.%I', c, c), ' or ') into sets, dif
        from unnest(cols) c where c <> all (pks) and c <> all (r.skip);
      if sets is not null then
        execute format('update public.%I x set %s from jsonb_populate_recordset(null::public.%I, $1) s where %s and (%s)', r.t, sets, r.t, keep, dif) using s.data -> r.t;
        get diagnostics n = row_count; tot := tot + n;
      end if;
      if r.t not in ('crises', 'committees', 'crisis_map_log') then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) s where not exists (select 1 from public.%I x where %s) on conflict do nothing', r.t,
          (select string_agg(quote_ident(c), ', ') from unnest(cols) c),
          (select string_agg(case when r.t = 'crisis_characters' and c = 'owner_member_id' and pass = 1 then 'case when exists (select 1 from public.crisis_members m where m.id = s.owner_member_id) then s.owner_member_id end' else 's.' || quote_ident(c) end, ', ') from unnest(cols) c),
          r.t, r.t, keep) using s.data -> r.t;
        get diagnostics n = row_count; tot := tot + n;
      end if;
    end loop;
  end loop;
  perform set_config('crisis.restoring', 'off', true); perform set_config('crisis.batch', 'off', true);
  return jsonb_build_object('ok', true, 'rows', tot);
end $f$;
revoke all on function public.crisis_demo_restore(text) from public, anon, authenticated;
