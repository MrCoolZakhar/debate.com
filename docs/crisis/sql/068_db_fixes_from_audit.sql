-- 068_db_fixes_from_audit.sql
-- 14 Dec 2026. APPLIED. Migration: crisis_db_fixes_from_audit, tested first in one rolled-back block.
-- A. Indexes on the crisis foreign keys the advisors listed as unindexed (plain CREATE INDEX: the tables are small, the biggest is
--    crisis_directives at 1.5 MB). Lookups by member, cabinet, character and crisis were sequential scans.
-- B. crisis_enable refuses a committee whose type is not 'crisis' (crisis_not_a_crisis_committee) and a crisis name with a test word
--    (crisis_name_is_test, the words of conference_is_test plus sample, dummy, fake, placeholder, lorem, asdf, qwert). An already
--    enabled committee still answers as before. Sentences are in RPC_MESSAGES in src/lib/crisis/api.ts.
-- C. crisis_issue_code is dropped (personal codes are not made any more; nothing calls it).
-- D. crisis_prune() + cron crisis-prune (03:40 UTC daily): read notifications older than 60 days and login failures older than 7 days.

-- A
create index if not exists crisis_directives_cabinet_id_idx on public.crisis_directives (cabinet_id);
create index if not exists crisis_directives_assigned_member_id_idx on public.crisis_directives (assigned_member_id);
create index if not exists crisis_directives_author_character_id_idx on public.crisis_directives (author_character_id);
create index if not exists crisis_directives_answered_by_idx on public.crisis_directives (answered_by);
create index if not exists crisis_directives_drafting_member_idx on public.crisis_directives (drafting_member);
create index if not exists crisis_members_user_id_idx on public.crisis_members (user_id);
create index if not exists crisis_members_cabinet_id_idx on public.crisis_members (cabinet_id);
create index if not exists crisis_members_character_id_idx on public.crisis_members (character_id);
create index if not exists crisis_news_audience_cabinet_id_idx on public.crisis_news (audience_cabinet_id);
create index if not exists crisis_news_author_member_id_idx on public.crisis_news (author_member_id);
create index if not exists crisis_news_directive_id_idx on public.crisis_news (directive_id);
create index if not exists crisis_news_published_by_idx on public.crisis_news (published_by);
create index if not exists crisis_cabinets_crisis_id_idx on public.crisis_cabinets (crisis_id);
create index if not exists crisis_characters_cabinet_id_idx on public.crisis_characters (cabinet_id);
create index if not exists crisis_characters_owner_member_id_idx on public.crisis_characters (owner_member_id);
create index if not exists crisis_directive_notes_member_id_idx on public.crisis_directive_notes (member_id);
create index if not exists crisis_backroom_messages_author_member_id_idx on public.crisis_backroom_messages (author_member_id);
create index if not exists crisis_backroom_messages_character_id_idx on public.crisis_backroom_messages (character_id);
create index if not exists crisis_backroom_messages_to_member_id_idx on public.crisis_backroom_messages (to_member_id);
create index if not exists crisis_backroom_message_reads_crisis_id_idx on public.crisis_backroom_message_reads (crisis_id);
create index if not exists crisis_backroom_message_reads_character_id_idx on public.crisis_backroom_message_reads (character_id);
create index if not exists crisis_messages_from_member_id_idx on public.crisis_messages (from_member_id);
create index if not exists crisis_messages_from_character_id_idx on public.crisis_messages (from_character_id);
create index if not exists crisis_messages_to_character_id_idx on public.crisis_messages (to_character_id);
create index if not exists crisis_messages_decided_by_idx on public.crisis_messages (decided_by);
create index if not exists crisis_meetings_requested_by_member_idx on public.crisis_meetings (requested_by_member);
create index if not exists crisis_meetings_requested_by_character_idx on public.crisis_meetings (requested_by_character);
create index if not exists crisis_meetings_decided_by_idx on public.crisis_meetings (decided_by);
create index if not exists crisis_meeting_responses_crisis_id_idx on public.crisis_meeting_responses (crisis_id);
create index if not exists crisis_meeting_responses_character_id_idx on public.crisis_meeting_responses (character_id);
create index if not exists crisis_resources_crisis_id_idx on public.crisis_resources (crisis_id);
create index if not exists crisis_resources_cabinet_id_idx on public.crisis_resources (cabinet_id);
create index if not exists crisis_resources_character_id_idx on public.crisis_resources (character_id);
create index if not exists crisis_resource_log_crisis_id_idx on public.crisis_resource_log (crisis_id);
create index if not exists crisis_resource_log_resource_id_idx on public.crisis_resource_log (resource_id);
create index if not exists crisis_resource_log_member_id_idx on public.crisis_resource_log (member_id);
create index if not exists crisis_resource_log_directive_id_idx on public.crisis_resource_log (directive_id);
create index if not exists crisis_resource_types_crisis_id_idx on public.crisis_resource_types (crisis_id);
create index if not exists crisis_shapes_crisis_id_idx on public.crisis_shapes (crisis_id);
create index if not exists crisis_units_crisis_id_idx on public.crisis_units (crisis_id);
create index if not exists crisis_map_log_member_id_idx on public.crisis_map_log (member_id);
create index if not exists crisis_staff_invites_invited_user_id_idx on public.crisis_staff_invites (invited_user_id);
create index if not exists crisis_staff_invites_member_id_idx on public.crisis_staff_invites (member_id);
create index if not exists crisis_character_players_character_id_idx on public.crisis_character_players (character_id);
create index if not exists crisis_character_secrets_crisis_id_idx on public.crisis_character_secrets (crisis_id);
-- for the daily prune
create index if not exists crisis_login_failures_at_idx on public.crisis_login_failures (at);
create index if not exists crisis_notifications_read_created_idx on public.crisis_notifications (created_at) where read_at is not null;

