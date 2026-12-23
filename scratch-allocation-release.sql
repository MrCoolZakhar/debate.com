-- Nobody arrives without knowing their allocation (Peter, 23 Dec 2026).
-- 1. queue_allocation_notices: from 14 days before the start, one email to the organisers with who has an
--    allocation they were never told about. Once per conference.
-- 2. release_due_allocations: from 7 days before the start, every one of those is shown to the delegate and
--    emailed, on manual too. Never before the organisers have had a day with the notice. The conference's own
--    "Allocation Assigned" email switched off stops only the email.
-- Both PREVIEW by default. Real sends need p_preview := false.
create table if not exists public.allocation_notices (
  conference_id uuid primary key references public.conferences(id) on delete cascade,
  notified_at timestamptz not null default now(),
  untold int not null
);
alter table public.allocation_notices enable row level security;
revoke all on public.allocation_notices from anon, authenticated;

create or replace function public._untold_allocations(p_from int, p_to int)
returns table (allocation_id uuid, conference_id uuid, application_id uuid, name text, email text, pref boolean,
               committee text, committee_name text, committee_logo text, press boolean, country_name text, country_code text)
language sql stable security definer set search_path to 'public','pg_temp' as $f$
  select ca.id, c.id, ap.id,
         coalesce(nullif(btrim(p.display_name),''), nullif(btrim(ap.invited_name),'')),
         coalesce(nullif(btrim(p.email),''), nullif(btrim(ap.invited_email),'')),
         p.notify_email_applications,
         coalesce(nullif(btrim(coalesce(cc.abbreviation,'')),''), cc.name), cc.name, cc.logo_url,
         coalesce(cc.committee_type = 'press', false), ca.country_name, ca.country_code
    from conferences c
    join conference_allocations ca on ca.conference_id = c.id and not coalesce(ca.allocation_sent,false)
    join applications ap on ap.id = ca.application_id and ap.status in ('accepted','assigned','checked-in')
    join conference_committees cc on cc.id = ca.conference_committee_id
    left join profiles p on p.id = coalesce(ca.user_id, ap.user_id)
   where c.is_public and not coalesce(c.is_demo,false) and not coalesce(c.dates_tbd,false)
     and public.is_active_conference(c.id)
     and c.start_date between current_date + p_from and current_date + p_to;
$f$;

create or replace function public.queue_allocation_notices(p_preview boolean default true)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $f$
declare
  g record; o record; v_facts jsonb; v_list text; v_paras text[]; v_html text; v_txt text; v_subject text;
  v_url text; v_goes text; v_people text; v_queued int := 0; v_out jsonb := '[]'::jsonb;
begin
  for g in
    select u.conference_id, count(*)::int n, c.slug, c.full_name, coalesce(nullif(btrim(c.acronym),''), c.full_name) label, c.start_date
      from _untold_allocations(1, 14) u join conferences c on c.id = u.conference_id
     where not exists (select 1 from allocation_notices x where x.conference_id = u.conference_id)
     group by 1,3,4,5,6 order by c.start_date
  loop
    select jsonb_agg(jsonb_build_object('label', x.who, 'value', x.country_name, 'sub', x.committee, 'flag', x.country_code) order by x.rn),
           string_agg(x.who || ': ' || x.country_name || ', ' || x.committee, chr(10) order by x.rn)
      into v_facts, v_list
      from (select coalesce(u.name, u.email, 'No name') who, u.country_name, u.committee, u.country_code,
                   row_number() over (order by u.committee, u.country_name) rn
              from _untold_allocations(1, 14) u where u.conference_id = g.conference_id) x
     where x.rn <= 20;
    v_url := 'https://gavelling.com/manage/' || g.slug || '/allocations';
    v_people := g.n || case when g.n = 1 then ' person has' else ' people have' end;
    v_goes := to_char(greatest(g.start_date - 7, current_date + 1), 'FMDD FMMonth');
    v_subject := v_people || ' an allocation they do not know about at ' || g.label;
    for o in
      select distinct on (lower(p.email)) p.email, p.display_name
        from conference_organizers co join profiles p on p.id = co.user_id
       where co.conference_id = g.conference_id and p.email is not null
         and coalesce(p.notify_email_reminders, true)
         and (co.receives_notifications or (co.role = 'owner' and not exists (
               select 1 from conference_organizers y where y.conference_id = co.conference_id and y.receives_notifications)))
    loop
      if p_preview then
        v_out := v_out || jsonb_build_array(jsonb_build_object('conference', g.label, 'people', g.n, 'subject', v_subject, 'goes', v_goes));
        continue;
      end if;
      v_paras := array[
        'Hi ' || coalesce(nullif(btrim(o.display_name),''), 'there') || ',',
        '**' || g.full_name || '** starts on ' || to_char(g.start_date, 'FMDD FMMonth') || ', and ' || v_people
          || ' an allocation nobody has told them about.',
        case when g.n > 20 then 'And ' || (g.n - 20) || ' more on your Allocations page.' else null end,
        'Check the list and send them now. Whatever is left goes out by itself on **' || v_goes
          || '**.'];
      v_paras := array_remove(v_paras, null);
      v_html := public.gavelling_email_html(g.conference_id, 'Tell them their allocation', v_paras, v_facts,
        'Open Allocations', v_url, null, null,
        jsonb_build_object('signoff', jsonb_build_object('line', 'You get this once, two weeks before your conference.', 'who', 'Gavelling'),
          'footer_line', 'Your team chooses who receives this under Settings, Organizing Team.'));
      v_txt := replace(array_to_string(v_paras, chr(10) || chr(10)), '**', '') || chr(10) || chr(10) || v_list || chr(10) || chr(10) || v_url;
      insert into email_outbox (conference_id, recipient_email, subject, body, body_html, status)
      values (g.conference_id, o.email, v_subject, v_txt, v_html, 'pending');
      v_queued := v_queued + 1;
    end loop;
    if not p_preview then
      insert into allocation_notices (conference_id, untold) values (g.conference_id, g.n) on conflict do nothing;
    end if;
  end loop;
  return jsonb_build_object('preview', p_preview, 'queued', v_queued, 'would_send', v_out);
