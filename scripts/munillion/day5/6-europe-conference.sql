-- MUNillion game 5 (1 Dec 2026), question 6: "Name a MUN conference held in Europe" (owner, 30 Nov 2026: Europe, not
-- the EU, to be broader). Answers come straight from Gavelling's public conferences whose next edition is in Europe,
-- counted generously (the UK, Switzerland, Norway, the Balkans, Ukraine, Russia, Türkiye and the Caucasus all count),
-- one per acronym (the edition players picked most, then the earliest). Replaces position 6 of unpublished game 5.
do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 5 and not published;
  if g is null then raise exception 'game 5 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 6;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url)
  values (g, 6, 'Name a MUN conference held in Europe', 'Its next edition, as listed on Gavelling', 'list',
          'Conferences on Gavelling whose next edition is in Europe. The whole continent counts: the UK, Switzerland, Norway, the Balkans, Ukraine, Russia, Türkiye and the Caucasus included',
          'https://gavelling.com/conferences/explore')
  returning id into qid;

  with eur(c) as (values ('Austria'),('Belgium'),('Bulgaria'),('Croatia'),('Cyprus'),('Czech Republic'),('Denmark'),('Estonia'),('Finland'),('France'),('Germany'),('Greece'),('Hungary'),('Ireland'),('Italy'),('Latvia'),('Lithuania'),('Luxembourg'),('Malta'),('Netherlands'),('Poland'),('Portugal'),('Romania'),('Slovakia'),('Slovenia'),('Spain'),('Sweden'),('United Kingdom'),('Switzerland'),('Norway'),('Iceland'),('Liechtenstein'),('Monaco'),('San Marino'),('Andorra'),('Vatican City'),('Türkiye'),('Turkey'),('Serbia'),('Ukraine'),('Albania'),('Montenegro'),('North Macedonia'),('Bosnia and Herzegovina'),('Moldova'),('Georgia'),('Russia'),('Belarus'),('Armenia'),('Azerbaijan'),('Kosovo')),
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
       and c.slug not in ('sc','c2gscesisccr2027','eiun2026','concordiasummit2027','hmce2027','impparis2027','model-nato-germany-2026-5nfzp',
                          'mds2027','vianumoot-t1nju','mgesspring2027','viennaiomun2026','westphaliamunmuimun2027','urjcmunteenviii2027',
                          'eurosima','model-united-nations-of-bilkent-university-s7yp8')),
  one as (select distinct on (k) * from base order by k, picks desc, start_date nulls last),
  named as (select o.*, case when nm = '' then acr when count(*) over (partition by lower(nm)) > 1 then nm || ' (' || city || ')' else nm end answer from one o),
  tiers(slug, tier) as (values
    ('thimun2027',10),('worldmun',10),('limun2027',10),
    ('munish2026',30),('oximun2026',30),('cammun2027',30),('gimun2027',30),('balmun2027',30),
    ('copmun2027',60),('bermun2026',60),('almun2027',60),('munol2027',60),('lsemun2027',60),('habsmun2027',60),('rcimun2027',60),
    ('university-of-reading-model-united-nations-ukreo',60),('hult-model-united-nations-conference-2026-9gg4z',60),('bathmun2026',60),('spsmun2027',60),
    ('medimun2027',60),('euromun2027',60),('maasmun2027',60),('olmun2027',60),('bimun2027',60),('pramun2027',60),('hagamun2027',60),
    ('leimun2027',60),('munisa2026',60),('saimun2027',60),('amstermun2026',60),('pimunparis2027',60),('imunroma2027',60),('rimun2027',60),
    ('ymune2027',60),('germun2027',60),('bcnmun2026',60),
    ('helmun2027',100))
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug)
  select qid, n.answer, coalesce(t.tier, case when n.picks >= 10 then 60 else 85 end),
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

  -- Countries, committees and cities typed instead of a conference.
  insert into public.munillion_wrong_notes (question_id, typed, message) values
    (qid, array['Austria','Belgium','Bulgaria','Croatia','Cyprus','Czech Republic','Czechia','Denmark','Estonia','Finland','France','Germany','Greece','Hungary','Ireland','Italy','Latvia','Lithuania','Luxembourg','Malta','Netherlands','Holland','Poland','Portugal','Romania','Slovakia','Slovenia','Spain','Sweden','European Union','EU','Europe',
                'United Kingdom','UK','England','Scotland','Wales','Britain','Great Britain','Switzerland','Norway','Iceland','Liechtenstein','Monaco','San Marino','Andorra','Türkiye','Turkey','Serbia','Ukraine','Albania','Montenegro','North Macedonia','Bosnia and Herzegovina','Moldova','Georgia','Russia','Belarus','Armenia','Azerbaijan','Kosovo'],
     '{x} is a place. Name a MUN conference held there'),
    (qid, array['UNSC','UNHRC','DISEC','SOCHUM','SPECPOL','ECOSOC','UNGA','ECOFIN','LEGAL','Security Council','General Assembly','WHO','UNICEF','UNESCO','UNEP','ICJ','NATO','EU Council','European Parliament','Crisis','JCC','HCC'],
     '{x} is a committee or a body, not a conference'),
    (qid, array['Paris','Berlin','Rome','Madrid','Barcelona','Amsterdam','The Hague','Hague','Brussels','Vienna','Prague','Warsaw','Budapest','Athens','Lisbon','Dublin','Copenhagen','Stockholm','Helsinki','Riga','Vilnius','Tallinn','Bucharest','Sofia','Zagreb','Ljubljana','Bratislava','Nicosia','Valletta','Luxembourg City','Milan','Munich','Hamburg','Lyon','Maastricht','Rotterdam','Kraków','Krakow',
                'London','Oxford','Cambridge','Edinburgh','Manchester','Geneva','Zurich','Oslo','Istanbul','Ankara','Antalya','Belgrade','Kyiv','Moscow','Baku','Tbilisi','Yerevan','Tirana'],
     '{x} is a city. Name a MUN conference held there');

  -- Every other public conference outside Europe: say where its next edition is (unless its acronym is also an answer).
  with eur(c) as (values ('Austria'),('Belgium'),('Bulgaria'),('Croatia'),('Cyprus'),('Czech Republic'),('Denmark'),('Estonia'),('Finland'),('France'),('Germany'),('Greece'),('Hungary'),('Ireland'),('Italy'),('Latvia'),('Lithuania'),('Luxembourg'),('Malta'),('Netherlands'),('Poland'),('Portugal'),('Romania'),('Slovakia'),('Slovenia'),('Spain'),('Sweden'),('United Kingdom'),('Switzerland'),('Norway'),('Iceland'),('Liechtenstein'),('Monaco'),('San Marino'),('Andorra'),('Vatican City'),('Türkiye'),('Turkey'),('Serbia'),('Ukraine'),('Albania'),('Montenegro'),('North Macedonia'),('Bosnia and Herzegovina'),('Moldova'),('Georgia'),('Russia'),('Belarus'),('Armenia'),('Azerbaijan'),('Kosovo')),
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
         case when coalesce(o.country, '') in ('', 'Online') then o.acr || ' isn' || chr(8217) || 't held in Europe'
              else o.acr || ' is in ' || case when o.country in ('United States','United Arab Emirates','Philippines','Dominican Republic','Bahamas','Maldives') then 'the ' else '' end
                   || o.country || ', which isn' || chr(8217) || 't in Europe' end
    from outside o
   where not exists (select 1 from public.munillion_answers a where a.question_id = qid
                       and (lower(a.answer) = lower(o.acr) or lower(o.acr) = any (select lower(x) from unnest(a.aliases) x)));
end $$;
