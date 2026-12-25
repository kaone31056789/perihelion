"""Build the Pluto and Saturn maps and Saturn's fine ringlets.

python scripts/prepare_extra.py <pluto map image> <folder with the original maps> public/maps
"""
import os
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
PLUTO, SRC, OUT = sys.argv[1:4]
rng = np.random.default_rng(7)
W, H = 4096, 2048


def smooth(shape, size=(W, H)):
    """Smooth noise that wraps left to right, from -1 to 1."""
    h, w = shape
    a = rng.random((h, w), np.float32)
    a = np.concatenate([a, a, a], 1)
    img = Image.fromarray(a).resize((size[0] * 3, size[1]), Image.BICUBIC)
    return np.asarray(img)[:, size[0]:size[0] * 2] * 2 - 1


def octaves(h, w, n, fall=0.55):
    out, amp, total = 0, 1.0, 0
    for k in range(n):
        out = out + smooth((h << k, w << k)) * amp
        total += amp
        amp *= fall
    return out / total


def save(a, name):
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    img.save(f'{OUT}/{name}-4k.webp', quality=86, method=4)
    img.resize((2048, 1024), Image.LANCZOS).save(f'{OUT}/{name}-2k.webp', quality=84, method=4)


# Pluto: enlarge, deepen the colour a little, and add faint texture where New Horizons saw no detail ------
p = Image.open(PLUTO).convert('RGB')
print('pluto source', p.size)
small = np.asarray(p, np.float32)
a = np.asarray(p.resize((W, H), Image.LANCZOS), np.float32)
grey = small @ np.array([0.3, 0.59, 0.11], np.float32)
edge = np.hypot(*np.gradient(grey))
sharp = np.asarray(Image.fromarray(edge).resize((64, 32), Image.BOX).resize((W, H), Image.BICUBIC))
blank = np.clip(1 - sharp / 5.0, 0, 1)[..., None]
grain = octaves(24, 48, 5)[..., None]
lum = (a @ np.array([0.3, 0.59, 0.11], np.float32))[..., None]
a = lum + (a - lum) * 1.45
a = 128 + (a - 128) * 1.12
a *= 1 + grain * (0.04 + 0.12 * blank * np.clip((205 - lum) / 60, 0, 1))
# the lowest latitudes were in polar night and are flat grey in the source: carry on the tone above them
south = np.clip((np.arange(H) / H - 0.70) / 0.14, 0, 1)[:, None, None]
a = a * (1 - south * 0.18) + np.array([196, 172, 146]) * south * 0.18 + octaves(10, 20, 6)[..., None] * 13 * south
save(a, 'pluto')

# Saturn: keep the photographed colour of each band, raise the contrast and stir the edges -------------------
s = np.asarray(Image.open(os.path.join(SRC, '8k_saturn.jpg')).convert('RGB').resize((W, H), Image.LANCZOS), np.float32)
row = s.mean(1)
kernel = np.hanning(321)
kernel /= kernel.sum()
wide = np.stack([np.convolve(np.pad(row[:, c], 160, 'edge'), kernel, 'valid') for c in range(3)], 1)
row = wide + (row - wide) * 2.3
v = np.linspace(0, 1, H)
fine = sum(np.interp(v, np.linspace(0, 1, n), rng.random(n) * 2 - 1) * g for n, g in ((18, 1.0), (46, 0.8), (120, 0.5), (420, 0.28)))
tan, cream = np.array([0.80, 0.63, 0.46]), np.array([1.06, 1.03, 0.97])
belts = np.clip(fine * 0.5 + 0.5, 0, 1)[:, None]
row = row * (tan * (1 - belts) + cream * belts) ** 0.95
lat = np.abs(v - 0.5) * 2
warp = octaves(26, 9, 7, 0.62) * 30 + octaves(120, 40, 5, 0.62) * 15
warp *= (0.35 + 0.65 * np.abs(np.interp(v, np.linspace(0, 1, 24), rng.random(24))))[:, None] * np.clip(1.25 - lat, 0, 1)[:, None]
y = np.clip(np.arange(H)[:, None] + warp, 0, H - 1.001)
i, f = y.astype(int), (y % 1)[..., None]
out = row[i] * (1 - f) + row[i + 1] * f
out *= 1 + octaves(220, 14, 4)[..., None] * 0.09
g = (out @ np.array([0.3, 0.59, 0.11]))[..., None]
out = (g + (out - g) * 0.72) * np.array([1.05, 0.98, 0.87])
save(out, 'saturn')

# Rings: real opacity and gaps from the map, plus the thousands of narrow ringlets it is too coarse to show ----
r = np.asarray(Image.open(os.path.join(SRC, '8k_saturn_ring_alpha.png')).convert('RGBA'), np.float32).mean(0)
r = np.stack([np.interp(np.linspace(0, 1, 8192), np.linspace(0, 1, len(r)), r[:, c]) for c in range(4)], 1)
x = np.linspace(0, 1, 8192)
lets = sum(np.interp(x, np.linspace(0, 1, n), rng.random(n) * 2 - 1) * g for n, g in ((90, 0.5), (260, 0.8), (700, 1.0), (1900, 0.8), (4200, 0.5))) / 1.9
tone = r[:, :3].mean(1)
tone = np.clip(128 + (tone - 100) * 1.7, 24, 240) * (1 + lets * 0.34)
warm = np.clip(np.interp(x, np.linspace(0, 1, 40), rng.random(40)), 0, 1)[:, None]
rgb = tone[:, None] * (np.array([1.12, 0.86, 0.58]) * warm + np.array([1.10, 0.96, 0.78]) * (1 - warm))
alpha = np.clip(r[:, 3] * (1 + lets * 0.3), 0, 252)
img = np.dstack([np.clip(rgb, 0, 255)[None], alpha[None, :, None]]).astype(np.uint8)
Image.fromarray(img, 'RGBA').save(f'{OUT}/ring.png')
for n in ('pluto-4k.webp', 'pluto-2k.webp', 'saturn-4k.webp', 'ring.png'):
    print(n, round(os.path.getsize(f'{OUT}/{n}') / 1e6, 2), 'MB')
sheet = Image.new('RGB', (1500, 780))
sheet.paste(Image.open(f'{OUT}/pluto-4k.webp').resize((750, 375)), (0, 0))
sheet.paste(Image.open(f'{OUT}/saturn-4k.webp').resize((750, 375)), (750, 0))
bar = Image.open(f'{OUT}/ring.png').resize((1500, 1), Image.BOX).resize((1500, 400))
sheet.paste(bar, (0, 380), bar)
if len(sys.argv) > 4:
    sheet.save(sys.argv[4])
