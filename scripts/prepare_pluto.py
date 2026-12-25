"""Build the Pluto map. The side New Horizons saw up close is kept as photographed. The far side and the south, which it
saw only from a distance or not at all, are rebuilt: the real blurry colours, given ragged edges, relief and craters.

python scripts/prepare_pluto.py <pluto map image> public/maps [preview.png]
"""
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:3]
W, H = 4096, 2048
rng = np.random.default_rng(5)
lum_of = np.array([0.3, 0.59, 0.11], np.float32)

lon = (np.arange(W, dtype=np.float32) + 0.5) / W * 2 * np.pi
lat = (0.5 - (np.arange(H, dtype=np.float32) + 0.5) / H) * np.pi
P = np.stack([np.cos(lat)[:, None] * np.cos(lon), np.repeat(np.sin(lat)[:, None], W, 1), np.cos(lat)[:, None] * np.sin(lon)])
lattice = [(rng.random(64 ** 3).astype(np.float32) * 2 - 1) for _ in range(4)]
spins = [np.linalg.qr(rng.normal(size=(3, 3)))[0].astype(np.float32) for _ in range(13)]
pool = ThreadPoolExecutor(5)


def noise(freq, which=0):
    """Smooth noise on the sphere itself, so there are no seams or pinched poles."""
    grid, at = lattice[which % 4], 20.37 * (which + 1)
    R = spins[which % len(spins)]   # every layer is turned a different way, which hides the lattice
    ix, fx = [], []
    for k in range(3):
        q = (P[0] * R[k, 0] + P[1] * R[k, 1] + P[2] * R[k, 2]) * np.float32(freq) + np.float32(at + k * 7.1)
        i = np.floor(q)
        f = q - i
        fx.append(f * f * (3 - 2 * f))
        ix.append(i.astype(np.int32) & 63)
    x0, y0, z0 = ix[0] << 12, ix[1] << 6, ix[2]
    x1, y1, z1 = ((ix[0] + 1) & 63) << 12, ((ix[1] + 1) & 63) << 6, (ix[2] + 1) & 63

    def edge(x, y):
        a = grid.take(x + y + z0)
        return a + (grid.take(x + y + z1) - a) * fx[2]
    a = edge(x0, y0)
    a += (edge(x0, y1) - a) * fx[1]
    b = edge(x1, y0)
    b += (edge(x1, y1) - b) * fx[1]
    return a + (b - a) * fx[0]


def fbm(freq, n, which=0, fall=0.52, ridge=False):
    layers = [(freq * 2.03 ** k, which + k, fall ** k) for k in range(n) if freq * 2.03 ** k < 700]

    def one(layer):
        f, w, amp = layer
        v = noise(f, w)
        return (1 - 2 * np.abs(v) if ridge else v) * np.float32(amp)
    return sum(pool.map(one, layers)) / sum(a for _, _, a in layers)


def wrap_blur(a, s):
    """Gaussian blur that wraps left to right."""
    n = int(s * 3) + 1
    k = np.exp(-0.5 * (np.arange(-n, n + 1) / s) ** 2)
    k /= k.sum()
    b = sum(np.roll(a, o, 1) * np.float32(w) for o, w in zip(range(-n, n + 1), k))
    e = np.pad(b, [(n, n)] + [(0, 0)] * (a.ndim - 1), 'edge')
    return sum(e[n + o:n + o + a.shape[0]] * np.float32(w) for o, w in zip(range(-n, n + 1), k))


def sample(a, row, col):
    i, j = np.floor(row).astype(np.int32), np.floor(col).astype(np.int32)
    f, g = (row - i)[..., None], (col - j)[..., None]
    i2, j, j2 = np.minimum(i + 1, H - 1), j % W, (j + 1) % W
    return (a[i, j] * (1 - g) + a[i, j2] * g) * (1 - f) + (a[i2, j] * (1 - g) + a[i2, j2] * g) * f


src = np.asarray(Image.open(SRC).convert('RGB').resize((W, H), Image.LANCZOS), np.float32)
small = np.asarray(Image.open(SRC).convert('L'), np.float32)

# how much genuinely fine detail there is around each point
fine = wrap_blur(np.abs(small - wrap_blur(small, 1.3)), 16)
real = np.clip((fine - 1.3) / 1.6, 0, 1)
v, u = np.mgrid[0:small.shape[0], 0:small.shape[1]].astype(np.float32)
u, v = u / small.shape[1], v / small.shape[0]
step = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
near = step(0.17, 0.25, u) * step(0.70, 0.60, u) * step(0.03, 0.10, v) * step(0.64, 0.52, v + 0.10 * np.abs(u - 0.47))
keep = np.clip(np.maximum(near, real * near ** 0.4), 0, 1)
keep = np.asarray(Image.fromarray(wrap_blur(keep, 5).astype(np.float32)).resize((W, H), Image.BICUBIC)).clip(0, 1)
rag = fbm(5, 6, 1)
keep = step(0.30, 0.70, keep + rag * 0.55 * (4 * keep * (1 - keep)))[..., None]

