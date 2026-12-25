"""Draw the little planet icons for the menu as one strip: python scripts/prepare_icons.py public/maps <8k_sun.jpg>"""
import sys

import numpy as np
from PIL import Image

OUT, N, SS = sys.argv[1], 96, 4
n = N * SS
y, x = np.mgrid[0:n, 0:n].astype(np.float32)
x, y = (x + .5) / n * 2 - 1, 1 - (y + .5) / n * 2


def ball(rgb, r=.86, lon=.5, lit=True, tilt=0.0):
    px, py = x / r, y / r
    rr = px * px + py * py
    pz = np.sqrt(np.clip(1 - rr, 0, 1))
    qx, qy = px * np.cos(tilt) - py * np.sin(tilt), px * np.sin(tilt) + py * np.cos(tilt)
    h, w = rgb.shape[:2]
    u = ((np.arctan2(qx, pz) / (2 * np.pi) + lon) % 1 * (w - 1)).astype(int)
    v = np.clip((.5 - np.arcsin(np.clip(qy, -1, 1)) / np.pi) * (h - 1), 0, h - 1).astype(int)
    c = rgb[v, u].astype(np.float32) / 255
    if lit:
        c = c * np.clip((-.55 * px + .35 * py + .76 * pz) * 1.35 + .04, .03, 1.4)[..., None]
    return np.dstack([np.clip(c, 0, 1), (rr <= 1).astype(np.float32)])


def tex(name):
    return np.asarray(Image.open(f'{OUT}/{name}-2k.webp').convert('RGB'))


def over(a, b):
    k = b[..., 3:]
    return np.dstack([a[..., :3] * (1 - k) + b[..., :3] * k, np.maximum(a[..., 3], b[..., 3])])


def ringed(planet, r, colour, inner, outer, squash, tilt):
    px, py = x * np.cos(tilt) - y * np.sin(tilt), (x * np.sin(tilt) + y * np.cos(tilt)) / squash
    d = np.hypot(px, py) / r
    band = ((d > inner) & (d < outer) & (abs(d - 1.98) > .04)).astype(np.float32)
    ring = np.dstack([np.ones_like(x) * c for c in colour] + [band])
    front = ring.copy()
    front[..., 3] *= (py < 0)
    return over(over(ring, planet), front)


pluto = np.full((256, 512, 3), (196, 168, 140), np.uint8)
gy, gx = np.mgrid[0:256, 0:512]
pluto[((gx - 270) / 60) ** 2 + ((gy - 118) / 42) ** 2 < 1] = (244, 232, 214)
pluto[(gy > 150) & (gy < 185)] = (120, 78, 58)

belt = np.zeros((n, n, 4), np.float32)
for cx, cy, r, g in [(-.45, .3, .3, .62), (.38, .42, .19, .5), (.1, -.32, .38, .56), (-.62, -.45, .14, .5), (.68, -.12, .15, .6)]:
    ang = np.arctan2(y - cy, x - cx)
    d = np.hypot(x - cx, y - cy) / (r * (1 + .13 * np.sin(ang * 3 + cx * 9) + .07 * np.sin(ang * 5 + cy * 7)))
    shade = np.clip(g * (1.1 - ((x - cx) * .9 - (y - cy) * .6) / r * .6), .1, 1)
    belt = over(belt, np.dstack([shade, shade * .92, shade * .82, (d < 1).astype(np.float32)]))

d = np.hypot(x, y)
glow = np.exp(-((d - .56) / .09) ** 2)
disc = np.exp(-((y + .02) / .06) ** 2) * (abs(x) < .95) * np.clip((.95 - abs(x)) * 3, 0, 1)
a = np.clip(glow + disc, 0, 1)
hole = np.dstack([np.ones_like(x), .74 + .2 * a, .42 + .4 * a, a])
hole = over(np.dstack([np.zeros((n, n, 3), np.float32), (d < .5).astype(np.float32)]), hole)

icons = [ball(np.asarray(Image.open(sys.argv[2]).convert('RGB')), lit=False), ball(tex('mercury'), lon=.25), ball(tex('venus')), ball(tex('earth'), lon=.55), ball(tex('moon'), r=.7), ball(tex('mars'), lon=.35), belt, ball(tex('jupiter'), lon=.4),
         ringed(ball(tex('saturn'), r=.46), .46, (.8, .7, .54), 1.25, 2.1, .32, -.35), ball(tex('uranus'), tilt=1.5), ball(tex('neptune')), ball(pluto), hole]
strip = np.concatenate(icons, 1)
Image.fromarray((np.clip(strip, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((N * len(icons), N), Image.LANCZOS).save(f'{OUT}/icons.webp', quality=90)
