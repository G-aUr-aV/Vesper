"""Head lofts and strand grooms in metres, in the same bind space as the body."""

from mesh import *
import challengers
from scipy.interpolate import PchipInterpolator

# Vertical coordinate (mm above the chin), half-width, facial plane,
# nape, ear plane, and vertical position in the painted 887px portrait.
skull = np.array(
    [
        [0, 0.8, 61, 58, 59, 875],
        [4, 11, 73, 43, 55, 866],
        [13, 25, 77, 19, 38, 823],
        [30, 43, 78, -23, 16, 739],
        [47, 55, 79, -61, 4, 639],
        [67, 65, 80, -87, 0, 537],
        [82, 71, 81, -101, -4, 446],
        [101, 74, 83, -113, -7, 360],
        [124, 76, 86, -119, -10, 249],
        [153, 77, 84, -121, -12, 122],
        [177, 75, 79, -120, -15, 10],
        [199, 67, 65, -103, -17, -56],
        [218, 46, 39, -74, -20, -150],
        [229, 1, -10, -27, -18, -185],
    ]
)


def head(f):
    # Broad graphic eye plane, rounded cheek, and one small ridge on the
    # profile. Coordinates in the two face paintings are registered by hand.
    k = f.k
    prof = PchipInterpolator(skull[:, 0], skull[:, 1:])
    rows = np.unique(
        np.r_[
            np.linspace(0, 229, 39), 4, 34, 38, 41, 48, 50, 53, 56, 59, 62, 89, 101, 112
        ]
    )
    angles = np.r_[
        np.linspace(-pi, -1.44, 8, endpoint=False),
        np.linspace(-1.44, 1.44, 39, endpoint=False),
        np.linspace(1.44, pi, 8, endpoint=False),
    ]
    h, w = len(rows), len(angles)
    y, theta = np.meshgrid(rows, angles, indexing="ij")
    width, front, back, edge, ty = np.moveaxis(prof(y), 2, 0)
    width *= challengers.jaw(f, y) if f.cast else 1.005 if k else 0.981
    u, z = np.sin(theta), np.cos(theta)
    x = u * width

    def stroke(a, b, c, d):
        return np.exp(-(((abs(x) - a) / c) ** 2) - ((y - b) / d) ** 2)

    mask = np.maximum(z, 0) ** 0.8
    relief = (
        5.4 * stroke(0, 75, 11, 25)
        + (13.1 if k else 12.3) * stroke(0, 57, 8, 9)
        - 1.1 * stroke(0, 46, 7, 4)
        + 2.8 * stroke(0, 37, 15, 8)
        - 1.2 * stroke(0, 39, 17, 2)
        - 1.3 * stroke(0, 25, 17, 5)
        + 4.4 * stroke(42, 81, 21, 16)
        + 3.5 * stroke(39, 101, 23, 15)
        - 3.2 * stroke(56, 108, 15, 26)
        + 1.7 * stroke(12, 123, 18, 13)
    )
    face = edge + (front - edge + relief) * mask
    z = np.where(z >= 0, face, edge + (edge - back) * z)
    p = np.stack([x / 1000, 1.437 + y / 1000, z / 1000], axis=-1)
    # Stop the projected artwork before the inked border, so wrapping in
    # profile never introduces a second ear, a hairline or a doubled jaw.
    left = np.interp(
        ty,
        [0, 70, 180, 292, 376, 470, 585, 681, 740, 801, 875],
        [263, 321, 372, 385, 378, 357, 316, 278, 235, 171, 71],
    )
    reach = left - 11 - 22 * smooth(260, 110, ty)
    t = np.abs(u)
    arc = x * np.interp(
        ty, [30, 295, 400, 600, 690, 742, 875], [5.14, 5.72, 5.72, 6.1, 6.14, 6.14, 5.5]
    )
    ux = mix(arc, np.sign(u) * reach, smooth(0.715, 0.989, t))
    ux = np.sign(ux) * np.minimum(np.abs(ux), reach)
    ux = np.where(np.cos(theta) > 0, ux, np.sign(u) * reach * 0.85)
    cx = np.interp(
        ty,
        [0, 345, 594, 710, 875],
        [445, 449, 452, 454, 453] if k else [446, 445, 450, 448, 448],
    )
    uv = np.stack([cx + ux, np.clip(ty, 115, 875)], axis=-1) / 887
    if f.cast:
        uv = challengers.project(f, y, theta, x)
    # Inking the outer face in the mesh (rather than a screen-space outline)
    # keeps the eyes clear and doesn't require a second rendering pass.
    side = smooth(0.98, 1.44, np.abs(theta))
    under = smooth(15, 1, y)
    forehead = smooth(128, 167, y)
    tone = (
        1
        - side[..., None] * [0.05, 0.21, 0.23]
        - under[..., None] * [0.07, 0.20, 0.23]
        - forehead[..., None] * [0.03, 0.17, 0.18]
    )
    f.push(p, ringfaces(h, w), tone, "Head", 4, uv=uv, tex=0)
    skin = f.skin if f.cast else "ffb58e" if k else "ffd4c9"
    # Ear rims and a mounted earring on each side.
    for d in [-1, 1]:
        f.orb([d * 0.073, 1.544, -0.003], [0.012, 0.029, 0.014], skin, "Head", 1, 12)
        pts = [
            [d * 0.08, 1.527, -0.005],
            [d * 0.084, 1.555, -0.012],
            [d * 0.081, 1.569, 0.003],
            [d * 0.073, 1.549, 0.01],
        ]
        f.tube(
            pts,
            0.003,
            f.skin if f.cast else "e09471" if k else "f9bea7",
            "Head",
            1,
            6,
            up=(1, 0, 0),
            samples=10,
        )
        f.orb([d * 0.08, 1.521, 0.003], 0.005, f.color, "Head", 2)
        if f.cast:
            challengers.earring(f, d)
        elif k:
            for j in range(2):
                f.tube(
                    [
                        [
                            d * (0.081 + 0.009 * sin(i)),
                            1.509 + 0.013 * cos(i),
                            0.005 + j * 0.004,
                        ]
                        for i in np.linspace(0, 2 * pi, 15)
                    ],
                    0.0016,
                    "ffb435",
                    "Head",
                    2,
                    5,
                )
        else:
            f.tube(
                [
                    [0.08 * d, 1.52, 0.003],
                    [0.081 * d, 1.503, 0.005],
                    [d * 0.082, 1.484, 0.002],
                ],
                [0.001, 0.0058, 0.0004],
                "5cfaff",
                "Head",
                7,
                6,
            )


