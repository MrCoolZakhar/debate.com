-- MUNillion game 6 (2 Dec 2026), question 6: "Name a MUN conference held in the United States". Answers come straight
-- from Gavelling's public conferences whose next edition is in the US, one per acronym (the edition players picked most,
-- then the earliest), plus a wrong note for every conference held elsewhere. Rerunnable while game 6 is unpublished.
do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 6 and not published;
  if g is null then raise exception 'game 6 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 6;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url)
  values (g, 6, 'Name a MUN conference held in the United States', 'Its next edition, as listed on Gavelling', 'list',
          'Conferences on Gavelling whose next edition is in the United States',
          'https://gavelling.com/conferences/explore')
  returning id into qid;

  with eur(c) as (values ('United States')),
  picks as (select pa.conference_slug s, count(*) n from public.munillion_play_answers pa join public.munillion_plays p on p.id = pa.play_id
            where p.replay is null and pa.conference_slug is not null group by 1),
  base as (
    select c.slug, trim(c.acronym) acr, c.country,
           trim(regexp_replace(regexp_replace(trim(c.full_name), '^Harvard\s+', ''), '\s*(''?\d{2}|20\d\d)\s*$', '')) nm,
           case when trim(c.city) = lower(trim(c.city)) or trim(c.city) = upper(trim(c.city)) then initcap(trim(c.city)) else trim(c.city) end city,
           coalesce(pk.n, 0) picks, c.start_date,
           lower(regexp_replace(regexp_replace(trim(c.acronym), '\s*(''?\d{2}|20\d\d)\s*$', ''), '[^a-zA-Z0-9]', '', 'g')) k
      from public.conferences c left join picks pk on pk.s = c.slug
     where c.is_public and coalesce(c.is_demo, false) = false and c.country in (select c from eur)
       and not public.conference_is_test(c.slug, c.full_name, coalesce(c.is_demo, false))
       ),
  one as (select distinct on (k) * from base order by k, picks desc, start_date nulls last),
  named as (select o.*, case when nm = '' then acr when count(*) over (partition by lower(nm)) > 1 then nm || ' (' || city || ')' else nm end answer from one o),
  tiers(slug, tier) as (values
    ('hmunboston2027',10),('hnmun2027',10),('nhsmun2027',10),
    ('ymun2027',30),('nmunny2027',30),('naimun2027',30),('munuc2027',30),('laimun2026',30),
    ('odumunc2027',100))
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug)
  select qid, n.answer, coalesce(t.tier, case when n.picks >= 40 then 60 else 85 end),
         array(select distinct x from unnest(array[
           n.acr,
           regexp_replace(n.acr, '\s+', '', 'g'),
           regexp_replace(n.acr, '\s*(''?\d{2}|20\d\d)\s*$', ''),
           case when n.nm ~* '^\S+(\s\S+)?\s+Model United Nations' then replace(n.nm, 'Model United Nations', 'MUN') end,
           case when n.nm ~* '^\S+(\s\S+)?\s+Model United Nations' then replace(n.nm, 'Model United Nations', 'Model UN') end,
           case when n.k = 'worldmun' then 'World MUN' end,
           case when n.k = 'worldmun' then 'Harvard WorldMUN' end,
           case when n.k = 'worldmun' then 'World Model United Nations' end
         ]) x where x is not null and length(regexp_replace(x, '[^a-zA-Z0-9]', '', 'g')) >= 3 and lower(x) <> lower(n.answer)),
         'Held in ' || n.city || ', ' || n.country, n.country, n.slug
    from named n left join tiers t on t.slug = n.slug;

  -- Places, committees and cities typed instead of a conference.
  insert into public.munillion_wrong_notes (question_id, typed, message) values
    (qid, array['United States','USA','US','America','United States of America','Massachusetts','California','New York State','Texas','Florida','Illinois','Virginia','Connecticut','Pennsylvania','North Carolina','Michigan','Georgia'],
     '{x} is a place. Name a MUN conference held there'),
    (qid, array['UNSC','UNHRC','DISEC','SOCHUM','SPECPOL','ECOSOC','UNGA','ECOFIN','LEGAL','Security Council','General Assembly','WHO','UNICEF','UNESCO','UNEP','ICJ','NATO','Crisis','JCC','HCC'],
     '{x} is a committee or a body, not a conference'),
    (qid, array['Boston','New York','New York City','NYC','Washington','Washington DC','DC','Chicago','Los Angeles','LA','San Francisco','Philadelphia','Atlanta','Miami','Houston','Dallas','Seattle','New Haven','Cambridge','Princeton','Berkeley','Stanford'],
     '{x} is a city. Name a MUN conference held there'),
    (qid, array['Harvard','Yale','Princeton University','Columbia','Georgetown','UPenn','Penn','Cornell','Brown','Dartmouth','UChicago','University of Chicago','Berkeley University','UCLA','Stanford University','MIT'],
     '{x} is a university. Name the MUN conference it runs'),
    (qid, array['UN','United Nations','UN Headquarters'],
     'Name a MUN conference, like NHSMUN or HMUN');

  -- Every other public conference outside the US: say where its next edition is (unless its acronym is also an answer).
  with eur(c) as (values ('United States')),
  outside as (
    select distinct on (lower(regexp_replace(trim(c.acronym), '[^a-zA-Z0-9]', '', 'g')))
           regexp_replace(trim(c.acronym), '\s*(''?\d{2}|20\d\d)\s*$', '') acr, c.country
      from public.conferences c
     where c.is_public and coalesce(c.is_demo, false) = false and coalesce(c.country, '') not in (select c from eur)
       and coalesce(trim(c.acronym), '') <> '' and length(regexp_replace(c.acronym, '[^a-zA-Z0-9]', '', 'g')) >= 3
       and not public.conference_is_test(c.slug, c.full_name, coalesce(c.is_demo, false))
     order by lower(regexp_replace(trim(c.acronym), '[^a-zA-Z0-9]', '', 'g')), c.start_date nulls last)
  insert into public.munillion_wrong_notes (question_id, typed, message)
  select qid, array[o.acr],
         case when coalesce(o.country, '') in ('', 'Online') then o.acr || ' isn' || chr(8217) || 't held in the United States'
              else o.acr || ' is in ' || case when o.country in ('United Kingdom','United Arab Emirates','Netherlands','Philippines','Dominican Republic','Bahamas','Maldives') then 'the ' else '' end
                   || o.country || ', not the United States' end
    from outside o
   where not exists (select 1 from public.munillion_answers a where a.question_id = qid
                       and (lower(a.answer) = lower(o.acr) or lower(o.acr) = any (select lower(x) from unnest(a.aliases) x)));
end $$;
