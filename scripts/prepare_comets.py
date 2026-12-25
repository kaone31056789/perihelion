"""Get each comet's orbit at its next pass from JPL Horizons, which includes the pull of the planets.

python scripts/prepare_comets.py src/comets.json
"""
import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import date, timedelta

# designation: first guess at the date closest to the Sun (Horizons then gives the real one)
WANT = {
    '2P': '2027-02-10', 'C/2026 O1': '2027-07-18', '45P': '2027-08-20', '17P': '2028-01-30', '67P': '2028-05-01', '96P': '2028-05-22', 'C/2026 C1': '2028-11-06',
    '19P': '2028-12-06', '81P': '2029-05-12', '46P': '2030-01-20', '103P': '2030-04-01', '21P': '2031-10-01', 'C/2014 UN271': '2031-01-24', '55P': '2031-05-10', '8P': '2035-08-10', '1P': '2061-07-28',
}


def ask(des, day):
    end = (date.fromisoformat(day) + timedelta(days=1)).isoformat()
    q = {'format': 'json', 'COMMAND': f"'DES={des};CAP;NOFRAG'", 'OBJ_DATA': "'NO'", 'EPHEM_TYPE': "'ELEMENTS'", 'CENTER': "'500@10'", 'REF_PLANE': "'ECLIPTIC'", 'OUT_UNITS': "'AU-D'",
         'START_TIME': f"'{day}'", 'STOP_TIME': f"'{end}'", 'STEP_SIZE': "'1d'"}
    with urllib.request.urlopen('https://ssd.jpl.nasa.gov/api/horizons.api?' + urllib.parse.urlencode(q), timeout=40) as r:
        text = json.load(r).get('result', '')
    if '$$SOE' not in text:
        raise ValueError(text[-300:])
    name = re.search(r'Target body name:\s*(.+?)\s*(?:\{|\n)', text)[1]
    block = text.split('$$SOE')[1].split('$$EOE')[0]
    return name, {k: float(v) for k, v in re.findall(r'\b(EC|QR|IN|OM|W|Tp|PR)\s*=\s*([-+0-9.E]+)', block)[:7]}


out = {}
for des, day in WANT.items():          # one at a time, as the service asks
    try:
        name, el = ask(des, day)
        true = (date(2000, 1, 1) + timedelta(days=el['Tp'] - 2451544.5)).isoformat()
        name, el = ask(des, true)      # the orbit as it will be on the day itself
    except Exception as err:
        print(des, 'FAILED', str(err)[:160])
        continue
    tp = el['Tp'] - 2451545.0
    out[des] = {'q': round(el['QR'], 6), 'e': round(el['EC'], 7), 'incl': round(el['IN'], 4), 'node': round(el['OM'], 4), 'w': round(el['W'], 4), 'tp': round(tp, 3), 'years': round(el['PR'] / 365.25, 1) if el['PR'] < 1e6 else None}
    print(f"{(date(2000, 1, 1) + timedelta(days=tp + 0.5)).isoformat()}  {name:42s} q={out[des]['q']} e={out[des]['e']} i={out[des]['incl']} P={out[des]['years']}")
json.dump(out, open(sys.argv[1], 'w', encoding='utf8'), indent=1)
print(len(out), 'comets')
