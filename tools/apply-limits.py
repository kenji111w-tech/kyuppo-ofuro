#!/usr/bin/env python3
"""tools/tune-report.js の さいごの 行（{"n":[落とせる数,★3,★2],…}）を js/stages.js に 書きこむ。
使い方: node tools/tune-report.js けっか… | tail -1 | python3 tools/apply-limits.py [ステージ番号,…（なければ ぜんぶ）]"""
import json, pathlib, re, sys
p = pathlib.Path(__file__).resolve().parent.parent / 'js' / 'stages.js'
new = {int(k): v for k, v in json.loads(sys.stdin.read()).items()}
only = set(int(x) for x in sys.argv[1].split(',')) if len(sys.argv) > 1 and sys.argv[1] else None
lines = p.read_text(encoding='utf-8').split('\n'); n = 0
pat = re.compile(r'^(\s+st\((?:G|TY|CH|BIG|SC|DR|OR|CK)\([^)]*\), )(\[[^\]]*\]|\d+)')
for i, l in enumerate(lines):
    m = pat.match(l)
    if not m: continue
    n += 1
    if n in new and (only is None or n in only) and new[n][0] > 0:
        lines[i] = l[:m.start(2)] + '[%d, %d, %d]' % tuple(new[n]) + l[m.end(2):]
p.write_text('\n'.join(lines), encoding='utf-8')
print('stages', n)
