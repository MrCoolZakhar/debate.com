do $$
declare g uuid; qid uuid;
begin
  select id into g from public.munillion_games where number = 7 and not published;
  if g is null then raise exception 'game 7 missing or already published'; end if;
  delete from public.munillion_questions where game_id = g and position = 3;
  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern) values (g, 3, 'Name a credible source you could cite in a position paper', 'UN and government sites, research bodies, reference works and reliable news', 'list', 'News sources count when Wikipedia''s Reliable sources/Perennial sources list rates them generally reliable; UN, government, intergovernmental, academic, research and reference sources count too.', 'https://en.wikipedia.org/wiki/Wikipedia:Reliable_sources/Perennial_sources', null, null) returning id into qid;
  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values
    (qid, 'United Nations', 10, array['UN','UN website','UN.org','un.org','UN official website']::text[], 'The UN''s official website and documents', null, null),
    (qid, 'BBC', 10, array['BBC News','British Broadcasting Corporation','BBC World Service']::text[], 'UK public broadcaster', 'United Kingdom', null),
    (qid, 'Reuters', 10, array['Thomson Reuters','Reuters News']::text[], 'International news agency', 'United Kingdom', null),
    (qid, 'CIA World Factbook', 30, array['CIA Factbook','World Factbook','The World Factbook','Factbook','CIA']::text[], 'US facts on every country', 'United States', null),
    (qid, 'World Bank', 30, array['World Bank Open Data','World Bank Data','data.worldbank.org','WB']::text[], 'Development bank and data source', null, null),
    (qid, 'The New York Times', 30, array['NYT','NY Times','NYTimes']::text[], 'US daily newspaper', 'United States', null),
    (qid, 'The Guardian', 30, array['The Guardian UK','Guardian News']::text[], 'UK daily newspaper', 'United Kingdom', null),
    (qid, 'Al Jazeera', 30, array['Aljazeera','Al Jazeera English','Al Jazeera News']::text[], 'News channel, Doha', 'Qatar', null),
    (qid, 'JSTOR', 60, array['JSTOR.org']::text[], 'Library of academic journals', 'United States', null),
    (qid, 'Google Scholar', 60, array['Scholar','Google Scholar Search','scholar.google.com']::text[], 'Search engine for academic papers', null, null),
    (qid, 'Council on Foreign Relations', 60, array['CFR','CFR.org']::text[], 'US foreign policy think tank', 'United States', null),
    (qid, 'Pew Research Center', 60, array['Pew Research','Pew','Pew Center']::text[], 'US research and polling centre', 'United States', null),
    (qid, 'Our World in Data', 60, array['OWID','OurWorldInData','ourworldindata.org']::text[], 'Free charts on global issues', 'United Kingdom', null),
    (qid, 'Encyclopaedia Britannica', 60, array['Britannica','Encyclopedia Britannica','Encyclopædia Britannica','Britannica.com']::text[], 'Reference encyclopedia', 'United States', null),
    (qid, 'The Economist', 60, array['The Economist Magazine']::text[], 'Weekly news magazine, London', 'United Kingdom', null),
    (qid, 'SIPRI', 60, array['Stockholm International Peace Research Institute']::text[], 'Arms and conflict research institute', 'Sweden', null),
    (qid, 'Chatham House', 60, array['Royal Institute of International Affairs']::text[], 'Royal Institute of International Affairs', 'United Kingdom', null),
    (qid, 'Brookings Institution', 60, array['Brookings']::text[], 'US think tank, Washington', 'United States', null),
    (qid, 'Foreign Affairs', 60, array['Foreign Affairs Magazine','Foreign Affairs Journal']::text[], 'Journal on world affairs', 'United States', null),
    (qid, 'Nature', 60, array['Nature Journal','Nature.com']::text[], 'Scientific journal', 'United Kingdom', null),
    (qid, 'The Lancet', 60, array['Lancet Journal']::text[], 'Medical journal', 'United Kingdom', null),
    (qid, 'Carnegie Endowment for International Peace', 60, array['Carnegie Endowment','Carnegie','Carnegie Endowment for Peace']::text[], 'US foreign policy think tank', 'United States', null),
    (qid, 'International Crisis Group', 60, array['Crisis Group','ICG']::text[], 'Conflict analysis group, Brussels', 'Belgium', null),
    (qid, 'Human Rights Watch', 60, array['HRW']::text[], 'Human rights group, New York', 'United States', null),
    (qid, 'Amnesty International', 60, array['Amnesty']::text[], 'Human rights group, London', 'United Kingdom', null),
    (qid, 'Freedom House', 60, array['Freedom in the World']::text[], 'Reports on freedom by country', 'United States', null),
    (qid, 'Transparency International', 60, array['Corruption Perceptions Index','TI']::text[], 'Corruption watchdog, Berlin', 'Germany', null),
    (qid, 'Financial Times', 60, array['FT','FT.com']::text[], 'Business newspaper, London', 'United Kingdom', null),
    (qid, 'Associated Press', 60, array['AP','AP News']::text[], 'US news agency', 'United States', null),
    (qid, 'Agence France-Presse', 60, array['AFP']::text[], 'News agency, Paris', 'France', null),
    (qid, 'World Health Organization', 60, array['WHO','who.int']::text[], 'UN health agency', null, null),
    (qid, 'International Monetary Fund', 60, array['IMF','The IMF']::text[], 'Global financial institution', null, null),
    (qid, 'The Washington Post', 60, array['WaPo','The Post']::text[], 'US daily newspaper', 'United States', null),
    (qid, 'NPR', 60, array['National Public Radio']::text[], 'US public radio', 'United States', null),
    (qid, 'Bloomberg', 60, array['Bloomberg News','Bloomberg L.P.','Bloomberg Businessweek']::text[], 'Business news, New York', 'United States', null),
    (qid, 'The Wall Street Journal', 60, array['WSJ','The WSJ']::text[], 'US business newspaper (news pages)', 'United States', null),
    (qid, 'Foreign Policy', 60, array['Foreign Policy Magazine','FP']::text[], 'Magazine on world affairs', 'United States', null),
    (qid, 'RAND Corporation', 60, array['RAND','Rand']::text[], 'US research organisation', 'United States', null),
    (qid, 'Uppsala Conflict Data Program', 60, array['UCDP']::text[], 'Data on armed conflicts', 'Sweden', null),
    (qid, 'UN News', 60, array['UN News Centre','news.un.org','UN News Service']::text[], 'The UN''s news service', null, null),
    (qid, 'UN Digital Library', 100, array['United Nations Digital Library','digitallibrary.un.org','UNDL','UN Library','Dag Hammarskjold Library','United Nations Library']::text[], 'The UN''s online library of documents', null, null),
    (qid, 'UNdata', 85, array['UN Data','data.un.org']::text[], 'UN statistics database', null, null),
    (qid, 'UN Treaty Collection', 85, array['UNTC','United Nations Treaty Collection','UN Treaty Series','treaties.un.org']::text[], 'UN database of treaties', null, null),
    (qid, 'Security Council Report', 85, array['SCR','securitycouncilreport.org']::text[], 'Independent group tracking the Council', 'United States', null),
    (qid, 'UNICEF', 85, array['United Nations Children''s Fund','unicef.org']::text[], 'UN children''s agency', null, null),
    (qid, 'UNHCR', 85, array['UN Refugee Agency','United Nations High Commissioner for Refugees']::text[], 'UN refugee agency', null, null),
    (qid, 'UNDP', 85, array['United Nations Development Programme','Human Development Report','UN Development Programme']::text[], 'UN development programme', null, null),
    (qid, 'UNEP', 85, array['UN Environment Programme','United Nations Environment Programme','UN Environment']::text[], 'UN environment programme', null, null),
    (qid, 'International Labour Organization', 85, array['ILO','International Labor Organization']::text[], 'UN labour agency', null, null),
    (qid, 'Food and Agriculture Organization', 85, array['FAO','UN FAO','FAOSTAT']::text[], 'UN food agency', null, null),
    (qid, 'UNESCO', 85, array['United Nations Educational, Scientific and Cultural Organization']::text[], 'UN education and culture agency', null, null),
    (qid, 'UNODC', 85, array['UN Office on Drugs and Crime','United Nations Office on Drugs and Crime']::text[], 'UN drugs and crime office', null, null),
    (qid, 'OHCHR', 85, array['UN Human Rights Office','Office of the High Commissioner for Human Rights','UN Human Rights']::text[], 'UN human rights office', null, null),
    (qid, 'IPCC', 85, array['Intergovernmental Panel on Climate Change','IPCC Report']::text[], 'UN climate science panel', null, null),
    (qid, 'UNCTAD', 85, array['UN Trade and Development','United Nations Conference on Trade and Development']::text[], 'UN trade and development body', null, null),
    (qid, 'World Trade Organization', 85, array['WTO','wto.org']::text[], 'Global trade body', null, null),
    (qid, 'OECD', 85, array['Organisation for Economic Co-operation and Development','Organization for Economic Cooperation and Development','OECD Data']::text[], 'Economic research and data, Paris', null, null),
    (qid, 'UN Women', 85, array['UN Women Website','United Nations Entity for Gender Equality']::text[], 'UN gender equality agency', null, null),
    (qid, 'UNFPA', 85, array['United Nations Population Fund','UN Population Fund']::text[], 'UN population agency', null, null),
    (qid, 'World Food Programme', 85, array['WFP','UN World Food Programme']::text[], 'UN food aid agency', null, null),
    (qid, 'International Atomic Energy Agency', 85, array['IAEA']::text[], 'UN nuclear watchdog', null, null),
    (qid, 'International Organization for Migration', 85, array['IOM','International Organisation for Migration']::text[], 'UN migration agency', null, null),
    (qid, 'UN-Habitat', 85, '{}'::text[], 'UN cities and housing programme', null, null),
    (qid, 'UNAIDS', 85, '{}'::text[], 'UN HIV and AIDS programme', null, null),
    (qid, 'International Court of Justice', 85, array['ICJ','World Court']::text[], 'UN principal court, The Hague', null, null),
    (qid, 'International Criminal Court', 85, array['ICC']::text[], 'Court for war crimes, The Hague', null, null),
    (qid, 'UN Department of Economic and Social Affairs', 85, array['UN DESA','DESA','UNDESA']::text[], 'UN economic and social data', null, null),
    (qid, 'World Meteorological Organization', 85, array['WMO']::text[], 'UN weather and climate agency', null, null),
    (qid, 'International Telecommunication Union', 85, array['ITU']::text[], 'UN telecom agency', null, null),
    (qid, 'International Maritime Organization', 85, array['IMO']::text[], 'UN shipping agency', null, null),
    (qid, 'UN Statistics Division', 85, array['UNSD','UN Statistics']::text[], 'UN statistics office', null, null),
    (qid, 'Inter Press Service', 85, array['IPS','IPS News','IPS News Agency']::text[], 'News agency covering the UN', 'Italy', null),
    (qid, 'US State Department', 85, array['State Department','Department of State','US Department of State','State.gov','US State Dept']::text[], 'US foreign ministry', 'United States', null),
    (qid, 'UK Foreign Office', 85, array['FCDO','Foreign Office','Foreign Commonwealth and Development Office','Foreign, Commonwealth and Development Office','Foreign and Commonwealth Office','FCO']::text[], 'UK foreign ministry (FCDO)', 'United Kingdom', null),
    (qid, 'Government website', 85, array['Gov website','.gov','Official government website','Government sites','Government','Ministry website','Government report','Ministry of Foreign Affairs','Official government source']::text[], 'A ministry or official .gov site', null, null),
    (qid, 'European Union', 85, array['EU','EU website','europa.eu','European Commission','EU Commission','European Parliament']::text[], 'Official EU sources', 'European Union', null),
    (qid, 'Eurostat', 85, array['Eurostat Database']::text[], 'Statistics office of the EU', 'European Union', null),
    (qid, 'African Union', 85, array['AU','au.int']::text[], 'Africa''s continental body', null, null),
    (qid, 'NATO', 85, array['North Atlantic Treaty Organization','nato.int']::text[], 'North Atlantic alliance, Brussels', null, null),
    (qid, 'OSCE', 85, array['Organization for Security and Co-operation in Europe']::text[], 'Security body for Europe and beyond', null, null),
    (qid, 'ASEAN', 85, array['Association of Southeast Asian Nations']::text[], 'Southeast Asian regional body', null, null),
    (qid, 'Organization of American States', 85, array['OAS']::text[], 'Americas regional body', null, null),
    (qid, 'Arab League', 85, array['League of Arab States']::text[], 'Arab states'' regional body', null, null),
    (qid, 'Council of Europe', 85, array['CoE']::text[], 'European human rights body, Strasbourg', 'France', null),
    (qid, 'International Committee of the Red Cross', 85, array['ICRC','Red Cross','The Red Cross']::text[], 'Humanitarian body, Geneva', 'Switzerland', null),
    (qid, 'Congressional Research Service', 85, array['CRS']::text[], 'US Congress''s research arm', 'United States', null),
    (qid, 'Government Accountability Office', 85, array['GAO']::text[], 'US government watchdog', 'United States', null),
    (qid, 'US Census Bureau', 85, array['Census Bureau','Census.gov','United States Census Bureau']::text[], 'US official statistics', 'United States', null),
    (qid, 'Library of Congress', 85, array['LOC','loc.gov']::text[], 'US national library', 'United States', null),
    (qid, 'Office for National Statistics', 85, array['ONS','UK ONS']::text[], 'UK official statistics', 'United Kingdom', null),
    (qid, 'UK Parliament', 85, array['parliament.uk','House of Commons Library','UK Parliament website']::text[], 'Reports and Hansard-style records', 'United Kingdom', null),
    (qid, 'UK Government', 85, array['gov.uk','GOV.UK','UK Gov']::text[], 'gov.uk official site', 'United Kingdom', null),
    (qid, 'White House', 85, array['whitehouse.gov']::text[], 'US presidential website', 'United States', null),
    (qid, 'European Central Bank', 85, array['ECB']::text[], 'Euro area central bank, Frankfurt', 'European Union', null),
    (qid, 'Bank for International Settlements', 85, array['BIS']::text[], 'Central banks'' bank, Basel', 'Switzerland', null),
    (qid, 'International Energy Agency', 85, array['IEA']::text[], 'Energy data and analysis, Paris', 'France', null),
    (qid, 'World Economic Forum', 85, array['WEF','Davos','WEF Global Risks Report']::text[], 'Reports on global risks, Geneva', 'Switzerland', null),
    (qid, 'Center for Strategic and International Studies', 85, array['CSIS']::text[], 'US think tank, Washington', 'United States', null),
    (qid, 'International Institute for Strategic Studies', 85, array['IISS','The Military Balance']::text[], 'Security think tank, London', 'United Kingdom', null),
    (qid, 'European Council on Foreign Relations', 85, array['ECFR']::text[], 'Pan-European think tank', null, null),
    (qid, 'ACLED', 85, array['Armed Conflict Location and Event Data','Armed Conflict Location & Event Data Project']::text[], 'Conflict event data', 'United States', null),
    (qid, 'Gapminder', 85, array['Gapminder Foundation','gapminder.org']::text[], 'Data on global development', 'Sweden', null),
    (qid, 'Oxfam', 85, array['Oxfam International']::text[], 'Poverty and inequality charity', 'United Kingdom', null),
    (qid, 'Wilson Center', 85, array['Woodrow Wilson Center','Woodrow Wilson International Center for Scholars']::text[], 'US policy forum, Washington', 'United States', null),
    (qid, 'Atlantic Council', 85, '{}'::text[], 'US think tank, Washington', 'United States', null),
    (qid, 'Institute for the Study of War', 85, array['ISW']::text[], 'US military research institute', 'United States', null),
    (qid, 'Stimson Center', 85, array['Henry L. Stimson Center']::text[], 'US peace and security think tank', 'United States', null),
    (qid, 'Peterson Institute for International Economics', 85, array['PIIE','Peterson Institute']::text[], 'US economics think tank', 'United States', null),
    (qid, 'Lowy Institute', 85, array['Lowy']::text[], 'Australian think tank, Sydney', 'Australia', null),
    (qid, 'Observer Research Foundation', 85, array['ORF']::text[], 'Indian think tank, New Delhi', 'India', null),
    (qid, 'Global Witness', 85, '{}'::text[], 'Campaigners on resources and corruption', 'United Kingdom', null),
    (qid, 'Reporters Without Borders', 85, array['RSF','Reporters sans frontieres','World Press Freedom Index']::text[], 'Press freedom group, Paris', 'France', null),
    (qid, 'Institute for Economics and Peace', 85, array['IEP','Global Peace Index']::text[], 'Publishes the Global Peace Index', 'Australia', null),
    (qid, 'Gallup', 85, array['Gallup Poll','Gallup World Poll']::text[], 'US polling and analytics firm', 'United States', null),
    (qid, 'Bellingcat', 85, array['Bellingcat Investigation']::text[], 'Open-source investigations', 'Netherlands', null),
    (qid, 'PolitiFact', 85, '{}'::text[], 'US fact-checking site', 'United States', null),
    (qid, 'Snopes', 85, '{}'::text[], 'US fact-checking site', 'United States', null),
    (qid, 'The Conversation', 85, '{}'::text[], 'Articles written by academics', 'Australia', null),
    (qid, 'Scientific American', 85, '{}'::text[], 'US science magazine', 'United States', null),
    (qid, 'National Geographic', 85, array['Nat Geo','NatGeo']::text[], 'US science and geography magazine', 'United States', null),
    (qid, 'JAMA', 85, array['Journal of the American Medical Association']::text[], 'US medical journal', 'United States', null),
    (qid, 'Stockholm Resilience Centre', 85, '{}'::text[], 'Sustainability research centre', 'Sweden', null),
    (qid, 'Academic journal', 85, array['Academic journals','Peer reviewed journal','Peer reviewed journals','Scholarly articles','Scholarly journal','Journal article','Journal articles','Peer reviewed article','Peer reviewed articles','Academic paper','Academic papers','Research paper','Research papers','Academic articles','Academic sources']::text[], 'Peer-reviewed research papers', null, null),
    (qid, 'University website', 85, array['University websites','University','University research','.edu','Harvard','Oxford','Stanford','MIT','Cambridge','Yale']::text[], 'A university''s own research pages', null, null),
    (qid, 'Science', 85, array['Science Magazine','Science Journal','Science.org']::text[], 'Journal of the AAAS', 'United States', null),
    (qid, 'Oxford Reference', 85, array['Oxford Reference Online','Oxford University Press','Oxford Academic']::text[], 'Oxford University Press reference', 'United Kingdom', null),
    (qid, 'PubMed', 85, array['PubMed Central','NCBI']::text[], 'US database of medical papers', 'United States', null),
    (qid, 'SSRN', 85, array['Social Science Research Network']::text[], 'Preprint server for social sciences', 'United States', null),
    (qid, 'Stanford Encyclopedia of Philosophy', 85, array['SEP','Stanford Encyclopaedia of Philosophy']::text[], 'Reference work by Stanford', 'United States', null),
    (qid, 'Cambridge University Press', 85, array['CUP','Cambridge Core']::text[], 'Academic publisher', 'United Kingdom', null),
    (qid, 'Project MUSE', 85, array['MUSE']::text[], 'Library of humanities journals', 'United States', null),
    (qid, 'Springer', 85, array['SpringerLink','Springer Nature']::text[], 'Academic publisher', 'Germany', null),
    (qid, 'Taylor & Francis', 85, array['Taylor and Francis','Taylor & Francis Online','Routledge']::text[], 'Academic publisher', 'United Kingdom', null),
    (qid, 'Wiley Online Library', 85, array['Wiley']::text[], 'Academic publisher', 'United States', null),
    (qid, 'CNN', 85, array['Cable News Network','CNN International','CNN News']::text[], 'US news channel, Atlanta', 'United States', null),
    (qid, 'NBC News', 85, array['NBC']::text[], 'US TV news network', 'United States', null),
    (qid, 'ABC News', 85, array['ABC','American Broadcasting Company','ABC News US']::text[], 'US TV news network', 'United States', null),
    (qid, 'PBS', 85, array['PBS NewsHour','Public Broadcasting Service','PBS News']::text[], 'US public TV network', 'United States', null),
    (qid, 'Deutsche Welle', 85, array['DW','DW News']::text[], 'German international broadcaster', 'Germany', null),
    (qid, 'The Times', 85, array['Times of London','The London Times','The Times UK']::text[], 'UK daily newspaper, London', 'United Kingdom', null),
    (qid, 'The Independent', 85, array['The Independent UK']::text[], 'UK online news outlet', 'United Kingdom', null),
    (qid, 'The Daily Telegraph', 85, array['The Telegraph','Telegraph']::text[], 'UK daily newspaper', 'United Kingdom', null),
    (qid, 'Sky News', 85, array['Sky News UK']::text[], 'UK news channel (not Sky News Australia)', 'United Kingdom', null),
    (qid, 'The Atlantic', 85, array['The Atlantic Monthly']::text[], 'US magazine', 'United States', null),
    (qid, 'Politico', 85, array['Politico News','Politico Europe']::text[], 'Political news site, Virginia', 'United States', null),
    (qid, 'Axios', 85, '{}'::text[], 'US news site, Virginia', 'United States', null),
    (qid, 'The Hindu', 85, '{}'::text[], 'Indian English daily, Chennai', 'India', null),
    (qid, 'The Indian Express', 85, '{}'::text[], 'Indian English daily', 'India', null),
    (qid, 'ProPublica', 85, array['Pro Publica']::text[], 'US investigative newsroom', 'United States', null),
    (qid, 'Time', 85, array['Time Magazine','Time magazine']::text[], 'US news magazine', 'United States', null),
    (qid, 'USA Today', 85, '{}'::text[], 'US national daily newspaper', 'United States', null),
    (qid, 'Los Angeles Times', 85, array['LA Times','L.A. Times','LAT']::text[], 'US daily newspaper, California', 'United States', null),
    (qid, 'The Hill', 85, '{}'::text[], 'US political news outlet', 'United States', null),
    (qid, 'Vox', 85, array['Vox Media']::text[], 'US explanatory news site', 'United States', null),
    (qid, 'The Intercept', 85, '{}'::text[], 'US investigative news site', 'United States', null),
    (qid, 'Mother Jones', 85, '{}'::text[], 'US investigative magazine', 'United States', null),
    (qid, 'The Nation', 85, '{}'::text[], 'US weekly magazine', 'United States', null),
    (qid, 'The New Republic', 85, '{}'::text[], 'US political magazine', 'United States', null),
    (qid, 'The New Yorker', 85, '{}'::text[], 'US magazine, New York', 'United States', null),
    (qid, 'The Christian Science Monitor', 85, array['CSM']::text[], 'US news outlet, Boston', 'United States', null),
    (qid, 'Voice of America', 85, array['VOA']::text[], 'US government international broadcaster', 'United States', null),
    (qid, 'Radio Free Asia', 85, array['RFA']::text[], 'US-funded broadcaster to Asia', 'United States', null),
    (qid, 'MS NOW', 85, array['MSNBC','MSNBC News']::text[], 'US cable news channel (formerly MSNBC)', 'United States', null),
    (qid, 'NewsNation', 85, '{}'::text[], 'US cable news channel', 'United States', null),
    (qid, 'Yahoo News', 85, '{}'::text[], 'US news portal', 'United States', null),
    (qid, 'New York Daily News', 85, array['NY Daily News','Daily News']::text[], 'US daily newspaper, New York', 'United States', null),
    (qid, 'The Straits Times', 85, '{}'::text[], 'Singapore English daily', 'Singapore', null),
    (qid, 'Channel NewsAsia', 85, array['CNA','Channel News Asia']::text[], 'Singapore news channel', 'Singapore', null),
    (qid, 'South China Morning Post', 85, array['SCMP']::text[], 'English daily, Hong Kong', 'Hong Kong', null),
    (qid, 'Der Spiegel', 85, array['Spiegel','Spiegel Online']::text[], 'News magazine, Hamburg', 'Germany', null),
    (qid, 'Le Monde diplomatique', 85, array['Monde Diplomatique']::text[], 'Monthly paper on world affairs', 'France', null),
    (qid, 'Haaretz', 85, array['Ha''aretz','Haaretz Daily']::text[], 'Israeli daily newspaper', 'Israel', null),
    (qid, 'The Times of Israel', 85, '{}'::text[], 'Israeli online news outlet', 'Israel', null),
    (qid, 'The Jerusalem Post', 85, '{}'::text[], 'Israeli English daily', 'Israel', null),
    (qid, 'The Sydney Morning Herald', 85, array['SMH']::text[], 'Australian daily, Sydney', 'Australia', null),
    (qid, 'The Age', 85, '{}'::text[], 'Australian daily, Melbourne', 'Australia', null),
    (qid, 'The Australian', 85, '{}'::text[], 'Australian national daily', 'Australia', null),
    (qid, 'New Zealand Herald', 85, array['NZ Herald']::text[], 'NZ daily newspaper, Auckland', 'New Zealand', null),
    (qid, 'The Globe and Mail', 85, array['Globe & Mail']::text[], 'Canadian national daily', 'Canada', null),
    (qid, 'National Post', 85, '{}'::text[], 'Canadian daily newspaper', 'Canada', null),
    (qid, 'Gazeta Wyborcza', 85, array['Wyborcza']::text[], 'Polish daily newspaper', 'Poland', null),
    (qid, 'Kommersant', 85, array['Kommersant Daily']::text[], 'Russian business daily', 'Russia', null),
    (qid, 'Meduza', 85, '{}'::text[], 'Russian-language news site, Riga', 'Latvia', null),
    (qid, 'Rappler', 85, '{}'::text[], 'Philippine news site', 'Philippines', null),
    (qid, 'The Diplomat', 85, '{}'::text[], 'Asia-Pacific news magazine', null, null),
    (qid, 'Sixth Tone', 85, '{}'::text[], 'English news site, Shanghai', 'China', null),
    (qid, 'Mail & Guardian', 85, array['Mail and Guardian','M&G']::text[], 'South African weekly', 'South Africa', null),
    (qid, 'Le Monde', 85, array['LeMonde']::text[], 'France''s newspaper of record', 'France', null);
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Wikipedia','Wiki','Wikipedia.org','en.wikipedia.org']::text[], null, 'Wikipedia is a great starting point, but chairs want the sources it cites');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['ChatGPT','Chat GPT','GPT','GPT-4','GPT-5','OpenAI']::text[], null, 'ChatGPT is not a source. Cite what it found');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['AI','An AI','Artificial intelligence','AI chatbot','A chatbot','Chatbot']::text[], null, 'An AI chatbot is not a source. Cite what it found');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Gemini','Google Gemini','Bard']::text[], null, 'Gemini is an AI chatbot, not a source. Cite what it found');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Claude','Claude AI','Anthropic']::text[], null, 'An AI chatbot is not a source. Cite what it found');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Perplexity','Copilot','Grok','DeepSeek','Meta AI']::text[], null, 'An AI tool is not a source. Cite what it found');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Google','Google Search','Googling','Bing','DuckDuckGo']::text[], null, 'Google is a search engine, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['The internet','Internet','Online','A website','Websites','Web','Any website']::text[], null, 'The internet is where sources live. Name the source itself');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['YouTube','You Tube','A YouTube video']::text[], null, 'YouTube is a video platform, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['TikTok','Tik Tok']::text[], null, 'TikTok is a social media app, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Instagram','Insta']::text[], null, 'Instagram is a social media app, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Twitter','X','X (Twitter)','X.com','Tweets']::text[], null, 'X is a social media platform, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Facebook','Meta']::text[], null, 'Facebook is a social network, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Reddit']::text[], null, 'Reddit is a forum, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Quora']::text[], null, 'Quora is a Q&A site, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Snapchat','Pinterest','Telegram','WhatsApp','Tumblr','LinkedIn','Discord']::text[], null, 'That is a social app, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Blog','A blog','Blogs','Blogspot','WordPress']::text[], null, 'A blog is one person''s view. Chairs want sources with editors');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Medium','Substack']::text[], null, 'Medium and Substack are publishing platforms, not sources');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Daily Mail','The Daily Mail','Mail Online','MailOnline']::text[], null, 'Wikipedia''s editors deprecated the Daily Mail as unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['The Sun','The Sun UK']::text[], null, 'Wikipedia''s editors deprecated The Sun as generally unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['RT','Russia Today','RT News']::text[], null, 'Wikipedia''s editors deprecated RT as an unreliable source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Sputnik','Sputnik News']::text[], null, 'Wikipedia''s editors deprecated Sputnik as an unreliable source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Breitbart','Breitbart News']::text[], null, 'Wikipedia''s editors deprecated Breitbart as unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Infowars','InfoWars','Info Wars']::text[], null, 'Wikipedia''s editors deprecated Infowars for publishing false stories');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Newsmax','OAN','One America News','The Epoch Times','Epoch Times','The Gateway Pundit','Gateway Pundit','Zero Hedge']::text[], null, 'Wikipedia''s editors deprecated that outlet as unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Global Times','CGTN','Press TV','PressTV','teleSUR','Telesur','Daily Star']::text[], null, 'Wikipedia''s editors deprecated that outlet as unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['New York Post','NY Post','NYPost','Daily Express','The Express','TASS','Bild','GB News']::text[], null, 'Wikipedia''s editors rate that outlet as generally unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['The Onion','Onion','Babylon Bee','The Babylon Bee']::text[], null, 'The Onion is satire, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['The Daily Show','Daily Show','SNL']::text[], null, 'A comedy show is not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Fox News','Fox','Fox News Channel','FNC']::text[], null, 'Wikipedia''s editors found no consensus on Fox News and rate its politics and science coverage generally unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Investopedia']::text[], null, 'Wikipedia''s editors advise against citing Investopedia');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Statista']::text[], null, 'Statista collects other sources'' numbers, so cite its original source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['SparkNotes','Spark Notes','CliffsNotes','Cliff Notes','Shmoop']::text[], null, 'A study guide is not a research source. Find the original');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Brainly','Course Hero','CourseHero','Quizlet','Chegg','Study.com']::text[], null, 'That is a homework help site, not a research source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['My teacher','Teacher','My professor','My lecturer','Teachers']::text[], null, 'Your teacher can point you to sources, but is not one to cite');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['My notes','Notes','Class notes','Lecture notes','My own notes']::text[], null, 'Your notes are not a source. Cite what they came from');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Best Delegate','BestDelegate','Best Delegate.com']::text[], null, 'Best Delegate is a MUN training site: great for learning, but cite the sources behind it');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['WikiLeaks','Wikileaks']::text[], null, 'Wikipedia''s editors rate WikiLeaks as generally unreliable');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Urban Dictionary','Wikihow','WikiHow','Answers.com','Ask.com']::text[], null, 'That is a crowd-written site, not a source');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['News','The news','Newspaper','Newspapers','The media','Media','Press']::text[], null, 'Name the outlet, like Reuters or the BBC');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Books','A book','My textbook','Textbook']::text[], null, 'Which one? Name the author or publisher so a chair can check it');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Google News','Apple News','Flipboard','Yahoo']::text[], null, 'That is an aggregator, not the source itself');
  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, array['Netflix','Spotify','Podcast','A podcast','Podcasts']::text[], null, 'Entertainment is not a source for a position paper');
end $$;
