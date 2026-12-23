-- One rule against repeats (Peter, 23 Dec 2026, "A person can make us send the same email again and again").
-- 1. Emails a participant's own click queues: an identical one within the hour is dropped, and one
--    person gets at most 6 a day of each kind. Organisers' own sends are not touched.
-- 2. The contact form and the old ambassador form: the same message twice in a day is dropped,
--    5 an hour from one address, and past 30 an hour in all the message is saved without an alert.
create or replace function public._email_outbox_drop_repeats()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $f$
declare v_key text;
begin
  if new.template_id is null or new.recipient_email is null then return new; end if;
  select event_key into v_key from email_templates where id = new.template_id;
  if v_key is null or v_key not in ('application_received','delegation_swap','request_received') then return new; end if;
  if exists (select 1 from email_outbox o
              where lower(o.recipient_email) = lower(new.recipient_email)
                and coalesce(o.send_after, o.created_at) > now() - interval '1 hour'
                and o.template_id = new.template_id
                and o.recipient_application_id is not distinct from new.recipient_application_id
                and o.subject is not distinct from new.subject and o.body is not distinct from new.body) then
    return null;
  end if;
  if v_key <> 'request_received' and (
       select count(*) from email_outbox o
        where lower(o.recipient_email) = lower(new.recipient_email)
          and coalesce(o.send_after, o.created_at) > now() - interval '1 day'
          and o.template_id = new.template_id
          and o.recipient_application_id is not distinct from new.recipient_application_id) >= 6 then
    return null;
  end if;
  return new;
exception when others then
  -- A bug here must never stop email.
  raise warning '_email_outbox_drop_repeats: %', sqlerrm;
  return new;
end $f$;
drop trigger if exists email_outbox_a1_drop_repeats_t on public.email_outbox;
create trigger email_outbox_a1_drop_repeats_t before insert on public.email_outbox
  for each row execute function public._email_outbox_drop_repeats();

create or replace function public._enquiry_drop_repeats()
returns trigger language plpgsql security definer set search_path to 'public','pg_temp' as $f$
begin
  if tg_table_name = 'contact_submissions' then
    if exists (select 1 from contact_submissions c where lower(c.email) = lower(new.email)
                and c.created_at > now() - interval '1 day' and c.message is not distinct from new.message) then return null; end if;
    if (select count(*) from contact_submissions c where lower(c.email) = lower(new.email)
         and c.created_at > now() - interval '1 hour') >= 5 then return null; end if;
  else
    if exists (select 1 from ambassador_applications a where lower(a.email) = lower(new.email)
                and a.submitted_at > now() - interval '1 day') then return null; end if;
  end if;
  return new;
end $f$;
drop trigger if exists contact_submissions_drop_repeats_t on public.contact_submissions;
create trigger contact_submissions_drop_repeats_t before insert on public.contact_submissions
  for each row execute function public._enquiry_drop_repeats();
drop trigger if exists ambassador_applications_drop_repeats_t on public.ambassador_applications;
create trigger ambassador_applications_drop_repeats_t before insert on public.ambassador_applications
  for each row execute function public._enquiry_drop_repeats();
revoke all on function public._email_outbox_drop_repeats(), public._enquiry_drop_repeats() from public, anon, authenticated;

create or replace function public.trg_notify_contact_submission()
returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  begin
    -- A flood is saved but alerts us only for the first 30 an hour (the busiest real hour was 8).
    if (select count(*) from contact_submissions where created_at > now() - interval '1 hour') <= 30 then
      perform queue_gavelling_enquiry_notification(
        'contact', new.created_at, new.name, new.email, null, new.subject, new.message);
    end if;
  exception when others then
    raise warning 'contact_submissions notification failed for %: %', new.id, sqlerrm;
  end;
  return null;
end $f$;
