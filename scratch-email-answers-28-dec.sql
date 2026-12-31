-- Peter's answers of 28 Dec 2026 to the list of open email points.
-- 1. Questions: the first one goes to the whole team; from then on to whoever answers; until somebody has, to the main organiser.
-- 2. Unfinished applications: two reminders, then one last email three days before applications close.
-- 3. The same confirmation is never sent twice by itself within two weeks.
-- 4. Gift subject without a name.   8. The new welcome goes to half of the new people, and we keep count.

-- ── 1. Questions ───────────────────────────────────────────────────────────
create or replace function public.question_email_people(p_conference uuid)
returns setof uuid language plpgsql stable security definer set search_path to 'public','pg_temp' as $f$
declare v_ok uuid[]; v_ans uuid[]; v_owner uuid;
begin
  select array_agg(co.user_id) into v_ok from conference_organizers co join profiles p on p.id = co.user_id
   where co.conference_id = p_conference and p.email is not null and coalesce(p.notify_email_reminders, true)
     and not email_address_failed(p.email);
  select array_agg(distinct m.sender_user_id) into v_ans
    from conference_requests r join conference_request_messages m on m.request_id = r.id
   where r.conference_id = p_conference and r.kind = 'question' and m.is_organizer and m.sender_user_id = any(v_ok);
  if v_ans is not null then return query select unnest(v_ans); return; end if;
  if (select count(*) from conference_requests r where r.conference_id = p_conference and r.kind = 'question') > 1 then
    select organizer_id into v_owner from conferences where id = p_conference;
    if v_owner = any(v_ok) then return next v_owner; return; end if;
  end if;
  return query select unnest(v_ok);
end $f$;

create or replace function public._email_outbox_question_people()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $f$
declare v_key text;
begin
  if new.conference_id is null or new.recipient_email is null or new.email_send_id is not null or new.recipient_application_id is not null then return new; end if;
  if new.template_id is not null then
    select event_key into v_key from email_templates where id = new.template_id;
    if v_key is distinct from 'request_received' then return new; end if;
  elsif new.subject !~ 'New question from ' or coalesce(new.body_html, new.body) !~ '/communications\?inbox=' then return new;
  end if;
  -- Only a member of the team is ever left out, and only when somebody else is written to.
  if exists (select 1 from question_email_people(new.conference_id))
     and exists (select 1 from conference_organizers co join profiles p on p.id = co.user_id
                  where co.conference_id = new.conference_id and lower(p.email) = lower(new.recipient_email))
     and not exists (select 1 from question_email_people(new.conference_id) q join profiles p on p.id = q
                  where lower(p.email) = lower(new.recipient_email)) then
    return null;
  end if;
  return new;
exception when others then
  raise warning '_email_outbox_question_people: %', sqlerrm;  -- a bug here must never stop email
  return new;
end $f$;
drop trigger if exists email_outbox_a2_question_people_t on public.email_outbox;
create trigger email_outbox_a2_question_people_t before insert on public.email_outbox
  for each row execute function public._email_outbox_question_people();

-- ── 2. Unfinished applications ─────────────────────────────────────────────
alter table public.application_drafts add column if not exists closing_reminder_at timestamptz;

-- p_kind: 'second' (differs from the first, says what comes next) or 'closing' (three days before the end).
create or replace function public.render_draft_reminder_kind(p_draft_id uuid, p_kind text)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $f$
declare b jsonb; d record; v_day date; v_left int; v_when text; v_note text; v_old text; v_name text; v_role text;
  v_subject text; v_head text; v_paras text[]; v_link text; v_url text; v_facts jsonb;
