-- The new emails (Peter, 28 Dec 2026): one layout (gv_mail_card), one switch each in email_design_switches.
-- Every sender: p_preview DEFAULTS TO TRUE and then writes nothing. With false it still does nothing while its switch is off.
-- 'site_pictures' = the pictures in public/email/brand are live on gavelling.com. Emails that need them wait for it.

create table if not exists public.email_design_switches (
  key text primary key, is_on boolean not null default false, what text not null, changed_at timestamptz not null default now());
alter table public.email_design_switches enable row level security;
revoke all on public.email_design_switches from anon, authenticated;
create table if not exists public.email_once (
  key text not null, ref text not null, outbox_id uuid, sent_at timestamptz not null default now(), primary key (key, ref));
alter table public.email_once enable row level security;
revoke all on public.email_once from anon, authenticated;
insert into public.email_design_switches (key, what) values
 ('site_pictures','The pictures in public/email/brand are live on gavelling.com'),
 ('welcome','New welcome (needs site_pictures)'),
 ('code','Never typed the sign-up code: once, one hour later'),
 ('first_application','Organisers: first application'),
 ('first_payment','Organisers: first payment'),
 ('monday','Organisers: Monday email. Replaces the set-up series and checkmark reminders: switch those off the same day'),
 ('catchup','Organisers: monthly catch-up. Goes on with monday'),
 ('chair_today','Chairs: codes on the day'),
 ('chair_tomorrow','Chairs: the day before (needs site_pictures)'),
 ('chair_invite','Chair invite, one reminder after 3 days (needs site_pictures)'),
 ('team_invite','Team invite, one reminder after 3 days'),
 ('week','Delegates: one week to go'),
 ('after','Delegates: two days after')
on conflict (key) do nothing;

create or replace function public.email_design_on(p_key text) returns boolean language sql stable security definer set search_path to 'public','pg_temp' as $$
  select coalesce((select is_on from email_design_switches where key = p_key), false) $$;

create or replace function public._mail_name(p text) returns text language sql immutable set search_path to 'public','pg_temp' as $$
  select case when w is null or w ~ '[@0-9]' or length(w) < 2 or length(w) > 24 then null
              when w = lower(w) or (w = upper(w) and length(w) > 3) then initcap(w) else w end
    from (select nullif(split_part(btrim(regexp_replace(coalesce(p,''),'\s+',' ','g')),' ',1),'') w) x $$;

create or replace function public._mail_dates(s date, e date) returns text language sql immutable set search_path to 'public','pg_temp' as $$
  select case when s is null then null when coalesce(e, s) = s then to_char(s,'FMDD FMMonth YYYY')
    when date_trunc('month',s) = date_trunc('month',e) then to_char(s,'FMDD') || ' to ' || to_char(e,'FMDD FMMonth YYYY')
    when to_char(s,'YYYY') = to_char(e,'YYYY') then to_char(s,'FMDD FMMonth') || ' to ' || to_char(e,'FMDD FMMonth YYYY')
    else to_char(s,'FMDD FMMonth YYYY') || ' to ' || to_char(e,'FMDD FMMonth YYYY') end $$;

-- "the Security Council", but "DISEC".
create or replace function public._mail_the(p text) returns text language sql immutable set search_path to 'public','pg_temp' as $$
  select case when p ~* '^the ' then p when p ~* '\m(council|committee|assembly|parliament|union|organi[sz]ation|cabinet|league|court|commission|agency|programme|fund|bank|corps|senate|congress)\M' then 'the ' || p else p end $$;

-- Gmail puts black behind a see-through WebP. A white-backed copy (scripts/email-logos.cjs), else the original PNG, else nothing.
create or replace function public.email_logo(p_conf uuid, p_logo text) returns text language sql stable security definer set search_path to 'public','pg_temp' as $$
  with x as (select split_part(btrim(coalesce(p_logo,'')),'?',1) src), y as (select src, 'email-assets/logos/' || p_conf || '-' || left(md5(src),8) || '.png' f from x)
  select case when src = '' then null
    when exists (select 1 from storage.objects o where o.bucket_id = 'session-documents' and o.name = f) then 'https://luruhkwrgisytejswlas.supabase.co/storage/v1/object/public/session-documents/' || f
    when src !~* '\.webp$' then gavelling_email_logo_url_v2(src)
    else (select r.old_url from storage_webp_repoint r where r.new_url = src and r.old_url !~* '\.webp$' limit 1) end from y $$;

create or replace function public._mail_conf(p_conf uuid) returns jsonb language sql stable security definer set search_path to 'public','pg_temp' as $$
  select jsonb_build_object('id', c.id, 'slug', c.slug, 'label', l.label, 'name', coalesce(nullif(btrim(c.full_name),''), l.label),
    'from', l.label || ' via Gavelling', 'reply', nullif(btrim(c.contact_email),''),
    'logo', coalesce(email_logo(c.id, c.logo_url), 'https://gavelling.com/cv/gavelling-mark.png'),
    'banner', case when c.banner_url ~* '^https://[^"<>\s]+$' then split_part(c.banner_url,'?',1) else gavelling_email_banner_url_v2(c.banner_url, null) end,
    'dates', _mail_dates(c.start_date, c.end_date), 'start', c.start_date, 'end', coalesce(c.end_date, c.start_date),
    'city', nullif(btrim(c.city),''), 'place', case when lower(coalesce(c.format,'')) = 'online' then 'Online' else nullif(concat_ws(', ', nullif(btrim(c.city),''), nullif(btrim(c.country),'')),'') end,
    'flag', case when lower(coalesce(c.format,'')) = 'online' then null else (select lower(n.code) from country_nearness n where lower(n.name) = lower(btrim(c.country)) limit 1) end,
    'tz', conference_timezone(c.country, c.timezone),
    'manage', 'https://gavelling.com/manage/' || c.slug, 'page', 'https://gavelling.com/conferences/' || c.slug)
  from conferences c, lateral (select coalesce(nullif(btrim(c.acronym),''), btrim(c.full_name)) label) l where c.id = p_conf $$;

create or replace function public._mail_photo(c jsonb) returns jsonb language sql immutable as $$
  select case when c->>'banner' is null then '{}'::jsonb else jsonb_build_object('photo', jsonb_build_object('url', c->>'banner', 'alt', c->>'name')) end $$;

create or replace function public._mail_organisers(p_conf uuid) returns table (user_id uuid, email text, first text) language sql stable security definer set search_path to 'public','pg_temp' as $$
  select co.user_id, lower(btrim(p.email)), _mail_name(p.display_name) from conference_organizers co join profiles p on p.id = co.user_id
   where co.conference_id = p_conf and nullif(btrim(p.email),'') is not null and coalesce(p.notify_email_reminders, true)
     and (co.receives_notifications or (co.role = 'owner' and not exists (select 1 from conference_organizers x where x.conference_id = p_conf and x.receives_notifications))) $$;

