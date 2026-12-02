do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 6 and not published;
  if g is null then raise exception 'game 6 missing or already published'; end if;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 1, 'Name a country with 5 letters or fewer', 'A UN member state, by its usual English name, not initials', 'list', 'UN member states whose usual short English name is one word of five letters or fewer, as in the UN member states list', 'https://www.un.org/en/about-us/member-states', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'China', 10, array['PRC','People''s Republic of China']::text[], null, 'China', null),
    (qid, 'India', 10, '{}'::text[], null, 'India', null),
    (qid, 'Japan', 10, '{}'::text[], null, 'Japan', null),
    (qid, 'Italy', 30, '{}'::text[], null, 'Italy', null),
    (qid, 'Spain', 30, array['Espana','España']::text[], null, 'Spain', null),
    (qid, 'Peru', 30, '{}'::text[], '4 letters', 'Peru', null),
    (qid, 'Cuba', 30, '{}'::text[], '4 letters', 'Cuba', null),
    (qid, 'Chad', 30, '{}'::text[], '4 letters', 'Chad', null),
    (qid, 'Iran', 60, array['Islamic Republic of Iran','Persia']::text[], '4 letters', 'Iran', null),
    (qid, 'Iraq', 60, '{}'::text[], '4 letters', 'Iraq', null),
    (qid, 'Egypt', 60, '{}'::text[], null, 'Egypt', null),
    (qid, 'Chile', 60, '{}'::text[], null, 'Chile', null),
    (qid, 'Kenya', 60, '{}'::text[], null, 'Kenya', null),
    (qid, 'Oman', 60, '{}'::text[], '4 letters', 'Oman', null),
    (qid, 'Fiji', 60, '{}'::text[], '4 letters', 'Fiji', null),
    (qid, 'Qatar', 60, '{}'::text[], null, 'Qatar', null),
    (qid, 'Nepal', 60, '{}'::text[], null, 'Nepal', null),
    (qid, 'Nauru', 60, '{}'::text[], 'The smallest republic in the world', 'Nauru', null),
    (qid, 'Palau', 60, '{}'::text[], null, 'Palau', null),
    (qid, 'Togo', 60, array['Togolese Republic']::text[], '4 letters', 'Togo', null),
    (qid, 'Mali', 60, '{}'::text[], '4 letters', 'Mali', null),
    (qid, 'Laos', 60, array['Lao PDR','Lao People''s Democratic Republic']::text[], '4 letters', 'Laos', null),
    (qid, 'Benin', 85, '{}'::text[], null, 'Benin', null),
    (qid, 'Congo', 85, array['Congo Brazzaville','Congo Republic','Congo-Brazzaville','Republic of Congo','Republic of the Congo']::text[], 'The Republic of the Congo', 'Congo', null),
    (qid, 'Ghana', 85, '{}'::text[], null, 'Ghana', null),
    (qid, 'Haiti', 85, '{}'::text[], null, 'Haiti', null),
    (qid, 'Libya', 85, '{}'::text[], null, 'Libya', null),
    (qid, 'Malta', 85, '{}'::text[], null, 'Malta', null),
    (qid, 'Niger', 85, '{}'::text[], null, 'Niger', null),
    (qid, 'Samoa', 85, '{}'::text[], null, 'Samoa', null),
    (qid, 'Sudan', 85, '{}'::text[], null, 'Sudan', null),
    (qid, 'Syria', 85, array['Syrian Arab Republic']::text[], null, 'Syria', null),
    (qid, 'Tonga', 85, '{}'::text[], null, 'Tonga', null),
    (qid, 'Yemen', 85, '{}'::text[], null, 'Yemen', null),
    (qid, 'Gabon', 100, '{}'::text[], null, 'Gabon', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['USA','US','UK','UAE','DRC','CAR','ROK','DPRK']::text[], null, '{x} is initials. Count the full name');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Korea']::text[], null, 'There is no UN member called Korea. North Korea and South Korea are longer');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Burma']::text[], null, 'Burma is now Myanmar, 7 letters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Czech','Czechia']::text[], null, 'Czechia has 7 letters');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Wales']::text[], null, 'Wales is part of the UK, not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Tibet','Gaza']::text[], null, '{x} is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Niue','Guam','Aruba']::text[], null, '{x} is a territory, not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Texas','Bali','Java','Crete','Goa']::text[], null, '{x} is part of a country, not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Paris','Rome','Lima','Oslo','Doha','Baku','Kyiv','Seoul','Tokyo','Cairo','Delhi','Dhaka','Hanoi','Accra','Sofia','Riga','Bern','Quito','Minsk','Rabat','Tunis','Dakar']::text[], null, '{x} is a city, not a country');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Asia','Africa','Europe']::text[], null, '{x} is a continent, not a country');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Russia','Brazil','France','Canada','Mexico','Israel','Jordan','Kuwait','Gambia','Guinea','Greece','Sweden','Norway','Poland','Serbia','Bhutan','Brunei','Belize','Cyprus','Guyana','Latvia','Malawi','Monaco','Panama','Rwanda','Uganda','Zambia','Tuvalu','Turkey','Taiwan']::text[], null, '{x} has 6 letters, one too many');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Vietnam','Ukraine','Germany','Morocco','Nigeria','Somalia','Albania','Armenia','Austria','Bahrain','Belarus','Belgium','Bolivia','Croatia','Denmark','Ecuador','Eritrea','Estonia','Finland','Georgia','Grenada','Hungary','Iceland','Ireland','Jamaica','Lebanon','Lesotho','Liberia','Moldova','Myanmar','Namibia','Romania','Senegal','Algeria','Andorra','Lebanon','Tunisia','Vanuatu','Comoros','Uruguay','Pakistan','Thailand']::text[], null, '{x} has more than 5 letters');
end $$;
