-- 069: the demo crisis (crises.is_demo) is open to every signed-in visitor, who all share it (like Master of Disaster's demo).
-- Peter, 15 Dec 2026: keep what visitors can type clean, and expect a rush on 24 Dec.
--  1. Words: every text a visitor can type in the demo (crisis tables and the demo's live rooms) is refused when it has a swear
--     word (text_has_rude, site_rude_terms) or a slur (text_has_slur). 'crisis_demo_text_not_allowed'. Real crises are untouched.
--  2. Pace: a visitor can add at most 40 rows in 10 minutes to the demo's typed tables. 'crisis_demo_slow_down'.
-- Emails were already impossible in the demo (trigger crisis_staff_invites_demo, 'crisis_demo_no_email').

create table if not exists public.crisis_demo_writes (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists crisis_demo_writes_user_at on public.crisis_demo_writes (user_id, at);
alter table public.crisis_demo_writes enable row level security; -- no policies: only the trigger writes it

create or replace function public._crisis_demo_text_bad(p text) returns boolean
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select coalesce(p, '') <> '' and (public.text_has_rude(left(p, 20000)) or public.text_has_slur(left(p, 20000)));
$$;

-- Crisis tables. Trigger arguments: the text columns to check; the first argument 'pace' also counts inserts.
create or replace function public._crisis_demo_text_guard() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  cols text[] := array(select unnest(tg_argv)); -- tg_argv counts from 0; this list counts from 1
  pace boolean := false;
  v_new text; v_old text; n int;
begin
  if not public.crisis_is_demo(new.crisis_id) then return new; end if;
  if cols[1] = 'pace' then pace := true; cols := cols[2:]; end if;
  select string_agg(value, ' ') into v_new from jsonb_each_text(to_jsonb(new)) where key = any(cols);
  if tg_op = 'UPDATE' then
    select string_agg(value, ' ') into v_old from jsonb_each_text(to_jsonb(old)) where key = any(cols);
  end if;
  if v_new is distinct from v_old and public._crisis_demo_text_bad(v_new) then
    raise exception 'crisis_demo_text_not_allowed' using errcode = '23514';
  end if;
  if pace and tg_op = 'INSERT' and auth.uid() is not null then
    select count(*) into n from public.crisis_demo_writes where user_id = auth.uid() and at > now() - interval '10 minutes';
    if n >= 40 then raise exception 'crisis_demo_slow_down' using errcode = '54000'; end if;
    insert into public.crisis_demo_writes (user_id) values (auth.uid());
    if n = 0 then delete from public.crisis_demo_writes where user_id = auth.uid() and at < now() - interval '1 hour'; end if;
  end if;
  return new;
end $$;

-- The demo's live rooms (the cabinets' session rooms). Argument 1: the column holding the committee id; the rest: text columns.
create or replace function public._crisis_demo_room(p_committee uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.conference_committees cc
                   join public.crisis_cabinets cb on cb.conference_committee_id = cc.id
                   join public.crises c on c.id = cb.crisis_id
                  where cc.session_id = p_committee and c.is_demo);
$$;

create or replace function public._crisis_demo_room_text_guard() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  j jsonb := to_jsonb(new);
  cols text[] := (array(select unnest(tg_argv)))[2:];
  v_new text; v_old text;
begin
  if tg_table_name = 'messages' and coalesce(j ->> 'sender', '') like '\_\_%' then return new; end if; -- ledger and system rows
  select string_agg(value, ' ') into v_new from jsonb_each_text(j) where key = any(cols);
  if coalesce(v_new, '') = '' then return new; end if;
  if tg_op = 'UPDATE' then
    select string_agg(value, ' ') into v_old from jsonb_each_text(to_jsonb(old)) where key = any(cols);
    if v_new is not distinct from v_old then return new; end if;
  end if;
  if public._crisis_demo_room((j ->> tg_argv[0])::uuid) and public._crisis_demo_text_bad(v_new) then
    raise exception 'crisis_demo_text_not_allowed' using errcode = '23514';
  end if;
  return new;
end $$;

-- Crisis tables (paced = visitors add these by typing).
drop trigger if exists zz_demo_text on public.crisis_directives;
create trigger zz_demo_text before insert or update on public.crisis_directives
  for each row execute function public._crisis_demo_text_guard('pace', 'title', 'body', 'receiver', 'resources_used', 'goal', 'affects', 'reply', 'outcome');
drop trigger if exists zz_demo_text on public.crisis_directive_notes;
create trigger zz_demo_text before insert or update on public.crisis_directive_notes
  for each row execute function public._crisis_demo_text_guard('pace', 'body');
drop trigger if exists zz_demo_text on public.crisis_backroom_messages;
create trigger zz_demo_text before insert or update on public.crisis_backroom_messages
  for each row execute function public._crisis_demo_text_guard('pace', 'body');
drop trigger if exists zz_demo_text on public.crisis_messages;
create trigger zz_demo_text before insert or update on public.crisis_messages
  for each row execute function public._crisis_demo_text_guard('pace', 'body');
drop trigger if exists zz_demo_text on public.crisis_news;
create trigger zz_demo_text before insert or update on public.crisis_news
  for each row execute function public._crisis_demo_text_guard('pace', 'title', 'body', 'source_label');
drop trigger if exists zz_demo_text on public.crisis_meetings;
create trigger zz_demo_text before insert or update on public.crisis_meetings
  for each row execute function public._crisis_demo_text_guard('pace', 'intention', 'wanted_time', 'staff_note', 'outcome_note');
drop trigger if exists zz_demo_text on public.crisis_meeting_responses;
create trigger zz_demo_text before insert or update on public.crisis_meeting_responses
  for each row execute function public._crisis_demo_text_guard('pace', 'response');
drop trigger if exists zz_demo_text on public.crisis_units;
create trigger zz_demo_text before insert or update on public.crisis_units
  for each row execute function public._crisis_demo_text_guard('pace', 'name', 'note', 'custom_type', 'details');
drop trigger if exists zz_demo_text on public.crisis_shapes;
create trigger zz_demo_text before insert or update on public.crisis_shapes
  for each row execute function public._crisis_demo_text_guard('pace', 'label', 'description');
-- Crisis tables (words only).
drop trigger if exists zz_demo_text on public.crisis_characters;
create trigger zz_demo_text before insert or update on public.crisis_characters
  for each row execute function public._crisis_demo_text_guard('name', 'title', 'bio', 'powers', 'location', 'status_note');
drop trigger if exists zz_demo_text on public.crisis_character_secrets;
create trigger zz_demo_text before insert or update on public.crisis_character_secrets
  for each row execute function public._crisis_demo_text_guard('goals', 'staff_notes');
drop trigger if exists zz_demo_text on public.crisis_cabinets;
create trigger zz_demo_text before insert or update on public.crisis_cabinets
  for each row execute function public._crisis_demo_text_guard('name', 'short_name', 'directives_paused_note');
drop trigger if exists zz_demo_text on public.crisis_resource_types;
create trigger zz_demo_text before insert or update on public.crisis_resource_types
  for each row execute function public._crisis_demo_text_guard('name', 'unit');
drop trigger if exists zz_demo_text on public.crisis_resource_log;
create trigger zz_demo_text before insert or update on public.crisis_resource_log
  for each row execute function public._crisis_demo_text_guard('reason');
drop trigger if exists zz_demo_text on public.crisis_members;
create trigger zz_demo_text before insert on public.crisis_members
  for each row execute function public._crisis_demo_text_guard('display_name');
drop trigger if exists zz_demo_text_upd on public.crisis_members;
create trigger zz_demo_text_upd before update on public.crisis_members
  for each row when (new.display_name is distinct from old.display_name)
  execute function public._crisis_demo_text_guard('display_name');

-- The demo's live rooms: chat, papers, the topic, seat names. Updates fire only when the checked text changed (rooms update often).
drop trigger if exists zz_crisis_demo_text on public.messages;
create trigger zz_crisis_demo_text before insert on public.messages
  for each row execute function public._crisis_demo_room_text_guard('committee_id', 'content');
drop trigger if exists zz_crisis_demo_text on public.documents;
create trigger zz_crisis_demo_text before insert on public.documents
  for each row execute function public._crisis_demo_room_text_guard('committee_id', 'title', 'file_name');
drop trigger if exists zz_crisis_demo_text_upd on public.documents;
create trigger zz_crisis_demo_text_upd before update on public.documents
  for each row when (new.title is distinct from old.title or new.file_name is distinct from old.file_name)
  execute function public._crisis_demo_room_text_guard('committee_id', 'title', 'file_name');
drop trigger if exists zz_crisis_demo_text on public.delegates;
create trigger zz_crisis_demo_text before insert on public.delegates
  for each row execute function public._crisis_demo_room_text_guard('committee_id', 'country');
drop trigger if exists zz_crisis_demo_text_upd on public.delegates;
create trigger zz_crisis_demo_text_upd before update on public.delegates
  for each row when (new.country is distinct from old.country)
  execute function public._crisis_demo_room_text_guard('committee_id', 'country');
drop trigger if exists zz_crisis_demo_text on public.committees;
create trigger zz_crisis_demo_text before update on public.committees
  for each row when (new.topic is distinct from old.topic)
  execute function public._crisis_demo_room_text_guard('id', 'topic');
