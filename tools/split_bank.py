"""Publish a small catalog and independently loadable question sets."""
import json
from pathlib import Path

def split_bank(target):
    bank = json.loads((target / "bank.json").read_text())
    folder = target / "sets"
    folder.mkdir(exist_ok=True)
    def write(path, payload):
        path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    catalog = {}
    for key in bank["sets"]:
        questions = [q for q in bank["questions"] if q["set"] == key]
        groups = {q["g"]: bank["groups"][q["g"]] for q in questions if q["g"] in bank["groups"]}
        write(folder / f"{key}.json", dict(questions=questions, groups=groups))
        catalog[key] = [[q["id"], q["p"], q["n"], q["a"]] for q in questions]
    write(target / "catalog.json", dict(sets=bank["sets"], catalog=catalog))

if __name__ == "__main__":
    split_bank(Path(__file__).resolve().parents[1] / "site/data")
