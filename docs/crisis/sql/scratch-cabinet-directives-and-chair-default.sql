-- Owner, 4 Dec 2026. Two changes, applied together. APPLIED 4 Dec 2026 (migration crisis_cabinet_directives_and_chair_default, Peter's go).
-- 1. Chairs see every directive of their cabinet BY DEFAULT: settings.chairReadsPersonal missing now reads as ON (the Crisis Director
--    can still switch it off). Only the coalesce default changes in directives_read.
-- 2. Delegates read their cabinet's cabinet directives (any status but withdrawn and awaiting co-authors, approved or not), through one
--    SECURITY DEFINER read, so the delegate's own directive lists (listDirectives) are untouched.

alter policy directives_read on public.crisis_directives using (
  ((crisis_is_staff(crisis_id) AND (status <> 'awaiting_coauthors'::text)
    AND ((status <> ALL (ARRAY['awaiting_chair'::text, 'changes_requested'::text, 'rejected'::text])) OR crisis_is_director(crisis_id))
    AND (crisis_can(crisis_id, 'seeAll'::text) OR (assigned_member_id = (crisis_me(crisis_id)).id) OR (assigned_member_id IS NULL)))
  OR (author_member_id = (crisis_me(crisis_id)).id)
  OR crisis_is_coauthor(id, crisis_id)
  OR ((crisis_role(crisis_id) = 'chair'::text) AND (status <> 'awaiting_coauthors'::text)
    AND ((cabinet_id IS NULL) OR (cabinet_id = crisis_my_cabinet(crisis_id)))
    AND ((kind = ANY (ARRAY['committee'::text, 'communique'::text, 'press_release'::text]))
      OR COALESCE((SELECT ((c.settings ->> 'chairReadsPersonal'::text))::boolean FROM crises c WHERE c.id = crisis_directives.crisis_id), true))))
);

create or replace function public.crisis_cabinet_directives(p_crisis uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  cab uuid;
begin
  if crisis_role(p_crisis) is distinct from 'delegate' then return '[]'::jsonb; end if;
  cab := crisis_my_cabinet(p_crisis);
  if cab is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id, 'crisis_id', d.crisis_id, 'no', d.no, 'cabinet_no', d.cabinet_no, 'kind', d.kind, 'cabinet_id', d.cabinet_id,
      'author_member_id', d.author_member_id, 'author_character_id', d.author_character_id, 'title', d.title, 'receiver', d.receiver,
      'themes', d.themes, 'body', d.body, 'resources_used', d.resources_used, 'goal', d.goal, 'affects', d.affects, 'covert', d.covert,
      'visibility', d.visibility, 'status', d.status, 'outcome', d.outcome, 'reply', d.reply, 'assigned_member_id', null,
      'claimed_at', null, 'answered_at', d.answered_at, 'answered_by', null, 'waiting_since', d.waiting_since,
      'word_count', d.word_count, 'created_at', d.created_at, 'updated_at', d.updated_at
    ) order by d.created_at desc)
    from crisis_directives d
    where d.crisis_id = p_crisis and d.kind = 'committee' and d.cabinet_id = cab
      and d.status not in ('withdrawn', 'awaiting_coauthors')
  ), '[]'::jsonb);
end $$;

revoke all on function public.crisis_cabinet_directives(uuid) from public;
grant execute on function public.crisis_cabinet_directives(uuid) to anon, authenticated;
