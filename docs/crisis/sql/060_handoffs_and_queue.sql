-- 060_handoffs_and_queue.sql
-- 14 Dec 2026. APPLIED.
-- Migration: crisis_handoffs_and_queue (tested first in one rolled-back DO block on the test crisis a752264b-...).
--
-- Owner's words (conference feedback, "fix all"):
--   "there is no covert or non-covert for cabinet directives"
--   "leave in the queue but reset timer"  (answer coming later)
--
-- 1. Cabinet directives are never covert. A BEFORE INSERT / UPDATE trigger forces covert = false when kind = 'committee'
--    (so crisis_submit_directive, crisis_edit_directive and crisis_resend_directive need no change), and the existing
--    committee rows are set to false (their replies were hidden from the room read crisis_room_directives and the
--    delegate read crisis_cabinet_directives, which both hide a covert row's reply).
-- 2. "Handed to you" noise. crisis_notify_directive now (a) finds the person who did the action by data: the crisis login
--    if there is one, else the member the review core stamps into the transaction (crisis.review_actor, set by
--    _crisis_review_directive_core, which both the chair's page and the room path call), so the room path (no crisis login)
--    never tells the actor about their own action; (b) when a chair approves (awaiting_chair to queued) tells the assignee
--    "New directive No. N: title" (it IS new to them) instead of "Handed to you"; (c) never tells someone who already has an
--    unread notice about the same directive, so nobody is told twice.
-- 3. The author hears the chair's decision. Approval: "Your chair sent <title> to the backroom" to the author (and accepted
--    co-authors). Rejection already told them (unchanged).
-- 4. Withdrawn directive: crisis_withdraw_directive marks every unread new-directive / note notice about it read for everyone
--    but the author, and no longer pings the assignee unless someone was writing the reply right then (5 minutes).
-- 5. Meetings: cancelling a meeting ("Meeting cancelled: <what>", to everyone in it except who did it) and a meeting that
--    needs no approval ("Meeting confirmed: <what>", on insert to the invited, and when it becomes approved with nobody
--    deciding, to everyone in it). Links open the meeting (meetings?m=<id>).
-- 6. "Answer coming later" (outcome 'later') now leaves the directive in the backroom queue (status queued, or claimed if it
--    was claimed) and restarts its queue timer (waiting_since = now()). The reply and the delegate's notice are unchanged.

-- 1 ------------------------------------------------------------------------------------------------------------------
create or replace function public.crisis_directive_committee_not_covert()
returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if new.kind = 'committee' then new.covert := false; end if;
  return new;
end $function$;

drop trigger if exists crisis_directives_committee_not_covert on public.crisis_directives;
create trigger crisis_directives_committee_not_covert
  before insert or update of covert, kind on public.crisis_directives
  for each row execute function public.crisis_directive_committee_not_covert();

update public.crisis_directives set covert = false where kind = 'committee' and covert;

-- 2 and 3 ------------------------------------------------------------------------------------------------------------
-- Who did the action: the crisis login, else the member the review core stamped (the room has no crisis login).
create or replace function public._crisis_actor_member(p_crisis uuid)
returns uuid language sql stable security definer set search_path to 'public'
as $function$
  select coalesce((public.crisis_me(p_crisis)).id, nullif(current_setting('crisis.review_actor', true), '')::uuid)
$function$;

create or replace function public._crisis_review_directive_core(
  p_directive uuid, p_approve boolean, p_note text, p_actor_member uuid, p_actor_label text)
returns boolean
language plpgsql security definer set search_path to 'public'
as $function$
declare d record; owner uuid; note text;
begin
  select * into d from public.crisis_directives where id = p_directive for update;
  if not found then return false; end if;
  if d.status <> 'awaiting_chair' then return false; end if;
  note := nullif(btrim(coalesce(p_note, '')), '');
  perform set_config('crisis.review_actor', coalesce(p_actor_member::text, ''), true);
  if p_approve then
    if d.kind = 'committee' then owner := public.crisis_cabinet_directive_assignee(d.crisis_id, d.author_character_id);
    else select owner_member_id into owner from public.crisis_characters where id = d.author_character_id; end if;
    owner := coalesce(owner, public.crisis_fallback_staff(d.crisis_id, d.author_character_id));
    update public.crisis_directives set status = 'queued', waiting_since = now(), assigned_member_id = owner where id = p_directive;
    if note is not null then
      insert into public.crisis_directive_notes(crisis_id, directive_id, member_id, body, internal)
      values (d.crisis_id, d.id, p_actor_member, p_actor_label || ': ' || note, true);
    end if;
  else
    update public.crisis_directives
       set status = 'rejected', outcome = 'denied', answered_at = now(), answered_by = p_actor_member,
           reply = 'Your chair did not send this to the backroom.' || coalesce(' ' || note, '')
     where id = p_directive;
  end if;
  perform set_config('crisis.review_actor', '', true);
  return true;
end $function$;

create or replace function public.crisis_notify_directive()
returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare label text; target uuid; actor uuid; approving boolean;
begin
  if tg_op = 'INSERT' then
    if new.status = 'awaiting_coauthors' then
      null;
    elsif new.status = 'awaiting_chair' then
      insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
      select new.crisis_id, m.id, 'directive_new', 'Cabinet directive for your approval: ' || left(new.title, 120),
             (select name from public.crisis_characters where id = new.author_character_id), '?d=' || new.id, new.id
        from public.crisis_members m where m.crisis_id = new.crisis_id and m.role = 'chair' and m.cabinet_id = new.cabinet_id;
    else
      target := coalesce(new.assigned_member_id, public.crisis_fallback_staff(new.crisis_id, new.author_character_id));
      if target is not null then
        insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
        values (new.crisis_id, target, 'directive_new', 'New directive No. ' || coalesce(new.cabinet_no, new.no) || ': ' || left(new.title, 120),
               (select name from public.crisis_characters where id = new.author_character_id), 'directives?d=' || new.id, new.id);
      end if;
    end if;
    return new;
  end if;

  approving := old.status = 'awaiting_chair' and new.status = 'queued' and new.kind = 'committee';
  if approving then
    actor := public._crisis_actor_member(new.crisis_id);
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, link, ref_id)
    select new.crisis_id, m.id, 'directive_note', 'Your chair sent ' || left(new.title, 120) || ' to the backroom', '?d=' || new.id, new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.id is distinct from actor
       and (m.id = new.author_member_id
        or m.character_id in (select character_id from public.crisis_directive_coauthors where directive_id = new.id and status = 'accepted'));
  end if;

  if new.answered_at is distinct from old.answered_at and new.answered_at is not null then
    actor := public._crisis_actor_member(new.crisis_id);
    label := case when new.status = 'rejected' then 'Rejected by your chair'
                  else case new.outcome when 'approved' then 'Approved' when 'partial' then 'Partly works' when 'denied' then 'Denied'
                              when 'clarify' then 'More detail needed' else 'Answered' end end;
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'directive_answer', label || ': ' || left(new.title, 140), left(coalesce(new.reply, ''), 600), '?d=' || new.id, new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.id is distinct from actor
       and (m.id = new.author_member_id
        or m.character_id in (select character_id from public.crisis_directive_coauthors where directive_id = new.id)
        or (new.kind = 'committee' and new.status <> 'rejected' and m.role = 'chair' and m.cabinet_id = new.cabinet_id));
  end if;

  if new.assigned_member_id is distinct from old.assigned_member_id and new.assigned_member_id is not null then
    actor := public._crisis_actor_member(new.crisis_id);
    if new.assigned_member_id is distinct from actor
       and not exists (select 1 from public.crisis_notifications n
                        where n.member_id = new.assigned_member_id and n.ref_id = new.id and n.read_at is null
                          and n.kind = 'directive_new') then
      insert into public.crisis_notifications(crisis_id, member_id, kind, title, link, ref_id)
      values (new.crisis_id, new.assigned_member_id, 'directive_new',
              case when approving then 'New directive No. ' || coalesce(new.cabinet_no, new.no) || ': ' || left(new.title, 120)
                   else 'Handed to you: No. ' || coalesce(new.cabinet_no, new.no) || ' ' || left(new.title, 120) end,
              'directives?d=' || new.id, new.id);
    end if;
  end if;
  return new;
