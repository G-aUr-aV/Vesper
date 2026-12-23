"""Pattern cutting, embroidered fabrics and hardware for Kaia and Elara."""

from mesh import *


def quilt(f, rings, spine):
    # A gently curved athletic top with shaped darts, stretch folds and a rib-knit collar.
    from scipy.interpolate import PchipInterpolator

    base = np.array(rings)
    pattern = PchipInterpolator(base[:, 0], base[:, 1:])

    def fit(h, t):
        r, dep, _, z = pattern(h)
        ct, st = cos(t), sin(t)
        fold = (
            0.0023 * sin(122 * h + 2 * st + cos(6 * t)) * (1 - smooth(1.18, 1.265, h))
        )
        curve = (
            0.0155
            * np.exp(-(((abs(st) - 0.401) / 0.271) ** 2) - ((h - 1.246) / 0.06) ** 2)
            * max(ct, 0)
        )
        return np.array([(r + fold) * st, h, z + ct * (dep + fold) + curve])

    # Separate front / back UV islands to keep the embroidery right-reading.
    for rear in [0, 1]:
        pts = []
        cs = []
        uv = []
        for y in np.linspace(1.105, 1.397, 23):
            for i in range(45):
                u = i / 44
                a = pi * (u - 0.5 + rear)
                pts.append(fit(y, a))
                s = (y - 1.105) / 0.292
                if f.k:
                    col = mix(rgb("13121c"), rgb("272334"), s + 0.15 * cos(a * 4))
                    col *= (
                        0.95
                        + 0.077 * cos(22 * a + 1.2 * s)
                        + 0.08 * cos(87 * y + cos(4 * a))
                    )
                else:
                    col = np.full(
                        3,
                        0.97
                        + 0.11 * sin(pi * s)
                        - 0.35 * smooth(0.32, 0.5, abs(u - 0.5)),
                    )
                cs.append(col)
                uv.append((0.5 + (u - 0.5) * 1.26, 1 - s))
        f.push(
            pts, ringfaces(23, 45, False), cs, spine, 11, tex=None if f.k else 1, uv=uv
        )
    for d in [1, -1]:
        for r in [0, 1]:
            h = np.linspace(1.112, 1.379, 18)
            a = (
                (0.335 if f.k else 0.897)
                + 0.23 * smooth(1.188, 1.401, h)
                + 0.092 * np.sin(h * 24)
            )
            pts = [
                fit(y, d * (b + r * 0.037)) * vec(1.012, 1, 1.01) for y, b in zip(h, a)
            ]
            f.tube(
                pts,
                0.0024 if not r else 0.0012,
                ("110f16" if r else "494052") if f.k else ("d5f7ff" if r else "12154b"),
                spine,
                0,
                5,
                up=(1, 0, 0),
            )
        if f.k:
            pts = [
                fit(y, d * (0.296 + 0.14 * smooth(1.274, 1.37, y)))
                * vec(1.015, 1, 1.024)
                for y in np.linspace(1.119, 1.339, 21)
            ]
            f.tube(pts, 0.00094, "bd663f", spine, 2, 5, up=(1, 0, 0))
    if not f.k:
        # Upturned snow-white collar and indigo backing with a graduated edge.
        for back in (0, 1):
            rows = [
                (1.341, 0.157, 0.096, 0.042, 0.62),
                (1.382, 0.14, 0.083, 0.005, 0.48),
                (1.407, 0.107, 0.079, -0.014, 0.519),
                (1.462, 0.102, 0.099, -0.024, 0.76),
                (1.466, 0.101, 0.096, -0.023, 0.8),
            ]
            pts = []
            cs = []
            for y, r, z, c, gap in rows:
                for a in np.linspace(gap, 2 * pi - gap, 48):
                    rad = r - 0.007 * back
                    pts.append(
                        [
                            sin(a) * rad,
                            y - 0.014 * cos(a),
                            cos(a) * (z - 0.006 * back) + c,
                        ]
                    )
                    cs.append(
                        rgb("132348" if back else "eff6ff")
                        * (0.73 + 0.27 * smooth(1.34, 1.4, y))
                    )
            f.push(
                pts, ringfaces(len(rows), 48, False), cs, spine, 10, invert=bool(back)
            )
            if back == 0:
                f.tube(pts[-48:], 0.003, "b5e2f7", spine, 2, 6)
                for d in [0, 47]:
                    f.tube(pts[d::48], 0.004, "629cdd", spine, 2, 6, up=(1, 0, 0))
                    for p in pts[d::48][1:-1]:
                        f.orb(
                            np.array(p) + [0, 0, 0.004], 0.0045, "f3ffff", spine, 2, 7
                        )


