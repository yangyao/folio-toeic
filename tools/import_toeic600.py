"""Merge the TOEIC 600 word skeleton with generated Chinese meanings into site/data/toeic600.json."""
import json

words = json.load(open('tools/toeic600_words.json'))
zh = json.load(open('tools/toeic600_zh.json'))

filled = 0
for w in words['words']:
    entry = zh.get(w['id']) or {}
    w['zh'] = entry.get('zh', '')
    w['ex'] = entry.get('ex', '')
    filled += bool(w['zh'] and w['ex'])

missing = [w['id'] for w in words['words'] if not (w['zh'] and w['ex'])]
assert not missing, f'missing zh/ex for: {missing[:10]}'

json.dump(words, open('site/data/toeic600.json', 'w'), ensure_ascii=False)
print(f'{len(words["words"])} words, {filled} with zh+ex across {len(words["topics"])} topics')
