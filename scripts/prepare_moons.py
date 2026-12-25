"""Build src/moons.json from JPL's satellite tables (https://ssd.jpl.nasa.gov/sats/).

python scripts/prepare_moons.py <folder with elem.html, phys.html, disc.html> src/moons.json
"""
import html
import json
import re
import sys
from collections import Counter

SRC, OUT = sys.argv[1:3]


def rows(name):
    text = open(f'{SRC}/{name}.html', encoding='utf8').read()
    for row in re.findall(r'<tr.*?</tr>', text, re.S):
        cells = [re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', c))).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)]
        if cells:
            yield cells


def num(s):
    m = re.search(r'-?\d+\.?\d*(?:[eE][-+]?\d+)?', s.replace(',', ''))
    return float(m.group()) if m else None


radius = {k: num(c[j + 2]) for c in rows('phys') for j, k in enumerate(c[:5]) if k.isdigit() and len(c) > j + 2}
year, designation = {}, re.compile(r'S/\d{4} ?[A-Z] ?\d+')
for c in rows('disc'):
    if len(c) >= 4 and num(c[3]):
        for key in (c[1], *designation.findall(c[2])):
            if key:
                year[key.replace(' ', '')] = int(num(c[3]))

moons, seen = {}, set()
for c in rows('elem'):
    if len(c) < 14 or not c[0].isdigit():
        continue
    planet, name, code, frame = c[1].lower(), c[2], c[3], c[5].lower()
    if code in seen:
        continue
    seen.add(code)
    a, e, w, m, i, node, period = (num(v) for v in c[7:14])
    if not a or not period:
        print('skipped', c[:14])
        continue
    plain = re.sub(r'^S\/?(\d{4})[ _]([A-Z])[ _]?(\d+)$', r'S/\1 \2 \3', name)
    # name, distance km, eccentricity, argument, anomaly, inclination, node, period days, ecliptic frame?, radius km, year found
    moons.setdefault(planet, []).append([plain, round(a), e or 0, w or 0, m or 0, i or 0, node or 0, period, int('ecliptic' in frame), radius.get(code), year.get(plain.replace(' ', ''))])

for v in moons.values():
    v.sort(key=lambda r: r[1])
json.dump(moons, open(OUT, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
print({k: len(v) for k, v in moons.items()}, 'total', sum(map(len, moons.values())))
print('frames', Counter(r[8] for v in moons.values() for r in v), 'no year', sum(r[10] is None for v in moons.values() for r in v), 'with radius', sum(r[9] is not None for v in moons.values() for r in v))
for k, v in moons.items():
    print(k, [r[0] for r in v if (r[9] or 0) > 180], v[0], v[-1])
