-- scratch-conference-picks.sql
-- Conference picks at sign-up (owner: Peter, 19 Dec 2026). APPLIED 19 Dec 2026 from
-- Claude Code with Peter's one-off go (migration `conference_picks`). Kept as the record.
--
-- A person picks 3 or more conferences when they sign up: ones they have been to or
-- would like to go to. A pick of a conference that is over is 'attended' (and starts a
-- MUN CV entry); every other pick is 'want'. When a 'want' conference opens applications
-- the person gets one email and a row in Needs Your Attention. Nothing here creates an
-- application, an invoice or a credit movement.

-- 1. Tables ───────────────────────────────────────────────────────────────────
create table if not exists public.conference_picks (
  user_id          uuid not null references public.profiles(id) on delete cascade,
  conference_id    uuid not null references public.conferences(id) on delete cascade,
  kind             text not null check (kind in ('attended', 'want')),
  source           text not null default 'signup' check (source in ('signup', 'profile')),
  cv_entry_id      uuid references public.mun_cv_entries(id) on delete set null,
  open_notified_at timestamptz,
  created_at       timestamptz not null default now(),
  primary key (user_id, conference_id)
);
create index if not exists conference_picks_conference_idx on public.conference_picks (conference_id);
create index if not exists conference_picks_to_notify_idx on public.conference_picks (conference_id)
  where kind = 'want' and open_notified_at is null;
alter table public.conference_picks enable row level security;
drop policy if exists "Own conference picks" on public.conference_picks;
create policy "Own conference picks" on public.conference_picks
  for select to authenticated using (user_id = auth.uid());
revoke all on public.conference_picks from anon, authenticated;
grant select on public.conference_picks to authenticated;

-- Conferences every new person is offered first (WorldMUN). Rows are added by the chat.
create table if not exists public.conference_pick_pins (
  conference_id uuid primary key references public.conferences(id) on delete cascade,
  rank          int not null default 0,
  until         date,
  note          text
);
alter table public.conference_pick_pins enable row level security;
revoke all on public.conference_pick_pins from anon, authenticated;
insert into public.conference_pick_pins (conference_id, rank, note)
select id, 0, 'Harvard WorldMUN: offered to every new person (Peter, 19 Dec 2026)'
  from public.conferences where slug = 'worldmun'
on conflict (conference_id) do nothing;

-- 2. Is a conference taking applications from delegates right now ───────────────
create or replace function public._conference_taking_applications(p_conference uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from application_role_configs a
     where a.conference_id = p_conference and a.is_enabled
       and a.role in ('delegate', 'head-delegate', 'faculty-advisor', 'observer')
       and (a.applications_open_at is null or a.applications_open_at <= now())
       and (a.applications_close_at is null or a.applications_close_at >= now()));
$$;
revoke all on function public._conference_taking_applications(uuid) from public, anon, authenticated;