def sukajan(f, wall, jkt, spine):
    # The back is a single tiger panel. Individual revers fold out over red piping.
    rows = []
    for (y, r, z, _, c), (Y, R, Z, _, C) in zip(jkt, jkt[1:]):
        rows.extend(
            [(y, r, z, c), (0.5 * (y + Y), 0.5 * (r + R), 0.5 * (z + Z), 0.5 * (c + C))]
        )
    y, r, z, _, c = jkt[-1]
    rows.append((y, r, z, c))
    for inner in [True, False]:
        pts = []
        cs = []
        uv = []
        for i, (h, r, z, c) in enumerate(rows):
            for j in range(61):
                t = j / 60
                fold = (
                    0.004
                    * sin(84 * h + 12 * t + cos(t * 17))
                    * smooth(0.12, 0.015, min(t, 1 - t))
                )
                pt = wall(h, r + fold, z + fold, c, 0.957 if inner else 1, t)
                # pleats and wind lift
                drape = 1 - smooth(1.12, 1.32, h)
                pt[1] += (
                    drape
                    * (0.009 * sin(4 * pi * t) + 0.007 * cos(19 * t))
                    * sin(pi * t)
                )
                pts.append(pt)
                value = (
                    0.96
                    + 0.12 * cos(3 * t * pi)
                    - 0.23 * drape
                    + 0.104 * sin(i * 1.9 + 23 * t) * drape
                )
                col = "1d1525" if inner else "ffffff"
                if i <= 2:
                    col = "181620"
                if i >= 15:
                    col = "26152a" if inner else "ffa670"
                if j in (0, 60):
                    col = "83142c"
                cs.append(rgb(col) * value)
                # Bias the side folds toward red satin.
                texX = 0.5 + (t - 0.5) * 1.76
                if texX < 0:
                    texX = -texX * 0.79
                if texX > 1:
                    texX = 1 - (texX - 1) * 0.79
                uv.append([texX, 1 - (h - 1.124) / 0.278])
        f.push(
            pts,
            ringfaces(len(rows), 61, False),
            cs,
            spine,
            10,
            tex=None if inner else 1,
            uv=uv,
            invert=inner,
        )
    for d in [-1, 1]:
        # Nylon lapels sweep up and behind the neck.
        pts = []
        cs = []
        uv = []
        rows = [
            (1.15, 0.078, 0.15, 0.009, 0.005),
            (1.223, 0.084, 0.163, 0.027, 0.001),
            (1.276, 0.095, 0.153, 0.038, 0.019),
            (1.329, 0.112, 0.124, 0.046, 0.03),
            (1.361, 0.105, 0.101, 0.047, 0.028),
            (1.375, 0.097, 0.089, 0.027, 0.02),
            (1.418, 0.078, 0.065, 0.048, 0.026),
            (1.462, 0.085, 0.056, 0.043, 0.019),
        ]
        for i, (y, x, z, w, h) in enumerate(rows):
            for s in np.linspace(0, 1, 6):
                pts.append(
                    [
                        d * (x + s * w),
                        y + 0.012 * sin(s * pi) * min(1, i / 4),
                        z - h * s + 0.006 * sin(s * pi),
                    ]
                )
                cs.append(rgb("d01725" if i < 6 else "68152a") * (0.75 + 0.25 * s))
                uv.append([s, 1 - i / 7])
        f.push(pts, ringfaces(len(rows), 6, False), cs, spine, 10, invert=d < 0)
        f.tube(pts[::6], 0.0032, "ffe0a4", spine, 2, 5, up=(0, 0, 1))
        f.tube(pts[5::6], 0.0037, "271220", spine, 10, 5, up=(0, 0, 1))
        for i in [2, 4, 6]:
            f.orb(
                np.array(pts[i * 6 + 3]) + vec(0, 0, 0.003),
                0.0055,
                "ffc66c",
                spine,
                2,
                7,
            )
        for i in range(15):
            t = (i + 0.5) / 15
            pos = mix(pts[0], pts[12], t)
            f.box(
                pos + vec(0.002 * d, 0, 0.002),
                (0.008, 0.0035, 0.0025),
                "eab261",
                spine,
                2,
            )
        for t in [0.068, 0.09]:
            curve = [
                wall(h, r, z, c, 1.025, t if d > 0 else 1 - t)
                for h, r, z, x, c in jkt[1:8]
            ]
            f.tube(
                curve,
                0.003 if t < 0.08 else 0.0014,
                "261728" if t < 0.08 else "ffc680",
                spine,
                10 if t < 0.08 else 2,
                6,
            )
    for y in [1.121, 1.13]:
        band = [wall(y, 0.156, 0.123, 0.034, 1.007, t) for t in np.linspace(0, 1, 60)]
        f.tube(band, 0.002, "e54524", spine, 0, 5)


