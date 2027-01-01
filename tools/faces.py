"""Paint the other expressions of each fighter from her own face.

Every face is one frontal painting in the corner of a costume atlas. This
script warps that painting (lids, brows, lips) and paints only what it never
showed: the inside of a mouth. It writes one small sheet per fighter with
eight pairs of eyes and nine mouths. src/render/face.ts picks from it.

Usage: python tools/faces.py [id ...]    (reads and writes public/art)
"""

import io
import json
import struct
import sys
from pathlib import Path
import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parent.parent / "public/art"
# Where the eye strip sits in the 1024 px painting, and how big one mouth is.
EYES = (32, 224, 992, 576)
MOUTH = (400, 240)
# Landmarks read off each painting. `upper` is the lower edge of the upper
# lash, `lower` the waterline, both from the outer corner to the inner one.
FACES = {
    "kaia": dict(
        eyes=[
            dict(
                upper=[(163, 396), (175, 390), (215, 382), (260, 380), (300, 390), (340, 412), (370, 437), (393, 466)],
                lower=[(163, 396), (172, 420), (190, 445), (215, 467), (250, 479), (300, 481), (340, 479), (393, 470)],
                iris=(287, 425, 70),
            ),
            dict(
                upper=[(649, 468), (662, 450), (685, 427), (710, 405), (740, 390), (775, 382), (822, 383), (860, 388), (874, 397)],
                lower=[(649, 472), (655, 480), (705, 480), (760, 481), (805, 476), (835, 464), (860, 442), (874, 397)],
                iris=(752, 425, 70),
            ),
        ],
        brows=[
            [(95, 258), (140, 256), (200, 266), (260, 294), (320, 318), (380, 340), (440, 372)],
            [(935, 258), (890, 256), (830, 268), (770, 292), (710, 316), (650, 338), (592, 376)],
        ],
        mouth=[(396, 795), (420, 806), (470, 811), (525, 816), (570, 810), (610, 805), (640, 797), (653, 791)],
        lips=(793, 862),
    ),
    "elara": dict(
        eyes=[
            dict(
                upper=[(152, 399), (170, 391), (208, 384), (250, 382), (290, 392), (330, 410), (360, 432), (386, 462)],
                lower=[(152, 399), (162, 425), (182, 452), (210, 472), (240, 481), (280, 483), (340, 480), (386, 468)],
                iris=(278, 425, 70),
            ),
            dict(
                upper=[(647, 474), (660, 455), (682, 427), (710, 406), (740, 391), (775, 385), (825, 385), (860, 391), (878, 399)],
                lower=[(647, 478), (655, 481), (710, 480), (760, 483), (805, 479), (835, 467), (860, 445), (878, 399)],
                iris=(750, 425, 70),
            ),
        ],
        brows=[
            [(95, 275), (150, 271), (200, 280), (260, 300), (320, 320), (380, 340), (435, 368)],
            [(935, 275), (880, 271), (830, 280), (770, 300), (710, 320), (650, 338), (590, 372)],
        ],
        mouth=[(396, 797), (420, 807), (470, 812), (522, 817), (570, 810), (615, 805), (635, 800), (645, 795)],
        lips=(795, 862),
    ),
    "rumi": dict(
        eyes=[
            dict(
                upper=[(141, 422), (160, 407), (207, 396), (255, 395), (300, 407), (340, 430), (370, 457), (400, 500), (408, 528)],
                lower=[(141, 422), (146, 450), (160, 480), (185, 510), (215, 530), (250, 540), (300, 540), (340, 538), (390, 538), (408, 533)],
                iris=(295, 470, 85),
            ),
            dict(
                upper=[(634, 530), (647, 495), (672, 457), (705, 430), (740, 410), (780, 399), (832, 396), (870, 407), (898, 422)],
                lower=[(634, 535), (670, 538), (710, 538), (755, 540), (795, 539), (825, 527), (850, 507), (875, 480), (892, 450), (898, 422)],
                iris=(752, 470, 85),
            ),
        ],
        brows=[
            [(65, 286), (130, 270), (190, 284), (250, 315), (310, 340), (370, 362), (440, 412)],
            [(960, 286), (895, 272), (830, 284), (770, 315), (710, 340), (650, 365), (600, 412)],
        ],
        mouth=[(367, 815), (390, 836), (430, 847), (475, 855), (520, 862), (565, 852), (620, 841), (660, 825), (687, 800)],
        lips=(832, 917),
    ),
    "zuri": dict(
        eyes=[
            dict(
                upper=[(141, 415), (205, 406), (250, 407), (290, 416), (330, 437), (365, 465), (395, 495), (405, 512)],
                lower=[(141, 415), (147, 430), (162, 455), (185, 485), (210, 502), (240, 511), (280, 514), (340, 511), (390, 515), (405, 515)],
                iris=(285, 455, 78),
            ),
            dict(
                upper=[(642, 512), (655, 495), (680, 467), (710, 442), (745, 422), (780, 413), (820, 409), (845, 409), (890, 414), (906, 417)],
                lower=[(642, 515), (660, 514), (710, 511), (760, 513), (810, 510), (840, 500), (865, 480), (890, 452), (906, 417)],
                iris=(765, 455, 78),
            ),
        ],
        brows=[
            [(65, 288), (130, 275), (190, 288), (250, 318), (310, 345), (370, 365), (435, 415)],
            [(960, 285), (895, 275), (830, 290), (770, 318), (710, 345), (650, 368), (600, 415)],
        ],
        mouth=[(396, 850), (415, 862), (440, 865), (500, 863), (535, 863), (570, 856), (620, 848), (670, 836), (710, 810), (730, 790)],
        lips=(825, 935),
    ),
    "veyra": dict(
        eyes=[
            dict(
                upper=[(135, 421), (195, 421), (240, 422), (280, 430), (320, 445), (360, 465), (390, 487), (405, 507)],
                lower=[(135, 421), (152, 447), (172, 470), (195, 490), (225, 502), (260, 508), (300, 509), (350, 508), (405, 511)],
                iris=(275, 450, 75),
            ),
            dict(
                upper=[(640, 509), (652, 490), (680, 467), (715, 445), (750, 432), (790, 424), (845, 421), (906, 422)],
                lower=[(640, 512), (680, 508), (730, 509), (780, 508), (820, 502), (850, 487), (875, 465), (892, 445), (906, 422)],
                iris=(762, 450, 75),
            ),
        ],
        brows=[
            [(55, 272), (135, 284), (190, 306), (280, 350), (330, 370), (380, 390), (435, 425)],
            [(960, 276), (900, 282), (850, 296), (770, 335), (715, 360), (650, 388), (600, 425)],
        ],
        mouth=[(392, 890), (420, 889), (460, 884), (495, 882), (522, 887), (555, 882), (600, 884), (635, 887), (657, 886)],
        lips=(850, 955),
    ),
    "tara": dict(
        eyes=[
            dict(
                upper=[(142, 425), (160, 419), (202, 415), (250, 415), (290, 422), (330, 440), (365, 465), (395, 495), (407, 513)],
                lower=[(142, 425), (152, 447), (167, 470), (190, 497), (215, 514), (250, 520), (290, 521), (340, 518), (407, 516)],
                iris=(280, 455, 78),
            ),
            dict(
                upper=[(642, 512), (655, 490), (685, 462), (715, 440), (750, 424), (790, 416), (840, 415), (880, 419), (898, 424)],
                lower=[(642, 515), (660, 514), (710, 518), (755, 520), (795, 519), (830, 510), (855, 492), (880, 460), (898, 424)],
                iris=(765, 455, 78),
            ),
        ],
        brows=[
            [(45, 302), (100, 283), (160, 283), (220, 305), (280, 330), (340, 355), (400, 378), (447, 430)],
            [(975, 300), (925, 283), (870, 283), (810, 305), (750, 330), (690, 355), (630, 378), (592, 425)],
        ],
        mouth=[(377, 880), (400, 885), (440, 884), (480, 881), (525, 886), (560, 881), (600, 882), (640, 885), (667, 879)],
        lips=(846, 960),
    ),
}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def sample(img, x, y):
    h, w = img.shape[:2]
    x = np.clip(x, 0, w - 1.001)
    y = np.clip(y, 0, h - 1.001)
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    u, v = (x - i)[..., None], (y - j)[..., None]
    top = img[j, i] * (1 - u) + img[j, i + 1] * u
    low = img[j + 1, i] * (1 - u) + img[j + 1, i + 1] * u
    return top * (1 - v) + low * v