-- 3. What to offer ───────────────────────────────────────────────────────────
-- tier 0 pinned, 1 today's spotlights, 2 the person's countries, 3 their continents, 4 the rest;
-- `past` rows are conferences that are over (offered as "been to"). A search returns matches only.
create or replace function public.conference_pick_suggestions(p_countries text[] default null, p_search text default null)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  with q as (select nullif(btrim(coalesce(p_search, '')), '') as s),
  home as (
    select distinct btrim(x) as c
      from unnest(coalesce(p_countries, '{}'::text[])
                  || array(select nationality from profiles where id = auth.uid() and nationality is not null)) x
     where btrim(coalesce(x, '')) <> ''),
  conts as (select distinct continent from country_continents where country in (select c from home)),
  spot as (
    select distinct b.conference_id
      from spotlight_days sd
      join spotlight_bookings b on b.id = sd.booking_id
      join spotlight_purchases p on p.id = b.purchase_id
     where sd.day = current_date and p.status = 'booked'),
  base as (
    select c.id, c.slug, c.acronym, c.full_name, c.logo_url, c.listed_by, c.city, c.country,
           c.start_date, c.end_date, coalesce(c.dates_tbd, false) as dates_tbd,
           (coalesce(c.end_date, c.start_date) is not null and coalesce(c.end_date, c.start_date) < current_date) as past,
           (c.listed_by = 'organiser' and public._conference_taking_applications(c.id)) as open,
           pin.rank as pin_rank,
           case when pin.conference_id is not null then 0
                when c.id in (select conference_id from spot) then 1
                when c.country in (select c from home) then 2
                when exists (select 1 from country_continents cc where cc.country = c.country
                              and cc.continent in (select continent from conts)) then 3
                else 4 end as tier
      from conferences c
      left join conference_pick_pins pin on pin.conference_id = c.id and (pin.until is null or pin.until >= current_date)
     where c.is_public and auth.uid() is not null
       and not public.conference_is_test(c.slug, c.full_name, c.is_demo)
       and ((select s from q) is null
            or c.full_name ilike '%' || (select s from q) || '%'
            or c.acronym ilike '%' || (select s from q) || '%'
            or c.city ilike '%' || (select s from q) || '%')),
  ranked as (
    select b.*,
           row_number() over (
             partition by (case when b.past and b.tier > 0 then 9 else b.tier end)
             order by b.pin_rank nulls last, b.open desc, (b.listed_by = 'organiser') desc,
                      (case when b.past then null else b.start_date end) asc nulls last,
                      (case when b.past then b.start_date end) desc nulls last, b.full_name) as rn,
           (case when b.past and b.tier > 0 then 9 else b.tier end) as bucket
      from base b
     where not (b.past and b.tier = 4 and (select s from q) is null)
       and not (b.past and b.tier > 0 and coalesce(b.end_date, b.start_date) < current_date - 730 and (select s from q) is null)),
  kept as (
    select * from ranked r
     where ((select s from q) is not null)
        or r.rn <= (case r.bucket when 0 then 4 when 1 then 4 when 2 then 12 when 3 then 12 when 4 then 24 else 12 end))
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', k.id, 'slug', k.slug, 'acronym', k.acronym, 'full_name', k.full_name, 'logo_url', k.logo_url,
           'listed_by', k.listed_by, 'city', k.city, 'country', k.country, 'start_date', k.start_date,
           'end_date', k.end_date, 'dates_tbd', k.dates_tbd, 'past', (k.past and k.tier > 0), 'open', k.open, 'tier', k.tier)
           order by k.bucket, k.rn), '[]'::jsonb)
    from (select * from kept order by bucket, rn limit 60) k;
$$;
revoke all on function public.conference_pick_suggestions(text[], text) from public, anon;
grant execute on function public.conference_pick_suggestions(text[], text) to authenticated;

-- 4. Save the caller's picks (the whole set) ─────────────────────────────────
create or replace function public.set_my_conference_picks(p_ids uuid[], p_source text default 'signup')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
  v_ids uuid[];
  r record;
  v_cv uuid;
  v_kind text;
  v_n int;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select coalesce(array_agg(id), '{}'::uuid[]) into v_ids from (
    select distinct c.id from conferences c
     where c.id = any(coalesce(p_ids, '{}'::uuid[])) and c.is_public
       and not public.conference_is_test(c.slug, c.full_name, c.is_demo)
     limit 60) s;

  -- A pick taken away removes the MUN CV entry it started, only while that entry is untouched.
  delete from mun_cv_entries e
   using conference_picks cp
   where cp.user_id = v_uid and cp.conference_id <> all(v_ids) and e.id = cp.cv_entry_id
     and e.user_id = v_uid and e.source = 'manual'
     and btrim(e.committee) = '' and btrim(e.allocation) = '' and coalesce(e.award, 'None') = 'None'
     and coalesce(array_length(e.awards, 1), 0) = 0 and coalesce(array_length(e.photos, 1), 0) = 0
     and nullif(btrim(coalesce(e.description, '')), '') is null;
  delete from conference_picks where user_id = v_uid and conference_id <> all(v_ids);

  for r in
    select c.id, c.full_name, c.logo_url, c.listed_by, c.start_date, c.end_date
      from conferences c
     where c.id = any(v_ids)
       and not exists (select 1 from conference_picks cp where cp.user_id = v_uid and cp.conference_id = c.id)
  loop
    v_cv := null;
    v_kind := case when coalesce(r.end_date, r.start_date) is not null and coalesce(r.end_date, r.start_date) < current_date
                   then 'attended' else 'want' end;
    if v_kind = 'attended'
       and not exists (select 1 from mun_cv_entries e where e.user_id = v_uid and e.conference_id = r.id) then
      insert into mun_cv_entries (user_id, conference_name, committee, allocation, source, conference_id, logo_url, event_date, entry_type)
      values (v_uid, r.full_name, '', '', 'manual', r.id,
              case when r.listed_by = 'organiser' or r.logo_url like 'https://luruhkwrgisytejswlas.supabase.co/%' then r.logo_url end,
              r.start_date, 'delegate')
      returning id into v_cv;
    end if;
    insert into conference_picks (user_id, conference_id, kind, source, cv_entry_id, open_notified_at)
    values (v_uid, r.id, v_kind, case when p_source = 'profile' then 'profile' else 'signup' end, v_cv,
            -- Already open when picked: they saw that on the card, so no "now open" email later.
            case when v_kind = 'want' and public._conference_taking_applications(r.id) then now() end)
    on conflict (user_id, conference_id) do nothing;
  end loop;

  select count(*) into v_n from conference_picks where user_id = v_uid;
  return jsonb_build_object('ok', true, 'count', v_n);