-- The plain-text half, from the same words.
create or replace function public.gv_mail_text(p jsonb) returns text language plpgsql stable set search_path to 'public','pg_temp' as $$
declare v text := ''; x jsonb; y jsonb; s text; n text := chr(10) || chr(10);
begin
  if p->'art'->>'kind' = 'number' then v := (p->'art'->>'value') || ' '; end if;
  v := v || (p->>'title');
  if p->'art'->>'kind' = 'codes' then v := v || n || 'Session code (delegates use this): ' || (p->'art'->>'code') || chr(10) || 'Your chair password: ' || (p->'art'->>'password'); end if;
  if p->'art'->>'kind' = 'receipt' then v := v || n || (p->'art'->>'over') || ' ' || (p->'art'->>'amount'); end if;
  for s in select e from jsonb_array_elements_text(coalesce(p->'text','[]')) e loop v := v || n || s; end loop;
  for x in select e from jsonb_array_elements(coalesce(p->'facts','[]')) e loop v := v || chr(10) || (x->>'label') || ': ' || (x->>'value'); end loop;
  if nullif(p->'cta'->>'url','') is not null then v := v || n || (p->'cta'->>'label') || ': ' || (p->'cta'->>'url'); end if;
  if nullif(p->>'cta_note','') is not null then v := v || n || (p->>'cta_note'); end if;
  for x in select e from jsonb_array_elements(coalesce(p->'after','[]')) e loop
    for y in select x where x->>'title' is not null union all select e from jsonb_array_elements(coalesce(x->'items','[]')) e loop
      s := concat_ws(' ', y->>'big', coalesce(y->>'title', y->>'label') || '.', y->>'text', y->>'value', y->>'place', y->>'dates', y->>'url');
      if s <> '' then v := v || n || s; end if;
    end loop;
  end loop;
  if p->'sign' is not null then v := v || n || coalesce(p->'sign'->>'line','') || chr(10) || case p->'sign'->>'who' when 'peter' then 'Peter' else 'Peter and Christian' end; end if;
  v := v || n || '--' || chr(10) || coalesce(p->>'reason','');
  return regexp_replace(replace(replace(v,'**',''),'?.','?'), '\[([^\]\[]+)\]\((https://[^\s()]+)\)', '\1: \2', 'g');
end $$;

-- The only door into the queue for the new emails. The ledger row comes first, so nobody gets one twice.
create or replace function public._mail_put(p_key text, p_ref text, p_to text, p_subject text, p_card jsonb, p_from text, p_reply text default null, p_conf uuid default null, p_after timestamptz default null)
returns uuid language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare v_id uuid;
begin
  if email_is_opted_out(p_to) or email_address_is_unsendable(p_to) then return null; end if;
  insert into email_once (key, ref) values (p_key, p_ref) on conflict do nothing;
  if not found then return null; end if;
  insert into email_outbox (conference_id, subject, body, body_html, recipient_email, from_name, from_address, reply_to, send_after)
  values (p_conf, p_subject, gv_mail_text(p_card) || chr(10) || 'Stop these emails: https://gavelling.com/unsubscribe?t=' || unsubscribe_token_for(p_to),
          gv_mail_card(p_card || jsonb_build_object('utm', p_key)), p_to, p_from, 'notifications@mail.gavelling.com', coalesce(p_reply, 'info@gavelling.com'), p_after)
  returning id into v_id;
  update email_outbox set subject = p_subject where id = v_id and subject <> p_subject;  -- the sender's name already says which conference
  update email_once set outbox_id = v_id where key = p_key and ref = p_ref;
  return v_id;
end $$;

create or replace function public._mail_num(n int) returns text language sql immutable as $$
  select coalesce((array['one','two','three','four','five','six','seven','eight','nine','ten'])[n], n::text) $$;

-- ---------- 1. Welcome ----------
create or replace function public.gv_mail_welcome(p_user uuid, p_first text) returns jsonb language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare g text := 'https://gavelling.com'; b text := g || '/email/brand/'; v_n text; v_next jsonb; s record;
begin
  select total_conferences t, countries k into s from public_conference_stats() limit 1;
  v_n := to_char(s.t + (select count(*) from conferences where is_public and listed_by = 'gavelling'), 'FM999,999') || ' conferences in ' || s.k || ' countries';
  v_next := email_next_conferences(p_user, null, null, 3);
  return jsonb_build_object('preheader', v_n || '. Pick one.', 'title', 'Your first application is free',
    'art', jsonb_build_object('kind','search','url',b||'hero-2026-12.jpg','alt','Go where the debate is','link',g||'/conferences/explore','count',v_n,'logos',b||'logos-2026-12.jpg'),
    'text', jsonb_build_array('Hi ' || coalesce(p_first,'there') || ', thank you for joining Gavelling. One free application is already in your account. Search for a conference'
       || case when jsonb_array_length(v_next) > 0 then ', or start with one of these. All of them are taking applications now.' else ' and apply.' end),
    'after', case when jsonb_array_length(v_next) > 0 then jsonb_build_array(jsonb_build_object('kind','confs','items',v_next)) else '[]'::jsonb end || jsonb_build_array(
      jsonb_build_object('kind','line'), jsonb_build_object('kind','words','title','And here is what else it does'),
      jsonb_build_object('kind','wide','pic',b||'rooms-2026-12.jpg','alt','A chair with a gavel, the chair screen on a laptop and a delegate phone','title','Run a committee, or sit in one','text','Chairs run the speakers, motions and votes from one laptop. Delegates follow on their phones. Free, and you need no account.','label','Start a session','url',g||'/sessions'),
      jsonb_build_object('kind','wide','pic',b||'jobs-2026-12.jpg','alt','Open roles on the Job Board, and a MUN CV','title','Chair, or join a team','text','Conferences look for chairs and organisers on the Job Board. Your MUN CV fills itself in with every committee and award you get here.','label','See the open roles','url',g||'/jobs'),
      jsonb_build_object('kind','wide','pic',b||'run-2026-12.jpg','alt','A conference dashboard, with the live committees in front','title','Running a conference? It is free for you','text','Applications, countries, payments and emails in one place. On the day, every committee live on one screen.','label','List your conference','url',g||'/conferences/new'),
      jsonb_build_object('kind','tool','pic',g||'/games/munillion-og.jpg','alt','MUNillion','title','Seven questions a day','text','MUNillion is our daily MUN game, the same for everyone in the world.','label','Play today''s','url',g||'/munillion')),
    'sign', jsonb_build_object('who','founders','line','We made Gavelling. Reply and we will answer.'), 'reason','You are getting this because you joined Gavelling.');