def line(points, x):
    p = sorted(points)
    return np.interp(x, [a for a, _ in p], [b for _, b in p])


def ramp(x, keys):
    return np.interp(x, [a for a, _ in keys], [b for _, b in keys])


def hem(img, brow, x):
    """The lower edge of a brow, read from the painting."""
    skin = np.median(img[430:500, 485:545].reshape(-1, 3), 0)
    ends = sorted(brow)
    cols = np.arange(ends[0][0], ends[-1][0] + 1)
    found = []
    for c in cols:
        y = int(line(brow, c))
        far = np.abs(img[y : y + 70, c] - skin).sum(-1)
        core = far[:6].max()
        gap = np.nonzero(far < core * 0.62)[0]
        found.append(y + (gap[0] if len(gap) else 20))
    n = len(found)
    found = [max(found[max(0, i - 12) : i + 13]) for i in range(n)]
    found = np.array([np.mean(found[max(0, i - 14) : i + 15]) for i in range(n)])
    return np.interp(x, cols, found)


def atlas(who):
    """The first picture inside the fighter's GLB."""
    raw = (ART / f"{who}.glb").read_bytes()
    size = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20 : 20 + size])
    view = doc["bufferViews"][doc["images"][0]["bufferView"]]
    start = 20 + size + 8 + view.get("byteOffset", 0)
    picture = Image.open(io.BytesIO(raw[start : start + view["byteLength"]])).convert("RGB")
    assert picture.size == (2048, 2048)
    return np.asarray(picture.crop((0, 0, 1024, 1024))).astype(np.float64)


