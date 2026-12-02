-- ─────────────────────────────────────────────────────────────────────────────
-- The Gavelling Advent Calendar (owner, 1 Dec 2026). APPLIED 1 Dec 2026 (migration advent_calendar_2026,
-- Peter's one-off go from Claude Code); the near-miss
-- losing cards in _advent_cells applied the same day as migration advent_near_miss_cards, and the
-- conference vouchers replacing the free MUN as advent_conference_vouchers (Peter's go). The client is
-- src/components/advent/* and src/lib/advent.ts.
--
-- One door a day, 1 to 24 December 2026, once per account. Opening a door is ONE
-- server draw (advent_open_day): the database picks the prize, builds the scratch
-- card's six squares and grants credits or Unlimited in the same transaction, so
-- nothing the browser sends can change the outcome. The card only reveals it.
--
-- The card: six squares, exactly four different symbols on every card. A win is
-- three of the prize's symbol plus three different others; a loss is two pairs and
-- two singles, so no symbol shows three times. The pairs on a loss lean on the big
-- prizes (two free MUNs for a year, two gavels) as near misses.
--
-- Odds (every door, about 20% win something; the "1 free MUN" prize became the two
-- conference vouchers on 1 Dec 2026, owner, migration advent_conference_vouchers):
--   1 credit              13.80%
--   3 credits              4.00%
--   1 month Unlimited      1.60%
--   $10 conference voucher 0.40%   at most 5 a day across everyone
--   $50 conference voucher 0.10%   at most 1 a day across everyone
--   Custom gavel           0.08%   at most 1 a day across everyone
--   Free MUNs for a year   0.02%   at most 1 in the whole calendar
-- On door 1 the hand-fulfilled prizes (vouchers, gavel, free MUNs for a year) cannot be won
-- (owner, 1 Dec 2026): those draws are a losing card, so door 1 wins about 19.4%. A drawn
-- prize over its cap becomes 1 credit. Hand-fulfilled prizes are arranged by the team: one
-- email to the team inbox. Their terms: /terms/advent-calendar (vouchers and free MUNs cover
-- delegate fees of conferences hosted on Gavelling only).
--
-- "Today" is checked against the database clock: a day is accepted when it is the
-- date somewhere on Earth right now (between UTC-12 and UTC+14), so a changed
-- device clock cannot open tomorrow's door early.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.advent_draws (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  year        int  not null default 2026,
  day         int  not null check (day between 1 and 24),
  cells       text[] not null check (array_length(cells, 1) = 6),
  prize       text not null check (prize in ('none','credit_1','credits_3','unlimited_month','voucher_10','voucher_50','gavel','free_mun_year')),
  gavel_name  text check (gavel_name is null or char_length(gavel_name) between 1 and 40),
  created_at  timestamptz not null default now(),
  unique (user_id, year, day)
);
-- 1 Dec 2026 (advent_conference_vouchers): the free MUN prize replaced by the two vouchers.
alter table public.advent_draws drop constraint if exists advent_draws_prize_check;
alter table public.advent_draws add constraint advent_draws_prize_check
  check (prize in ('none','credit_1','credits_3','unlimited_month','voucher_10','voucher_50','gavel','free_mun_year'));
alter table public.advent_draws drop constraint if exists advent_draws_cells_symbols;
alter table public.advent_draws add constraint advent_draws_cells_symbols
  check (cells <@ array['credit_1','credits_3','unlimited_month','voucher_10','voucher_50','gavel','free_mun_year']::text[]);
create index if not exists advent_draws_day_prize on public.advent_draws (year, day, prize);
alter table public.advent_draws enable row level security;
-- No policies: read and written only through the functions below.
revoke all on public.advent_draws from anon, authenticated;

-- The six squares for a prize ('none' = a losing card).
create or replace function public._advent_cells(p_prize text)
returns text[]
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
declare
  syms text[] := array['credit_1','credits_3','unlimited_month','voucher_10','voucher_50','gavel','free_mun_year'];
  pick text[];
  cells text[];
begin
  if p_prize = 'none' then
    -- Near misses (owner, 1 Dec 2026): the two pairs are drawn by weight, so two free MUNs for a
    -- year or two gavels show often and the third never does. Weighted order without replacement.
    select array_agg(s order by power(random(), 1.0 / case s
        when 'free_mun_year' then 6 when 'gavel' then 5 when 'voucher_50' then 3
        when 'voucher_10' then 1.5 when 'unlimited_month' then 1.5 else 1 end) desc)
      into pick from unnest(syms) s;
    cells := array[pick[1], pick[1], pick[2], pick[2], pick[3], pick[4]];
  else
    select array_agg(s order by random()) into pick from unnest(syms) s where s <> p_prize;
    cells := array[p_prize, p_prize, p_prize, pick[1], pick[2], pick[3]];
  end if;
  select array_agg(c order by random()) into cells from unnest(cells) c;
  return cells;
end $$;

create or replace function public._advent_row(d public.advent_draws)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object('day', d.day, 'prize', d.prize, 'cells', to_jsonb(d.cells), 'gavel_name', d.gavel_name)
$$;

-- Every door this account opened this year.
create or replace function public.advent_my_days()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
begin
  if auth.uid() is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(public._advent_row(d) order by d.day)
      from advent_draws d where d.user_id = auth.uid() and d.year = 2026
  ), '[]'::jsonb);
end $$;

-- Open today's door: draw, grant, answer the card. Idempotent per account and day.
create or replace function public.advent_open_day(p_day int)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := auth.uid();
  v_min date := (now() at time zone 'Etc/GMT+12')::date;  -- UTC-12
  v_max date := (now() at time zone 'Etc/GMT-14')::date;  -- UTC+14
  v_date date;
  v_existing public.advent_draws;
  v_row public.advent_draws;
  r double precision := random();
  v_prize text;
  v_end timestamptz;
  v_email text;
  v_name text;
  v_label text;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;
  if p_day is null or p_day < 1 or p_day > 24 then return jsonb_build_object('ok', false, 'reason', 'bad_day'); end if;
  v_date := make_date(2026, 12, p_day);
  if v_date > v_max then return jsonb_build_object('ok', false, 'reason', 'not_yet'); end if;
  if v_date < v_min then return jsonb_build_object('ok', false, 'reason', 'missed'); end if;

  -- One draw per account and day, even with two tabs pressing at once.
  perform pg_advisory_xact_lock(hashtext('advent:' || v_uid::text || ':' || p_day));
  select * into v_existing from advent_draws where user_id = v_uid and year = 2026 and day = p_day;
  if v_existing.id is not null then
    return jsonb_build_object('ok', true, 'already', true) || public._advent_row(v_existing);
  end if;

  v_prize := case
    when r < 0.0002 then 'free_mun_year'
    when r < 0.0010 then 'gavel'
    when r < 0.0020 then 'voucher_50'
    when r < 0.0060 then 'voucher_10'
    when r < 0.0220 then 'unlimited_month'
    when r < 0.0620 then 'credits_3'
    when r < 0.2000 then 'credit_1'
    else 'none' end;

  -- Door 1 (owner, 1 Dec 2026): the hand-fulfilled prizes show on the card and in the list but cannot be won.
  if p_day = any(array[1]) and v_prize in ('free_mun_year', 'gavel', 'voucher_50', 'voucher_10') then
    v_prize := 'none';
  end if;

  -- Caps on the hand-fulfilled prizes, counted under one lock so two winners never race past them.
  if v_prize in ('free_mun_year', 'gavel', 'voucher_50', 'voucher_10') then
    perform pg_advisory_xact_lock(hashtext('advent:caps'));
    if v_prize = 'free_mun_year' and exists (select 1 from advent_draws where year = 2026 and prize = 'free_mun_year') then
      v_prize := 'credit_1';
    elsif v_prize = 'gavel' and exists (select 1 from advent_draws where year = 2026 and day = p_day and prize = 'gavel') then
      v_prize := 'credit_1';
    elsif v_prize = 'voucher_50' and exists (select 1 from advent_draws where year = 2026 and day = p_day and prize = 'voucher_50') then
      v_prize := 'credit_1';
    elsif v_prize = 'voucher_10' and (select count(*) from advent_draws where year = 2026 and day = p_day and prize = 'voucher_10') >= 5 then
      v_prize := 'credit_1';
    end if;
  end if;

  insert into advent_draws (user_id, year, day, cells, prize)
  values (v_uid, 2026, p_day, public._advent_cells(v_prize), v_prize)
  returning * into v_row;

  if v_prize in ('credit_1', 'credits_3') then
    insert into credit_lots (holder_type, user_id, amount, remaining, source)
    values ('user', v_uid, case when v_prize = 'credit_1' then 1 else 3 end, case when v_prize = 'credit_1' then 1 else 3 end, 'grant');
  elsif v_prize = 'unlimited_month' then
    -- The same shape a gift voucher activates (_crisis_gift_activate): 30 days added after any running plan.
    select max(current_period_end) into v_end from subscriptions
     where owner_user_id = v_uid and conference_id is null
       and plan in ('unlimited_monthly','unlimited_yearly','unlimited_trial')
       and status in ('active','trialing') and current_period_end > now();
    v_end := greatest(coalesce(v_end, now()), now()) + interval '30 days';
    insert into subscriptions (conference_id, owner_user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_end)
    values (null, v_uid, null, 'advent:' || v_row.id, 'unlimited_trial', 'trialing', v_end);
  elsif v_prize in ('voucher_10', 'voucher_50', 'gavel', 'free_mun_year') then
    select u.email, coalesce(nullif(trim(p.display_name), ''), u.email) into v_email, v_name
      from auth.users u left join profiles p on p.id = u.id where u.id = v_uid;
    v_label := case v_prize when 'voucher_10' then 'A $10 conference voucher' when 'voucher_50' then 'A $50 conference voucher'
      when 'gavel' then 'A custom gavel' else 'Free MUNs for a year' end;
    insert into email_outbox (conference_id, recipient_email, subject, body, body_html, from_name, from_address, reply_to, personal)
    values (null, 'info@gavelling.com',
      'Advent calendar winner: ' || v_label,
      v_name || ' (' || coalesce(v_email, 'no email') || ') won ' || v_label || ' on door ' || p_day || ' of the advent calendar. Get in touch within 14 days to arrange it (terms: gavelling.com/terms/advent-calendar).',
      '<p>' || replace(replace(v_name, '<', '&lt;'), '>', '&gt;') || ' (' || coalesce(v_email, 'no email') || ') won <b>' || v_label
        || '</b> on door ' || p_day || ' of the advent calendar.</p><p>Get in touch within 14 days to arrange it. Terms: <a href="https://gavelling.com/terms/advent-calendar">gavelling.com/terms/advent-calendar</a></p>',
      'Gavelling', 'peter@mail.gavelling.com', 'info@gavelling.com', true);
  end if;

  return jsonb_build_object('ok', true, 'already', false, 'until', v_end) || public._advent_row(v_row);
end $$;

-- The name to engrave on a won gavel (the team confirms it by email before making it).
create or replace function public.advent_set_gavel_name(p_day int, p_name text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare v_name text := trim(coalesce(p_name, ''));
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'reason', 'signin'); end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then return jsonb_build_object('ok', false, 'reason', 'bad_name'); end if;
  update advent_draws set gavel_name = v_name
   where user_id = auth.uid() and year = 2026 and day = p_day and prize = 'gavel';
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_gavel'); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._advent_cells(text) from public, anon, authenticated;
revoke all on function public._advent_row(public.advent_draws) from public, anon, authenticated;
revoke all on function public.advent_my_days() from public, anon;
revoke all on function public.advent_open_day(int) from public, anon;
revoke all on function public.advent_set_gavel_name(int, text) from public, anon;
grant execute on function public.advent_my_days() to authenticated;
grant execute on function public.advent_open_day(int) to authenticated;
grant execute on function public.advent_set_gavel_name(int, text) to authenticated;

-- Test, rolled back (never a live run): the odds over 100,000 draws.
-- begin;
--   select prize, count(*), round(100.0 * count(*) / 100000, 2) as pct
--     from (select case
--       when r < 0.0002 then 'free_mun_year' when r < 0.0010 then 'gavel' when r < 0.0020 then 'voucher_50'
--       when r < 0.0060 then 'voucher_10' when r < 0.0220 then 'unlimited_month' when r < 0.0620 then 'credits_3' when r < 0.2000 then 'credit_1'
--       else 'none' end as prize from (select random() r from generate_series(1, 100000)) x) y
--    group by 1 order by 2;
-- rollback;