end $$;

-- ---------- 2. Never typed the code ----------
create or replace function public.queue_code_reminders(p_preview boolean default true) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; c jsonb; v jsonb := '[]'; n int := 0;
begin
  if not p_preview and not email_design_on('code') then return '{"off":true}'; end if;
  for r in select u.id, lower(u.email) email, _mail_name(coalesce(p.display_name, u.raw_user_meta_data->>'display_name', u.raw_user_meta_data->>'full_name')) first
             from auth.users u left join profiles p on p.id = u.id
            where u.email_confirmed_at is null and u.email is not null and not coalesce(u.is_anonymous, false) and u.deleted_at is null
              and u.created_at between now() - interval '24 hours' and now() - interval '1 hour'
              and not exists (select 1 from email_once o where o.key = 'code' and o.ref = u.id::text) order by u.created_at limit 60 loop
    c := jsonb_build_object('preheader','Open the page and we send you a new one.','wash','#DCE8F0','center',true,'art','{"kind":"code"}'::jsonb,'title','Finish with a new code',
      'text', jsonb_build_array('Hi ' || coalesce(r.first,'there') || ', your 6-digit code was never typed in, and codes run out. Press the button and we send you a new one.'),
      'cta', '{"label":"Send me a new code","url":"https://gavelling.com/auth/confirm"}'::jsonb,
      'reason','Somebody typed this address into Gavelling. If it was not you, do nothing and we will not write again.');
    if p_preview then v := v || jsonb_build_object('to', r.email, 'subject', 'Your Gavelling code', 'card', c); n := n + 1;
    elsif _mail_put('code', r.id::text, r.email, 'Your Gavelling code', c, 'Gavelling') is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n, 'rows', v);
end $$;

-- ---------- 3. An organiser's first application, first payment ----------
create or replace function public.queue_organiser_firsts(p_preview boolean default true, p_since interval default interval '1 day') returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; o record; c jsonb; m jsonb; v jsonb := '[]'; n int := 0; s text; g text := 'https://gavelling.com';
begin
  if p_preview or email_design_on('first_application') then
  for r in select a.conference_id, btrim(p.display_name) who, _mail_name(p.display_name) first, p.nationality,
                  (select lower(k.code) from country_nearness k where lower(btrim(p.nationality)) in (lower(k.name), lower(k.code)) limit 1) flag
             from applications a join profiles p on p.id = a.user_id join conferences x on x.id = a.conference_id
            where a.submitted_at > now() - p_since and a.role in ('delegate','head-delegate') and a.status in ('submitted','accepted','assigned')
              and x.listed_by = 'organiser' and is_active_conference(x.id) and not conference_is_test(x.slug, x.full_name, x.is_demo)
              and not exists (select 1 from applications b where b.conference_id = a.conference_id and b.id <> a.id and b.role in ('delegate','head-delegate') and b.user_id is not null and b.submitted_at <= a.submitted_at)
              and not exists (select 1 from conference_organizers z where z.conference_id = a.conference_id and z.user_id = a.user_id) loop
    m := _mail_conf(r.conference_id);
    c := jsonb_build_object('preheader', coalesce(r.first,'Somebody') || ' wants to come to ' || (m->>'label') || '.', 'wash','#F7DFD0','center',true,
      'art', jsonb_strip_nulls(jsonb_build_object('kind','face','name',coalesce(r.first,'?'),'tint','#F2B48C','flag',r.flag,'country',r.nationality)), 'title','Your first delegate just applied',
      'text', jsonb_build_array(coalesce(r.who,'A delegate') || case when r.flag is not null then ' from ' || (select name from country_nearness where lower(code) = r.flag limit 1) else '' end || ' wants to come to **' || (m->>'name') || '**. That is number one.'),
      'cta', jsonb_build_object('label','Read the application','url',(m->>'manage')||'/applications'),
      'after', jsonb_build_array('{"kind":"line"}'::jsonb, '{"kind":"words","title":"What happens next"}'::jsonb, jsonb_build_object('kind','list','items', jsonb_build_array(
        '{"big":"1","title":"You say yes","text":"We tell the delegate for you."}'::jsonb, '{"big":"2","title":"You give them a country","text":"Pick one, or let Gavelling suggest it from their choices."}'::jsonb,
        '{"big":"3","title":"They pay you","text":"By card or bank transfer. You see who has paid."}'::jsonb, '{"big":"4","title":"They get ready","text":"Upload a study guide and the whole committee gets it."}'::jsonb))),
      'sign', '{"who":"peter","line":"Congratulations. Stuck on anything? Reply to me."}'::jsonb, 'reason','We send this once for each conference.');
    for o in select * from _mail_organisers(r.conference_id) loop
      if p_preview then v := v || jsonb_build_object('key','first_application','to',o.email,'subject','Your first delegate just applied','card',c); n := n + 1;
      elsif _mail_put('first_application', r.conference_id || ':' || o.user_id, o.email, 'Your first delegate just applied', c, 'Gavelling', null, r.conference_id) is not null then n := n + 1; end if;
    end loop;
  end loop; end if;

  if p_preview or email_design_on('first_payment') then
  for r in select b.conference_id, b.method, b.paid_at, btrim(p.display_name) who, _mail_name(p.display_name) first,
                  upper(b.currency) || ' ' || regexp_replace(to_char(b.total_cents / 100.0, 'FM999,999,990.00'), '\.00$', '') amount
             from payment_batches b join conferences x on x.id = b.conference_id left join profiles p on p.id = b.payer_user_id
            where b.status = 'paid' and b.method in ('manual','stripe') and b.total_cents > 0 and b.paid_at > now() - p_since
              and x.listed_by = 'organiser' and is_active_conference(x.id) and not conference_is_test(x.slug, x.full_name, x.is_demo)
              and not exists (select 1 from payment_batches z where z.conference_id = b.conference_id and z.id <> b.id and z.status = 'paid' and z.total_cents > 0 and (z.paid_at, z.id) < (b.paid_at, b.id)) loop
    m := _mail_conf(r.conference_id); s := case r.method when 'stripe' then 'card' else 'bank transfer' end;
    c := jsonb_build_object('preheader','From ' || coalesce(r.who,'a delegate') || ', by ' || s || '.','wash','#D6E7DF','center',true,
      'art', jsonb_build_object('kind','receipt','name',coalesce(r.first,'?'),'tint','#F2B48C','over',coalesce(r.who,'A delegate') || ' paid','amount',r.amount,'rows',jsonb_build_array(
         jsonb_build_object('label','To','value',m->>'label'), jsonb_build_object('label','Paid by','value',upper(left(s,1))||substr(s,2)), jsonb_build_object('label','Date','value',to_char(r.paid_at at time zone (m->>'tz'),'FMDD FMMonth YYYY')))),
      'title','Your first payment is in','text', jsonb_build_array(coalesce(r.first,'The delegate') || ' is marked as paid. There is nothing for you to do.'),
      'cta', jsonb_build_object('label','See who has paid','url',(m->>'manage')||'/financials'),
      'after', jsonb_build_array('{"kind":"line"}'::jsonb, jsonb_build_object('kind','list','items', jsonb_build_array(
        '{"title":"Somebody has not paid yet?","text":"Send them a reminder from the same page."}'::jsonb, '{"title":"Somebody paid by bank transfer?","text":"They upload the proof and you accept it."}'::jsonb,
        '{"title":"A whole school is coming?","text":"Their advisor can pay for all of them at once."}'::jsonb))), 'reason','We send this once for each conference.');
    for o in select * from _mail_organisers(r.conference_id) loop
      if p_preview then v := v || jsonb_build_object('key','first_payment','to',o.email,'subject','Your first payment is in: ' || r.amount,'card',c); n := n + 1;
      elsif _mail_put('first_payment', r.conference_id || ':' || o.user_id, o.email, 'Your first payment is in: ' || r.amount, c, 'Gavelling', null, r.conference_id) is not null then n := n + 1; end if;
    end loop;
  end loop; end if;
  return jsonb_build_object('n', n, 'rows', v);
