"""Mark what is alive in each arena's painting.

The sky shader (src/render/district.ts) reads one small map per arena:

    red     cloud and mist that drifts
    green   below the waterline, water. Above it, branches, palms and cloth
    blue    lights. A third is lanterns, half is windows, each on its own, and
            full is a sign

Shapes are traced by hand on a 2000 pixel wide copy of the painting and cut
back by its colours, then softened, so nothing that stands still is dragged.

    python3 tools/living.py            # writes public/art/<arena>-life.webp
    python3 tools/living.py --proof d  # also lays each map over its painting, in d
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ART = Path(__file__).resolve().parent.parent / 'public' / 'art'
PROOF = sys.argv[sys.argv.index('--proof') + 1] if '--proof' in sys.argv else None
W = 2000


def tones(blue, lanterns=()):
    """One spot of the map is one kind of lamp. Left soft, the rim of a window
    passes for a lantern, and the sky shader lights it up as a square."""
    k = blue.width / W
    out = blue.point([0 if v < 60 else 119 if v < 196 else 255 for v in range(256)])
    for box in lanterns:
        box = tuple(round(n * k) for n in box)
        out.paste(blue.crop(box).point([0 if v < 30 else 85 for v in range(256)]), box[:2])
    # The rim of a sign is the sign too. Taken for windows, it goes out in squares.
    sign = out.point([0] * 255 + [255]).filter(ImageFilter.MaxFilter(7))
    rim = ImageChops.multiply(sign, out.point([0] * 119 + [255] + [0] * 136))
    out.paste(255, (0, 0), rim)
    return out


class Map:
    # Boxes on the wide copy where a light breathes and never goes out.
    lanterns = ()

    def __init__(self, arena):
        self.arena = arena
        im = Image.open(ART / f'{arena}.webp').convert('RGB')
        self.h = round(W * im.height / im.width)
        self.im = im.resize((W, self.h), Image.LANCZOS)
        px = np.asarray(self.im, np.float32) / 255
        self.r, self.g, self.b = px[..., 0], px[..., 1], px[..., 2]
        self.top, self.low = px.max(-1), px.min(-1)
        self.sat = (self.top - self.low) / np.maximum(self.top, 1e-3)
        self.luma = px @ np.array([0.299, 0.587, 0.114], np.float32)
        self.y, self.x = np.mgrid[0:self.h, 0:W].astype(np.float32)
        self.ch = [np.zeros((self.h, W), np.float32) for _ in range(3)]

    def poly(self, *shapes, soft=0):
        """A mask of polygons, boxes (x0, y0, x1, y1) and discs (x, y, r)."""
        im = Image.new('L', (W, self.h))
        d = ImageDraw.Draw(im)
        for s in shapes:
            if isinstance(s[0], tuple):
                d.polygon(s, fill=255)
            elif len(s) == 3:
                x, y, r = s
                d.ellipse((x - r, y - r, x + r, y + r), fill=255)
            else:
                d.rectangle(s, fill=255)
        if soft:
            im = im.filter(ImageFilter.GaussianBlur(soft))
        return np.asarray(im, np.float32) / 255

    def put(self, k, mask, value=1.0):
        self.ch[k] = np.maximum(self.ch[k], mask * value)

    def cut(self, k, mask):
        self.ch[k] = self.ch[k] * (1 - mask)

    def save(self, soft=(9, 7, 0), width=512):
        """Shrink inward before softening, so a map falls to nothing by the
        edge of whatever it must leave alone."""
        out = []
        size = (width, round(width * self.h / W))
        for k, s in enumerate(soft):
            m = np.clip(self.ch[k], 0, 1)
            if s:
                blur = lambda a: np.asarray(
                    Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s)),
                    np.float32) / 255
                m = np.clip(blur(m) * 2 - 1, 0, 1)
                m = blur(m) * np.clip(m * 8, 0, 1) ** 0.5
            im = Image.fromarray((m * 255).astype(np.uint8)).resize(size, Image.BOX)
            # Sixteen levels are plenty for a soft map, and pack to a few KB.
            out.append(Image.fromarray((np.round(np.asarray(im, np.float32) / 17) * 17).astype(np.uint8)))
        out[2] = tones(out[2], self.lanterns)
        im = Image.merge('RGB', out)
        path = ART / f'{self.arena}-life.webp'
        im.save(path, lossless=True, quality=100, method=6)
        print(f'{path.name:22} {im.width}x{im.height} {path.stat().st_size:7,}')
        if PROOF:
            big = np.asarray(im.resize((W, self.h), Image.BILINEAR), np.float32)
            base = np.asarray(self.im, np.float32)
            Path(PROOF).mkdir(parents=True, exist_ok=True)
            Image.fromarray(np.clip(base * 0.45 + big * 0.55, 0, 255).astype(np.uint8)).save(
                Path(PROOF) / f'{self.arena}.jpg', quality=88)


def grow(mask, n):
    im = Image.fromarray((np.clip(mask, 0, 1) * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.MaxFilter(n * 2 + 1)), np.float32) / 255


def panorama():
    m = Map('panorama')
    m.put(0, (m.y < 200).astype(np.float32))
    m.cut(0, m.poly(
        (492, 162, 72), (1524, 136, 20),
        ((668, 0), (676, 0), (688, 120), (716, 262), (632, 262), (656, 120)),
        (924, 176, 996, 353), (996, 158, 1172, 353), (1848, 176, 2000, 353), (0, 186, 120, 353)))
    # Round every roof and mast that stands against the water, or they bend with it.
    bay = m.poly(
        ((266, 256), (459, 254), (559, 253), (560, 270), (508, 276), (517, 286), (513, 289), (469, 289),
         (467, 281), (458, 281), (457, 287), (451, 287), (441, 287), (440, 282), (433, 282), (432, 287),
         (424, 287), (423, 279), (402, 278), (396, 282), (395, 289), (363, 293), (362, 282), (353, 282),
         (352, 292), (316, 292), (313, 293), (272, 295), (271, 287), (262, 286), (250, 289), (246, 293),
         (238, 294), (237, 287), (228, 287), (227, 291), (220, 287), (205, 286), (201, 281), (200, 274),
         (220, 273), (258, 271), (258, 267), (246, 263), (235, 258)),
        ((1314, 279), (1371, 279), (1377, 289), (1433, 288), (1433, 270), (1459, 270), (1460, 282), (1478, 282),
         (1480, 270), (1600, 270), (1602, 282), (1620, 282), (1621, 270), (1673, 270), (1673, 280), (1681, 281),
         (1681, 288), (1646, 289), (1645, 300), (1588, 300), (1586, 304), (1564, 304), (1542, 303), (1540, 311),
         (1528, 311), (1527, 301), (1509, 301), (1508, 311), (1493, 311), (1491, 287), (1477, 287), (1476, 311),
         (1459, 302), (1429, 311), (1427, 300), (1400, 299), (1399, 295), (1362, 292), (1355, 292), (1354, 282),
         (1332, 282), (1331, 292), (1314, 292)))
    m.put(1, bay)
    # Lamps on the islands and along the piers burn steadily.
    shore = m.poly(
        ((128, 250), (300, 246), (512, 246), (596, 262), (520, 275), (560, 291), (410, 291), (150, 280)),
        ((1166, 264), (1380, 264), (1480, 268), (1700, 268), (1850, 262), (1850, 290), (1620, 300),
         (1420, 302), (1166, 296)))
    lights = ((m.y > 226) & (m.luma > 0.42) & (shore < 0.5)).astype(np.float32)
    m.put(2, grow(lights, 2), 0.5)
    m.cut(2, m.poly((640, 0, 712, 262)))
    # The red lamps up the tower and the two bridge masts are one sign each.
    m.put(2, m.poly((668, 70, 680, 92), (1464, 228, 1474, 280), (1605, 228, 1616, 280)))
    m.save(soft=(5, 3, 0), width=1024)


def shrine():
    m = Map('shrine')
    m.put(0, (m.y < 392).astype(np.float32))
    blossom = [
        ((0, 0), (716, 0), (640, 66), (566, 140), (470, 146), (366, 190), (280, 236), (180, 292), (0, 268)),
        ((2000, 0), (1500, 0), (1380, 76), (1560, 140), (1600, 190), (1740, 210), (1760, 262), (1960, 276),
         (2000, 260)),
    ]
    boughs = m.poly(*blossom)
    m.put(1, boughs, 0.8)
    m.cut(0, grow(boughs, 6))
    m.cut(0, m.poly(
        (994, 281, 132),
        # Mountains, both shores, the gate and the pagoda.
        ((0, 300), (110, 300), (150, 292), (250, 330), (390, 300), (500, 370), (560, 392), (560, 420), (0, 420)),
        (478, 282, 786, 400),
        ((780, 400), (850, 392), (960, 420), (1100, 400), (1190, 380), (1260, 396), (1260, 420), (780, 420)),
        ((1260, 420), (1290, 380), (1330, 336), (1410, 336), (1430, 300), (1470, 236), (1500, 236),
         (1540, 330), (1610, 330), (1730, 284), (1880, 330), (2000, 310), (2000, 420))))
    m.put(1, (m.y > 486).astype(np.float32))
    m.cut(1, m.poly(
        (534, 380, 594, 516), (676, 380, 730, 516),
        ((0, 410), (40, 410), (84, 540), (124, 590), (180, 620), (250, 672), (0, 672)),
        ((2000, 430), (1940, 480), (1930, 560), (1870, 570), (1820, 620), (1820, 672), (2000, 672))))
    lamps = [(233, 552, 24), (324, 586, 30), (427, 522, 13), (133, 510, 9), (161, 511, 8), (87, 505, 8),
             (325, 504, 7), (348, 504, 7), (769, 501, 7), (787, 501, 7), (822, 497, 6), (1197, 511, 9),
             (1222, 510, 8), (1588, 542, 17), (1625, 527, 14), (1686, 592, 30), (1758, 566, 27),
             (1710, 503, 7), (1725, 503, 7), (1850, 516, 11), (1916, 508, 10)]
    # A lantern rides the swell rather than wobbling with it.
    m.cut(1, m.poly(*[(x, y, r + 5) for x, y, r in lamps]) * 0.62)
    m.put(2, m.poly(*lamps), 0.5)
    m.lanterns = ((0, 420, 2000, 672),)
    m.put(2, m.poly((1440, 330, 1530, 414)) * grow((m.luma > 0.5) & (m.r > m.b), 1), 0.5)
    m.save()


def neon():
    m = Map('neon')
    m.put(0, (m.y < 300).astype(np.float32))
    m.cut(0, m.poly(
        ((0, 76), (20, 76), (110, 20), (140, 20), (210, 84), (320, 84), (390, 150), (600, 170), (620, 260),
         (650, 220), (700, 220), (800, 260), (860, 230), (900, 196), (956, 180), (1020, 180), (1036, 90),
         (1080, 20), (1120, 20), (1170, 150), (1180, 200), (1310, 160), (1390, 160), (1440, 250),
         (1560, 290), (1630, 250), (1700, 190), (1760, 190), (1830, 250), (1900, 170), (2000, 160),
         (2000, 340), (0, 340))))
    lit = (m.luma > 0.46) | ((m.top > 0.72) & (m.sat > 0.35) & (m.r > 0.55))
    glass = lit.astype(np.float32) * (m.y > 180)
    signs = m.poly(
        (212, 334, 272, 412), (684, 380, 744, 452), (548, 572, 618, 646),
        (1732, 266, 1824, 358), (1582, 402, 1642, 492), (1688, 480, 1762, 526), (1474, 522, 1526, 582))
    # The great tower only breathes, like a lantern.
    tower = m.poly((1030, 160, 1166, 300))
    m.lanterns = ((1030, 160, 1166, 300),)
    m.put(2, grow(glass, 1) * (1 - signs) * (1 - tower), 0.5)
    m.put(2, grow(glass, 1) * tower, 0.3)
    m.put(2, grow(lit.astype(np.float32), 2) * signs)
    # The carp goes out with the whole of its dish, glass and glow.
    dish = [(508 + 120 * np.cos(a), 369 + 141 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 72)]
    m.put(2, m.poly(tuple(dish)))
    # Nothing flickers on the train or where it runs.
    m.cut(2, m.poly(((618, 510), (820, 424), (1400, 392), (1520, 380), (1520, 450), (1020, 540), (618, 600))))
    vines = m.poly(((0, 224), (96, 240), (70, 350), (60, 520), (0, 560)),
                   ((1630, 372), (1730, 372), (1700, 470), (1650, 450)))
    m.put(1, vines * grow((m.g > m.r).astype(np.float32), 3), 0.55)
    m.save()


def summit():
    m = Map('summit')
    m.put(0, (m.y < 262).astype(np.float32))
    m.cut(0, m.poly(
        ((600, 290), (700, 236), (820, 180), (890, 128), (960, 170), (1060, 240), (1170, 290)),
        (1420, 176, 1790, 300)))
    sea = (((m.y > 322) & (m.sat < 0.62) & (m.luma > 0.5)) | (m.y > 496)).astype(np.float32)
    sea = np.minimum(sea, (m.y - 322) / 60).clip(0, 1)
    m.put(0, sea)
    m.cut(0, m.poly(
        # The great peak and the two ridges that stand out of the cloud.
        ((470, 352), (620, 270), (1180, 270), (1290, 350), (1290, 400), (1200, 436), (1040, 436), (880, 470),
         (740, 470), (620, 440), (540, 380)),
        ((160, 470), (320, 440), (400, 470), (548, 526), (440, 530), (180, 500)),
        ((1000, 484), (1100, 436), (1216, 460), (1120, 494)),
        ((20, 360), (150, 324), (270, 360), (430, 300), (480, 360), (600, 420), (560, 460), (320, 430), (120, 392)),
        # The temple rock, then the firs at both sides.
        ((1216, 612), (1236, 400), (1400, 300), (1800, 300), (1900, 440), (1880, 500), (1760, 560), (1660, 620),
         (1470, 640), (1330, 672), (1330, 600)),
        ((0, 330), (40, 340), (90, 400), (130, 392), (170, 470), (220, 540), (255, 490), (300, 560), (340, 590),
         (376, 560), (420, 640), (480, 636), (500, 674), (0, 674)),
        ((1590, 674), (1690, 590), (1780, 580), (1870, 480), (1920, 490), (1980, 420), (2000, 410), (2000, 674))))
    m.put(1, m.poly(((1630, 184), (1700, 196), (1786, 214), (1786, 238), (1740, 262), (1630, 236))))
    gold = ((m.r > 0.7) & (m.g > 0.5) & (m.b < 0.55)).astype(np.float32) * m.poly((1380, 250, 1770, 460))
    m.put(2, grow(gold, 2), 0.5)
    m.save()


def tide():
    m = Map('tide')
    green = ((m.g > m.r * 0.92) & (m.b < m.g * 0.72) & (m.luma < 0.62)).astype(np.float32)
    left = ((0, 0), (430, 0), (640, 90), (660, 130), (520, 120), (530, 230), (470, 340), (400, 240), (330, 170),
            (250, 160), (200, 130), (90, 200), (0, 260))
    right = ((1380, 0), (1980, 0), (2000, 300), (1940, 260), (1800, 150), (1690, 170), (1560, 350), (1520, 300),
             (1530, 170), (1380, 280))
    crowns = m.poly(left, right)
    m.put(0, (m.y < 404).astype(np.float32))
    m.cut(0, grow(green * (m.y < 404), 5))
    m.cut(0, m.poly(
        (1021, 380, 98), ((130, 420), (240, 350), (270, 350), (340, 400), (460, 356), (600, 296), (700, 360), (800, 420)),
        ((0, 560), (160, 300), (270, 150), (310, 150), (170, 330), (40, 560)),
        ((1720, 120), (1760, 130), (1900, 320), (2000, 420), (2000, 560), (1860, 340)),
        (1270, 360, 1340, 430), (1422, 378, 1468, 424), ((1690, 420), (1840, 340), (1960, 320), (2000, 320), (2000, 440))))
    m.put(1, crowns * grow(green, 7), 0.9)
    m.put(1, (m.y > 420).astype(np.float32))
    m.cut(1, grow(green * (m.y > 404) * m.poly((0, 420, 660, 731), (1640, 330, 2000, 731)), 4) * (m.y > 404))
    m.cut(1, m.poly(
        ((0, 400), (70, 400), (30, 560), (200, 540), (290, 590), (440, 640), (440, 690), (620, 690), (620, 731), (0, 731)),
        ((1570, 490), (1700, 440), (2000, 420), (2000, 731), (1290, 731), (1480, 700), (1700, 640), (1830, 580),
         (1850, 540), (1780, 520), (1690, 524)),
        (1276, 404, 1338, 428), (1424, 404, 1468, 424)))
    m.save()


def evenfall():
    m = Map('evenfall')
    m.put(0, ((m.y - 372) / 70).clip(0, 1))
    m.put(2, m.poly((1250, 270, 12)))
    m.save(soft=(4, 0, 0))


for paint in (panorama, shrine, neon, summit, tide, evenfall):
    paint()
