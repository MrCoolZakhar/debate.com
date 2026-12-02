do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 6 and not published;
  if g is null then raise exception 'game 6 missing or already published'; end if;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 4, 'Name a city that hosts a UN headquarters', 'Of the UN itself or of a UN agency, fund or programme', 'list', 'The UN System Chart and the UN Chief Executives Board directory list where each UN body is headquartered.', 'https://www.un.org/en/delivering-results/un-system-chart', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'New York', 10, array['NYC','New York City','NY']::text[], 'UN HQ, UNDP, UNICEF, UNFPA, UN Women', 'United States', null),
    (qid, 'Geneva', 10, array['Genève','Geneve','Genf']::text[], 'WHO, ILO, ITU, WIPO, WMO, UNHCR', 'Switzerland', null),
    (qid, 'Vienna', 10, array['Wien']::text[], 'IAEA, UNIDO, UNODC', 'Austria', null),
    (qid, 'Nairobi', 30, '{}'::text[], 'UNEP and UN-Habitat', 'Kenya', null),
    (qid, 'Paris', 30, '{}'::text[], 'UNESCO', 'France', null),
    (qid, 'Rome', 30, array['Roma']::text[], 'FAO, IFAD and WFP', 'Italy', null),
    (qid, 'Washington D.C.', 30, array['Washington','Washington DC','DC','D.C.']::text[], 'World Bank Group and IMF', 'United States', null),
    (qid, 'The Hague', 30, array['Den Haag','''s-Gravenhage']::text[], 'International Court of Justice', 'Netherlands', null),
    (qid, 'Bonn', 60, '{}'::text[], 'UNFCCC, UNCCD and UN Volunteers', 'Germany', null),
    (qid, 'Montreal', 60, '{}'::text[], 'ICAO', 'Canada', null),
    (qid, 'London', 60, '{}'::text[], 'International Maritime Organization', 'United Kingdom', null),
    (qid, 'Bangkok', 60, '{}'::text[], 'UN regional commission ESCAP', 'Thailand', null),
    (qid, 'Addis Ababa', 60, array['Addis']::text[], 'UN regional commission ECA', 'Ethiopia', null),
    (qid, 'Copenhagen', 60, array['København','Kobenhavn']::text[], 'UNOPS', 'Denmark', null),
    (qid, 'Bern', 60, array['Berne']::text[], 'Universal Postal Union', 'Switzerland', null),
    (qid, 'Tokyo', 60, '{}'::text[], 'United Nations University', 'Japan', null),
    (qid, 'Santiago', 60, array['Santiago de Chile']::text[], 'UN regional commission ECLAC', 'Chile', null),
    (qid, 'Madrid', 60, '{}'::text[], 'UN Tourism', 'Spain', null),
    (qid, 'Beirut', 60, array['Beyrouth']::text[], 'UN regional commission ESCWA', 'Lebanon', null),
    (qid, 'Turin', 85, array['Torino']::text[], 'ITC-ILO and UN System Staff College', 'Italy', null),
    (qid, 'Amman', 85, '{}'::text[], 'UNRWA headquarters', 'Jordan', null),
    (qid, 'Hamburg', 85, '{}'::text[], 'Intl Tribunal for the Law of the Sea', 'Germany', null),
    (qid, 'Kingston', 85, '{}'::text[], 'International Seabed Authority', 'Jamaica', null),
    (qid, 'Lyon', 85, '{}'::text[], 'IARC, the WHO''s cancer research agency', 'France', null),
    (qid, 'Gebze', 100, array['Gebze Kocaeli']::text[], 'UN Technology Bank for LDCs', 'Türkiye', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Brussels','Bruxelles']::text[], null, 'Brussels hosts the EU and NATO. The UN only has a liaison office there, not a headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Strasbourg']::text[], null, 'Strasbourg hosts the Council of Europe, which is not part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lausanne']::text[], null, 'Lausanne hosts the International Olympic Committee, not a UN body');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Zurich','Zürich']::text[], null, 'Zurich is home to FIFA, which is not part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Basel','Basle']::text[], null, 'Basel hosts the Bank for International Settlements, not a UN body');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Luxembourg']::text[], null, 'Luxembourg hosts EU courts, not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Frankfurt']::text[], null, 'Frankfurt hosts the European Central Bank, not a UN body');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Gland']::text[], null, 'Gland hosts the IUCN and WWF, which are not part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Paris France']::text[], null, 'Say just the city: Paris');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Switzerland']::text[], null, 'Switzerland is a country. Name the city, like Geneva');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['USA','United States','America','US']::text[], null, 'The USA is a country. Name the city, like New York');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Austria']::text[], null, 'Austria is a country. Name the city, like Vienna');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kenya']::text[], null, 'Kenya is a country. Name the city, like Nairobi');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Italy']::text[], null, 'Italy is a country. Name the city, like Rome');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Netherlands','Holland']::text[], null, 'The Netherlands is a country. Name the city, like The Hague');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['France']::text[], null, 'France is a country. Name the city, like Paris');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Germany']::text[], null, 'Germany is a country. Name the city, like Bonn');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNICEF']::text[], null, 'UNICEF is a UN fund. Name the city where it is based');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WHO','World Health Organization']::text[], null, 'The WHO is a UN agency. Name the city where it is based');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNESCO']::text[], null, 'UNESCO is a UN agency. Name the city where it is based');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['FAO','WFP','IFAD']::text[], null, 'That is a UN body, not a city. Name the city where it is based');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UN','United Nations','UNHQ']::text[], null, 'The UN is the organisation. Name the city, like New York');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Dubai','Abu Dhabi']::text[], null, 'Dubai and Abu Dhabi have UN offices, but no UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Istanbul']::text[], null, 'Istanbul has UN offices, but the UN Technology Bank sits in Gebze');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Panama City','Panama']::text[], null, 'Panama City has regional UN offices only, not a headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Brasilia','Brasília','Rio de Janeiro','Mexico City','Buenos Aires','Lima','Bogota','Bogotá']::text[], null, 'That city hosts UN country or regional offices, not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Dakar','Cairo','Pretoria','Johannesburg','Kampala','Accra','Lagos']::text[], null, 'That city hosts UN country or regional offices, not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Incheon','Seoul','Songdo']::text[], null, 'Incheon hosts the Green Climate Fund, which is not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Doha','Riyadh','Kuwait City']::text[], null, 'That city hosts UN offices, but no UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Jerusalem','Gaza']::text[], null, 'UN offices work there, but the answer here is Amman for UNRWA headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Tunis','Algiers','Rabat']::text[], null, 'That city hosts UN country offices, not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Delhi','New Delhi','Beijing','Peking','Manila','Jakarta']::text[], null, 'That city hosts UN country offices, not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Moscow','Kyiv','Kiev','Ankara']::text[], null, 'That city hosts UN country offices, not a UN headquarters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Los Angeles','San Francisco','Chicago','Boston']::text[], null, 'The UN headquarters in the USA is in New York, not here');
end $$;
