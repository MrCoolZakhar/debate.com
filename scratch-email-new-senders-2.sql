-- Second half (28 Dec 2026): better greetings, the switches wired into the welcome and the chair reminders, and the timers.
create or replace function public._mail_name(p text) returns text language sql immutable set search_path to 'public','pg_temp' as $$
  select case when w is null or w ~ '[@0-9._/&(]' or length(w) < 2 or length(w) > 20
                or lower(w) in ('chair','chairs','delegate','delegates','test','the','mr','ms','mrs','dr','prof','admin','info','team','equipo','secretariat','secretary','mun','model','user','organiser','organizer','head','school') then null
              when w = lower(w) or (w = upper(w) and length(w) > 3) then initcap(w) else w end
    from (select nullif(split_part(btrim(regexp_replace(coalesce(p,''),'\s+',' ','g')),' ',1),'') w) x $$;

do $do$
declare d text;
  a text;
begin
  -- Monday: everybody who applied, not only delegates.
  d := pg_get_functiondef('public.queue_organiser_monday'::regproc);
  a := $q$count(*) filter (where ap.role in ('delegate','head-delegate')) total,$q$; if position(a in d) = 0 then raise exception 'monday 1'; end if;
  d := replace(d, a, 'count(*) total,');
  a := $q$case when r.total = 1 then ' delegate' else ' delegates' end || '** '$q$; if position(a in d) = 0 then raise exception 'monday 2'; end if;
  d := replace(d, a, $q$case when r.total = 1 then ' person' else ' people' end || '** '$q$);
  a := $q$|| r.expected_delegates || '.' else '.' end$q$; if position(a in d) = 0 then raise exception 'monday 3'; end if;
  execute replace(d, a, $q$|| r.expected_delegates || ' delegates.' else '.' end$q$);

  -- Delegates: leave at once while both are off.
  d := pg_get_functiondef('public.queue_delegate_moments'::regproc);
  a := 'p_any_time := p_any_time and p_preview;'; if position(a in d) = 0 then raise exception 'moments'; end if;
  execute replace(d, a, $q$if not p_preview and not email_design_on('week') and not email_design_on('after') then return '{"off":true}'; end if;
  p_any_time := p_any_time and p_preview;$q$);

  -- Peter's and Christian's faces: the new pictures once the site has them.
  d := pg_get_functiondef('public.gv_mail_card'::regproc);
  if position($q$G || 'email/brand/face-peter-2026-12.jpg"$q$ in d) = 0 or position($q$G || 'email/brand/face-christian-2026-12.jpg"$q$ in d) = 0 then raise exception 'card'; end if;
  d := replace(d, $q$G || 'email/brand/face-peter-2026-12.jpg"$q$, $q$G || case when public.email_design_on('site_pictures') then 'email/brand/face-peter-2026-12.jpg' else 'PeterPic.jpg' end || '"$q$);
  execute replace(d, $q$G || 'email/brand/face-christian-2026-12.jpg"$q$, $q$G || case when public.email_design_on('site_pictures') then 'email/brand/face-christian-2026-12.jpg' else 'Christian.jpg' end || '"$q$);

  -- Welcome: only confirmed addresses, five minutes after they confirm; the new design behind its switch.
  d := pg_get_functiondef('public.queue_founder_welcome_emails'::regproc);
  if d !~ 'SECURITY DEFINER' then raise exception 'welcome definer'; end if;
  a := $q$       and p.created_at <= now() - interval '5 minutes'
       and p.created_at >  now() - interval '48 hours'
$q$; if position(a in d) = 0 then raise exception 'welcome 1'; end if;
  d := replace(d, a, $q$       and p.created_at > now() - interval '8 days'
       and exists (select 1 from auth.users u where u.id = p.id and u.email_confirmed_at <= now() - interval '5 minutes' and u.email_confirmed_at > now() - interval '48 hours')
$q$);
  a := '    select * into m from public.founder_welcome_render(r.first, r.email);'; if position(a in d) = 0 then raise exception 'welcome 2'; end if;
  execute replace(d, a, $q$    if public.email_design_on('welcome') then
      v_id := public._mail_put('welcome', r.id::text, r.email, 'Your first application is free', public.gv_mail_welcome(r.id, public._mail_name(nullif(r.first,'there'))), 'Gavelling');
      update public.founder_welcome_sent set outbox_id = v_id where user_id = r.id;
      v_n := v_n + 1; continue;
    end if;
$q$ || a);

  -- Chairs: the day before and the day itself.
  d := pg_get_functiondef('public.queue_chair_session_reminders'::regproc);
  a := '    insert into email_outbox (conference_id, recipient_email, subject, body, body_html, status)'; if position(a in d) = 0 then raise exception 'chair 1'; end if;
  d := replace(d, a, $q$    if v_chair_code is not null and public.email_design_on(case when r.milestone = 'day_before' then 'chair_tomorrow' else 'chair_today' end) then
      v_card := public.gv_mail_chair_codes(r.milestone <> 'day_before', r.conference_id, r.committee_name, r.chair_name, r.session_code, v_chair_code, v_join_url);
      perform public._mail_put('chair_' || r.milestone, r.committee_id || ':' || r.chair_user_id, r.chair_email, v_card->>'subject', v_card, public._mail_conf(r.conference_id)->>'from', public._mail_conf(r.conference_id)->>'reply', r.conference_id);
    else
$q$ || a);
  a := $q$      'pending'
    );
$q$; if position(a in d) = 0 then raise exception 'chair 2'; end if;
  execute replace(d, a, a || E'    end if;\n');
end $do$;

select cron.schedule('mail-code-reminders', '*/10 * * * *', 'select public.queue_code_reminders(false)');
select cron.schedule('mail-organiser-firsts', '3-59/5 * * * *', 'select public.queue_organiser_firsts(false)');
select cron.schedule('mail-organiser-monday', '20 * * * 0,1,2', 'select public.queue_organiser_monday(false)');
select cron.schedule('mail-organiser-catchup', '50 8,15 * * 2,3,4', 'select public.queue_organiser_catchup(false)');
select cron.schedule('mail-invite-nudges', '10 15 * * *', 'select public.queue_invite_nudges(false)');
select cron.schedule('mail-delegate-moments', '35 * * * *', 'select public.queue_delegate_moments(false)');

-- Third part, applied 28 Dec 2026 after looking at real tests in Gmail (migrations chair_invite_fee_only_when_sure
-- and email_new_senders_fixes_after_gmail_tests). The live functions are the truth; these edits were made on them:
--   gv_mail_card: no founder photo until site_pictures is on (the live PeterPic.jpg is too dark at that size).
--   queue_organiser_firsts: a flag or a first letter instead of "?"; "Paid by" says bank transfer only when a proof was
--     uploaded, otherwise "Marked paid: By your team".
--   queue_invite_nudges: "Your fee: None" only when chair applications are on, the fee is 0 and there is no special fee;
--     a name made out of the email address is not used.
--   queue_delegate_moments: "Bring your phone" only when the committee has a room on Gavelling (session_id).
--   queue_code_reminders: never to somebody who already got the old welcome (founder_welcome_sent).
