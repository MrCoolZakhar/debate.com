"""Game 7 question 5 (3 Dec 2026; first written as question 1): Name a country in Asia. UN M49 Asia (47 UN members) plus Russia and Egypt,
which both have land in Asia. Aliases come from earlier games (../day5/country-aliases.json)."""
import json, pathlib
HERE = pathlib.Path(__file__).parent
AL = json.load(open(HERE.parent / 'day5' / 'country-aliases.json'))
EXTRA = {'Türkiye': ['Turkey'], 'Myanmar': ['Burma'], 'Laos': ['Lao PDR'], 'Kyrgyzstan': ['Kyrgyz Republic'],
         'Timor-Leste': ['East Timor', 'Timor Leste'], 'United Arab Emirates': ['UAE', 'Emirates'],
         'South Korea': ['Korea', 'Republic of Korea'], 'North Korea': ['DPRK'], 'Russia': ['Russian Federation']}
def aliases(n): return sorted(set(AL.get(n, []) + EXTRA.get(n, [])) - {n})

tiers = {
 10: ['China', 'Japan', 'India'],
 30: ['South Korea', 'Indonesia', 'Thailand', 'Vietnam', 'Philippines', 'Russia'],
 60: ['Bhutan', 'Maldives', 'Brunei', 'Timor-Leste', 'Mongolia', 'North Korea', 'Singapore', 'Cyprus', 'Nepal', 'Kazakhstan'],
 85: ['Afghanistan', 'Armenia', 'Azerbaijan', 'Bahrain', 'Bangladesh', 'Cambodia', 'Egypt', 'Georgia', 'Iran', 'Iraq', 'Israel',
      'Jordan', 'Kyrgyzstan', 'Laos', 'Lebanon', 'Malaysia', 'Myanmar', 'Oman', 'Pakistan', 'Qatar', 'Saudi Arabia', 'Sri Lanka',
      'Syria', 'Tajikistan', 'Türkiye', 'Turkmenistan', 'United Arab Emirates', 'Uzbekistan', 'Yemen'],
 100: ['Kuwait'],
}
notes = {
 'China': 'The most people in Asia after India', 'India': 'The most people of any country', 'Russia': 'Most of its land is in Asia, the UN groups it with Europe',
 'Egypt': 'Its Sinai Peninsula is in Asia', 'Cyprus': 'An island the UN places in Western Asia', 'Georgia': 'The UN places it in Western Asia',
 'Armenia': 'The UN places it in Western Asia', 'Azerbaijan': 'The UN places it in Western Asia', 'Türkiye': 'Most of its land is in Asia',
 'Maldives': 'The smallest country in Asia by area and people', 'Timor-Leste': 'Independent since 2002', 'Kazakhstan': 'The largest landlocked country',
 'Mongolia': 'The least densely populated country', 'Kuwait': 'A small Gulf state with huge oil reserves', 'Bhutan': 'Measures Gross National Happiness',
 'Indonesia': 'More than 17,000 islands', 'Singapore': 'A city state', 'Brunei': 'Shares Borneo with Indonesia and Malaysia',
}
ans = [{'answer': n, 'tier': t, 'aliases': aliases(n), 'country': n, 'note': notes.get(n)} for t, ns in tiers.items() for n in ns]
names = [a['answer'] for a in ans]
assert len(names) == len(set(names)) == 49, len(names)
wrong = [
 {'typed': ['Taiwan', 'Republic of China', 'ROC', 'Chinese Taipei'], 'message': 'Taiwan is not a UN member state'},
 {'typed': ['Hong Kong', 'Macau', 'Macao', 'Tibet', 'Xinjiang'], 'message': '{x} is part of China, not a UN member'},
 {'typed': ['Palestine', 'State of Palestine', 'Gaza', 'West Bank'], 'message': 'Palestine is a UN observer state, not a member'},
 {'typed': ['Northern Cyprus', 'Abkhazia', 'South Ossetia', 'Kurdistan', 'Nagorno-Karabakh', 'Artsakh'], 'message': '{x} is not a UN member state'},
 {'typed': ['Kashmir'], 'message': 'Kashmir is a disputed region, not a country'},
 {'typed': ['Siberia', 'Chechnya'], 'message': '{x} is part of Russia. Type Russia'},
 {'typed': ['Persia'], 'message': 'Persia is the old name of Iran. Type Iran'},
 {'typed': ['Siam'], 'message': 'Siam is the old name of Thailand. Type Thailand'},
 {'typed': ['Ceylon'], 'message': 'Ceylon is the old name of Sri Lanka. Type Sri Lanka'},
 {'typed': ['Kampuchea'], 'message': 'Kampuchea is an old name of Cambodia. Type Cambodia'},
 {'typed': ['Australia', 'New Zealand', 'Papua New Guinea', 'Fiji', 'Samoa', 'Tonga', 'Vanuatu', 'Solomon Islands', 'Palau', 'Nauru', 'Tuvalu', 'Kiribati', 'Micronesia', 'Marshall Islands'], 'message': '{x} is in Oceania, not Asia'},
 {'typed': ['Ukraine', 'Belarus', 'Greece', 'Bulgaria', 'Moldova', 'Romania'], 'message': '{x} is in Europe, not Asia'},
 {'typed': ['Madagascar', 'Somalia', 'Sudan', 'Ethiopia', 'Eritrea', 'Djibouti', 'Libya', 'Mauritius', 'Seychelles', 'Comoros'], 'message': '{x} is in Africa, not Asia'},
 {'typed': ['Borneo'], 'message': 'Borneo is an island shared by Indonesia, Malaysia and Brunei'},
 {'typed': ['Bali', 'Java', 'Sumatra'], 'message': '{x} is an island in Indonesia. Type Indonesia'},
 {'typed': ['Okinawa', 'Hokkaido'], 'message': '{x} is part of Japan. Type Japan'},
 {'typed': ['Tokyo', 'Beijing', 'Shanghai', 'Seoul', 'Bangkok', 'Dubai', 'Abu Dhabi', 'Mumbai', 'Delhi', 'New Delhi', 'Manila', 'Jakarta', 'Hanoi', 'Karachi', 'Riyadh', 'Doha', 'Tehran', 'Baghdad', 'Kathmandu', 'Kabul'], 'message': '{x} is a city. Name the country it is in'},
 {'typed': ['Asia', 'Middle East', 'Southeast Asia', 'Central Asia', 'Arabia', 'Indochina', 'Himalayas'], 'message': '{x} is a region, not a country'},
 {'typed': ['Korea'], 'message': 'Say which Korea: North Korea or South Korea'},
 {'typed': ['Soviet Union', 'USSR', 'Ottoman Empire', 'Mughal Empire'], 'message': '{x} no longer exists. Name a country today'},
]
# "Korea" is an alias of South Korea in the shared alias file; keep it there and drop the note above
wrong = [w for w in wrong if w['typed'] != ['Korea']]
d = {'prompt': 'Name a country in Asia', 'hint': 'A UN member state',
     'source_note': 'The UN member states in Asia, following the UN Statistics Division M49 regions, plus Russia and Egypt, which both have land in Asia',
     'source_url': 'https://unstats.un.org/unsd/methodology/m49/', 'answers': ans, 'wrong': wrong}
json.dump(d, open(HERE / '5-asia.json', 'w'), ensure_ascii=False, indent=1)
print(len(ans), 'answers', sum(a['tier'] == 100 for a in ans), 'gavel')
