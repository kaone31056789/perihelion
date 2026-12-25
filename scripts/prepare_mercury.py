"""Colour Mercury with NASA's MESSENGER spectral view (PIA19419): four globes, a quarter turn apart, unwrapped onto the crater map.

python scripts/prepare_mercury.py PIA19419.jpg 8k_mercury.jpg public/maps
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
W, H = 4096, 2048
sheet = np.asarray(Image.open(sys.argv[1]).convert('RGB'), np.float32)
base = Image.open(sys.argv[2]).convert('RGB')
GLOBES = {270: (0, 0), 0: (0, 1), 90: (1, 0), 180: (1, 1)}   # centre longitude, degrees east: (row, column)


def unwrap(w, h, power=6):
    lon = np.radians((np.arange(w) + .5) / w * 360 - 180)[None]
    lat = np.radians(90 - (np.arange(h) + .5) / h * 180)[:, None]
    out, total = np.zeros((h, w, 3), np.float32), np.zeros((h, w, 1), np.float32)
    for centre, (row, col) in GLOBES.items():
        d = lon - np.radians(centre)
        x = np.clip(625 + 622 * np.cos(lat) * np.sin(d), 1, 1247)
        y = np.clip(625 - 622 * np.sin(lat) * np.ones_like(d), 1, 1247)
        x0, y0 = x.astype(int), y.astype(int)
        fx, fy = (x - x0)[..., None], (y - y0)[..., None]
        g = sheet[row * 1250:(row + 1) * 1250, col * 1250:(col + 1) * 1250]
        s = (g[y0, x0] * (1 - fx) + g[y0, x0 + 1] * fx) * (1 - fy) + (g[y0 + 1, x0] * (1 - fx) + g[y0 + 1, x0 + 1] * fx) * fy
        k = (np.clip(np.cos(d), 0, 1) ** power * np.ones_like(lat))[..., None]
        out += s * k
        total += k
    return out / np.maximum(total, 1e-6)


def blur(a, r):
    return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)


def detail(a, r):
    g = a @ np.array([.3, .59, .11], np.float32)
    return g - blur(g, r)


if __name__ == '__main__':
    small = np.asarray(base.resize((2048, 1024), Image.LANCZOS), np.float32)
    if len(sys.argv) > 4:                                   # check: how well do craters line up, and at which shift?
        a, b = detail(unwrap(2048, 1024), 6), detail(small, 6)
        a, b = a[250:774], b[250:774]
        c = np.fft.irfft2(np.fft.rfft2(a) * np.conj(np.fft.rfft2(b)))
        c /= a.std() * b.std() * a.size
        dy, dx = np.unravel_index(c.argmax(), c.shape)
        print('best match %.3f at shift x %d y %d; typical %.3f' % (c.max(), dx, dy, c.std()))
        Image.fromarray(np.clip(np.vstack([unwrap(1600, 800), np.asarray(base.resize((1600, 800)), np.float32)]), 0, 255).astype(np.uint8)).save(sys.argv[4])
        sys.exit()

    # NASA's colour, softened a touch where it is only noise, with the craters' own fine shading laid back on top
    colour = Image.fromarray(np.clip(unwrap(W, H), 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    for size, name, q, r in ((8192, '8k', 82, 14), (4096, '4k', 84, 7), (2048, '2k', 82, 3.5)):
        rgb = np.asarray(colour.resize((size, size // 2), Image.LANCZOS), np.float32)
        fine = detail(np.asarray(base.resize((size, size // 2), Image.LANCZOS), np.float32), r)[..., None]
        Image.fromarray(np.clip(rgb * (1 + fine / 90), 0, 255).astype(np.uint8)).save(f'{sys.argv[3]}/mercury-{name}.webp', quality=q, method=4)