# far side: blur away the smears, then sample through warped coordinates so every patch gets a fractal outline
tiny = np.asarray(Image.open(SRC).convert('RGB'), np.float32)
soft = np.asarray(Image.fromarray(np.clip(wrap_blur(tiny, 8), 0, 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32)
dx, dy = fbm(4.2, 8, 0, 0.6), fbm(4.2, 8, 2, 0.6)
row, col = np.mgrid[0:H, 0:W].astype(np.float32)
stretch = np.minimum(1 / np.maximum(np.cos(lat), 0.12), 6)[:, None]
r2, c2 = np.clip(row + dy * 190, 0, H - 1), col + dx * 190 * stretch
far = sample(soft, r2, c2)
lum = far @ lum_of
dark = step(176, 128, lum + fbm(8, 9, 3, 0.68) * 78)[..., None]         # where the tar-coloured plains are
graded = (src @ lum_of)[..., None]
graded = 128 + (graded + (src - graded) * 1.4 - 128) * 1.1
tone = graded @ lum_of
mine = keep[..., 0] > 0.95
tar_seen, ice_seen = np.median(graded[mine & (tone < 95)], 0), np.median(graded[mine & (tone > 185)], 0)
print('dark', tar_seen.round(), 'light', ice_seen.round())
ice = ice_seen.astype(np.float32) * 0.97 + fbm(2.3, 6, 1)[..., None] * np.array([26, 24, 22]) + fbm(3.1, 5, 2)[..., None] * np.array([-8, 2, 14])
tar = tar_seen.astype(np.float32) * (1.05 + fbm(7, 8, 0)[..., None] * 0.7)
mid = np.array([168, 134, 104], np.float32) * (1 + fbm(11, 6, 2)[..., None] * 0.25)
dust = step(-0.05, 0.42, fbm(3.4, 7, 3, 0.58))[..., None]
far = 0.2 * far + 0.8 * (ice * (1 - dust * 0.55) + mid * dust * 0.55)
far = far * (1 - dark) + (0.08 * far + 0.92 * tar) * dark
south = step(-0.62, -1.0, lat)[:, None, None]
far = far * (1 - south * 0.12)

# relief: rolling ground, ridges and craters from 10 km up to a few hundred
rough = step(-0.25, 0.35, fbm(2.6, 5, 5))                        # smooth plains here, broken hills there
height = fbm(7, 9, 0, 0.56) * 0.9 + (fbm(13, 8, 2, 0.6, True) - 0.5) * (0.25 + 1.15 * rough)
wob = fbm(26, 5, 4)
for _ in range(9000):
    size = 0.0034 * rng.random() ** -0.58
    if size > 0.1:
        continue
    y, a = rng.random() * 2 - 1, rng.random() * 2 * np.pi
    c = np.array([np.sqrt(1 - y * y) * np.cos(a), y, np.sqrt(1 - y * y) * np.sin(a)], np.float32)
    la, reach = np.arcsin(y), size * 1.7
    top, bottom = int(max(0, (0.5 - (la + reach) / np.pi) * H)), int(min(H, (0.5 - (la - reach) / np.pi) * H + 1))
    span = reach / max(np.cos(min(abs(la) + reach, 1.56)), 0.02)
    cols = np.arange(W) if span > 3 else np.arange(int((a - span) / (2 * np.pi) * W), int((a + span) / (2 * np.pi) * W) + 1) % W
    q = P[:, top:bottom][:, :, cols]
    d = np.sqrt(((q - c[:, None, None]) ** 2).sum(0)) / size * (1 + 0.2 * wob[top:bottom][:, cols])
    bowl = np.where(d < 1, (np.maximum(d, 0.42) ** 2 - 1) * 0.9, 0) + 0.5 * np.exp(-((d - 1) / 0.16) ** 2) + (0.28 * np.exp(-(d / 0.14) ** 2) if size > 0.03 else 0)
    height[np.ix_(range(top, bottom), cols)] += bowl * min(size * 24, 1.35) * (0.45 + 0.55 * rng.random())
gy, gx = np.gradient(height)
shade = np.clip((-gx / stretch * 0.8 + gy * 0.6) * 3.6, -0.6, 0.6)   # lit from the upper left, as in the photographed half
far = far * (1 + shade[..., None] * (0.62 + 0.25 * dark)) + np.clip(height, -1, 1)[..., None] * 5

# a little crispness and grain on the photographed side too, since it is enlarged about three times
sharpened = graded + (graded - np.asarray(Image.fromarray(np.clip(graded, 0, 255).astype(np.uint8)).resize((W // 5, H // 5), Image.BOX).resize((W, H), Image.BICUBIC), np.float32)) * 0.55
seen = sharpened * (1 + fbm(90, 5, 6, 0.7)[..., None] * 0.13)
out = far * (1 - keep) + seen * keep
g = (out @ lum_of)[..., None]
out = np.clip(g + (out - g) * 1.08, 0, 255).astype(np.uint8)
img = Image.fromarray(out)
img.save(f'{OUT}/pluto-4k.webp', quality=88, method=4)
img.resize((2048, 1024), Image.LANCZOS).save(f'{OUT}/pluto-2k.webp', quality=86, method=4)
if len(sys.argv) > 3:
    sheet = Image.new('RGB', (1500, 1130))
    sheet.paste(img.resize((1500, 750), Image.LANCZOS), (0, 0))
    sheet.paste(Image.fromarray((keep[..., 0] * 255).astype(np.uint8)).resize((750, 375)), (0, 755))
    sheet.paste(img.crop((3000, 900, 3750, 1275)), (750, 755))
    sheet.save(sys.argv[3])
print('done')
