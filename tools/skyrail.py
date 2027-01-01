"""Lift the Koi Express off its painting, so that the game can run it.

The painting has a train standing on the line. This cuts its near carriage and
its face out into a small sheet, straightened so that they can be laid along
any stretch of track, and paints the empty line and the city behind it. Two
poles and the post of the koi sign stand in front of the track, and go into
the sheet as well, to be laid back over whatever runs behind them.

    git show 36caf78:public/art/neon.webp > /tmp/neon.webp   # the painting as it was
    python3 tools/skyrail.py /tmp/neon.webp   # public/art/neon.webp and neon-train.webp

src/render/skyrail.ts holds the same track and the same places on the sheet.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parent.parent / 'public' / 'art'
source = Image.open(sys.argv[1]).convert('RGB')
px = np.asarray(source, np.float32).copy()
H, W = px.shape[:2]
rng = np.random.default_rng(8)


def at(img, x, y):
    """Bilinear samples of img at float positions."""
    x, y = np.clip(x, 0, img.shape[1] - 1.001), np.clip(y, 0, img.shape[0] - 1.001)
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - i)[..., None], (y - j)[..., None]
    return (img[j, i] * (1 - fx) + img[j, i + 1] * fx) * (1 - fy) + (
        img[j + 1, i] * (1 - fx) + img[j + 1, i + 1] * fx) * fy


def line(points):
    xs, ys = zip(*points)
    return lambda x: np.interp(x, xs, ys)


# The top edge of the near wall, which hides the wheels, and of the far wall.
near = line([(640, 604), (700, 591), (750, 580), (835, 569), (890, 560), (965, 547), (1015, 539), (1080, 529.5),
             (1093, 527.5), (1193, 513), (1250, 505.5), (1327, 497.5), (1380, 489.5), (1477, 471), (1527, 460)])
far = line([(652, 559), (815, 537), (876, 531), (1000, 515.5), (1250, 485), (1485, 459.5), (1527, 452)])
roof = line([(872, 540), (874, 470), (884, 459), (915, 453), (945, 450), (985, 447), (997, 441), (1075, 440),
             (1135, 438), (1200, 437), (1262, 435), (1350, 434), (1405, 431), (1470, 430), (1484, 432), (1489, 440),
             (1491, 470)])

def cooled(img, k):
    """Warm light turned to the blue of the night around it, by k."""
    luma = img @ np.array([0.3, 0.55, 0.15], np.float32)
    blue = np.stack([luma * 0.36 + 18, luma * 0.52 + 26, luma * 0.5 + 92], -1)
    return img * (1 - k[..., None]) + blue * k[..., None]


# Glass seen through the two front poles is warm. They keep none of it.
for a, b, y0, y1 in ((1079, 1096, 440, 530), (1370, 1386, 430, 496)):
    strip = px[y0:y1, a:b].copy()
    px[y0:y1, a:b] = cooled(strip, np.clip((strip[..., 0] - strip[..., 2] * 0.6) / 30, 0, 1))
clean = Image.fromarray(px.round().astype(np.uint8))

# ---- the sheet -----------------------------------------------------------
sheet = Image.new('RGBA', (512, 288))
CAR, TALL = 448, 112
# The side of the near carriage runs from the corner of the cab to the first
# joint. Perspective makes one over the height grow evenly along its length.
x0, x1 = 948.0, 1250.0
top = line([(x0, 440.5), (x1, 437.5)])
tall = lambda x: near(x) + 2 - top(x)
steps = np.linspace(x0, x1, 4000)
along = np.cumsum(1 / tall(steps))
along = (along - along[0]) / (along[-1] - along[0])
cols = np.interp((np.arange(CAR) + 0.5) / CAR, along, steps)
# The front pole crosses a wall panel. Borrow a clean one from beyond it.
shown = cols.copy()
hid = (cols > 1077.5) & (cols < 1096)
shown[hid] = np.linspace(1113.5, 1118.5, hid.sum())
v = (np.arange(TALL) + 0.5) / TALL
xx = np.repeat(shown[None], TALL, 0)
yy = top(shown)[None] + v[:, None] * tall(shown)[None]
side = at(px, xx, yy)
# Everything above the roof line is sky, and stays clear.
ridge = line([(948, 452.5), (985, 450), (994, 448.5), (1000, 445), (1010, 442.5), (1060, 442.5), (1073, 445), (1081, 448.5),
              (1096, 448), (1104, 444), (1127, 443), (1133, 445), (1140, 441.5), (1188, 441.5), (1197, 444), (1215, 445),
              (1232, 444), (1243, 444), (1250, 447)])
alpha = np.clip((yy - ridge(shown)[None]) * tall(shown)[None] / TALL + 0.5, 0, 1)
car = np.dstack([side, alpha * 255]).round().astype(np.uint8)
sheet.paste(Image.fromarray(car, 'RGBA'), (0, 0))


def cut(box, shape, to, soft=0.6):
    """Copy a box of the painting to the sheet, keeping only the traced shape."""
    a, b, c, d = box
    mask = Image.new('L', ((c - a) * 4, (d - b) * 4))
    ImageDraw.Draw(mask).polygon([((x - a) * 4, (y - b) * 4) for x, y in shape], fill=255)
    mask = mask.resize((c - a, d - b), Image.BOX).filter(ImageFilter.GaussianBlur(soft * 0.5))
    piece = clean.crop(box).convert('RGBA')
    piece.putalpha(mask)
    sheet.paste(piece, to)


cut((872, 438, 956, 564), [
    (877, 520), (877, 500), (880, 478), (884, 466), (890, 461), (903, 457), (920, 454.5), (950, 452.5), (954, 452.5),
    (954, 549), (944, 551), (925, 553.5), (903, 554), (890, 551), (880, 545), (877.5, 535)], (0, 120))
# Poles on this side of the line, then the two beyond it, which only ever
# stand in front of the far viaduct.
cut((1078, 380, 1096, 542), [(1080.5, 380), (1093.5, 380), (1093.5, 542), (1080.5, 542)], (96, 120), 0)
cut((1370, 380, 1385, 498), [(1372.5, 380), (1382, 380), (1382, 498), (1372.5, 498)], (128, 120), 0)
cut((931, 388, 950, 416), [(933, 388), (948, 388), (948, 416), (933, 416)], (208, 120), 0)
cut((1228, 388, 1245, 416), [(1230.5, 388), (1242, 388), (1242, 416), (1230.5, 416)], (240, 120), 0)
cut((638, 424, 672, 604), [
    (638, 424), (664, 424), (661, 441), (655, 460), (645, 477), (651.5, 486), (651.5, 520), (664, 523), (668, 526),
    (667.5, 531.5), (653, 534), (653, 578), (668, 581), (670, 587), (638, 604)], (160, 112), 0.3)
# Clear pixels keep the colour beside them, so no dark seam shows at an edge.
rgba = np.asarray(sheet, np.float32).copy()
fill, seen = rgba[..., :3] * (rgba[..., 3:] / 255), rgba[..., 3:] / 255
for _ in range(6):
    wide = lambda a: sum(np.roll(a, s, (0, 1)) for s in ((0, 0), (0, 1), (0, -1), (1, 0), (-1, 0)))
    f, s = wide(fill), wide(seen)
    grown = seen < 0.02
    fill, seen = np.where(grown, f / np.maximum(s, 1e-3) * np.minimum(s, 1), fill), np.where(grown, np.minimum(s, 1), seen)
rgba[..., :3] = np.where(rgba[..., 3:] < 250, fill / np.maximum(seen, 1e-3), rgba[..., :3])
sheet = Image.fromarray(np.clip(rgba, 0, 255).round().astype(np.uint8), 'RGBA')
sheet.save(ART / 'neon-train.webp', quality=90, method=6, exact=True)

# ---- the empty line ------------------------------------------------------
K = 3
box = (868, 424, 1496, 566)
bw, bh = box[2] - box[0], box[3] - box[1]
# What shows over the roof of the train is turned over and laid below it, which
# gives back a city of the same hand, and the blocks in front are new.
Y, X = np.mgrid[box[1]:box[3], box[0]:box[2]].astype(np.float32)
edge = line([(868, 452), (884, 452), (945, 447), (1000, 438), (1260, 432), (1400, 428), (1500, 426)])
over = at(px, X, np.minimum(Y, 2 * edge(X) - Y))
city = Image.new('RGBA', (bw * K, bh * K))
d = ImageDraw.Draw(city)
P = lambda x, y: ((x - box[0]) * K, (y - box[1]) * K)
near_by = lambda x: np.interp(x, [870, 1490], [1, 0.46])
for rank, (tone, lift, wide) in enumerate([((44, 96, 196), 50, (15, 30)), ((38, 70, 160), 29, (22, 46))]):
    x = 846.0
    while x < 1500:
        w = rng.uniform(*wide) * near_by(x)
        foot = float(far(x + w / 2)) + 4
        high = foot - lift * near_by(x) * rng.uniform(0.5, 1.2)
        c = np.array(tone) * rng.uniform(0.88, 1.12)
        ink = (20, 30, 96, 255)
        d.rectangle((*P(x, high), *P(x + w, foot + 6)), fill=(*c.astype(int), 255), outline=ink, width=2)
        shade = (*(c * 0.8).astype(int), 255)
        d.rectangle((*P(x + w * 0.7, high + 0.7), *P(x + w - 0.5, foot + 6)), fill=shade)
        d.line((*P(x + 0.5, high + 0.8), *P(x + w * 0.7, high + 0.8)), fill=(112, 176, 246, 255), width=2)
        if rng.random() < 0.6:
            d.rectangle((*P(x + w * 0.2, high - 2.6), *P(x + w * 0.46, high)), fill=shade, outline=ink)
        if rng.random() < 0.3:
            d.line((*P(x + w * 0.6, high - 7 * near_by(x)), *P(x + w * 0.6, high)), fill=ink, width=2)
        size = 4.4 * near_by(x)
        glow = [(104, 196, 255, 255), (78, 158, 240, 255), (232, 128, 206, 255), (255, 178, 160, 255)]
        kind = rng.integers(0, 2) if rng.random() < 0.82 else rng.integers(2, 4)
        for row, yy_ in enumerate(np.arange(high + size * 0.9, foot, size * 1.7)):
            for xx_ in np.arange(x + size * 0.5, x + w * 0.66 - size * 0.5, size * 0.95):
                if rng.random() < 0.36:
                    d.rectangle((*P(xx_, yy_), *P(xx_ + size * 0.62, yy_ + size)), fill=glow[kind])
        x += w + rng.uniform(-4, 3)
blocks = np.asarray(city.resize((bw, bh), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.45)), np.float32)
bg = over * (1 - blocks[..., 3:] / 255) + blocks[..., :3] * (blocks[..., 3:] / 255)
# Mist gathers at the foot of the blocks, as it does along the rest of the line.
mist = np.clip(1 - (far(X) - Y) / 34, 0, 1)[..., None] ** 1.5 * 0.42
bg = bg * (1 - mist) + np.array([84, 138, 226.0]) * mist
# The two far poles carry on down to the wall.
for a, b, foot in ((933, 948.5, 446), (1230.5, 1242.5, 433)):
    for x in range(int(a), int(b) + 1):
        col = px[foot - 12:foot, x].mean(0)
        k = np.clip(min(x + 1 - a, b - x), 0, 1)
        bg[:, x - box[0]] = bg[:, x - box[0]] * (1 - k) + col * k
# The bed is one cross section of track, drawn out from each open end and
# crossfaded: rails run along the line, so stretching them draws them.
bed = np.zeros_like(bg)
t = np.clip((X - 872) / (1488 - 872), 0, 1)
run = (Y - far(X)) / (near(X) - far(X))
for col, k in ((866.0, 1 - t), (1491.0, t)):
    f, n = float(far(col)), float(near(col))
    jitter = np.sin(X * 0.21) * 1.2
    bed += at(px, np.clip(col + jitter, 640, W - 2), f + np.clip(run, -0.1, 1.02) * (n - f)) * k[..., None]
wet = 1 + 0.07 * np.sin(X * 0.043) + 0.05 * np.sin(X * 0.117 + Y * 0.3)
bed *= wet[..., None]
on = np.clip(Y - far(X) + 0.5 + 1.4, 0, 1)[..., None]
new = bg * (1 - on) + bed * on
# Only where the train stood.
body = np.clip((Y - roof(X)) / 1.5 + 0.5, 0, 1) * np.clip((near(X) - 1.2 - Y) + 0.5, 0, 1)
body *= np.clip((X - 873) / 2, 0, 1) * np.clip((1489.5 - X) / 2, 0, 1)
for a, b in ((1080, 1094), (1372, 1383)):
    body *= 1 - np.clip(np.minimum(X - a + 1, b + 1 - X), 0, 1)
old = px[box[1]:box[3], box[0]:box[2]]
mixed = old * (1 - body[..., None]) + new * body[..., None]
# Its lamps and windows still shine in the wet top of the near wall. Cool them.
warm = np.clip((mixed[..., 0] - mixed[..., 2] * 0.72) / 60, 0, 1) * (Y > near(X) - 1.5) * (Y < near(X) + 17)
warm = np.asarray(Image.fromarray((warm * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
mixed = cooled(mixed, np.clip(warm * 1.5, 0, 0.92))
out = px.copy()
out[box[1]:box[3], box[0]:box[2]] = mixed
Image.fromarray(np.clip(out, 0, 255).round().astype(np.uint8)).save(ART / 'neon.webp', quality=90, method=6)
for name in ('neon.webp', 'neon-train.webp'):
    print(name, Image.open(ART / name).size, (ART / name).stat().st_size)