end $$;

-- ---------- 4. Monday, and the monthly catch-up ----------
create or replace function public.queue_organiser_monday(p_preview boolean default true, p_any_time boolean default false) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; o record; c jsonb; m jsonb; st jsonb; it jsonb; items jsonb; v jsonb := '[]'; n int := 0; q int; pf int; steps int; nochair text; subj text; big int; ttl text; t jsonb; act timestamptz; g text := 'https://gavelling.com'; pre text; days int;
begin
  if not p_preview and not email_design_on('monday') then return '{"off":true}'; end if;
  p_any_time := p_any_time and p_preview;
  for r in select x.id, x.slug, x.created_at, x.start_date, x.expected_delegates, coalesce(x.is_verified,false) verified, a.*
             from conferences x cross join lateral (
               select count(*) filter (where ap.submitted_at > now() - interval '7 days') new7,
                      count(*) filter (where ap.role in ('delegate','head-delegate')) total,
                      count(*) filter (where ap.status = 'submitted') waiting, min(ap.submitted_at) filter (where ap.status = 'submitted') oldest,
                      greatest(max(ap.submitted_at), max(ap.decided_at)) last_app
                 from applications ap where ap.conference_id = x.id and ap.user_id is not null and ap.role in ('delegate','head-delegate','faculty-advisor','observer','chair')
                  and ap.status in ('submitted','accepted','assigned','checked-in','rejected')) a
            where is_active_conference(x.id) and x.listed_by = 'organiser' and not conference_is_test(x.slug, x.full_name, x.is_demo)
              and (x.start_date is null or x.start_date > current_date) and x.created_at < now() - interval '2 days'
              and (p_any_time or (extract(isodow from now() at time zone conference_timezone(x.country, x.timezone)) = 1
                   and extract(hour from now() at time zone conference_timezone(x.country, x.timezone)) between 8 and 11)) loop
    select count(*) into q from conference_requests k join lateral (select is_organizer from conference_request_messages mm where mm.request_id = k.id order by created_at desc limit 1) l on true
      where k.conference_id = r.id and k.kind = 'question' and k.status = 'open' and not l.is_organizer;
    select count(*) into pf from payment_batches where conference_id = r.id and status = 'pending' and proof_uploaded_at is not null;
    st := conference_setup_status(r.id);
    steps := case when r.verified then 0 else coalesce(jsonb_array_length(st->'verification_pending'), 0) end;
    if r.new7 = 0 and r.waiting = 0 and q = 0 and pf = 0 and not (steps > 0 and r.created_at > now() - interval '28 days') then continue; end if;
    -- Four Mondays with nothing happening, and it stops until something does.
    act := greatest(r.last_app, r.created_at);
    if (select count(distinct sent_at::date) from email_once where key = 'monday' and ref like r.id || ':%' and sent_at > act) >= 4 then continue; end if;
    m := _mail_conf(r.id); items := '[]'; it := null; days := r.start_date - current_date;
    if q > 0 then items := items || jsonb_build_object('big', q::text, 'title', case when q = 1 then 'question' else 'questions' end || ' without an answer', 'text', '[Reply](' || (m->>'manage') || '/communications)'); end if;
    if pf > 0 then items := items || jsonb_build_object('big', pf::text, 'title', case when pf = 1 then 'payment' else 'payments' end || ' to check', 'text', 'They sent you the proof. [Look at it](' || (m->>'manage') || '/financials)'); end if;
    if steps > 0 then
      select e into it from jsonb_array_elements(st->'items') e where e->>'key' = st->'verification_pending'->>0;
      items := items || jsonb_build_object('pic', g || '/email/verified-blue.png', 'square', true, 'title', case when steps = 1 then 'One step left to your blue checkmark' else initcap(_mail_num(steps)) || ' steps left to your blue checkmark' end,
        'text', coalesce(it->>'todo','') || ' [' || case when steps = 1 then 'Do it now' else 'Do the next one' end || '](' || (m->>'manage') || coalesce(it->>'href','') || ')');
    end if;
    nochair := null;
    select coalesce(nullif(btrim(cc.abbreviation),''), cc.name) into nochair from conference_committees cc where cc.conference_id = r.id and coalesce(cardinality(cc.chair_user_ids),0) = 0
       and (cc.display_chairs is null or cc.display_chairs in ('[]'::jsonb,'null'::jsonb)) and not exists (select 1 from conference_chair_invites i where i.committee_id = cc.id and i.status in ('pending','accepted')) order by cc.created_at limit 1;
    pre := 'Good Monday, {n}.';
    if r.new7 > 0 then big := r.new7; ttl := case when big = 1 then 'new application this week' else 'new applications this week' end; subj := big || ' ' || case when big = 1 then 'new application' else 'new applications' end;
      t := jsonb_build_array(pre || ' **' || r.total || case when r.total = 1 then ' delegate' else ' delegates' end || '** ' || case when r.total = 1 then 'has' else 'have' end || ' applied so far' || case when r.expected_delegates > r.total then ', and you are planning for ' || r.expected_delegates || '.' else '.' end);
      if r.waiting > 0 then t := t || jsonb_build_array('**' || r.waiting || case when r.waiting = 1 then ' person is' else ' people are' end || ' waiting for your answer.** The oldest applied on ' || to_char(r.oldest at time zone (m->>'tz'), case when r.oldest > now() - interval '6 days' then 'FMDay' else 'FMDD FMMonth' end) || '.'); end if;
    elsif r.waiting > 0 then big := r.waiting; ttl := case when big = 1 then 'person is waiting for your answer' else 'people are waiting for your answer' end; subj := big || ' ' || case when big = 1 then 'person is waiting' else 'people are waiting' end;
      t := jsonb_build_array(pre || ' They applied to ' || (m->>'label') || ' and have not heard back yet. The oldest applied on ' || to_char(r.oldest at time zone (m->>'tz'),'FMDD FMMonth') || '.');
    elsif q + pf > 0 then big := q + pf; ttl := case when big = 1 then 'thing is waiting for you' else 'things are waiting for you' end; subj := big || ' ' || case when big = 1 then 'thing is waiting' else 'things are waiting' end;
      t := jsonb_build_array(pre || ' This is what people asked you or sent you at ' || (m->>'label') || '.');
    else big := steps; ttl := case when big = 1 then 'step to your blue checkmark' else 'steps to your blue checkmark' end; subj := big || ' ' || case when big = 1 then 'step' else 'steps' end || ' to go';
      t := jsonb_build_array(pre || ' ' || (m->>'name') || case when days > 0 then ' is ' || days || ' days away.' else ' is on Gavelling.' end || ' With the checkmark, delegates see that your conference is real.');
    end if;
    c := _mail_photo(m) || jsonb_build_object('art', jsonb_build_object('kind','number','value',big::text), 'title', ttl,
      'preheader', case when r.new7 > 0 and r.waiting > 0 then case when r.waiting = 1 then 'One person is' else r.waiting || ' people are' end || ' waiting for an answer.' when steps > 0 then case when steps = 1 then 'One step' else initcap(_mail_num(steps)) || ' steps' end || ' left to your blue checkmark.' else 'What happened, and what is next.' end,
      'cta', jsonb_build_object('label', case when r.waiting > 0 then 'Answer them now' when r.new7 > 0 then 'See who applied' when q + pf > 0 then 'Open my dashboard' else 'Do the next step' end,
        'url', (m->>'manage') || case when r.waiting > 0 or r.new7 > 0 then '/applications' when q + pf > 0 then '' else coalesce(it->>'href','') end),
      'after', case when jsonb_array_length(items) > 0 then jsonb_build_array('{"kind":"line"}'::jsonb, jsonb_build_object('kind','list','items',items)) else '[]'::jsonb end
        || case when nochair is null or days > 120 then '[]'::jsonb when email_design_on('site_pictures') then jsonb_build_array(jsonb_build_object('kind','wide','pic',g||'/email/brand/jobs-2026-12.jpg','alt','Open roles on the Job Board','title',nochair || ' has no chair yet','text','Put the role on the Job Board. People who want to chair look there first.','label','Post the role','url',(m->>'manage')||'/jobs'))
             else jsonb_build_array(jsonb_build_object('kind','words','title',nochair || ' has no chair yet','text','People who want to chair look on the Job Board first. [Post the role](' || (m->>'manage') || '/jobs)')) end,
      'reason','You get this on Mondays because you organise ' || (m->>'label') || '.');
    for o in select * from _mail_organisers(r.id) loop
      c := jsonb_set(c, '{text}', jsonb_set(t, '{0}', to_jsonb(replace(t->>0, ', {n}.', case when o.first is null then '.' else ', ' || o.first || '.' end))));
      if p_preview then v := v || jsonb_build_object('key','monday','to',o.email,'subject','Your week at ' || (m->>'label') || ': ' || subj,'card',c); n := n + 1;
      elsif _mail_put('monday', r.id || ':' || o.user_id || ':' || to_char(now() at time zone (m->>'tz'),'IYYY-IW'), o.email, 'Your week at ' || (m->>'label') || ': ' || subj, c, 'Gavelling', null, r.id) is not null then
        n := n + 1; update conference_organizers set reminder_digest_sent_at = now() where conference_id = r.id and user_id = o.user_id;  -- the three-day list then waits
      end if;
    end loop;
  end loop;
  return jsonb_build_object('n', n, 'rows', v);