def groom(f):
    # Each clump has an inked, split crest, a solid underside and its own
    # painted UV strip. The repeated surfaces around the crown follow the
    # same spine; just the tapered outside locks need secondary animation.
    k = f.k
    dark = f.roots if f.cast else "291528" if k else "848bbf"

    def lock(
        rows, swatch=0, normal=(0, 0, 1), joint="Head", depth=0.39, steps=13, light=1.0
    ):
        a = np.asarray(rows) / 1000
        ts = np.linspace(0, len(a) - 1, steps)
        path = CubicSpline(np.arange(len(a)), a[:, :3])(ts)
        radius = PchipInterpolator(np.arange(len(a)), a[:, 3])(ts)
        # The normal can be a fixed direction or a guide down the stroke.
        guide = np.array(normal, float)
        if guide.ndim == 1:
            guide = np.tile(guide, (steps, 1))
        else:
            guide = CubicSpline(np.arange(len(a)), guide)(ts)
        tangent = unit(np.gradient(path, axis=0))
        side = unit(np.cross(guide, tangent))
        out = unit(np.cross(tangent, side))
        u = np.array([-0.999, -0.78, -0.372, 0.22, 0.75, 0.999, 0.21])
        h = np.array([0, 0.54, 0.94, 1, 0.59, 0, -0.76])
        radii = radius[:, None, None]
        p = path[:, None, :] + radii * (
            side[:, None, :] * u[None, :, None]
            + out[:, None, :] * h[None, :, None] * depth
        )
        tone = np.asarray([0.63, 0.975, 1, 1, 0.96, 0.57, 0.55]) * light
        uv = np.stack(
            np.meshgrid((swatch + 0.5 + 0.477 * u) / 4, np.linspace(0, 1, steps)),
            axis=-1,
        )
        col = np.broadcast_to(tone[None, :, None], (steps, len(u), 3))
        f.push(p, ringfaces(steps, len(u)), col, joint, 8, uv=uv, tex=3)

    def bound(d):
        def blend(p):
            a = 0.86 * smooth(1.62, 1.49, p[1])
            return split(a, "Head", "LLock" if d > 0 else "RLock")

        return blend

    # Crown. Outside the forehead this extends down over the ears and nape.
    shell = []
    count = 44
    for s in np.linspace(0, 1, 14):
        for a in np.arange(count) * 2 * pi / count:
            v = cos(a)
            t = s * (1.0 + 1.53 * smooth(0.85, -0.48, v))
            shell.append(
                [
                    0.082 * sin(a) * sin(t),
                    1.56 + 0.119 * cos(t),
                    -0.018 + 0.111 * v * sin(t),
                ]
            )
    f.push(shell, ringfaces(14, count), dark, "Head", 9, invert=True)

    if f.cast:
        return challengers.groom(f, lock, bound)

    if k:
        # Side-swept braided columns return to a fan at the high tie.
        for d in (-1, 1):
            for i in range(9):
                t = (i + 0.2) / 8.2
                bend = sin(1.56 * t)
                rows = [
                    [d * (6 + 62 * bend), 1641 - 103 * t * t, 69 - 55 * t * t, 11],
                    [d * (9 + 76 * bend), 1671 - 128 * t * t, 28 - 66 * t * t, 18],
                    [d * (11 + 65 * bend), 1674 - 118 * t * t, -39 - 49 * t * t, 18],
                    [d * (12 + 35 * bend), 1671 - 50 * t * t, -87 - 23 * t * t, 16],
                    [d * (9 + 13 * bend), 1667 - 13 * t * t, -122, 5],
                ]
                normal = [d * (0.14 + t), 0.11 + 1 - t, -0.03 - t * 0.32]
                lock(rows, [0, 1, 0, 2, 1, 2, 0, 1, 2][i], normal, depth=0.46, steps=11)
            # Low, rising locks close the undercut at the nape.
            for i in range(4):
                t = i / 3
                lock(
                    [
                        [d * (69 - 41 * t), 1511 - 24 * t, -28 - 51 * t, 8],
                        [d * (74 - 39 * t), 1539, -69 - 44 * t, 19],
                        [d * (61 - 30 * t), 1586, -97 - 43 * t, 22],
                        [d * (33 - 16 * t), 1644, -113 - 12 * t, 16],
                        [d * 13, 1673, -115, 5],
                    ],
                    2,
                    (d * (1 - t), 0.16, -1),
                    depth=0.41,
                    steps=10,
                )

        # An asymmetrical arcing fringe. High open part on her right temple.
        lock(
            [
                [36, 1649, 41, 12],
                [18, 1665, 70, 22],
                [-21, 1646, 91, 23],
                [-48, 1610, 88, 18],
                [-64, 1562, 74, 9],
                [-81, 1542, 72, 0.25],
            ],
            0,
            (-0.18, 0.25, 1),
        )
        lock(
            [
                [22, 1653, 44, 10],
                [2, 1641, 89, 20],
                [-14, 1615, 99, 14],
                [-19, 1589, 94, 7],
                [-30, 1570, 92, 0.2],
            ],
            1,
        )
        lock(
            [
                [8, 1648, 61, 7],
                [-1, 1615, 96, 11],
                [-4, 1586, 98, 6],
                [-14, 1550, 90, 0.2],
            ],
            2,
        )
        lock(
            [
                [3, 1645, 87, 4],
                [-12, 1621, 108, 5],
                [-25, 1599, 108, 3],
                [-52, 1581, 90, 0.14],
            ],
            3,
        )
        lock(
            [
                [32, 1656, 42, 14],
                [49, 1648, 66, 17],
                [64, 1622, 69, 15],
                [65, 1588, 61, 9],
                [55, 1565, 71, 0.4],
            ],
            1,
            (0.48, 0.23, 1),
        )
        lock(
            [
                [31, 1658, 50, 9],
                [41, 1642, 79, 9],
                [56, 1614, 77, 8],
                [65, 1584, 70, 1],
            ],
            0,
        )
        for d in (-1, 1):
            n = (d * 0.9, 0.2, 1)
            follow = bound(d)
            lock(
                [
                    [d * 46, 1649, 32, 16],
                    [d * 74, 1610, 46, 19],
                    [d * 80, 1556, 36, 15],
                    [d * 75, 1504, 46, 8],
                    [d * 74, 1464, 87, 0.18],
                ],
                1,
                n,
                follow,
                steps=16,
            )
            lock(
                [
                    [d * 58, 1632, 52, 11],
                    [d * 73, 1596, 59, 13],
                    [d * 72, 1559, 53, 8],
                    [d * 70, 1528, 61, 4],
                    [d * 60, 1499, 71, 0.15],
                ],
                0,
                n,
                follow,
            )
            lock(
                [
                    [d * 52, 1630, 60, 6],
                    [d * 73, 1587, 59, 6],
                    [d * 82, 1542, 49, 4],
                    [d * 77, 1510, 72, 0.25],
                ],
                3,
                n,
                follow,
            )
            lock(
                [
                    [d * 69, 1590, 27, 7],
                    [d * 83, 1554, 12, 8],
                    [d * 80, 1524, 20, 5],
                    [d * 85, 1491, 39, 0.1],
                ],
                2,
                n,
                follow,
            )
            # Two crossed gold chevron pins at each temple.
            for i in range(2):
                x = d * (69 + 6 * i)
                f.tube(
                    np.array(
                        [
                            [x, 1618 - 11 * i, 68],
                            [d * (83 + 4 * i), 1614 - 11 * i, 54],
                            [d * (86 + 3 * i), 1618 - 11 * i, 29],
                        ]
                    )
                    / 1000,
                    0.0025,
                    "ffe395",
                    "Head",
                    2,
                    7,
                    samples=7,
                )

        def tail(p):
            t = (
                np.interp(-p[2], [0.094, 0.205, 0.28], [0, 1, 1.5])
                if p[1] > 1.534
                else np.interp(p[1], [1.16, 1.29, 1.48, 1.534], [4, 3, 2, 1.5])
            )
            j = min(3, int(t))
            return split(t - j, "Tail" + str(j), "Tail" + str(j + 1))

        # The back of the ponytail is broad and the tips break into separate
        # brushes. The spring chain follows the arced spine, not a flat card.
        for i in range(15):
            a = 2 * pi * i / 15
            x, z = sin(a), cos(a)
            fly = 1 if i % 4 else 1.22
            t = 1095 + 94 * f.rng.random()
            lock(
                [
                    [21 * x, 1660 + 20 * z, -98, 15],
                    [25 * x, 1689 + 25 * z, -150, 21],
                    [41 * x, 1717 + 36 * z, -211, 23],
                    [51 * x, 1659 + 14 * z, -296 - 32 * z, 24],
                    [56 * x, 1498, -307 - 57 * z, 26],
                    [46 * x * fly, 1325, -312 - 49 * z, 19],
                    [67 * x * fly, t, -239 - 52 * z, 0.33],
                ],
                (3 if i in [4, 9, 13] else i % 3),
                [
                    (x, z, 0),
                    (x, z, 0),
                    (x, z, 0),
                    (x, z * 0.67, -z * 0.73),
                    (x, 0, -z),
                    (x, 0, -z),
                    (x, -0.27 * z, -z),
                ],
                tail,
                depth=0.72,
                steps=21,
            )
        f.orb([0, 1.647, -0.104], [0.049, 0.045, 0.059], dark, "Head", 9, 14)
        f.tube(
            [[0, 1.662, -0.104], [0, 1.695, -0.151]],
            [0.049, 0.05],
            "d51630",
            "Tail0",
            10,
            24,
        )
        for z in [0.115, 0.14]:
            f.tube(
                [
                    [0, 1.67 + (z - 0.115) * 0.68, -z],
                    [0, 1.674 + (z - 0.115) * 0.68, -z - 0.005],
                ],
                0.052,
                "ffce68",
                "Tail0",
                2,
                24,
            )
    else:
        # Silvery asymmetric bob, feathering out over a blue underlayer.
        for i in range(19):
            a = 0.945 + (2 * pi - 1.89) * i / 18
            q = sin(a)
            n = cos(a)
            d = 1 if q > 0 else -1
            follow = bound(d) if n > -0.32 else "Head"
            r = 102 + 6 * cos(i * 4)
            end = 1438 + 18 * sin(i * 3.66) + 22 * q - 17 * n
            rows = [
                [-14 + q * 21, 1663, -16 + 18 * n, 16],
                [-11 + q * 58, 1651, -22 + 86 * n, 22],
                [q * (r - 7), 1596, -18 + 121 * n, 23],
                [q * r, 1546, -20 + 135 * n, 24],
                [q * (r - 16), 1492, -26 + 132 * n, 17],
                [q * (r + 5), end, -34 + 138 * n, 0.2],
            ]
            lock(
                rows,
                (0, 1, 2, 1, 0)[i % 5],
                (q, 0.055, n),
                follow,
                depth=0.51,
                steps=16,
            )
            if i % 2 == 0:
                lock(
                    [
                        [q * (r - 14), 1590, -20 + 102 * n, 8],
                        [q * (r - 9), 1543, -18 + 118 * n, 10],
                        [q * (r - 13), 1485, -29 + 127 * n, 6],
                        [q * (r + 7), end - 18, -41 + 149 * n, 0.2],
                    ],
                    1 if i % 4 else 3,
                    (q, 0.1, n),
                    follow,
                    steps=12,
                )
        # A long flipped fringe is pulled away from her eyes.
        lock(
            [
                [-43, 1641, 28, 17],
                [-21, 1676, 54, 22],
                [21, 1669, 62, 22],
                [53, 1638, 58, 24],
                [73, 1583, 64, 14],
                [84, 1547, 77, 0.2],
            ],
            0,
            (0.3, 0.2, 1),
            depth=0.66,
            steps=18,
        )
        lock(
            [
                [-34, 1650, 62, 14],
                [-11, 1655, 87, 25],
                [22, 1630, 93, 22],
                [42, 1599, 85, 14],
                [65, 1574, 69, 0.2],
            ],
            1,
            (0.14, 0.23, 1),
            depth=0.52,
        )
        lock(
            [
                [-39, 1653, 49, 7],
                [-14, 1634, 88, 17],
                [8, 1611, 100, 17],
                [14, 1582, 98, 8],
                [14, 1558, 91, 0.1],
            ],
            0,
            (0, 0, 1),
            depth=0.5,
        )
        lock(
            [
                [-37, 1650, 59, 11],
                [-23, 1616, 93, 14],
                [-18, 1591, 91, 9],
                [-4, 1567, 92, 0.25],
            ],
            1,
        )
        lock(
            [
                [-25, 1657, 71, 5],
                [-19, 1636, 99, 5],
                [2, 1614, 108, 5],
                [31, 1597, 105, 0.1],
            ],
            0,
        )
        lock(
            [
                [-45, 1652, 52, 18],
                [-59, 1625, 69, 20],
                [-60, 1595, 75, 14],
                [-39, 1577, 84, 0.1],
            ],
            0,
            (-0.32, 0, 1),
            depth=0.52,
        )
        for d in [-1, 1]:
            n = (d * 0.89, 0.1, 1)
            follow = bound(d)
            lock(
                [
                    [d * 38, 1662, 33, 17],
                    [d * 77, 1621, 41, 25],
                    [d * 87, 1558, 41, 19],
                    [d * 79, 1502, 38, 18],
                    [d * 102, 1461, 50, 8],
                    [d * 111, 1436, 61, 0.3],
                ],
                1,
                n,
                follow,
                depth=0.58,
            )
            h = 1403 if d == 1 else 1478
            lock(
                [
                    [d * 45, 1652, 53, 13],
                    [d * 72, 1625, 65, 20],
                    [d * 81, 1582, 66, 16],
                    [d * 75, 1533, 52, 10],
                    [d * 77, 1503, 54, 7],
                    [d * 92, h, 74, 0.2],
                ],
                0,
                n,
                follow,
                steps=17,
            )
            lock(
                [
                    [d * 67, 1618, 50, 8],
                    [d * 81, 1572, 48, 10],
                    [d * 80, 1509, 33, 9],
                    [d * 95, h - 19, 53, 0.2],
                ],
                3,
                n,
                follow,
            )
            for i in range(2):
                sign = 1 if i == 0 else -1
                f.tube(
                    np.array(
                        [
                            [d * 70, 1593 + sign * 12, 82],
                            [d * 91, 1593, 72],
                            [d * 100, 1593 - sign * 13, 47],
                        ]
                    )
                    / 1000,
                    0.0036,
                    "faffff" if i else "165bd0",
                    follow,
                    2,
                    7,
                    samples=9,
                )
            f.orb(
                [0.092 * d, 1.593, 0.073], [0.005, 0.009, 0.005], "60f6ff", follow, 7, 8
            )
