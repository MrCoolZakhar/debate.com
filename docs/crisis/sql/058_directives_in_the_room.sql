-- 058_directives_in_the_room.sql
-- 14 Dec 2026. APPLIED (migration crisis_directives_in_the_room, owner: "Yes, apply 058"), after a rolled-back test.
--
-- Why: a cabinet's chair sits in the live session room (/chair/[code]) and is not a crisis member there; they are proven
-- by the session headers (is_session_chair: x-chair-suffix against committees.settings->>'chairJoinSuffix'). This lets the
-- room show the cabinet's directives and lets the chair approve or reject one awaiting_chair, without a crisis login.
-- It also lets delegates see their own cabinet's public personal and joint directives.
--
-- 1. _crisis_review_directive_core: the one body of "chair approves / rejects", shared by both entry points so they cannot drift.
-- 2. crisis_chair_review_directive: same signature, permissions and behaviour, now calls the core.
-- 3. crisis_room_directives(p_code): the room's read (chair only).
-- 4. crisis_room_review_directive(p_code, ...): the room's approve / reject (chair only).
-- 5. crisis_cabinet_directives(p_crisis): also returns the own cabinet's public personal / joint directives.
-- The setting directiveVoting ('decide' | 'vote') lives in crises.settings (no DDL); absent = 'decide'.
-- chairApprovesCabinetDirectives (boolean, default true) is read the same way and only reported to the room.
-- Notifications: all come from the existing triggers on crisis_directives (crisis_notify_directive); the core only updates rows.

-- 1. Shared core (internal: nobody can call it directly) ----------------------------------------------------------------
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
  return true;
end $function$;
revoke all on function public._crisis_review_directive_core(uuid, boolean, text, uuid, text) from public, anon, authenticated;

-- 2. The existing crisis path: identical signature, permissions and behaviour -----------------------------------------------
create or replace function public.crisis_chair_review_directive(p_directive uuid, p_approve boolean, p_note text default null)
returns boolean
language plpgsql security definer set search_path to 'public'
as $function$
declare d record; me public.crisis_members;
begin
  select * into d from public.crisis_directives where id = p_directive for update;
  if not found then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  me := public.crisis_me(d.crisis_id);
  if not (public.crisis_is_director(d.crisis_id) or (me.role = 'chair' and me.cabinet_id is not distinct from d.cabinet_id)) then
    raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  return public._crisis_review_directive_core(p_directive, p_approve, p_note, me.id, 'From the chair');
end $function$;

-- 3. The room's read ---------------------------------------------------------------------------------------------------------
create or replace function public.crisis_room_directives(p_code text)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare room_id uuid; cab public.crisis_cabinets; s jsonb;
begin
  select c.id into room_id from public.committees c where upper(c.code) = upper(btrim(coalesce(p_code, ''))) limit 1;
  if room_id is null then return jsonb_build_object('ok', false, 'reason', 'not_crisis'); end if;
  select cb.* into cab from public.crisis_cabinets cb
    join public.conference_committees cc on cc.id = cb.conference_committee_id
   where cc.session_id = room_id order by cb.created_at limit 1;
  if cab.id is null then return jsonb_build_object('ok', false, 'reason', 'not_crisis'); end if;
  if not public.is_session_chair(room_id) then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  select settings into s from public.crises where id = cab.crisis_id;
  return jsonb_build_object(
    'ok', true, 'crisis_id', cab.crisis_id, 'cabinet_id', cab.id, 'cabinet_name', cab.name,
    'mode', coalesce(s ->> 'directiveVoting', 'decide'),
    'chair_approves', coalesce((s ->> 'chairApprovesCabinetDirectives')::boolean, true),
    'directives', coalesce((
      select jsonb_agg(x.j order by x.created_at desc) from (
        select d.created_at, jsonb_build_object(
          'id', d.id, 'no', d.no, 'cabinet_no', d.cabinet_no, 'kind', d.kind, 'title', d.title, 'body', d.body,
          'themes', d.themes, 'visibility', d.visibility, 'status', d.status, 'outcome', d.outcome,
          'reply', case when d.status = 'answered' and not d.covert then d.reply else null end,
          'covert', d.covert,
          'author_name', ch.name, 'author_picture', ch.picture_url,
          'coauthor_names', coalesce((select jsonb_agg(c2.name order by c2.name)
                                        from public.crisis_directive_coauthors ca
                                        join public.crisis_characters c2 on c2.id = ca.character_id
                                       where ca.directive_id = d.id), '[]'::jsonb),
          'created_at', d.created_at, 'answered_at', d.answered_at) j
          from public.crisis_directives d
          left join public.crisis_characters ch on ch.id = d.author_character_id
         where d.crisis_id = cab.crisis_id
           and d.status not in ('withdrawn', 'awaiting_coauthors')
           and ((d.kind = 'committee' and d.cabinet_id = cab.id)
             or (d.kind <> 'committee' and d.visibility = 'public' and coalesce(ch.cabinet_id, d.cabinet_id) = cab.id))
         order by d.created_at desc limit 200
      ) x), '[]'::jsonb));
end $function$;
grant execute on function public.crisis_room_directives(text) to anon, authenticated;
revoke execute on function public.crisis_room_directives(text) from public;