begin
  b := render_draft_reminder_v2(p_draft_id, true);
  if not coalesce((b->>'ok')::boolean, false) then return b; end if;
  select ad.id, ad.role, ad.updated_at, ad.discard_token, ad.conference_id, c.slug, coalesce(nullif(btrim(c.full_name),''), c.acronym) conf, case when length(btrim(coalesce(c.full_name,''))) between 1 and 40 then btrim(c.full_name) else coalesce(nullif(btrim(c.acronym),''), c.full_name) end short, p.display_name, rc.applications_close_at closes
    into d from application_drafts ad join conferences c on c.id = ad.conference_id join profiles p on p.id = ad.user_id
    left join application_role_configs rc on rc.conference_id = ad.conference_id and rc.role = ad.role
   where ad.id = p_draft_id;
  v_day := (d.closes - interval '1 minute')::date;   -- midnight means the end of the day before
  v_left := v_day - current_date;
  v_note := case when v_day is not null then 'We write once more just before applications close on ' || to_char(v_day, 'FMDD FMMonth') || ', and then we stop.'
                 else 'This is the last time we write about it. Your answers stay saved.' end;
  if p_kind = 'second' and b->>'template' = 'custom' then
    v_old := 'This is the last reminder we will send about this application. Your saved answers stay where they are, and you can come back to them any time.';
    return b || jsonb_build_object('subject', 'Reminder: ' || (b->>'subject'), 'body', replace(b->>'body', v_old, v_note), 'body_html', replace(b->>'body_html', v_old, v_note));
  end if;
  if p_kind = 'closing' and v_day is null then return jsonb_build_object('ok', false, 'reason', 'no_closing_day'); end if;
  v_name := coalesce(nullif(btrim(d.display_name), ''), 'there');
  v_role := case d.role when 'head-delegate' then 'Head Delegate' when 'faculty-advisor' then 'Faculty Advisor' else initcap(d.role) end;
  v_link := 'https://gavelling.com/drafts/' || d.discard_token::text;
  v_url  := 'https://gavelling.com/conferences/' || d.slug || '/apply?role=' || d.role;
  v_facts := jsonb_build_array(jsonb_build_object('label','Applying as','value',v_role),
                               jsonb_build_object('label','Last saved','value',to_char(d.updated_at,'FMDD Mon YYYY'),'sub','Your answers are kept'));
  if v_day is not null then v_facts := v_facts || jsonb_build_array(jsonb_build_object('label','Applications close','value',to_char(v_day,'FMDD Mon YYYY'))); end if;
  if p_kind = 'closing' then
    v_when := case when v_left <= 0 then 'today' when v_left = 1 then 'tomorrow' else 'in ' || v_left || ' days' end;
    v_head := case when v_left <= 0 then 'Last day to apply' when v_left = 1 then 'One day left to apply' else v_left || ' days left to apply' end;
    v_subject := v_head || ' to ' || d.short;
    v_paras := array['Hi ' || v_name || ',',
      'Applications to **' || d.conf || '** close on **' || to_char(v_day,'FMDD FMMonth') || '**. Yours is started and saved, but the organisers cannot see it until you send it.'];
    v_note := 'This is the last email about this application.';
  else
    v_subject := 'Still want to go to ' || d.short || '?';
    v_head := 'Your answers are still here';
    v_paras := array['Hi ' || v_name || ',',
      'You started an application to **' || d.conf || '** and did not send it. Open it, answer what is left and press send.'];
  end if;
  v_paras := v_paras || array[v_note || ' Not applying after all? [Delete my draft](' || v_link || ') or [stop these reminders](' || v_link || '?stop=1).'];
  return jsonb_build_object('ok', true, 'subject', v_subject,
    'body', regexp_replace(replace(array_to_string(v_paras[1:2] || ('Finish my application: ' || v_url) || v_paras[3:], chr(10)||chr(10)), '**', ''), '\[([^\]\[]+)\]\((https://[^\s()<>]+)\)', '\1: \2', 'g'),
    'body_html', gavelling_email_html(d.conference_id, v_head, v_paras, v_facts, 'Finish my application', v_url, null, null,
        jsonb_build_object('pill', case when p_kind = 'closing' then 'Closing soon' else 'Draft saved' end)),
    'recipient_email', b->>'recipient_email', 'conference_id', d.conference_id, 'template_id', null, 'template', 'default');
