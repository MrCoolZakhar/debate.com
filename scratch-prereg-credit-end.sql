-- scratch-prereg-credit-end.sql
-- Owner decision (Peter, 14 Nov 2026): the 2-credit pre-registration offer ends on 30 November 2026.
-- APPLIED 14 Nov 2026 as migration prereg_credit_offer_ends_30_nov, from Claude Code with Peter's one-off approval ("run the sql").
--
-- What changes: handle_new_user() gives 2 credits to a pre-registered email only for accounts
-- created before the end of 30 November anywhere on Earth (UTC-12), i.e. before 2026-12-01 12:00 UTC.
-- From then on a pre-registrant gets 1 credit like everyone else and profiles.pre_registered is false,
-- so CreditsWelcomeModal says the normal one-credit wording (it reads pre_registered) with no client change.
-- Everything else in the function is byte for byte the live version read on 14 Nov 2026.
--
-- Matching copy: the unregistered draft 1 in scripts/newsletter/unreg-2026.py says "end on 30 November".

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pre boolean := false;
  v_credits int := 1;
begin
  -- Case-insensitive, because pre_registrations was collected by a form and
  -- auth.users.email is already normalised but the pre-reg list is not.
  -- The offer ends with 30 November 2026 everywhere (UTC-12): owner, 14 Nov 2026.
  if now() < timestamptz '2026-12-01 12:00:00+00' then
    begin
      select exists (
        select 1 from public.pre_registrations pr
         where lower(pr.email) = lower(new.email)
      ) into v_pre;
    exception when others then
      v_pre := false;
    end;
  end if;

  if v_pre then v_credits := 2; end if;

  -- Still non-fatal, and that matters more now than before: this block does
  -- strictly more work than it used to, and a failure here must never be able
  -- to stop an account being created.
  begin
    insert into public.credit_lots (holder_type, user_id, amount, remaining, source)
    values ('user', new.id, v_credits, v_credits, 'grant');
  exception when others then
    null;
  end;

  insert into public.profiles (id, display_name, email, date_of_birth, nationality, pre_registered)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    new.email,
    case when nullif(new.raw_user_meta_data->>'date_of_birth', '') is null then null
         else (new.raw_user_meta_data->>'date_of_birth')::date end,
    nullif(new.raw_user_meta_data->>'nationality', ''),
    v_pre
  );
  return new;
end;
$function$;

-- Check after applying (rolled back, sends nothing):
-- begin; select now() < timestamptz '2026-12-01 12:00:00+00' as offer_still_on; rollback;
