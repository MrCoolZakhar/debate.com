"""Game 7 seed (3 Dec 2026): reads the *-final.json / list files in this folder and writes seed.sql.

Each question file: {prompt, hint, source_note, source_url, auto_add_after?, auto_add_pattern?,
answers: [{answer, tier, aliases, country, note, link_slug?}], wrong: [{typed, pattern?, message}]}.
Alias keys are deduplicated per question (a key belongs to one answer; never to a wrong note).
"""
import json, re, unicodedata, pathlib

HERE = pathlib.Path(__file__).parent
ORDER = {1: "1-asia.json", 2: "2-spy-agency.json", 3: "3-credible-source.json", 4: "4-animal-flag.json", 5: "5-sea.json", 7: "7-olympic-sport.json"}  # 6 is 6-conference.sql


def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    s = re.sub(r"^the ", "", s)
    return s


def q(s):
    if s is None:
        return "null"
    return "'" + str(s).replace("'", "''") + "'"


def arr(xs):
    if not xs:
        return "'{}'::text[]"
    return "array[" + ",".join(q(x) for x in xs) + "]::text[]"


parts = {0: ["insert into public.munillion_games (number, game_date, published) values (7, date '2026-12-03', false);"]}
for pos, fname in ORDER.items():
    out = ["do $$", "declare g uuid; qid uuid;", "begin",
           "  select id into g from public.munillion_games where number = 7 and not published;",
           "  if g is null then raise exception 'game 7 missing or already published'; end if;",
           f"  delete from public.munillion_questions where game_id = g and position = {pos};"]
    parts[pos] = out
    if not (HERE / fname).exists():
        print("skip", fname); del parts[pos]; continue
    d = json.loads((HERE / fname).read_text())
    out.append(
        f"  insert into public.munillion_questions (game_id, position, prompt, hint, kind, source_note, source_url, auto_add_after, auto_add_pattern)"
        f" values (g, {pos}, {q(d['prompt'])}, {q(d.get('hint'))}, 'list', {q(d.get('source_note'))}, {q(d.get('source_url'))},"
        f" {d.get('auto_add_after') or 'null'}, {q(d.get('auto_add_pattern'))}) returning id into qid;")
    owner, names, rows, gavels = {}, set(), [], 0
    for a in d["answers"]:
        k = key(a["answer"])
        if k in names:
            raise SystemExit(f"{fname}: duplicate answer {a['answer']}")
        names.add(k)
        owner[k] = a["answer"]
    for a in d["answers"]:
        al = []
        for x in a.get("aliases") or []:
            k = key(x)
            if not k or k == key(a["answer"]):
                continue
            if k in owner and owner[k] != a["answer"]:
                continue
            owner[k] = a["answer"]
            if x not in al:
                al.append(x)
        gavels += a["tier"] == 100
        rows.append(f"(qid, {q(a['answer'])}, {a['tier']}, {arr(al)}, {q(a.get('note'))}, {q(a.get('country'))}, {q(a.get('link_slug'))})")
    if gavels != 1:
        raise SystemExit(f"{fname}: {gavels} gavels")
    out.append("  insert into public.munillion_answers (question_id, answer, tier, aliases, note, country, link_slug) values\n    "
               + ",\n    ".join(rows) + ";")
    for w in d.get("wrong") or []:
        typed = [x for x in (w.get("typed") or []) if key(x) not in owner]
        if not typed and not w.get("pattern"):
            continue
        out.append(f"  insert into public.munillion_wrong_notes (question_id, typed, pattern, message) values (qid, {arr(typed)}, {q(w.get('pattern'))}, {q(w['message'])});")
    out.append("end $$;")
for pos, lines in parts.items():
    (HERE / f"seed-{pos}.sql").write_text("\n".join(lines) + "\n")
    print(f"seed-{pos}.sql", sum(len(x) for x in lines))
