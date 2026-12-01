"""Game 5 country questions (1 Africa, 3 five letters or fewer, 7 landlocked). Aliases come from earlier games."""
import json
AL = json.load(open('country-aliases.json'))
EXTRA = {'Gambia':['The Gambia'],'Guinea-Bissau':['Guinea Bissau'],'São Tomé and Príncipe':['Sao Tome and Principe','Sao Tome & Principe','São Tomé','Sao Tome'],
         'Congo':['Republic of the Congo','Congo-Brazzaville','Congo Brazzaville','Republic of Congo'],'DR Congo':['DRC','Democratic Republic of the Congo','Democratic Republic of Congo','Congo-Kinshasa','Congo Kinshasa'],
         "Côte d'Ivoire":['Ivory Coast','Cote d Ivoire',"Cote d'Ivoire"],'Eswatini':['Swaziland'],'Cabo Verde':['Cape Verde'],'Central African Republic':['CAR'],
         'Czech Republic':['Czechia','Czech'],'North Macedonia':['Macedonia'],'Laos':['Lao PDR'],'Kyrgyzstan':['Kyrgyz Republic','Kirghizia'],'Moldova':['Republic of Moldova'],
         'Bolivia':['Plurinational State of Bolivia'],'Türkiye':['Turkey'],'Myanmar':['Burma']}
def aliases(n): return sorted(set(AL.get(n, []) + EXTRA.get(n, [])) - {n})
def build(prompt, hint, note, url, tiers, notes, wrong, fname):
    ans = []
    for t, names in tiers.items():
        for n in names:
            ans.append({'answer': n, 'tier': t, 'aliases': aliases(n), 'country': n, 'note': notes.get(n)})
    d = {'prompt': prompt, 'hint': hint, 'source_note': note, 'source_url': url, 'answers': ans, 'wrong': wrong}
    json.dump(d, open(fname, 'w'), ensure_ascii=False, indent=1)
    names = [a['answer'] for a in ans]
    assert len(names) == len(set(names)), fname
    print(fname, len(ans), 'answers,', sum(a['tier'] == 100 for a in ans), 'gavel')
    return names

