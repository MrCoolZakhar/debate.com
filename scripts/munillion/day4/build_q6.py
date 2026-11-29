"""Q6 'Name a MUN conference held in a capital city': Gavelling's public conferences whose city is a national capital."""
import json, re, unicodedata
from capitals import CAP
rows = json.load(open('capital-confs-raw.json'))
allc = json.load(open('all-confs.json'))
WRONGCITY = {('san jose','United States'),('georgetown','United States'),('kingston','Canada'),('santiago','Spain')}
SKIP = {'cer2','model-united-nations-universidad-de-las-amricas-mgb11','sc','model-united-nations-of-bilkent-university-s7yp8','tedutrain26-aj4df','lis'}
def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii","ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+"," ",s).strip()
def clean_name(n):
    n = n.strip().strip("'’").strip()
    n = re.sub(r"\s*['’]?\s*(20\d\d|\d\d)\s*$", "", n)
    n = re.sub(r"\s+20\d\d\b", "", n).strip(" -")
    return re.sub(r"\s+"," ",n)
def clean_acr(a):
    a = re.sub(r"\s*['’]?\s*(20\d\d|'\d\d)\s*$", "", a.strip())
    return a.strip()
CITY_LABEL = {'delhi (ncr)':'Delhi','dhaka, bangladesh':'Dhaka','washington, dc':'Washington, D.C.','washington, d.c.':'Washington, D.C.','washington':'Washington, D.C.'}
groups = {}
for r in rows:
    c = r['city'].strip().lower()
    if (c, r['country']) in WRONGCITY or not r['ok'] or r['slug'] in SKIP: continue
    acr = clean_acr(r['acronym'] or '')
    g = groups.setdefault((key(acr) or key(r['full_name']), r['country']), {'rows': []})
    g['rows'].append(r)
TIER = {'naimun':10,'iimun':10,'s mun':10,
        'pimun':30,'unismun':30,'ugmun':30,'worldmun':30,'jeimun':30,
        'medimun':100}
answers = []
for (k, country), g in groups.items():
    rs = sorted(g['rows'], key=lambda r: (-(r['picks'] or 0), r['start_date'] or '9999'))
    r = rs[0]
    picks = sum(x['picks'] or 0 for x in rs)
    acr = clean_acr(r['acronym'] or '')
    name = clean_name(r['full_name'] or acr)
    if len(name) < 4 or key(name) == key(acr): name = name if len(name) >= len(acr) else acr
    city = CITY_LABEL.get(r['city'].strip().lower(), r['city'].strip().title() if r['city'].islower() or r['city'].isupper() else r['city'].strip())
    al = []
    for x in rs:
        for cand in [clean_acr(x['acronym'] or ''), (x['acronym'] or '').strip(), clean_name(x['full_name'] or '')]:
            if cand and len(key(cand).replace(' ','')) >= 3 and cand != name and cand not in al: al.append(cand)
    for cand in list(al) + [name]:
        pre = cand.split('Model United Nations')[0].split()
        if 'Model United Nations' in cand and len(pre) <= 2: al.append(cand.replace('Model United Nations','Model UN')); al.append(cand.replace('Model United Nations','MUN'))
    if key(acr).replace(' ','') and acr.replace(' ','') != acr: al.append(acr.replace(' ',''))
    if key(acr)=='worldmun': al += ['WorldMUN','World MUN','Harvard World Model United Nations','World Model United Nations']
    al = [a for a in dict.fromkeys(al) if a != name]
    tier = TIER.get(key(acr), 60 if picks >= 14 else 85)
    answers.append({'answer': name, 'tier': tier, 'aliases': al, 'country': country if country != 'Taiwan' else 'Taiwan',
                    'note': f'Held in {city}', 'link_slug': r['slug'], '_picks': picks})
answers.sort(key=lambda a: (a['tier'], -a['_picks']))
for a in answers: a.pop('_picks')
# capitals by country for the wrong notes
CAPITAL_OF = {'United States':'Washington, D.C.','India':'New Delhi','Pakistan':'Islamabad','United Arab Emirates':'Abu Dhabi',
 'Türkiye':'Ankara','Canada':'Ottawa','Australia':'Canberra','Spain':'Madrid','Italy':'Rome','Germany':'Berlin','Netherlands':'Amsterdam',
 'Switzerland':'Bern','China':'Beijing','Brazil':'Brasília','Nigeria':'Abuja','Morocco':'Rabat','Egypt':'Cairo','Saudi Arabia':'Riyadh',
 'Mexico':'Mexico City','Poland':'Warsaw','France':'Paris','United Kingdom':'London','Japan':'Tokyo','South Korea':'Seoul','Vietnam':'Hanoi',
 'Kazakhstan':'Astana','Tanzania':'Dodoma','South Africa':'Pretoria','Malaysia':'Kuala Lumpur','Indonesia':'Jakarta','Thailand':'Bangkok',
 'Philippines':'Manila','Greece':'Athens','Portugal':'Lisbon','Romania':'Bucharest','Czech Republic':'Prague','Slovakia':'Bratislava',
 'Bangladesh':'Dhaka','Nepal':'Kathmandu','Sri Lanka':'Colombo','Colombia':'Bogotá','Peru':'Lima','Ecuador':'Quito','Venezuela':'Caracas',
 'Kuwait':'Kuwait City','Denmark':'Copenhagen','Norway':'Oslo','Finland':'Helsinki','Belgium':'Brussels','Ireland':'Dublin',
 'Austria':'Vienna','Hungary':'Budapest','Bulgaria':'Sofia','Uzbekistan':'Tashkent','Kyrgyzstan':'Bishkek','Zambia':'Lusaka','Taiwan':'Taipei'}
