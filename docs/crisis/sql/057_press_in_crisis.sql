-- 057_press_in_crisis.sql
-- 14 Dec 2026. APPLIED 14 Dec 2026 (migration crisis_press_in_crisis, owner: "do run the press things"), after a rolled-back test.
--
-- Why: crisis press (code-only members, role 'press', no cabinet) had no working desk and no bell:
--   1. The nav "Press Desk" opened the conference press page, which needs a Gavelling account and a press committee seat.
--   2. Notices are addressed by cabinet and press have none, so they never got a bell notice for published news.
--   3. Approved conference press releases never became crisis News (that layer is untouched: owned by another workstream).
--   4. News waiting for approval notified nobody, and an author never heard the outcome.
--
-- What this does (the conference press layer, _press_deliver, session_broadcasts are NOT touched):
--   A. crisis_news.status gains 'rejected'. crisis_submit_press_release (press only) files a release as a PENDING news draft
--      (status 'draft', author = the press member, source_label = their name), which the existing approval (Needs Your Approval on
--      Command, the Waiting for a reply cards, crisis_publish_news) handles. crisis_review_press_release rejects one (directors).
--      crisis_my_press_releases lists the caller's own releases with status (RLS hides drafts from press, so this is the read).
--   B. crisis_notify_news also reaches press members (cabinet_id null) when the story goes to every room.
--      One INSERT ... SELECT, errors swallowed, so a failed notice never blocks publishing.
--   C. A new draft by a press member or a backroomer notifies the crisis's directors and assistant directors ('news', link 'news');
--      publishing or rejecting a draft notifies its author ('news', plain title).
--
-- Not changed on purpose: crisis_notify_cabinets (only news and the map notices use it; map notices carry fog, so press are not
-- added to them), crisis_notify_resource_change, the conference press layer.

-- ─────────── Status 'rejected' ───────────
alter table public.crisis_news drop constraint crisis_news_status_check;
alter table public.crisis_news add constraint crisis_news_status_check check (status = any (array['draft'::text, 'published'::text, 'rejected'::text]));

-- ─────────── A. The press desk ───────────
create or replace function public.crisis_submit_press_release(p_crisis uuid, p jsonb)
returns uuid
language plpgsql security definer set search_path to 'public'
as $function$
declare me public.crisis_members; t text; b text; nid uuid; pending int;
begin
  me := public.crisis_me(p_crisis);
  if me.id is null or me.role <> 'press' then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  t := btrim(coalesce(p ->> 'title', ''));
  b := btrim(coalesce(p ->> 'body', ''));
  if char_length(t) < 1 or char_length(t) > 140 or char_length(b) < 1 or char_length(b) > 2000 then
    raise exception 'crisis_press_bad_text' using errcode = '22023';
  end if;
  select count(*) into pending from public.crisis_news where crisis_id = p_crisis and author_member_id = me.id and status = 'draft';
  if pending >= 5 then raise exception 'crisis_press_limit' using errcode = '54000'; end if;
  insert into public.crisis_news(crisis_id, title, body, source_label, banner_url, audience_cabinet_id, author_member_id)
  values (p_crisis, t, b, left(nullif(btrim(coalesce(me.display_name, '')), ''), 80), nullif(p ->> 'banner_url', ''), null, me.id)
  returning id into nid;
  return nid;
end $function$;

create or replace function public.crisis_my_press_releases(p_crisis uuid)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare me public.crisis_members;
begin
  me := public.crisis_me(p_crisis);
  if me.id is null or me.role <> 'press' then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'body', n.body, 'banner_url', n.banner_url,
                                        'status', n.status, 'created_at', n.created_at, 'published_at', n.published_at)
                     order by n.created_at desc)
      from (select * from public.crisis_news where crisis_id = p_crisis and author_member_id = me.id order by created_at desc limit 50) n
  ), '[]'::jsonb);
end $function$;

-- Rejecting: directors only, only a waiting press release. (Approving is the existing crisis_publish_news.)
create or replace function public.crisis_review_press_release(p_news uuid, p_approve boolean)
returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare n record;
begin
  select * into n from public.crisis_news where id = p_news for update;
  if not found then raise exception 'crisis_not_found' using errcode = 'P0002'; end if;
  if not public.crisis_is_director(n.crisis_id) then raise exception 'crisis_forbidden' using errcode = '42501'; end if;
  if p_approve then return public.crisis_publish_news(p_news); end if;
  if n.status <> 'draft' then return jsonb_build_object('ok', true, 'already', true); end if;
  if not exists (select 1 from public.crisis_members where id = n.author_member_id and role = 'press') then
    raise exception 'crisis_forbidden' using errcode = '42501';
  end if;
  update public.crisis_news set status = 'rejected' where id = p_news;
  return jsonb_build_object('ok', true);
