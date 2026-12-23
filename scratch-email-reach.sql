-- scratch-email-reach.sql (23 Dec 2026, Peter: "a lot of things landing in junk ... you need to figure out how to fix that")
-- APPLIED 23 Dec 2026 (Peter's yes), migration email_reach_unsubscribe_scope_and_delivery_events; the index was made first, concurrently.
--
-- 1. Pressing "Unsubscribe" in Gmail or Apple Mail on a newsletter used to stop EVERYTHING,
--    their acceptance and their committee included. When the last email we sent them was one of
--    Gavelling's own (newsletter, welcome) and they have an account, it now stops announcements and
--    reminders, and keeps emails about their own registrations. Pressed on a conference's email it
--    still stops everything, as does the "Stop everything" button on our page. Somebody with no
--    account (imported, invited) still stops getting everything: nothing else could stop their mail.
-- 2. Switching emails back on in Account now really switches them back on. Before, the address
--    stayed on the stop list and nothing arrived.
-- 3. An address that bounces, or that reports us as spam, is recorded and not written to again,
--    and the organiser sees that the email did not arrive (needs the Resend webhook, src/app/api/emails/resend-webhook).
-- Cost: one partial index on email_outbox; a handful of small writes a day. No new polling.

create or replace function public.apply_unsubscribe(p_token uuid, p_scope text default 'all')
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_email text; v_scope text; v_was_all boolean;
begin
  select email, opted and scope = 'all' into v_email, v_was_all from email_optouts where token = p_token for update;
  if v_email is null then
    return jsonb_build_object('ok', false, 'error', 'unknown-token');
  end if;

  v_scope := case
    when p_scope = 'marketing' then 'marketing'
    -- The mail app's own button (RFC 8058), pressed without seeing our page. Never loosens "all".
    when p_scope = 'one_click' and not coalesce(v_was_all, false)
         and exists (select 1 from profiles where lower(email) = v_email)
         and (select o.conference_id is null from email_outbox o
               where o.recipient_email is not null and lower(o.recipient_email) = v_email and o.status = 'sent'
               order by coalesce(o.send_after, o.created_at) desc limit 1) then 'marketing'
    else 'all' end;

  update email_optouts set opted = true, scope = v_scope, updated_at = now() where token = p_token;

  update profiles
     set notify_email_marketing = false,
         notify_email_reminders = false,
         notify_email_applications = case when v_scope = 'all' then false else notify_email_applications end,
         notify_email_payments    = case when v_scope = 'all' then false else notify_email_payments end,
         notify_email_documents   = case when v_scope = 'all' then false else notify_email_documents end
   where lower(email) = v_email;

  return jsonb_build_object('ok', true, 'email', v_email, 'scope', v_scope);
end $function$;

-- Account > emails: any essential category switched back on lifts the full stop.
create or replace function public._profile_emails_back_on()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  -- Only the person themself, and only for the address they sign in with.
  if auth.uid() is distinct from new.id then return null; end if;
  update email_optouts o
     set scope = 'marketing', opted = not coalesce(new.notify_email_marketing, true), updated_at = now()
    from auth.users u
   where u.id = new.id and o.email = lower(btrim(u.email)) and o.opted and o.scope = 'all';
  return null;
end $function$;
revoke all on function public._profile_emails_back_on() from public, anon, authenticated;

drop trigger if exists profiles_emails_back_on_t on public.profiles;
create trigger profiles_emails_back_on_t
  after update of notify_email_applications, notify_email_payments, notify_email_documents on public.profiles
  for each row
  when ((new.notify_email_applications and not old.notify_email_applications)
     or (new.notify_email_payments and not old.notify_email_payments)
     or (new.notify_email_documents and not old.notify_email_documents))
  execute function public._profile_emails_back_on();

-- "Turn them on" on somebody's own page at a conference (src/components/EmailReachNote.tsx).
create or replace function public.my_emails_back_on()
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  if auth.uid() is null then return jsonb_build_object('ok', false); end if;
  update profiles set notify_email_applications = true, notify_email_payments = true, notify_email_documents = true
   where id = auth.uid();
  return jsonb_build_object('ok', found);
end $function$;
revoke all on function public.my_emails_back_on() from public, anon;
grant execute on function public.my_emails_back_on() to authenticated;

-- Resend's answers after the send. Called only by the webhook, with the service role.
create index if not exists email_outbox_resend_id_idx on public.email_outbox (resend_id) where resend_id is not null;

create or replace function public.email_delivery_event(p_resend_id text, p_kind text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare r record; v_tok uuid;
begin
  if p_kind not in ('bounced', 'complained', 'suppressed') then return jsonb_build_object('ok', false, 'error', 'unknown-kind'); end if;
  select id, recipient_email, status into r from email_outbox where resend_id = p_resend_id limit 1;
  if r.id is null then return jsonb_build_object('ok', false, 'error', 'unknown-email'); end if;

  if p_kind = 'complained' then
    -- They pressed "Report spam". Writing to them again would hurt everybody else's mail, so everything stops.
    select t.token into v_tok from unsubscribe_tokens_for(array[r.recipient_email]) t limit 1;
    perform apply_unsubscribe(v_tok, 'all');
    return jsonb_build_object('ok', true, 'did', 'unsubscribed');
  end if;

  -- "Invalid recipient address" is the prefix outbox_error_is_address_level() and the Messages page read.
  update email_outbox
     set status = 'failed',
         error = 'Invalid recipient address: the mailbox refused this email' || coalesce(' (' || left(nullif(btrim(p_reason), ''), 200) || ')', '')
   where id = r.id and status = 'sent';
  return jsonb_build_object('ok', true, 'did', 'failed');
end $function$;
revoke all on function public.email_delivery_event(text, text, text) from public, anon, authenticated;
grant execute on function public.email_delivery_event(text, text, text) to service_role;

-- 4. "Your committee" for chairs is on unless switched off (mirrors ESSENTIAL_DEFAULT_ON_EVENTS in src/lib/emailEvents.ts).
create or replace function public._email_event_on(p_conf uuid, p_event text)
returns boolean language sql stable security definer set search_path to 'public', 'pg_temp' as $function$
  select coalesce(
    (select t.enabled from public.email_templates t where t.conference_id = p_conf and t.event_key = p_event
      order by t.updated_at desc nulls last limit 1),
    p_event = any (array['application_received','application_accepted','application_rejected',
      'allocation_assigned','payment_received','press_allocation_assigned','co_delegate_assigned','chair_assigned',
      'aid_approved','aid_denied','fee_waived','spot_received','spot_lost','document_shared','document_return_requested']));
$function$;

-- ROLLBACK: re-create apply_unsubscribe and _email_event_on as they were (git history of this file's notes:
-- 'one_click' branch out, 'chair_assigned' out), then
--   drop function public.my_emails_back_on(); drop trigger profiles_emails_back_on_t on public.profiles; drop function public._profile_emails_back_on();
--   drop function public.email_delivery_event(text, text, text); drop index public.email_outbox_resend_id_idx;
