do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 5;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 5, 'Name a country in Asia', 'A UN member state', 'list', 'The UN member states in Asia, following the UN Statistics Division M49 regions, plus Russia and Egypt, which both have land in Asia', 'https://unstats.un.org/unsd/methodology/m49/', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'China', 10, array['PRC','People''s Republic of China']::text[], 'The most people in Asia after India', 'China', null),
    (qid, 'Japan', 10, '{}'::text[], null, 'Japan', null),
    (qid, 'India', 10, '{}'::text[], 'The most people of any country', 'India', null),
    (qid, 'South Korea', 30, array['Korea','ROK','Republic of Korea']::text[], null, 'South Korea', null),
    (qid, 'Indonesia', 30, '{}'::text[], 'More than 17,000 islands', 'Indonesia', null),
    (qid, 'Thailand', 30, '{}'::text[], null, 'Thailand', null),
    (qid, 'Vietnam', 30, array['Viet Nam']::text[], null, 'Vietnam', null),
    (qid, 'Philippines', 30, array['Philipines','Phillipines','Republic of the Philippines']::text[], null, 'Philippines', null),
    (qid, 'Russia', 30, array['Russian Federation']::text[], 'Most of its land is in Asia, the UN groups it with Europe', 'Russia', null),
    (qid, 'Bhutan', 60, '{}'::text[], 'Measures Gross National Happiness', 'Bhutan', null),
    (qid, 'Maldives', 60, '{}'::text[], 'The smallest country in Asia by area and people', 'Maldives', null),
    (qid, 'Brunei', 60, array['Brunei Darussalam']::text[], 'Shares Borneo with Indonesia and Malaysia', 'Brunei', null),
    (qid, 'Timor-Leste', 60, array['East Timor','Timor']::text[], 'Independent since 2002', 'Timor-Leste', null),
    (qid, 'Mongolia', 60, '{}'::text[], 'The least densely populated country', 'Mongolia', null),
    (qid, 'North Korea', 60, array['DPRK','Democratic People''s Republic of Korea']::text[], null, 'North Korea', null),
    (qid, 'Singapore', 60, '{}'::text[], 'A city state', 'Singapore', null),
    (qid, 'Cyprus', 60, '{}'::text[], 'An island the UN places in Western Asia', 'Cyprus', null),
    (qid, 'Nepal', 60, '{}'::text[], null, 'Nepal', null),
    (qid, 'Kazakhstan', 60, array['Kazakstan']::text[], 'The largest landlocked country', 'Kazakhstan', null),
    (qid, 'Afghanistan', 85, '{}'::text[], null, 'Afghanistan', null),
    (qid, 'Armenia', 85, '{}'::text[], 'The UN places it in Western Asia', 'Armenia', null),
    (qid, 'Azerbaijan', 85, array['Azerbajan']::text[], 'The UN places it in Western Asia', 'Azerbaijan', null),
    (qid, 'Bahrain', 85, '{}'::text[], null, 'Bahrain', null),
    (qid, 'Bangladesh', 85, '{}'::text[], null, 'Bangladesh', null),
    (qid, 'Cambodia', 85, '{}'::text[], null, 'Cambodia', null),
    (qid, 'Egypt', 85, '{}'::text[], 'Its Sinai Peninsula is in Asia', 'Egypt', null),
    (qid, 'Georgia', 85, '{}'::text[], 'The UN places it in Western Asia', 'Georgia', null),
    (qid, 'Iran', 85, array['Islamic Republic of Iran','Persia']::text[], null, 'Iran', null),
    (qid, 'Iraq', 85, '{}'::text[], null, 'Iraq', null),
    (qid, 'Israel', 85, '{}'::text[], null, 'Israel', null),
    (qid, 'Jordan', 85, '{}'::text[], null, 'Jordan', null),
    (qid, 'Kyrgyzstan', 85, array['Kirghizstan','Kyrgystan','Kyrgyz Republic']::text[], null, 'Kyrgyzstan', null),
    (qid, 'Laos', 85, array['Lao PDR','Lao People''s Democratic Republic']::text[], null, 'Laos', null),
    (qid, 'Lebanon', 85, array['Lebanese Republic']::text[], null, 'Lebanon', null),
    (qid, 'Malaysia', 85, '{}'::text[], null, 'Malaysia', null),
    (qid, 'Myanmar', 85, array['Burma']::text[], null, 'Myanmar', null),
    (qid, 'Oman', 85, '{}'::text[], null, 'Oman', null),
    (qid, 'Pakistan', 85, '{}'::text[], null, 'Pakistan', null),
    (qid, 'Qatar', 85, '{}'::text[], null, 'Qatar', null),
    (qid, 'Saudi Arabia', 85, array['KSA','Kingdom of Saudi Arabia']::text[], null, 'Saudi Arabia', null),
    (qid, 'Sri Lanka', 85, '{}'::text[], null, 'Sri Lanka', null),
    (qid, 'Syria', 85, array['Syrian Arab Republic']::text[], null, 'Syria', null),
    (qid, 'Tajikistan', 85, array['Tajikstan']::text[], null, 'Tajikistan', null),
    (qid, 'Türkiye', 85, array['Republic of Turkey','Turkey']::text[], 'Most of its land is in Asia', 'Türkiye', null),
    (qid, 'Turkmenistan', 85, array['Turkmenia']::text[], null, 'Turkmenistan', null),
    (qid, 'United Arab Emirates', 85, array['Emirates','UAE']::text[], null, 'United Arab Emirates', null),
    (qid, 'Uzbekistan', 85, array['Uzbekstan']::text[], null, 'Uzbekistan', null),
    (qid, 'Yemen', 85, '{}'::text[], null, 'Yemen', null),
    (qid, 'Kuwait', 100, '{}'::text[], 'A small Gulf state with huge oil reserves', 'Kuwait', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Taiwan','Republic of China','ROC','Chinese Taipei']::text[], null, 'Taiwan is not a UN member state');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Hong Kong','Macau','Macao','Tibet','Xinjiang']::text[], null, '{x} is part of China, not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Palestine','State of Palestine','Gaza','West Bank']::text[], null, 'Palestine is a UN observer state, not a member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Northern Cyprus','Abkhazia','South Ossetia','Kurdistan','Nagorno-Karabakh','Artsakh']::text[], null, '{x} is not a UN member state');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kashmir']::text[], null, 'Kashmir is a disputed region, not a country');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Siberia','Chechnya']::text[], null, '{x} is part of Russia. Type Russia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Siam']::text[], null, 'Siam is the old name of Thailand. Type Thailand');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Ceylon']::text[], null, 'Ceylon is the old name of Sri Lanka. Type Sri Lanka');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kampuchea']::text[], null, 'Kampuchea is an old name of Cambodia. Type Cambodia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Australia','New Zealand','Papua New Guinea','Fiji','Samoa','Tonga','Vanuatu','Solomon Islands','Palau','Nauru','Tuvalu','Kiribati','Micronesia','Marshall Islands']::text[], null, '{x} is in Oceania, not Asia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Ukraine','Belarus','Greece','Bulgaria','Moldova','Romania']::text[], null, '{x} is in Europe, not Asia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Madagascar','Somalia','Sudan','Ethiopia','Eritrea','Djibouti','Libya','Mauritius','Seychelles','Comoros']::text[], null, '{x} is in Africa, not Asia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Borneo']::text[], null, 'Borneo is an island shared by Indonesia, Malaysia and Brunei');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Bali','Java','Sumatra']::text[], null, '{x} is an island in Indonesia. Type Indonesia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Okinawa','Hokkaido']::text[], null, '{x} is part of Japan. Type Japan');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Tokyo','Beijing','Shanghai','Seoul','Bangkok','Dubai','Abu Dhabi','Mumbai','Delhi','New Delhi','Manila','Jakarta','Hanoi','Karachi','Riyadh','Doha','Tehran','Baghdad','Kathmandu','Kabul']::text[], null, '{x} is a city. Name the country it is in');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Asia','Middle East','Southeast Asia','Central Asia','Arabia','Indochina','Himalayas']::text[], null, '{x} is a region, not a country');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Soviet Union','USSR','Ottoman Empire','Mughal Empire']::text[], null, '{x} no longer exists. Name a country today');
end $$;