end $f$;

create or replace function public.queue_draft_reminder_emails(p_dry_run boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $f$
declare d record; v jsonb; v_kind text; v_sent int := 0; v_rows jsonb := '[]'::jsonb;
begin
  for d in
    select x.*, case when x.closing then 'closing' when x.reminders_sent = 0 then 'first' else 'second' end kind from (
      select ad.id, ad.conference_id, ad.role, ad.updated_at, ad.reminders_sent, ad.last_reminder_at, rc.applications_close_at closes,
             c.acronym, c.full_name, greatest(3, coalesce(t.recurring_interval_days, 3)) every_days,
             case when t.id is null then 2 when t.recurring_enabled then least(coalesce(t.recurring_max_sends, 2), 2) else 1 end max_sends,
             (ad.closing_reminder_at is null and (t.id is null or t.recurring_enabled) and coalesce(t.recurring_max_sends, 2) > 1
               and rc.applications_close_at > now() + interval '8 hours'
               and (rc.applications_close_at - interval '1 minute')::date - current_date <= 3
               and ad.updated_at <= now() - interval '1 day'
               and coalesce(ad.last_reminder_at, '-infinity') <= now() - interval '20 hours') closing
        from application_drafts ad
        join profiles p on p.id = ad.user_id
        join conferences c on c.id = ad.conference_id
        join application_role_configs rc on rc.conference_id = ad.conference_id and rc.role = ad.role
        left join email_templates t on t.conference_id = ad.conference_id and t.event_key = 'draft_reminder'
       where not ad.reminder_opt_out and coalesce(t.enabled, true) and p.email is not null
         and coalesce(p.notify_email_applications, true) and coalesce(p.notify_email_reminders, true)
         and rc.is_enabled and (rc.applications_close_at is null or rc.applications_close_at > now())
         and c.status <> 'archived' and (c.start_date is null or c.start_date > current_date)
         and not exists (select 1 from applications a where a.conference_id = ad.conference_id and a.user_id = ad.user_id)
    ) x
    where x.closing
       or (x.reminders_sent < x.max_sends and x.updated_at <= now() - interval '3 days'
           and coalesce(x.last_reminder_at, '-infinity') <= now() - make_interval(days => x.every_days)
           -- Close to the end, only the closing email goes out.
           and (x.closes is null or x.closes > now() + interval '4 days'))
    order by x.closing desc, x.updated_at
    limit 400  -- over 600 in ten minutes pauses all email; what is left goes tomorrow
  loop
    v_kind := d.kind;
    v := case when v_kind = 'first' then render_draft_reminder_v2(d.id, d.max_sends = 1) else render_draft_reminder_kind(d.id, v_kind) end;
    if not coalesce((v->>'ok')::boolean, false) then continue; end if;
    v_sent := v_sent + 1;
    if p_dry_run then
      v_rows := v_rows || jsonb_build_array(jsonb_build_object('draft_id', d.id, 'conference', coalesce(d.acronym, d.full_name), 'role', d.role,
        'recipient_email', v->>'recipient_email', 'reminder_number', d.reminders_sent + 1, 'of', d.max_sends, 'kind', v_kind,
        'template', v->>'template', 'subject', v->>'subject', 'body', v->>'body'));
      continue;
    end if;
    insert into email_outbox (conference_id, template_id, recipient_application_id, recipient_email, subject, body, body_html, status)
    values (d.conference_id, nullif(v->>'template_id','')::uuid, null, v->>'recipient_email', v->>'subject', v->>'body', nullif(v->>'body_html',''), 'pending');
    update application_drafts set reminders_sent = reminders_sent + 1, last_reminder_at = now(),
           closing_reminder_at = case when v_kind = 'closing' then now() else closing_reminder_at end
     where id = d.id;
  end loop;
  return jsonb_build_object('ok', true, 'dry_run', p_dry_run, 'count', v_sent, 'rows', v_rows);
end $f$;

-- ── 3. The same confirmation twice ─────────────────────────────────────────
do $do$
declare s text := pg_get_functiondef('public._email_outbox_drop_repeats'::regproc); a text := '> now() - interval ''1 hour''';
begin
  if s like '%14 days%' then return; end if;
  if position(a in s) = 0 then raise exception 'repeat guard changed, look again'; end if;
  s := overlay(s placing '> now() - case when v_key = ''application_received'' then interval ''14 days'' else interval ''1 hour'' end' from position(a in s) for length(a));
  execute s;
end $do$;

-- ── 4. Gift subject ────────────────────────────────────────────────────────
do $do$
declare s text := pg_get_functiondef('public._gift_email_html'::regproc); a text := '''subject'', v_from || '' sent you a gift on Gavelling''';
begin
  if position(a in s) = 0 then raise exception 'gift email changed, look again'; end if;
  execute replace(s, a, '''subject'', ''You got a gift on Gavelling''');
end $do$;

-- ── 8. The new welcome to half ─────────────────────────────────────────────
alter table public.email_design_switches add column if not exists share int not null default 100 check (share between 0 and 100);
alter table public.founder_welcome_sent add column if not exists design text;
update public.email_design_switches set share = 50, what = 'New welcome, to half of the new people for two weeks (needs site_pictures). Results: select * from welcome_test()' where key = 'welcome';
do $do$
declare s text := pg_get_functiondef('public.queue_founder_welcome_emails'::regproc);
  a text := 'if public.email_design_on(''welcome'') then'; b text := 'set outbox_id = v_id where user_id = r.id; '; 
begin
  if position(a in s) = 0 then raise exception 'welcome sender changed, look again'; end if;
  s := replace(s, a, 'if public.email_design_on(''welcome'') and abs(hashtext(r.id::text)) % 100 < (select share from public.email_design_switches where key = ''welcome'') then');
  s := replace(s, E'set outbox_id = v_id where user_id = r.id;\n      v_n := v_n + 1; continue;', E'set outbox_id = v_id, design = ''new'' where user_id = r.id;\n      v_n := v_n + 1; continue;');
  s := replace(s, 'set outbox_id = v_id where user_id = r.id;', 'set outbox_id = v_id, design = ''old'' where user_id = r.id;');
  if s not like '%design = ''new''%' or s not like '%design = ''old''%' then raise exception 'welcome sender: counting not added'; end if;
  execute s;
end $do$;

-- What each half did in the seven days after the email. Only people who have had their seven days are counted.
create or replace function public.welcome_test()
returns table(design text, people bigint, applied bigint, started_an_application bigint, applied_pct numeric)
language sql stable security definer set search_path to 'public','pg_temp' as $f$
  with s as (select w.user_id, w.design, w.queued_at from founder_welcome_sent w
              where w.outbox_id is not null and w.design is not null and w.queued_at < now() - interval '7 days'
                and w.queued_at >= (select min(queued_at) from founder_welcome_sent where design = 'new')),
  r as (select s.*, exists (select 1 from applications a where a.user_id = s.user_id and a.submitted_at between s.queued_at and s.queued_at + interval '7 days') ap,
               exists (select 1 from application_drafts a where a.user_id = s.user_id and a.created_at between s.queued_at and s.queued_at + interval '7 days') dr from s)
  select r.design, count(*), count(*) filter (where ap), count(*) filter (where ap or dr), round(100.0 * count(*) filter (where ap) / count(*), 1) from r group by 1 order by 1
$f$;

revoke all on function public.question_email_people(uuid), public._email_outbox_question_people(), public.render_draft_reminder_kind(uuid,text),
  public.queue_draft_reminder_emails(boolean), public.welcome_test() from public, anon, authenticated;
grant execute on function public.queue_draft_reminder_emails(boolean), public.welcome_test() to service_role;