end $$;

create or replace function public.queue_organiser_catchup(p_preview boolean default true, p_limit int default 40) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; c jsonb; m jsonb; st jsonb; rw jsonb; left_n int; v jsonb := '[]'; n int := 0; subj text; g text := 'https://gavelling.com';
begin
  if not p_preview and not email_design_on('catchup') then return '{"off":true}'; end if;
  for r in select x.id, x.created_at, x.start_date, p.id uid, lower(btrim(p.email)) email, _mail_name(p.display_name) first
             from conferences x join profiles p on p.id = x.organizer_id join auth.users u on u.id = p.id
            where is_active_conference(x.id) and x.listed_by = 'organiser' and not coalesce(x.dates_tbd,false) and not conference_is_test(x.slug, x.full_name, x.is_demo)
              and x.start_date > current_date + 14 and x.created_at < now() - interval '30 days' and coalesce(u.last_sign_in_at, x.created_at) < now() - interval '21 days'
              and coalesce(p.notify_email_reminders, true) and extract(hour from now() at time zone conference_timezone(x.country, x.timezone)) between case when p_preview then 0 else 9 end and case when p_preview then 23 else 17 end
              and not exists (select 1 from conference_organizers z where z.conference_id = x.id and z.user_id = p.id and z.setup_nudges_opted_out)
              and not exists (select 1 from applications ap where ap.conference_id = x.id and greatest(ap.submitted_at, ap.decided_at) > now() - interval '21 days')
              and not exists (select 1 from email_once e where e.key in ('monday','catchup') and e.ref like x.id || ':%' and e.sent_at > now() - interval '29 days')
            order by x.start_date loop
    exit when n >= p_limit;
    st := conference_setup_status(r.id);
    select jsonb_agg(jsonb_build_object('label', case e->>'key' when 'page' then 'Your page' when 'committees' then 'Your committees' when 'applications' then 'Applications' when 'share' then 'Telling people about it' when 'financials' then 'How delegates pay you' when 'chairs' then 'Chairs and team' else e->>'title' end,
             'value', case when (e->>'done')::boolean then 'Done' else '[' || case e->>'key' when 'applications' then 'Open them' when 'financials' then 'Choose' when 'share' then 'Share it' when 'committees' then 'Add them' when 'chairs' then 'Find them' else 'Finish it' end || '](' || g || '/manage/' || (st->>'slug') || (e->>'href') || ')' end)),
           count(*) filter (where not (e->>'done')::boolean) into rw, left_n from jsonb_array_elements(st->'items') e where e->>'key' <> 'tour';
    if coalesce(left_n,0) = 0 then continue; end if;
    m := _mail_conf(r.id); subj := 'Hey, how is ' || (m->>'label') || ' going?';
    c := jsonb_build_object('preheader','Your page is still here. ' || case when left_n = 1 then 'One thing is' else initcap(_mail_num(left_n)) || ' things are' end || ' missing.','wash','#F1E8D3','title','Hey, how is it going?',
      'text', jsonb_build_array('Hi ' || coalesce(r.first,'there') || ', you made this page in ' || to_char(r.created_at,'FMMonth') || ' and we have not seen you for a while. It is all still here, and there are **' || (r.start_date - current_date) || ' days** left.' || case when r.start_date - current_date > 45 then ' That is plenty.' else '' end),
      'after', jsonb_build_array('{"kind":"line"}'::jsonb,'{"kind":"words","title":"Where you stopped"}'::jsonb, jsonb_build_object('kind','rows','items',rw))
        || case when email_design_on('site_pictures') then jsonb_build_array(jsonb_build_object('kind','wide','pic',g||'/email/brand/floor-2026-12.jpg','alt','Two live committees: who is speaking and who is next','title','You may have missed this','text','During the conference you can watch every committee on one screen: who is speaking, and which room needs you.','label','See how it works','url',g||'/sessions')) else '[]'::jsonb end,
      'cta', jsonb_build_object('label','Finish my page','url',m->>'manage'),'sign','{"who":"peter","line":"Did your plans change? Reply with one line. I read all of them."}'::jsonb,'reason','You get this once a month while ' || (m->>'label') || ' is not finished.')
      || case when m->>'banner' is not null then jsonb_build_object('art', jsonb_build_object('kind','card','photo',m->>'banner','logo',m->>'logo','name',m->>'name','meta',concat_ws(', ', m->>'dates', m->>'place'))) else '{}'::jsonb end;
    if p_preview then v := v || jsonb_build_object('key','catchup','to',r.email,'subject',subj,'card',c); n := n + 1;
    elsif _mail_put('catchup', r.id || ':' || to_char(now(),'YYYY-MM'), r.email, subj, c, 'Peter at Gavelling', null, r.id) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n, 'rows', v);