end $$;
revoke all on function public.set_my_conference_picks(uuid[], text) from public, anon;
grant execute on function public.set_my_conference_picks(uuid[], text) to authenticated;

-- 5. The caller's picks (the picker's saved state, and the Needs Your Attention rows) ──
create or replace function public.my_conference_picks()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id, 'slug', c.slug, 'acronym', c.acronym, 'full_name', c.full_name, 'logo_url', c.logo_url,
           'listed_by', c.listed_by, 'city', c.city, 'country', c.country, 'start_date', c.start_date,
           'end_date', c.end_date, 'dates_tbd', coalesce(c.dates_tbd, false), 'kind', cp.kind,
           'past', (coalesce(c.end_date, c.start_date) is not null and coalesce(c.end_date, c.start_date) < current_date),
           'open', (c.is_public and c.listed_by = 'organiser' and public._conference_taking_applications(c.id)),
           'applied', exists (select 1 from applications a where a.user_id = cp.user_id and a.conference_id = c.id),
           'seen', exists (select 1 from user_seen_markers m where m.user_id = cp.user_id and m.key = 'pick-open:' || c.id),
           'picked_at', cp.created_at) order by cp.created_at), '[]'::jsonb)
    from conference_picks cp join conferences c on c.id = cp.conference_id
   where cp.user_id = auth.uid();
$$;
revoke all on function public.my_conference_picks() from public, anon;
grant execute on function public.my_conference_picks() to authenticated;

-- 6. Admin ───────────────────────────────────────────────────────────────────
create or replace function public.admin_conference_picks(p_limit int default 300)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'totals', (select jsonb_build_object(
        'people', count(distinct user_id), 'picks', count(*),
        'want', count(*) filter (where kind = 'want'), 'attended', count(*) filter (where kind = 'attended'),
        'last_7_days', count(distinct user_id) filter (where created_at >= now() - interval '7 days'),
        'waiting_for_open', count(*) filter (where kind = 'want' and open_notified_at is null))
      from conference_picks),
    'conferences', (select coalesce(jsonb_agg(x order by (x->>'picks')::int desc, x->>'full_name'), '[]'::jsonb) from (
        select jsonb_build_object(
                 'id', c.id, 'slug', c.slug, 'acronym', c.acronym, 'full_name', c.full_name, 'logo_url', c.logo_url,
                 'listed_by', c.listed_by, 'city', c.city, 'country', c.country, 'start_date', c.start_date,
                 'end_date', c.end_date, 'picks', count(*), 'want', count(*) filter (where cp.kind = 'want'),
                 'attended', count(*) filter (where cp.kind = 'attended'),
                 'emailed', count(*) filter (where cp.kind = 'want' and cp.open_notified_at is not null),
                 'open', (c.listed_by = 'organiser' and public._conference_taking_applications(c.id)),
                 'applied', (select count(distinct a.user_id) from applications a
                              where a.conference_id = c.id and a.user_id in (select user_id from conference_picks z where z.conference_id = c.id))) as x
          from conference_picks cp join conferences c on c.id = cp.conference_id
         group by c.id
         order by count(*) desc
         limit greatest(1, least(coalesce(p_limit, 300), 1000))) s));
