"""Publish a small catalog and independently loadable question sets."""
import json
from pathlib import Path

def split_bank(target):
    bank = json.loads((target / "bank.json").read_text())
    folder = target / "sets"
    folder.mkdir(exist_ok=True)
    def write(path, payload):
        path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    starter = {}
    for question in bank["questions"]:
        terms = []
        for item in question.get("vocab", []):
            if not isinstance(item, dict):
                continue
            term, meaning = item.get("word"), item.get("meaning")
            if isinstance(term, str) and isinstance(meaning, str) and term.strip() and meaning.strip():
                card = dict(term=term.strip(), meaning=meaning.strip())
                terms.append(card)
                starter.setdefault(term.strip().casefold(), dict(card, source=question["id"], context=question["stem"]))
        question.pop("vocab", None)
        if terms:
            question["vocab"] = terms
    write(target / "starter-words.json", list(starter.values())[:80])
    catalog = {}
    for key in bank["sets"]:
        questions = [q for q in bank["questions"] if q["set"] == key]
        groups = {q["g"]: bank["groups"][q["g"]] for q in questions if q["g"] in bank["groups"]}
        write(folder / f"{key}.json", dict(questions=questions, groups=groups))
        catalog[key] = [[q["id"], q["p"], q["n"], q["a"]] for q in questions]
    write(target / "catalog.json", dict(sets=bank["sets"], catalog=catalog))

if __name__ == "__main__":
    split_bank(Path(__file__).resolve().parents[1] / "site/data")