# lid: 0 open, 1 shut, below 0 wider. arc: lids meet in a raised bow.
# under: the lower lid rises. inner, outer: pixels each end of a brow drops.
# knit: pixels the brows close in. iris: its size. crease: lines of strain.
EYESETS = [
    dict(lid=0.52),  # half
    dict(lid=1),  # shut
    dict(lid=0.2, under=12, inner=17, outer=4, knit=10),  # fierce
    dict(lid=-0.15, inner=-34, outer=-28, iris=0.8),  # wide
    dict(lid=1, sag=-13, under=10, inner=25, outer=7, knit=15, crease=1),  # wince
    dict(arc=1, inner=-9, outer=-10),  # joy
    dict(lid=0.3, inner=-62, outer=24, knit=6),  # sorrow
    dict(lid=1, inner=-44, outer=16),  # out cold
]


def eyes(img, face, set_):
    x0, y0, x1, y1 = EYES
    X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
    lid, under = set_.get("lid", 0), set_.get("under", 0)
    # Brows first. They ride over the lid, so their warp is undone first.
    bx, by = X.copy(), Y.copy()
    for k, brow in enumerate(face["brows"]):
        side = 1 if k == 0 else -1
        ends = sorted(brow)
        a, b = ends[0][0], ends[-1][0]
        eye = face["eyes"][k]
        room = line(eye["upper"], X) - 34
        near = (X < 512) if k == 0 else (X >= 512)
        for _ in range(2):
            along = np.clip((bx - a) / (b - a), 0, 1)
            inner = along if k == 0 else 1 - along
            rest = line(brow, np.clip(bx, a, b))
            over = np.maximum(a - bx, bx - b).clip(0)
            drop = set_.get("outer", 0) * (1 - inner) + set_.get("inner", 0) * inner
            give = max(46, 1.75 * abs(set_.get("inner", 0)))
            # Below the brow the pull dies out before the lashes.
            reach = np.clip(room - rest - 18, np.maximum(30, drop * 1.6), give)
            fade = 1 - smooth(0, give, over)

            def pull(y):
                far = np.where(y > rest, reach, give)
                return (1 - smooth(18, 18 + far, np.abs(y - rest))) * fade

            lo, hi = Y - 90, Y + 90
            for _ in range(12):
                half_ = (lo + hi) / 2
                over_ = half_ + drop * pull(half_) > Y
                lo, hi = np.where(over_, lo, half_), np.where(over_, half_, hi)
            by = np.where(near, (lo + hi) / 2, by)
            bx = np.where(near, X - side * set_.get("knit", 0) * inner * pull(by), bx)
    sx, sy = bx, by.copy()
    white, plain, dusk = np.zeros_like(X), np.zeros_like(X), np.zeros_like(X)
    veil, tar = np.zeros_like(X), np.zeros_like(X)
    for k, eye in enumerate(face["eyes"]):
        up, low = eye["upper"], eye["lower"]
        xs = [p[0] for p in up]
        a, b = min(xs), max(xs)
        near = (X < 512) if k == 0 else (X >= 512)
        t = np.clip((X - a) / (b - a), 0, 1)
        inner = t if k == 0 else 1 - t
        # A closing lid brings no sliver of the white along.
        U, L = line(up, X) - (7 if lid > 0 or set_.get("arc") else 0), line(low, X)
        floor = max(p[1] for p in low)
        outer = np.abs(X - (a if k == 0 else b))
        taper = smooth(a - (92 if k == 0 else 40), a + 2, X) * (1 - smooth(b - 2, b + (40 if k == 0 else 92), X))
        if set_.get("arc"):
            # A smile pushes the cheeks up. The lids meet in a bow.
            ends = (line(up, a), line(up, b))
            rest = ends[0] * (1 - t) + ends[1] * t + 38 * (1 - inner)
            C = rest - 44 * (1 - np.abs(t * 2 - 1) ** 2.2)
            d = (C - U) * taper
        elif lid > 0:
            sag = set_.get("sag", 5) * np.sin(np.pi * t)
            # The outer corner is a tight turn. Ease the lash into it.
            d = np.minimum((L + sag - U) * lid, 1.5 * outer + 4) * ((X >= a) & (X <= b))
        else:
            d = lid * 100 * np.sin(np.pi * t) ** 0.8 * ((X >= a) & (X <= b))
        y = by
        flicks = 78 * (1 - inner) + 26 * inner
        top = U - flicks - 42 if lid < 0 else np.minimum(hem(img, face["brows"][k], X) + 7, U - flicks - 6)
        edge = U + d
        # Above the lash the lid stretches. The lash itself moves as one.
        lash = edge - flicks
        skin = top + (y - top) * (U - flicks - top) / np.maximum(lash - top, 1)
        new = np.where(y < top, y, np.where(y < lash, skin, np.where(y < edge, y - d, y)))
        if lid < 0:
            wide = U + (y - edge) * (L - U) / np.maximum(L - edge, 1)
            new = np.where((y >= edge) & (y < L), wide, new)
        # Below it, the eye, then a lower lid that can rise to meet it.
        if under:
            e = under * np.sin(np.pi * t) ** 0.7 * ((X >= a) & (X <= b))
            new = np.where(y >= np.maximum(L - e, edge), np.where(y < L + 42, y + e * (1 - smooth(L + 8, L + 42, y)), y), new)
        if set_.get("arc"):
            under_ = smooth(edge - 1, edge + 3, y)
            sides = smooth(a - 70, a - 30, X) * (1 - smooth(b + 30, b + 70, X))
            end = np.minimum(floor + 40, L + 92)
            veil = np.where(near & (y >= edge - 1), under_ * (1 - smooth(end - 26, end, y)) * sides, veil)
        elif lid >= 1:
            # Nothing of the open eye may show under a closed lid.
            left = near & (X > a - 2) & (X < b + 2) & (y >= edge - 1) & (y < L + 5)
            veil = np.where(left, smooth(edge - 1, edge + 2, y), veil)
            tar = np.maximum(tar, np.where(left, 1 - smooth(46, 60, outer), 0))
        if d.max() > 30:
            # A stretched lid is smooth skin. The crease went with the fold.
            pull = smooth(1.1, 1.5, (lash - top) / np.maximum(U - flicks - top, 1))
            lidded = near & (y > top - 6) & (y < edge - 8) & (X > a - 30) & (X < b + 30)
            clear = smooth(top - 5, top + 6, y) * (1 - smooth(edge - 46 * (1 - inner) - 20, edge - 46 * (1 - inner) - 6, y))
            plain = np.where(lidded, pull * clear * smooth(a - 30, a + 30, X) * (1 - smooth(b - 30, b + 30, X)), plain)
            dusk = np.where(lidded, smooth(0.45, 1, inner) * (1 - smooth(top, lash, y)), dusk)
        size = set_.get("iris")
        if size:
            cx, cy, r = eye["iris"]
            far = np.hypot(X - cx, new - cy)
            s = 1 / size + (1 - 1 / size) * smooth(r * size * 0.92, r * 1.32, far)
            inside = near & (X > a) & (X < b) & (y >= edge) & (y < L)
            sx = np.where(inside, cx + (X - cx) * s, sx)
            seen = cy + (new - cy) * s
            white = np.where(inside, smooth(L - 5, L - 2, seen), white)
            new = np.where(inside, np.clip(seen, U + 1, L - 1), new)
        sy = np.where(near, new, sy)
    out = sample(img, sx - 0.5, sy - 0.5)
    if plain.any():
        tone = np.median(img[430:500, 485:545].reshape(-1, 3), 0)
        lit = tone * (1 - dusk[..., None] * np.array([0.1, 0.19, 0.2]))
        out = out * (1 - plain[..., None]) + lit * plain[..., None]
    if white.any():
        xs, eye = [p[0] for p in face["eyes"][0]["upper"]], face["eyes"][0]
        near = round(xs[0] + (eye["iris"][0] - eye["iris"][2] - xs[0]) * 0.75)
        ball = np.median(img[round(eye["iris"][1]) : round(eye["iris"][1]) + 16, near - 6 : near + 6].reshape(-1, 3), 0)
        out = out * (1 - white[..., None]) + ball * white[..., None]
    if veil.any():
        # Clean skin from the bridge of the nose, warmed like a cheek.
        patch = img[430:500, 485:545].reshape(-1, 3)
        tone = np.median(patch, 0)
        cheek = np.median(img[590:620, 250:330].reshape(-1, 3), 0)
        fill = tone + (cheek - tone) * smooth(y0 + 150, y1, Y)[..., None]
        ink = np.percentile(img[300:440, 60:400].reshape(-1, 3), 3, axis=0)
        fill = fill * (1 - tar[..., None]) + ink * tar[..., None]
        out = out * (1 - veil[..., None]) + fill * veil[..., None]
    if set_.get("crease"):
        out = strain(out, X, Y, face, img)
    return out


