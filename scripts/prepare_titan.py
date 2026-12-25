"""Titan's ground as Cassini saw it in infrared, all the way round.

PIA20016 has the colours but one side only; PIA21923 has six sides in other colours, drawn as seen from close up.
Each side is laid flat at the place where its features match its neighbours, then recoloured with the match
learned where the two pictures overlap.

python scripts/prepare_titan.py PIA20016.jpg PIA21923.jpg public/maps/moons/titan.webp [preview.png]
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

one, six = (np.asarray(Image.open(p).convert('RGB'), np.float32) for p in sys.argv[1:3])
rim = Image.fromarray(((six.max(2) > 60) * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(17)).filter(ImageFilter.GaussianBlur(4))
six = np.dstack([six, np.asarray(rim, np.float32) / 255])        # 4th channel: safely inside a disc
W, H, K, R = 2048, 1024, six.shape[1] / 1500, np.radians
lon = R((np.arange(W) + .5) / W * 360 - 180)[None]
lat = R(90 - (np.arange(H) + .5) / H * 180)[:, None]
# middle of each disc in the picture, then the longitude and latitude it faces
SIDES = [(297.5, 284.5, 66, -1), (729.5, 284, 140, 3), (1159.5, 284, -113, -7), (297.5, 717, -63.5, -3.5), (731.5, 716.5, -25.5, -3), (1160, 717, 22, -2)]


def flat(img, cx, cy, r, lon0, lat0, far):
    """One side as a flat map, and how squarely each point is seen. far: viewing distance in Titan radii."""
    d, a = lon - R(lon0), R(lat0)
    z = np.sin(lat) * np.sin(a) + np.cos(lat) * np.cos(a) * np.cos(d)
    k = np.sqrt(far * far - 1) / (far - z)
    x = np.clip(cx + r * np.cos(lat) * np.sin(d) * k, 0, img.shape[1] - 2)
    y = np.clip(cy - r * (np.sin(lat) * np.cos(a) - np.cos(lat) * np.sin(a) * np.cos(d)) * k, 0, img.shape[0] - 2)
    x0, y0 = x.astype(int), y.astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    out = (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy
    return out, np.clip((z - 1 / far) / (1 - 1 / far), 0, 1)[..., None]


def wide(a, r):
    """A soft blur that wraps round the globe."""
    small = a.reshape(H // 8, 8, W // 8, 8, -1).mean((1, 3))
    n = int(r / 8 * 3) + 1
    g = np.exp(-.5 * (np.arange(-n, n + 1) / (r / 8)) ** 2)
    small = sum(v * np.roll(small, i - n, 1) for i, v in enumerate(g)) / g.sum()
    tall = np.pad(small, ((n, n), (0, 0), (0, 0)), 'edge')
    small = sum(v * tall[i:i + H // 8] for i, v in enumerate(g)) / g.sum()
    return np.stack([np.asarray(Image.fromarray(small[..., c].astype(np.float32)).resize((W, H), Image.BICUBIC)) for c in range(small.shape[2])], -1)


total, sky = np.zeros((H, W, 3), np.float32), np.zeros((H, W, 1), np.float32)
for cx, cy, *at in SIDES:
    u, f = flat(six, cx * K, cy * K, 190 * K, *at, 2.5)
    f = np.clip(f - .06, 0, 1)                           # leave out the dark rim
    f = f ** 2.5 * u[..., 3:]
    total += u[..., :3] * f
    sky += f
known = np.clip(sky / .05, 0, 1)
known = known * known * (3 - 2 * known)
seen = np.clip(sky / .004, 0, 1)
near = whole = total / np.maximum(sky, 1e-6)
for r in (24, 60, 140):                                      # poles that no side shows: carry the nearest colours in, softly
    k = wide(seen, r)
    fill = wide(whole * seen, r) / np.maximum(k, 1e-3)
    m = np.clip(k * 3, 0, 1)
    near = fill if r == 24 else near * mask + fill * (1 - mask)
    mask = m if r == 24 else np.maximum(mask, m)
grain = (whole - wide(whole, 16)) * known                    # unseen ground borrows fine texture from elsewhere, so it is not a blur
grain *= np.clip(wide(known, 14) * 12 - 11, 0, 1)            # but not from along an edge
row = np.arange(H)
row = np.where(row < H // 4, H // 2 - row, np.where(row >= 3 * H // 4, 3 * H // 2 - 1 - row, row))
grain = np.roll(grain, W // 3, 1)[row]
whole = (whole * known + (near + grain * .8 * np.sqrt(np.cos(lat))[..., None]) * (1 - known)).astype(np.float32)

front, f = flat(one, 1001, 1001, 999, -25.4, 1, 200)
front = front / (.6 + .4 * np.sqrt(f))


def terms(c):
    r, g, b = np.moveaxis(c / 255, -1, 0)
    return np.stack([np.ones_like(r), r, g, b, r * r, g * g, b * b, r * g, r * b, g * b], -1)


ok = (f[..., 0] > .5) & (known[..., 0] > .9)
fit, *_ = np.linalg.lstsq(terms(whole[ok]), front[ok], rcond=None)
tuned = terms(whole) @ fit
k = np.clip((f - .35) / .4, 0, 1)
k = k * k * (3 - 2 * k) * .55                                # half its own colours in the middle, sharp detail from the six
out = np.clip(tuned * (1 - k) + front * k, 0, 255).astype(np.uint8)
Image.fromarray(out).save(sys.argv[3], quality=88, method=5)
if len(sys.argv) > 4:
    Image.fromarray(np.clip(np.vstack([whole[::2, ::2], front[::2, ::2] * (f[::2, ::2] > .05), out[::2, ::2]]), 0, 255).astype(np.uint8)).save(sys.argv[4])