# ---------- Q1 Africa (54 UN members, UN M49 Africa) ----------
africa = build('Name a country in Africa', 'A UN member state',
  'The 54 UN member states in Africa, following the UN Statistics Division M49 regions', 'https://unstats.un.org/unsd/methodology/m49/',
  {10: ['Nigeria', 'Egypt', 'South Africa'],
   30: ['Kenya', 'Morocco', 'Ghana', 'Ethiopia', 'Algeria'],
   60: ['Tunisia', 'Libya', 'Senegal', 'Somalia', 'Sudan', 'Rwanda', 'Uganda', 'Tanzania', 'Zimbabwe', 'Cameroon', 'DR Congo', 'Madagascar',
        'Eswatini', 'Lesotho', 'Seychelles', 'São Tomé and Príncipe', 'Cabo Verde', 'Djibouti', 'Comoros', 'Mauritius', 'South Sudan'],
   85: ['Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Central African Republic', 'Chad', 'Congo', "Côte d'Ivoire", 'Equatorial Guinea', 'Eritrea',
        'Gabon', 'Gambia', 'Guinea', 'Guinea-Bissau', 'Liberia', 'Malawi', 'Mali', 'Mauritania', 'Mozambique', 'Namibia', 'Niger', 'Sierra Leone',
        'Togo', 'Zambia'],
   100: ['Burundi']},
  {'Nigeria': 'The most people in Africa', 'Algeria': 'The largest country in Africa', 'Seychelles': 'The smallest by area and people',
   'South Sudan': 'The newest UN member, 2011', 'Lesotho': 'Surrounded by South Africa', 'Ethiopia': 'Home of the African Union',
   'Burundi': 'Capital moved to Gitega in 2019', 'Madagascar': 'The fourth largest island on Earth', 'Egypt': 'Partly in Asia, through Sinai'},
  [{'typed': ['Western Sahara', 'Sahrawi Republic', 'SADR'], 'message': 'Western Sahara is disputed and not a UN member'},
   {'typed': ['Somaliland'], 'message': 'Somaliland is not a UN member. The UN counts it as part of Somalia'},
   {'typed': ['Zanzibar'], 'message': 'Zanzibar is part of Tanzania'},
   {'typed': ['Reunion', 'Réunion', 'Mayotte'], 'message': '{x} is part of France, not a UN member'},
   {'typed': ['Canary Islands', 'Ceuta', 'Melilla'], 'message': '{x} is part of Spain'},
   {'typed': ['Saint Helena', 'St Helena'], 'message': 'Saint Helena is a British territory, not a UN member'},
   {'typed': ['Madeira'], 'message': 'Madeira is part of Portugal'},
   {'typed': ['Zaire'], 'message': 'Zaire is the old name of the DR Congo. Type DR Congo'},
   {'typed': ['Rhodesia'], 'message': 'Rhodesia is the old name of Zimbabwe. Type Zimbabwe'},
   {'typed': ['Dahomey'], 'message': 'Dahomey is the old name of Benin. Type Benin'},
   {'typed': ['Upper Volta'], 'message': 'Upper Volta is the old name of Burkina Faso. Type Burkina Faso'},
   {'typed': ['Abyssinia'], 'message': 'Abyssinia is the old name of Ethiopia. Type Ethiopia'},
   {'typed': ['Biafra', 'Darfur', 'Katanga'], 'message': '{x} is a region, not a country'},
   {'typed': ['Yemen', 'Saudi Arabia', 'Oman', 'Israel', 'Jordan', 'Palestine', 'Lebanon', 'Syria', 'Iraq', 'Iran', 'Qatar', 'United Arab Emirates', 'UAE', 'Kuwait', 'Bahrain'], 'message': '{x} is in Asia, just across from Africa'},
   {'typed': ['Haiti', 'Jamaica', 'Cuba', 'Dominican Republic', 'Brazil', 'Guyana', 'Suriname'], 'message': '{x} is in the Americas, not Africa'},
   {'typed': ['Papua New Guinea', 'New Guinea'], 'message': 'Papua New Guinea is in Oceania. Guinea and Guinea-Bissau are in Africa'},
   {'typed': ['Sri Lanka', 'Maldives', 'India'], 'message': '{x} is in Asia, across the Indian Ocean'},
   {'typed': ['Malta', 'Cyprus', 'Spain', 'Portugal'], 'message': '{x} is in Europe, not Africa'},
   {'typed': ['Africa', 'Sahara', 'Sahel', 'Congo River', 'Nile'], 'message': '{x} is not a country. Name a country in Africa'},
   {'typed': ['Wakanda'], 'message': 'Wakanda is from a film, not a real country'},
   {'typed': ['Timbuktu', 'Cairo', 'Lagos', 'Nairobi', 'Cape Town', 'Johannesburg', 'Marrakech', 'Casablanca', 'Addis Ababa', 'Kinshasa'], 'message': '{x} is a city. Name the country it is in'}],
  '1-africa.json')