-- B
create or replace function public.crisis_enable(p_conference_committee uuid, p_package text default 'full'::text, p_name text default null::text)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare cc record; base text; s text; n int := 1; cid uuid; existing uuid; v_name text;
begin
  select * into cc from public.conference_committees where id = p_conference_committee;
  if not found then raise exception 'crisis_not_found' using errcode = 'P0002'; end if;
  if not public.is_conference_organizer(cc.conference_id) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  select crisis_id into existing from public.crisis_cabinets where conference_committee_id = p_conference_committee;
  if existing is not null then
    return jsonb_build_object('ok', true, 'crisis_id', existing, 'created', false,
      'slug', (select slug from public.crises where id = existing));
  end if;
  if cc.committee_type is distinct from 'crisis' then raise exception 'crisis_not_a_crisis_committee' using errcode = '22023'; end if;
  v_name := coalesce(nullif(btrim(p_name), ''), cc.name);
  if v_name ~* '(^|[^a-z0-9])(test(ing)?|qa|demo|sample|dummy|fake|placeholder)([^a-z0-9]|$)|lorem|asdf|qwert' then
    raise exception 'crisis_name_is_test' using errcode = '22023';
  end if;
  if not public.crisis_can_create() then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  base := lower(regexp_replace(coalesce(nullif(btrim(cc.abbreviation), ''), cc.name), '[^A-Za-z0-9]+', '-', 'g'));
  base := btrim(left(base, 50), '-');
  if base = '' then base := 'crisis'; end if;
  s := base;
  while exists (select 1 from public.crises where conference_id = cc.conference_id and slug = s) loop
    n := n + 1; s := base || '-' || n;
  end loop;
  insert into public.crises(conference_id, slug, name, package)
  values (cc.conference_id, s, v_name, case when p_package in ('basic','full') then p_package else 'full' end)
  returning id into cid;
  insert into public.crisis_cabinets(crisis_id, conference_committee_id, name, short_name)
  values (cid, cc.id, cc.name, nullif(btrim(cc.abbreviation), ''));
  return jsonb_build_object('ok', true, 'crisis_id', cid, 'created', true, 'slug', s);
end $function$;

-- C
drop function if exists public.crisis_issue_code(uuid);

-- D
create or replace function public.crisis_prune()
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare a int; b int;
begin
  delete from public.crisis_notifications where read_at is not null and created_at < now() - interval '60 days';
  get diagnostics a = row_count;
  delete from public.crisis_login_failures where at < now() - interval '7 days';
  get diagnostics b = row_count;
  return jsonb_build_object('notifications_removed', a, 'login_failures_removed', b);
end $function$;
revoke all on function public.crisis_prune() from public, anon, authenticated;
select cron.schedule('crisis-prune', '40 3 * * *', 'select public.crisis_prune()');
