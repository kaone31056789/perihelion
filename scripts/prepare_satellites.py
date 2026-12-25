"""Pack CelesTrak's list of active satellites into a small binary: python scripts/prepare_satellites.py <active.csv> public/maps/satellites.bin

Each satellite is seven 16-bit numbers: orbit size (Earth radii), eccentricity, inclination, node, perigee, anomaly, group.
Groups: 0 Starlink, 1 other low orbits, 2 navigation, 3 geostationary, 4 high and stretched orbits.
"""
import csv
import math
import sys
from collections import Counter
from datetime import datetime

import numpy as np

rows = list(csv.DictReader(open(sys.argv[1], encoding='utf8')))
when = [datetime.fromisoformat(r['EPOCH']) for r in rows]
base = max(when)
out, tally = [], Counter()
for r, t in zip(rows, when):
    n = float(r['MEAN_MOTION'])                       # turns a day
    a = (398600.4418 / (n * 2 * math.pi / 86400) ** 2) ** (1 / 3) / 6378.137
    e, inc = float(r['ECCENTRICITY']), float(r['INCLINATION'])
    m = (float(r['MEAN_ANOMALY']) + (base - t).total_seconds() / 86400 * n * 360) % 360
    name = r['OBJECT_NAME']
    if name.startswith('STARLINK'):
        g = 0
    elif 0.98 < n < 1.02 and e < 0.03:
        g = 3
    elif 1.6 < n < 2.3 and e < 0.05 and inc > 50:
        g = 2
    elif a < 1.45:
        g = 1
    else:
        g = 4
    tally[g] += 1
    if a < 8.5:
        q = lambda v, top: int(round(min(max(v / top, 0), 1) * 65535))
        out.append([q(a, 8.5), q(e, 1), q(inc, 180), q(float(r['RA_OF_ASC_NODE']), 360), q(float(r['ARG_OF_PERICENTER']), 360), q(m, 360), g])
np.array(out, '<u2').tofile(sys.argv[2])
print(len(rows), 'active', dict(tally), 'packed', len(out), 'as of', base.date())
