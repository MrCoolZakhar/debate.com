-- 063_staff_notices_cabinet_and_assigned.sql
-- 14 Dec 2026. APPLIED.
-- Migration: crisis_staff_notices_cabinet_and_assigned (tested first in one rolled-back block on the test crisis a752264b-...).
--
-- Owner's words (review round 1): "only cabinet directives get notifications and any that are handed to them".
--
-- Staff (director, assistant director, backroomers) are told about:
--   1. a NEW CABINET directive (kind 'committee') reaching the backroom (insert straight to the queue, a joint one released, or a chair
--      approving it: "New directive No. N"), and
--   2. a directive HANDED to them by another staff member ("Handed to you: ...").
-- They are no longer told about every new personal directive, and the automatic assignment of a personal directive to the character's
-- owner (no staff member did it) sends nothing. Every other notice (delegates', authors', chairs', answers, notes) is unchanged.

create or replace function public.crisis_notify_directive()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare label text; target uuid; actor uuid; approving boolean; by_staff boolean;
begin
  if tg_op = 'INSERT' then
    if new.status = 'awaiting_coauthors' then
      null;
    elsif new.status = 'awaiting_chair' then
      insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
      select new.crisis_id, m.id, 'directive_new', 'Cabinet directive for your approval: ' || left(new.title, 120),
             (select name from public.crisis_characters where id = new.author_character_id), '?d=' || new.id, new.id
        from public.crisis_members m where m.crisis_id = new.crisis_id and m.role = 'chair' and m.cabinet_id = new.cabinet_id;
    elsif new.kind = 'committee' then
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
    -- Handed over by a staff member (not the automatic assignment of a delegate's directive to their character's owner).
    by_staff := actor is not null and exists (select 1 from public.crisis_members s where s.id = actor and s.role in ('director', 'assistant_director', 'backroomer'));
    if (approving or by_staff)
       and new.assigned_member_id is distinct from actor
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

-- A joint directive released to the backroom: only a cabinet one tells staff.
create or replace function public._crisis_release_joint(p_directive uuid)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare d record; owner uuid; target uuid;
begin
  select * into d from public.crisis_directives where id = p_directive for update;
  if d.status <> 'awaiting_coauthors' then return false; end if;
  if exists (select 1 from public.crisis_directive_coauthors where directive_id = p_directive and status = 'pending') then return false; end if;
  select owner_member_id into owner from public.crisis_characters where id = d.author_character_id;
  update public.crisis_directives set status = 'queued', assigned_member_id = owner, waiting_since = now() where id = p_directive;
  target := coalesce(owner, public.crisis_fallback_staff(d.crisis_id, d.author_character_id));
  if target is not null and d.kind = 'committee' then
    insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
    values (d.crisis_id, target, 'directive_new', 'New directive No. ' || coalesce(d.cabinet_no, d.no) || ': ' || left(d.title, 120),
            (select name from public.crisis_characters where id = d.author_character_id), 'directives?d=' || d.id, d.id);
  end if;
  insert into public.crisis_notifications(crisis_id, member_id, kind, title, link, ref_id)
  values (d.crisis_id, d.author_member_id, 'directive_note', left('Sent to the backroom: ' || d.title, 200), '?d=' || d.id, d.id);
  return true;
end $function$;