end $function$;

-- 4 ------------------------------------------------------------------------------------------------------------------
create or replace function public.crisis_withdraw_directive(p_directive uuid)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare d record; me public.crisis_members;
begin
  select * into d from public.crisis_directives where id = p_directive for update;
  if not found then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  me := public.crisis_me(d.crisis_id);
  if me.id is null or me.id is distinct from d.author_member_id then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if d.status not in ('awaiting_coauthors','awaiting_chair','changes_requested','queued','claimed','clarify') then
    return jsonb_build_object('ok', false, 'reason', 'answered');
  end if;
  update public.crisis_directives set status = 'withdrawn', drafting_member = null, drafting_at = null where id = p_directive;
  -- Whatever the chair or the backroom had not read about it is gone from their bell.
  update public.crisis_notifications set read_at = now()
   where ref_id = p_directive and read_at is null and kind in ('directive_new', 'directive_note')
     and member_id is distinct from d.author_member_id;
  -- Someone writing the reply right now is told; nobody else is pinged.
  if d.assigned_member_id is not null and d.drafting_member is not null and d.drafting_at > now() - interval '5 minutes' then
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, link, ref_id)
    values (d.crisis_id, d.assigned_member_id, 'directive_note', 'Withdrawn by the delegate: No. ' || coalesce(d.cabinet_no, d.no) || ' ' || left(d.title, 120), 'directives', d.id);
  end if;
  return jsonb_build_object('ok', true);
