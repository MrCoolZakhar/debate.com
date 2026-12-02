do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 6 and not published;
  if g is null then raise exception 'game 6 missing or already published'; end if;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 2, 'Name an official language of a UN member state', 'Official or national at the country level, in any of the 193 UN members', 'list', 'The constitutions and official-language laws of UN member states, as collected in the CIA World Factbook''s Languages field.', 'https://www.cia.gov/the-world-factbook/field/languages/', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'English', 10, array['Inglés']::text[], 'Official in about 60 countries', 'United Kingdom', null),
    (qid, 'Spanish', 10, array['Español','Castilian','Castellano']::text[], 'Official in 20 UN member states', 'Spain', null),
    (qid, 'French', 10, array['Français','Francais']::text[], 'Official in about 30 countries', 'France', null),
    (qid, 'Arabic', 30, array['Modern Standard Arabic','Standard Arabic']::text[], 'Official in over 20 countries', 'Saudi Arabia', null),
    (qid, 'Chinese', 30, array['Mandarin','Standard Chinese','Putonghua','Mandarin Chinese','Zhongwen']::text[], 'Also official in Singapore', 'China', null),
    (qid, 'Russian', 30, '{}'::text[], 'Also official in Belarus and Kazakhstan', 'Russia', null),
    (qid, 'Hindi', 30, '{}'::text[], null, 'India', null),
    (qid, 'Portuguese', 30, array['Português','Portugues']::text[], 'Official in 9 countries', 'Portugal', null),
    (qid, 'German', 60, array['Deutsch']::text[], 'Official in 6 European countries', 'Germany', null),
    (qid, 'Japanese', 60, array['Nihongo']::text[], 'Official in Japan only; no law, but de facto', 'Japan', null),
    (qid, 'Italian', 60, array['Italiano']::text[], 'Also official in Switzerland and San Marino', 'Italy', null),
    (qid, 'Swahili', 60, array['Kiswahili']::text[], 'Official in Kenya, Tanzania, Uganda, Rwanda', 'Tanzania', null),
    (qid, 'Korean', 60, array['Hangul','Hangeul']::text[], 'Official in both Koreas', 'South Korea', null),
    (qid, 'Dutch', 60, array['Flemish','Nederlands']::text[], 'Official in Belgium and Suriname too', 'Netherlands', null),
    (qid, 'Irish', 60, array['Gaeilge','Irish Gaelic']::text[], 'The first official language of Ireland', 'Ireland', null),
    (qid, 'Icelandic', 60, '{}'::text[], 'Iceland''s only official language', 'Iceland', null),
    (qid, 'Maori', 60, array['Te Reo Maori','Te Reo']::text[], 'Official in New Zealand since 1987', 'New Zealand', null),
    (qid, 'Hebrew', 60, array['Ivrit']::text[], null, 'Israel', null),
    (qid, 'Greek', 60, '{}'::text[], 'Also official in Cyprus', 'Greece', null),
    (qid, 'Turkish', 60, '{}'::text[], 'Also official in Cyprus', 'Türkiye', null),
    (qid, 'Afrikaans', 60, '{}'::text[], 'One of 12 official in South Africa', 'South Africa', null),
    (qid, 'Zulu', 60, array['isiZulu']::text[], 'One of 12 official in South Africa', 'South Africa', null),
    (qid, 'Filipino', 60, array['Tagalog','Pilipino']::text[], 'Based on Tagalog', 'Philippines', null),
    (qid, 'Persian', 60, array['Farsi','Parsi']::text[], 'Dari is the Afghan variety', 'Iran', null),
    (qid, 'Urdu', 60, '{}'::text[], 'National language of Pakistan', 'Pakistan', null),
    (qid, 'Bengali', 60, array['Bangla']::text[], 'Also called Bangla', 'Bangladesh', null),
    (qid, 'Tamil', 60, '{}'::text[], 'Also official in Singapore', 'Sri Lanka', null),
    (qid, 'Swedish', 60, array['Svenska']::text[], 'Also official in Finland', 'Sweden', null),
    (qid, 'Norwegian', 60, array['Bokmal','Nynorsk','Norsk']::text[], 'Bokmal and Nynorsk', 'Norway', null),
    (qid, 'Finnish', 60, array['Suomi']::text[], null, 'Finland', null),
    (qid, 'Vietnamese', 60, '{}'::text[], null, 'Vietnam', null),
    (qid, 'Thai', 60, array['Siamese']::text[], null, 'Thailand', null),
    (qid, 'Indonesian', 60, array['Bahasa Indonesia']::text[], 'Standardised form of Malay', 'Indonesia', null),
    (qid, 'Malay', 60, array['Bahasa Melayu','Bahasa Malaysia']::text[], 'Also official in Brunei and Singapore', 'Malaysia', null),
    (qid, 'Tetum', 100, array['Tetun']::text[], 'Official with Portuguese', 'Timor-Leste', null),
    (qid, 'Albanian', 85, '{}'::text[], null, 'Albania', null),
    (qid, 'Amharic', 85, '{}'::text[], 'Federal working language', 'Ethiopia', null),
    (qid, 'Armenian', 85, '{}'::text[], null, 'Armenia', null),
    (qid, 'Azerbaijani', 85, array['Azeri']::text[], null, 'Azerbaijan', null),
    (qid, 'Belarusian', 85, '{}'::text[], 'Official with Russian', 'Belarus', null),
    (qid, 'Bosnian', 85, '{}'::text[], 'One of 3 official in Bosnia', 'Bosnia and Herzegovina', null),
    (qid, 'Bulgarian', 85, '{}'::text[], null, 'Bulgaria', null),
    (qid, 'Burmese', 85, array['Myanmar','Myanmar language']::text[], null, 'Myanmar', null),
    (qid, 'Croatian', 85, '{}'::text[], null, 'Croatia', null),
    (qid, 'Czech', 85, array['Czech language']::text[], null, 'Czech Republic', null),
    (qid, 'Danish', 85, array['Dansk']::text[], null, 'Denmark', null),
    (qid, 'Dzongkha', 85, '{}'::text[], 'Official in Bhutan', 'Bhutan', null),
    (qid, 'Estonian', 85, '{}'::text[], null, 'Estonia', null),
    (qid, 'Georgian', 85, '{}'::text[], null, 'Georgia', null),
    (qid, 'Hungarian', 85, array['Magyar']::text[], null, 'Hungary', null),
    (qid, 'Kazakh', 85, '{}'::text[], 'State language of Kazakhstan', 'Kazakhstan', null),
    (qid, 'Khmer', 85, array['Cambodian']::text[], null, 'Cambodia', null),
    (qid, 'Kyrgyz', 85, array['Kirghiz']::text[], 'Official with Russian', 'Kyrgyzstan', null),
    (qid, 'Lao', 85, array['Laotian']::text[], null, 'Laos', null),
    (qid, 'Latvian', 85, '{}'::text[], null, 'Latvia', null),
    (qid, 'Lithuanian', 85, '{}'::text[], null, 'Lithuania', null),
    (qid, 'Luxembourgish', 85, array['Letzebuergesch','Luxembourgeois']::text[], 'One of 3 official in Luxembourg', 'Luxembourg', null),
    (qid, 'Macedonian', 85, '{}'::text[], null, 'North Macedonia', null),
    (qid, 'Maltese', 85, '{}'::text[], 'Official with English', 'Malta', null),
    (qid, 'Mongolian', 85, '{}'::text[], null, 'Mongolia', null),
    (qid, 'Nepali', 85, array['Nepalese']::text[], null, 'Nepal', null),
    (qid, 'Pashto', 85, array['Pushto','Pashtu']::text[], 'Official in Afghanistan', 'Afghanistan', null),
    (qid, 'Dari', 85, '{}'::text[], 'Afghan Persian', 'Afghanistan', null),
    (qid, 'Polish', 85, '{}'::text[], null, 'Poland', null),
    (qid, 'Romanian', 85, array['Moldovan']::text[], 'Also official in Moldova', 'Romania', null),
    (qid, 'Serbian', 85, '{}'::text[], null, 'Serbia', null),
    (qid, 'Slovak', 85, '{}'::text[], null, 'Slovakia', null),
    (qid, 'Slovene', 85, array['Slovenian']::text[], null, 'Slovenia', null),
    (qid, 'Somali', 85, '{}'::text[], 'Official with Arabic', 'Somalia', null),
    (qid, 'Tajik', 85, array['Tajiki']::text[], null, 'Tajikistan', null),
    (qid, 'Turkmen', 85, '{}'::text[], null, 'Turkmenistan', null),
    (qid, 'Ukrainian', 85, '{}'::text[], null, 'Ukraine', null),
    (qid, 'Uzbek', 85, '{}'::text[], null, 'Uzbekistan', null),
    (qid, 'Montenegrin', 85, '{}'::text[], 'Official in Montenegro since 2007', 'Montenegro', null),
    (qid, 'Sinhala', 85, array['Sinhalese']::text[], null, 'Sri Lanka', null),
    (qid, 'Dhivehi', 85, array['Divehi','Maldivian']::text[], null, 'Maldives', null),
    (qid, 'Kurdish', 85, array['Kurmanji','Sorani']::text[], 'Official in Iraq since 2005', 'Iraq', null),
    (qid, 'Kinyarwanda', 85, '{}'::text[], null, 'Rwanda', null),
    (qid, 'Kirundi', 85, array['Rundi']::text[], null, 'Burundi', null),
    (qid, 'Sango', 85, '{}'::text[], 'Official with French', 'Central African Republic', null),
    (qid, 'Lingala', 85, '{}'::text[], 'National language of DR Congo', 'DR Congo', null),
    (qid, 'Kikongo', 85, array['Kongo']::text[], 'National language of DR Congo', 'DR Congo', null),
    (qid, 'Tshiluba', 85, array['Luba','Luba-Kasai']::text[], 'National language of DR Congo', 'DR Congo', null),
    (qid, 'Malagasy', 85, '{}'::text[], null, 'Madagascar', null),
    (qid, 'Chichewa', 85, array['Chewa','Nyanja']::text[], null, 'Malawi', null),
    (qid, 'Shona', 85, array['chiShona']::text[], 'One of 16 official in Zimbabwe', 'Zimbabwe', null),
    (qid, 'Ndebele', 85, array['Northern Ndebele','Southern Ndebele','isiNdebele']::text[], 'Also official in South Africa', 'Zimbabwe', null),
    (qid, 'Tswana', 85, array['Setswana']::text[], 'National language of Botswana', 'Botswana', null),
    (qid, 'Sotho', 85, array['Sesotho','Southern Sotho']::text[], 'Also official in South Africa', 'Lesotho', null),
    (qid, 'Swazi', 85, array['Swati','siSwati']::text[], 'Also official in South Africa', 'Eswatini', null),
    (qid, 'Xhosa', 85, array['isiXhosa']::text[], 'One of 12 official in South Africa', 'South Africa', null),
    (qid, 'Venda', 85, array['Tshivenda']::text[], 'One of 12 official in South Africa', 'South Africa', null),
    (qid, 'Tsonga', 85, array['Xitsonga']::text[], 'One of 12 official in South Africa', 'South Africa', null),
    (qid, 'Northern Sotho', 85, array['Sepedi','Pedi']::text[], 'One of 12 official in South Africa', 'South Africa', null),
    (qid, 'Berber', 85, array['Amazigh','Tamazight']::text[], 'Also official in Algeria', 'Morocco', null),
    (qid, 'Comorian', 85, array['Shikomori']::text[], 'Official with Arabic and French', 'Comoros', null),
    (qid, 'Seychellois Creole', 85, array['Seychelles Creole','Kreol Seselwa']::text[], 'One of 3 official in Seychelles', 'Seychelles', null),
    (qid, 'Haitian Creole', 85, array['Haitian','Kreyol','Haitian Kreyol']::text[], 'Official with French', 'Haiti', null),
    (qid, 'Romansh', 85, array['Rumantsch','Romansch']::text[], 'One of 4 national languages', 'Switzerland', null),
    (qid, 'Catalan', 85, array['Catalá']::text[], 'Andorra''s only official language', 'Andorra', null),
    (qid, 'Guarani', 85, '{}'::text[], 'Official with Spanish', 'Paraguay', null),
    (qid, 'Quechua', 85, array['Kichwa','Runasimi']::text[], 'Also official in Bolivia', 'Peru', null),
    (qid, 'Aymara', 85, '{}'::text[], 'Also official in Peru', 'Bolivia', null),
    (qid, 'Nahuatl', 85, '{}'::text[], 'One of Mexico''s national languages', 'Mexico', null),
    (qid, 'Bislama', 85, '{}'::text[], 'One of 3 official in Vanuatu', 'Vanuatu', null),
    (qid, 'Tok Pisin', 85, '{}'::text[], 'One of 3 official in Papua New Guinea', 'Papua New Guinea', null),
    (qid, 'Hiri Motu', 85, array['Police Motu']::text[], 'One of 3 official in Papua New Guinea', 'Papua New Guinea', null),
    (qid, 'Fijian', 85, '{}'::text[], null, 'Fiji', null),
    (qid, 'Fiji Hindi', 85, array['Fijian Hindi','Hindustani']::text[], 'One of 3 official in Fiji', 'Fiji', null),
    (qid, 'Samoan', 85, '{}'::text[], null, 'Samoa', null),
    (qid, 'Tongan', 85, '{}'::text[], null, 'Tonga', null),
    (qid, 'Tuvaluan', 85, '{}'::text[], null, 'Tuvalu', null),
    (qid, 'Gilbertese', 85, array['Kiribati','I-Kiribati','Kiribatese']::text[], 'Official in Kiribati', 'Kiribati', null),
    (qid, 'Marshallese', 85, '{}'::text[], null, 'Marshall Islands', null),
    (qid, 'Nauruan', 85, array['Nauran']::text[], null, 'Nauru', null),
    (qid, 'Palauan', 85, '{}'::text[], null, 'Palau', null),
    (qid, 'Wolof', 85, '{}'::text[], 'National language of Senegal', 'Senegal', null),
    (qid, 'Bambara', 85, array['Bamanankan']::text[], 'National language of Mali', 'Mali', null),
    (qid, 'Tigrinya', 85, array['Tigrigna']::text[], 'Federal working language', 'Ethiopia', null),
    (qid, 'Oromo', 85, array['Afan Oromo','Oromiffa']::text[], 'Federal working language', 'Ethiopia', null),
    (qid, 'New Zealand Sign Language', 85, array['NZSL','NZ Sign Language']::text[], 'Official in New Zealand since 2006', 'New Zealand', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Latin']::text[], null, 'Latin is official in Vatican City, which is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Esperanto']::text[], null, 'Esperanto is a constructed language and not official anywhere');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Klingon']::text[], null, 'Klingon is from Star Trek, not a country''s language');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Elvish','Sindarin','Quenya']::text[], null, '{x} is fictional, from Tolkien''s books');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Dothraki','High Valyrian','Valyrian']::text[], null, '{x} is fictional, from Game of Thrones');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Na''vi','Navi']::text[], null, 'Na''vi is fictional, from Avatar');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Welsh','Cymraeg']::text[], null, 'Welsh is official in Wales, not nationally in the UK');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Scottish Gaelic','Scots Gaelic','Gaidhlig']::text[], null, 'Scottish Gaelic is official in Scotland, not nationally in the UK');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Scots']::text[], null, 'Scots is recognised in the UK but is not an official language');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cornish','Manx','Breton']::text[], null, '{x} is a regional or minority language, not national');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Basque','Euskara']::text[], null, 'Basque is official in Spanish regions, not in Spain nationally');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Galician','Galego']::text[], null, 'Galician is official in Galicia, not in Spain nationally');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cantonese']::text[], null, 'Cantonese is official in Hong Kong and Macau, not nationally');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Hokkien','Taiwanese','Min Nan']::text[], null, '{x} is mainly spoken in Taiwan, which is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Tibetan','Uyghur','Uighur','Zhuang']::text[], null, '{x} is official only in a region of China');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sanskrit']::text[], null, 'Sanskrit is a scheduled language of India, not an official one of the Union');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Telugu','Marathi','Gujarati','Punjabi','Kannada','Malayalam','Odia','Assamese']::text[], null, '{x} is official in Indian states, not nationally');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Hawaiian']::text[], null, 'Hawaiian is official in the US state of Hawaii only');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cherokee','Navajo','Sioux','Lakota']::text[], null, '{x} is a Native American language, not a national one in the US');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Yiddish','Ladino']::text[], null, '{x} is not an official language of any UN member state');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Aramaic','Assyrian','Syriac']::text[], null, '{x} is not an official language of a UN member state');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sami','Saami']::text[], null, 'Sami is official only in Sami areas of Nordic countries');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Frisian','Corsican','Sardinian','Occitan','Walloon','Romani']::text[], null, '{x} is a regional or minority language, not national');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Hausa','Igbo','Yoruba']::text[], null, '{x} is widely spoken in Nigeria, but English is its only official language');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Zapotec','Maya','Mayan']::text[], null, '{x} is not an official language of a UN member state');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Python','Java','JavaScript','C++','C','Ruby','HTML','SQL','Rust','Go']::text[], null, '{x} is a programming language');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Binary','Morse code','Braille','Pig Latin']::text[], null, '{x} is a code or game, not an official language');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['American','American English']::text[], null, 'American is not a language; the US has no official language in law, but English counts');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['British','British English']::text[], null, 'British is not a language; try English');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Mexican']::text[], null, 'There is no Mexican language; try Spanish');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Brazilian']::text[], null, 'There is no Brazilian language; try Portuguese');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Austrian','Swiss']::text[], null, 'There is no {x} language; try German');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Belgian']::text[], null, 'There is no Belgian language; try Dutch, French or German');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Canadian']::text[], null, 'There is no Canadian language; try English or French');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Australian']::text[], null, 'There is no Australian language; try English');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Pidgin','Creole']::text[], null, '{x} is a type of language, not one named official language');
end $$;