# ---------- Q3 five letters or fewer ----------
short = build('Name a country with 5 letters or fewer', 'A UN member state, by its usual English name, not initials',
  'UN member states whose usual short English name is one word of five letters or fewer, as in the UN member states list', 'https://www.un.org/en/about-us/member-states',
  {10: ['China', 'India', 'Japan'],
   30: ['Italy', 'Spain', 'Peru', 'Cuba', 'Chad'],
   60: ['Iran', 'Iraq', 'Egypt', 'Chile', 'Kenya', 'Oman', 'Fiji', 'Qatar', 'Nepal', 'Nauru', 'Palau', 'Togo', 'Mali', 'Laos'],
   85: ['Benin', 'Congo', 'Ghana', 'Haiti', 'Libya', 'Malta', 'Niger', 'Samoa', 'Sudan', 'Syria', 'Tonga', 'Yemen'],
   100: ['Gabon']},
  {'Chad': '4 letters', 'Peru': '4 letters', 'Cuba': '4 letters', 'Iran': '4 letters', 'Iraq': '4 letters', 'Oman': '4 letters', 'Fiji': '4 letters',
   'Togo': '4 letters', 'Mali': '4 letters', 'Laos': '4 letters', 'Nauru': 'The smallest republic in the world', 'Congo': 'The Republic of the Congo'},
  [{'typed': ['USA', 'US', 'UK', 'UAE', 'DRC', 'CAR', 'PRC', 'ROK', 'DPRK'], 'message': '{x} is initials. Count the full name'},
   {'typed': ['Korea'], 'message': 'There is no UN member called Korea. North Korea and South Korea are longer'},
   {'typed': ['Burma'], 'message': 'Burma is now Myanmar, 7 letters'},
   {'typed': ['Czech', 'Czechia'], 'message': 'Czechia has 7 letters'},
   {'typed': ['Wales'], 'message': 'Wales is part of the UK, not a UN member'},
   {'typed': ['Tibet', 'Gaza'], 'message': '{x} is not a UN member'},
   {'typed': ['Niue', 'Guam', 'Aruba'], 'message': '{x} is a territory, not a UN member'},
   {'typed': ['Texas', 'Bali', 'Java', 'Crete', 'Goa'], 'message': '{x} is part of a country, not a UN member'},
   {'typed': ['Paris', 'Rome', 'Lima', 'Oslo', 'Doha', 'Baku', 'Kyiv', 'Seoul', 'Tokyo', 'Cairo', 'Delhi', 'Dhaka', 'Hanoi', 'Accra', 'Sofia', 'Riga', 'Bern', 'Quito', 'Minsk', 'Rabat', 'Tunis', 'Dakar'], 'message': '{x} is a city, not a country'},
   {'typed': ['Asia', 'Africa', 'Europe'], 'message': '{x} is a continent, not a country'},
   {'typed': ['Russia', 'Brazil', 'France', 'Canada', 'Mexico', 'Israel', 'Jordan', 'Kuwait', 'Gambia', 'Guinea', 'Greece', 'Sweden', 'Norway', 'Poland', 'Serbia', 'Bhutan', 'Brunei', 'Belize', 'Cyprus', 'Guyana', 'Latvia', 'Malawi', 'Monaco', 'Panama', 'Rwanda', 'Uganda', 'Zambia', 'Tuvalu', 'Turkey', 'Taiwan'], 'message': '{x} has 6 letters, one too many'},
   {'typed': ['Vietnam', 'Ukraine', 'Germany', 'Morocco', 'Nigeria', 'Somalia', 'Albania', 'Armenia', 'Austria', 'Bahrain', 'Belarus', 'Belgium', 'Bolivia', 'Croatia', 'Denmark', 'Ecuador', 'Eritrea', 'Estonia', 'Finland', 'Georgia', 'Grenada', 'Hungary', 'Iceland', 'Ireland', 'Jamaica', 'Lebanon', 'Lesotho', 'Liberia', 'Moldova', 'Myanmar', 'Namibia', 'Romania', 'Senegal', 'Algeria', 'Andorra', 'Lebanon', 'Tunisia', 'Vanuatu', 'Comoros', 'Uruguay', 'Pakistan', 'Thailand'], 'message': '{x} has more than 5 letters'}],
  '../bank/short-name-5-letters.json')