end $function$;

-- 5 ------------------------------------------------------------------------------------------------------------------
create or replace function public.crisis_notify_meeting()
returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare label text; who text; others text; what text; actor uuid;
begin
  select name into who from public.crisis_characters where id = new.requested_by_character;
  select string_agg(name, ', ' order by name) into others from public.crisis_characters
   where id = any(new.character_ids) and id is distinct from new.requested_by_character;
  what := left(regexp_replace(btrim(new.intention), '\s+', ' ', 'g'), 80);
  if tg_op = 'INSERT' and new.status = 'awaiting_delegates' then
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'meeting', left(coalesce(who, 'A delegate') || ' asks to meet you', 200),
           left(new.intention, 300), 'meetings?m=' || new.id, new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.role = 'delegate' and m.character_id = any(new.character_ids)
       and m.character_id is distinct from new.requested_by_character;
    return new;
  end if;
  if (tg_op = 'INSERT' and new.status = 'pending') or (tg_op = 'UPDATE' and old.status = 'awaiting_delegates' and new.status = 'pending') then
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'meeting', left(coalesce(who, 'A delegate') || ' asks to meet ' || coalesce(others, 'someone'), 200),
           left(new.intention, 300), 'meetings', new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.role in ('director','assistant_director','backroomer');
    return new;
  end if;
  -- Needs no approval: it is confirmed the moment it is asked; the people invited are told.
  if tg_op = 'INSERT' and new.status = 'approved' then
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'meeting', left('Meeting confirmed: ' || what, 200), left(new.intention, 300), 'meetings?m=' || new.id, new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.character_id = any(new.character_ids)
       and m.character_id is distinct from new.requested_by_character;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status = 'cancelled' then
    actor := (public.crisis_me(new.crisis_id)).id;
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'meeting', left('Meeting cancelled: ' || what, 200), null, 'meetings?m=' || new.id, new.id
      from public.crisis_members m
     where m.crisis_id = new.crisis_id and m.character_id = any(new.character_ids) and m.id is distinct from actor;
    return new;
  end if;
  -- Approved with nobody deciding (everyone said yes and no approval is needed): confirmed, to everyone in it.
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status = 'approved'
     and old.status = 'awaiting_delegates' and new.decided_by is null then
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'meeting', left('Meeting confirmed: ' || what, 200), left(new.intention, 300), 'meetings?m=' || new.id, new.id
      from public.crisis_members m where m.crisis_id = new.crisis_id and m.character_id = any(new.character_ids);
    return new;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status and new.status in ('approved','declined','held') then
    label := case new.status when 'approved' then 'Meeting approved' when 'declined' then 'Meeting declined' else 'Meeting held' end;
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    select new.crisis_id, m.id, 'meeting', left(label || ': ' || coalesce(who, 'a delegate') || ' with ' || coalesce(others, 'others'), 200),
           left(coalesce(new.staff_note, new.intention), 300), 'meetings', new.id
      from public.crisis_members m where m.crisis_id = new.crisis_id and m.character_id = any(new.character_ids);
  end if;
  return new;
