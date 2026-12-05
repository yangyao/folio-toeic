"""Build the static bank from the two local reference checkouts and resource archive."""
import json
import sqlite3
import zipfile
from pathlib import Path

from listening_photos import prepare_photos
from split_bank import split_bank

root = Path(__file__).resolve().parents[1]
target = root / "site/data"
target.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(root / "references/full.zip") as archive:
    for member in archive.infolist():
        path = Path(member.filename)
        if path.parent.as_posix() in {"resources/audio", "resources/images"}:
            dest = target / path.parent.name / path.name
            dest.parent.mkdir(exist_ok=True)
            dest.write_bytes(archive.read(member))
    dbfile = root / "references/bank.db"
    dbfile.write_bytes(archive.read("resources/bank.db"))

db = sqlite3.connect(dbfile)
db.row_factory = sqlite3.Row
# Ogg Opus is unsupported on iOS Safari < 18.4; transcode everything to AAC.
import subprocess, shutil
for ogg in sorted((target / "audio").glob("*.ogg")):
    m4a = ogg.with_suffix(".m4a")
    if not m4a.is_file():
        cmd = ["afconvert", "-f", "m4af", "-d", "aac", "-b", "32000", str(ogg), str(m4a)]
        if shutil.which("afconvert") is None:
            cmd = ["ffmpeg", "-y", "-i", str(ogg), "-c:a", "aac", "-b:a", "32k", str(m4a)]
        result = subprocess.run(cmd, capture_output=True, text=True)
        assert m4a.is_file(), f"audio transcode failed for {ogg.name}: {result.stderr[-400:]}"
    ogg.unlink()
groups = {}
questions = []
sets = {}
for row in db.execute("SELECT * FROM passages"):
    imgs = json.loads(row["image_files_json"])
    if row["passage_md"].startswith("[原书") and not imgs:
        fallback = f"read_page_{row['q_from']}.webp"
        if (target / "images" / fallback).is_file():
            imgs = [fallback]
    groups[row["id"]] = [row["passage_md"], imgs]
for q in db.execute("""SELECT q.*, a.file_name FROM questions q LEFT JOIN audio_files a
                       ON a.id=q.audio_id ORDER BY q.test_no,q.part,q.q_no"""):
    test = q["test_no"]
    key = f"go-{test}"
    # go-1..10 是听力+阅读齐全的整卷；go-11..24 只有阅读部分，go-25 只有听力部分。
    if not test:
        sets[key] = '拓展专项'
    elif test <= 10:
        sets[key] = f'Test {test:02}'
    elif test <= 24:
        sets[key] = f'阅读专项 {test - 10:02}'
    else:
        sets[key] = f'听力专项 {test - 24:02}'
    questions.append(dict(id=q["id"],set=key,p=q["part"],n=q["q_no"],g=q["passage_id"],
                          stem=q["stem_md"],opts=json.loads(q["options_json"]),a=q["answer"],
                          exp=q["explanation_md"],vocab=json.loads(q["vocab_json"]),
                          audio=Path(q["file_name"]).with_suffix(".m4a").name if q["file_name"] else None,
                          imgs=json.loads(q["image_files_json"])))
photos = prepare_photos(target / "images", root / "references/listening-pages")
classic_photos = [q for q in questions if q["p"] == 1 and q["set"] in {f"go-{n}" for n in range(1, 11)}]
assert {q["id"] for q in classic_photos} == set(photos)
for q in classic_photos:
    q["imgs"] = [photos[q["id"]]]

for file in sorted((root / "references/toeic-trainer/data/sets").glob("*.json")):
    unit = json.loads(file.read_text())
    sets[unit["id"]] = f'迷你试卷 {unit["day"]:02}' if "day" in unit else unit["title"]
    for group in unit["groups"]:
        groups[group["id"]] = ["\n\n".join(p["title"]+"\n"+p["text"] for p in group["passages"]),[]]
        for q in group["questions"]:
            questions.append(dict(id=q["id"],set=unit["id"],p=q["part"],n=q["n"],g=group["id"],
                                  stem=q["stem"],opts={o["key"]:o["text"] for o in q["options"]},
                                  a=q["answer"],exp=q["explain"],imgs=[]))
extra_file = root / "references" / "extra_explanations.json"
extra = json.loads(extra_file.read_text()) if extra_file.is_file() else {}
for q in questions:
    if not q["exp"] and q["id"] in extra:
        q["exp"] = extra[q["id"]]
assert len({q["id"] for q in questions}) == len(questions)
for q in questions:
    assert q["a"] in q["opts"]
    if q.get("audio"):
        assert (target/"audio"/q["audio"]).is_file()
    for name in q["imgs"] + groups.get(q["g"], ["",[]])[1]:
        assert (target/"images"/name).is_file()
lost = [gid for gid,(text,imgs) in groups.items() if text.startswith("[原书") and not imgs]
assert not lost, f"placeholder materials without page image: {lost}"
(target/"bank.json").write_text(json.dumps(dict(questions=questions,groups=groups,sets=sets),ensure_ascii=False,separators=(",",":")))
split_bank(target)
print(f"{len(questions)} questions, {len(sets)} collections")