end $function$;

-- ─────────── B and C. Notices ───────────
create or replace function public.crisis_notify_news()
returns trigger
language plpgsql security definer set search_path to 'public'
as $function$
declare cabs uuid[]; actor uuid; au record; nm text;
begin
  actor := (public.crisis_me(new.crisis_id)).id;

  if new.status = 'published' and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    select array_agg(id) into cabs from public.crisis_cabinets
     where crisis_id = new.crisis_id and (new.audience_cabinet_id is null or id = new.audience_cabinet_id);
    perform public.crisis_notify_cabinets(new.crisis_id, coalesce(cabs, '{}'), 'news',
      coalesce(new.source_label, 'News') || ': ' || left(new.title, 160), left(new.body, 300), 'news', new.id);
    begin
      -- B. A story for every room also reaches the press (they have no cabinet); not the person who published it, nor its author.
      if new.audience_cabinet_id is null then
        insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
        select new.crisis_id, mm.id, 'news', left(coalesce(new.source_label, 'News') || ': ' || left(new.title, 160), 200), left(new.body, 300), 'news', new.id
          from public.crisis_members mm
         where mm.crisis_id = new.crisis_id and mm.role = 'press' and mm.cabinet_id is null
           and mm.id is distinct from actor and mm.id is distinct from new.author_member_id;
      end if;
      -- C. The author hears it was published (a press release or a backroomer's story).
      if new.author_member_id is not null and new.author_member_id is distinct from actor then
        select role into au from public.crisis_members where id = new.author_member_id and crisis_id = new.crisis_id;
        if au.role in ('press', 'backroomer') then
          insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
          values (new.crisis_id, new.author_member_id, 'news',
                  case when au.role = 'press' then 'Your press release was published' else 'Your news story was published' end,
                  left(new.title, 300), 'news', new.id);
        end if;
      end if;
    exception when others then
      raise warning 'crisis news notice failed: %', sqlerrm;
    end;

  elsif new.status = 'rejected' and tg_op = 'UPDATE' and old.status is distinct from 'rejected' then
    begin
      if new.author_member_id is not null and new.author_member_id is distinct from actor
         and exists (select 1 from public.crisis_members where id = new.author_member_id and crisis_id = new.crisis_id) then
        insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
        values (new.crisis_id, new.author_member_id, 'news', 'Your press release was not published', left(new.title, 300), 'news', new.id);
      end if;
    exception when others then
      raise warning 'crisis news notice failed: %', sqlerrm;
    end;

  elsif new.status = 'draft' and tg_op = 'INSERT' and new.author_member_id is not null then
    begin
      -- C. A press release or a backroomer's draft is waiting: tell the directors (not the author).
      select role, display_name into au from public.crisis_members where id = new.author_member_id and crisis_id = new.crisis_id;
      -- A backroomer's draft really waits only when news needs approval or they may not publish news themselves
      -- (otherwise the composer publishes it a moment later and a "waiting" notice would be stale).
      if au.role = 'press' or (au.role = 'backroomer' and (
           coalesce(((select settings from public.crises where id = new.crisis_id) ->> 'newsNeedsApproval')::boolean, true)
           or not public.crisis_can(new.crisis_id, 'news'))) then
        nm := nullif(btrim(coalesce(au.display_name, '')), '');
        insert into public.crisis_notifications(crisis_id, member_id, kind, title, body, link, ref_id)
        select new.crisis_id, mm.id, 'news',
               left(case when au.role = 'press' then 'Press release waiting for approval: ' else 'News waiting for approval: ' end || left(new.title, 140), 200),
               left(case when nm is not null then 'From ' || nm || '. ' else '' end || left(new.body, 300), 600), 'news', new.id
          from public.crisis_members mm
         where mm.crisis_id = new.crisis_id and mm.role in ('director', 'assistant_director')
           and mm.id is distinct from new.author_member_id and mm.id is distinct from actor;
      end if;
    exception when others then
      raise warning 'crisis news notice failed: %', sqlerrm;
    end;
  end if;
  return new;
end $function$;
