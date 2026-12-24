from vrm import Vrm
from mesh import *
import random
from sculpt import head, groom
import couture
import regalia
import challengers

skin = "ffdfcd"
black = "18172a"
ink = "0b0b16"
coal = "28273b"
blue = "273359"
white = "fff9f0"
gold = "ffbc57"
silver = "ceecff"
light = "b6fbff"
red = "f51837"
scarlet = "a40925"
lilac = "1b52c7"
navy = "1c1839"
v = Vrm(".studio/hair-sample-female.vrm")
STITCH = 0
SKIN = 1
METAL = 2
HAIR = 3
FACE = 4
EYE = 5
LASH = 6
LUME = 7
SNOW = 8
LOCK = 9
LEATHER = 10
KNIT = 11
RUBBER = 12


class Fighter(Couturier):
    def __init__(self, who):
        super().__init__(who)
        self.k = who == "kaia"
        self.accent = red if self.k else lilac
        self.color = gold if self.k else silver
        self.trim = "ff9040" if self.k else "54eaff"
        self.light = "ffc264" if self.k else "acffff"
        self.rng = random.Random(411 if self.k else 314)
        self.cast = who in challengers.styles
        if self.cast:
            challengers.palette(self)
        self.rig()
        self.figure()
        groom(self)
        # Slightly exaggerated illustrated head proportions keep the eyes
        # legible at phone scale. Taper the adjustment before the neck seam.
        for values, _ in self.parts["Weave"]:
            p = values["POSITION"]
            blend = smooth(1.421, 1.523, p[:, 1])[:, None]
            p += (p - [0, 1.46, 0]) * [0.071, 0.054, 0.043] * blend
        if self.cast:
            challengers.dress(self)
        else:
            self.torso()
            for d in (1, -1):
                self.arms(d)
                self.legs(d)
                self.shoes(d)
        regalia.equip(self)
        self.export("public/art/" + who + ".glb", ".temp/" + who + ".jpg")

    def sculpt(self, p):
        x, y, z = p.T * vec(-1, 1, -1)[:, None]
        h = np.interp(
            y,
            [0, 0.137, 0.552, 0.904, 0.944, 1.11, 1.2351, 1.3074, 1.35, 1.4219, 1.68],
            [0, 0.098, 0.523, 0.913, 0.956, 1.133, 1.268, 1.35, 1.40, 1.475, 1.705],
        )
        face = smooth(1.34, 1.405, y)
        waist = smooth(0.78, 1.18, y)
        upper = smooth(1.24, 1.294, y)
        w = 1.14 + (0.07 if self.k else 0.03) * waist + 0.13 * upper
        xp = x * w * (1 - face) + x * (0.86 if self.k else 0.88) * face
        xp -= np.sign(x) * np.maximum(abs(x) - 0.14, 0) * (0.13 if self.k else 0.10)
        zp = z * (1.14 - 0.24 * face) + 0.008 * face
        # Give the face a longer jaw, more defined chin and slightly narrower eyes.
        h += smooth(1.46, 1.42, y) * face * (-0.008 if self.k else -0.004)
        h += (
            np.exp(-(((y - 1.477) / 0.031) ** 2))
            * face
            * (1.477 - y)
            * (0.19 if self.k else 0.085)
        )
        return np.stack([xp, h, zp], axis=1)

    def rig(self):
        self.mapping = {}
        for i, joint in enumerate(v.nodes):
            if not joint["name"].startswith("J_Bip"):
                continue
            tok = joint["name"].split("_")
            if len(tok) != 4 or tok[3] not in [
                "Hips",
                "Spine",
                "Chest",
                "UpperChest",
                "Neck",
                "Head",
                "Shoulder",
                "UpperArm",
                "LowerArm",
                "Hand",
                "UpperLeg",
                "LowerLeg",
                "Foot",
                "ToeBase",
            ]:
                continue
            name = "" if tok[2] == "C" else tok[2]
            key = name + tok[3]
            self.bone(
                key, self.sculpt(v.joints[[i]])[0], self.mapping.get(v.parents[i])
            )
            self.mapping[i] = key
        for i in range(len(v.nodes)):
            if i not in self.mapping:
                self.mapping[i] = self.mapping.get(v.parents.get(i), "Hips")
        for side in ["L", "R"]:
            d = 1 if side == "L" else -1
            self.bone(side + "Tassel", [d * 0.148, 1.02, -0.06], "Hips")
            self.bone(side + "Tip", [d * 0.17, 0.835, -0.14], side + "Tassel")
            self.bone(side + "Lock", [0.088 * d, 1.56, 0.025], "Head")
        for i, pt in enumerate(
            [
                (0, 1.67, -0.083),
                (0, 1.65, -0.23),
                (0, 1.48, -0.30),
                (0, 1.29, -0.32),
                (0, 1.145, -0.29),
            ]
        ):
            self.bone("Tail" + str(i), pt, "Head" if not i else "Tail" + str(i - 1))
        self.pal = np.array(
            [self.names.index(self.mapping[i]) for i in range(len(v.nodes))], np.uint8
        )

    def remap(self, ji, w):
        # Fold discarded helper joints back onto their parent, keeping the authored blend.
        weight = np.zeros((len(ji), len(self.names)))
        np.add.at(weight, (np.arange(len(ji))[:, None], self.pal[ji]), w)
        ids = np.argsort(-weight, axis=1)[:, :4]
        return ids, np.take_along_axis(weight, ids, axis=1)

    def figure(self):
        head(self)
        if self.cast:
            return
        p, n, uv, j, w, ms = v.mesh(1)
        q = self.sculpt(p)
        tri = ms[0][1]
        x, y, z = q[tri].mean(axis=1).T
        # Compression layer, boots and bodice cover the lower body.
        cuts = [
            (y < 1.004, navy if not self.k else coal, KNIT),
            (
                (y >= 1.004) & (y < 1.12),
                "bf805c" if self.k else navy,
                SKIN if self.k else KNIT,
            ),
            (
                (y >= 1.12) & (y < 1.399) & (abs(x) < 0.165),
                black if self.k else "474475",
                KNIT,
            ),
            (((y >= 1.399) | (abs(x) >= 0.165)) & (y > 1.236), "ffffff", SKIN),
        ]
        self.body = q
        self.bj, self.bw = self.remap(j, w)
        for c, col, surface in cuts:
            if surface == SKIN:
                c = c & (abs(x) < 0.14) & (y < 1.512)
                col = "ffbc94" if self.k else "ffe0d4"
            if surface == KNIT:
                c = c & (y < 1.14)
            if self.k:
                c = c & (y > 0.844)
            t = tri[c & (abs(x) < 0.59) & (y > 0.138)]
            use, f = np.unique(t.ravel(), return_inverse=True)
            shade = np.ones(len(use))
            if surface != SKIN:
                shade = 0.87 + 0.1 * np.cos(q[use, 1] * 20)
                if not self.k:
                    shade = 0.85 + 0.14 * np.cos(q[use, 1] * 18)
            self.push(
                q[use],
                f,
                rgb(col)[None, :] * shade[:, None],
                (self.bj[use], self.bw[use]),
                surface,
                n=n[use] * vec(-1, 1, -1),
            )
        # Hide uncovered shoulder vertices below racing sleeve.

    def torso(self):
        K = self.k
        main = red if K else "fbf9ff"
        hi = gold if K else "75e9ff"

        def spine(p):
            t = np.interp(p[1], [0.955, 1.044, 1.163, 1.292], [0, 1, 2, 3])
            i = min(int(t), 2)
            bones = ["Hips", "Spine", "Chest", "UpperChest"]
            return split(t - i, bones[i], bones[i + 1])

        # Wrapped waist, double welt stitching and cast buckle
        self.lathe(
            [
                (0.917, 0.162, 0.111, 0, 0.001),
                (0.967, 0.156, 0.111, 0, 0.011),
                (1.01, 0.143, 0.11, 0, 0.018),
                (1.02, 0.135, 0.104, 0, 0.02),
            ],
            black if K else "3e3381",
            spine,
            LEATHER,
            36,
        )
        self.lathe(
            [
                (0.966, 0.161, 0.121, 0, 0.012),
                (0.971, 0.163, 0.125, 0, 0.012),
                (1.007, 0.152, 0.116, 0, 0.018),
                (1.012, 0.147, 0.114, 0, 0.018),
            ],
            ink if K else "5953bc",
            spine,
            LEATHER,
            44,
        )
        for h, r, d, col in [
            (0.971, 0.164, 0.126, coal if K else lilac),
            (1.005, 0.154, 0.119, scarlet if K else "add8fc"),
        ]:
            self.lathe(
                [(h - 0.003, r, d, 0, 0.014), (h + 0.003, r, d, 0, 0.014)],
                col,
                spine,
                METAL,
                42,
            )
        self.box([0, 0.99, 0.14], [0.075, 0.04, 0.015], self.color, spine, METAL)
        self.box([0, 0.99, 0.15], [0.062, 0.03, 0.008], ink, spine)
        for d in [-1, 1]:
            self.box(
                [0.011 * d, 0.99, 0.155],
                [0.007, 0.029, 0.003],
                self.light,
                spine,
                METAL,
                (0, 0, -d * 0.73),
            )
            for a in [0.48, 0.95, 1.85, 2.55]:
                self.box(
                    [d * 0.161 * sin(a), 0.987, 0.125 * cos(a) + 0.013],
                    [0.018, 0.058, 0.011],
                    coal if K else navy,
                    spine,
                    RUBBER,
                    (0, a * d, 0),
                )
                self.orb(
                    [d * 0.166 * sin(a), 0.996, 0.127 * cos(a) + 0.017],
                    0.0039,
                    self.color,
                    spine,
                    METAL,
                    8,
                )
        if not K:
            # Split swallowtail panels, separate follow-through chain on each hip.
            for d in [-1, 1]:
                b = "L" if d > 0 else "R"

                def cloth(p):
                    h = p[1]
                    if h > 0.87:
                        return split(smooth(0.87, 1.02, h), b + "Tassel", "Hips")
                    return split(smooth(0.64, 0.87, h), b + "Tip", b + "Tassel")

                for a in range(3):
                    offset = a * 0.008
                    end = [0.477, 0.35, 0.56][a] + 0.045 * d
                    pts = []
                    cols = []
                    for t in np.linspace(0, 1, 15):
                        for j in range(9):
                            x = j / 8
                            ang = (1.53 + 0.465 * a + 0.768 * x) + 0.16 * t
                            pts.append(
                                [
                                    d * ((0.168 + 0.09 * t) * sin(ang) + 0.04 * t * t),
                                    1.01
                                    - (1.01 - end) * t
                                    + 0.17 * t * t * abs(x - 0.5),
                                    0.129 * cos(ang)
                                    - 0.36 * t * t
                                    - 0.042 * t
                                    - 0.012 * sin(x * pi * 2) * t
                                    + offset,
                                ]
                            )
                            cols.append(
                                rgb("fafaff" if j not in [0, 8] else "89b6ff")
                                * (1.03 - 0.24 * sin(pi * t))
                            )
                    for j in [0, 8]:
                        self.tube(
                            pts[j::9],
                            0.0021 if a == 0 else 0.0014,
                            silver if a == 1 else self.trim,
                            cloth,
                            METAL,
                            5,
                            up=(1, 0, 0),
                        )
                    self.push(
                        pts,
                        ringfaces(15, 9, False),
                        cols,
                        cloth,
                        KNIT,
                        uv=[(j / 8, i / 14) for i in range(15) for j in range(9)],
                        tex=2 if a != 1 else 1,
                        invert=d == 1,
                    )
        else:
            for d in [-1, 1]:
                b = "L" if d > 0 else "R"
                self.box(
                    [d * 0.140, 0.934, -0.046],
                    [0.047, 0.069, 0.097],
                    black,
                    "Hips",
                    LEATHER,
                    (0, -0.32 * d, 0.13 * d),
                )
                self.box(
                    [d * 0.16, 0.949, -0.046],
                    [0.021, 0.036, 0.095],
                    coal,
                    "Hips",
                    LEATHER,
                    (0, -0.32 * d, 0.13 * d),
                )
                if d == -1:
                    for i in range(4):
                        f = i / 4
                        self.box(
                            [d * 0.174, 0.96 - 0.009 * i, -0.047],
                            [0.004, 0.005, 0.04],
                            self.trim,
                            "Hips",
                            LUME,
                        )
                for j in range(2):
                    pts = []
                    for t in np.linspace(0, 1, 8):
                        for x in (-1, 1):
                            pts.append(
                                [
                                    d
                                    * (
                                        0.148
                                        + 0.066 * t
                                        + 0.042 * x * t * 0.16
                                        + 0.024 * j
                                    ),
                                    0.985 - (0.35 - 0.10 * j) * t,
                                    0.074
                                    - 0.035 * j
                                    - 0.18 * t
                                    - 0.068 * t * t
                                    + 0.012 * x,
                                ]
                            )
                    self.push(
                        pts,
                        ringfaces(8, 2, False),
                        "ff411b" if j == 1 else scarlet,
                        b + "Tassel",
                        LEATHER,
                    )
        # Wide bias-cut bodice over the base, with tailored shoulders
        rings = [
            (1.105, 0.115, 0.09, 0, 0.046),
            (1.12, 0.121, 0.094, 0, 0.047),
            (1.167, 0.138, 0.104, 0, 0.048),
            (1.205, 0.144, 0.109, 0, 0.045),
            (1.243, 0.148, 0.125, 0, 0.049),
            (1.26, 0.149, 0.122, 0, 0.048),
            (1.31, 0.158, 0.102, 0, 0.03),
            (1.35, 0.16, 0.084, 0, 0.008),
            (1.38, 0.134, 0.073, 0, 0),
            (1.397, 0.065, 0.06, 0, -0.012),
        ]
        couture.quilt(self, rings, spine)
        # sloping V pattern on both flanks
        for d in [-1, 1]:
            if not K:
                for a in [1, -1]:
                    self.tube(
                        [
                            [d * 0.085, 1.123, a * 0.077 + 0.046],
                            [d * 0.11, 1.20, a * 0.075 + 0.046],
                            [d * 0.132, 1.257, a * 0.066 + 0.047],
                            [d * 0.145, 1.32, a * 0.055 + 0.028],
                            [d * 0.135, 1.35, a * 0.06 + 0.006],
                        ],
                        [0.005, 0.01, 0.013, 0.016, 0.017],
                        lilac,
                        spine,
                        LEATHER,
                        num=7,
                        up=(1, 0, 0),
                        flat=0.55,
                    )
        self.lathe(
            [
                (1.102, 0.117, 0.095, 0, 0.046),
                (1.114, 0.122, 0.096, 0, 0.047),
                (1.13, 0.126, 0.098, 0, 0.047),
            ],
            "151520" if K else "585491",
            spine,
            LEATHER,
            38,
        )
        if K:
            # Open cropped racing jacket with an oversized standing collar.
            jkt = [
                (1.118, 0.149, 0.118, 0, 0.031),
                (1.134, 0.156, 0.122, 0, 0.033),
                (1.16, 0.158, 0.119, 0, 0.03),
                (1.194, 0.171, 0.131, 0, 0.032),
                (1.26, 0.182, 0.139, 0, 0.03),
                (1.32, 0.191, 0.121, 0, 0.013),
                (1.372, 0.177, 0.104, 0, 0.002),
                (1.403, 0.115, 0.093, 0, -0.015),
                (1.443, 0.108, 0.096, 0, -0.021),
                (1.449, 0.105, 0.093, 0, -0.019),
            ]

            def wall(h, r, z, yoff, u, t):
                a = 0.50 + 0.22 * smooth(1.22, 1.40, h) + 0.16 * smooth(1.40, 1.44, h)
                b = a + t * (2 * pi - 2 * a)
                return [sin(b) * r * u, h, (cos(b) * z) * u + yoff]

            couture.sukajan(self, wall, jkt, spine)
            for end in (0, 1):
                edge = [wall(y, r, z, c, 1, end) for y, r, z, x, c in jkt]
                self.tube(edge, 0.0055, black, spine, LEATHER, num=7, up=(0, 0, 1))
                self.tube(
                    np.array(edge) + [0.003 * (1 - 2 * end), 0, 0.0035],
                    0.002,
                    gold,
                    spine,
                    METAL,
                    num=5,
                )
                if end == 0:
                    self.box(
                        [0.079, 1.205, 0.153],
                        [0.013, 0.049, 0.005],
                        gold,
                        spine,
                        METAL,
                        (0.25, 0, -0.1),
                    )
            self.tube(
                [wall(1.448, 0.106, 0.095, -0.02, 1, t) for t in np.linspace(0, 1, 39)],
                0.0043,
                ink,
                spine,
                LEATHER,
            )
            for d in (-1, 1):
                self.box(
                    [d * 0.009, 1.248, 0.179],
                    [0.006, 0.026, 0.003],
                    gold,
                    spine,
                    METAL,
                    (0, 0, -d * 0.62),
                )
        else:
            # Crossed lapels and piping
            for d in [1, -1]:
                pts = [
                    [0.056 * d, 1.399, 0.025],
                    [0.073 * d, 1.346, 0.105],
                    [0.042 * d, 1.289, 0.168],
                    [0.0, 1.24, 0.177],
                    [-0.06 * d, 1.177, 0.152],
                    [-0.11 * d, 1.106, 0.083],
                ]
                self.tube(
                    pts,
                    0.018,
                    navy,
                    spine,
                    LEATHER,
                    8,
                    up=(1, 0, 0),
                    flat=0.31,
                    samples=17,
                )
                self.tube(
                    np.array(pts) + [0.008 * d, 0.004, 0.003],
                    0.003,
                    self.trim,
                    spine,
                    LUME,
                    6,
                    samples=17,
                )
                # raised guard over clavicle
                self.tube(
                    [
                        [0.062 * d, 1.394, -0.031],
                        [0.102 * d, 1.395, -0.006],
                        [0.151 * d, 1.37, 0.023],
                        [0.189 * d, 1.35, 0.026],
                    ],
                    [0.019, 0.025, 0.027, 0.01],
                    white,
                    "UpperChest",
                    LEATHER,
                    10,
                    samples=12,
                    up=(0, 0, 1),
                )
            self.lathe(
                [
                    (0.996, 0.159, 0.126, 0, 0.018),
                    (1.014, 0.15, 0.123, 0, 0.02),
                    (1.074, 0.122, 0.102, 0, 0.039),
                    (1.133, 0.134, 0.106, 0, 0.039),
                ],
                "29274e",
                spine,
                LEATHER,
                40,
            )
            for i in range(3):
                y = 1.009 + 0.035 * i
                self.lathe(
                    [
                        (y, 0.155 - 0.012 * i, 0.124 - 0.01 * i, 0, 0.022 + 0.009 * i),
                        (
                            y + 0.008,
                            0.154 - 0.012 * i,
                            0.124 - 0.01 * i,
                            0,
                            0.022 + 0.009 * i,
                        ),
                    ],
                    lilac,
                    spine,
                    METAL,
                    40,
                )
            self.orb([0, 1.059, 0.153], (0.024, 0.035, 0.009), silver, spine, METAL)
            self.orb([0, 1.059, 0.16], (0.016, 0.025, 0.007), self.light, spine, LUME)
        # Neck band and pendant
        self.lathe(
            [
                (1.39, 0.063, 0.059, 0, -0.004),
                (1.42, 0.055, 0.054, 0, -0.005),
                (1.435, 0.055, 0.054, 0, -0.005),
            ],
            ink if K else navy,
            "Neck",
            LEATHER,
            25,
        )
        self.lathe(
            [(1.416, 0.057, 0.055, 0, -0.005), (1.421, 0.057, 0.055, 0, -0.005)],
            hi,
            "Neck",
            METAL,
            25,
        )
        self.box(
            [0, 1.418, 0.051],
            [0.016, 0.016, 0.007],
            hi,
            "Neck",
            METAL,
            (0, 0, pi * 0.25),
        )
        self.tube(
            [
                [0.043, 1.402, 0.035],
                [0.028, 1.37, 0.085],
                [0, 1.333, 0.132],
                [-0.028, 1.37, 0.085],
                [-0.043, 1.402, 0.035],
            ],
            0.0026,
            self.color,
            spine,
            METAL,
            7,
            samples=14,
        )
        self.orb([0, 1.331, 0.132], (0.007, 0.013, 0.005), hi, spine, METAL, 8)

    def arms(self, d):
        K = self.k
        side = "L" if d > 0 else "R"
        u, e, f = [side + s for s in ("UpperArm", "LowerArm", "Hand")]
        wr = abs(self.p[f][0])
        col = red if K else white

        def blend(p):
            x = abs(p[0])
            return (
                split(smooth(0.363, 0.454, x), u, e)
                if x > 0.19
                else split(smooth(0.081, 0.19, x), "UpperChest", u)
            )

        def sleeve(start, end, r1, r2, color, mat=LEATHER, bone=blend, count=16):
            xs = np.array([start, end])
            self.tube(
                np.stack([xs * d, xs * 0 + 1.339, (xs - 0.425) * 0.068 - 0.002], 1),
                [r1, r2],
                color,
                bone,
                mat,
                count,
            )

        couture.arm(self, d, blend, sleeve, u, e, wr)
        # hand wraps, wrist strap, leather glove with quilted knuckles
        sleeve(0.512, wr + 0.022, 0.042, 0.035, coal if K else navy, KNIT, e)
        for i in range(5):
            h = 0.542 + i * 0.014
            sleeve(
                h,
                h + 0.012,
                0.044 - 0.001 * i,
                0.044 - 0.001 * i,
                "242236" if K else "6860af",
                KNIT,
                e,
            )
        sleeve(wr - 0.07, wr - 0.006, 0.044, 0.047, black, LEATHER, e)
        for t in (wr - 0.068, wr - 0.02):
            sleeve(t, t + 0.008, 0.047, 0.048, self.color, METAL, e)
        sleeve(wr - 0.01, wr + 0.031, 0.044, 0.041, black, LEATHER, f)
        center = self.p[f]

        def pt(x, y, z):
            return center + vec(d * x, y, z)

        couture.gauntlet(self, d, f, pt)
        self.box(
            pt(-0.036, 0.046, 0),
            (0.03, 0.005, 0.037),
            scarlet if K else lilac,
            e,
            LEATHER,
        )
        self.box(
            pt(-0.036, 0.051, 0),
            (0.014, 0.003, 0.014),
            self.light,
            e,
            LUME,
            (0, 0.785, 0),
        )

    def legs(self, d):
        K = self.k
        side = "L" if d > 0 else "R"
        f = side + "Foot"
        j = side + "UpperLeg"
        b = side + "LowerLeg"

        def bones(p):
            if p[1] > 0.815:
                return split(smooth(0.82, 0.978, p[1]), j, "Hips")
            if p[1] < 0.188:
                return split(smooth(0.112, 0.18, p[1]), f, b)
            return split(smooth(0.471, 0.586, p[1]), b, j)

        def item(y, x, r, dep, z):
            return (y, r, dep, d * x, z)

        def strap(y, x, r, dep, z, h, col, kind=LEATHER):
            self.lathe(
                [
                    item(y + i * h, x, r * q, dep * q, z)
                    for i, q in [(0, 0.94), (0.07, 1), (0.93, 1), (1, 0.94)]
                ],
                col,
                bones,
                kind,
                25,
            )

        if K:
            # Gathered nylon pants. Shaped rings follow the bend of the knee.
            rows = [
                (0.186, 0.053, 0.041, 0.046, -0.031),
                (0.209, 0.052, 0.056, 0.063, -0.031),
                (0.22, 0.053, 0.072, 0.071, -0.031),
                (0.245, 0.054, 0.08, 0.08, -0.034),
                (0.255, 0.055, 0.068, 0.074, -0.034),
                (0.27, 0.054, 0.078, 0.085, -0.038),
                (0.31, 0.053, 0.073, 0.089, -0.043),
                (0.37, 0.055, 0.071, 0.086, -0.04),
                (0.44, 0.06, 0.071, 0.08, -0.026),
                (0.465, 0.06, 0.076, 0.081, -0.02),
                (0.485, 0.062, 0.068, 0.076, -0.011),
                (0.512, 0.065, 0.073, 0.074, -0.005),
                (0.544, 0.067, 0.067, 0.078, -0.008),
                (0.56, 0.07, 0.081, 0.083, -0.004),
                (0.593, 0.073, 0.079, 0.075, -0.003),
                (0.631, 0.077, 0.081, 0.081, -0.012),
                (0.703, 0.083, 0.083, 0.081, -0.006),
                (0.768, 0.085, 0.088, 0.097, -0.002),
                (0.791, 0.09, 0.094, 0.096, 0.001),
                (0.812, 0.089, 0.093, 0.097, 0.0),
                (0.855, 0.087, 0.097, 0.101, 0),
                (0.896, 0.082, 0.101, 0.11, 0),
                (0.932, 0.079, 0.089, 0.106, 0.002),
                (0.954, 0.072, 0.076, 0.086, 0.005),
            ]

            couture.trousers(self, rows, d, bones)
            strap(0.165, 0.054, 0.061, 0.063, -0.031, 0.06, ink)
            strap(0.185, 0.054, 0.062, 0.064, -0.031, 0.013, red)
            strap(0.715, 0.085, 0.094, 0.097, -0.006, 0.047, ink)
            strap(0.705, 0.085, 0.095, 0.094, -0.006, 0.009, scarlet)
            self.box(
                [0.172 * d, 0.788, -0.005],
                [0.052, 0.139, 0.113],
                black,
                j,
                LEATHER,
                (0.12, 0.04, d * 0.016),
            )
            self.box(
                [0.191 * d, 0.82, -0.002],
                [0.028, 0.055, 0.12],
                coal,
                j,
                LEATHER,
                (0.12, 0.04, d * 0.016),
            )
            self.box([0.205 * d, 0.792, 0], [0.009, 0.058, 0.021], ink, j)
            self.box([0.208 * d, 0.793, 0], [0.01, 0.018, 0.026], self.color, j, METAL)
            for y in [0.61, 0.64]:
                self.box(
                    [0.158 * d, y, 0],
                    [0.003, 0.012, 0.07],
                    red,
                    j,
                    LEATHER,
                    (0.35, 0, 0),
                )
        else:
            strap(0.695, 0.084, 0.084, 0.088, -0.008, 0.044, navy)
            strap(0.725, 0.084, 0.086, 0.088, -0.008, 0.011, silver, METAL)
            strap(0.743, 0.084, 0.088, 0.095, -0.002, 0.01, lilac)
            rows = [
                (0.12, 0.052, 0.055, 0.062, -0.03),
                (0.175, 0.053, 0.05, 0.058, -0.03),
                (0.25, 0.054, 0.045, 0.054, -0.033),
                (0.328, 0.053, 0.061, 0.066, -0.041),
                (0.389, 0.05, 0.064, 0.069, -0.047),
                (0.43, 0.055, 0.062, 0.068, -0.035),
                (0.493, 0.061, 0.057, 0.062, -0.016),
                (0.539, 0.065, 0.057, 0.061, -0.009),
                (0.568, 0.066, 0.063, 0.068, -0.01),
                (0.585, 0.067, 0.065, 0.071, -0.009),
            ]

            couture.boots(self, [item(*r) for r in rows], d, bones)
            strap(0.546, 0.067, 0.064, 0.072, -0.008, 0.045, navy)
            strap(0.586, 0.067, 0.066, 0.073, -0.008, 0.009, light, LUME)
            strap(0.476, 0.06, 0.063, 0.065, -0.016, 0.018, silver, METAL)
            strap(0.213, 0.053, 0.052, 0.062, -0.033, 0.015, lilac)
            for i in range(4):
                self.box(
                    [0.118 * d, 0.4 - i * 0.026, -0.037],
                    (0.005, 0.011, 0.059),
                    light,
                    b,
                    LUME,
                    (-0.4, 0, 0),
                )
            self.orb(
                [d * 0.126, 0.531, -0.004], (0.011, 0.034, 0.035), silver, b, METAL
            )
            self.orb([d * 0.134, 0.531, -0.004], (0.009, 0.019, 0.02), lilac, b, METAL)
            strap(0.824, 0.088, 0.099, 0.103, 0, 0.033, navy)
            self.box([0.183 * d, 0.838, 0.002], [0.025, 0.047, 0.04], silver, j, METAL)
            self.box([0.195 * d, 0.838, 0.002], [0.014, 0.032, 0.026], lilac, j, METAL)

    def shoes(self, d):
        side = "L" if d > 0 else "R"
        f = side + "Foot"
        toe = side + "ToeBase"
        b = side + "LowerLeg"
        K = self.k
        x = self.p[f][0]

        def weight(p):
            if p[2] > 0.04:
                return split(smooth(0.057, 0.134, p[2]), f, toe)
            return split(smooth(0.091, 0.2, p[1]), f, b)

        def shoe(rows, color, mat=LEATHER):
            pts = []
            cc = []
            for i, (h, w, l, z) in enumerate(rows):
                for k in range(28):
                    a = k / 28 * pi * 2
                    pts.append(
                        [
                            x + w * np.sign(sin(a)) * abs(sin(a)) ** 0.84,
                            h,
                            z + l * np.sign(cos(a)) * abs(cos(a)) ** 0.82,
                        ]
                    )
                    cc.append(rgb(color(i, k) if callable(color) else color))
            self.push(pts, ringfaces(len(rows), 28), cc, weight, mat)
            return pts[:28]

        rim = shoe(
            [
                (0.004, 0.057, 0.123, 0.044),
                (0.009, 0.061, 0.13, 0.044),
                (0.022, 0.062, 0.132, 0.046),
                (0.03, 0.06, 0.13, 0.046),
            ],
            ink,
            RUBBER,
        )
        # The underside faces the camera in Moonfall and during high kicks.
        # A closed fan with a printed tread fills the old gap at the heel.
        sole = np.array(rim + [[x, 0.004, 0.044]])
        uv = (sole[:, [0, 2]] - [x, 0.044]) / [0.124, -0.256] + 0.5
        faces = [[28, (j + 1) % 28, j] for j in range(28)]
        self.push(sole, faces, "ffffff", weight, FACE, uv=uv, tex=4)
        shoe(
            [
                (0.02, 0.062, 0.133, 0.046),
                (0.034, 0.063, 0.133, 0.046),
                (0.045, 0.062, 0.132, 0.045),
                (0.051, 0.059, 0.13, 0.042),
            ],
            "fcdec4" if K else "f6f0ff",
            RUBBER,
        )

        def dye(i, k):
            if self.cast:
                if i < 2 or k <= 3 or k >= 25:
                    return self.accent
                if i in (5, 6):
                    return self.trim
                return self.dark
            if i < 2:
                return red if K else lilac
            if k <= 4 or k >= 24:
                return coal if K else "ccd8ff"
            if i in (5, 6):
                return "ed1231" if K else "5a56cc"
            return "231a27" if K else "faf9ff"

        shoe(
            [
                (0.041, 0.062, 0.133, 0.047),
                (0.054, 0.061, 0.132, 0.047),
                (0.077, 0.057, 0.127, 0.044),
                (0.087, 0.056, 0.114, 0.033),
                (0.106, 0.056, 0.082, 0.006),
                (0.13, 0.055, 0.069, -0.023),
                (0.145, 0.053, 0.065, -0.027),
                (0.167, 0.054, 0.063, -0.027),
                (0.179, 0.048, 0.053, -0.028),
            ],
            dye,
        )
        for i in range(5):
            y = 0.09 + i * 0.011
            z = 0.125 - i * 0.017
            self.tube(
                [
                    [x - 0.036, y - 0.011, z],
                    [x, y + 0.002, z],
                    [x + 0.036, y - 0.011, z],
                ],
                0.0037,
                self.light if self.cast else "f9dfc6" if K else "4f39a1",
                weight,
                RUBBER,
                6,
            )
        for s in [-1, 1]:
            for i in range(2):
                self.tube(
                    [
                        [x + 0.057 * s, 0.063, 0.019 + 0.035 * i],
                        [x + 0.059 * s, 0.095, -0.025 + 0.035 * i],
                        [x + 0.051 * s, 0.12, -0.05 + 0.035 * i],
                    ],
                    [0.004, 0.009, 0.004],
                    self.trim,
                    weight,
                    METAL,
                    6,
                )
        self.tube(
            [
                [x, 0.09, -0.08],
                [x, 0.153, -0.09],
                [x, 0.188, -0.084],
                [x, 0.177, -0.069],
            ],
            0.006,
            self.accent,
            weight,
            RUBBER,
            7,
        )


if __name__ == "__main__":
    import sys

    for role in sys.argv[1:] or ["kaia", "elara", *challengers.styles]:
        Fighter(role)
