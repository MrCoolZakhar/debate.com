import json,re,unicodedata,collections
exec(open('load.py').read())
def key(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    s=re.sub(r'[^a-z0-9]+',' ',s).strip(); return re.sub(r'^the ','',s)
# id: (display, tier, note, aliases, country override)
C={
'252':('Taj Mahal',10,None,['Taj'],None),
'438':('The Great Wall',10,None,['Great Wall of China','Great Wall','Wall of China'],None),
'86':('Pyramids of Giza',10,'Listed as Memphis and its Necropolis',['Pyramids','Giza Pyramids','Giza','Great Pyramid','Great Pyramid of Giza','Egyptian Pyramids','Pyramids of Egypt','Sphinx','Great Sphinx','Great Sphinx of Giza','Saqqara','Memphis and its Necropolis','Pyramid Fields from Giza to Dahshur'],None),
'274':('Machu Picchu',30,None,['Historic Sanctuary of Machu Picchu','Machu Pichu'],None),
'91':('Historic Centre of Rome',30,'Includes the Colosseum and the Pantheon',['Colosseum','Coliseum','Roman Colosseum','Colosseo','Roman Forum','Pantheon','Rome','Trevi Fountain'],None),
'600':('Paris, Banks of the Seine',30,'Includes the Eiffel Tower and Notre-Dame',['Eiffel Tower','Tour Eiffel','Louvre','Notre-Dame','Notre Dame','Notre-Dame de Paris','Notre Dame Cathedral','Paris','Banks of the Seine','Seine'],None),
'307':('Statue of Liberty',30,None,['Lady Liberty','Liberty Island'],None),
'326':('Petra',30,None,['Petra Jordan'],None),
'373':('Stonehenge',60,'Listed with Avebury',['Stonehenge Avebury and Associated Sites','Avebury'],None),
'668':('Angkor',60,None,['Angkor Wat','Angkor Thom'],None),
'483':('Chichen Itza',60,None,['Chichén Itzá','Chichen-Itza'],None),
'154':('Great Barrier Reef',60,None,[],None),
'75':('Grand Canyon National Park',60,None,['Grand Canyon'],None),
'404':('Acropolis, Athens',60,None,['Acropolis','Acropolis of Athens','Parthenon'],'Greece'),
'1':('Galápagos Islands',60,'The first site ever listed, in 1978',['Galapagos','Galápagos'],None),
'394':('Venice and its Lagoon',60,None,['Venice','Venezia'],None),
'314':('Alhambra, Granada',60,None,['Alhambra','Generalife','Albaicin','Albayzín'],None),
'83':('Palace and Park of Versailles',60,None,['Versailles','Palace of Versailles'],None),
'545':('Kremlin and Red Square, Moscow',60,None,['Kremlin','Moscow Kremlin','Red Square',"Saint Basil's Cathedral","St Basil's Cathedral"],None),
'439':('Forbidden City',60,'Imperial Palaces of the Ming and Qing Dynasties',['Imperial Palaces of the Ming and Qing Dynasties','Imperial Palace Beijing'],None),
'1418':('Mount Fuji',60,'Listed as Fujisan',['Fuji','Fujisan','Mt Fuji','Fuji-san'],None),
'28':('Yellowstone National Park',60,'The first national park, 1872',['Yellowstone'],None),
'156':('Serengeti National Park',60,None,['Serengeti'],None),
'509':('Victoria Falls',60,'Mosi-oa-Tunya, shared by Zambia and Zimbabwe',['Mosi-oa-Tunya'],None),
'715':('Rapa Nui (Easter Island)',60,None,['Easter Island','Rapa Nui','Moai','Rapa Nui National Park'],None),
'356':('Historic Areas of Istanbul',60,'Includes Hagia Sophia and the Blue Mosque',['Hagia Sophia','Ayasofya','Blue Mosque','Sultan Ahmed Mosque','Topkapi Palace','Istanbul'],'Türkiye'),
'395':('Piazza del Duomo, Pisa',60,'Includes the Leaning Tower',['Leaning Tower of Pisa','Tower of Pisa','Pisa','Leaning Tower'],None),
'403':('Kilimanjaro National Park',60,None,['Kilimanjaro','Mount Kilimanjaro'],None),
'166':('Sydney Opera House',60,'Listed in 2007',['Opera House'],None),
'320':('Works of Antoni Gaudí',60,'Includes the Sagrada Família',['Sagrada Familia','Sagrada Família','Park Guell','Park Güell','Casa Batllo','Casa Batlló','Casa Mila','La Pedrera','Gaudi'],None),
'1100':('Rio de Janeiro: Carioca Landscapes',60,'Includes Christ the Redeemer',['Christ the Redeemer','Cristo Redentor','Sugarloaf Mountain','Copacabana','Rio de Janeiro','Tijuca Forest'],None),
'426':('Palace of Westminster and Westminster Abbey',60,'Big Ben is part of the palace',['Big Ben','Westminster Abbey','Houses of Parliament','Palace of Westminster','Westminster','Elizabeth Tower'],None),
'286':('Vatican City',60,'The whole country is listed',['Vatican',"St Peter's Basilica","Saint Peter's Basilica",'Sistine Chapel'],'Holy See'),
'592':('Borobudur',60,None,['Borobudur Temple','Borobudur Temple Compounds'],None),
'672':('Ha Long Bay',60,None,['Halong Bay','Halong','Ha Long'],None),
'303':('Iguazú National Park',60,'The Argentine side of the falls',['Iguazu Falls','Iguazu','Iguazú Falls'],None),
'355':('Iguaçu National Park',85,'The Brazilian side of the falls',['Iguacu','Iguaçu Falls'],None),
'80':('Mont-Saint-Michel and its Bay',60,None,['Mont Saint Michel','Mont-Saint-Michel'],None),
'488':('Tower of London',60,None,[],None),
'120':('Sagarmatha National Park',60,'Home of Mount Everest',['Mount Everest','Everest','Sagarmatha'],None),
'441':('Terracotta Army',60,'Mausoleum of the First Qin Emperor',['Terracotta Warriors','Mausoleum of the First Qin Emperor','Terracotta Soldiers'],None),
'148':('Old City of Jerusalem and its Walls',60,'Listed without a state party',['Jerusalem','Old City of Jerusalem','Western Wall','Wailing Wall','Dome of the Rock','Church of the Holy Sepulchre','Al-Aqsa Mosque'],'__none__'),
'87':('Ancient Thebes with its Necropolis',60,'Luxor, Karnak and the Valley of the Kings',['Valley of the Kings','Luxor','Karnak','Luxor Temple','Thebes','Karnak Temple'],None),
'88':('Nubian Monuments from Abu Simbel to Philae',60,None,['Abu Simbel','Philae','Abu Simbel Temples'],None),
'31':('Auschwitz-Birkenau',60,'German Nazi concentration and extermination camp',['Auschwitz','Birkenau'],None),
'775':('Hiroshima Peace Memorial',60,'The Genbaku Dome',['Genbaku Dome','Atomic Bomb Dome','A-Bomb Dome','Hiroshima'],None),
'616':('Historic Centre of Prague',60,None,['Prague','Charles Bridge','Prague Castle','Prague Old Town'],'Czechia'),
'447':('Uluṟu-Kata Tjuṯa National Park',60,None,['Uluru','Ayers Rock','Kata Tjuta'],None),
'829':('Pompeii and Herculaneum',60,None,['Pompeii','Pompei','Herculaneum'],None),
'174':('Historic Centre of Florence',60,None,['Florence','Firenze'],None),
'707':('Potala Palace, Lhasa',60,None,['Potala Palace','Potala','Lhasa'],None),
'357':('Göreme and Cappadocia',60,None,['Cappadocia','Goreme','Göreme'],None),
'1726':('Palaces of King Ludwig II of Bavaria',60,'Includes Neuschwanstein, listed in 2025',['Neuschwanstein','Neuschwanstein Castle','Linderhof'],None),
'414':('Teotihuacan',60,None,['Teotihuacán'],None),
'700':('Nazca Lines',60,None,['Nasca Lines','Nazca'],None),
'95':('Old City of Dubrovnik',60,None,['Dubrovnik'],None),
'1187':('Struve Geodetic Arc',100,'Survey points across 10 countries, from Norway to the Black Sea',['Struve Arc'],None),
'540':('Historic Centre of Saint Petersburg',85,None,['Saint Petersburg','St Petersburg','Hermitage','Winter Palace'],'Russia'),
'263':('Jerónimos Monastery and Tower of Belém',85,None,['Belem Tower','Torre de Belem','Jeronimos Monastery'],'Portugal'),
'933':('Loire Valley',85,None,['Loire','Chambord','Château de Chambord'],None),
'1237':('The Dolomites',85,None,['Dolomites'],'Italy'),
'1349':('Amsterdam Canal Ring',85,None,['Amsterdam','Amsterdam canals','Grachtengordel'],None),
'304':('Canadian Rocky Mountain Parks',85,None,['Banff','Banff National Park','Jasper','Canadian Rockies'],None),
'551':('Te Wahipounamu',85,'Includes Fiordland and Milford Sound',['Fiordland','Milford Sound'],None),
'93':('The Last Supper, Santa Maria delle Grazie',85,None,['Last Supper','Santa Maria delle Grazie'],None),
'701':('Canaima National Park',85,'Home of Angel Falls',['Angel Falls'],None),
'1007':('Cape Floral Region',85,None,['Table Mountain','Cape Floral Kingdom'],None),
'998':('Central Amazon Conservation Complex',85,None,['Amazon rainforest','Amazon'],None),
'1194':('Cultural Landscape of Bali',85,'The subak rice terraces',['Bali','Bali rice terraces','Subak'],None),
'996':('Historic Centre of Brugge',85,None,['Bruges','Brugge'],None),
'129':('Copán',85,None,['Copan'],None),
'331':('Medina of Marrakesh',85,None,['Marrakesh','Marrakech'],None),
'532':('Palaces and Parks of Potsdam and Berlin',85,'Includes Sanssouci',['Sanssouci'],None),
'15':('Aksum',85,None,['Axum'],None),
}
DELISTED={'1156','1150','654'}
gen=collections.Counter()
for b,s in sites.items():
    for x in [s['name']]+s['alts']+s['others']: gen[key(x)]+=1
answers=[]; used=set()
GENERIC=re.compile(r'^(old town|old city|historic centre|historic center|cathedral|castle|church|monastery|palace|fortress|national park|mosque|temple|town hall|city walls|walls|bridge|museum|abbey)$')
for b,s in sorted(sites.items(),key=lambda kv:int(kv[0])):
    if b in DELISTED: continue
    name=re.sub(r'\s*(UNESCO )?World Heritage Sites?$','',s['name']).strip()
    name=name[0].upper()+name[1:]
    tier,note,extra,cty=85,None,[],s['country']
    if b in C:
        name,tier,note,extra,co=C[b]
        if co=='__none__': cty=None
        elif co: cty=co
    al=[]
    for x in extra+[s['name']]+s['alts']+s['others']:
        k=key(x)
        if not k or len(k)<4 or GENERIC.match(k) or k==key(name): continue
        if gen[k]>1 and x not in extra: continue
        if x not in al: al.append(x)
    if b not in C:
        al=sorted([x for x in al if len(x)<=30],key=len)[:2]
    else:
        al=[x for x in al if x in extra]+sorted([x for x in al if x not in extra and len(x)<=40],key=len)[:3]
    answers.append(dict(answer=name,tier=tier,aliases=al,country=cty,note=note))
# dedupe answer names
seen=collections.Counter(key(a['answer']) for a in answers)
for a in answers:
    if seen[key(a['answer'])]>1 and a['country']: a['answer']=f"{a['answer']} ({a['country']})"
W=[
 (['Dresden Elbe Valley','Dresden'],'The Dresden Elbe Valley was removed from the list in 2009'),
 (['Liverpool','Liverpool Maritime Mercantile City'],'Liverpool was removed from the list in 2021'),
 (['Arabian Oryx Sanctuary'],'The Arabian Oryx Sanctuary was removed from the list in 2007, the first site ever removed'),
 (['Golden Temple','Harmandir Sahib'],'The Golden Temple is not on the World Heritage List'),
 (['Mount Rushmore','Alcatraz','Golden Gate Bridge','Empire State Building','Times Square','Hollywood Sign','Monument Valley','Disneyland','Disney World','Central Park','White House'],'{x} is not on the World Heritage List'),
 (['Niagara Falls'],'Niagara Falls is not on the World Heritage List'),
 (['Burj Khalifa','Petronas Towers','Marina Bay Sands','Sydney Harbour Bridge','Tokyo Tower','CN Tower','Shard'],'{x} is not on the World Heritage List'),
 (['Brandenburg Gate','Berlin Wall','Buckingham Palace','London Eye','Arc de Triomphe','Big Ben Tower'],'{x} is not on the World Heritage List'),
 (['Santorini','Bora Bora','Maldives','Mykonos','Lake Como','Phuket'],'{x} is not on the World Heritage List'),
 (['Sahara','Sahara Desert','Dead Sea','Nile','Mount Olympus','Alps','Himalayas','Andes'],'{x} as a whole is not on the list'),
 (['Mecca','Kaaba','Masjid al-Haram','Medina Mosque'],'{x} is not on the World Heritage List'),
 (['Kruger National Park','Kruger'],'Kruger National Park is not on the World Heritage List'),
 (['London'],'London has four listed sites: name one, like the Tower of London'),
 (['Egypt','Italy','France','China','India','Greece','Peru','Mexico','Spain','Japan','United States','USA','Germany','Brazil','Turkey','Türkiye'],'Name a site, not a country'),
 (['UNESCO','United Nations','UN Headquarters'],'Name a site on the list, like the Taj Mahal'),
 (['Hogwarts','Narnia','Atlantis','El Dorado','Wakanda'],'{x} is not a real place'),
]
wrong=[dict(typed=t,message=m) for t,m in W]
d=dict(prompt='Name a UNESCO World Heritage Site',hint='Famous landmarks inside a listed site count',
 source_note="UNESCO's World Heritage List, about 1,250 sites. A landmark counts when it sits inside a listed site, like the Eiffel Tower in Paris, Banks of the Seine.",
 source_url='https://whc.unesco.org/en/list/',answers=answers,wrong=wrong)
json.dump(d,open('/Users/peterzakhar/debate.com/scripts/munillion/day6/5-unesco.json','w'),ensure_ascii=False,indent=1)
print(len(answers),collections.Counter(a['tier'] for a in answers))
