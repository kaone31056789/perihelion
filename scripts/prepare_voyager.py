"""Pack both Voyagers' real flight paths (JPL Horizons vectors) and NASA's original photographs for the web.

python scripts/prepare_voyager.py <folder with v31a.txt ... and pics/> src/voyager.json public/photos
"""
import json
import sys

from PIL import Image

src, out, photos = sys.argv[1:4]
paths = {}
for craft in ('31', '32'):
    rows = []
    for part in 'ab':
        for line in open(f'{src}/v{craft}{part}.txt', encoding='utf8'):
            cells = line.split(',')
            if ' A.D. ' in line and len(cells) > 7:
                day = float(cells[0]) - 2451545.0
                x, y, z = (float(c) for c in cells[2:5])
                rows.append([round(day, 1), round(x, 4), round(z, 4), round(-y, 4)])   # the scene has "up" as its second axis
    # drop every point that a straight line between its neighbours already gives to within 0.004 of Earth's distance
    kept = [rows[0]]
    i = 0
    while i < len(rows) - 1:
        j = i + 1
        while j + 1 < len(rows):
            a, b = rows[i], rows[j + 1]
            worst = max(max(abs(a[k] + (b[k] - a[k]) * (r[0] - a[0]) / (b[0] - a[0]) - r[k]) for k in (1, 2, 3)) for r in rows[i + 1:j + 1])
            if worst > 0.004 or j - i > 40:
                break
            j += 1
        kept.append(rows[j])
        i = j
    paths['v1' if craft == '31' else 'v2'] = kept
    print(craft, len(rows), '->', len(kept), kept[0], kept[-1])
json.dump(paths, open(out, 'w', encoding='utf8'), separators=(',', ':'))

# name: NASA image, crop box as fractions (left, top, right, bottom)
PICS = {'v-redspot': ('PIA00014', None), 'v-swirls': ('PIA01384', None), 'v-crescent': ('PIA00335', None), 'v-io': ('PIA02254', None), 'v-saturn': ('PIA00400', None), 'v-titan': ('PIA01533', None), 'v-uranus': ('PIA18182', None), 'v-miranda': ('PIA18185', None),
        'v-neptune': ('PIA01492', None), 'v-triton': ('PIA00317', None), 'v-dot': ('PIA23645', None)}
for name, (pia, _) in PICS.items():
    im = Image.open(f'{src}/pics/{pia}.jpg').convert('RGB')
    side = min(im.size) if name not in ('v-saturn', 'v-triton') else max(im.size)
    # square pictures: trim the long side, or for the two tall and wide ones, set them on black
    if side == max(im.size) and im.size[0] != im.size[1]:
        sq = Image.new('RGB', (side, side)); sq.paste(im, ((side - im.size[0]) // 2, (side - im.size[1]) // 2))
    else:
        x, y = (im.size[0] - side) // 2, (im.size[1] - side) // 2
        sq = im.crop((x, y, x + side, y + side))
    if side > 1000:
        sq = sq.resize((1000, 1000), Image.LANCZOS)
    sq.save(f'{photos}/{name}.webp', quality=86, method=6)
    print(name, sq.size)