def arm(f, d, blend, sleeve, u, e, wr):
    # The two sides have different cuts, but share the same elbow and wrist landmarks.
    if f.k and d < 0:
        # Striking arm with a taped forearm. The triceps and biceps are offset around
        # the humerus; blend the skin and taper the elbow for a tucked guard.
        rows = [
            (0.095, 0.047),
            (0.124, 0.064),
            (0.148, 0.072),
            (0.176, 0.077),
            (0.195, 0.074),
            (0.21, 0.066),
            (0.235, 0.057),
            (0.262, 0.053),
            (0.294, 0.056),
            (0.319, 0.054),
            (0.34, 0.049),
            (0.366, 0.043),
            (0.389, 0.039),
            (0.406, 0.04),
            (0.424, 0.045),
            (0.45, 0.049),
            (0.476, 0.047),
            (0.51, 0.043),
            (0.55, 0.037),
            (0.59, 0.033),
            (0.64, 0.03),
        ]
        cols = []
        pts = []
        for i, (x, r) in enumerate(rows):
            # Reduce covered areas without leaving open ends on the arm.
            r -= 0.013 * smooth(0.423, 0.45, x) + 0.006 * smooth(0.42, 0.43, x)
            r -= 0.008 * np.exp(-(((x - 0.205) / 0.016) ** 2))
            for j in range(24):
                a = j * 2 * pi / 24
                ax = np.exp(-(((x - 0.289) / 0.056) ** 2))
                bend = 0.012 * ax * max(0, sin(d * a)) ** 1.81
                pts.append(
                    [
                        d * x,
                        1.339
                        + r * cos(a)
                        + 0.009 * np.exp(-(((x - 0.156) / 0.063) ** 2)),
                        -0.01 + r * sin(a) * d + bend,
                    ]
                )
                cols.append(
                    rgb("ffbc94")
                    * (
                        0.92
                        + 0.09 * cos(a)
                        + 0.101 * ax
                        - 0.146 * np.exp(-(((x - 0.402) / 0.026) ** 2))
                    )
                )
        f.push(pts, ringfaces(len(rows), 24), cols, blend, 1)
        sleeve(0.193, 0.216, 0.077, 0.07, "241623")
        for h, h1, r, r1, c in [
            (0.198, 0.203, 0.078, 0.077, "ba2833"),
            (0.214, 0.219, 0.073, 0.071, "ffcb68"),
            (0.243, 0.25, 0.059, 0.058, "40202a"),
        ]:
            sleeve(h, h1, r, r1, c)
        # Black wraps and tape crossing diagonally over the wrist.
        sleeve(0.421, 0.433, 0.046, 0.051, "731925")
        sleeve(0.428, 0.466, 0.051, 0.053, "271823")
        sleeve(0.463, 0.604, 0.054, 0.039, "1a1622")
        for i, h in enumerate(np.linspace(0.435, 0.572, 10)):
            a = np.linspace(0, 2 * pi, 19)
            r = np.interp(h, [0.43, 0.471, 0.58], [0.05, 0.055, 0.041])
            curve = np.stack(
                [
                    d * (h + 0.014 * np.sin(a + 0.01 * i)),
                    1.339 + r * np.cos(a),
                    -0.004 + r * np.sin(a),
                ],
                1,
            )
            f.tube(
                curve,
                0.0038,
                "b32739" if i in [1, 6] else "312231",
                blend,
                0,
                5,
                up=(1, 0, 0),
            )
        return
    if f.k:
        # Dropped flame-print sleeve. A deliberately loose elbow gathers
        # above a double cuff. Keep the top shoulder free of bands.
        rows = [
            (0.091, 0.05),
            (0.112, 0.074),
            (0.137, 0.082),
            (0.166, 0.087),
            (0.19, 0.087),
            (0.218, 0.079),
            (0.229, 0.078),
            (0.249, 0.081),
            (0.261, 0.076),
            (0.282, 0.08),
            (0.303, 0.071),
            (0.308, 0.079),
            (0.322, 0.076),
            (0.342, 0.064),
            (0.356, 0.078),
            (0.369, 0.08),
            (0.392, 0.069),
            (0.406, 0.061),
            (0.419, 0.066),
            (0.434, 0.072),
            (0.456, 0.064),
            (0.481, 0.073),
            (0.489, 0.069),
            (0.511, 0.065),
            (0.522, 0.058),
            (0.534, 0.046),
            (0.55, 0.04),
        ]
        tex = 2
    else:
        # A lined, tapered sleeve with a padded shoulder and layered armour
        # over the wrist. Keep the protected side distinct in silhouette.
        rows = [
            (0.095, 0.047),
            (0.12, 0.062),
            (0.151, 0.073),
            (0.177, 0.075),
            (0.199, 0.07),
            (0.221, 0.061),
            (0.243, 0.056),
            (0.28, 0.056),
            (0.315, 0.054),
            (0.342, 0.05),
            (0.35, 0.054),
            (0.365, 0.046),
            (0.381, 0.05),
            (0.399, 0.043),
            (0.408, 0.041),
            (0.42, 0.044),
            (0.436, 0.048),
            (0.45, 0.05),
            (0.465, 0.051),
            (0.505, 0.046),
            (0.541, 0.042),
            (0.581, 0.039),
        ]
        tex = 2
    points = []
    uv = []
    colors = []
    for i, (x, r) in enumerate(rows):
        for j in range(28):
            a = j / 28 * 2 * pi
            # Slightly crushed silk and bias folds around the hinge.
            fold = 0.0038 * cos(i * 1.8 + 3 * a) * smooth(0.188, 0.332, x)
            lift = 0.009 * np.exp(-(((x - 0.157) / 0.065) ** 2))
            points.append(
                [
                    x * d,
                    1.339 + lift + cos(a) * (r + fold),
                    -0.006 + sin(a) * d * (r + fold),
                ]
            )
            brightness = (
                0.93
                + 0.07 * cos(a)
                + 0.12 * cos(2 * i + 0.61 * sin(a)) * smooth(0.188, 0.332, x)
            )
            if f.k:
                col = "fff0e5"
            else:
                col = "ffffff" if i < 15 else "3e568d"
                brightness *= 1.05 if i < 8 else 0.89
            colors.append(rgb(col) * brightness)
            uv.append((0.5 - 0.488 * cos(a), (x - 0.09) / (0.44 if f.k else 0.34)))
    f.push(points, ringfaces(len(rows), 28), colors, blend, 11, tex=tex, uv=uv)
    if f.k:
        sleeve(0.518, 0.574, 0.062, 0.04, "161521")
        sleeve(0.528, 0.536, 0.062, 0.059, "ee2432")
        sleeve(0.54, 0.545, 0.058, 0.055, "ffb735", 2)
        sleeve(0.235, 0.257, 0.085, 0.081, "251625")
        sleeve(0.238, 0.24, 0.086, 0.086, "ffb735", 2)
        sleeve(0.252, 0.256, 0.085, 0.084, "bc2235", 10)
        # Two narrow gold seams follow the bias over the outside edge.
        for j in [0, 1]:
            line = np.array(points)[j::28] * vec(1, 1.006, 1)
            f.tube(line, 0.0018, "fff3c4" if j else "c42322", blend, 2 if j else 10, 5)
    else:
        for j in [0, 1, 2]:
            x = 0.37 + 0.048 * j
            sleeve(
                x - 0.004,
                x + 0.004,
                0.044 if j == 0 else 0.049,
                [0.052, 0.056, 0.06][j],
                "23314a",
                10,
            )
            sleeve(
                x,
                x + 0.074,
                [0.052, 0.056, 0.06][j],
                [0.059, 0.063, 0.061][j],
                "efedf9" if j != 1 else "2670cf",
                10,
            )
            sleeve(
                x + 0.067,
                x + 0.074,
                [0.061, 0.065, 0.063][j],
                [0.06, 0.065, 0.063][j],
                "c6cdff" if j != 1 else "81fbff",
                7 if j == 1 else 2,
            )
        sleeve(0.538, 0.575, 0.057, 0.046, "152347", 10)
        sleeve(0.575, 0.583, 0.048, 0.048, "96e6ff", 2)
        # Swept shoulder guard follows the deltoid, with contrasting inlay.
        for l in range(3 if d == 1 else 1):
            pts = []
            cs = []
            for t in np.linspace(0, 1, 7):
                for a in np.linspace(-1.47, 1.49, 17):
                    x = (
                        0.102
                        + 0.08 * t
                        + 0.037 * l
                        + 0.039 * (1 - cos(a)) * (1 - t)
                        + 0.024 * t * cos(a) ** 2
                    )
                    r = 0.079 + 0.01 * t + 0.012 * sin(pi * t) - 0.005 * l
                    pts.append([d * x, 1.342 + r * cos(a), -0.009 + r * sin(a)])
                    cs.append(rgb("eceefb" if l != 1 else "0d3b8b") * (0.76 + 0.24 * t))
            f.push(pts, ringfaces(7, 17, False), cs, blend, 10, invert=(d < 0))
            for p, col in [
                (pts[-17:], "d4e8ff"),
                (pts[::17], "3769dc"),
                (pts[16::17], "90f3ff"),
            ]:
                f.tube(p, 0.0026, col, blend, 2, 6, up=(0, 0, 1))
        sleeve(0.251, 0.267, 0.061, 0.059, "162245")
        sleeve(0.258, 0.262, 0.062, 0.061, "67c8ff", 7)
        for x in [0.231, 0.245, 0.259]:
            f.orb([d * x, 1.347, 0.054], 0.004, "f6faff", blend, 2, 7)