end $$;
revoke all on function public.admin_conference_picks(int) from public, anon;
grant execute on function public.admin_conference_picks(int) to authenticated;

create or replace function public.admin_user_conference_picks(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_platform_admin() then raise exception 'not_admin'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'id', c.id, 'slug', c.slug, 'acronym', c.acronym, 'full_name', c.full_name, 'listed_by', c.listed_by,
            'city', c.city, 'country', c.country, 'start_date', c.start_date, 'end_date', c.end_date,
            'kind', cp.kind, 'picked_at', cp.created_at, 'emailed_at', cp.open_notified_at,
            'applied', exists (select 1 from applications a where a.user_id = cp.user_id and a.conference_id = c.id))
            order by cp.created_at), '[]'::jsonb)
            from conference_picks cp join conferences c on c.id = cp.conference_id
           where cp.user_id = p_user_id);
end $$;
revoke all on function public.admin_user_conference_picks(uuid) from public, anon;
grant execute on function public.admin_user_conference_picks(uuid) to authenticated;

-- 7. "Applications are open" email ───────────────────────────────────────────
create or replace function public.gv_mail_pick_open(p_conference uuid, p_first_name text default null)
returns jsonb language plpgsql stable set search_path = public as $$
declare
  c record; v_name text; v_short text; v_url text; v_pre text; v_p jsonb;
begin
  select id, slug, acronym, full_name into c from conferences where id = p_conference;
  if not found then return null; end if;
  v_name  := c.full_name;
  v_short := coalesce(nullif(btrim(c.acronym), ''), c.full_name);
  v_url   := 'https://gavelling.com/conferences/' || c.slug;
  v_pre   := 'You picked ' || v_short || ' when you joined Gavelling. You can apply now.';
  v_p := jsonb_build_object(
    'conference', p_conference, 'eyebrow', 'Applications are open',
    'title', 'You can now apply to', 'title_accent', v_short,
    'greeting', case when nullif(btrim(coalesce(p_first_name, '')), '') is not null then 'Hi ' || btrim(p_first_name) || ',' else 'Hi,' end,
    'lead', '**' || v_name || '** has opened applications. You picked it when you joined Gavelling, so we wanted you to hear first.',
    'blocks', jsonb_build_array(
      jsonb_build_object('t', 'p', 'text', 'Applying takes a few minutes, and your details are already filled in from your profile.')),
    'cta', jsonb_build_object('label', 'Apply to ' || v_short, 'url', v_url),
    'signoff', 'team', 'preheader', v_pre, 'marketing', true, 'utm', 'pick-open',
    'reason', 'You are getting this because you picked ' || v_name || ' on Gavelling.');
  return jsonb_build_object(
    'subject', v_short || ' has opened applications',
    'body', 'Hi, ' || v_name || ' has opened applications. You picked it when you joined Gavelling. Apply here: ' || v_url,
    'html', public.gv_mail_html(v_p));
end $$;
revoke all on function public.gv_mail_pick_open(uuid, text) from public, anon, authenticated;