end $$;

-- ---------- 5. Chairs: today and tomorrow (called by queue_chair_session_reminders) ----------
create or replace function public.gv_mail_chair_codes(p_today boolean, p_conf uuid, p_committee text, p_name text, p_code text, p_password text, p_url text) returns jsonb language sql stable security definer set search_path to 'public','pg_temp' as $$
  select case when p_today then jsonb_build_object('subject','Today: your codes for ' || _mail_the(p_committee),'preheader','Open the room, take roll call, begin.','wash','#CFE0D4','center',true,
      'art',jsonb_build_object('kind','codes','code',p_code,'password',p_password),'title','Your committee opens today',
      'text',jsonb_build_array('Hi ' || coalesce(_mail_name(p_name),'there') || ', everything for **' || p_committee || '** is here.'),'cta',jsonb_build_object('label','Open my committee','url',p_url),
      'after',jsonb_build_array('{"kind":"line"}'::jsonb, jsonb_build_object('kind','list','items',jsonb_build_array('{"big":"1","title":"Show the code","text":"Press it at the top of your screen. It opens full size with a QR code."}'::jsonb,'{"big":"2","title":"Take roll call","text":"Then press Begin Session."}'::jsonb,'{"big":"3","title":"Add speakers and press Start","text":"Motions, caucuses and votes run from the same screen."}'::jsonb))))
    else jsonb_build_object('subject','You chair ' || _mail_the(p_committee) || ' tomorrow','preheader','Open your room tonight and try it once.','wash','#DCE8F0',
      'art','{"kind":"picture","url":"https://gavelling.com/email/brand/tomorrow-2026-12.jpg","alt":"The chair screen with Brazil on the floor"}'::jsonb,'title','Tomorrow, this is your room',
      'text',jsonb_build_array('Hi ' || coalesce(_mail_name(p_name),'there') || ', open **' || p_committee || '** tonight and press a few buttons, so the first time is not in front of your delegates. It runs in the browser.'),
      'facts',jsonb_build_array(jsonb_build_object('label','Session code','value',p_code),jsonb_build_object('label','Chair password','value',p_password)),'cta',jsonb_build_object('label','Open my committee','url',p_url),
      'after',jsonb_build_array('{"kind":"line"}'::jsonb, jsonb_build_object('kind','pair','items',jsonb_build_array('{"pic":"https://gavelling.com/email/brand/motions-2026-12.jpg","alt":"The motions list","title":"Motions, in order","text":"The most disruptive one comes first. Accept it and the rest fall."}'::jsonb,'{"pic":"https://gavelling.com/email/brand/scoreboard-2026-12.jpg","alt":"The scoreboard","title":"Awards, on record","text":"Speeches, motions and papers are scored as they happen."}'::jsonb)))) end
    || jsonb_build_object('reason','You chair at ' || (m->>'label') || '. Keep the password to yourself.' || case when m->>'reply' is not null then ' Reply to reach the organisers.' else '' end)
  from (select _mail_conf(p_conf) m) x $$;