def gauntlet(f, d, hand, pt):
    # Interlocking fingers with exposed tips under a separate, sculpted guard.
    k = f.k
    pad = "ed2632" if k else "f5faff"
    edge = "ffb554" if k else "83cdff"
    ink = "150f1b" if k else "0b1330"
    skin = "ffbc94" if k else "ffe0d4"
    f.orb(pt(0.046, 0, -0.001), (0.053, 0.035, 0.045), ink, hand, 10, 16)
    for i in range(4):
        z = (i - 1.5) * 0.022
        r = 0.0127 - abs(i - 1) * 0.00052
        x = 0.097 - 0.0064 * abs(i - 2)
        # Palmar crease, protective leather, top stitching.
        pts = [
            pt(0.048, 0.018, z),
            pt(x - 0.012, 0.016, z),
            pt(x, 0.004, z),
            pt(x - 0.005, -0.017, z),
            pt(x - 0.024, -0.031, z),
            pt(0.052, -0.018, z),
        ]
        f.tube(
            pts,
            [0.013, r * 1.19, r * 1.1, r, r * 0.89, r * 0.9],
            skin if k else ink,
            hand,
            1 if k else 10,
            9,
            samples=12,
        )
        f.tube(pts[:4], [0.016, 0.017, 0.015, r * 1.086], ink, hand, 10, 10, samples=8)
        f.orb(pt(x - 0.011, 0.021, z), (0.021, 0.019, r), pad, hand, 10, 10)
        f.tube(
            [
                pt(x - 0.011, 0.039, z - 0.006),
                pt(x - 0.009, 0.041, z),
                pt(x - 0.011, 0.039, z + 0.006),
            ],
            0.0017,
            edge,
            hand,
            2,
            5,
        )
        f.tube(
            [
                pt(x + 0.01, -0.008, z - 0.007),
                pt(x + 0.012, -0.008, z),
                pt(x + 0.01, -0.008, z + 0.007),
            ],
            0.0011,
            "4f373a" if k else "3350a6",
            hand,
            10,
            4,
        )
    f.tube(
        [
            pt(0.012, 0.006, 0.022),
            pt(0.039, -0.006, 0.043),
            pt(0.066, -0.029, 0.031),
            pt(0.075, -0.034, 0.009),
        ],
        [0.018, 0.02, 0.016, 0.009],
        ink,
        hand,
        10,
        10,
        samples=10,
    )
    f.tube(
        [pt(0.018, 0.005, 0.037), pt(0.04, 0.001, 0.056), pt(0.061, -0.02, 0.045)],
        [0.013, 0.014, 0.009],
        pad,
        hand,
        10,
        8,
        samples=7,
    )
    for i in range(2):
        f.tube(
            [
                pt(0.018, 0.01, 0.051 - i * 0.002),
                pt(0.043, 0.008, 0.064),
                pt(0.064, -0.016, 0.051),
            ],
            0.0014,
            edge,
            hand,
            2,
            6,
        )
    pts = []
    uv = []
    cs = []
    for a in np.linspace(0, 1, 9):
        for b in np.linspace(-1, 1, 15):
            x = 0.002 + 0.087 * a - 0.011 * b * b
            y = 0.044 + 0.009 * sin(a * pi) - 0.029 * abs(b) ** 2.4
            z = b * (0.038 + 0.009 * sin(a * pi))
            pts.append(pt(x, y, z))
            cs.append(rgb("ffefe1" if k else "f7fdff") * (1 - 0.14 * b * b))
            uv.append([(b + 1) * 0.5, 1 - a])
    f.push(pts, ringfaces(9, 15, False), cs, hand, 10, uv=uv, tex=2, invert=d < 0)
    for line in [pts[:15], pts[-15:], pts[::15], pts[14::15]]:
        f.tube(line, 0.0032, ink, hand, 10, 6, up=(0, 1, 0))
        f.tube(
            np.array(line) + vec(0, 0.003, 0), 0.00135, edge, hand, 2, 5, up=(0, 1, 0)
        )
    for i in [1, -1]:
        f.box(
            pt(0.046, 0.055, i * 0.008),
            (0.027, 0.003, 0.006),
            edge,
            hand,
            2,
            (0, 0.58 * d * (-i), 0),
        )


