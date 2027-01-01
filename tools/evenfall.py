"""Paint Evenfall, the sky of the last fight.

A sea of cloud seen from above every city, with the evening star low over it
and the long exposure of a whole night turning around her. The five places the
ladder climbs through stand up out of the cloud. Everything is drawn here from
numbers, so there is no source picture to keep.

    python3 tools/evenfall.py            # writes public/art/evenfall.webp and its thumbnail
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

DRAFT = '--draft' in sys.argv
S = 1 if DRAFT else 2        # supersampling
W, H = 2172 * S, 724 * S
HORIZON = int(H * 0.54)
STAR = (int(W * 0.5), int(H * 0.33))
rng = np.random.default_rng(1913)


def hexed(c):
    return np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float) / 255


def ramp(t, stops):
    """Piecewise colours along t, eased between stops so no band shows an edge."""
    at = np.array([s[0] for s in stops], float)
    col = np.array([hexed(s[1]) for s in stops])
    return np.stack([np.interp(t, at, col[:, k]) for k in range(3)], -1)


def noise(w, h, cells_x, cells_y, octaves=5, seed=0):
    """Value noise that wraps across the picture."""
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        cx, cy = cells_x << o, max(1, cells_y << o)
        grid = r.random((cy + 2, cx)).astype(np.float32)
        x = np.arange(w) * cx / w
        y = np.arange(h) * cy / h
        xi, yi = x.astype(int), y.astype(int)
        fx, fy = x - xi, y - yi
        fx, fy = fx * fx * (3 - 2 * fx), (fy * fy * (3 - 2 * fy))[:, None]
        a, b = grid[yi][:, xi % cx], grid[yi][:, (xi + 1) % cx]
        c, d = grid[yi + 1][:, xi % cx], grid[yi + 1][:, (xi + 1) % cx]
        out += amp * ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy)
        total += amp
        amp *= 0.5
    return out / total


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
# Nearest way round to the star, since the picture closes on itself.
dx = (xx - STAR[0] + W / 2) % W - W / 2
dy = yy - STAR[1]
away = np.hypot(dx, dy) / H

# ---- the sky -------------------------------------------------------------
t = yy / HORIZON
base = ramp(t, [
    (0.0, '#0f1040'), (0.22, '#1f1a63'), (0.44, '#4a2b8c'), (0.62, '#8f3f9c'),
    (0.77, '#d9588f'), (0.89, '#ff8f7c'), (1.0, '#ffd08a'),
])
# It is warmest under the star and already night on the far side.
far = np.clip(np.abs(dx) / (W / 2), 0, 1)
night = ramp(t, [
    (0.0, '#080a2c'), (0.4, '#171852'), (0.7, '#3b2a7c'), (0.9, '#7a4496'), (1.0, '#c9719c'),
])
k = (np.clip((far - 0.12) / 0.82, 0, 1) ** 1.25)[..., None]
img = base * (1 - k) + night * k

# High cirrus, combed away from the star, in two flat painted tones.
comb = noise(W, H, 10, 22, 5, 11)
warp = noise(W, H, 6, 6, 4, 12)
streak = noise(W, H, 5, 44, 5, 13)
veil = np.clip((streak * 0.62 + comb * 0.38 + 0.22 * (warp - 0.5) - 0.545) * 7.5, 0, 1)
veil *= np.clip((t - 0.1) * 2.4, 0, 1) * np.clip((1.02 - t) * 5, 0, 1)
tint = ramp(t, [(0, '#3d3590'), (0.45, '#a653ad'), (0.75, '#ff8fa0'), (1, '#ffe2ab')])
img = img * (1 - 0.62 * veil[..., None]) + tint * (0.62 * veil[..., None])
edge = np.clip(1 - np.abs(veil - 0.5) * 3.2, 0, 1) * np.clip((t - 0.3) * 1.6, 0, 1)
img += (0.13 * edge * (1 - 0.6 * far))[..., None] * hexed('#ffd9b0')

# ---- a whole night of stars about the one that holds still ----------------
angle = (np.arctan2(dy, dx) / (2 * np.pi)) % 1
r = away * 74
ring = np.floor(r).astype(int)
top = int(ring.max()) + 1
glow_sum = np.zeros((H, W, 3), np.float32)
for layer in range(2):
    lr = np.random.default_rng(40 + layer)
    count = lr.integers(3, 8, top)
    shift, span = lr.random(top), lr.uniform(0.18, 0.66, top)
    bright = lr.random(top) ** 1.7
    hue = lr.random(top)
    where = (angle * count[ring] + shift[ring]) % 1
    arc = np.where(where < span[ring], (where / span[ring]) ** 1.15, 0)
    off = lr.uniform(0.28, 0.72, top)
    width = lr.uniform(0.05, 0.1, top)
    line = np.clip(1 - np.abs(r - ring - off[ring]) / width[ring], 0, 1)
    light = arc * line * (0.25 + 0.75 * bright[ring])
    cool, warm = hexed('#b9c0ff'), hexed('#ffdcb0')
    col = cool[None, None] * (1 - hue[ring][..., None]) + warm[None, None] * hue[ring][..., None]
    glow_sum += (light[..., None] * col).astype(np.float32)
# They drown in the last light near the horizon and close to the star.
seen = np.clip((1.0 - t) * 3.1, 0, 1) * np.clip((away - 0.085) * 9, 0, 1) * (0.62 + 0.3 * far)
img += glow_sum * (seen * (1 - 0.5 * veil))[..., None]


# ---- what stands above the cloud -----------------------------------------
def silhouette(draw_on, tone, rim, blur=0.0, haze=0.0, lit=1):
    """Draw a mask with PIL, then wash it in with a lit edge toward the star."""
    global img
    mask = Image.new('L', (W, H), 0)
    draw_on(ImageDraw.Draw(mask))
    if blur:
        mask = mask.filter(ImageFilter.GaussianBlur(blur * S))
    m = np.asarray(mask, np.float32) / 255
    shifted = np.roll(m, -lit * 2 * S, 1) * np.roll(m, S, 0)
    edge = np.clip(m - shifted, 0, 1)
    low = np.clip((yy - HORIZON + 0.14 * H) / (0.17 * H), 0, 1)
    body = hexed(tone) * (1 - haze) + img * haze
    body = body * (1 - 0.66 * low[..., None]) + ramp(t, [(0, '#8f3f9c'), (1, '#ffa68c')]) * (0.66 * low[..., None])
    img = img * (1 - m[..., None]) + body * m[..., None]
    img += (edge * 0.85)[..., None] * hexed(rim)


def px(u, v):
    """u across the picture, v in picture heights above the horizon."""
    return (u * W, HORIZON - v * H)


def peak(u, tall, wide, seed, d, rough=0.5):
    r = np.random.default_rng(seed)
    pts = []
    for side in (-1, 1):
        n = 26
        run = []
        for i in range(n + 1):
            f = i / n
            h = tall * (1 - f) ** 1.28
            j = (r.random() - 0.5) * tall * 0.13 * rough * np.sin(np.pi * f) ** 0.5 if 0 < i < n else 0
            run.append(px(u + side * wide * f, h + j - 0.02))
        pts += run[::-1] if side < 0 else run[1:]
    d.polygon(pts, fill=255)


def ranges(d):
    r = np.random.default_rng(5)
    for i in range(34):
        u = i / 34 + r.uniform(-0.012, 0.012)
        for shift in (-1, 0, 1):
            peak(u + shift, r.uniform(0.018, 0.06), r.uniform(0.02, 0.05), 100 + i, d)


silhouette(ranges, '#8a4a9c', '#ffbf9a', haze=0.5)


def summit(d):
    peak(0.245, 0.262, 0.118, 7, d, 0.8)
    peak(0.196, 0.135, 0.075, 8, d, 0.9)
    peak(0.303, 0.15, 0.07, 9, d, 0.9)


silhouette(summit, '#4b3486', '#ffc6a0', haze=0.16)


# Snow on the lit shoulders of the mountain.
def snow():
    global img
    mask = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(mask)
    summit(d)
    m = np.asarray(mask, np.float32) / 255
    cx = 0.245 * W
    rise = (HORIZON - yy) / H
    ridge = noise(W, H, 150, 34, 5, 21)
    lean = (xx - cx) / W
    lit = (0.62 * ridge + 0.19 + lean * 9.5 * np.clip(1.3 - rise * 3, 0.2, 1)) > 0.5
    cap = np.clip((rise - 0.075 - 0.09 * (ridge - 0.5)) * 26, 0, 1)
    paint = np.where(lit[..., None], hexed('#ffc9b4'), hexed('#8d73c9'))
    img = img * (1 - (0.88 * cap * m)[..., None]) + paint * (0.88 * cap * m)[..., None]


snow()


def tower(d):
    u, tall = 0.716, 0.335
    def half(v):
        f = v / tall
        return 0.0165 * (1 - f) ** 2.25 + 0.0011
    w = max(1, int(2.1 * S))
    levels = [0, 0.045, 0.086, 0.122, 0.155, 0.184, 0.21, 0.233, 0.254, 0.272]
    for side in (-1, 1):
        d.line([px(u + side * half(v), v - 0.02) for v in np.linspace(0, 0.29, 40)], fill=255, width=int(3.4 * S))
        d.line([px(u + side * half(v) * 0.42, v - 0.02) for v in np.linspace(0, 0.18, 30)], fill=255, width=w)
    for a, b in zip(levels, levels[1:]):
        d.line([px(u - half(a), a - 0.02), px(u + half(b), b - 0.02)], fill=255, width=w)
        d.line([px(u + half(a), a - 0.02), px(u - half(b), b - 0.02)], fill=255, width=w)
        d.line([px(u - half(b), b - 0.02), px(u + half(b), b - 0.02)], fill=255, width=w)
    for v, wide, high in ((0.118, 0.0092, 0.0135), (0.238, 0.0044, 0.011)):
        x0, y0 = px(u - wide, v + high - 0.02)
        x1, y1 = px(u + wide, v - 0.02)
        d.rectangle([x0, y0, x1, y1], fill=255)
    d.line([px(u, 0.25), px(u, tall)], fill=255, width=int(2.4 * S))


silhouette(tower, '#3c2a78', '#ffcf9e', haze=0.1, lit=-1)


def gate(d):
    u, tall = 0.885, 0.2
    for side in (-1, 1):
        x = u + side * 0.0265
        d.polygon([px(x - 0.0047, -0.02), px(x + 0.0047, -0.02), px(x - side * 0.004 + 0.0034, tall), px(x - side * 0.004 - 0.0034, tall)], fill=255)
    n = 30
    upper = [px(u + s * 0.05, tall + 0.022 + 0.021 * abs(s) ** 2.6) for s in np.linspace(-1, 1, n)]
    lower = [px(u + s * 0.046, tall - 0.006 + 0.016 * abs(s) ** 2.6) for s in np.linspace(1, -1, n)]
    d.polygon(upper + lower, fill=255)
    x0, y0 = px(u - 0.036, tall - 0.046)
    x1, y1 = px(u + 0.036, tall - 0.066)
    d.rectangle([x0, y0, x1, y1], fill=255)
    x0, y0 = px(u - 0.0032, tall - 0.004)
    x1, y1 = px(u + 0.0032, tall - 0.05)
    d.rectangle([x0, y0, x1, y1], fill=255)


silhouette(gate, '#35246e', '#ffb7a6', haze=0.1, lit=-1)


def rail(d):
    # The skyrail: a line of slim pylons walking off toward the star.
    spots = [(-0.062, 0.2, 0.0094)]
    for i in range(7):
        f = 1 / (1 + i * 0.42)
        spots.append((0.035 + 0.15 * (1 - f) * 1.3, 0.15 * f, 0.0072 * f))
    for u, v, w in spots + [(spots[0][0] + 1, *spots[0][1:])]:
        d.polygon([px(u - w * 0.42, -0.02), px(u + w * 0.42, -0.02), px(u + w * 0.3, v), px(u - w * 0.3, v)], fill=255)
        d.polygon([px(u - w * 1.9, v + 0.012 * v / 0.15), px(u + w * 1.9, v + 0.012 * v / 0.15), px(u + w * 0.4, v - 0.03 * v / 0.15), px(u - w * 0.4, v - 0.03 * v / 0.15)], fill=255)
    line = [px(u - (w * 1.9 if i == 0 else 0), v + 0.014 * v / 0.15) for i, (u, v, w) in enumerate(spots)]
    under = [px(u - (w * 1.9 if i == 0 else 0), v + 0.002 * v / 0.15) for i, (u, v, w) in enumerate(spots)]
    d.polygon(line + under[::-1], fill=255)
    d.polygon([(x + W, y) for x, y in line] + [(x + W, y) for x, y in under[::-1]], fill=255)


silhouette(rail, '#2f2468', '#ff9fb0', haze=0.06)


def isle(d):
    u = 0.625
    peak(u, 0.052, 0.034, 31, d, 1.1)
    # A lighthouse, for the bay.
    d.polygon([px(u - 0.0034, 0.03), px(u + 0.0034, 0.03), px(u + 0.0022, 0.118), px(u - 0.0022, 0.118)], fill=255)
    x0, y0 = px(u - 0.0032, 0.124)
    x1, y1 = px(u + 0.0032, 0.118)
    d.rectangle([x0, y0, x1, y1], fill=255)
    x0, y0 = px(u - 0.0018, 0.137)
    x1, y1 = px(u + 0.0018, 0.124)
    d.rectangle([x0, y0, x1, y1], fill=255)
    d.polygon([px(u - 0.0027, 0.137), px(u + 0.0027, 0.137), px(u, 0.149)], fill=255)


silhouette(isle, '#4c3486', '#ffd6a0', haze=0.2, lit=-1)
lamp = np.exp(-(((xx - 0.625 * W) / (7 * S)) ** 2 + ((yy - (HORIZON - 0.1305 * H)) / (7 * S)) ** 2))
img += lamp[..., None] * hexed('#fff0c0') * 1.1

# ---- the star ------------------------------------------------------------
halo = np.exp(-away * 8.2) * 0.6 + np.exp(-(away / 0.085) ** 2) * 0.62
img += halo[..., None] * hexed('#ffcf92') * 0.86
wide = np.exp(-np.abs(dy) / (0.011 * H)) * np.exp(-np.abs(dx) / (0.25 * H)) * 0.3
img += wide[..., None] * hexed('#ffe9c4')


def ray(theta, length, width):
    c, s = np.cos(theta), np.sin(theta)
    along = (dx * c + dy * s) / H
    across = np.abs(-dx * s + dy * c) / H
    f = np.clip(1 - np.abs(along) / length, 0, 1)
    return np.clip((width * f ** 1.6 - across) / (0.0011) + 0.5, 0, 1) * (f > 0)


shine = np.zeros((H, W), np.float32)
for theta, length, width in (
    (np.pi / 2, 0.29, 0.013), (0, 0.2, 0.0115),
    (np.pi / 4, 0.088, 0.0095), (-np.pi / 4, 0.088, 0.0095),
    (np.pi / 8, 0.046, 0.006), (3 * np.pi / 8, 0.046, 0.006),
    (-np.pi / 8, 0.046, 0.006), (-3 * np.pi / 8, 0.046, 0.006),
):
    shine = np.maximum(shine, ray(theta, length, width))
core = np.clip((0.021 - away) / 0.0016 + 0.5, 0, 1)
shine = np.maximum(shine, core)
star = hexed('#fff7e2') * (1 - np.clip(away * 3.2, 0, 1))[..., None] + hexed('#ffd489') * np.clip(away * 3.2, 0, 1)[..., None]
img = img * (1 - shine[..., None]) + star * shine[..., None]


# ---- the sea of cloud ----------------------------------------------------
# The viewer stands over a real height field and looks around in a full circle,
# so the picture closes on itself and every billow sits in perspective.
def domes(x, z, cell, seed):
    """Round tops, packed at random: how high the nearest ball stands here."""
    gx, gz = np.floor(x / cell).astype(np.int64), np.floor(z / cell).astype(np.int64)
    best = np.zeros_like(x)
    for i in (-1, 0, 1):
        for k_ in (-1, 0, 1):
            a, b = gx + i, gz + k_
            key = (a * 73856093 ^ b * 19349663 ^ seed * 83492791) & 0xFFFFFF
            f1 = (np.sin(key * 12.9898) * 43758.5453) % 1
            f2 = (np.sin(key * 78.233) * 24634.6345) % 1
            f3 = (np.sin(key * 39.425) * 11369.1234) % 1
            d2 = ((a + f1) * cell - x) ** 2 + ((b + f2) * cell - z) ** 2
            rad = cell * (0.62 + 0.42 * f3)
            best = np.maximum(best, np.sqrt(np.clip(rad * rad - d2, 0, None)))
    return best


def swell(x, z):
    """Where the cloud heaps up, and where it lies flat."""
    a = np.sin(x * 0.61 + 1.3 * np.sin(z * 0.37 + 0.4)) * np.sin(z * 0.53 + 1.1 * np.sin(x * 0.29 + 2.1))
    b = np.sin(x * 1.47 + 1.7 * np.sin(z * 0.83 + 4.0)) * np.sin(z * 1.31 + 1.2 * np.sin(x * 0.9 + 1.0))
    return np.clip(0.52 + 0.42 * a + 0.24 * b, 0, 1.15)


def relief(x, z):
    bend = 0.1 * np.sin(x * 5.3 + 2 * np.sin(z * 3.1)) + 0.07 * np.sin(z * 9.7 + x * 2.0)
    bow = 0.1 * np.sin(z * 4.7 + 2 * np.sin(x * 3.7)) + 0.07 * np.sin(x * 8.9 - z * 2.3)
    u, w = x + bend * 0.5, z + bow * 0.5
    heap = swell(x, z)
    tall = domes(u, w, 1.15, 1) * 0.66
    mid_ = domes(u + 0.21 * tall, w, 0.5, 2) * 0.62
    small = domes(u, w - 0.18 * tall, 0.23, 3) * 0.66
    tiny = domes(u, w, 0.1, 4) * 0.62
    return heap ** 1.4 * (tall + mid_) * 1.02 + (0.16 + 0.84 * heap) * (small * 0.85 + tiny * 0.55)


class Ground:
    """The height field on a grid, fine near the eye and coarse far from it."""

    def __init__(self, reach, n):
        self.reach, self.n = reach, n
        line = (np.arange(n) + 0.5) / n * 2 * reach - reach
        self.h = np.zeros((n, n), np.float32)
        for a in range(0, n, 256):
            z, x = np.meshgrid(line[a:a + 256], line, indexing='ij')
            self.h[a:a + 256] = relief(x, z)

    def at(self, x, z):
        fx = np.clip((x + self.reach) / (2 * self.reach) * self.n - 0.5, 0, self.n - 1.001)
        fz = np.clip((z + self.reach) / (2 * self.reach) * self.n - 0.5, 0, self.n - 1.001)
        i, k_ = fx.astype(np.int32), fz.astype(np.int32)
        u, w = (fx - i).astype(np.float32), (fz - k_).astype(np.float32)
        g = self.h
        return (g[k_, i] * (1 - u) + g[k_, i + 1] * u) * (1 - w) + (g[k_ + 1, i] * (1 - u) + g[k_ + 1, i + 1] * u) * w


grounds = [Ground(7.0, 1300 if DRAFT else 2800), Ground(46.0, 2600 if DRAFT else 4600)]


def height(x, z):
    close = np.maximum(np.abs(x), np.abs(z)) < 6.8
    return np.where(close, grounds[0].at(x, z), grounds[1].at(x, z))


EYE = 2.05                                # how far the eye stands over the floor of the cloud
STRETCH = W / (2 * np.pi)
reach = np.geomspace(1.15, 45, 1500).astype(np.float32)
turn = ((np.arange(W) + 0.5 - STAR[0]) / W * 2 * np.pi).astype(np.float32)
below = np.arange(HORIZON - int(0.05 * H), H)
depth = np.zeros((len(below), W), np.float32)
for first in range(0, W, 512):
    th = turn[first:first + 512]
    x, z = np.sin(th)[:, None] * reach, np.cos(th)[:, None] * reach
    # The farthest tops stand right at the horizon.
    top_ = height(x, z) - EYE + reach * (EYE - 0.55) / reach[-1]
    row_ = HORIZON - top_ / reach * STRETCH * 0.9
    low_ = np.minimum.accumulate(row_, 1)
    for c in range(len(th)):
        hit = np.searchsorted(-low_[c], -below.astype(np.float32))
        depth[:, first + c] = np.where(hit < len(reach), reach[np.minimum(hit, len(reach) - 1)], 0)
solid = depth > 0
x = np.sin(turn)[None, :] * depth
z = np.cos(turn)[None, :] * depth
here = height(x, z)
# The star is low, but it lights the tops from a little above. Broad masses
# come first and the small billows second, the way a brush would lay them in.
LIGHT = np.array([0, 0.55, 1.0]) / np.hypot(0.55, 1.0)
facing = np.zeros_like(here)
for share, wide_ in ((0.52, 0.085), (0.3, 0.035), (0.18, 0.01)):
    step_ = np.maximum(wide_, 0.006 * depth)
    gx = (height(x + step_, z) - height(x - step_, z)) / (2 * step_)
    gz = (height(x, z + step_) - height(x, z - step_)) / (2 * step_)
    facing += share * (LIGHT[1] - gz * LIGHT[2]) / np.sqrt(1 + gx * gx + gz * gz)
shade = np.zeros_like(facing)
for s in (0.05, 0.12, 0.24, 0.42, 0.7, 1.1, 1.7):
    over = height(x, z + s) - here - s * 0.34
    shade = np.maximum(shade, np.clip(over / (0.05 + 0.12 * s), 0, 1))
hollow = np.clip((here - 0.1) / 1.25, 0, 1)
side = np.clip(1 - far[below] * 1.02, 0, 1)
tone = 0.46 + 0.5 * facing - 0.3 * shade + 0.42 * (hollow - 0.42) + 0.14 * (side - 0.4)


def cut(level, soft):
    return np.clip((tone - level) / soft + 0.5, 0, 1)[..., None]


warm = (0.16 + 0.84 * side ** 1.3)[..., None]
def blend(sunny, shady):
    return hexed(sunny) * warm + hexed(shady) * (1 - warm)


paint = blend('#43318f', '#231c60')
for level, soft, sunny, shady in (
    (0.24, 0.16, '#7a47a8', '#372a80'), (0.45, 0.12, '#c065b2', '#5740a2'),
    (0.66, 0.11, '#f78f9c', '#7d5fc4'), (0.86, 0.1, '#ffc79c', '#a98ae2'),
):
    paint = paint * (1 - cut(level, soft)) + blend(sunny, shady) * cut(level, soft)
rim = cut(1.02, 0.1) * warm
paint = paint * (1 - rim) + hexed('#ffe3ae') * rim
# Looking toward the star, the thin edges of every billow let its light through.
thin = np.clip((np.hypot(gx, gz) - 0.9) * 0.6, 0, 1) * np.clip(1 - np.abs(dx[below]) / (0.75 * H), 0, 1) * (1 - 0.7 * shade)
paint = paint + (thin * 0.3)[..., None] * hexed('#ffb27a')
# Air between, warm under the star and violet on the far side.
air = (1 - np.exp(-(depth / 21) ** 1.3))[..., None]
glow_ = hexed('#ffb58c') * warm + hexed('#8a56ae') * (1 - warm)
paint = paint * (1 - 0.78 * air) + glow_ * 0.78 * air
img[below] = np.where(solid[..., None], paint, img[below])


def mist(v, tall, colour, strength):
    global img
    f = np.exp(-((yy - HORIZON - v * H) / (tall * H)) ** 2) * strength
    img = img * (1 - f[..., None]) + hexed(colour) * f[..., None]


mist(0.0, 0.016, '#ffc79a', 0.42)
# The star lays a road of light over the tops of the cloud.
road = np.exp(-(dx / (0.05 * H + 0.4 * np.clip(yy - HORIZON, 0, None))) ** 2) * np.clip((yy - HORIZON) / (0.012 * H), 0, 1)
road *= np.exp(-np.clip(yy - HORIZON, 0, None) / (0.19 * H))
bright = img.mean(-1)
img += (road * np.clip((bright - 0.45) * 2.4, 0, 1) * 0.36)[..., None] * hexed('#ffe3a6')

# A little paper in the paint, so flat areas do not band.
img += (rng.random((H, W, 1)) - 0.5) * 0.014
out = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((W // S, H // S), Image.LANCZOS)
folder = next((a for a in sys.argv[1:] if a[0] != '-'), 'public/art')
out.save(f'{folder}/evenfall.webp', quality=86, method=6)
w, hh = out.size
crop = out.crop((int(w * 0.5 - hh * 0.95), int(hh * 0.06), int(w * 0.5 + hh * 0.95), int(hh * 0.82))).resize((360, 144), Image.LANCZOS)
crop.save(f'{folder}/evenfall-thumb.webp', quality=82, method=6)
