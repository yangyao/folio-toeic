#!/usr/bin/env python3
"""生成 site/data/phrases.json（核心词组）。

数据源：Hugging Face 数据集 kknono668/toeic-vocab-tw（CC BY-SA 4.0），
过滤多词词组（≥2 个英文单词）且星级 ≥4 的词条，繁体转简体后按主题分块。

用法：
    .venv/bin/python tools/build_phrases.py            # 已有源文件时直接构建
    .venv/bin/python tools/build_phrases.py --fetch    # 缺源文件时先从镜像下载

源文件缓存在 references/phrases-source/（gitignored）。重建是确定性的：
同源文件必产出同结果，构建完成后把 site/data/phrases.json 一并提交。
"""

import hashlib
import json
import re
import sys
import urllib.request
from pathlib import Path

from opencc import OpenCC

ROOT = Path(__file__).resolve().parent.parent
SRC_PATH = ROOT / "references/phrases-source/toeic_vocabulary.json"
OUT_PATH = ROOT / "site/data/phrases.json"
SRC_URLS = [
    "https://hf-mirror.com/datasets/kknono668/toeic-vocab-tw/resolve/main/data/toeic_vocabulary.json",
    "https://huggingface.co/datasets/kknono668/toeic-vocab-tw/resolve/main/data/toeic_vocabulary.json",
]
SRC_SHA256 = "b483eb18113a82da288f1ed943adbde38a8070cdcef3055f2a4231c717d6511a"
SRC_SIZE = 22_623_673

MIN_STAR = 4          # 只收 5★（核心高频）与 4★（常见重要）
MIN_WORDS = 2         # 只收多词词组
CHUNK = 60            # 单主题上限（学习轮次 = 整组，过大会拖垮一轮）

t2s = OpenCC("t2s")


def fetch_source() -> None:
    SRC_PATH.parent.mkdir(parents=True, exist_ok=True)
    last_err = None
    for url in SRC_URLS:
        try:
            print(f"下载源数据：{url}")
            with urllib.request.urlopen(url, timeout=120) as r:
                data = r.read()
            SRC_PATH.write_bytes(data)
            return
        except Exception as err:  # noqa: BLE001 - 逐个镜像尝试
            last_err = err
            print(f"  失败：{err}")
    raise SystemExit(f"所有镜像均下载失败：{last_err}")


def check_source(raw: bytes) -> None:
    if len(raw) != SRC_SIZE:
        raise SystemExit(f"源文件大小不符：{len(raw)} != {SRC_SIZE}")
    digest = hashlib.sha256(raw).hexdigest()
    if digest != SRC_SHA256:
        raise SystemExit(f"源文件 SHA-256 不符：{digest} != {SRC_SHA256}")
    print(f"源文件校验通过：{SRC_PATH.name}（{len(raw)} 字节，SHA-256 一致）")


def clean_term(term: str) -> str:
    term = re.sub(r"\s+", " ", term).strip()
    return term.rstrip(".").strip()  # 去掉句末句点（如 "I have no idea."）


def main() -> None:
    if "--fetch" in sys.argv and not SRC_PATH.exists():
        fetch_source()
    if not SRC_PATH.exists():
        raise SystemExit(f"缺少源文件 {SRC_PATH}；先运行 --fetch 或手动放置。")
    raw = SRC_PATH.read_bytes()
    check_source(raw)
    dataset = json.loads(raw)

    cc = t2s.convert
    picked: dict[str, dict] = {}
    for entry in dataset:
        if entry.get("star_rating", 0) < MIN_STAR:
            continue
        term = clean_term(entry.get("english_word", ""))
        if len(re.findall(r"[A-Za-z]+", term)) < MIN_WORDS or not term:
            continue
        zh = cc(entry.get("chinese_definition", "").strip())
        if not zh:
            continue
        key = re.sub(r"[^a-z0-9]+", "", term.lower())
        if key in picked:  # 规范化后去重
            continue
        pos = entry.get("parts_of_speech") or []
        examples = entry.get("examples") or []
        picked[key] = {
            "term": term,
            "type": "/".join(pos) if pos else "phrase",
            "zh": zh,
            "star": entry["star_rating"],
            "topic": cc(entry.get("category", "").strip()) or "其他",
            "ex": (examples[0].get("english") or "").strip() if examples else "",
        }

    # 主题按词条数降序；同主题内按星级降序、词条字典序，保证分块顺序稳定
    entries = list(picked.values())
    by_topic: dict[str, list[dict]] = {}
    for e in entries:
        by_topic.setdefault(e["topic"], []).append(e)
    for items in by_topic.values():
        items.sort(key=lambda e: (-e["star"], e["term"].lower()))
    topics_sorted = sorted(by_topic.items(), key=lambda kv: (-len(kv[1]), kv[0]))

    topics: list[dict] = []
    words: list[dict] = []
    for t_index, (topic, items) in enumerate(topics_sorted, 1):
        count = -(-len(items) // CHUNK)  # ceil，块数尽量少且每块 <= CHUNK
        base, extra = divmod(len(items), count)
        sizes = [base + (1 if i < extra else 0) for i in range(count)]
        chunks, offset = [], 0
        for size in sizes:
            chunks.append(items[offset:offset + size])
            offset += size
        for c_index, chunk in enumerate(chunks, 1):
            title = topic if len(chunks) == 1 else f"{topic} {c_index}"
            topics.append({"id": f"p{t_index:02d}{c_index:02d}", "title": title})
            for e in chunk:
                words.append({
                    "id": f"ph{len(words) + 1:04d}",
                    "term": e["term"],
                    "type": e["type"],
                    "topic": title,
                    "zh": e["zh"],
                    "ex": e["ex"],
                })

    # 防回归断言
    assert len(words) > 0 and len(topics) > 0, "词组数据为空"
    ids = [w["id"] for w in words]
    assert len(ids) == len(set(ids)), "词条 ID 不唯一"
    keys = [re.sub(r"[^a-z0-9]+", "", w["term"].lower()) for w in words]
    assert len(keys) == len(set(keys)), "词条（规范化后）不唯一"
    assert all(len(re.findall(r"[A-Za-z]+", w["term"])) >= MIN_WORDS for w in words), "混入单词词条"
    assert all(len(ws) <= CHUNK for ws in
               [[w for w in words if w["topic"] == t["title"]] for t in topics]), "主题超上限"
    assert all(w["zh"] and w["topic"] for w in words), "释义或主题为空"
    assert not any(t["title"] != t["title"].strip() for t in topics), "主题名含首尾空白"

    out = {
        "meta": {
            "source": "kknono668/toeic-vocab-tw (Hugging Face)",
            "license": "CC BY-SA 4.0",
            "filter": f"multi-word (>= {MIN_WORDS} english words), star >= {MIN_STAR}, chunk <= {CHUNK}/topic",
            "source_sha256": SRC_SHA256,
        },
        "topics": topics,
        "words": words,
    }
    OUT_PATH.write_text(json.dumps(out, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"生成 {OUT_PATH.relative_to(ROOT)}：{len(topics)} 个主题 / {len(words)} 条词组")
    for t in topics:
        n = sum(1 for w in words if w["topic"] == t["title"])
        print(f"  {n:>4}  {t['title']}")


if __name__ == "__main__":
    main()
