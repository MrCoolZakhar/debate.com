do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 4;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 4, 'Name a country with an animal on its flag', 'A UN member state. Animals inside a coat of arms count', 'list', 'Current national flags of UN member states, checked against Wikipedia''s list of national flags and the flag articles for Croatia, Paraguay, Moldova, Fiji, Andorra, Guatemala and Ecuador', 'https://en.wikipedia.org/wiki/List_of_national_flags_of_sovereign_states', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'Mexico', 10, array['United Mexican States','Mejico']::text[], 'An eagle eating a snake', 'Mexico', null),
    (qid, 'Albania', 10, array['Shqiperia','Shqipëria','Republic of Albania']::text[], 'A black double-headed eagle', 'Albania', null),
    (qid, 'Sri Lanka', 10, array['Ceylon','Srilanka']::text[], 'A golden lion holding a sword', 'Sri Lanka', null),
    (qid, 'Bhutan', 30, array['Kingdom of Bhutan','Druk Yul']::text[], 'A white dragon, the Druk', 'Bhutan', null),
    (qid, 'Egypt', 30, array['Arab Republic of Egypt']::text[], 'The golden Eagle of Saladin', 'Egypt', null),
    (qid, 'Spain', 30, array['Espana','España','Kingdom of Spain']::text[], 'Lions and castles in the arms', 'Spain', null),
    (qid, 'Kazakhstan', 30, array['Kazakstan','Republic of Kazakhstan']::text[], 'A golden steppe eagle', 'Kazakhstan', null),
    (qid, 'Montenegro', 30, array['Crna Gora']::text[], 'A double-headed eagle and a lion', 'Montenegro', null),
    (qid, 'Kiribati', 60, '{}'::text[], 'A yellow frigatebird over the sun', 'Kiribati', null),
    (qid, 'Dominica', 60, array['Commonwealth of Dominica']::text[], 'A sisserou parrot', 'Dominica', null),
    (qid, 'Papua New Guinea', 60, array['PNG','Papua Niugini']::text[], 'A bird of paradise', 'Papua New Guinea', null),
    (qid, 'Uganda', 60, array['Republic of Uganda']::text[], 'A grey crowned crane', 'Uganda', null),
    (qid, 'Zambia', 60, array['Republic of Zambia']::text[], 'An African fish eagle', 'Zambia', null),
    (qid, 'Serbia', 85, array['Srbija','Republic of Serbia']::text[], 'A white double-headed eagle', 'Serbia', null),
    (qid, 'Moldova', 85, array['Republic of Moldova','Moldavia']::text[], 'An eagle and an aurochs head', 'Moldova', null),
    (qid, 'Ecuador', 85, array['Republic of Ecuador']::text[], 'An Andean condor in the arms', 'Ecuador', null),
    (qid, 'Guatemala', 85, array['Republic of Guatemala']::text[], 'A quetzal bird in the arms', 'Guatemala', null),
    (qid, 'Fiji', 85, array['Fiji Islands','Republic of Fiji']::text[], 'A lion and a dove in the arms', 'Fiji', null),
    (qid, 'Zimbabwe', 85, array['Republic of Zimbabwe']::text[], 'The Zimbabwe Bird', 'Zimbabwe', null),
    (qid, 'Andorra', 85, array['Principality of Andorra']::text[], 'Two cows in the arms', 'Andorra', null),
    (qid, 'Croatia', 85, array['Hrvatska','Republic of Croatia']::text[], 'A goat, a marten and leopard heads in the crown', 'Croatia', null),
    (qid, 'Paraguay', 100, array['Republic of Paraguay']::text[], 'A lion on the reverse side', 'Paraguay', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['United Kingdom','UK','Great Britain','Britain','England','United Kingdom of Great Britain and Northern Ireland']::text[], null, 'The UK''s flag, the Union Jack, has no animal. The lions and unicorn are on the royal arms');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Wales','Welsh']::text[], null, 'Wales is part of the UK, not a UN member. Its red dragon is not on the Union Jack');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Scotland']::text[], null, 'Scotland is part of the UK, not a UN member, and its flag has no animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Germany','Deutschland']::text[], null, 'Germany''s eagle is on the state flag only. The national flag is plain black, red and gold');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['United States','USA','US','America','United States of America']::text[], null, 'The US flag has stars and stripes. The bald eagle is on the Great Seal, not the flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Russia','Russian Federation']::text[], null, 'Russia''s double-headed eagle is on its coat of arms. The flag is a plain white, blue and red tricolour');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Poland']::text[], null, 'Poland''s white eagle is on the state ensign only. The national flag is plain white and red');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Austria']::text[], null, 'Austria''s eagle is on the state flag only. The national flag is plain red, white and red');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Canada']::text[], null, 'A maple leaf is a plant, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lebanon']::text[], null, 'A cedar is a tree, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Grenada']::text[], null, 'The nutmeg on Grenada''s flag is a spice, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kosovo']::text[], null, 'Kosovo is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Taiwan','Republic of China']::text[], null, 'Taiwan is not a UN member');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Holy See','Vatican','Vatican City']::text[], null, 'The Holy See is a UN observer, not a member, and its flag shows keys and a tiara, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Palestine','State of Palestine']::text[], null, 'Palestine is a UN observer, not a member, and its flag has no animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Bolivia']::text[], null, 'Bolivia''s civil flag is a plain tricolour. The condor is only on its state flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Peru']::text[], null, 'Peru''s civil flag is a plain red and white. The vicuna is only on its state flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Venezuela']::text[], null, 'Venezuela''s flag has stars. The white horse is on the arms of the state flag only');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Colombia']::text[], null, 'Colombia''s flag is a plain tricolour. The condor is on its coat of arms only');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Botswana']::text[], null, 'Botswana''s zebras are on its coat of arms, not its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Namibia']::text[], null, 'Namibia''s oryx is on its coat of arms, not its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['South Africa']::text[], null, 'South Africa''s flag has no animal. Its secretary bird is on the coat of arms');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Australia']::text[], null, 'Australia''s kangaroo and emu are on its coat of arms, not its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['India']::text[], null, 'India''s lions are on its national emblem, not on its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Denmark','Sweden','Norway','Netherlands','Belgium','Finland']::text[], null, 'The lions of this country are on its coat of arms, not its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Czech Republic','Czechia']::text[], null, 'Czechia''s lion is on its coat of arms, not its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Bulgaria']::text[], null, 'Bulgaria''s lion is on its coat of arms, not its flag');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Lithuania']::text[], null, 'Lithuania''s knight on a horse is on the state flag only. The national flag is a plain tricolour');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kenya']::text[], null, 'Kenya''s flag shows a shield and spears. The lions are on its coat of arms');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Guyana']::text[], null, 'Guyana''s Golden Arrowhead is a shape, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cambodia']::text[], null, 'Cambodia''s flag shows Angkor Wat, a temple, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Saudi Arabia']::text[], null, 'Saudi Arabia''s flag shows a sword and writing, not an animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Haiti']::text[], null, 'Haiti''s arms show a palm tree and cannons, with no animal');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Ukraine']::text[], null, 'Ukraine''s flag is plain blue and yellow. The trident is on its coat of arms');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Romania']::text[], null, 'Romania''s eagle is on its coat of arms, not its flag');
end $$;