end $f$;

create or replace function public.release_due_allocations(p_preview boolean default true, p_limit int default 120)
returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $f$
declare
  r record; conf record; tpl record; v_key text; v_mode text; v_paras text[]; v_html text; v_facts jsonb;
  v_subject text; v_url text; n_mail int := 0; n_quiet int := 0; v_out jsonb := '[]'::jsonb;
begin
  for r in
    select u.* from _untold_allocations(0, 7) u
     where exists (select 1 from allocation_notices x where x.conference_id = u.conference_id
                    and x.notified_at < now() - interval '20 hours')
     order by u.conference_id, u.allocation_id limit p_limit
  loop
    select id, slug, full_name, coalesce(nullif(btrim(acronym),''), full_name) label into conf from conferences where id = r.conference_id;
    v_key := case when r.press then 'press_allocation_assigned' else 'allocation_assigned' end;
    select t.id, t.enabled, (btrim(coalesce(t.body,'')) <> '' or coalesce(jsonb_array_length(case when jsonb_typeof(t.body_blocks)='array' then t.body_blocks end),0) > 0) drafted
      into tpl from email_templates t where t.conference_id = r.conference_id and t.event_key = v_key;
    v_mode := case when tpl.id is not null and not tpl.enabled then 'shown, email off'
                   when r.pref is false or r.email is null or public.email_address_failed(r.email) then 'shown, no email'
                   when tpl.drafted then 'their own email' else 'our email' end;
    if p_preview then
      v_out := v_out || jsonb_build_array(jsonb_build_object('conference', conf.label, 'mode', v_mode, 'committee', r.committee, 'country', r.country_name));
      continue;
    end if;
    -- The stamp decides who sends: a row somebody else released meanwhile is skipped.
    update conference_allocations set allocation_sent = true, allocation_sent_at = now()
     where id = r.allocation_id and not coalesce(allocation_sent,false);
    if not found then continue; end if;
    if v_mode = 'their own email' then
      insert into event_email_queue (conference_id, application_id, event_key) values (r.conference_id, r.application_id, v_key);
      n_mail := n_mail + 1;
    elsif v_mode = 'our email' then
      if tpl.id is null then
        insert into email_templates (conference_id, event_key, name, subject, body, body_blocks, enabled, delivery)
        values (r.conference_id, v_key, case when r.press then 'Press Allocation Assigned' else 'Allocation Assigned' end, '', '', '[]'::jsonb, true, 'immediate')
        on conflict (conference_id, event_key) do nothing;
        select t.id, t.enabled, false drafted into tpl from email_templates t where t.conference_id = r.conference_id and t.event_key = v_key;
      end if;
      v_url := 'https://gavelling.com/conferences/' || conf.slug || '/role';
      v_subject := 'Your committee allocation for ' || conf.full_name;
      v_paras := array[
        'Hi ' || coalesce(r.name, 'there') || ',',
        'You have your allocation for ' || conf.full_name || '.',
        case when r.press then 'You are on the press team. Your Press Desk opens from your conference page once the conference starts.'
             else 'Start early. Study guides and position paper details appear in your conference view as your chairs publish them.' end];
      v_facts := jsonb_build_array(
        jsonb_build_object('label','Committee','value',r.committee,'sub',case when r.committee <> r.committee_name then r.committee_name end,'logo',r.committee_logo),
        jsonb_build_object('label',case when r.press then 'Your outlet' else 'Representing' end,'value',r.country_name,'flag',r.country_code));
      v_html := public.gavelling_email_html(r.conference_id, 'Your allocation is ready', v_paras, v_facts, 'View my conference', v_url);
      insert into email_outbox (conference_id, template_id, recipient_application_id, recipient_email, subject, body, body_html, status)
      values (r.conference_id, tpl.id, r.application_id, r.email, v_subject,
              array_to_string(v_paras, chr(10)||chr(10)) || chr(10)||chr(10) || r.committee || ', ' || r.country_name || chr(10) || v_url, v_html, 'pending');
      n_mail := n_mail + 1;
    else
      n_quiet := n_quiet + 1;
    end if;
  end loop;
  return jsonb_build_object('preview', p_preview, 'emailed', n_mail, 'shown_without_email', n_quiet, 'would', v_out);
end $f$;
revoke all on function public._untold_allocations(int,int), public.queue_allocation_notices(boolean), public.release_due_allocations(boolean,int) from public, anon, authenticated;

-- Timers, ONLY after Peter's yes to the wording:
-- select cron.schedule('allocation-notices', '20 9 * * *', 'select public.queue_allocation_notices(false)');
-- select cron.schedule('allocation-release', '25 * * * *', 'select public.release_due_allocations(false, 120)');