end $function$;

-- 6 ------------------------------------------------------------------------------------------------------------------
create or replace function public.crisis_answer_directive(p_directive uuid, p_outcome text, p_reply text, p_effects jsonb DEFAULT '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare d record; me public.crisis_members; e jsonb; r record; nid uuid; c record; needs boolean; pub jsonb; mapres jsonb; rid text; editing boolean;
begin
  select * into d from public.crisis_directives where id = p_directive for update;
  if not found or not public.crisis_is_staff(d.crisis_id) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if p_outcome not in ('approved','partial','denied','clarify','later') then raise exception 'crisis_bad_outcome' using errcode = '22023'; end if;
  if coalesce(btrim(p_reply), '') = '' then raise exception 'crisis_reply_required' using errcode = '22023'; end if;
  me := public.crisis_me(d.crisis_id);
  rid := nullif(btrim(coalesce(p_effects ->> 'request_id', '')), '');
  editing := coalesce((p_effects ->> 'edit')::boolean, false);
  -- The same send arriving again (a retry after a lost answer): it already landed, do nothing more.
  if rid is not null and rid = d.answer_request_id then
    return jsonb_build_object('ok', true, 'repeat', true, 'news_id', null, 'news_published', false);
  end if;
  if d.status in ('awaiting_chair','changes_requested','rejected','withdrawn') then
    return jsonb_build_object('ok', false, 'reason', 'not_open');
  end if;
  -- Already answered: only an explicit edit of the words and outcome, never its effects again.
  if d.status = 'answered' then
    if not editing then return jsonb_build_object('ok', false, 'reason', 'already_answered'); end if;
    update public.crisis_directives set outcome = p_outcome, reply = btrim(p_reply), answer_request_id = coalesce(rid, answer_request_id),
           drafting_member = null, drafting_at = null
     where id = p_directive;
    return jsonb_build_object('ok', true, 'edited', true, 'news_id', null, 'news_published', false);
  end if;
  -- 'later' (owner, 14 Dec 2026: "leave in the queue but reset timer"): the delegate gets the reply, the directive stays in the
  -- backroom queue (claimed stays claimed) and its queue timer starts again.
  update public.crisis_directives
     set outcome = p_outcome, reply = btrim(p_reply),
         status = case when p_outcome = 'clarify' then 'clarify'
                       when p_outcome = 'later' then case when d.status in ('queued','claimed') then d.status else 'queued' end
                       else 'answered' end,
         waiting_since = case when p_outcome = 'later' then now() else waiting_since end,
         answered_at = now(), answered_by = me.id, answer_request_id = rid,
         assigned_member_id = coalesce(assigned_member_id, me.id),
         drafting_member = null, drafting_at = null
   where id = p_directive;

  for e in select * from jsonb_array_elements(coalesce(p_effects -> 'resources', '[]'::jsonb)) loop
    if public.crisis_can(d.crisis_id, 'resources') then
      r := null;
      update public.crisis_resources set amount = amount + (e ->> 'delta')::numeric, updated_at = now()
       where id = (e ->> 'id')::uuid and crisis_id = d.crisis_id returning * into r;
      if r.id is not null then
        insert into public.crisis_resource_log(crisis_id, resource_id, delta, amount_after, reason, directive_id, member_id)
        values (d.crisis_id, r.id, (e ->> 'delta')::numeric, r.amount, 'Directive ' || coalesce(d.cabinet_no, d.no), d.id, me.id);
      end if;
    end if;
  end loop;

  -- Character status changes need the same power as editing characters.
  if public.crisis_is_director(d.crisis_id) or public.crisis_can(d.crisis_id, 'characters') then
    for e in select * from jsonb_array_elements(coalesce(p_effects -> 'characters', '[]'::jsonb)) loop
      if (e ->> 'status') in ('active','dead','arrested','missing','spare') then
        update public.crisis_characters set status = e ->> 'status', status_note = nullif(btrim(coalesce(e ->> 'status_note', '')), '')
         where id = (e ->> 'id')::uuid and crisis_id = d.crisis_id;
      end if;
    end loop;
  end if;

  perform set_config('crisis.batch', 'on', true);
  if public.crisis_can(d.crisis_id, 'units') then
    for e in select * from jsonb_array_elements(coalesce(p_effects -> 'units', '[]'::jsonb)) loop
      update public.crisis_units set lng = coalesce((e ->> 'lng')::double precision, lng), lat = coalesce((e ->> 'lat')::double precision, lat),
             strength = coalesce((e ->> 'strength')::int, strength)
       where id = (e ->> 'id')::uuid and crisis_id = d.crisis_id;
    end loop;
  end if;

  if public.crisis_can(d.crisis_id, 'map') then
    for e in select * from jsonb_array_elements(coalesce(p_effects -> 'regions', '[]'::jsonb)) loop
      insert into public.crisis_map_regions(crisis_id, region_key, owner_cabinet_id, updated_at)
      values (d.crisis_id, e ->> 'key', nullif(e ->> 'owner_cabinet_id', '')::uuid, now())
      on conflict (crisis_id, region_key) do update set owner_cabinet_id = excluded.owner_cabinet_id, updated_at = now();
    end loop;
  end if;

  if jsonb_typeof(p_effects -> 'map') = 'object' then
    mapres := public.crisis_apply_map_set(d.crisis_id, p_effects -> 'map');
  end if;
  perform public.crisis_notify_map_batch(d.crisis_id);

  if p_effects ? 'news' and coalesce(btrim(p_effects -> 'news' ->> 'title'), '') <> '' then
    insert into public.crisis_news(crisis_id, title, body, source_label, audience_cabinet_id, author_member_id, directive_id, banner_url, attachment_url, attachment_name)
    values (d.crisis_id, btrim(p_effects -> 'news' ->> 'title'), coalesce(nullif(btrim(p_effects -> 'news' ->> 'body'), ''), btrim(p_effects -> 'news' ->> 'title')),
            nullif(btrim(p_effects -> 'news' ->> 'source_label'), ''), nullif(p_effects -> 'news' ->> 'audience_cabinet_id', '')::uuid, me.id, d.id,
            nullif(p_effects -> 'news' ->> 'banner_url', ''), nullif(p_effects -> 'news' ->> 'attachment_url', ''), nullif(p_effects -> 'news' ->> 'attachment_name', ''))
    returning id into nid;
    select * into c from public.crises where id = d.crisis_id;
    needs := coalesce((c.settings ->> 'newsNeedsApproval')::boolean, true);
    if public.crisis_is_director(d.crisis_id) or (not needs and public.crisis_can(d.crisis_id, 'news')) then
      pub := public.crisis_publish_news(nid);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'news_id', nid, 'news_published', pub is not null, 'map', mapres);
end $function$;
