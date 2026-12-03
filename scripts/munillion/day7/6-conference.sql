-- MUNillion game 7 (3 Dec 2026), question 6: "Name a MUN conference with 500 or more delegates" (owner's pick, 3 Dec 2026,
-- replacing a plain "Name a MUN conference", which game 1 already asked). Worldwide, by conferences.expected_delegates. Answers come straight from
-- Gavelling's public conferences, one per acronym (the edition players picked most, then the earliest). Names that are
-- not a real name (blank, "mun", a country) fall back to the acronym. Universities count as the conference they run.
-- Rerunnable while game 7 is unpublished.
do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 6;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url)
  values (g, 6, 'Name a MUN conference with 500 or more delegates', 'Anywhere in the world, as listed on Gavelling', 'list',
          'Model UN conferences on Gavelling expecting 500 or more delegates at their next edition',
          'https://gavelling.com/conferences/explore')
  returning id into qid;

  with picks as (select pa.conference_slug s, count(*) n from public.munillion_play_answers pa join public.munillion_plays p on p.id = pa.play_id
                 where p.replay is null and pa.conference_slug is not null group by 1),
  base as (
    select c.slug, trim(c.acronym) acr, c.country,
           trim(regexp_replace(trim(c.full_name), '\s*(''?\d{2}|20\d\d)\s*$', '')) nm,
           case when trim(coalesce(c.city, '')) = lower(trim(coalesce(c.city, ''))) or trim(coalesce(c.city, '')) = upper(trim(coalesce(c.city, ''))) then initcap(trim(coalesce(c.city, ''))) else trim(c.city) end city,
           coalesce(pk.n, 0) picks, c.start_date, c.expected_delegates ed,
           lower(regexp_replace(regexp_replace(trim(c.acronym), '\s*(''?\d{2}|20\d\d)\s*$', ''), '[^a-zA-Z0-9]', '', 'g')) k
      from public.conferences c left join picks pk on pk.s = c.slug
     where c.is_public and coalesce(c.is_demo, false) = false
       and not public.conference_is_test(c.slug, c.full_name, coalesce(c.is_demo, false))
       and coalesce(trim(c.acronym), '') <> '' and c.expected_delegates >= 500),
  one as (select distinct on (k) * from base
           where length(k) >= 3 and k not in ('mun', 'modelun', 'modelunitednations', 'un', 'unitednations')
           order by k, picks desc, start_date nulls last),
  cleaned as (select o.*, case when nm = '' or length(nm) < 5
                                 or lower(nm) in ('mun', 'model un', 'model united nations', 'model united nation', 'united nations', 'conference', 'international model united nations')
                                 or lower(nm) = lower(coalesce(country, '')) or lower(nm) = lower(coalesce(city, ''))
                               then acr else nm end nm2 from one o),
  named0 as (select c.*, case when count(*) over (partition by lower(nm2)) > 1 then nm2 || ' (' || coalesce(nullif(city, ''), country, acr) || ')' else nm2 end answer0 from cleaned c),
  named as (select n.*, case when count(*) over (partition by lower(answer0)) > 1 then nm2 || ' (' || acr || ')' else answer0 end answer from named0 n),
  tiers(slug, tier) as (values
    ('hmunboston2027',10),('thimun2027',10),('hnmun2027',10),
    ('ymun2027',30),('nhsmun2027',30),('worldmun',30),('nmunny2027',30),('lumun2027',30),('naimun2027',30),
    ('vmun2027',100)),
  uni(slug, names) as (values
    ('hmunboston2027', array['Harvard','MUN Harvard','MUNHarvard','University of Harvard','Harvard MUN','Harvard Model UN']),
    ('ymun2027', array['Yale']), ('lumun2027', array['LUMS']), ('oximun2026', array['Oxford']), ('cammun2027', array['Cambridge']),
    ('mcmun27', array['McGill']), ('munuc2027', array['UChicago','University of Chicago']), ('dartmun2027', array['Dartmouth']))
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug)
  select qid, n.answer, coalesce(t.tier, case when n.picks >= 40 then 60 else 85 end),
         array(select distinct x from unnest(array[
           n.acr,
           regexp_replace(n.acr, '\s+', '', 'g'),
           regexp_replace(n.acr, '\s*(''?\d{2}|20\d\d)\s*$', ''),
           case when n.nm2 <> n.acr then n.nm2 end,
           case when n.nm2 ~* '^\S+(\s\S+)?\s+Model United Nations' then replace(n.nm2, 'Model United Nations', 'MUN') end,
           case when n.nm2 ~* '^\S+(\s\S+)?\s+Model United Nations' then replace(n.nm2, 'Model United Nations', 'Model UN') end,
           case when n.k = 'worldmun' then 'World MUN' end,
           case when n.k = 'worldmun' then 'Harvard WorldMUN' end,
           case when n.k = 'worldmun' then 'World Model United Nations' end,
           case when n.k = 'hmunboston' then 'HMUN' end
         ] || coalesce(u.names, '{}'::text[])) x
         where x is not null and length(regexp_replace(x, '[^a-zA-Z0-9]', '', 'g')) >= 3 and lower(x) <> lower(n.answer)
           and lower(regexp_replace(x, '[^a-zA-Z0-9]', '', 'g')) not in ('mun', 'modelun', 'modelunitednations', 'unitednations')),
         'About ' || to_char(n.ed, 'FM999,999') || ' delegates, ' ||
         case when coalesce(n.country, '') in ('', 'Online') then 'online'
              when coalesce(n.city, '') = '' then 'in ' || n.country
              else 'in ' || n.city || ', ' || n.country end,
         case when n.country in (select name from (values ('Online')) v(name)) then null else n.country end, n.slug
    from named n left join tiers t on t.slug = n.slug left join uni u on u.slug = n.slug;

  insert into public.munillion_wrong_notes (question_id, typed, message) values
    (qid, array['UNSC','UNHRC','DISEC','SOCHUM','SPECPOL','ECOSOC','UNGA','ECOFIN','LEGAL','Security Council','General Assembly','WHO','UNICEF','UNESCO','UNEP','ICJ','NATO','Crisis','JCC','HCC'],
     '{x} is a committee or a body, not a conference'),
    (qid, array['UN','United Nations','UN Headquarters','Model United Nations','Model UN','MUN','Model United Nation'],
     'Name one conference, like THIMUN or HMUN'),
    (qid, array['Best Delegate','Gavelling','MyMUN'],
     '{x} is a website, not a conference');

  -- Every smaller conference: say how many delegates it expects (unless its acronym is also an answer).
  with small as (
    select distinct on (lower(regexp_replace(regexp_replace(trim(c.acronym), '\s*(''?\d{2}|20\d\d)\s*$', ''), '[^a-zA-Z0-9]', '', 'g')))
           regexp_replace(trim(c.acronym), '\s*(''?\d{2}|20\d\d)\s*$', '') acr, c.expected_delegates ed
      from public.conferences c
     where c.is_public and coalesce(c.is_demo, false) = false and coalesce(c.expected_delegates, 0) < 500
       and coalesce(trim(c.acronym), '') <> '' and length(regexp_replace(c.acronym, '[^a-zA-Z0-9]', '', 'g')) >= 3
       and not public.conference_is_test(c.slug, c.full_name, coalesce(c.is_demo, false))
     order by lower(regexp_replace(regexp_replace(trim(c.acronym), '\s*(''?\d{2}|20\d\d)\s*$', ''), '[^a-zA-Z0-9]', '', 'g')), c.expected_delegates desc nulls last)
  insert into public.munillion_wrong_notes (question_id, typed, message)
  select qid, array[s.acr],
         case when s.ed is null then s.acr || ' is under 500 delegates, as listed on Gavelling'
              else s.acr || ' expects about ' || s.ed || ' delegates, under 500' end
    from small s
   where lower(regexp_replace(s.acr, '[^a-zA-Z0-9]', '', 'g')) not in ('mun', 'modelun', 'modelunitednations')
     and not exists (select 1 from public.munillion_answers a where a.question_id = qid
                       and (lower(a.answer) = lower(s.acr) or lower(s.acr) = any (select lower(x) from unnest(a.aliases) x)));
end $$;