def stroke(X, Y, pts, width):
    """A tapered pen line, as coverage."""
    best = np.zeros_like(X)
    total = len(pts) - 1
    for i in range(total):
        (ax, ay), (bx, by) = pts[i], pts[i + 1]
        dx, dy = bx - ax, by - ay
        t = np.clip(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        along = (i + t) / total
        w = width * np.sin(np.pi * np.clip(along, 0.04, 0.96)) ** 0.6
        best = np.maximum(best, 1 - smooth(w - 0.9, w + 0.9, np.hypot(X - ax - t * dx, Y - ay - t * dy)))
    return best


def strain(out, X, Y, face, img):
    ink = np.median(img[430:500, 485:545].reshape(-1, 3), 0) * np.array([0.52, 0.4, 0.42])
    inner = sorted(face["brows"][0])[-1]
    other = sorted(face["brows"][1])[0]
    lines = [
        [(inner[0] + 26, inner[1] + 2), (inner[0] + 33, inner[1] + 24), (inner[0] + 28, inner[1] + 46)],
        [(other[0] - 26, other[1] + 2), (other[0] - 33, other[1] + 24), (other[0] - 28, other[1] + 46)],
    ]
    for k, eye in enumerate(face["eyes"]):
        pts = sorted(eye["lower"])
        x, y = (pts[0] if k == 0 else pts[-1])
        s = 1 if k == 0 else -1
        floor = max(p[1] for p in pts)
        lines.append([(x + s * 30, floor + 20), (x + s * 75, floor + 33), (x + s * 130, floor + 31)])
    for pts in lines:
        c = stroke(X, Y, pts, 2.6)[..., None] * 0.8
        out = out * (1 - c) + ink * c
    return out


# up, down: how far the lips part. span: mouth width. curl: corners up.
# full: how much of its height the lower lip keeps.
# teeth: a row of upper teeth in pixels, or 'all' for a clenched jaw.
MOUTHS = [
    dict(up=9, down=17, span=1.06, curl=-6, teeth="all", flat=5),  # clench
    dict(up=10, down=58, span=0.96, curl=2, teeth=15, tongue=1, flat=2.4),  # shout
    dict(up=5, down=27, span=0.92, curl=0, teeth=11, flat=2.4),  # breath
    dict(up=8, down=36, span=0.52, curl=-3, flat=2, full=0.7),  # gasp
    dict(up=3, down=46, span=1.1, curl=20, teeth=18, tongue=1, flat=2.2),  # grin
    dict(span=1.08, curl=13),  # smile
    dict(span=0.9, curl=-17),  # frown
    dict(up=3, down=13, span=0.84, curl=-10, flat=2.2),  # slack
    dict(up=7, down=11, span=0.98, curl=-15, teeth="all", flat=4),  # grimace
]


def mouth(img, face, set_):
    line_ = sorted(face["mouth"])
    a, b = line_[0][0], line_[-1][0]
    mid, half = (a + b) / 2, (b - a) / 2
    top, bottom = face["lips"]
    x0 = round(mid) - MOUTH[0] // 2
    y0 = min(top - 24, min(a_[1] for a_ in line_) - 28, 1020 - MOUTH[1])
    S = 2
    X, Y = np.meshgrid(x0 + (np.arange(MOUTH[0] * S) + 0.5) / S, y0 + (np.arange(MOUTH[1] * S) + 0.5) / S)
    low = y0 + MOUTH[1]
    span = 1 + (set_.get("span", 1) - 1) * (1 - smooth(bottom + 12, low - 14, Y))
    reach = MOUTH[0] / 2
    far = np.abs(X - mid)
    # Narrow or widen about the middle, and come back to rest at the edge.
    u = np.where(far < half * span, far / span, half + (far - half * span) * (reach - half) / (reach - half * span))
    x = mid + np.sign(X - mid) * u
    n = np.clip((x - mid) / half, -1.35, 1.35)
    even = face_level(line_, x, mid, half, set_)
    hold = smooth(y0, y0 + 20, Y) * (1 - smooth(bottom + 30, y0 + MOUTH[1], Y))
    edge = 1 - smooth(1.05, 1.4, np.abs((X - mid) / (half * span)))
    y = Y + (set_.get("curl", 0) * np.minimum(np.abs(n), 1.2) ** 2.2 - even) * hold * edge
    M = line(line_, np.clip(x, a, b))
    p = (1 - np.clip(np.abs(n), 0, 1) ** set_.get("flat", 2)) ** (0.62 if set_.get("flat", 2) < 3 else 0.8)
    # Past this row the painting turns under the chin. No lip may reach it.
    # A lip with no room to drop grows thinner, and the upper one gives more.
    thick = bottom - line(line_, mid)
    give = max(0, 962 - bottom)
    wish = set_.get("down", 0)
    drop = min(wish, give + 0.42 * thick)
    sag = min(drop - (1 - set_.get("full", 1)) * thick, give) * p
    up, down = (set_.get("up", 0) + 0.34 * (wish - drop)) * p, drop * p
    lift, sink = M - up, M + down
    # Each lip moves whole. The skin beyond it gives.
    lip = top + (M - M.mean()) * 0
    above = np.where(y > lip - up, y + up, y0 + (y - y0) * (lip - y0) / np.maximum(lip - up - y0, 1))
    end = y0 + MOUTH[1]
    chin = bottom + 4
    below = np.where(
        y < chin + sag,
        chin + (y - chin - sag) * (chin - M) / np.maximum(chin + sag - sink, 1),
        chin + (y - chin - sag) * (end - chin) / np.maximum(end - chin - sag, 1),
    )
    src = np.where(y < lift, above, np.where(y > sink, below, M))
    out = sample(img, x - 0.5, src - 0.5)
    # The corner marks of the painted smile would stay behind. Lay skin over.
    side = np.where(X < mid, a - 52, b + 52)
    skin = sample(img, side - 0.5, np.clip(src, y0, bottom + 40) - 0.5)
    level = np.where(X < mid, line_[0][1], line_[-1][1])
    gone = smooth(0.9, 0.97, np.abs(n)) * (1 - smooth(46, 72, np.abs(src - level) + np.maximum(np.abs(x - mid) - half, 0)))
    out = out * (1 - gone[..., None]) + skin * gone[..., None]
    tick = set_.get("curl", 0)
    for s_ in (-1, 1):
        cx = mid + s_ * half * set_.get("span", 1) * 0.97
        cy = (line_[0][1] if s_ < 0 else line_[-1][1]) if tick == 13 else line(line_, mid)
        cy -= tick
        bend = -6 if tick >= 0 else 6
        c = stroke(X, Y, [(cx - s_ * 9, cy + 1 - bend * 0.5), (cx, cy), (cx + s_ * 8, cy + bend * 0.9)], 2.7)[..., None]
        out = out * (1 - c * 0.85) + np.array([60, 20, 28.0]) * c * 0.85
    if set_.get("down"):
        ink = np.array([38, 10, 20.0])
        deep = np.array([104, 22, 38.0])
        gap = np.maximum(up + down, 1e-3)
        s = np.clip((y - lift) / gap, 0, 1)
        inside = deep * (0.5 + 0.5 * s)[..., None] + ink * (0.5 - 0.5 * s)[..., None]
        white = np.array([252, 249, 246.0])
        shade = np.array([190, 176, 196.0])
        teeth = set_.get("teeth")
        if set_.get("tongue"):
            c = 1 - smooth(0.9, 1.06, np.hypot(n / 0.62, (y - sink + 1) / (0.5 * drop)))
            tongue = np.array([224, 98, 104.0]) * (0.8 + 0.2 * smooth(0.5, 1, s))[..., None]
            inside = inside * (1 - c[..., None]) + tongue * c[..., None]
        if teeth == "all":
            row = 1 - smooth(0.84, 0.93, np.abs(n))
            lit = shade + (white - shade) * smooth(0, 0.3, s)[..., None] * (1 - 0.35 * np.abs(n))[..., None]
            bite = 1 - smooth(0.9, 2.1, np.abs(y - lift - gap * 0.47))
            k = np.sign(n) * np.abs(n) ** 0.86 * 6.2
            gaps = (1 - smooth(0.02, 0.075, np.abs(k - np.round(k)))) * 0.34
            dark = np.clip(bite * 0.72 + gaps, 0, 0.85)
            lit = lit * (1 - dark)[..., None] + np.array([92, 52, 70.0]) * dark[..., None]
            inside = inside * (1 - row[..., None]) + lit * row[..., None]
        elif teeth:
            depth = teeth * (1 - np.clip(np.abs(n) / 0.9, 0, 1) ** 3)
            row = 1 - smooth(depth - 1.2, depth + 1, y - lift)
            lit = shade + (white - shade) * smooth(0, 7, y - lift)[..., None]
            inside = inside * (1 - row[..., None]) + lit * row[..., None]
        cover = (smooth(-0.6, 0.6, y - lift) * smooth(-0.6, 0.6, sink - y) * (gap > 1.2))[..., None]
        out = out * (1 - cover) + inside * cover
        open_ = smooth(1, 5, gap)
        pen = np.maximum(1 - smooth(1.3, 2.6, np.abs(y - lift)), (1 - smooth(0.7, 1.9, np.abs(y - sink))) * 0.85) * open_ * (np.abs(n) < 1)
        out = out * (1 - pen[..., None]) + np.array([48, 14, 24.0]) * pen[..., None]
    out = out.reshape(MOUTH[1], S, MOUTH[0], S, 3).mean((1, 3))
    return out, (x0, y0)


def face_level(line_, x, mid, half, set_):
    """Straighten a crooked smile for a mouth that needs both sides."""
    if "curl" not in set_ or set_.get("curl") == 13:
        return 0
    a, b = line_[0], line_[-1]
    rest = (a[1] + b[1]) / 2
    centre = line(line_, mid)
    n = np.clip((x - mid) / half, -1.2, 1.2)
    smile = centre - rest
    tilt = (a[1] - b[1]) / 2
    return smile * np.abs(n) ** 2.2 + tilt * np.sign(n) * np.abs(n) ** 1.6


def half(a):
    h, w = a.shape[:2]
    return a.reshape(h // 2, 2, w // 2, 2, -1).mean((1, 3))


def feather(h, w, n):
    y, x = np.mgrid[0:h, 0:w]
    near = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))
    return smooth(0, n, near)


def sheet(who):
    img, face = atlas(who), FACES[who]
    out = np.zeros((1024, 1024, 4))
    out[..., :3] = np.median(img[430:500, 485:545].reshape(-1, 3), 0)
    for i, set_ in enumerate(EYESETS):
        tile = half(eyes(img, face, set_))
        h, w = tile.shape[:2]
        x, y = (i % 2) * 512, (i // 2) * h
        out[y : y + h, x : x + w, :3] = tile
        out[y : y + h, x : x + w, 3] = 255 * feather(h, w, 9)
    for i, set_ in enumerate(MOUTHS):
        tile, spot = mouth(img, face, set_)
        tile = half(tile)
        h, w = tile.shape[:2]
        x, y = (i % 5) * 204, 708 + (i // 5) * 124
        out[y : y + h, x : x + w, :3] = tile
        out[y : y + h, x : x + w, 3] = 255 * feather(h, w, 9)
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), "RGBA"), spot


if __name__ == "__main__":
    for who in sys.argv[1:] or FACES:
        picture, spot = sheet(who)
        picture.save(ART / f"{who}-face.webp", quality=84, alpha_quality=80, method=6)
        print(who, "mouth at", spot, (ART / f"{who}-face.webp").stat().st_size)
