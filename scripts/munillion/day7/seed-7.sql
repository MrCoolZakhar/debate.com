do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 7;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 7, 'Name a spy agency', 'A real intelligence service of any country, past or present', 'list', 'National intelligence and security services, current and historical, as listed in Wikipedia''s List of intelligence agencies and List of defunct intelligence agencies.', 'https://en.wikipedia.org/wiki/List_of_intelligence_agencies', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'CIA', 10, array['Central Intelligence Agency','The Company','Langley']::text[], 'America''s foreign intelligence service', 'United States', null),
    (qid, 'MI6', 10, array['SIS','Secret Intelligence Service','Military Intelligence 6','British Secret Intelligence Service']::text[], 'Britain''s foreign intelligence service', 'United Kingdom', null),
    (qid, 'KGB', 10, array['Committee for State Security','Komitet Gosudarstvennoy Bezopasnosti']::text[], 'Soviet agency 1954 to 1991; Belarus keeps the name', 'Russia', null),
    (qid, 'Mossad', 30, array['Institute for Intelligence and Special Operations','HaMossad']::text[], 'Israel''s foreign intelligence service', 'Israel', null),
    (qid, 'FBI', 30, array['Federal Bureau of Investigation']::text[], 'Law enforcement and counterintelligence', 'United States', null),
    (qid, 'NSA', 30, array['National Security Agency']::text[], 'America''s signals intelligence agency', 'United States', null),
    (qid, 'FSB', 30, array['Federal Security Service','Federal''naya Sluzhba Bezopasnosti']::text[], 'Russia''s main domestic security service', 'Russia', null),
    (qid, 'MI5', 30, array['Security Service','Military Intelligence 5']::text[], 'Britain''s domestic security service', 'United Kingdom', null),
    (qid, 'Stasi', 60, array['Ministry for State Security','MfS','Staatssicherheit']::text[], 'East Germany''s secret police, 1950 to 1990', 'Germany', null),
    (qid, 'ISI', 60, array['Inter-Services Intelligence']::text[], 'Pakistan''s main spy agency', 'Pakistan', null),
    (qid, 'RAW', 60, array['R and AW','Research and Analysis Wing','Research & Analysis Wing']::text[], 'India''s foreign intelligence agency', 'India', null),
    (qid, 'GRU', 60, array['Main Intelligence Directorate','Glavnoye Razvedyvatelnoye Upravlenie']::text[], 'Russia''s military intelligence', 'Russia', null),
    (qid, 'BND', 60, array['Bundesnachrichtendienst','Federal Intelligence Service Germany','German Federal Intelligence Service']::text[], 'Germany''s foreign intelligence service', 'Germany', null),
    (qid, 'DGSE', 60, array['Directorate General for External Security','Direction Generale de la Securite Exterieure','General Directorate for External Security']::text[], 'France''s foreign intelligence service', 'France', null),
    (qid, 'GCHQ', 60, array['Government Communications Headquarters']::text[], 'Britain''s signals intelligence agency', 'United Kingdom', null),
    (qid, 'OSS', 60, array['Office of Strategic Services']::text[], 'America''s wartime spy agency, 1942 to 1945', 'United States', null),
    (qid, 'Shin Bet', 60, array['Shabak','Shin Beth','ISA','Israel Security Agency','General Security Service']::text[], 'Israel''s domestic security service', 'Israel', null),
    (qid, 'ASIO', 60, array['Australian Security Intelligence Organisation','Australian Security Intelligence Organization']::text[], 'Australia''s domestic security service', 'Australia', null),
    (qid, 'ASIS', 60, array['Australian Secret Intelligence Service']::text[], 'Australia''s foreign intelligence service', 'Australia', null),
    (qid, 'CSIS', 60, array['Canadian Security Intelligence Service']::text[], 'Canada''s domestic intelligence service', 'Canada', null),
    (qid, 'MSS', 60, array['Ministry of State Security','Guoanbu','Chinese Ministry of State Security']::text[], 'China''s civilian intelligence service', 'China', null),
    (qid, 'SVR', 60, array['Foreign Intelligence Service of Russia','Sluzhba Vneshney Razvedki','Russian Foreign Intelligence Service']::text[], 'Russia''s foreign intelligence service', 'Russia', null),
    (qid, 'Cheka', 60, array['VChK','All-Russian Extraordinary Commission']::text[], 'Soviet secret police, 1917 to 1922', 'Russia', null),
    (qid, 'NKVD', 60, array['People''s Commissariat for Internal Affairs']::text[], 'Soviet secret police, 1934 to 1946', 'Russia', null),
    (qid, 'Unit 8200', 60, array['8200','Israeli Unit 8200']::text[], 'Israel''s signals intelligence unit', 'Israel', null),
    (qid, 'MOIS', 60, array['VAJA','Vevak','Ministry of Intelligence of Iran','Iranian Ministry of Intelligence','Ministry of Intelligence and National Security']::text[], 'Iran''s intelligence ministry', 'Iran', null),
    (qid, 'SAVAK', 60, array['Sazeman-e Ettela''at va Amniyat-e Keshvar']::text[], 'Shah''s secret police, 1957 to 1979', 'Iran', null),
    (qid, 'Securitate', 60, array['Departamentul Securitatii Statului']::text[], 'Communist Romania''s secret police', 'Romania', null),
    (qid, 'Abwehr', 60, '{}'::text[], 'German military intelligence, 1920 to 1945', 'Germany', null),
    (qid, 'MIT', 60, array['Milli Istihbarat Teskilati','National Intelligence Organization','National Intelligence Organisation']::text[], 'Türkiye''s national intelligence agency', 'Türkiye', null),
    (qid, 'SMERSH', 60, array['Smert Shpionam']::text[], 'Soviet wartime counterintelligence, 1943 to 1946', 'Russia', null),
    (qid, 'Aman', 85, array['Military Intelligence Directorate','IDF Military Intelligence','Israeli Military Intelligence']::text[], 'Israel''s military intelligence directorate', 'Israel', null),
    (qid, 'DIA', 85, array['Defense Intelligence Agency']::text[], 'America''s military intelligence agency', 'United States', null),
    (qid, 'NRO', 85, array['National Reconnaissance Office']::text[], 'Runs America''s spy satellites', 'United States', null),
    (qid, 'NGA', 85, array['National Geospatial-Intelligence Agency']::text[], 'America''s imagery and mapping intelligence', 'United States', null),
    (qid, 'INR', 85, array['Bureau of Intelligence and Research','State Department Bureau of Intelligence and Research']::text[], 'The US State Department''s intelligence bureau', 'United States', null),
    (qid, 'Okhrana', 85, array['Okhranka','Imperial Russian Secret Police']::text[], 'Tsarist secret police, 1866 to 1917', 'Russia', null),
    (qid, 'OGPU', 85, array['Joint State Political Directorate']::text[], 'Soviet secret police, 1923 to 1934', 'Russia', null),
    (qid, 'MGB', 85, array['Ministry for State Security USSR','Soviet Ministry for State Security']::text[], 'Soviet state security ministry, 1946 to 1953', 'Russia', null),
    (qid, 'MI9', 85, array['Military Intelligence 9']::text[], 'British wartime escape and evasion service', 'United Kingdom', null),
    (qid, 'SOE', 85, array['Special Operations Executive']::text[], 'Britain''s wartime sabotage and resistance service', 'United Kingdom', null),
    (qid, 'Defence Intelligence', 85, array['UK Defence Intelligence','British Defence Intelligence']::text[], 'Britain''s military intelligence organisation', 'United Kingdom', null),
    (qid, 'Gehlen Organization', 85, array['Gehlen Organisation','Org Gehlen','Gehlen Org']::text[], 'West Germany''s first spy service, 1946 to 1956', 'Germany', null),
    (qid, 'SD', 85, array['Sicherheitsdienst','Sicherheitsdienst des Reichsfuhrers SS','SS Security Service','Nazi Security Service']::text[], 'The SS''s intelligence service, 1931 to 1945', 'Germany', null),
    (qid, 'BfV', 85, array['Bundesamt fur Verfassungsschutz','Federal Office for the Protection of the Constitution','Verfassungsschutz']::text[], 'Germany''s domestic intelligence service', 'Germany', null),
    (qid, 'MAD', 85, array['Militarischer Abschirmdienst','Military Counterintelligence Service']::text[], 'Germany''s military counterintelligence service', 'Germany', null),
    (qid, 'DGSI', 85, array['Direction Generale de la Securite Interieure','General Directorate for Internal Security']::text[], 'France''s domestic intelligence service', 'France', null),
    (qid, 'DCRI', 85, array['Central Directorate of Interior Intelligence']::text[], 'France''s domestic service, 2008 to 2014', 'France', null),
    (qid, 'DRM', 85, array['Direction du Renseignement Militaire','Directorate of Military Intelligence France']::text[], 'France''s military intelligence directorate', 'France', null),
    (qid, 'DRSD', 85, array['Direction du Renseignement et de la Securite de la Defense']::text[], 'French military security and counterintelligence', 'France', null),
    (qid, 'SDECE', 85, array['Service de Documentation Exterieure et de Contre-Espionnage']::text[], 'France''s foreign service, 1945 to 1982', 'France', null),
    (qid, 'AIVD', 100, array['General Intelligence and Security Service','Algemene Inlichtingen- en Veiligheidsdienst','Dutch General Intelligence and Security Service']::text[], 'The Netherlands'' intelligence and security service', 'Netherlands', null),
    (qid, 'MIVD', 85, array['Defence Intelligence and Security Service','Militaire Inlichtingen- en Veiligheidsdienst','Dutch Military Intelligence']::text[], 'The Netherlands'' military intelligence service', 'Netherlands', null),
    (qid, 'BVD', 85, array['Binnenlandse Veiligheidsdienst']::text[], 'Dutch domestic security service, 1947 to 2002', 'Netherlands', null),
    (qid, 'AISE', 85, array['Agenzia Informazioni e Sicurezza Esterna','Agency for External Information and Security']::text[], 'Italy''s foreign intelligence agency', 'Italy', null),
    (qid, 'AISI', 85, array['Agenzia Informazioni e Sicurezza Interna','Agency for Internal Information and Security']::text[], 'Italy''s domestic intelligence agency', 'Italy', null),
    (qid, 'DIS', 85, array['Dipartimento delle Informazioni per la Sicurezza','Department of Information for Security']::text[], 'Coordinates Italy''s intelligence agencies', 'Italy', null),
    (qid, 'CNI', 85, array['Centro Nacional de Inteligencia','National Intelligence Centre']::text[], 'Spain''s national intelligence centre', 'Spain', null),
    (qid, 'CESID', 85, array['Centro Superior de Informacion de la Defensa']::text[], 'Spain''s intelligence service, 1977 to 2002', 'Spain', null),
    (qid, 'SIED', 85, array['Servico de Informacoes Estrategicas de Defesa']::text[], 'Portugal''s defence intelligence service', 'Portugal', null),
    (qid, 'PIDE', 85, array['Policia Internacional e de Defesa do Estado']::text[], 'Portugal''s secret police, 1933 to 1969', 'Portugal', null),
    (qid, 'EYP', 85, array['Greek National Intelligence Service','Hellenic National Intelligence Service','Ethniki Ypiresia Pliroforion']::text[], 'Greece''s national intelligence service', 'Greece', null),
    (qid, 'Sapo', 85, array['Swedish Security Service','Sakerhetspolisen','Säkerhetspolisen']::text[], 'Sweden''s security service', 'Sweden', null),
    (qid, 'FRA', 85, array['National Defence Radio Establishment','Forsvarets Radioanstalt','Försvarets radioanstalt']::text[], 'Sweden''s signals intelligence agency', 'Sweden', null),
    (qid, 'MUST', 85, array['Militara underrattelse- och sakerhetstjansten','Swedish Military Intelligence and Security Service']::text[], 'Sweden''s military intelligence service', 'Sweden', null),
    (qid, 'PET', 85, array['Danish Security and Intelligence Service','Politiets Efterretningstjeneste']::text[], 'Denmark''s security and intelligence service', 'Denmark', null),
    (qid, 'Danish Defence Intelligence Service', 85, array['FE','Forsvarets Efterretningstjeneste']::text[], 'Denmark''s foreign and military intelligence', 'Denmark', null),
    (qid, 'PST', 85, array['Norwegian Police Security Service','Politiets sikkerhetstjeneste']::text[], 'Norway''s police security service', 'Norway', null),
    (qid, 'Norwegian Intelligence Service', 85, array['E-tjenesten','Etterretningstjenesten']::text[], 'Norway''s foreign intelligence service', 'Norway', null),
    (qid, 'Supo', 85, array['Finnish Security and Intelligence Service','Suojelupoliisi']::text[], 'Finland''s security intelligence service', 'Finland', null),
    (qid, 'NDB', 85, array['Federal Intelligence Service Switzerland','Swiss Federal Intelligence Service','Nachrichtendienst des Bundes']::text[], 'Switzerland''s federal intelligence service', 'Switzerland', null),
    (qid, 'DSN', 85, array['Direktion Staatsschutz und Nachrichtendienst','Directorate State Protection and Intelligence Service']::text[], 'Austria''s state protection service', 'Austria', null),
    (qid, 'VSSE', 85, array['Veiligheid van de Staat','Surete de l''Etat','State Security Service Belgium']::text[], 'Belgium''s civilian intelligence service', 'Belgium', null),
    (qid, 'SGRS', 85, array['ADIV','General Intelligence and Security Service Belgium']::text[], 'Belgium''s military intelligence service', 'Belgium', null),
    (qid, 'AW', 85, array['Agencja Wywiadu','Foreign Intelligence Agency Poland']::text[], 'Poland''s foreign intelligence agency', 'Poland', null),
    (qid, 'ABW', 85, array['Agencja Bezpieczenstwa Wewnetrznego','Internal Security Agency Poland']::text[], 'Poland''s internal security agency', 'Poland', null),
    (qid, 'BIS', 85, array['Bezpecnostni informacni sluzba','Security Information Service Czech']::text[], 'Czech Republic''s domestic intelligence service', 'Czech Republic', null),
    (qid, 'StB', 85, array['Statni bezpecnost','Czechoslovak State Security','Czechoslovak StB']::text[], 'Czechoslovakia''s secret police, 1945 to 1990', 'Czech Republic', null),
    (qid, 'AVH', 85, array['State Protection Authority','Allamvedelmi Hatosag']::text[], 'Hungary''s secret police, 1945 to 1956', 'Hungary', null),
    (qid, 'SRI', 85, array['Serviciul Roman de Informatii','Romanian Intelligence Service']::text[], 'Romania''s domestic intelligence service', 'Romania', null),
    (qid, 'SIE', 85, array['Serviciul de Informatii Externe','Romanian Foreign Intelligence Service']::text[], 'Romania''s foreign intelligence service', 'Romania', null),
    (qid, 'DANS', 85, array['State Agency for National Security','Durzhavna Agentsia Natsionalna Sigurnost']::text[], 'Bulgaria''s national security agency', 'Bulgaria', null),
    (qid, 'Durzhavna Sigurnost', 85, array['Bulgarian State Security','Bulgarian DS']::text[], 'Communist Bulgaria''s secret police', 'Bulgaria', null),
    (qid, 'BIA', 85, array['Security Intelligence Agency Serbia','Bezbednosno-informativna agencija','Serbian Security Information Agency']::text[], 'Serbia''s security and intelligence agency', 'Serbia', null),
    (qid, 'UDBA', 85, array['Uprava drzavne bezbednosti','Yugoslav State Security Administration']::text[], 'Yugoslavia''s secret police, 1946 to 1991', null, null),
    (qid, 'Sigurimi', 85, array['Drejtoria e Sigurimit te Shtetit','Albanian Sigurimi']::text[], 'Communist Albania''s secret police', 'Albania', null),
    (qid, 'SHISH', 85, array['State Intelligence Service Albania','Sherbimi Informativ Shteteror']::text[], 'Albania''s state intelligence service', 'Albania', null),
    (qid, 'SOA', 85, array['Security and Intelligence Agency Croatia','Sigurnosno-obavjestajna agencija']::text[], 'Croatia''s security and intelligence agency', 'Croatia', null),
    (qid, 'SOVA', 85, array['Slovenian Intelligence and Security Agency','Slovenska obvescevalno-varnostna agencija']::text[], 'Slovenia''s intelligence and security agency', 'Slovenia', null),
    (qid, 'SBU', 85, array['Security Service of Ukraine','Sluzhba Bezpeky Ukrainy']::text[], 'Ukraine''s security service', 'Ukraine', null),
    (qid, 'HUR', 85, array['Main Directorate of Intelligence Ukraine','Ukrainian Defence Intelligence','Holovne Upravlinnia Rozvidky']::text[], 'Ukraine''s military intelligence', 'Ukraine', null),
    (qid, 'GIP', 85, array['General Intelligence Presidency','Saudi General Intelligence Presidency','Saudi General Intelligence','Saudi Intelligence']::text[], 'Saudi Arabia''s foreign intelligence agency', 'Saudi Arabia', null),
    (qid, 'Mabahith', 85, array['General Directorate of Investigations','Saudi Mabahith']::text[], 'Saudi Arabia''s domestic security police', 'Saudi Arabia', null),
    (qid, 'Egyptian General Intelligence Service', 85, array['Egyptian Mukhabarat','Egypt Mukhabarat','Egyptian General Intelligence Directorate','Egyptian GIS','Egypt General Intelligence','Mukhabarat al-Amma']::text[], 'Egypt''s main intelligence agency', 'Egypt', null),
    (qid, 'Jordanian General Intelligence Department', 85, array['Jordan GID','Jordanian GID','Jordanian Mukhabarat','Jordan General Intelligence Department','Dairat al-Mukhabarat al-Amma']::text[], 'Jordan''s main intelligence agency', 'Jordan', null),
    (qid, 'INIS', 85, array['Iraqi National Intelligence Service']::text[], 'Iraq''s national intelligence service', 'Iraq', null),
    (qid, 'IRGC Intelligence', 60, array['IRGC Intelligence Organization','IRGC Intelligence Organisation','Sepah Intelligence','Revolutionary Guards Intelligence','IRGC-IO']::text[], 'Intelligence arm of Iran''s Revolutionary Guards', 'Iran', null),
    (qid, 'Intelligence Bureau', 85, array['IB','Indian Intelligence Bureau','India Intelligence Bureau']::text[], 'India''s domestic intelligence agency', 'India', null),
    (qid, 'NTRO', 85, array['National Technical Research Organisation','National Technical Research Organization']::text[], 'India''s technical intelligence agency', 'India', null),
    (qid, 'DGFI', 85, array['Directorate General of Forces Intelligence']::text[], 'Bangladesh''s military intelligence agency', 'Bangladesh', null),
    (qid, 'NIS', 85, array['Korean NIS','South Korean National Intelligence Service','South Korea National Intelligence Service']::text[], 'South Korea''s intelligence agency', 'South Korea', null),
    (qid, 'KCIA', 85, array['Korean Central Intelligence Agency']::text[], 'South Korea''s intelligence agency, 1961 to 1981', 'South Korea', null),
    (qid, 'Reconnaissance General Bureau', 85, array['RGB','North Korean Reconnaissance General Bureau']::text[], 'North Korea''s main foreign intelligence agency', 'North Korea', null),
    (qid, 'PSIA', 85, array['Public Security Intelligence Agency']::text[], 'Japan''s domestic intelligence agency', 'Japan', null),
    (qid, 'CIRO', 85, array['Cabinet Intelligence and Research Office','Naicho']::text[], 'Japan''s cabinet intelligence office', 'Japan', null),
    (qid, 'DIH', 85, array['Defense Intelligence Headquarters','Japan Defense Intelligence Headquarters']::text[], 'Japan''s military intelligence headquarters', 'Japan', null),
    (qid, 'ISD', 85, array['Internal Security Department','Singapore Internal Security Department']::text[], 'Singapore''s domestic security agency', 'Singapore', null),
    (qid, 'NSB', 85, array['National Security Bureau','Taiwan National Security Bureau']::text[], 'Taiwan''s top intelligence agency', 'Taiwan', null),
    (qid, 'MJIB', 85, array['Investigation Bureau','Ministry of Justice Investigation Bureau']::text[], 'Taiwan''s investigation and counterespionage bureau', 'Taiwan', null),
    (qid, 'BIN', 85, array['State Intelligence Agency','Badan Intelijen Negara','Indonesian State Intelligence Agency']::text[], 'Indonesia''s state intelligence agency', 'Indonesia', null),
    (qid, 'NICA', 85, array['National Intelligence Coordinating Agency']::text[], 'The Philippines'' intelligence coordinating agency', 'Philippines', null),
    (qid, 'NDS', 85, array['National Directorate of Security','Afghan National Directorate of Security']::text[], 'Afghanistan''s intelligence service, 2002 to 2021', 'Afghanistan', null),
    (qid, 'KHAD', 85, array['Khadamat-e Aetela''at-e Dawlati']::text[], 'Afghan communist-era intelligence, 1980 to 1992', 'Afghanistan', null),
    (qid, 'ASD', 85, array['Australian Signals Directorate','DSD','Defence Signals Directorate']::text[], 'Australia''s signals intelligence agency', 'Australia', null),
    (qid, 'DIO', 85, array['Defence Intelligence Organisation','Defence Intelligence Organization']::text[], 'Australia''s defence intelligence agency', 'Australia', null),
    (qid, 'NZSIS', 85, array['New Zealand Security Intelligence Service']::text[], 'New Zealand''s domestic security service', 'New Zealand', null),
    (qid, 'GCSB', 85, array['Government Communications Security Bureau']::text[], 'New Zealand''s signals intelligence agency', 'New Zealand', null),
    (qid, 'CSE', 85, array['Communications Security Establishment','CSEC']::text[], 'Canada''s signals intelligence agency', 'Canada', null),
    (qid, 'CISEN', 85, array['Centro de Investigacion y Seguridad Nacional']::text[], 'Mexico''s intelligence service, 1989 to 2018', 'Mexico', null),
    (qid, 'ABIN', 85, array['Agencia Brasileira de Inteligencia','Brazilian Intelligence Agency']::text[], 'Brazil''s intelligence agency', 'Brazil', null),
    (qid, 'SNI', 85, array['Servico Nacional de Informacoes']::text[], 'Brazil''s intelligence service, 1964 to 1990', 'Brazil', null),
    (qid, 'AFI', 85, array['Agencia Federal de Inteligencia','Federal Intelligence Agency Argentina']::text[], 'Argentina''s federal intelligence agency', 'Argentina', null),
    (qid, 'SIDE', 85, array['Secretaria de Inteligencia del Estado']::text[], 'Argentina''s intelligence secretariat until 2015', 'Argentina', null),
    (qid, 'DINA', 85, array['Direccion de Inteligencia Nacional']::text[], 'Pinochet''s secret police, 1973 to 1977', 'Chile', null),
    (qid, 'ANI', 85, array['Agencia Nacional de Inteligencia']::text[], 'Chile''s national intelligence agency', 'Chile', null),
    (qid, 'DAS', 85, array['Departamento Administrativo de Seguridad']::text[], 'Colombia''s security department until 2011', 'Colombia', null),
    (qid, 'DGI', 85, array['Cuban DGI','Cuban Intelligence Directorate','Direccion General de Inteligencia']::text[], 'Cuba''s intelligence directorate', 'Cuba', null),
    (qid, 'SEBIN', 85, array['Servicio Bolivariano de Inteligencia Nacional','Bolivarian National Intelligence Service']::text[], 'Venezuela''s national intelligence service', 'Venezuela', null),
    (qid, 'DINI', 85, array['Direccion Nacional de Inteligencia']::text[], 'Peru''s national intelligence directorate', 'Peru', null),
    (qid, 'NIA', 85, array['National Intelligence Agency','Nigerian NIA','Nigeria National Intelligence Agency']::text[], 'Nigeria''s foreign intelligence agency', 'Nigeria', null),
    (qid, 'Nigerian Department of State Services', 85, array['DSS Nigeria','Nigerian DSS','Nigeria Department of State Services']::text[], 'Nigeria''s domestic intelligence service', 'Nigeria', null),
    (qid, 'SSA', 85, array['State Security Agency','South African State Security Agency']::text[], 'South Africa''s civilian intelligence agency', 'South Africa', null),
    (qid, 'BOSS', 85, array['Bureau of State Security']::text[], 'Apartheid-era intelligence bureau, 1969 to 1980', 'South Africa', null),
    (qid, 'NISS', 85, array['National Intelligence and Security Service','Ethiopian NISS']::text[], 'Ethiopia''s intelligence and security service', 'Ethiopia', null),
    (qid, 'CIO', 85, array['Central Intelligence Organisation','Central Intelligence Organization','Zimbabwe CIO']::text[], 'Zimbabwe''s intelligence organisation', 'Zimbabwe', null),
    (qid, 'DGED', 85, array['Direction Generale des Etudes et de la Documentation','Directorate of Research and Documentation']::text[], 'Morocco''s foreign intelligence service', 'Morocco', null),
    (qid, 'DRS', 85, array['Departement du Renseignement et de la Securite','Algerian DRS']::text[], 'Algeria''s intelligence department until 2016', 'Algeria', null),
    (qid, 'TISS', 85, array['Tanzania Intelligence and Security Service']::text[], 'Tanzania''s intelligence and security service', 'Tanzania', null),
    (qid, 'BNI', 85, array['Bureau of National Investigations']::text[], 'Ghana''s national intelligence bureau', 'Ghana', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Interpol','International Criminal Police Organization']::text[], null, 'Interpol is police cooperation, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Europol']::text[], null, 'Europol is police cooperation, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Secret Service','US Secret Service','USSS','United States Secret Service']::text[], null, 'The US Secret Service protects the president and fights financial crime. It is not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Gestapo','Geheime Staatspolizei']::text[], null, 'The Gestapo was Nazi Germany''s secret police. Its intelligence services were the SD and the Abwehr');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['SHIELD','S.H.I.E.L.D.','Shield']::text[], null, 'S.H.I.E.L.D. is a fictional Marvel agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Kingsman']::text[], null, 'Kingsman is a fictional agency from the films');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['IMF','Impossible Missions Force']::text[], null, 'The Impossible Missions Force is fictional. The real IMF is a financial institution');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['SPECTRE']::text[], null, 'SPECTRE is a fictional criminal group from James Bond');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['HYDRA']::text[], null, 'HYDRA is a fictional Marvel organisation');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['TIA','Total Information Awareness']::text[], null, 'Total Information Awareness was a US research programme, not an agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Men in Black','MIB']::text[], null, 'Men in Black is a fictional agency from the films');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Section 31']::text[], null, 'Section 31 is fictional, from Star Trek');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Division','The Division']::text[], null, 'Division is a fictional agency from video games');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['CONTROL','KAOS']::text[], null, 'CONTROL and KAOS are fictional, from Get Smart');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNCLE','U.N.C.L.E.','The Man from UNCLE']::text[], null, 'U.N.C.L.E. is a fictional agency from a TV series');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['The Agency','Agency']::text[], null, 'Name a real agency. The Agency is a nickname or a TV title');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['James Bond','Bond','007']::text[], null, 'James Bond is a fictional MI6 agent. MI6 counts');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Black Widow','Natasha Romanoff']::text[], null, 'Black Widow is a fictional Marvel spy, not an agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Jason Bourne','Bourne']::text[], null, 'Jason Bourne is a fictional CIA operative. The CIA counts');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Area 51']::text[], null, 'Area 51 is a secret US air force base, not an agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Pentagon','Department of Defense','Department of War','DOD','DoD']::text[], null, 'The Pentagon is the Defense Department''s headquarters. Try the DIA or NSA');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Homeland Security','DHS','Department of Homeland Security']::text[], null, 'DHS is a department. Its Office of Intelligence and Analysis is only one part of it');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['NATO','North Atlantic Treaty Organization']::text[], null, 'NATO is a military alliance, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Police','Scotland Yard','Metropolitan Police','NYPD']::text[], null, 'The police are law enforcement, not an intelligence service');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Army','Military','Navy','US Army']::text[], null, 'Armed forces are not intelligence services. Name one of their intelligence agencies');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['SWAT']::text[], null, 'SWAT is a police tactical unit, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Navy SEALs','SEALs','Seal Team Six','Delta Force','Green Berets']::text[], null, 'Special forces are military units, not intelligence services');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['SAS','Special Air Service','Spetsnaz']::text[], null, 'Special forces are military units, not intelligence services');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Wagner Group','Wagner','PMC Wagner']::text[], null, 'The Wagner Group was a private military company');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Anonymous']::text[], null, 'Anonymous is a hacker collective, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WikiLeaks']::text[], null, 'WikiLeaks is a publisher of leaked documents, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Five Eyes','FVEY']::text[], null, 'Five Eyes is an alliance of five countries'' agencies. Name one of them');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Mukhabarat']::text[], null, 'Mukhabarat is the Arabic word for intelligence. Name the country''s agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['General Intelligence Service','General Intelligence Directorate','GIS']::text[], null, 'Several countries use that name. Add the country, for example Egypt''s');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['State Security','State Security Service']::text[], null, 'Several countries use that name. Name the country''s service');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Secret police']::text[], null, 'Secret police is a type of agency, not a name');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['NCIS']::text[], null, 'NCIS is a law enforcement agency and a TV show, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['DEA','Drug Enforcement Administration','ATF']::text[], null, 'That is a law enforcement agency, not a spy agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['CTU','Counter Terrorist Unit']::text[], null, 'CTU is a fictional agency from the TV series 24');
end $$;
