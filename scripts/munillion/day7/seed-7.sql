do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 7, 'Name an international organisation that is not part of the UN', 'Between governments or not: NATO and the Red Cross both count', 'list', 'Anything not on the UN System Chart counts. The WTO, IAEA, IOM, OPCW and CTBTO are UN related organizations, so they do not', 'https://www.un.org/en/delivering-results/un-system-chart', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'NATO', 10, array['North Atlantic Treaty Organization','North Atlantic Treaty Organisation','North Atlantic Alliance']::text[], 'Military alliance, 32 members', null, null),
    (qid, 'European Union', 10, array['EU']::text[], 'Political and economic union, 27 members', null, null),
    (qid, 'Red Cross', 10, array['International Committee of the Red Cross','ICRC','Red Crescent','Red Cross and Red Crescent','International Red Cross','Red Cross Red Crescent Movement','IFRC','International Federation of Red Cross and Red Crescent Societies']::text[], 'Humanitarian movement founded in 1863', null, null),
    (qid, 'FIFA', 30, array['Federation Internationale de Football Association','International Federation of Association Football']::text[], 'World football''s governing body', null, null),
    (qid, 'African Union', 30, array['AU']::text[], 'Continental union of 55 African states', null, null),
    (qid, 'ASEAN', 30, array['Association of Southeast Asian Nations','Association of South East Asian Nations']::text[], 'Southeast Asian nations bloc', null, null),
    (qid, 'Interpol', 30, array['International Criminal Police Organization','International Criminal Police Organisation']::text[], 'Police cooperation body, 196 members', null, null),
    (qid, 'OPEC', 30, array['Organization of the Petroleum Exporting Countries','Organisation of the Petroleum Exporting Countries']::text[], 'Oil producers'' group', null, null),
    (qid, 'Amnesty International', 30, array['Amnesty']::text[], 'Human rights NGO founded in 1961', null, null),
    (qid, 'International Criminal Court', 60, array['ICC']::text[], 'Tries war crimes, based in The Hague', null, null),
    (qid, 'OECD', 60, array['Organisation for Economic Co-operation and Development','Organization for Economic Cooperation and Development','Organisation for Economic Cooperation and Development']::text[], 'Economic policy group, Paris', null, null),
    (qid, 'Commonwealth of Nations', 60, array['Commonwealth','The Commonwealth','British Commonwealth']::text[], '56 states, mostly former British empire', null, null),
    (qid, 'G7', 60, array['Group of Seven','G-7']::text[], 'Seven large advanced economies', null, null),
    (qid, 'G20', 60, array['Group of Twenty','G-20']::text[], 'Major economies forum', null, null),
    (qid, 'BRICS', 60, '{}'::text[], 'Emerging economies bloc', null, null),
    (qid, 'Arab League', 60, array['League of Arab States']::text[], '22 Arab states, based in Cairo', null, null),
    (qid, 'Organization of American States', 60, array['OAS','Organisation of American States']::text[], 'Americas regional body', null, null),
    (qid, 'Greenpeace', 60, '{}'::text[], 'Environmental NGO founded in 1971', null, null),
    (qid, 'Doctors Without Borders', 60, array['Medecins Sans Frontieres','MSF','Medecins Sans Frontieres (MSF)','Doctors Without Borders MSF']::text[], 'Medical aid NGO, Nobel Peace Prize 1999', null, null),
    (qid, 'International Olympic Committee', 60, array['IOC','Olympic Committee','Olympics']::text[], 'Runs the Olympic Games, Lausanne', null, null),
    (qid, 'World Economic Forum', 60, array['WEF','Davos']::text[], 'Meets yearly in Davos', null, null),
    (qid, 'Council of Europe', 60, array['CoE']::text[], '46 members, human rights in Europe', null, null),
    (qid, 'Shanghai Cooperation Organisation', 60, array['SCO','Shanghai Cooperation Organization']::text[], 'Eurasian security and economic bloc', null, null),
    (qid, 'OSCE', 60, array['Organization for Security and Co-operation in Europe','Organisation for Security and Co-operation in Europe','Organization for Security and Cooperation in Europe']::text[], '57 states, security and monitoring', null, null),
    (qid, 'World Wide Fund for Nature', 60, array['WWF','World Wildlife Fund']::text[], 'Conservation NGO, panda logo', null, null),
    (qid, 'Human Rights Watch', 60, array['HRW']::text[], 'Human rights research NGO', null, null),
    (qid, 'Oxfam', 60, array['Oxfam International']::text[], 'Anti-poverty confederation', null, null),
    (qid, 'Gulf Cooperation Council', 60, array['GCC','Cooperation Council for the Arab States of the Gulf']::text[], 'Six Gulf monarchies', null, null),
    (qid, 'Organisation of Islamic Cooperation', 60, array['OIC','Organization of Islamic Cooperation']::text[], '57 states, second largest after the UN', null, null),
    (qid, 'Mercosur', 60, array['Southern Common Market']::text[], 'South American trade bloc', null, null),
    (qid, 'USMCA', 60, array['United States Mexico Canada Agreement','CUSMA','T-MEC']::text[], 'North American trade pact, replaced NAFTA', null, null),
    (qid, 'Transparency International', 60, '{}'::text[], 'Anti-corruption NGO, Berlin', null, null),
    (qid, 'Save the Children', 60, '{}'::text[], 'Child welfare NGO founded in 1919', null, null),
    (qid, 'UEFA', 60, array['Union of European Football Associations']::text[], 'European football body', null, null),
    (qid, 'Non-Aligned Movement', 60, array['NAM']::text[], 'Over 100 states outside big blocs', null, null),
    (qid, 'ECOWAS', 85, array['Economic Community of West African States']::text[], 'West African economic community', null, null),
    (qid, 'SADC', 85, array['Southern African Development Community']::text[], 'Southern African community, 16 members', null, null),
    (qid, 'CARICOM', 85, array['Caribbean Community']::text[], 'Caribbean community, 15 members', null, null),
    (qid, 'APEC', 85, array['Asia-Pacific Economic Cooperation','Asia Pacific Economic Cooperation']::text[], '21 Pacific Rim economies', null, null),
    (qid, 'CERN', 85, array['European Organization for Nuclear Research']::text[], 'Particle physics lab near Geneva', null, null),
    (qid, 'European Space Agency', 85, array['ESA']::text[], 'European space body, Paris', null, null),
    (qid, 'Asian Development Bank', 85, array['ADB']::text[], 'Development bank, Manila', null, null),
    (qid, 'Asian Infrastructure Investment Bank', 85, array['AIIB']::text[], 'Development bank led by China', null, null),
    (qid, 'African Development Bank', 85, array['AfDB']::text[], 'Development bank for Africa', null, null),
    (qid, 'Inter-American Development Bank', 85, array['IDB','IADB']::text[], 'Americas development bank', null, null),
    (qid, 'European Investment Bank', 85, array['EIB']::text[], 'The EU''s lending arm', null, null),
    (qid, 'European Central Bank', 85, array['ECB']::text[], 'Runs the euro, Frankfurt', null, null),
    (qid, 'New Development Bank', 85, array['NDB','BRICS Bank']::text[], 'BRICS bank, Shanghai', null, null),
    (qid, 'Arctic Council', 85, '{}'::text[], 'Eight Arctic states', null, null),
    (qid, 'Visegrad Group', 85, array['V4','Visegrad Four','Visegrad']::text[], 'Poland, Czechia, Slovakia, Hungary', null, null),
    (qid, 'Quad', 85, array['Quadrilateral Security Dialogue']::text[], 'US, India, Japan, Australia', null, null),
    (qid, 'AUKUS', 85, '{}'::text[], 'Australia, UK, US security pact', null, null),
    (qid, 'Five Eyes', 85, array['FVEY']::text[], 'Intelligence alliance of five states', null, null),
    (qid, 'Francophonie', 85, array['Organisation internationale de la Francophonie','OIF','La Francophonie']::text[], 'French-speaking states and governments', null, null),
    (qid, 'Community of Portuguese Language Countries', 85, array['CPLP']::text[], 'Portuguese-speaking states', null, null),
    (qid, 'Pacific Islands Forum', 85, array['PIF']::text[], 'Pacific region leaders'' group', null, null),
    (qid, 'Commonwealth of Independent States', 85, array['CIS']::text[], 'Ex-Soviet states'' loose group', null, null),
    (qid, 'Eurasian Economic Union', 85, array['EAEU','EEU']::text[], 'Russia-led economic union', null, null),
    (qid, 'Nordic Council', 85, array['Nordic Council of Ministers']::text[], 'Nordic cooperation', null, null),
    (qid, 'Benelux', 85, array['Benelux Union']::text[], 'Belgium, Netherlands, Luxembourg', null, null),
    (qid, 'Andean Community', 85, array['CAN','Comunidad Andina']::text[], 'Andean trade bloc', null, null),
    (qid, 'Permanent Court of Arbitration', 85, array['PCA']::text[], 'Settles disputes, oldest in The Hague', null, null),
    (qid, 'Organisation of Turkic States', 85, array['OTS','Organization of Turkic States','Turkic Council']::text[], 'Turkic-speaking states', null, null),
    (qid, 'East African Community', 85, array['EAC']::text[], 'Regional bloc, Arusha', null, null),
    (qid, 'IGAD', 85, array['Intergovernmental Authority on Development']::text[], 'Horn of Africa bloc', null, null),
    (qid, 'COMESA', 85, array['Common Market for Eastern and Southern Africa']::text[], 'African common market', null, null),
    (qid, 'Pacific Alliance', 85, array['Alianza del Pacifico']::text[], 'Latin American trade bloc', null, null),
    (qid, 'CELAC', 85, array['Community of Latin American and Caribbean States']::text[], '33 Latin American and Caribbean states', null, null),
    (qid, 'UNASUR', 85, array['Union of South American Nations']::text[], 'South American union, largely defunct', null, null),
    (qid, 'EFTA', 85, array['European Free Trade Association']::text[], 'Iceland, Liechtenstein, Norway, Switzerland', null, null),
    (qid, 'Central American Integration System', 85, array['SICA']::text[], 'Central American integration', null, null),
    (qid, 'Collective Security Treaty Organization', 85, array['CSTO','Collective Security Treaty Organisation']::text[], 'Russia-led military alliance', null, null),
    (qid, 'International Organization for Standardization', 85, array['ISO','International Organisation for Standardisation']::text[], 'Sets standards, Geneva', null, null),
    (qid, 'IUCN', 85, array['International Union for Conservation of Nature']::text[], 'Keeper of the Red List', null, null),
    (qid, 'World Organization of the Scout Movement', 85, array['Scouts','Scout Movement','Boy Scouts','World Scouting','WOSM','Scouting']::text[], 'Scouting movement, 170 countries', null, null),
    (qid, 'Rotary International', 85, array['Rotary','Rotary Club']::text[], 'Service clubs, leaders in the fight against polio', null, null),
    (qid, 'Lions Clubs International', 85, array['Lions Club','Lions Clubs']::text[], 'Service clubs', null, null),
    (qid, 'World Anti-Doping Agency', 85, array['WADA']::text[], 'Anti-doping in sport, Montreal', null, null),
    (qid, 'Court of Arbitration for Sport', 85, array['CAS']::text[], 'Sports court, Lausanne', null, null),
    (qid, 'International Paralympic Committee', 85, array['IPC','Paralympic Committee']::text[], 'Runs the Paralympic Games', null, null),
    (qid, 'World Organisation for Animal Health', 85, array['WOAH','OIE','World Organization for Animal Health']::text[], 'Animal health body, Paris', null, null),
    (qid, 'Bill and Melinda Gates Foundation', 85, array['Gates Foundation','Bill & Melinda Gates Foundation']::text[], 'Large private health foundation', null, null),
    (qid, 'Medecins du Monde', 85, array['Doctors of the World']::text[], 'Medical aid NGO, Paris', null, null),
    (qid, 'CARE International', 85, array['CARE']::text[], 'Anti-poverty humanitarian NGO', null, null),
    (qid, 'World Vision', 85, array['World Vision International']::text[], 'Christian relief NGO', null, null),
    (qid, 'International Rescue Committee', 85, array['IRC']::text[], 'Refugee aid NGO, New York', null, null),
    (qid, 'Mercy Corps', 85, '{}'::text[], 'Humanitarian aid NGO', null, null),
    (qid, 'Habitat for Humanity', 85, '{}'::text[], 'Builds affordable housing', null, null),
    (qid, 'Reporters Without Borders', 85, array['RSF','Reporters sans frontieres']::text[], 'Press freedom NGO, Paris', null, null),
    (qid, 'Committee to Protect Journalists', 85, array['CPJ']::text[], 'Press freedom NGO', null, null),
    (qid, 'Freedom House', 85, '{}'::text[], 'Democracy watchdog, Washington', null, null),
    (qid, 'International Crisis Group', 85, array['Crisis Group','ICG']::text[], 'Conflict prevention think tank', null, null),
    (qid, 'Open Society Foundations', 85, array['Open Society']::text[], 'Philanthropy network', null, null),
    (qid, 'Fairtrade International', 85, array['Fairtrade']::text[], 'Fair trade labelling body', null, null),
    (qid, 'Wikimedia Foundation', 85, array['Wikimedia']::text[], 'Runs Wikipedia', null, null),
    (qid, 'International Chamber of Commerce', 85, array['ICC World Business Organization']::text[], 'Business body, Paris', null, null),
    (qid, 'International Air Transport Association', 85, array['IATA']::text[], 'Airlines'' trade group', null, null),
    (qid, 'International Bar Association', 85, array['IBA']::text[], 'Lawyers'' body', null, null),
    (qid, 'International Energy Agency', 85, array['IEA']::text[], 'Energy agency, Paris', null, null),
    (qid, 'African Continental Free Trade Area', 85, array['AfCFTA']::text[], 'Continent-wide trade area', null, null),
    (qid, 'Southern African Customs Union', 85, array['SACU']::text[], 'Oldest customs union', null, null),
    (qid, 'Economic Cooperation Organization', 85, array['ECO']::text[], 'Central and West Asian bloc', null, null),
    (qid, 'BIMSTEC', 85, array['Bay of Bengal Initiative for Multi-Sectoral Technical and Economic Cooperation']::text[], 'Bay of Bengal states', null, null),
    (qid, 'SAARC', 85, array['South Asian Association for Regional Cooperation']::text[], 'South Asian bloc, inactive', null, null),
    (qid, 'Group of 77', 85, array['G77','G-77','Group of 77 and China']::text[], 'Developing states'' bloc at the UN', null, null),
    (qid, 'International Hydrographic Organization', 85, array['IHO']::text[], 'Charts the seas, Monaco', null, null),
    (qid, 'International Union of Railways', 85, array['UIC']::text[], 'Railways body', null, null),
    (qid, 'European Organisation for the Safety of Air Navigation', 85, array['Eurocontrol']::text[], 'European air traffic body', null, null),
    (qid, 'European Court of Human Rights', 85, array['ECHR','ECtHR']::text[], 'Council of Europe''s court, Strasbourg', null, null),
    (qid, 'European Bank for Reconstruction and Development', 85, array['EBRD']::text[], 'Bank for post-communist economies', null, null),
    (qid, 'Organisation of Eastern Caribbean States', 85, array['OECS']::text[], 'Small Caribbean states', null, null),
    (qid, 'Union for the Mediterranean', 85, '{}'::text[], '43 members', null, null),
    (qid, 'Bank for International Settlements', 100, array['BIS']::text[], 'The central banks'' bank, Basel', null, null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['World Bank','The World Bank','IBRD']::text[], null, 'The World Bank is part of the UN system');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['IMF','International Monetary Fund']::text[], null, 'The IMF is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WHO','World Health Organization','World Health Organisation']::text[], null, 'The WHO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNESCO']::text[], null, 'UNESCO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNICEF']::text[], null, 'UNICEF is a UN fund, part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['ICJ','International Court of Justice','World Court']::text[], null, 'The ICJ is the UN''s own court. The ICC is separate');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['IAEA','International Atomic Energy Agency']::text[], null, 'The IAEA is related to the UN system');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WTO','World Trade Organization','World Trade Organisation']::text[], null, 'The WTO is listed as a UN related organization');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['IOM','International Organization for Migration']::text[], null, 'The IOM became a UN related organization in 2016');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['OPCW']::text[], null, 'The OPCW is a UN related organization');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['CTBTO']::text[], null, 'The CTBTO is a UN related organization');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNHCR','UN Refugee Agency']::text[], null, 'UNHCR is part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['FAO','Food and Agriculture Organization']::text[], null, 'The FAO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['ILO','International Labour Organization','International Labor Organization']::text[], null, 'The ILO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['ITU','International Telecommunication Union']::text[], null, 'The ITU is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UPU','Universal Postal Union']::text[], null, 'The UPU is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WIPO']::text[], null, 'WIPO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Security Council','UN Security Council','UNSC']::text[], null, 'The Security Council is a main organ of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['General Assembly','UN General Assembly','UNGA']::text[], null, 'The General Assembly is a main organ of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['ECOSOC','Economic and Social Council']::text[], null, 'ECOSOC is a main organ of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNHRC','Human Rights Council','UN Human Rights Council']::text[], null, 'The Human Rights Council is part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['United Nations','UN']::text[], null, 'The UN itself is not an answer here');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WFP','World Food Programme']::text[], null, 'The WFP is part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNDP']::text[], null, 'UNDP is part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['IMO','International Maritime Organization']::text[], null, 'The IMO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['ICAO']::text[], null, 'ICAO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNHCHR','OHCHR']::text[], null, 'OHCHR is part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['League of Nations']::text[], null, 'The League of Nations closed in 1946');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Warsaw Pact']::text[], null, 'The Warsaw Pact dissolved in 1991');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['USSR','Soviet Union']::text[], null, 'The USSR was a country, and ended in 1991');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Yugoslavia']::text[], null, 'Yugoslavia was a country, not an organisation');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['NAFTA']::text[], null, 'NAFTA was replaced in 2020');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Google','Apple','Microsoft','Amazon','Meta','Facebook','Tesla']::text[], null, 'That is a company, not an international organisation');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Coca-Cola','Coca Cola','McDonalds','Nike']::text[], null, 'That is a company, not an international organisation');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Avengers','SHIELD','S.H.I.E.L.D.']::text[], null, 'That one is fictional');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['USA','United States','China','Russia','France','Germany','UK','United Kingdom','India']::text[], null, 'A country is not an international organisation');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WEOG']::text[], null, 'WEOG is a UN regional group, not a separate organisation');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['UNEP']::text[], null, 'UNEP is part of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['World Meteorological Organization','WMO']::text[], null, 'The WMO is a UN specialized agency');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Secretariat','UN Secretariat']::text[], null, 'The Secretariat is a main organ of the UN');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Model United Nations','MUN']::text[], null, 'Model UN is a simulation of the UN, not an organisation of states');
end $$;