-- PREVIEWS BY DEFAULT (p_preview true inserts nothing). p_test_to sends ONE copy of a real
-- conference's email to that address and marks nothing.
create or replace function public.queue_conference_pick_open_emails(p_preview boolean default true, p_limit int default 40, p_test_to text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record; v_m jsonb; v_n int := 0; v_room int; v_sample jsonb := '[]'::jsonb;
begin
  if p_test_to is not null then
    select c.id into r from conferences c
     where c.is_public and c.listed_by = 'organiser' and public._conference_taking_applications(c.id)
     order by (c.id in (select conference_id from conference_pick_pins)) desc, c.start_date limit 1;
    if not found then return jsonb_build_object('ok', false, 'reason', 'no_open_conference'); end if;
    v_m := public.gv_mail_pick_open(r.id, 'Peter');
    insert into email_outbox (conference_id, recipient_email, subject, body, body_html, status, reply_to, from_name, from_address)
    values (null, p_test_to, '[Test] ' || (v_m->>'subject'), v_m->>'body', v_m->>'html', 'pending',
            'info@gavelling.com', 'Gavelling', 'peter@mail.gavelling.com');
    return jsonb_build_object('ok', true, 'test_to', p_test_to);
  end if;

  if not p_preview then
    -- People who applied on their own need no email.
    update conference_picks cp set open_notified_at = now()
     where cp.kind = 'want' and cp.open_notified_at is null
       and exists (select 1 from applications a where a.user_id = cp.user_id and a.conference_id = cp.conference_id);
  end if;

  -- Pacing: never more than 120 outbox rows in any 10 minutes, across every sender.
  v_room := greatest(0, 120 - (select count(*) from email_outbox where created_at > now() - interval '10 minutes'));
  for r in
    select cp.user_id, cp.conference_id, p.email, split_part(btrim(coalesce(p.display_name, '')), ' ', 1) as first_name
      from conference_picks cp
      join conferences c on c.id = cp.conference_id
      join profiles p on p.id = cp.user_id
     where cp.kind = 'want' and cp.open_notified_at is null
       and c.is_public and c.listed_by = 'organiser'
       and not public.conference_is_test(c.slug, c.full_name, c.is_demo)
       and (coalesce(c.end_date, c.start_date) is null or coalesce(c.end_date, c.start_date) >= current_date)
       and public._conference_taking_applications(c.id)
       and nullif(btrim(coalesce(p.email, '')), '') is not null
       and coalesce(p.notify_email_marketing, true)
       and not public.email_is_opted_out(p.email)
       and not public.email_address_failed(p.email)
       and not exists (select 1 from applications a where a.user_id = cp.user_id and a.conference_id = cp.conference_id)
     order by cp.created_at
     limit least(greatest(coalesce(p_limit, 40), 0), v_room)
  loop
    v_n := v_n + 1;
    if p_preview then
      if v_n <= 5 then v_sample := v_sample || jsonb_build_array(jsonb_build_object('email', r.email, 'conference', r.conference_id)); end if;
      continue;
    end if;
    v_m := public.gv_mail_pick_open(r.conference_id, r.first_name);
    if v_m is null then continue; end if;
    insert into email_outbox (conference_id, recipient_email, subject, body, body_html, status, reply_to, from_name, from_address)
    values (null, r.email, v_m->>'subject', v_m->>'body', v_m->>'html', 'pending',
            'info@gavelling.com', 'Gavelling', 'peter@mail.gavelling.com');
    update conference_picks set open_notified_at = now() where user_id = r.user_id and conference_id = r.conference_id;
  end loop;
  return jsonb_build_object('ok', true, 'preview', p_preview, 'count', v_n, 'sample', v_sample);
end $$;
revoke all on function public.queue_conference_pick_open_emails(boolean, int, text) from public, anon, authenticated;

-- 8. Cron (hourly at :40), SCHEDULED 19 Dec 2026. Stop with: select cron.unschedule('conference-pick-open-emails');
select cron.schedule('conference-pick-open-emails', '40 * * * *', $c$select public.queue_conference_pick_open_emails(false, 40)$c$);
-- One test copy went to info@gavelling.com on 19 Dec 2026: select public.queue_conference_pick_open_emails(true, 40, 'info@gavelling.com');

-- 9. 20 Dec 2026 (Peter): two tabs, Want to go and Been to, and conferences typed in by hand.
-- APPLIED as migrations `conference_picks_tabs_and_custom` and `conference_picks_save_twice_safe`.
--  * conference_pick_custom (user_id, name, kind, source, cv_entry_id): names we do not list, added with Enter.
--    A 'attended' typed name starts a MUN CV entry with no conference_id.
--  * conference_pick_suggestions(p_countries, p_search, p_kind): 'want' = upcoming only, ordered
--    pinned (WorldMUN), the person's countries, spotlights, continent, rest; 'attended' = past
--    conferences of the last ~3 years, the person's countries first (a search also finds upcoming ones).
--  * set_my_conference_picks(p_picks jsonb, p_source): {"conferences":[{"id","kind"}],"custom":[{"name","kind"}]};
--    the kind is the tab's, a conference that is over is always 'attended'. Replaces the uuid[] version.
--  * my_conference_picks, admin_conference_picks ('typed' list) and admin_user_conference_picks include typed names.
-- The live definitions are the truth; read them with pg_get_functiondef before changing anything.
