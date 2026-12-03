do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 7;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 7, 'Name a sport at the Olympic Games', 'Summer or Winter, at Paris 2024, Milan Cortina 2026 or LA 2028', 'list', 'The official sport programmes for Paris 2024, Milan Cortina 2026 and LA 2028 on the Olympics website.', 'https://olympics.com/en/sports/', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'Football', 10, array['Soccer']::text[], 'Men''s and women''s tournaments', null, null),
    (qid, 'Swimming', 10, '{}'::text[], 'Pool events at Paris 2024 and LA 2028', null, null),
    (qid, 'Basketball', 10, '{}'::text[], 'Five a side, with 3x3 separate', null, null),
    (qid, 'Athletics', 30, array['Track and field','Track','Running','Sprinting','Marathon','Race walking','High jump','Long jump','Pole vault','Javelin','Shot put','Hurdles','Decathlon']::text[], 'Marathon and sprints are Athletics events', null, null),
    (qid, 'Tennis', 30, '{}'::text[], 'At every Summer Games since 1988', null, null),
    (qid, 'Volleyball', 30, array['Indoor volleyball']::text[], 'Indoor six a side', null, null),
    (qid, 'Artistic gymnastics', 30, array['Gymnastics']::text[], 'Floor, vault, bars and beam', null, null),
    (qid, 'Ice hockey', 30, '{}'::text[], 'Winter Games, Milan Cortina 2026', null, null),
    (qid, 'Curling', 60, '{}'::text[], 'Winter Games, Milan Cortina 2026', null, null),
    (qid, 'Skeleton', 60, '{}'::text[], 'Head first sled on an ice track', null, null),
    (qid, 'Luge', 60, '{}'::text[], 'Feet first sled on an ice track', null, null),
    (qid, 'Breaking', 60, array['Breakdancing','Breakdance','Break dancing']::text[], 'Paris 2024 only, not at LA 2028', null, null),
    (qid, 'Biathlon', 60, '{}'::text[], 'Cross-country skiing plus rifle shooting', null, null),
    (qid, 'Cricket', 60, '{}'::text[], 'Returns at LA 2028 after 1900', null, null),
    (qid, 'Flag football', 60, '{}'::text[], 'New at LA 2028', null, null),
    (qid, 'Surfing', 60, '{}'::text[], 'Debuted at Tokyo 2020', null, null),
    (qid, 'Skateboarding', 60, array['Skateboard']::text[], 'Debuted at Tokyo 2020', null, null),
    (qid, 'Fencing', 60, '{}'::text[], 'Foil, epee and sabre', null, null),
    (qid, 'Bobsleigh', 60, array['Bobsled','Bob']::text[], 'Winter sliding sport', null, null),
    (qid, 'Water polo', 60, '{}'::text[], 'Played in the pool at Paris 2024', null, null),
    (qid, 'Table tennis', 60, array['Ping pong']::text[], 'On the programme since 1988', null, null),
    (qid, 'Badminton', 60, '{}'::text[], 'Back at LA 2028 after Paris 2024', null, null),
    (qid, 'Lacrosse', 60, '{}'::text[], 'Returns at LA 2028, last played 1908', null, null),
    (qid, 'Squash', 60, '{}'::text[], 'New at LA 2028', null, null),
    (qid, 'Diving', 85, '{}'::text[], 'Springboard and platform', null, null),
    (qid, 'Artistic swimming', 85, array['Synchronized swimming','Synchronised swimming','Synchro']::text[], 'Formerly called synchronised swimming', null, null),
    (qid, 'Marathon swimming', 85, array['Open water swimming','Open water']::text[], '10 km open water race', null, null),
    (qid, 'Archery', 85, '{}'::text[], 'Includes mixed team events', null, null),
    (qid, 'Baseball', 85, '{}'::text[], 'Returns at LA 2028', null, null),
    (qid, 'Softball', 85, '{}'::text[], 'Returns at LA 2028', null, null),
    (qid, '3x3 basketball', 85, array['3x3','Three on three basketball']::text[], 'Debuted at Tokyo 2020', null, null),
    (qid, 'Boxing', 85, '{}'::text[], 'On the LA 2028 programme', null, null),
    (qid, 'Canoe slalom', 85, array['Slalom canoe','Slalom canoeing','Whitewater slalom']::text[], 'Whitewater gates course', null, null),
    (qid, 'Canoe sprint', 85, array['Kayak','Kayaking','Canoe','Canoeing','Sprint canoe']::text[], 'Flatwater racing in canoes and kayaks', null, null),
    (qid, 'Track cycling', 85, array['Velodrome','Track cycle']::text[], 'Held in a velodrome', null, null),
    (qid, 'Road cycling', 85, array['Cycling','Road race','Road bike','Cycling road']::text[], 'Road race and time trial', null, null),
    (qid, 'BMX racing', 85, array['BMX']::text[], 'Eight rider race on a dirt track', null, null),
    (qid, 'BMX freestyle', 85, array['Freestyle BMX']::text[], 'Judged tricks and jumps', null, null),
    (qid, 'Mountain biking', 85, array['Mountain bike','MTB','Cross country mountain biking']::text[], 'Cross-country race', null, null),
    (qid, 'Equestrian', 85, array['Horse riding','Horseback riding','Show jumping','Dressage','Eventing','Jumping']::text[], 'Dressage, eventing and jumping', null, null),
    (qid, 'Hockey', 85, array['Field hockey']::text[], 'Called hockey by the Olympics', null, null),
    (qid, 'Golf', 85, '{}'::text[], 'Back at LA 2028', null, null),
    (qid, 'Rhythmic gymnastics', 85, array['Rhythmic']::text[], 'Ribbon, hoop, ball and clubs', null, null),
    (qid, 'Trampoline', 85, array['Trampolining','Trampoline gymnastics']::text[], 'Gymnastics on a trampoline', null, null),
    (qid, 'Handball', 85, array['Team handball']::text[], 'Indoor team sport', null, null),
    (qid, 'Judo', 85, '{}'::text[], 'Mixed team event too', null, null),
    (qid, 'Modern pentathlon', 85, array['Pentathlon']::text[], 'Obstacle course replaces riding in 2028', null, null),
    (qid, 'Rowing', 85, '{}'::text[], 'Boats on flat water', null, null),
    (qid, 'Coastal rowing', 85, array['Beach sprint rowing','Beach sprint']::text[], 'New at LA 2028', null, null),
    (qid, 'Rugby sevens', 85, array['Rugby','Rugby 7s','Rugby 7']::text[], 'Seven a side, since Rio 2016', null, null),
    (qid, 'Sailing', 85, array['Yachting']::text[], 'Windsurfing and kite events too', null, null),
    (qid, 'Shooting', 85, array['Shooting sport']::text[], 'Rifle, pistol and shotgun', null, null),
    (qid, 'Sport climbing', 85, array['Climbing','Rock climbing']::text[], 'Debuted at Tokyo 2020', null, null),
    (qid, 'Taekwondo', 85, array['Tae kwon do','Tae kwondo']::text[], 'Korean martial art', null, null),
    (qid, 'Triathlon', 85, '{}'::text[], 'Swim, bike and run', null, null),
    (qid, 'Beach volleyball', 85, array['Beach volley']::text[], 'Two a side on sand', null, null),
    (qid, 'Weightlifting', 85, array['Weight lifting']::text[], 'Snatch and clean and jerk', null, null),
    (qid, 'Wrestling', 85, array['Freestyle wrestling','Greco-Roman wrestling','Greco Roman']::text[], 'Freestyle and Greco-Roman', null, null),
    (qid, 'Alpine skiing', 85, array['Skiing','Downhill skiing','Downhill','Slalom skiing']::text[], 'Downhill, slalom and giant slalom', null, null),
    (qid, 'Cross-country skiing', 85, array['Cross country','Nordic skiing']::text[], 'Distance races on skis', null, null),
    (qid, 'Freestyle skiing', 85, array['Ski cross','Moguls','Aerials','Slopestyle skiing']::text[], 'Moguls, jumps and tricks', null, null),
    (qid, 'Ski jumping', 85, '{}'::text[], 'Flying off a large hill', null, null),
    (qid, 'Ski mountaineering', 85, array['Skimo']::text[], 'New at Milan Cortina 2026', null, null),
    (qid, 'Snowboarding', 85, array['Snowboard']::text[], 'Halfpipe, slopestyle and cross', null, null),
    (qid, 'Figure skating', 85, array['Ice skating']::text[], 'Singles, pairs and ice dance', null, null),
    (qid, 'Short track speed skating', 85, array['Short track','Short track skating']::text[], 'Racing on a small 111 m oval', null, null),
    (qid, 'Speed skating', 85, array['Long track speed skating','Long track']::text[], 'Racing on a 400 m oval', null, null),
    (qid, 'Nordic combined', 100, '{}'::text[], 'Ski jumping plus cross-country skiing', null, null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Karate']::text[], null, 'Karate was only at Tokyo 2020, and is not on these three programmes');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Esports','E-sports','Gaming','Video games']::text[], null, 'Esports is not on the programme of these three Games');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Chess']::text[], null, 'Chess is a mind sport, not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Darts']::text[], null, 'Darts is not an Olympic sport');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Snooker','Pool','Billiards','Eight ball']::text[], null, 'Cue sports are not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Bowling','Ten pin bowling']::text[], null, 'Bowling has never been an Olympic medal sport');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cheerleading','Cheer']::text[], null, 'Cheerleading is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Polo']::text[], null, 'Polo was last at the Games in 1936');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Tug of war']::text[], null, 'Tug of war was dropped after the 1920 Games');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Motor racing','Formula 1','F1','Racing','Car racing','Nascar']::text[], null, 'Motor racing is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['American football','Gridiron','NFL']::text[], null, 'Tackle football is not Olympic, only flag football at LA 2028');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Netball']::text[], null, 'Netball is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kabaddi']::text[], null, 'Kabaddi is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sumo','Sumo wrestling']::text[], null, 'Sumo is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Muay Thai','Thai boxing']::text[], null, 'Muay Thai is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kickboxing']::text[], null, 'Kickboxing is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Padel']::text[], null, 'Padel is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Pickleball']::text[], null, 'Pickleball is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Ultimate frisbee','Ultimate','Frisbee']::text[], null, 'Ultimate frisbee is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Bodybuilding']::text[], null, 'Bodybuilding is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Quidditch']::text[], null, 'Quidditch is a fictional sport from Harry Potter');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Dodgeball']::text[], null, 'Dodgeball is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Parkour']::text[], null, 'Parkour is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Jiu jitsu','Brazilian jiu jitsu','BJJ','MMA','Mixed martial arts']::text[], null, 'Martial arts like that are not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Karting','Go karting']::text[], null, 'Karting is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Roller skating','Roller derby','Inline skating']::text[], null, 'Roller sports are not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Water skiing','Wakeboarding']::text[], null, 'Water skiing is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Bandy']::text[], null, 'Bandy is not on the Olympic programme');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Cycle polo','Bike polo']::text[], null, 'Bike polo is not on the Olympic programme');
end $$;
