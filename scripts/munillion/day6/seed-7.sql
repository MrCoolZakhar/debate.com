do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 6 and not published;
  if g is null then raise exception 'game 6 missing or already published'; end if;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 7, 'Name a country with a monarch as head of state', 'A UN member state with a king, queen, emperor, emir, sultan or prince', 'list', 'UN member states whose head of state is a monarch, including the 15 Commonwealth realms that share King Charles III', 'https://www.un.org/en/about-us/member-states', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'United Kingdom', 10, array['UK','Britain','Great Britain','England','United Kingdom of Great Britain and Northern Ireland']::text[], 'King Charles III', 'United Kingdom', null),
    (qid, 'Saudi Arabia', 10, array['KSA']::text[], 'An absolute monarchy', 'Saudi Arabia', null),
    (qid, 'Japan', 10, '{}'::text[], 'The oldest hereditary monarchy, the Emperor', 'Japan', null),
    (qid, 'Spain', 30, array['Espana','España']::text[], 'King Felipe VI', 'Spain', null),
    (qid, 'Sweden', 30, '{}'::text[], 'King Carl XVI Gustaf', 'Sweden', null),
    (qid, 'Norway', 30, '{}'::text[], 'King Harald V', 'Norway', null),
    (qid, 'Netherlands', 30, array['Holland']::text[], 'King Willem-Alexander', 'Netherlands', null),
    (qid, 'Denmark', 30, '{}'::text[], 'King Frederik X', 'Denmark', null),
    (qid, 'Belgium', 60, '{}'::text[], 'King Philippe', 'Belgium', null),
    (qid, 'Canada', 60, '{}'::text[], 'King Charles III is head of state', 'Canada', null),
    (qid, 'Australia', 60, '{}'::text[], 'King Charles III is head of state', 'Australia', null),
    (qid, 'Thailand', 60, '{}'::text[], 'King Vajiralongkorn', 'Thailand', null),
    (qid, 'Morocco', 60, '{}'::text[], 'King Mohammed VI', 'Morocco', null),
    (qid, 'Jordan', 60, '{}'::text[], 'King Abdullah II', 'Jordan', null),
    (qid, 'Qatar', 60, '{}'::text[], 'Ruled by the Emir', 'Qatar', null),
    (qid, 'Monaco', 60, '{}'::text[], 'Prince Albert II', 'Monaco', null),
    (qid, 'Liechtenstein', 60, '{}'::text[], 'Prince Hans-Adam II', 'Liechtenstein', null),
    (qid, 'Bhutan', 60, '{}'::text[], 'The Dragon King', 'Bhutan', null),
    (qid, 'Tuvalu', 60, '{}'::text[], 'King Charles III is head of state', 'Tuvalu', null),
    (qid, 'United Arab Emirates', 85, array['UAE','Emirates']::text[], 'Seven emirates, each ruled by an emir', 'United Arab Emirates', null),
    (qid, 'Kuwait', 85, '{}'::text[], 'Ruled by the Emir', 'Kuwait', null),
    (qid, 'Bahrain', 85, '{}'::text[], 'King Hamad', 'Bahrain', null),
    (qid, 'Oman', 85, '{}'::text[], 'Ruled by a sultan', 'Oman', null),
    (qid, 'Brunei', 85, array['Brunei Darussalam']::text[], 'Ruled by a sultan', 'Brunei', null),
    (qid, 'Malaysia', 85, '{}'::text[], 'Its king is chosen every five years', 'Malaysia', null),
    (qid, 'Cambodia', 85, '{}'::text[], 'King Norodom Sihamoni', 'Cambodia', null),
    (qid, 'Luxembourg', 85, '{}'::text[], 'A grand duchy, Grand Duke Guillaume', 'Luxembourg', null),
    (qid, 'Andorra', 85, '{}'::text[], 'Two co-princes: France''s president and a bishop', 'Andorra', null),
    (qid, 'New Zealand', 85, array['NZ','Aotearoa']::text[], 'King Charles III is head of state', 'New Zealand', null),
    (qid, 'Jamaica', 85, '{}'::text[], 'King Charles III is head of state', 'Jamaica', null),
    (qid, 'Bahamas', 85, '{}'::text[], 'King Charles III is head of state', 'Bahamas', null),
    (qid, 'Belize', 85, '{}'::text[], 'King Charles III is head of state', 'Belize', null),
    (qid, 'Antigua and Barbuda', 85, array['Antigua']::text[], 'King Charles III is head of state', 'Antigua and Barbuda', null),
    (qid, 'Saint Kitts and Nevis', 85, array['St Kitts and Nevis','St Kitts','Saint Kitts']::text[], 'King Charles III is head of state', 'Saint Kitts and Nevis', null),
    (qid, 'Saint Lucia', 85, array['St Lucia']::text[], 'King Charles III is head of state', 'Saint Lucia', null),
    (qid, 'Saint Vincent and the Grenadines', 85, array['St Vincent and the Grenadines','St Vincent','Saint Vincent']::text[], 'King Charles III is head of state', 'Saint Vincent and the Grenadines', null),
    (qid, 'Grenada', 85, '{}'::text[], 'King Charles III is head of state', 'Grenada', null),
    (qid, 'Papua New Guinea', 85, array['PNG']::text[], 'King Charles III is head of state', 'Papua New Guinea', null),
    (qid, 'Eswatini', 85, array['Swaziland']::text[], 'King Mswati III, an absolute monarch', 'Eswatini', null),
    (qid, 'Lesotho', 85, '{}'::text[], 'King Letsie III', 'Lesotho', null),
    (qid, 'Tonga', 85, '{}'::text[], 'King Tupou VI', 'Tonga', null),
    (qid, 'Solomon Islands', 100, array['Solomons']::text[], 'King Charles III is head of state', 'Solomon Islands', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Barbados']::text[], null, 'Barbados became a republic in 2021');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Mauritius']::text[], null, 'Mauritius became a republic in 1992');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Trinidad and Tobago','Trinidad']::text[], null, 'Trinidad and Tobago became a republic in 1976');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Malta']::text[], null, 'Malta became a republic in 1974');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Fiji']::text[], null, 'Fiji became a republic in 1987');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['India','Pakistan','South Africa','Ireland','Kenya','Nigeria','Singapore','Sri Lanka','Guyana','Dominica','Cyprus','Ghana']::text[], null, '{x} is a republic with a president');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Samoa']::text[], null, 'Samoa''s head of state is chosen by its parliament');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Vatican','Vatican City','Holy See']::text[], null, 'The Pope is a monarch, but the Holy See is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Iran','Persia']::text[], null, 'Iran''s monarchy ended in 1979');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Nepal']::text[], null, 'Nepal abolished its monarchy in 2008');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Greece']::text[], null, 'Greece abolished its monarchy in 1973');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Italy']::text[], null, 'Italy became a republic in 1946');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Russia','Soviet Union','USSR']::text[], null, 'Russia ended its monarchy in 1917');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['France']::text[], null, 'France has been a republic since 1870');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Germany','Austria','Hungary']::text[], null, '{x} ended its monarchy in 1918');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Portugal']::text[], null, 'Portugal became a republic in 1910');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Egypt']::text[], null, 'Egypt abolished its monarchy in 1953');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Libya']::text[], null, 'Libya''s monarchy ended in 1969');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Iraq']::text[], null, 'Iraq''s monarchy ended in 1958');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Afghanistan']::text[], null, 'Afghanistan''s monarchy ended in 1973');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Ethiopia']::text[], null, 'Ethiopia''s monarchy ended in 1974');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Laos']::text[], null, 'Laos''s monarchy ended in 1975');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Brazil','Mexico']::text[], null, '{x} was once an empire but is now a republic');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['China']::text[], null, 'China''s last emperor gave up the throne in 1912');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['North Korea','DPRK']::text[], null, 'North Korea is ruled by one family but has no monarch');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Romania','Bulgaria','Serbia','Montenegro','Albania','Yugoslavia']::text[], null, '{x} abolished its monarchy after the Second World War');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Scotland','Wales','Northern Ireland']::text[], null, '{x} is part of the United Kingdom: type the United Kingdom');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Greenland','Faroe Islands']::text[], null, '{x} is part of the Kingdom of Denmark: type Denmark');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Aruba','Curacao','Curaçao']::text[], null, '{x} is part of the Kingdom of the Netherlands: type Netherlands');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cook Islands','Niue']::text[], null, '{x} shares the King with New Zealand but is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Hawaii']::text[], null, 'Hawaii is a US state; its monarchy ended in 1893');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['United States','USA']::text[], null, 'The United States has never had a monarch');
end $$;