-- ---------- 6. Invites nobody answered: one reminder, after three days ----------
create or replace function public.queue_invite_nudges(p_preview boolean default true) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; c jsonb; m jsonb; v jsonb := '[]'; n int := 0; subj text; g text := 'https://gavelling.com'; pics boolean := email_design_on('site_pictures'); names text[]; ppl jsonb;
begin
  for r in select 'chair_invite' key, i.id, i.conference_id, lower(btrim(i.email)) email, _mail_name(i.invited_name) first, i.token, i.created_at, _mail_name(b.display_name) inviter, cc.name committee, cc.logo_url emblem
             from conference_chair_invites i join conferences x on x.id = i.conference_id left join conference_committees cc on cc.id = i.committee_id left join profiles b on b.id = i.invited_by
            where i.status = 'pending' and i.responded_at is null and i.created_at between now() - interval '10 days' and now() - interval '3 days' and x.status <> 'archived' and x.start_date > current_date + 1
              and not conference_is_test(x.slug, x.full_name, x.is_demo) and nullif(btrim(i.email),'') is not null
           union all
           select 'team_invite', i.id, i.conference_id, lower(btrim(i.email)), null, i.token, i.created_at, _mail_name(b.display_name), null, null
             from conference_organizer_invites i join conferences x on x.id = i.conference_id left join profiles b on b.id = i.invited_by
            where i.status = 'pending' and i.responded_at is null and i.created_at between now() - interval '10 days' and now() - interval '3 days' and x.status <> 'archived' and x.start_date > current_date + 1
              and not conference_is_test(x.slug, x.full_name, x.is_demo) and nullif(btrim(i.email),'') is not null loop
    if not p_preview and not email_design_on(r.key) then continue; end if;
    m := _mail_conf(r.conference_id);
    if r.key = 'chair_invite' then
      subj := case when r.committee is null then 'Will you chair at ' || (m->>'label') || '?' else 'Will you chair ' || _mail_the(r.committee) || '?' end;
      c := jsonb_build_object('preheader',coalesce(r.inviter || ' at ' || (m->>'label') || ' is','The organisers are') || ' waiting for your answer.','wash','#DCE8F0','center',true,
        'art',jsonb_build_object('kind','chair','emblem',coalesce(case when r.emblem !~* '\.webp' then gavelling_email_logo_url_v2(r.emblem) end, m->>'logo'),'name',coalesce(r.committee, m->>'name')),'title',subj,
        'text',jsonb_build_array('Hi ' || coalesce(r.first,'there') || ', ' || coalesce(r.inviter || ' from ','') || '**' || (m->>'name') || '** asked you on ' || to_char(r.created_at,'FMDD FMMonth') || ', and the invitation is still open.'),
        'facts',jsonb_build_array(jsonb_build_object('label','When','value',m->>'dates')) || case when m->>'place' is not null then jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('label','Where','value',m->>'place','flag',m->>'flag'))) else '[]'::jsonb end || case when exists (select 1 from application_role_configs rc where rc.conference_id = r.conference_id and rc.role = 'chair' and rc.is_enabled and resolve_phase_fee(rc.fee_phases, rc.fee_amount) = 0)
             and not exists (select 1 from conference_special_fees sf where sf.conference_id = r.conference_id and sf.removed_at is null and (sf.role = 'chair' or 'chair' = any(sf.roles))) then jsonb_build_array('{"label":"Your fee","value":"None"}'::jsonb) else '[]'::jsonb end,
        'cta',jsonb_build_object('label','Yes, I will chair','url',g||'/invites/chair/'||r.token),'cta_note','Can''t make it? [Say no here]('||g||'/invites/chair/'||r.token||'), so they can ask somebody else.',
        'after',jsonb_build_array('{"kind":"line"}'::jsonb,jsonb_build_object('kind','wide','pic',g||'/email/brand/chairing-2026-12.jpg','alt','The chair screen with Brazil on the floor','title','This is what you chair with','text','Everything is on one screen. Try it at home first, with a room of your own.','label','Try it now','url',g||'/sessions')));
    else
      select array_agg(f order by o, d) into names from (select _mail_name(p.display_name) f, (co.role <> 'owner')::int o, min(co.created_at) d from conference_organizers co join profiles p on p.id = co.user_id where co.conference_id = r.conference_id and _mail_name(p.display_name) is not null group by 1, 2 order by 2, 3 limit 3) z;
      select jsonb_agg(jsonb_build_object('name', nm, 'tint', (array['#F2B48C','#9CC3B0','#E8CF7A'])[i])) into ppl from unnest(names) with ordinality u(nm, i);
      subj := case when r.inviter is null then 'You are invited to the ' || (m->>'label') || ' team' else r.inviter || ' wants you on the ' || (m->>'label') || ' team' end;
      c := jsonb_build_object('preheader','Your invitation is still open.','wash','#E6E0F0','center',true,'art',jsonb_build_object('kind','team','people',coalesce(ppl,'[]'::jsonb)),
        'title',case when r.inviter is null then 'You are invited to the team' else r.inviter || ' wants you on the team' end,
        'text',jsonb_build_array(case coalesce(cardinality(names),0) when 0 then 'The organisers are' when 1 then names[1] || ' is' when 2 then names[1] || ' and ' || names[2] || ' are' else names[1] || ', ' || names[2] || ' and ' || names[3] || ' are' end || ' already planning **' || (m->>'name') || '**. Your invitation is still open.'),
        'cta',jsonb_build_object('label','Join the team','url',g||'/invites/organizer/'||r.token),
        'after',jsonb_build_array('{"kind":"line"}'::jsonb,'{"kind":"words","title":"Once you are in, you can"}'::jsonb) || jsonb_build_array(case when pics then jsonb_build_object('kind','wide','pic',g||'/email/brand/run-2026-12.jpg','alt','The conference dashboard, with the live committees in front','title','See the whole conference','text','Answer applications, give everyone a country, see who has paid and write to all of them at once.')
           else '{"kind":"list","items":[{"big":"1","title":"Answer applications","text":"And give everyone a country."},{"big":"2","title":"See who has paid","text":"Card and bank transfer, on one page."},{"big":"3","title":"Write to all of them at once","text":"Delegates, chairs and advisors."}]}'::jsonb end));
    end if;
    c := c || jsonb_build_object('reason',(m->>'label') || ' invited you.' || case when m->>'reply' is not null then ' Reply to reach the organisers.' else '' end);
    if p_preview then v := v || jsonb_build_object('key',r.key,'to',r.email,'subject',subj,'card',c); n := n + 1;
    elsif _mail_put(r.key, r.id::text, r.email, subj, c, m->>'from', m->>'reply', r.conference_id) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n, 'rows', v);
end $$;

