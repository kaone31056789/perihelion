"""Turn the Solar System Scope maps (CC BY 4.0) into web-sized files.

python scripts/prepare_maps.py <folder with the original maps> public/maps
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
SRC, OUT = sys.argv[1:3]
os.makedirs(OUT, exist_ok=True)

# name: (file, saturation, rgb gain, also keep 8K). The maps are tuned to look vivid; these pull them to true colour.
MAPS = {
    'mercury': ('8k_mercury.jpg', 1, (1.03, 1, 0.95), True),
    'venus': ('4k_venus_atmosphere.jpg', 0.62, (1.03, 1, 0.94), False),
    'earth': ('8k_earth_daymap.jpg', 0.9, (1, 1, 1), True),
    'night': ('8k_earth_nightmap.jpg', 1, (1, 1, 1), False),
    'moon': ('8k_moon.jpg', 0.3, (1.02, 1, 0.97), False),
    'mars': ('8k_mars.jpg', 0.62, (1.04, 1.02, 0.86), True),
    'jupiter': ('8k_jupiter.jpg', 1.05, (1.07, 0.98, 0.86), False),
    'saturn': ('8k_saturn.jpg', 0.95, (1.02, 0.98, 0.88), False),
    'uranus': ('2k_uranus.jpg', 0.9, (0.98, 1.02, 1.02), False),
    'neptune': ('2k_neptune.jpg', 0.82, (0.95, 1.2, 0.98), False),
}


def save(img, name, q):
    img.save(os.path.join(OUT, name + '.webp'), quality=q, method=4)


def colour(item):
    name, (file, sat, gain, full) = item
    img = Image.open(os.path.join(SRC, file)).convert('RGB')
    a = np.asarray(img, np.float32)
    grey = (a @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
    img = Image.fromarray(np.clip((grey + (a - grey) * sat) * np.array(gain, np.float32), 0, 255).astype(np.uint8))
    if full:
        save(img, name + '-8k', 80)
    if img.width > 4096:
        img = img.resize((4096, 2048), Image.LANCZOS)
    save(img, name + '-4k', 84)
    save(img.resize((2048, 1024), Image.LANCZOS), name + '-2k', 82)


def grey(item):
    name, file = item
    img = Image.open(os.path.join(SRC, file)).convert('L')
    save(img.resize((4096, 2048), Image.LANCZOS), name + '-4k', 84)
    save(img.resize((2048, 1024), Image.LANCZOS), name + '-2k', 82)


def ring(_):
    img = Image.open(os.path.join(SRC, '8k_saturn_ring_alpha.png')).convert('RGBA')
    a = np.asarray(img, np.float32).mean(0, keepdims=True)
    tone = a[..., :3].mean(-1, keepdims=True)
    a[..., :3] = np.clip((tone + (a[..., :3] - tone) * 0.35) * [1.62, 1.46, 1.24], 0, 255)
    row = Image.fromarray(a.astype(np.uint8), 'RGBA').resize((4096, 1), Image.BOX)
    row.save(os.path.join(OUT, 'ring.png'))


def sky(_):
    # stars are drawn as sharp points in the scene, so keep only the soft glow of the Milky Way here
    img = Image.open(os.path.join(SRC, '8k_stars_milky_way.jpg')).convert('RGB').resize((2048, 1024), Image.BOX)
    # brighten sixfold before smoothing so the faint gradients do not band; the sky shader scales it back down
    img = img.filter(ImageFilter.MedianFilter(9)).point(lambda v: min(255, v * 6)).filter(ImageFilter.GaussianBlur(6))
    save(img.resize((1024, 512), Image.LANCZOS), 'sky', 96)


jobs = [(colour, i) for i in MAPS.items()] + [(grey, ('clouds', '8k_earth_clouds.jpg')), (grey, ('water', '8k_earth_specular_map.tif')), (ring, 0), (sky, 0)]
with ThreadPoolExecutor(5) as pool:
    list(pool.map(lambda j: j[0](j[1]), jobs))
total = 0
for f in sorted(os.listdir(OUT)):
    size = os.path.getsize(os.path.join(OUT, f))
    total += size
    print(f'{size / 1e6:6.2f} MB  {f}')
print(f'{total / 1e6:6.2f} MB  total')
