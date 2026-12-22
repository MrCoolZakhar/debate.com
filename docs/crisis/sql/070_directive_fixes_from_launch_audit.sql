-- 070: directive fixes from the pre-launch audit (22 Dec 2026). Applied as migration crisis_070_directive_fixes.
-- 1. crisis_answer_directive: the backroom's question ("More detail needed", "Answer coming later") is kept in the conversation
--    as a message when the next reply replaces it, without a second notification. A directive still waiting for co-authors is not open.
-- 2. crisis_notify_directive: "Answer coming later" says so (it said "Answered"); a changed answer tells the delegate;
--    a directive sent again straight to the backroom rings its backroomer.
-- 3. crisis_notify_directive_note: a clarification on a directive the backroom cannot see yet rings nobody there.
-- 4. crisis_ping: a joint directive's co-authors in OTHER cabinets see it change live.
-- 5. crisis_resend_directive: only a chair who has signed in counts, as on submit (049).
-- 6. crisis_withdraw_directive: the warning goes to the person who is writing the reply.
do $mig$
declare s text;
begin
  -- 1
  s := pg_get_functiondef('public.crisis_answer_directive'::regproc);
  if position('awaiting_coauthors' in s) = 0 then
    s := replace(s, $a$if d.status in ('awaiting_chair','changes_requested','rejected','withdrawn') then$a$,
                    $b$if d.status in ('awaiting_coauthors','awaiting_chair','changes_requested','rejected','withdrawn') then$b$);
    s := replace(s, $a$  update public.crisis_directives
     set outcome = p_outcome, reply = btrim(p_reply),
         status = case$a$, $b$  if nullif(btrim(coalesce(d.reply, '')), '') is not null and d.answered_at is not null then
    perform set_config('crisis.archive_note', '1', true);
    insert into public.crisis_directive_notes(directive_id, crisis_id, member_id, body, internal, created_at)
    values (d.id, d.crisis_id, d.answered_by, left(btrim(d.reply), 4000), false, d.answered_at);
    perform set_config('crisis.archive_note', '', true);
  end if;
  update public.crisis_directives
     set outcome = p_outcome, reply = btrim(p_reply),
         status = case$b$);
    if position('crisis.archive_note' in s) = 0 then raise exception '070 part 1 did not match'; end if;
    execute s;
  end if;
  -- 2
  s := pg_get_functiondef('public.crisis_notify_directive'::regproc);
  if position('Answer changed' in s) = 0 then
    s := replace(s, $a$when 'clarify' then 'More detail needed' else 'Answered' end end;$a$,
                    $b$when 'clarify' then 'More detail needed' when 'later' then 'Answer coming later' else 'Answered' end end;$b$);
    s := replace(s, $a$        or (new.kind = 'committee' and new.status <> 'rejected' and m.role = 'chair' and m.cabinet_id = new.cabinet_id));
  end if;$a$, $b$        or (new.kind = 'committee' and new.status <> 'rejected' and m.role = 'chair' and m.cabinet_id = new.cabinet_id));
  elsif old.status = 'answered' and new.status = 'answered'
        and (new.reply is distinct from old.reply or new.outcome is distinct from old.outcome) then
    actor := public._crisis_actor_member(new.crisis_id);
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'directive_answer', 'Answer changed: ' || left(new.title, 140), left(coalesce(new.reply, ''), 600), '?d=' || new.id, new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.id is distinct from actor
       and (m.id = new.author_member_id
        or m.character_id in (select character_id from public.crisis_directive_coauthors where directive_id = new.id)
        or (new.kind = 'committee' and m.role = 'chair' and m.cabinet_id = new.cabinet_id));
  end if;$b$);
    s := replace(s, $a$  approving := old.status = 'awaiting_chair' and new.status = 'queued' and new.kind = 'committee';
  if approving then$a$, $b$  approving := old.status in ('awaiting_chair', 'changes_requested') and new.status = 'queued' and new.kind = 'committee';
  if approving and old.status = 'awaiting_chair' then$b$);
    if position('Answer changed' in s) = 0 or position('Answer coming later' in s) = 0 or position($q$approving and old.status$q$ in s) = 0 then raise exception '070 part 2 did not match'; end if;
    execute s;
  end if;
  -- 3
  s := pg_get_functiondef('public.crisis_notify_directive_note'::regproc);
  if position('archive_note' in s) = 0 then
    s := replace(s, 'if new.internal then return new; end if;', $b$if new.internal or current_setting('crisis.archive_note', true) = '1' then return new; end if;$b$);
    s := replace(s, $a$  target := coalesce(d.assigned_member_id, public.crisis_fallback_staff$a$, $b$  if d.status in ('awaiting_coauthors', 'awaiting_chair', 'changes_requested') then return new; end if;
  target := coalesce(d.assigned_member_id, public.crisis_fallback_staff$b$);
    if position('archive_note' in s) = 0 or position($q$'awaiting_coauthors', 'awaiting_chair'$q$ in s) = 0 then raise exception '070 part 3 did not match'; end if;
    execute s;
  end if;
  -- 4
  s := pg_get_functiondef('public.crisis_ping'::regproc);
  if position('crisis_directive_coauthors' in s) = 0 then
    s := replace(s, 'declare cid uuid; rid text; row jsonb; cab text; k text;', 'declare cid uuid; rid text; row jsonb; cab text; k text; oc text; k2 text;');
    s := replace(s, $a$  k := 'crisis.p_'$a$, $b$  -- A joint directive: its co-authors in other cabinets hear it too.
  if tg_table_name = 'crisis_directives' and tg_op = 'UPDATE' and row ->> 'kind' = 'joint' then
    begin
      for oc in select distinct ch.cabinet_id::text from public.crisis_directive_coauthors x join public.crisis_characters ch on ch.id = x.character_id
                 where x.directive_id = (row ->> 'id')::uuid and ch.cabinet_id is not null and ch.cabinet_id::text is distinct from cab loop
        k2 := 'crisis.p_' || md5(cid::text || tg_table_name || oc);
        if current_setting(k2, true) is distinct from '1' then
          perform set_config(k2, '1', true);
          perform realtime.send(jsonb_build_object('t', tg_table_name, 'op', 'update', 'id', row ->> 'id', 'cab', oc), 'change', 'crisis:' || cid::text, false);
        end if;
      end loop;
    exception when others then null;
    end;
  end if;
  k := 'crisis.p_'$b$);
    if position('crisis_directive_coauthors' in s) = 0 then raise exception '070 part 4 did not match'; end if;
    execute s;
  end if;
  -- 5
  s := pg_get_functiondef('public.crisis_resend_directive'::regproc);
  if position('last_seen_at' in s) = 0 then
    s := replace(s, $a$x.role = 'chair' and x.cabinet_id = d.cabinet_id);$a$, $b$x.role = 'chair' and x.cabinet_id = d.cabinet_id and (x.user_id is not null or x.last_seen_at is not null));$b$);
    if position('last_seen_at' in s) = 0 then raise exception '070 part 5 did not match'; end if;
    execute s;
  end if;
  -- 6
  s := pg_get_functiondef('public.crisis_withdraw_directive'::regproc);
  if position('values (d.crisis_id, d.drafting_member' in s) = 0 then
    s := replace(s, 'if d.assigned_member_id is not null and d.drafting_member is not null and', 'if d.drafting_member is not null and');
    s := replace(s, 'values (d.crisis_id, d.assigned_member_id,', 'values (d.crisis_id, d.drafting_member,');
    if position('values (d.crisis_id, d.drafting_member' in s) = 0 then raise exception '070 part 6 did not match'; end if;
    execute s;
  end if;
end $mig$;
