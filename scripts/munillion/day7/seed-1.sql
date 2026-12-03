do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 1;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 1, 'Name an ocean or a sea', 'Gulfs and bays on the official list count, and so do lakes called seas', 'list', 'The five oceans and the seas, gulfs and bays in the International Hydrographic Organization''s Limits of Oceans and Seas, plus inland lakes named seas.', 'https://en.wikipedia.org/wiki/List_of_seas_on_Earth', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'Pacific Ocean', 10, array['Pacific']::text[], 'The largest ocean', null, null),
    (qid, 'Atlantic Ocean', 10, array['Atlantic']::text[], 'Separates the Americas from Europe and Africa', null, null),
    (qid, 'Mediterranean Sea', 10, array['Mediterranean','Med','The Med']::text[], 'Between Europe, Africa and Asia', null, null),
    (qid, 'Indian Ocean', 30, array['Indian']::text[], 'The third largest ocean', null, null),
    (qid, 'Arctic Ocean', 30, array['Arctic']::text[], 'The smallest ocean', null, null),
    (qid, 'Red Sea', 30, '{}'::text[], 'Between Africa and Arabia', null, null),
    (qid, 'Black Sea', 30, '{}'::text[], 'Bordered by Turkey, Ukraine and Russia', null, null),
    (qid, 'Caribbean Sea', 30, array['Caribbean']::text[], 'Part of the Atlantic', null, null),
    (qid, 'Southern Ocean', 60, array['Antarctic Ocean','Antarctic','Austral Ocean']::text[], 'Around Antarctica', null, null),
    (qid, 'Dead Sea', 60, '{}'::text[], 'Actually a lake, the lowest land on Earth', null, null),
    (qid, 'Caspian Sea', 60, array['Caspian']::text[], 'Actually a lake, the largest in the world', null, null),
    (qid, 'Aral Sea', 60, array['Aral']::text[], 'Actually a lake, mostly dried up', null, null),
    (qid, 'Sea of Galilee', 60, array['Galilee','Lake Tiberias','Lake Kinneret','Kinneret']::text[], 'Actually a freshwater lake', null, null),
    (qid, 'Salton Sea', 85, array['Salton']::text[], 'Actually a lake, in California', null, null),
    (qid, 'Sargasso Sea', 60, array['Sargasso']::text[], 'Bounded by ocean currents, no coast', null, null),
    (qid, 'Baltic Sea', 60, array['Baltic']::text[], 'Northern Europe', null, null),
    (qid, 'North Sea', 60, '{}'::text[], 'Between Britain and Europe', null, null),
    (qid, 'South China Sea', 60, '{}'::text[], 'Big and heavily disputed', null, null),
    (qid, 'Coral Sea', 60, '{}'::text[], 'Off Queensland, home of the Great Barrier Reef', null, null),
    (qid, 'Weddell Sea', 60, array['Weddell']::text[], 'Off Antarctica', null, null),
    (qid, 'Ross Sea', 60, array['Ross']::text[], 'Off Antarctica', null, null),
    (qid, 'Bering Sea', 60, array['Bering']::text[], 'Between Alaska and Russia', null, null),
    (qid, 'Adriatic Sea', 60, array['Adriatic']::text[], 'Between Italy and the Balkans', null, null),
    (qid, 'Aegean Sea', 60, array['Aegean']::text[], 'Between Greece and Turkey', null, null),
    (qid, 'Arabian Sea', 60, array['Arabian']::text[], 'Northwest Indian Ocean', null, null),
    (qid, 'Tasman Sea', 60, array['Tasman']::text[], 'Between Australia and New Zealand', null, null),
    (qid, 'Sea of Japan', 60, array['East Sea','Japan Sea']::text[], 'Called the East Sea in Korea', null, null),
    (qid, 'Bay of Bengal', 60, array['Bengal']::text[], 'Northeast Indian Ocean', null, null),
    (qid, 'Gulf of Mexico', 60, array['Gulf of America','Mexican Gulf']::text[], 'Also called the Gulf of America in the US', null, null),
    (qid, 'Persian Gulf', 60, array['Arabian Gulf','The Gulf']::text[], 'Also called the Arabian Gulf', null, null),
    (qid, 'Irish Sea', 60, '{}'::text[], 'Between Ireland and Great Britain', null, null),
    (qid, 'Bay of Biscay', 60, array['Biscay']::text[], 'Off France and Spain', null, null),
    (qid, 'Hudson Bay', 60, '{}'::text[], 'Large inland sea in Canada', null, null),
    (qid, 'Sea of Marmara', 100, array['Marmara','Marmara Sea']::text[], 'The small sea inside Turkey', null, null),
    (qid, 'East China Sea', 85, array['East Sea of China']::text[], 'Between China, Korea and Japan', null, null),
    (qid, 'Yellow Sea', 85, array['Huanghai']::text[], 'Between China and Korea', null, null),
    (qid, 'Sea of Okhotsk', 85, array['Okhotsk','Okhotsk Sea']::text[], 'Between Russia and Japan', null, null),
    (qid, 'Ionian Sea', 85, array['Ionian']::text[], 'Between Italy and Greece', null, null),
    (qid, 'Tyrrhenian Sea', 85, array['Tyrrhenian']::text[], 'West of Italy', null, null),
    (qid, 'Ligurian Sea', 85, array['Ligurian']::text[], 'Off Genoa', null, null),
    (qid, 'Balearic Sea', 85, array['Balearic','Iberian Sea']::text[], 'Off eastern Spain', null, null),
    (qid, 'Alboran Sea', 85, array['Alboran','Alborean Sea']::text[], 'Western Mediterranean', null, null),
    (qid, 'Celtic Sea', 85, array['Celtic']::text[], 'South of Ireland', null, null),
    (qid, 'Norwegian Sea', 85, array['Norwegian']::text[], 'Between Norway and Iceland', null, null),
    (qid, 'Greenland Sea', 85, '{}'::text[], 'Between Greenland and Svalbard', null, null),
    (qid, 'Labrador Sea', 85, array['Labrador']::text[], 'Between Greenland and Canada', null, null),
    (qid, 'Beaufort Sea', 85, array['Beaufort']::text[], 'North of Alaska and Canada', null, null),
    (qid, 'Chukchi Sea', 85, array['Chukchi']::text[], 'North of Bering Strait', null, null),
    (qid, 'Kara Sea', 85, array['Kara']::text[], 'North of Siberia', null, null),
    (qid, 'Laptev Sea', 85, array['Laptev']::text[], 'North of Siberia', null, null),
    (qid, 'East Siberian Sea', 85, array['East Siberian']::text[], 'Arctic, north of Siberia', null, null),
    (qid, 'Barents Sea', 85, array['Barents']::text[], 'Arctic, north of Norway and Russia', null, null),
    (qid, 'White Sea', 85, '{}'::text[], 'Inlet of the Barents Sea in Russia', null, null),
    (qid, 'Lincoln Sea', 85, array['Lincoln']::text[], 'Arctic, north of Greenland', null, null),
    (qid, 'Sea of Azov', 85, array['Azov','Azov Sea']::text[], 'Shallow sea north of the Black Sea', null, null),
    (qid, 'Java Sea', 85, array['Java']::text[], 'Between Java and Borneo', null, null),
    (qid, 'Banda Sea', 85, array['Banda']::text[], 'Indonesia', null, null),
    (qid, 'Celebes Sea', 85, array['Celebes','Sulawesi Sea']::text[], 'Between Sulawesi and the Philippines', null, null),
    (qid, 'Sulu Sea', 85, array['Sulu']::text[], 'Southwest of the Philippines', null, null),
    (qid, 'Philippine Sea', 85, array['Philippine']::text[], 'The largest sea on Earth', null, null),
    (qid, 'Andaman Sea', 85, array['Andaman']::text[], 'Between Myanmar and the Andaman Islands', null, null),
    (qid, 'Timor Sea', 85, array['Timor']::text[], 'Between Timor and Australia', null, null),
    (qid, 'Arafura Sea', 85, array['Arafura']::text[], 'Between Australia and New Guinea', null, null),
    (qid, 'Bismarck Sea', 85, array['Bismarck']::text[], 'Off Papua New Guinea', null, null),
    (qid, 'Solomon Sea', 85, array['Solomon']::text[], 'Off Papua New Guinea', null, null),
    (qid, 'Flores Sea', 85, array['Flores']::text[], 'Indonesia', null, null),
    (qid, 'Savu Sea', 85, array['Sawu Sea']::text[], 'Indonesia, near Timor', null, null),
    (qid, 'Molucca Sea', 85, array['Maluku Sea']::text[], 'Between Sulawesi and Halmahera', null, null),
    (qid, 'Ceram Sea', 85, array['Seram Sea']::text[], 'Indonesia', null, null),
    (qid, 'Laccadive Sea', 85, array['Lakshadweep Sea']::text[], 'Off India and Sri Lanka', null, null),
    (qid, 'Seto Inland Sea', 85, array['Inland Sea','Seto Naikai']::text[], 'Between Honshu, Shikoku and Kyushu', null, null),
    (qid, 'Kattegat', 85, '{}'::text[], 'Between Denmark and Sweden', null, null),
    (qid, 'Skagerrak', 85, '{}'::text[], 'Between Norway, Sweden and Denmark', null, null),
    (qid, 'Gulf of Bothnia', 85, array['Bothnian Gulf']::text[], 'Northern Baltic', null, null),
    (qid, 'Gulf of Finland', 85, '{}'::text[], 'Eastern Baltic, to St Petersburg', null, null),
    (qid, 'Gulf of Riga', 85, array['Gulf of Livonia']::text[], 'Baltic, off Latvia', null, null),
    (qid, 'English Channel', 85, array['The Channel','La Manche']::text[], 'Between England and France', null, null),
    (qid, 'Gulf of Guinea', 85, array['Bight of Guinea']::text[], 'West coast of Africa', null, null),
    (qid, 'Gulf of Aden', 85, '{}'::text[], 'Between Yemen and Somalia', null, null),
    (qid, 'Gulf of Oman', 85, array['Sea of Oman','Oman Sea']::text[], 'Leads to the Persian Gulf', null, null),
    (qid, 'Gulf of Thailand', 85, array['Gulf of Siam']::text[], 'Between Thailand and Vietnam', null, null),
    (qid, 'Gulf of Alaska', 85, '{}'::text[], 'Southern coast of Alaska', null, null),
    (qid, 'Gulf of California', 85, array['Sea of Cortez','Sea of Cortes','Vermilion Sea']::text[], 'Between Baja California and Mexico', null, null),
    (qid, 'Gulf of Carpentaria', 85, array['Carpentaria']::text[], 'Northern Australia', null, null),
    (qid, 'Gulf of St. Lawrence', 85, array['Gulf of Saint Lawrence']::text[], 'Eastern Canada', null, null),
    (qid, 'Gulf of Suez', 85, '{}'::text[], 'Northwest tip of the Red Sea', null, null),
    (qid, 'Gulf of Aqaba', 85, array['Gulf of Eilat']::text[], 'Northeast tip of the Red Sea', null, null),
    (qid, 'Gulf of Mannar', 85, '{}'::text[], 'Between India and Sri Lanka', null, null),
    (qid, 'Great Australian Bight', 85, array['Australian Bight']::text[], 'Southern Australia', null, null),
    (qid, 'Baffin Bay', 85, '{}'::text[], 'Between Greenland and Canada', null, null),
    (qid, 'Bohai Sea', 85, array['Bohai','Gulf of Chihli','Bo Hai']::text[], 'Inner bay of the Yellow Sea, China', null, null),
    (qid, 'Amundsen Sea', 85, array['Amundsen']::text[], 'Off West Antarctica', null, null),
    (qid, 'Bellingshausen Sea', 85, array['Bellingshausen']::text[], 'Off West Antarctica', null, null),
    (qid, 'Scotia Sea', 85, array['Scotia']::text[], 'Between South America and Antarctica', null, null),
    (qid, 'Davis Sea', 85, '{}'::text[], 'Off East Antarctica', null, null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Nile','River Nile','The Nile']::text[], null, 'The Nile is a river, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Amazon','Amazon River']::text[], null, 'The Amazon is a river, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Mississippi','Mississippi River']::text[], null, 'The Mississippi is a river, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Yangtze','Yangtze River']::text[], null, 'The Yangtze is a river, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Danube','Rhine','Thames']::text[], null, 'That is a river, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lake Victoria','Victoria']::text[], null, 'Lake Victoria is a lake. Lakes count only when they are called a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lake Superior','Superior']::text[], null, 'Lake Superior is a lake. Lakes count only when they are called a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Great Lakes','Lake Michigan','Lake Huron','Lake Erie','Lake Ontario']::text[], null, 'The Great Lakes are lakes. Lakes count only when they are called a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lake Baikal','Baikal']::text[], null, 'Lake Baikal is a lake. Lakes count only when they are called a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lake Geneva','Lake Como','Lake Tanganyika','Lake Titicaca']::text[], null, 'That is a lake. Lakes count only when they are called a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Suez Canal','Suez']::text[], null, 'The Suez Canal is a canal, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Panama Canal']::text[], null, 'The Panama Canal is a canal, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Strait of Gibraltar','Gibraltar']::text[], null, 'Gibraltar is a strait, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Seven Seas','The Seven Seas','7 Seas']::text[], null, 'The Seven Seas is a figure of speech, not a real body of water');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sea of Thieves']::text[], null, 'Sea of Thieves is a video game');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Atlantis','Sea of Atlantis']::text[], null, 'Atlantis is a legend, not a real sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Ocean']::text[], null, 'Ocean on its own is not a name. Which one?');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sea','The Sea']::text[], null, 'Sea on its own is not a name. Which one?');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lake Chad','Chad']::text[], null, 'Lake Chad is a lake, and Chad is a country');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Great Barrier Reef']::text[], null, 'The Great Barrier Reef is a reef, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sea of Tranquility','Sea of Tranquillity','Sea of Serenity']::text[], null, 'That is a plain on the Moon, not a sea on Earth');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Panama','Mexico','Japan','China']::text[], null, 'That is a country, not a sea');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Strait of Hormuz','Hormuz','Bosphorus','Bosporus','Dardanelles','Strait of Malacca','Malacca Strait','Bass Strait','Bering Strait','Taiwan Strait','Strait of Dover']::text[], null, '{x} is a strait, a narrow channel between seas. Name a sea or an ocean');
end $$;
