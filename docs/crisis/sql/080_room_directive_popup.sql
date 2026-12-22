-- 080 The chair's room directive pop-up (Peter, 22 Dec 2026). APPLIED 22 Dec 2026 (migration crisis_080_room_directive_popup).
-- 1. crisis_room_directives also returns the cabinet's colour and logo (the pop-up wears the backroom's design), when the directive last
--    changed (a directive sent again pops up again) and the chair's own note on one sent back or rejected.
-- 2. crisis_room_request_changes: "Request changes" from the room, the twin of crisis_chair_request_changes, proven by the chair password
--    like crisis_room_review_directive.
create or replace function public.crisis_room_directives(p_code text)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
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
    'cabinet_color', cab.color, 'cabinet_logo', cab.logo_url,
    'mode', coalesce(s ->> 'directiveVoting', 'decide'),
    'chair_approves', coalesce((s ->> 'chairApprovesCabinetDirectives')::boolean, true),
    'directives', coalesce((
      select jsonb_agg(x.j order by x.created_at desc) from (
        select d.created_at, jsonb_build_object(
          'id', d.id, 'no', d.no, 'cabinet_no', d.cabinet_no, 'kind', d.kind, 'title', d.title, 'body', d.body,
          'themes', d.themes, 'visibility', d.visibility, 'status', d.status, 'outcome', d.outcome,
          'reply', case when d.status = 'answered' and not d.covert then d.reply
                        when d.kind = 'committee' and d.status in ('changes_requested', 'rejected') then d.reply else null end,
          'covert', d.covert,
          'author_name', ch.name, 'author_picture', ch.picture_url,
          'coauthor_names', coalesce((select jsonb_agg(c2.name order by c2.name)
                                        from public.crisis_directive_coauthors ca
                                        join public.crisis_characters c2 on c2.id = ca.character_id
                                       where ca.directive_id = d.id), '[]'::jsonb),
          'created_at', d.created_at, 'updated_at', d.updated_at, 'answered_at', d.answered_at) j
          from public.crisis_directives d
          left join public.crisis_characters ch on ch.id = d.author_character_id
         where d.crisis_id = cab.crisis_id
           and d.status not in ('withdrawn', 'awaiting_coauthors')
           and ((d.kind = 'committee' and d.cabinet_id = cab.id)
             or (d.kind <> 'committee' and d.visibility = 'public' and coalesce(ch.cabinet_id, d.cabinet_id) = cab.id))
         order by d.created_at desc limit 200
      ) x), '[]'::jsonb));
end $function$;

create or replace function public.crisis_room_request_changes(p_code text, p_directive uuid, p_note text default null)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare room_id uuid; cab public.crisis_cabinets; d record; chair_member uuid; note text;
begin
  select c.id into room_id from public.committees c where upper(c.code) = upper(btrim(coalesce(p_code, ''))) limit 1;
  if room_id is null then return jsonb_build_object('ok', false, 'reason', 'not_crisis'); end if;
  select cb.* into cab from public.crisis_cabinets cb
    join public.conference_committees cc on cc.id = cb.conference_committee_id
   where cc.session_id = room_id order by cb.created_at limit 1;
  if cab.id is null then return jsonb_build_object('ok', false, 'reason', 'not_crisis'); end if;
  if not public.is_session_chair(room_id) then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  if length(coalesce(p_note, '')) > 2000 then return jsonb_build_object('ok', false, 'reason', 'note_too_long'); end if;
  select * into d from public.crisis_directives where id = p_directive and crisis_id = cab.crisis_id
     and kind = 'committee' and cabinet_id = cab.id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if d.status <> 'awaiting_chair' then return jsonb_build_object('ok', true, 'already', true, 'status', d.status); end if;
  select m.id into chair_member from public.crisis_members m
   where m.crisis_id = cab.crisis_id and m.role = 'chair' and m.cabinet_id = cab.id order by m.created_at, m.id limit 1;
  note := nullif(btrim(coalesce(p_note, '')), '');
  perform set_config('crisis.review_actor', coalesce(chair_member::text, ''), true);
  update public.crisis_directives
     set status = 'changes_requested', reply = note, answered_by = chair_member, assigned_member_id = null
   where id = p_directive;
  perform set_config('crisis.review_actor', '', true);
  insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
  values (d.crisis_id, d.author_member_id, 'directive_answer', 'Your chair asked for changes: ' || left(d.title, 160),
          left(coalesce(note, 'Edit it and send it again.'), 600), '?d=' || d.id, d.id);
  return jsonb_build_object('ok', true, 'already', false, 'status', 'changes_requested');
end $function$;
revoke all on function public.crisis_room_request_changes(text, uuid, text) from public;
grant execute on function public.crisis_room_request_changes(text, uuid, text) to anon, authenticated, service_role;