owned = set()
for a in answers:
    owned.add(key(a['answer']).replace(' ',''))
    for x in a['aliases']: owned.add(key(x).replace(' ',''))
wrong = [
 {'typed':['THIMUN','The Hague International Model United Nations','THIMUN The Hague'],'message':'THIMUN is in The Hague. The Netherlands’ capital is Amsterdam'},
 {'typed':['HMUN','Harvard Model United Nations','Harvard MUN','HNMUN','Harvard National Model United Nations'],'message':'{x} is in Boston, not a capital city'},
 {'typed':['SSUNS'],'message':'SSUNS is in Montreal. Canada’s capital is Ottawa'},
 {'typed':['GEMUN','Geneva MUN','GIMUN'],'message':'{x} is in Geneva. Switzerland’s capital is Bern'},
 {'typed':['MUNISH'],'message':'MUNISH is in The Hague. The Netherlands’ capital is Amsterdam'},
 {'typed':['UNSC','UNHRC','DISEC','SOCHUM','SPECPOL','ECOSOC','UNGA','Security Council','General Assembly','WHO','UNICEF'],'message':'{x} is a committee or a UN body, not a conference'},
]
capnames = sorted({CITY_LABEL.get(c, c.title()) for c in CAP if not any(ch in c for ch in ',()')})
wrong.append({'typed': capnames, 'message': '{x} is a city. Name a MUN conference held there'})
d = {'prompt':'Name a MUN conference held in a capital city','hint':'Its next edition, as listed on Gavelling',
     'source_note':'Conferences on Gavelling whose next edition is in a national capital (Jerusalem, whose status is disputed, is left out)',
     'source_url':'https://gavelling.com/conferences/explore','answers':answers,'wrong':wrong}
json.dump(d, open('6-capital-conference.json','w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(answers), Counter(a['tier'] for a in answers), len(wrong))

def q(x): return "'" + x.replace("'", "''") + "'"
caps = ",".join(q(c) for c in sorted(CAP))
wc = ",".join(f"({q(c)},{q(k)})" for c, k in sorted(WRONGCITY))
capof = ",".join(f"({q(k)},{q(v)})" for k, v in sorted(CAPITAL_OF.items()))
the = ",".join(q(x) for x in ['United States','United Kingdom','Netherlands','Philippines','United Arab Emirates','Czech Republic'])
sql = f"""-- Q6 of game 4: one wrong note per public conference NOT held in a capital ("X is in City. Country's capital is Y").
-- Written by build_q6.py; run after seed.sql. Accepted answers are matched before any note, so overlaps are harmless.
insert into public.munillion_wrong_notes (question_id, typed, message)
select q.id, array[c.acr],
       case when c.city in ('', '-') or lower(c.city) = 'online' then c.acr || ' isn' || chr(8217) || 't held in a capital city'
            when k.capital is not null then c.acr || ' is in ' || c.city || '. ' || case when c.country in ({the}) then 'The ' else '' end
                 || c.country || chr(8217) || 's capital is ' || k.capital
            else c.acr || ' is in ' || c.city || ', not a capital city' end
  from public.munillion_questions q
  join public.munillion_games g on g.id = q.game_id and g.number = 4 and q.position = 6
  cross join lateral (
    select distinct on (lower(regexp_replace(cf.acronym, '[^a-zA-Z0-9]', '', 'g')))
           trim(cf.acronym) as acr, trim(coalesce(cf.city, '')) as city, cf.country
      from public.conferences cf
     where cf.is_public and length(regexp_replace(coalesce(cf.acronym, ''), '[^a-zA-Z0-9]', '', 'g')) >= 3
       and not public._munillion_conf_blocked(cf.slug, cf.acronym, cf.full_name)
       and not (lower(trim(coalesce(cf.city, ''))) in ({caps})
                and (lower(trim(cf.city)), cf.country) not in (values {wc}))
     order by lower(regexp_replace(cf.acronym, '[^a-zA-Z0-9]', '', 'g')), cf.start_date desc nulls last
  ) c
  left join (values {capof}) k(country, capital) on k.country = c.country;
"""
open('q6-notes.sql', 'w').write(sql)
print('q6-notes.sql', len(sql))

for a in answers[:40]: print(a['tier'], a['answer'], '|', a['aliases'][:4], a['note'])