def trousers(f, rows, d, bones):
    pts = []
    uv = []
    cs = []
    for i, (y, x, rx, rz, z) in enumerate(rows):
        for k in range(36):
            t = k / 36 * 2 * pi
            u = (d * t) % (2 * pi)
            outside = sin(u)
            edge = smooth(0.0, 0.45, outside)
            folds = cos(23 * y + 5 * t) + 0.55 * cos(67 * y + 7 * t)
            r = (
                (0.003 + 0.004 * smooth(0.833, 0.642, y))
                * (1 + folds)
                * (0.68 + 0.32 * outside)
            )
            pts.append(
                [d * x + (rx + r) * sin(t), y + 0.004 * folds, z + (rz + r) * cos(t)]
            )
            # Fire rises on the lead leg only. Repeat a smaller motif at the
            # opposite cuff and keep the upper thigh free of graphics.
            s = 1 - (y - 0.218) / (0.442 if d < 0 else 0.259)
            value = 0.94 + 0.095 * folds - 0.055 * cos(t * 2)
            col = mix(
                rgb("88818a"),
                rgb("fff8e5"),
                edge * smooth(1.12, 0.85, s) * smooth(-0.11, 0.14, s),
            )
            uv.append([0.5 - 0.483 * cos(t), s])
            cs.append(col * value)
    f.push(pts, ringfaces(len(rows), 36), cs, bones, 11, tex=2, uv=uv)
    for j in [0, 1, 15, 16]:
        line = np.array(pts)[(j * d) % 36 :: 36] * vec(1.012, 1, 1.015)
        f.tube(
            line,
            0.003 if j in [0, 16] else 0.0014,
            "f2323a" if j in [0, 16] else "ffd172",
            bones,
            10,
            6,
            up=(1, 0, 0),
        )
    if d == 1:
        for i in [0, 1, 2]:
            y = 0.632 + 0.027 * i
            f.tube(
                [
                    [0.174, y, -0.033],
                    [0.172, y + 0.008, 0.006],
                    [0.16, y + 0.029, 0.056],
                ],
                0.006,
                "e01f33",
                bones,
                10,
                6,
            )
    # Brass chain hangs between the front loop and the cargo pocket.
    if d == 1:
        for t in np.linspace(0, 1, 23):
            c = vec(
                0.085 + 0.117 * t + 0.024 * sin(t * pi),
                0.988 - 0.126 * sin(t * pi) - 0.05 * t,
                0.128 - 0.145 * t + 0.023 * sin(t * pi),
            )
            a = np.linspace(0, 2 * pi, 9)

            path = np.stack(
                [np.cos(a) * 0.007, np.sin(a) * 0.009, np.zeros_like(a)], axis=1
            )
            path[:, 2] = np.cos(a) * 0.005 * (1 if round(t * 22) % 2 else -1)
            f.tube(c + path, 0.0019, "ffbc50", bones, 2, 5, up=(0, 0, 1))


def boots(f, rows, d, bones):
    # Lacquered shin plates, deep blue inset and a scalloped, silver edge.
    f.lathe(
        rows,
        lambda i, k, t: "1c2958" if (k * d) % 32 in range(3, 14) else "e2eaff",
        bones,
        10,
        32,
    )
    points = []
    cs = []
    uv = []
    for i, (y, r, dep, x, z) in enumerate(rows[1:]):
        for j, a in enumerate(np.linspace(-0.81, 1.14, 17)):
            delta = 0.003 + 0.011 * sin(pi * j / 16)
            points.append(
                [
                    x + d * (r + delta) * sin(a),
                    y + 0.014 * sin(2 * a) * (i / 8),
                    z + (dep + delta) * cos(a),
                ]
            )
            cs.append(rgb("ffffff") * (0.74 + 0.32 * cos(a)))
            uv.append([j / 16, 1 - i / 8])
    f.push(points, ringfaces(9, 17, False), cs, bones, 10, tex=2, uv=uv, invert=d < 0)
    for j in [0, 16]:
        f.tube(points[j::17], 0.003, "dde9fa", bones, 2, 6, up=(1, 0, 0))