-- 4. The room's approve / reject ----------------------------------------------------------------------------------------------
create or replace function public.crisis_room_review_directive(
  p_code text, p_directive uuid, p_approve boolean, p_note text default null)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare room_id uuid; cab public.crisis_cabinets; d record; chair_member uuid; done boolean; st text;
begin
  select c.id into room_id from public.committees c where upper(c.code) = upper(btrim(coalesce(p_code, ''))) limit 1;
  if room_id is null then return jsonb_build_object('ok', false, 'reason', 'not_crisis'); end if;
  select cb.* into cab from public.crisis_cabinets cb
    join public.conference_committees cc on cc.id = cb.conference_committee_id
   where cc.session_id = room_id order by cb.created_at limit 1;
  if cab.id is null then return jsonb_build_object('ok', false, 'reason', 'not_crisis'); end if;
  if not public.is_session_chair(room_id) then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  if p_approve is null then return jsonb_build_object('ok', false, 'reason', 'bad_request'); end if;
  if length(coalesce(p_note, '')) > 2000 then return jsonb_build_object('ok', false, 'reason', 'note_too_long'); end if;
  select * into d from public.crisis_directives where id = p_directive and crisis_id = cab.crisis_id
     and kind = 'committee' and cabinet_id = cab.id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if d.status <> 'awaiting_chair' then return jsonb_build_object('ok', true, 'already', true, 'status', d.status); end if;
  select m.id into chair_member from public.crisis_members m
   where m.crisis_id = cab.crisis_id and m.role = 'chair' and m.cabinet_id = cab.id order by m.created_at, m.id limit 1;
  done := public._crisis_review_directive_core(p_directive, p_approve, p_note, chair_member, 'From the chair (in the room)');
  select status into st from public.crisis_directives where id = p_directive;
  if not done then return jsonb_build_object('ok', true, 'already', true, 'status', st); end if;
  return jsonb_build_object('ok', true, 'already', false, 'status', st);
end $function$;
grant execute on function public.crisis_room_review_directive(text, uuid, boolean, text) to anon, authenticated;
revoke execute on function public.crisis_room_review_directive(text, uuid, boolean, text) from public;

-- 5. Delegates: own cabinet's directives, plus its public personal / joint ones ------------------------------------------------
-- Existing rows and shape unchanged. The added rows hide goal, resources, affects and the author member, and show the reply only
-- when answered and not covert.
create or replace function public.crisis_cabinet_directives(p_crisis uuid)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare cab uuid;
begin
  if crisis_role(p_crisis) is distinct from 'delegate' then return '[]'::jsonb; end if;
  cab := crisis_my_cabinet(p_crisis);
  if cab is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(x.j order by x.created_at desc) from (
      select d.created_at, jsonb_build_object(
        'id', d.id, 'crisis_id', d.crisis_id, 'no', d.no, 'cabinet_no', d.cabinet_no, 'kind', d.kind, 'cabinet_id', d.cabinet_id,
        'author_member_id', d.author_member_id, 'author_character_id', d.author_character_id, 'title', d.title, 'receiver', d.receiver,
        'themes', d.themes, 'body', d.body, 'resources_used', d.resources_used, 'goal', d.goal, 'affects', d.affects, 'covert', d.covert,
        'visibility', d.visibility, 'status', d.status, 'outcome', d.outcome, 'reply', d.reply, 'assigned_member_id', null,
        'claimed_at', null, 'answered_at', d.answered_at, 'answered_by', null, 'waiting_since', d.waiting_since,
        'word_count', d.word_count, 'created_at', d.created_at, 'updated_at', d.updated_at
      ) j
      from crisis_directives d
      where d.crisis_id = p_crisis and d.kind = 'committee' and d.cabinet_id = cab
        and d.status not in ('withdrawn', 'awaiting_coauthors')
      union all
      select d.created_at, jsonb_build_object(
        'id', d.id, 'crisis_id', d.crisis_id, 'no', d.no, 'cabinet_no', d.cabinet_no, 'kind', d.kind, 'cabinet_id', coalesce(ch.cabinet_id, d.cabinet_id),
        'author_member_id', null, 'author_character_id', d.author_character_id, 'title', d.title, 'receiver', d.receiver,
        'themes', d.themes, 'body', d.body, 'resources_used', null, 'goal', null, 'affects', null, 'covert', d.covert,
        'visibility', d.visibility, 'status', d.status, 'outcome', d.outcome,
        'reply', case when d.status = 'answered' and not d.covert then d.reply else null end, 'assigned_member_id', null,
        'claimed_at', null, 'answered_at', d.answered_at, 'answered_by', null, 'waiting_since', null,
        'word_count', d.word_count, 'created_at', d.created_at, 'updated_at', d.updated_at
      ) j
      from crisis_directives d
      left join crisis_characters ch on ch.id = d.author_character_id
      where d.crisis_id = p_crisis and d.kind <> 'committee' and d.visibility = 'public'
        and coalesce(ch.cabinet_id, d.cabinet_id) = cab
        and d.status not in ('withdrawn', 'awaiting_coauthors')
    ) x), '[]'::jsonb);
end $function$;
