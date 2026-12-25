"""Prepare NASA's maps of the moons. Ground that no spacecraft has photographed is filled with matching terrain from the same moon.

python scripts/prepare_moonmaps.py <folder with the NASA library maps> <folder with the PIA maps> public/maps/moons [preview.png]
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
LIB, PIA, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
# name: (file, width, how much colour to keep, what blank ground looks like)
MOONS = {
    'dione': (f'{PIA}/PIA18434.jpg', 4096, 0.22, None), 'enceladus': (f'{PIA}/PIA18435.jpg', 4096, 0.4, None), 'iapetus': (f'{PIA}/PIA18436.jpg', 4096, 0.7, None),
    'mimas': (f'{PIA}/PIA18437.jpg', 4096, 0.22, None), 'rhea': (f'{PIA}/PIA18438.jpg', 4096, 0.22, None), 'tethys': (f'{PIA}/PIA18439.jpg', 4096, 0.22, None), 'triton': (f'{PIA}/PIA18668.jpg', 4096, 0.4, 'black'),
    'io': (f'{LIB}/io.jpg', 1440, 0.85, 'black'), 'europa': (f'{LIB}/europa.jpg', 1440, 1, None), 'ganymede': (f'{LIB}/ganymede.jpg', 1440, 1, None), 'callisto': (f'{LIB}/callisto.jpg', 1440, 1, 'pale'),
    'titan': (f'{LIB}/titan.jpg', 720, 0.55, None), 'charon': (f'{LIB}/charon.jpg', 720, 0.7, None), 'phobos': (f'{LIB}/phobos.jpg', 1440, 1, None), 'deimos': (f'{LIB}/deimos.jpg', 1440, 1, 'white'),
    'ariel': (f'{LIB}/ariel.jpg', 1440, 1, 'black'), 'miranda': (f'{LIB}/miranda.jpg', 1440, 1, 'black'), 'oberon': (f'{LIB}/oberon.jpg', 1440, 1, 'black'), 'titania': (f'{LIB}/titania.jpg', 1440, 1, 'black'), 'umbriel': (f'{LIB}/umbriel.jpg', 1440, 1, 'black'),
}


def blur(a, r):
    """Box blur, twice, that wraps left to right and mirrors at the poles."""
    a = a.astype(np.float64)
    for axis in (1, 0, 1, 0):
        pad = [(0, 0)] * a.ndim
        pad[axis] = (r + 1, r)
        c = np.cumsum(np.pad(a, pad, 'wrap' if axis else 'reflect'), axis)
        n = c.shape[axis]
        a = (np.take(c, range(2 * r + 1, n), axis) - np.take(c, range(0, n - 2 * r - 1), axis)) / (2 * r + 1)
    return a.astype(np.float32)


def work(item):
    name, (file, w, colour, blank) = item
    img = Image.open(file).convert('RGB').resize((w, w // 2), Image.LANCZOS)
    a = np.asarray(img, np.float32)
    h, k = w // 2, w / 1440
    lum = a @ np.array([0.3, 0.59, 0.11], np.float32)
    share = 1.0
    if blank:
        empty = (lum < 9).astype(np.float32) if blank == 'black' else ((blur(np.abs(lum - blur(lum, 2)), 10) < (8.2 if blank == 'pale' else 3.2)) & (lum > 190)).astype(np.float32)
        known = 1 - np.clip(blur(empty, int(7 * k)) * 3.2, 0, 1)
        good = known > 0.98
        share = good.mean()
        # split the picture into broad shading and fine terrain, and only borrow the terrain
        weight = blur(good.astype(np.float32), int(26 * k)) + 1e-3
        low = blur(a * good[..., None], int(26 * k)) / weight[..., None]
        mean = a[good].mean(0)
        fine = np.where(good[..., None], a - low, 0)
        fill, have = np.zeros_like(a), np.zeros((h, w), np.float32)
        for flip, roll, drop in [(1, 0.31, 0), (1, 0.62, 0), (0, 0.5, 0), (0, 0.27, 0), (0, 0.4, -0.26), (1, 0.7, 0.26), (0, 0.85, -0.3), (1, 0.05, 0), (0, 0.74, 0), (0, 0.15, -0.2)]:
            f, g = (fine[::-1], good[::-1]) if flip else (fine, good)
            f, g = np.roll(f, int(drop * h), 0), np.roll(g, int(drop * h), 0)
            f, g = np.roll(f, int(roll * w), 1), np.roll(g, int(roll * w), 1).astype(np.float32)
            g = np.clip((blur(g, int(9 * k)) - 0.62) * 3.4, 0, 1)
            take = g * (1 - have)
            fill += f * take[..., None]
            have += take
        rng = np.random.default_rng(len(name) * 7)
        soft = np.asarray(Image.fromarray(rng.normal(size=(9, 18)).astype(np.float32)).resize((w, h), Image.BICUBIC))[..., None]
        reach = np.clip(weight * 2.2, 0, 1)[..., None]
        base = low * reach + (mean * (1 + soft * 0.05)) * (1 - reach)
        a = a * known[..., None] + (base + fill) * (1 - known[..., None])
    grey = (a @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    a = grey + (a - grey) * colour
    a *= 158 / max(np.median(grey), 40) if name != 'iapetus' else 1.15
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    out.save(f'{OUT}/{name}.webp', quality=86, method=4)
    return name, out.resize((372, 186), Image.LANCZOS), round(share, 2), round(os.path.getsize(f'{OUT}/{name}.webp') / 1e6, 2)


ONLY = sys.argv[5].split(',') if len(sys.argv) > 5 else MOONS
with ThreadPoolExecutor(4) as pool:
    done = list(pool.map(work, [(k, v) for k, v in MOONS.items() if k in ONLY]))
sheet = Image.new('RGB', (5 * 376, 4 * 190), (60, 0, 60))
for i, (name, small, share, mb) in enumerate(done):
    print(f'{name}: {share:.0%} photographed, {mb} MB', end='; ')
    sheet.paste(small, (i % 5 * 376, i // 5 * 190))
print(round(sum(d[3] for d in done), 1), 'MB in all')
if len(sys.argv) > 4:
    sheet.save(sys.argv[4])