# ---------- Q7 landlocked ----------
land = build('Name a landlocked country', 'A UN member state with no sea coast',
  'UN member states with no coastline, as counted by UNCTAD and the UN Office for Landlocked Developing Countries; countries on the Caspian Sea count as landlocked',
  'https://www.un.org/ohrlls/content/list-lldcs',
  {10: ['Switzerland', 'Mongolia', 'Bolivia'],
   30: ['Austria', 'Nepal', 'Afghanistan', 'Paraguay', 'Hungary'],
   60: ['Liechtenstein', 'Uzbekistan', 'Kazakhstan', 'Luxembourg', 'Czech Republic', 'Ethiopia', 'Lesotho', 'San Marino', 'Andorra', 'Bhutan', 'Chad', 'Mali'],
   85: ['Armenia', 'Azerbaijan', 'Belarus', 'Botswana', 'Burkina Faso', 'Burundi', 'Central African Republic', 'Eswatini', 'Kyrgyzstan', 'Laos', 'Malawi',
        'Niger', 'North Macedonia', 'Rwanda', 'Serbia', 'Slovakia', 'South Sudan', 'Tajikistan', 'Turkmenistan', 'Uganda', 'Zambia', 'Zimbabwe'],
   100: ['Moldova']},
  {'Kazakhstan': 'The largest landlocked country', 'Liechtenstein': 'Doubly landlocked', 'Uzbekistan': 'Doubly landlocked',
   'Azerbaijan': 'Its only coast is on the Caspian Sea', 'Turkmenistan': 'Its only coast is on the Caspian Sea',
   'Lesotho': 'Surrounded by South Africa', 'San Marino': 'Surrounded by Italy', 'Bolivia': 'Lost its coast in the War of the Pacific',
   'Moldova': 'A port on the Danube, but no sea coast', 'Ethiopia': 'The most people of any landlocked country', 'Mongolia': 'Between Russia and China'},
  [{'typed': ['Kosovo'], 'message': 'Kosovo is landlocked but not a UN member'},
   {'typed': ['Vatican', 'Vatican City', 'Holy See'], 'message': 'The Holy See is landlocked but a UN observer, not a member'},
   {'typed': ['Palestine', 'West Bank'], 'message': 'Palestine is a UN observer, not a member, and Gaza has a coast'},
   {'typed': ['DR Congo', 'DRC', 'Democratic Republic of the Congo', 'Congo', 'Zaire'], 'message': 'The DR Congo has a short Atlantic coast'},
   {'typed': ['Jordan'], 'message': 'Jordan has a coast on the Red Sea at Aqaba'},
   {'typed': ['Iraq'], 'message': 'Iraq has a short coast on the Gulf'},
   {'typed': ['Bosnia and Herzegovina', 'Bosnia'], 'message': 'Bosnia and Herzegovina has about 20 km of coast at Neum'},
   {'typed': ['Slovenia'], 'message': 'Slovenia has a short coast on the Adriatic'},
   {'typed': ['Montenegro', 'Croatia', 'Albania'], 'message': '{x} is on the Adriatic Sea'},
   {'typed': ['Romania', 'Bulgaria', 'Ukraine', 'Georgia', 'Türkiye', 'Turkey'], 'message': '{x} is on the Black Sea'},
   {'typed': ['Iran', 'Russia'], 'message': '{x} has open sea coasts as well as the Caspian'},
   {'typed': ['Cambodia', 'Myanmar', 'Burma', 'Thailand', 'Vietnam'], 'message': '{x} has a sea coast'},
   {'typed': ['Belgium', 'Netherlands', 'Germany', 'Poland', 'Lithuania', 'Latvia', 'Estonia', 'Denmark', 'France'], 'message': '{x} has a sea coast'},
   {'typed': ['Gambia', 'The Gambia', 'Togo', 'Benin', 'Guinea', 'Guinea-Bissau', 'Djibouti', 'Eritrea', 'Sudan', 'Somalia', 'Kenya', 'Tanzania', 'Mozambique', 'Namibia', 'Angola', 'Cameroon', 'Gabon'], 'message': '{x} has a sea coast'},
   {'typed': ['Peru', 'Ecuador', 'Colombia', 'Venezuela', 'Brazil', 'Argentina', 'Chile', 'Guyana', 'Suriname', 'Uruguay'], 'message': '{x} has a sea coast. Bolivia and Paraguay are the landlocked ones in South America'},
   {'typed': ['Singapore', 'Monaco'], 'message': '{x} is tiny but has a sea coast'},
   {'typed': ['Tibet', 'Kurdistan', 'Transnistria', 'South Ossetia', 'Abkhazia', 'Artsakh', 'Nagorno-Karabakh'], 'message': '{x} is not a UN member'},
   {'typed': ['Wales', 'Scotland'], 'message': '{x} is part of the UK and has a coast'},
   {'typed': ['Czechoslovakia', 'Yugoslavia', 'Soviet Union', 'USSR'], 'message': '{x} no longer exists'},
   {'typed': ['Caspian Sea', 'Lake Victoria', 'Alps', 'Himalayas'], 'message': '{x} is not a country'}],
  '7-landlocked.json')