-- ---------- 7. Delegates: one week to go, and two days after ----------
create or replace function public.queue_delegate_moments(p_preview boolean default true, p_any_time boolean default false) returns jsonb language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare r record; c jsonb; m jsonb; v jsonb := '[]'; n int := 0; subj text; g text := 'https://gavelling.com'; pics boolean := email_design_on('site_pictures'); fl text; d int; nx jsonb; who text; at_ timestamptz;
begin
  p_any_time := p_any_time and p_preview;
  for r in select case when l.today = x.start_date - 7 then 'week' else 'after' end key, x.id conf, x.start_date sd, coalesce(x.end_date, x.start_date) ed, a.id app, a.user_id, a.payment_status, a.assigned_country_name country, a.assigned_country_code code, cc.name committee,
                  lower(btrim(p.email)) email, _mail_name(p.display_name) first, row_number() over (order by x.id, a.id) rn
             from conferences x cross join lateral (select (now() at time zone conference_timezone(x.country, x.timezone)) lt, (now() at time zone conference_timezone(x.country, x.timezone))::date today) l
             join applications a on a.conference_id = x.id and a.role in ('delegate','head-delegate') and a.user_id is not null and a.status in ('accepted','assigned','checked-in')
             join profiles p on p.id = a.user_id and nullif(btrim(p.email),'') is not null and coalesce(p.notify_email_conferences, true)
             left join conference_committees cc on cc.id = a.assigned_committee_id
            where x.status <> 'archived' and not coalesce(x.dates_tbd,false) and coalesce(x.end_date, x.start_date) - x.start_date <= 14 and not conference_is_test(x.slug, x.full_name, x.is_demo)
              and case when p_any_time then x.start_date between l.today and l.today + 14 or coalesce(x.end_date, x.start_date) between l.today - 7 and l.today - 1
                       else (l.today = x.start_date - 7 and extract(hour from l.lt) between 9 and 12) or (l.today = coalesce(x.end_date, x.start_date) + 2 and extract(hour from l.lt) between 16 and 19) end
              and (p_any_time or not exists (select 1 from email_once e where e.key = case when l.today = x.start_date - 7 then 'week' else 'after' end and e.ref = a.id::text)) loop
    if p_any_time then r.key := case when r.sd >= current_date then 'week' else 'after' end; end if;
    if not p_preview and not email_design_on(r.key) then continue; end if;
    m := _mail_conf(r.conf); fl := (select lower(k.code) from country_nearness k where lower(k.code) = lower(r.code) limit 1); who := concat_ws(', ', nullif(btrim(r.country),''), nullif(btrim(r.committee),''));
    if r.key = 'week' then
      subj := (m->>'label') || ' is in 7 days';
      c := _mail_photo(m) || jsonb_build_object('preheader','Where, when, and what to bring.','art',jsonb_build_object('kind','leaf','month',to_char(r.sd,'FMMonth'),'day',to_char(r.sd,'FMDD')),'title','One week to go',
        'text',jsonb_build_array('Hi ' || coalesce(r.first,'there') || ', everything you need for **' || (m->>'name') || '** is here.'),
        'facts',case when nullif(btrim(r.country),'') is not null then jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('label','You are','value',r.country,'flag',fl))) else '[]'::jsonb end || case when r.committee is not null then jsonb_build_array(jsonb_build_object('label','In','value',r.committee)) else '[]'::jsonb end
          || jsonb_build_array(jsonb_build_object('label','When','value',m->>'dates')) || case when m->>'place' is not null then jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('label','Where','value',m->>'place','flag',m->>'flag'))) else '[]'::jsonb end || case when r.payment_status = 'paid' then jsonb_build_array('{"label":"Your fee","value":"Paid"}'::jsonb) else '[]'::jsonb end,
        'cta',jsonb_build_object('label','Open my conference','url',m->>'page'),
        'after',jsonb_build_array('{"kind":"line"}'::jsonb, case when pics then jsonb_build_object('kind','wide','pic',g||'/email/brand/phones-2026-12.jpg','alt','A delegate phone with the speakers list and a Request to speak button','title','Bring your phone','text','Your committee runs on it. See when you speak, ask for the floor and hand in your papers.')
          else '{"kind":"words","title":"Bring your phone","text":"Your committee runs on it. See when you speak, ask for the floor and hand in your papers."}'::jsonb end),
        'reason',case when m->>'reply' is not null then 'Reply to this email to reach the organisers. ' else '' end || 'Made with Gavelling for ' || (m->>'label') || '.');
    else
      if not exists (select 1 from mun_cv_entries e where e.user_id = r.user_id and e.conference_id = r.conf and not coalesce(e.is_private,false)) then continue; end if;
      d := r.ed - r.sd + 1; subj := (m->>'label') || ' is on your MUN CV'; nx := email_next_conferences(r.user_id, null, array[r.conf], 3);
      c := jsonb_build_object('preheader',case when who <> '' then who || '. ' else '' end || 'Where next?','wash','#D6E7DF','title',case when nullif(btrim(r.country),'') is null then subj when d = 1 then 'A day as ' || r.country || '. Now it is on your CV' else initcap(_mail_num(d)) || ' days as ' || r.country || '. Now it is on your CV' end,
        'text',jsonb_build_array('Hi ' || coalesce(r.first,'there') || ', thank you for being part of **' || (m->>'name') || '**.' || case when who <> '' then ' **' || who || '** is saved to your MUN CV.' else ' It is saved to your MUN CV.' end),
        'cta',jsonb_build_object('label','See my MUN CV','url',g||'/account/cv'),'after',case when jsonb_array_length(nx) > 0 then jsonb_build_array('{"kind":"line"}'::jsonb,'{"kind":"words","title":"Where next?"}'::jsonb,jsonb_build_object('kind','confs','items',nx)) else '[]'::jsonb end,
        'reason','You were a delegate at ' || (m->>'label') || ' on Gavelling.') || case when fl is not null then jsonb_build_object('art',jsonb_build_object('kind','flag','code',fl,'name',r.country)) else '{}'::jsonb end;
    end if;
    -- 100 at a time, ten minutes apart: a big conference must never trip the brake that stops all email.
    at_ := now() + ((r.rn - 1) / 100) * interval '10 minutes';
    if p_preview then v := v || jsonb_build_object('key',r.key,'to',r.email,'subject',subj,'card',c); n := n + 1; exit when n >= 40;
    elsif _mail_put(r.key, r.app::text, r.email, subj, c, m->>'from', m->>'reply', r.conf, at_) is not null then n := n + 1; end if;
  end loop;
  return jsonb_build_object('n', n, 'rows', v);
end $$;

do $$ declare f text; begin
  foreach f in array array['email_design_on(text)','_mail_name(text)','_mail_dates(date,date)','_mail_the(text)','email_logo(uuid,text)','_mail_conf(uuid)','_mail_photo(jsonb)','_mail_organisers(uuid)','gv_mail_text(jsonb)','_mail_put(text,text,text,text,jsonb,text,text,uuid,timestamptz)','_mail_num(int)','gv_mail_welcome(uuid,text)','queue_code_reminders(boolean)','queue_organiser_firsts(boolean,interval)','queue_organiser_monday(boolean,boolean)','queue_organiser_catchup(boolean,int)','gv_mail_chair_codes(boolean,uuid,text,text,text,text,text)','queue_invite_nudges(boolean)','queue_delegate_moments(boolean,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; execute 'grant execute on function public.' || f || ' to service_role';
  end loop; end $$;
