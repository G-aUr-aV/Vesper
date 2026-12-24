"""Hand-fitted wardrobe and hair for the four challengers in Vesper.

The face projections use a 426-unit square. Strand control points are in mm.
The sewing patterns below the hair line use the actual bind space in metres.
"""

from math import cos, pi, sin

import numpy as np
from mesh import mix, rgb, ringfaces, smooth, split, vec

SKIN, GOLD, PRINT, GLOW, HAIR, LEATHER, SILK = 1, 2, 4, 7, 9, 10, 11
styles = {
    # Skin, hair base, main silk, seams, piping, lit thread, darkest cloth.
    "rumi": ("ffc1aa", "b72657", "e41a58", "ffcd79", "ff739e", "fff2df", "33142c"),
    "zuri": ("c56e46", "1c1223", "057667", "ffbe34", "d5fc29", "f4ffda", "10252f"),
    "veyra": ("ffd8d6", "20162e", "582aa1", "ffcf9b", "dd77ff", "fff0fe", "21132e"),
    "tara": ("f19a61", "26121c", "c52d15", "ffbd49", "ff9718", "fff3ad", "0b3437"),
}


def palette(f):
    f.skin, f.roots, f.accent, f.color, f.trim, f.light, f.dark = styles[f.who]


def jaw(f, y):
    return {
        "rumi": 1.009 + 0.042 * smooth(75, 25, y),
        "zuri": 1.025 + 0.026 * smooth(70, 27, y),
        "veyra": 0.965 - 0.018 * smooth(75, 21, y),
        "tara": 0.992 + 0.014 * smooth(75, 30, y),
    }[f.who]


def project(f, y, theta, x):
    cx, height, eye = {
        "rumi": (215, 355, 193),
        "zuri": (218, 358, 191),
        "veyra": (217, 369, 190),
        "tara": (217, 368, 190),
    }[f.who]
    v = np.interp(
        y,
        [0, 18, 40, 58, 80, 101, 124, 151, 180],
        [419, 410, height, 312, 247, eye, 140, 81, 36],
    )
    edge = np.interp(
        v,
        [36, 65, 116, 174, 225, 287, 353, 392, 419],
        [108, 141, 171, 185, 182, 169, 141, 109, 79],
    )
    t = np.abs(np.sin(theta))
    reach = x * np.interp(v, [30, 180, 268, 355, 419], [2.32, 2.9, 3.01, 3.05, 2.8])
    u = mix(reach, np.sign(x) * edge, smooth(0.71, 0.993, t))
    u = np.minimum(np.abs(u), edge) * np.sign(x)
    u = np.where(np.cos(theta) > 0, u, np.sign(x) * edge * 0.84)
    return np.stack([cx + u, v], axis=-1) / 426


def earring(f, d):
    p = vec(0.082 * d, 1.519, 0.005)
    if f.who == "zuri":
        for radius in (0.030, 0.024):
            f.tube(
                [
                    p
                    + vec(
                        d * 0.009 * (1 - cos(t)), radius * (cos(t) - 1), radius * sin(t)
                    )
                    for t in np.linspace(0, 2 * pi, 21)
                ],
                0.0026,
                f.color,
                "Head",
                GOLD,
                6,
            )
    elif f.who == "tara":
        f.orb(p, 0.009, f.color, "Head", GOLD, 10)
        f.lathe(
            [
                (1.478, 0.002, 0.002, d * 0.082, 0.004),
                (1.491, 0.016, 0.016, d * 0.082, 0.004),
                (1.496, 0.016, 0.016, d * 0.082, 0.004),
                (1.51, 0.004, 0.004, d * 0.082, 0.004),
            ],
            f.color,
            "Head",
            GOLD,
            12,
        )
        f.orb(p + [0, -0.04, 0], 0.006, f.light, "Head", GLOW, 9)
    else:
        f.tube(
            [p, p + [0, -0.017, 0], p + [0, -0.024, 0], p + [0, -0.048, 0]],
            [0.002, 0.002, 0.009, 0.0002],
            f.trim,
            "Head",
            GLOW,
            5,
        )


def tail(p):
    # Keep the crown fixed. The end of a braid has four delayed spring links.
    t = np.interp(p[1], [1.116, 1.281, 1.465, 1.615, 1.68], [4, 3, 2, 1, 0])
    i = min(3, int(t))
    return split(t - i, "Tail" + str(i), "Tail" + str(i + 1))


def groom(f, lock, bound):
    if f.who == "rumi":
        bubble(f, lock, bound)
    elif f.who == "zuri":
        coils(f, lock, bound)
    elif f.who == "veyra":
        hime(f, lock, bound)
    else:
        plait(f, lock, bound)


def bubble(f, lock, bound):
    for d in (-1, 1):
        # A scalloped centre part and a separate twisted ball on each side.
        for i in range(11):
            a = i * pi / 10
            x, z = sin(a), cos(a)
            lock(
                [
                    [d * 6, 1674 - 30 * abs(z), -19 + 87 * z, 9],
                    [d * (49 - 8 * z), 1679 - 57 * abs(z), -12 + 92 * z, 23],
                    [d * 78, 1656 - 71 * abs(z), -9 + 71 * z, 21],
                    [d * 89, 1644, -51, 9],
                ],
                i % 3,
                (0, 0.73 * x + 0.04, z),
                steps=10,
            )
        f.orb(
            [0.102 * d, 1.655, -0.063], [0.066, 0.067, 0.069], f.roots, "Head", HAIR, 16
        )
        for i in range(13):
            a = i * 2 * pi / 13
            path = []
            for t in np.linspace(0, pi, 6):
                r = 66 * sin(t)
                path.append(
                    [
                        d * (98 + r * cos(a + t * 0.62)),
                        1657 - 65 * cos(t),
                        -61 + r * sin(a + t * 0.62),
                        9 + 14 * sin(t),
                    ]
                )
            lock(
                path,
                [1, 0, 1, 2, 0, 1, 0, 2, 1, 0, 1, 2, 3][i],
                (d * cos(a + 1), 0.1, sin(a + 1)),
                steps=12,
            )
        for r in (0.044, 0.039):
            f.tube(
                [
                    [
                        d * (0.102 + r * sin(a)),
                        1.599 + 0.006 * cos(a),
                        -0.063 + r * cos(a),
                    ]
                    for a in np.linspace(0, 2 * pi, 20)
                ],
                0.005,
                f.color,
                "Head",
                GOLD,
                6,
            )
        for i in range(4):
            t = i / 3
            lock(
                [
                    [d * (7 + 18 * t), 1662 - 6 * t, 33, 15],
                    [d * (12 + t * 38), 1649 - 16 * t, 76 - 12 * t, 23],
                    [d * (29 + 42 * t), 1610 - 20 * t, 91 - 30 * t, 21 - 5 * t],
                    [d * (48 + 36 * t), 1575 - 50 * t, 80 - 41 * t, 1],
                ],
                (i + int(d > 0)) % 3,
                joint=bound(d),
            )
        lock(
            [
                [d * 49, 1646, 52, 10],
                [d * 76, 1592, 52, 19],
                [d * 84, 1527, 46, 14],
                [d * 75, 1486, 62, 1],
            ],
            0,
            (d * 0.5, 0, 1),
            bound(d),
        )
        lock(
            [
                [d * 75, 1606, 11, 9],
                [d * 82, 1556, 21, 12],
                [d * 97, 1512, 28, 5],
                [d * 95, 1500, 17, 0.3],
            ],
            3,
            (d * 0.6, 0, 1),
            bound(d),
        )
        for i in range(5):
            t = i / 4
            lock(
                [
                    [d * 45, 1637, -52, 17],
                    [d * (85 - 67 * t), 1581, -40 - 89 * t, 26],
                    [d * (77 - 62 * t), 1514, -48 - 60 * t, 20],
                    [d * (87 - 78 * t), 1489 - 27 * t, -63 - 23 * t, 1],
                ],
                i % 3,
                (d * (1 - t), 0, -0.2 - t),
                steps=10,
            )
        # Stacked enamel clips.
        for j in range(2):
            f.box(
                [d * (0.07 - j * 0.004), 1.598 + j * 0.012, 0.068 + j * 0.006],
                [0.035, 0.005, 0.007],
                f.light,
                "Head",
                GOLD,
                (0, d * 0.63, d * 0.42),
            )
    lock(
        [
            [-3, 1661, 51, 12],
            [4, 1633, 88, 22],
            [-8, 1593, 98, 12],
            [-2, 1571, 94, 0.2],
        ],
        0,
    )
    lock(
        [[7, 1662, 50, 7], [20, 1654, 80, 8], [15, 1614, 94, 4], [21, 1593, 94, 0.2]], 3
    )
    # Double ribbon streaming out from behind the knots.
    for d in (-1, 1):
        lock(
            [
                [d * 107, 1611, -65, 16],
                [d * 145, 1561, -143, 21],
                [d * 136, 1472, -163, 16],
                [d * 155, 1410, -206, 22],
                [d * 189, 1368, -238, 3],
            ],
            3,
            (d, 0, 1),
            tail,
            0.15,
        )
        lock(
            [
                [d * 107, 1611, -65, 14],
                [d * 121, 1560, -134, 19],
                [d * 153, 1493, -167, 12],
                [d * 184, 1473, -176, 1],
            ],
            0,
            (d, 0, 1),
            tail,
            0.2,
        )


def coils(f, lock, bound):
    # Swept braids at the temples, gathered into a high, cloud-shaped puff.
    f.lathe(
        [
            (1.581 + 0.102 * sin(a), 0.084 * cos(a), 0.113 * cos(a), 0, -0.015)
            for a in np.linspace(0.266, 1.57, 12)
        ],
        f.roots,
        "Head",
        HAIR,
        34,
    )
    for d in (-1, 1):
        for i in range(10):
            t = i / 9
            lock(
                [
                    [d * (4 + 76 * t), 1616 - 51 * t * t, 88 - 54 * t * t, 11],
                    [d * (6 + 84 * t), 1664 - 84 * t * t, 52 - 73 * t * t, 15],
                    [d * (9 + 65 * t), 1678 - 68 * t * t, -36 - 63 * t * t, 16],
                    [d * (11 + 14 * t), 1679, -98, 8],
                ],
                i % 3,
                (d * t, 1 - t, -0.17),
                steps=11,
            )
        for j in range(2):
            coords = [
                [d * (62 + 10 * j), 1622, 51 - 11 * j, 7],
                [d * (81 + 6 * j), 1582, 51 - 8 * j, 8],
                [d * (72 + 16 * j), 1546 - 17 * j, 55 - 19 * j, 7],
                [d * (85 + 6 * j), 1503 - 27 * j, 56 - 4 * j, 3],
            ]
            lock(coords, 0, (d * 0.5, 0, 1), bound(d), depth=0.82)
            for i in range(2):
                at = np.asarray(coords[2][:3]) * 0.001
                f.tube(
                    [at + [0, i * 0.012, 0], at + [0, 0.008 + i * 0.012, 0]],
                    0.008,
                    f.color,
                    bound(d),
                    GOLD,
                    9,
                    up=(1, 0, 0),
                )
    f.orb([0, 1.679, -0.14], [0.129, 0.11, 0.104], f.roots, "Tail0", HAIR, 18)
    for i in range(50):
        t = i / 49
        a = i * 2.39996
        v = 1 - 2 * t
        r = np.sqrt(1 - v * v)
        size = 0.035 + 0.011 * sin(a * 7)
        center = vec(0.117 * r * sin(a), 1.68 + 0.091 * v, -0.142 + 0.094 * r * cos(a))
        f.orb(
            center,
            [size, size * 1.09, size],
            ["261722", "311c2b", "211728", "361b27"][i % 4],
            "Tail0",
            HAIR,
            9,
        )
        if i % 2 == 0:
            cp = center * 1000
            ring = []
            for t in np.arange(6):
                u = a + t * 0.83
                ring.append(
                    [
                        *(cp + vec(33 * cos(u), 38 * sin(u), 28 * cos(a))),
                        6 + 6 * sin(t * 0.62),
                    ]
                )
            lock(ring, i % 3, (sin(a), v, cos(a)), "Tail0", steps=9)
    # Broad two-colour scarf, gathered on her left.
    for i, (y, col) in enumerate([(1.599, f.trim), (1.589, f.dark), (1.581, f.accent)]):
        f.tube(
            [
                [0.087 * sin(a), y + 0.023 * cos(a), -0.016 + 0.116 * cos(a)]
                for a in np.linspace(-pi, pi, 39)
            ],
            0.013 if i == 0 else 0.007,
            col,
            "Head",
            SILK,
            8,
        )
    for d in (-1, 1):
        lock(
            [
                [85, 1590, -41, 12],
                [119, 1575, -104, 23],
                [124 + 14 * d, 1540 + 17 * d, -210, 16],
                [139 + d * 37, 1448 + 43 * d, -261 - 40 * d, 12],
                [171 + d * 60, 1376 + 56 * d, -385, 0.2],
            ],
            3,
            (0.35, 0, 1),
            tail,
            0.22,
        )
    f.orb([0.084, 1.593, -0.052], 0.024, f.trim, "Head", SILK, 10)


def hime(f, lock, bound):
    # Sharp fringe, temple blades and a moving fan longer than her coat.
    for d in (-1, 1):
        for i in range(7):
            t = i / 6
            lock(
                [
                    [d * 17 * t, 1677, -14, 11],
                    [d * (6 + 55 * t), 1654 - 9 * t, 61 - 25 * t, 23],
                    [d * (5 + 69 * t), 1614 - 13 * t, 93 - 43 * t * t, 17],
                    [
                        d * (7 + 69 * t),
                        1578 - 18 * t**4 + 7 * sin(t * 5),
                        92 - 45 * t * t,
                        11,
                    ],
                    [
                        d * (7 + 69 * t),
                        1573 - 19 * t**4 + 7 * sin(t * 5),
                        92 - 45 * t * t,
                        1 if i % 3 == 0 else 10,
                    ],
                ],
                0 if i % 2 == 0 else 1,
                depth=0.32,
            )
        for i in range(11):
            a = i * 1.78 / 10
            x, z = cos(a), sin(a)
            length = (1 - i / 10) * 160
            lock(
                [
                    [d * 11, 1670, -21, 10],
                    [d * 61 * x, 1655, -8 - 95 * z, 20],
                    [d * 86 * x, 1595, 8 - 139 * z, 22],
                    [d * 92 * x, 1495, -3 - 145 * z, 21],
                    [d * 105 * x, 1370, -85 - 152 * z, 21],
                    [d * 129 * x, 1217, -157 - 125 * z, 23],
                    [d * 157 * x, 1015 + length, -167 - 147 * z, 18],
                    [d * 181 * x, 948 + length + 21 * sin(i * 5), -268 - 110 * z, 0.6],
                ],
                3 if i == 2 else [1, 0, 1, 2][i % 4],
                (d * x, 0.2, -z),
                tail,
                0.48,
                23,
            )
        for i in range(3):
            lock(
                [
                    [d * 21, 1671, 8, 8],
                    [d * (66 + 6 * i), 1631, 36 - 10 * i, 19],
                    [d * (76 + 6 * i), 1543, 53 - 16 * i, 21],
                    [d * (75 + 10 * i), 1472, 59 - 11 * i, 18],
                    [d * (75 + 11 * i), 1468 - 8 * i, 60 - 11 * i, 15],
                ],
                i % 2,
                (d * 0.54, 0, 1),
                bound(d),
            )
        lock(
            [
                [d * 43, 1661, 21, 8],
                [d * 75, 1590, 45, 9],
                [d * 78, 1515, 74, 5],
                [d * 95, 1457, 75, 3],
                [d * 82, 1410, 107, 0.3],
            ],
            3,
            (d * 0.3, 0, 1),
            bound(d),
        )
        # Butterfly-shaped enamel comb.
        pin = vec(d * 0.09, 1.587, 0.01)
        for j in (-1, 1):
            for i in (1, -1):
                v = vec(d * 0.029, 0.037 * i + 0.008, 0.025 * j)
                f.tube(
                    [pin, pin + v * 0.71, pin + v],
                    [0.002, 0.015, 0.0004],
                    f.trim if i > 0 else f.accent,
                    "Head",
                    GOLD,
                    5,
                    flat=0.37,
                )
        f.orb(pin, 0.012, f.color, "Head", GOLD, 8)


def plait(f, lock, bound):
    # A wave opens around the ruby mark. Gather the hair into a heavy rope.
    for d in (-1, 1):
        for i in range(11):
            t = i / 10
            lock(
                [
                    [d * (3 + 27 * t), 1632 - 78 * t * t, 65 - 53 * t * t, 9],
                    [d * (18 + 61 * t), 1676 - 135 * t * t, 58 - 67 * t * t, 23],
                    [d * (23 + 68 * t), 1670 - 121 * t * t, -16 - 35 * t, 24],
                    [d * (15 + 37 * t), 1647 - 74 * t * t, -109, 20],
                    [d * 11, 1622, -128, 2],
                ],
                [0, 1, 2, 1, 0, 2][i % 6],
                (d * t, 1 - t, -0.2),
                steps=11,
            )
        for i in range(4):
            t = i / 3
            lock(
                [
                    [d * 75, 1568, -40, 12],
                    [d * (74 - 42 * t), 1510, -59 - 40 * t, 16],
                    [d * 31, 1543, -113, 26],
                    [d * 17, 1601, -131, 2],
                ],
                2,
                (d * 0.4, 0, -1),
            )
        lock(
            [
                [d * 5, 1631, 70, 9],
                [d * 39, 1648, 91, 25],
                [d * 77, 1612, 55, 15],
                [d * 64, 1551, 63, 7],
                [d * 79, 1525, 74, 0.3],
            ],
            0,
            (d * 0.3, 0, 1),
            bound(d),
            0.35,
            16,
        )
        lock(
            [
                [d * 48, 1622, 76, 9],
                [d * 79, 1607, 44, 17],
                [d * 84, 1558, 26, 12],
                [d * 102, 1497, 44, 7],
                [d * 86, 1469, 55, 0.3],
            ],
            1,
            (d, 0, 1),
            bound(d),
        )
    for d in (-1, 1):
        lock(
            [
                [-4 * d, 1624, 79, 4],
                [d * 20, 1632, 85, 11],
                [d * 44, 1628, 74, 12],
                [d * 70, 1602, 64, 1],
            ],
            1,
            (d * 0.3, 0.3, 1),
        )
    lock(
        [
            [3, 1640, 67, 2],
            [-26, 1652, 86, 6],
            [-60, 1632, 88, 5],
            [-88, 1591, 74, 0.1],
        ],
        3,
    )
    f.orb([0, 1.626, -0.153], [0.058, 0.059, 0.068], f.roots, "Tail0", HAIR, 15)
    for i in range(3):
        f.tube(
            [
                [
                    0.048 * sin(t),
                    1.603 - 0.009 * i + 0.022 * cos(t),
                    -0.169 - 0.017 * i + 0.042 * cos(t),
                ]
                for t in np.linspace(0, 2 * pi, 22)
            ],
            0.005,
            f.color,
            "Tail0",
            GOLD,
            7,
        )
    for i in range(3):
        for j in range(8):
            ribbon = []
            axis = []
            for t in np.linspace(j, j + 1, 5):
                a = (i / 3 + t * 0.5) * 2 * pi
                radius = 29 - 1.62 * t
                ribbon.append(
                    [
                        radius * sin(a),
                        1611 - t * 67,
                        -182 - 108 * sin(t * 0.28) - radius * cos(a),
                        30 - 1.6 * t,
                    ]
                )
                axis.append((sin(a), 0, -cos(a)))
            lock(ribbon, [0, 1, 2][i], axis, tail, 0.9, 9)
    for i in range(8):
        h = 1.536 - 0.067 * i
        f.orb(
            [0, h, -0.19 - 0.108 * sin((i + 1) * 0.28) - 0.055 + 0.004 * i],
            0.014,
            f.color,
            tail,
            GOLD,
            9,
        )
    for i in range(2):
        f.tube(
            [[0, 1.062 + i * 0.026, -0.266], [0, 1.083 + i * 0.026, -0.267]],
            0.041 - i * 0.003,
            f.color,
            "Tail4",
            GOLD,
            12,
            up=(1, 0, 0),
        )
    for i in range(11):
        a = i * 2 * pi / 11
        lock(
            [
                [9 * sin(a), 1080, -263 + 9 * cos(a), 12],
                [23 * sin(a), 1027, -253 + 23 * cos(a), 21],
                [34 * sin(a), 963, -282 + 28 * cos(a), 15],
                [46 * sin(a), 937 + 32 * sin(3 * a), -301 + 42 * cos(a), 0.4],
            ],
            3 if i % 4 == 0 else i % 3,
            (sin(a), 0, cos(a)),
            "Tail4",
        )


# Pattern cutting -----------------------------------------------------------


def spine(p):
    t = np.interp(p[1], [0.959, 1.046, 1.15, 1.285, 1.42, 1.477], [0, 1, 2, 3, 4, 5])
    i = min(int(t), 4)
    names = ["Hips", "Spine", "Chest", "UpperChest", "Neck", "Head"]
    return split(t - i, names[i], names[i + 1])


def hem(f, rows, color, bone=spine, material=SILK, count=30):
    f.lathe([(y, w, l, 0, z) for y, w, l, z in rows], color, bone, material, count)


def trim(f, y, w, l, z, color, thick=0.004, bone=spine, mat=GOLD, x=0):
    f.tube(
        [(x + w * sin(t), y, z + l * cos(t)) for t in np.linspace(0, 2 * pi, 29)],
        thick,
        color,
        bone,
        mat,
        6,
    )


def stamp(f, at, u, v, normal, bone, index=1):
    # A convex, rimmed medallion with a registered print.
    pt, dx, dy, dz = map(np.asarray, (at, u, v, normal))
    coords, uv = [], []
    for r in (0, 0.34, 0.7, 1):
        for t in np.arange(20) * pi / 10:
            x, y = sin(t) * r, cos(t) * r
            coords.append(pt + x * dx + y * dy + (1 - r * r) * dz)
            uv.append((0.5 + x * 0.50, 0.5 - y * 0.50))
    f.push(coords, ringfaces(4, 20), "ffffff", bone, PRINT, uv=uv, tex=index)
    f.tube(coords[-20:] + [coords[-20]], 0.0034, f.color, bone, GOLD, 6)


def gem(f, p, dims, bone, angle=0):
    for i, c in enumerate([f.dark, f.color, f.trim]):
        size = [dims[0] * (1 - 0.21 * i), dims[1] * (1 - 0.21 * i), dims[2]]
        f.box(
            np.asarray(p) + vec(0, 0, 0.003 * i), size, c, bone, GOLD, (0, angle, 0.785)
        )


def dress(f):
    # Fitted jersey torso, shoulder yoke, and individually fitted panels.
    r, z, v, t = (f.who == s for s in styles)
    mid = f.dark if v else f.skin
    cloth = f.dark if r or v else f.accent if z else "103c36"
    halter = f.dark if r or v else f.skin
    hem(
        f,
        [
            (0.838, 0.012, 0.049, -0.005),
            (0.896, 0.164, 0.111, -0.012),
            (0.939, 0.174, 0.122, -0.008),
            (0.969, 0.16, 0.118, 0.001),
            (1.019, 0.132, 0.097, 0.015),
        ],
        f.accent if r else "edfff1" if z else f.dark,
    )
    hem(
        f,
        [
            (0.972, 0.151, 0.108, 0.006),
            (1.023, 0.13, 0.091, 0.018),
            (1.06, 0.115, 0.083, 0.023),
            (1.095, 0.11, 0.08, 0.024),
            (1.146, 0.119, 0.087, 0.023),
            (1.166, 0.112, 0.079, 0.021),
        ],
        mid,
        material=SILK if v else SKIN,
    )
    # Neck fits the chin at every head pitch.
    hem(
        f,
        [
            (1.339, 0.079, 0.078, -0.008),
            (1.394, 0.059, 0.059, -0.018),
            (1.42, 0.049, 0.051, -0.014),
            (1.473, 0.043, 0.047, -0.004),
            (1.512, 0.051, 0.043, -0.009),
        ],
        f.skin,
        material=SKIN,
    )
    rows = [
        (1.126, 0.119, 0.088, 0.023),
        (1.166, 0.129, 0.093, 0.022),
        (1.188, 0.133, 0.102, 0.023),
        (1.22, 0.142, 0.12, 0.036),
        (1.26, 0.147, 0.122, 0.033),
        (1.295, 0.15, 0.113, 0.018),
        (1.325, 0.164, 0.091, 0.003),
        (1.35, 0.166, 0.078, -0.012),
        (1.373, 0.154, 0.069, -0.014),
        (1.392, 0.116, 0.061, -0.017),
        (1.406, 0.077, 0.053, -0.016),
        (1.415, 0.045, 0.043, -0.018),
    ]
    hem(f, rows[:7], cloth, material=SILK, count=40)
    hem(f, rows[6:], halter, material=SILK if r or v else SKIN, count=40)
    if v:
        hem(
            f,
            [
                (1.363, 0.12, 0.078, 0),
                (1.396, 0.075, 0.066, -0.007),
                (1.439, 0.061, 0.063, -0.004),
            ],
            f.accent,
        )
        trim(f, 1.44, 0.06, 0.063, -0.004, f.color)
        for d in (-1, 1):
            f.tube(
                [
                    [0.02 * d, 1.362, 0.076],
                    [0.035 * d, 1.304, 0.131],
                    [0.062 * d, 1.235, 0.151],
                    [0.034 * d, 1.151, 0.112],
                    [0.049 * d, 1.035, 0.111],
                ],
                0.006,
                f.trim,
                spine,
                SILK,
                7,
                samples=21,
            )
        for i in range(3):
            y = 1.39 - 0.031 * i
            pos = [0, y, 0.062 + 0.021 * i]
            gem(f, pos, [0.02, 0.02, 0.009], spine)
    elif r:
        # Open cropped hood and two white leather front panels.
        hood = [
            (1.23, 0.147, 0.102, -0.038),
            (1.32, 0.209, 0.121, -0.033),
            (1.394, 0.203, 0.142, -0.026),
            (1.433, 0.144, 0.119, -0.035),
            (1.455, 0.099, 0.108, -0.019),
        ]
        f.lathe(hood, f.accent, spine, LEATHER, 37, angle=(0.66, 2 * pi - 0.66))
        f.tube(
            [
                [0.117 * sin(a), 1.445 - 0.012 * cos(a), -0.024 + 0.114 * cos(a)]
                for a in np.linspace(0.58, 2 * pi - 0.58, 32)
            ],
            0.022,
            f.light,
            spine,
            SILK,
            9,
        )
        for d in (-1, 1):
            points = []
            for i, (y, w, l, b) in enumerate(rows[:10]):
                u = 0.31 + 0.31 * i / 9
                for a in np.linspace(u, pi, 15):
                    points.append(
                        [d * (w + 0.021) * sin(a), y + 0.015, b + (l + 0.024) * cos(a)]
                    )
            f.push(
                points, ringfaces(10, 15, False), f.light, spine, LEATHER, invert=d < 0
            )
            f.tube(points[::15], 0.014, f.accent, spine, LEATHER, 8)
            f.tube(points[1::15], 0.006, f.dark, spine, LEATHER, 6)
            f.tube(
                [
                    [d * 0.077, 1.405, 0.086],
                    [d * 0.094, 1.348, 0.099],
                    [d * 0.116, 1.244, 0.153],
                ],
                0.004,
                f.trim,
                spine,
                SILK,
                6,
            )
            f.orb([d * 0.116, 1.244, 0.153], 0.01, f.color, spine, GOLD, 9)
        f.orb([0, 1.318, -0.121], [0.134, 0.109, 0.052], f.accent, spine, SILK, 20)
        stamp(
            f,
            [0, 1.31, -0.158],
            [-0.083, 0, 0],
            [0, 0.082, -0.014],
            [0, 0, -0.021],
            spine,
        )
    elif z:
        for d in (-1, 1):
            f.tube(
                [
                    [d * 0.12, 1.296, 0.096],
                    [d * 0.089, 1.341, 0.078],
                    [d * 0.086, 1.396, 0.026],
                    [d * 0.096, 1.393, -0.067],
                    [d * 0.042, 1.301, -0.095],
                ],
                0.025,
                f.trim,
                spine,
                SILK,
                8,
                up=(1, 0, 0),
                flat=0.38,
                samples=17,
            )
        stamp(
            f,
            [0, 1.243, 0.140],
            [0.061, 0, 0],
            [0, 0.059, -0.002],
            [0, 0, 0.022],
            spine,
        )
        f.tube(
            [
                [0.082 * sin(a), 1.374 - 0.031 * cos(a), -0.005 + 0.086 * cos(a)]
                for a in np.linspace(-pi, pi, 27)
            ],
            0.004,
            f.color,
            spine,
            GOLD,
            6,
        )
        f.orb([0, 1.334, 0.087], [0.011, 0.022, 0.008], f.light, spine, GOLD, 7)
    else:
        # A gold-edged diagonal sash that folds around her back.
        for d in (1, -1):
            pts = []
            for x, y, b in [
                (-0.131, 1.133, 0.04),
                (-0.085, 1.19, 0.15),
                (-0.028, 1.23, 0.185),
                (0.052, 1.298, 0.176),
                (0.108, 1.36, 0.087),
                (0.139, 1.411, 0.041),
            ]:
                for i, u in enumerate(np.linspace(-1, 1, 13)):
                    pts.append(
                        [
                            x + u * 0.045,
                            y - 0.045 * u,
                            (b if d > 0 else -min(0.105, b))
                            - 0.003 * cos(u * 8)
                            - 0.004 * abs(u),
                        ]
                    )
            f.push(pts, ringfaces(6, 13, False), f.accent, spine, SILK, invert=d < 0)
            for j in (0, 2, 10, 12):
                f.tube(
                    pts[j::13],
                    0.004 if j in (2, 10) else 0.007,
                    f.color,
                    spine,
                    GOLD,
                    6,
                )
        stamp(
            f,
            [0.124, 1.356, 0.103],
            [0.05, 0, -0.005],
            [0, 0.051, -0.016],
            [0, 0, 0.007],
            spine,
        )
        for i in range(3):
            f.tube(
                [
                    [
                        (0.07 + i * 0.013) * sin(a),
                        1.398 - i * 0.016 - (0.027 + i * 0.012) * max(0, cos(a)),
                        -0.009 + (0.086 + i * 0.013) * cos(a),
                    ]
                    for a in np.linspace(-pi, pi, 24)
                ],
                0.005,
                f.color,
                spine,
                GOLD,
                6,
            )
    if not v:
        hem(f, [(1.125, 0.124, 0.091, 0.023), (1.16, 0.135, 0.099, 0.022)], f.dark)
        trim(f, 1.131, 0.127, 0.094, 0.023, f.trim, 0.006)
    belt(f)
    for d in (-1, 1):
        arms(f, d)
        legs(f, d)
        if v or t:
            footwear(f, d)
        else:
            f.shoes(d)


def belt(f):
    r, z, v, t = (f.who == s for s in styles)
    fabric = f.light if r else "e3ffa4" if z else f.accent
    hem(
        f,
        [
            (0.932, 0.18, 0.127, 0),
            (0.949, 0.181, 0.127, 0.002),
            (0.989, 0.162, 0.119, 0.012),
            (1.033, 0.139, 0.104, 0.018),
            (1.045, 0.128, 0.093, 0.02),
        ],
        fabric,
    )
    for i in range(3):
        y = 0.95 + i * 0.04
        trim(
            f,
            y,
            0.18 - i * 0.02,
            0.13 - i * 0.012,
            0.002 + 0.007 * i,
            f.accent if r else f.color,
            0.008 if i != 1 else 0.004,
        )
    if r:
        stamp(
            f, [0, 0.993, 0.13], [0.067, 0, 0], [0, 0.065, -0.006], [0, 0, 0.018], spine
        )
        for d in (-1, 1):
            for j in range(12):
                a = d * (0.36 + j * 0.197)
                for i in (0, 1):
                    f.box(
                        [
                            sin(a) * (0.175 - i * 0.018),
                            0.976 + i * 0.032,
                            cos(a) * (0.125 - i * 0.009) + 0.009 + 0.004 * i,
                        ],
                        [0.032, 0.031, 0.01],
                        f.dark if (j + i) % 2 else f.accent,
                        spine,
                        LEATHER,
                        (0, a, 0),
                    )
    elif z:
        # Two intertwined cords and a knot at the hip.
        for d in (-1, 1):
            f.tube(
                [
                    [
                        sin(a) * (0.184 + 0.005 * d * sin(25 * a)),
                        0.942 + 0.035 * sin(a) + d * 0.006 * cos(25 * a),
                        0.137 * cos(a),
                    ]
                    for a in np.linspace(0, 2 * pi, 116)
                ],
                0.008,
                f.trim if d > 0 else f.accent,
                spine,
                SILK,
                6,
            )
        f.orb([-0.176, 0.912, 0.064], 0.031, f.trim, "Hips", SILK)
    else:
        stamp(
            f,
            [0, 0.986, 0.136],
            [0.047, 0, 0],
            [0, 0.051, -0.005],
            [0, 0, 0.008],
            spine,
            2 if v else 1,
        )
    for d in (-1, 1):
        if z and d == 1:
            continue

        def hang(p, d=d):
            side = "L" if d > 0 else "R"
            if p[1] > 0.85:
                return split(smooth(0.85, 1.02, p[1]), side + "Tassel", "Hips")
            return split(smooth(0.58, 0.85, p[1]), side + "Tip", side + "Tassel")

        if z:
            for j in (-1, 1):
                f.tube(
                    [
                        [-0.175, 0.925, 0.062],
                        [-0.215 + j * 0.01, 0.866, 0.032],
                        [-0.244 + j * 0.027, 0.713, -0.06],
                        [-0.23 + j * 0.025, 0.633, -0.14 + j * 0.03],
                    ],
                    0.009,
                    f.trim if j == 1 else f.accent,
                    hang,
                    SILK,
                    8,
                    samples=16,
                )
                f.tube(
                    [
                        [-0.23 + j * 0.025, 0.642, -0.14 + j * 0.03],
                        [-0.23 + j * 0.025, 0.606, -0.149 + j * 0.03],
                        [-0.23 + j * 0.025, 0.535, -0.178 + j * 0.03],
                    ],
                    [0.01, 0.019, 0.012],
                    f.light,
                    hang,
                    SILK,
                    8,
                )
        if not (t or v):
            continue
        # Split trains follow the hip joints. Pull the last third aft of the leg
        # to leave the shin clear when sidestepping and during high kicks.
        for j in range(2 if v else 1):
            pts, uv = [], []
            length = (0.762 - 0.186 * j + 0.038 * d) if v else 0.51 + 0.086 * d
            for s in np.linspace(0, 1, 18):
                for u in np.linspace(0, 1, 14):
                    a = 1.23 + u * 1.93 + j * 0.13 + s * 0.27
                    x = 0.177 + 0.138 * s + 0.032 * j
                    pts.append(
                        [
                            d * x * sin(a),
                            0.971
                            - length * s
                            + (abs(u - 0.53) * 0.31 + j * 0.015) * s * s,
                            (0.138 + 0.11 * s + 0.018 * j) * cos(a)
                            - 0.342 * s * s
                            + s * 0.019 * cos(14 * u),
                        ]
                    )
                    uv.append([u, 1 - s])
            f.push(
                pts,
                ringfaces(18, 14, False),
                "ffffff" if not j else f.accent,
                hang,
                SILK,
                invert=d == 1,
                uv=uv,
                tex=2 if not j else None,
            )
            for index in (0, 13):
                f.tube(
                    pts[index::14],
                    0.005,
                    f.color if t else f.trim,
                    hang,
                    GOLD,
                    5,
                    up=(1, 0, 0),
                )
            f.tube(pts[-14:], 0.004, f.color, hang, GOLD, 5)


def arms(f, d):
    r, z, v, t = (f.who == s for s in styles)
    side = "L" if d == 1 else "R"
    u, e, h = [side + name for name in ("UpperArm", "LowerArm", "Hand")]
    wrist = f.p[h]

    def blend(p):
        x = abs(p[0])
        if x > 0.55:
            return split(smooth(0.622, 0.68, x), e, h)
        if x > 0.216:
            return split(smooth(0.356, 0.46, x), u, e)
        return split(smooth(0.074, 0.195, x), "UpperChest", u)

    def sleeve(rows, color, mat=SILK, n=18):
        pts = [
            [
                x * d,
                1.338 + 0.012 * smooth(0.368, 0.13, x),
                -0.007 + 0.023 * smooth(0.34, 0.66, x),
            ]
            for x, _ in rows
        ]
        f.tube(pts, [rad for _, rad in rows], color, blend, mat, n)

    def band(x, w, rad, col, mat=GOLD):
        sleeve(
            [
                (x, rad * 0.9),
                (x + 0.004, rad),
                (x + w - 0.004, rad),
                (x + w, rad * 0.9),
            ],
            col,
            mat,
            15,
        )

    f.orb(
        [d * 0.14, 1.347, -0.008],
        [0.066, 0.064, 0.067],
        f.skin if not (r or v) else f.dark,
        blend,
        SKIN if not (r or v) else SILK,
        17,
    )
    # Anatomical taper through the elbow, palm and knuckles.
    sleeve(
        [
            (0.091, 0.051),
            (0.132, 0.065),
            (0.164, 0.063),
            (0.195, 0.056),
            (0.248, 0.05),
            (0.294, 0.051),
            (0.352, 0.041),
            (0.387, 0.038),
            (0.409, 0.04),
            (0.431, 0.04),
            (0.462, 0.044),
            (0.51, 0.043),
            (0.593, 0.032),
            (0.644, 0.028),
            (0.683, 0.029),
        ],
        f.skin if not v else f.dark,
        SKIN if not v else SILK,
    )
    if r:
        sleeve(
            [
                (0.102, 0.064),
                (0.148, 0.084),
                (0.2, 0.079),
                (0.231, 0.061),
                (0.247, 0.072),
                (0.264, 0.06),
            ],
            f.light,
        )
        band(0.224, 0.021, 0.077, f.accent, SILK)
        band(0.248, 0.029, 0.067, f.dark, SILK)
        for i in range(6):
            band(
                0.492 + 0.018 * i,
                0.022,
                0.046 - i * 0.001,
                f.light if i != 3 else f.trim,
                SILK,
            )
        band(0.561, 0.114, 0.066, f.dark, LEATHER)
        band(0.572, 0.077, 0.069, f.accent, LEATHER)
        for x in (0.578, 0.636):
            band(x, 0.012, 0.07, f.light)

        # Big quilted boxing gloves with a contrast palm, thumb and cuff.
        def at(x, y, z):
            return wrist + vec(x * d, y, z)

        f.orb(at(0.061, 0, 0), [0.096, 0.074, 0.077], f.dark, h, LEATHER, 20)
        f.orb(at(0.073, -0.018, 0), [0.087, 0.067, 0.078], f.light, h, LEATHER, 18)
        f.orb(at(0.074, 0.022, 0), [0.093, 0.072, 0.084], f.accent, h, LEATHER, 22)
        f.orb(at(0.057, -0.027, 0.065), [0.066, 0.038, 0.037], f.accent, h, LEATHER, 15)
        f.tube(
            [
                at(0.021 + 0.112 * i, 0.006, 0.065 + 0.02 * sin(i * pi))
                for i in np.linspace(0, 1, 11)
            ],
            0.004,
            f.dark,
            h,
            LEATHER,
            6,
        )
        stamp(
            f, at(0.076, 0.091, 0), [d * 0.042, 0, 0], [0, 0, -0.044], [0, 0.007, 0], h
        )
        f.box(
            at(-0.054, 0.064, 0), [0.043, 0.009, 0.045], f.color, e, GOLD, (0, 0.785, 0)
        )
        return
    if v:
        band(0.204, 0.033, 0.061, f.accent)
        for i in range(5):
            band(
                0.221 + 0.036 * i,
                0.01,
                0.056 - i * 0.0026,
                f.trim if i % 2 == 0 else f.color,
            )
        sleeve(
            [
                (0.366, 0.045),
                (0.396, 0.067),
                (0.411, 0.056),
                (0.444, 0.059),
                (0.542, 0.05),
                (0.597, 0.055),
                (0.624, 0.038),
            ],
            f.accent,
        )
        band(0.406, 0.018, 0.067, f.color)
        band(0.584, 0.04, 0.056, f.dark, LEATHER)
        for j in (1, -1):
            f.tube(
                [
                    [d * 0.563, 1.35, 0.041 * j],
                    [d * 0.494, 1.35, 0.071 * j],
                    [d * 0.365, 1.363, 0.131 * j],
                ],
                [0.01, 0.037, 0.001],
                f.trim,
                e,
                GOLD,
                5,
                flat=0.4,
            )
    elif t:
        if d > 0:
            sleeve(
                [(0.108, 0.077), (0.154, 0.089), (0.213, 0.08), (0.231, 0.057)],
                f.accent,
            )
            band(0.208, 0.02, 0.081, f.color)
        for i in range(3):
            band(0.251 + 0.018 * i, 0.016, 0.058, f.color)
        sleeve(
            [(0.434, 0.046), (0.491, 0.053), (0.558, 0.047), (0.651, 0.038)],
            f.dark,
            LEATHER,
        )
        for i in range(7):
            band(
                0.464 + i * 0.024,
                0.02,
                0.058 - i * 0.002,
                f.color if i != 3 else f.accent,
            )
    else:
        for i in range(3):
            band(0.221 + i * 0.022, 0.022, 0.054, [f.accent, f.trim, f.light][i], SILK)
        for i in range(5):
            band(
                0.544 + i * 0.02,
                0.024,
                0.045 - i * 0.001,
                f.light if i % 2 else f.accent,
                SILK,
            )
    band(0.626, 0.042, 0.042, f.color if not z else f.trim)

    # Spread or half-curled fingers, individually fitted with nail tips.
    def tip(x, y, z):
        return wrist + vec(x * d, y, z)

    f.orb(
        tip(0.041, 0, 0),
        [0.066, 0.028, 0.047],
        f.dark if v else f.skin,
        h,
        SILK if v else SKIN,
        14,
    )
    for i in range(4):
        width = (1.5 - i) * 0.019
        length = [0.15, 0.159, 0.151, 0.133][i]
        reach = (length - 0.083) * (1 if v else 0.54 if t else 0.76)
        curl = 0.008 if v else 0.055 if t else 0.039
        path = [
            tip(0.059, 0.003, width),
            tip(0.088, 0.002, width * 1.09),
            tip(0.089 + reach * 0.7, -curl * 0.37, width * 1.28),
            tip(0.087 + reach, -curl, width * 1.43),
            tip(0.085 + reach, -curl - 0.005, width * 1.4),
        ]
        f.tube(
            path,
            [0.012, 0.011, 0.009, 0.008, 0.002],
            f.dark if v else f.skin,
            h,
            SILK if v else SKIN,
            7,
        )
        if v or i == 1:
            f.orb(path[2], 0.0095, f.trim if v else f.color, h, GOLD, 6)
    f.tube(
        [
            tip(0.019, -0.004, 0.022),
            tip(0.042, -0.011, 0.046),
            tip(0.07, -0.026, 0.057),
            tip(0.089, -0.03, 0.061),
            tip(0.096, -0.03, 0.058),
        ],
        [0.021, 0.018, 0.013, 0.011, 0.001],
        f.dark if v else f.skin,
        h,
        SILK if v else SKIN,
        9,
    )


def legs(f, d):
    r, z, _, t = (f.who == s for s in styles)
    side = "L" if d == 1 else "R"
    up, low, foot = [side + name for name in ("UpperLeg", "LowerLeg", "Foot")]

    def bones(p):
        h = p[1]
        if h > 0.81:
            return split(smooth(0.813, 0.982, h), up, "Hips")
        if h < 0.207:
            return split(smooth(0.111, 0.181, h), foot, low)
        return split(smooth(0.464, 0.59, h), low, up)

    def center(h):
        x = np.interp(
            h, [0.1, 0.32, 0.523, 0.78, 0.91], [0.053, 0.056, 0.064, 0.084, 0.087]
        )
        z = np.interp(
            h, [0.1, 0.32, 0.523, 0.78, 0.91], [-0.029, -0.036, -0.005, 0.002, 0]
        )
        return x * d, z

    def fit(rows, color, mat=SILK):
        f.lathe([(h, w, l, *center(h)) for h, w, l in rows], color, bones, mat, 22)

    def band(y, w, dep, width, color, mat=LEATHER):
        fit(
            [
                (y, w * 0.91, dep * 0.93),
                (y + 0.004, w, dep),
                (y + width - 0.004, w, dep),
                (y + width, w * 0.94, dep * 0.94),
            ],
            color,
            mat,
        )

    def sidewall(rows, width, index=2):
        pts, uv = [], []
        for i, (h, w, l) in enumerate(rows):
            x, b = center(h)
            for j, a in enumerate(np.linspace(-width, width, 11)):
                pts.append([x + d * (w + 0.003) * cos(a), h, b + (l + 0.003) * sin(a)])
                uv.append([j / 10, 1 - i / (len(rows) - 1)])
        f.push(
            pts,
            ringfaces(len(rows), 11, False),
            "ffffff",
            bones,
            SILK,
            invert=d > 0,
            uv=uv,
            tex=index,
        )
        for i in (0, 10):
            f.tube(pts[i::11], 0.004, f.color, bones, GOLD, 6, up=(1, 0, 0))

    if z:
        # Wide performance whites with a sweeping flare around the ankle.
        rows = [
            (0.106, 0.092, 0.109),
            (0.124, 0.099, 0.118),
            (0.159, 0.094, 0.109),
            (0.197, 0.108, 0.121),
            (0.221, 0.094, 0.114),
            (0.237, 0.101, 0.117),
            (0.298, 0.093, 0.102),
            (0.43, 0.077, 0.088),
            (0.465, 0.081, 0.091),
            (0.493, 0.073, 0.079),
            (0.514, 0.084, 0.086),
            (0.545, 0.078, 0.079),
            (0.57, 0.087, 0.089),
            (0.595, 0.08, 0.085),
            (0.623, 0.086, 0.087),
            (0.701, 0.089, 0.098),
            (0.782, 0.096, 0.104),
            (0.885, 0.101, 0.113),
            (0.914, 0.095, 0.118),
            (0.969, 0.079, 0.094),
        ]
        fit(rows, "edfff1")
        sidewall(rows, 0.57)
        band(0.109, 0.104, 0.121, 0.043, f.accent)
        band(0.112, 0.106, 0.124, 0.014, f.trim)
        stamp(
            f,
            [d * 0.174, 0.757, 0.053],
            [0.026 * d, 0, -0.055],
            [0.009 * d, 0.066, 0],
            [d * 0.01, 0, 0.005],
            bones,
        )
        return
    if t:
        # Pleated teal dhoti with a saffron band and narrow ankle bindings.
        rows = [
            (0.236, 0.072, 0.069),
            (0.264, 0.088, 0.093),
            (0.285, 0.089, 0.092),
            (0.301, 0.081, 0.093),
            (0.327, 0.098, 0.11),
            (0.362, 0.086, 0.093),
            (0.401, 0.101, 0.104),
            (0.457, 0.09, 0.106),
            (0.499, 0.095, 0.108),
            (0.534, 0.091, 0.099),
            (0.558, 0.11, 0.122),
            (0.578, 0.104, 0.114),
            (0.614, 0.119, 0.132),
            (0.681, 0.121, 0.143),
            (0.788, 0.118, 0.147),
            (0.856, 0.112, 0.136),
            (0.927, 0.099, 0.121),
            (0.965, 0.081, 0.105),
        ]
        fit(rows, lambda i, j, a: rgb(f.dark) * (1.24 + 0.35 * cos(8 * a - 0.2 * i)))
        sidewall(rows[1:-1], 0.46, 2)
        fit(
            [(0.112, 0.052, 0.056), (0.203, 0.056, 0.057), (0.271, 0.066, 0.07)],
            f.accent,
        )
        for i in range(6):
            band(
                0.165 + i * 0.018,
                0.064 + i * 0.002,
                0.067 + 0.002 * i,
                0.016,
                f.color if i % 2 else f.dark,
            )
        band(0.249, 0.09, 0.096, 0.029, f.trim)
        band(0.261, 0.091, 0.097, 0.011, f.color, GOLD)
        return
    # Rumi's lace-ups and Veyra's fitted riding boots.
    rows = [
        (0.119, 0.046, 0.056),
        (0.182, 0.051, 0.056),
        (0.196, 0.051, 0.054),
        (0.26, 0.052, 0.063),
        (0.331, 0.064, 0.075),
        (0.394, 0.065, 0.074),
        (0.455, 0.058, 0.068),
        (0.491, 0.057, 0.062),
        (0.528, 0.061, 0.061),
        (0.569, 0.062, 0.067),
        (0.65, 0.075, 0.081),
        (0.737, 0.086, 0.093),
        (0.811, 0.091, 0.1),
        (0.897, 0.094, 0.11),
        (0.94, 0.081, 0.103),
    ]
    fit(rows, f.skin if r else "40314b", SKIN if r else SILK)
    outside = [(h, w + 0.006, b + 0.007) for h, w, b in rows[: 7 if r else 11]]
    fit(outside, f.light if r else f.dark, LEATHER)
    sidewall(outside, 0.63 if r else 0.39, 2)
    if r:
        band(0.396, 0.073, 0.085, 0.062, f.accent)
        band(0.421, 0.074, 0.086, 0.015, f.color)
        band(0.455, 0.064, 0.078, 0.035, f.dark)
        band(0.473, 0.065, 0.076, 0.013, f.trim)
        for j in (-1, 1):
            pts = []
            for i in range(10):
                h = 0.178 + i * 0.024
                x, b = center(h)
                pts.append(
                    [
                        x + 0.021 * j * (-1) ** i,
                        h,
                        b
                        + np.interp(
                            h, [r[0] for r in outside], [r[2] for r in outside]
                        ),
                    ]
                )
            f.tube(pts, 0.005, f.dark, bones, SILK, 6)
        # Double woven split shorts.
        shorts = [
            (0.672, 0.101, 0.115),
            (0.701, 0.108, 0.124),
            (0.813, 0.112, 0.12),
            (0.828, 0.101, 0.116),
            (0.872, 0.112, 0.124),
            (0.94, 0.096, 0.114),
            (0.96, 0.084, 0.102),
        ]
        fit(shorts, f.accent)
        sidewall(shorts, 0.57, 2)
        band(0.667, 0.107, 0.122, 0.035, f.light)
        band(0.685, 0.112, 0.128, 0.01, f.dark)
        stamp(
            f,
            [0.103 * d, 0.792, 0.122],
            [0.051, 0, -0.01 * d],
            [0, 0.06, 0],
            [0, 0, 0.006],
            bones,
        )
    else:
        band(0.596, 0.082, 0.086, 0.044, f.accent)
        band(0.631, 0.085, 0.093, 0.013, f.color)
        band(0.701, 0.088, 0.098, 0.03, f.dark)
        band(0.706, 0.089, 0.099, 0.009, f.trim)
        for i in range(4):
            y = 0.208 + i * 0.092
            x, b = center(y)
            gem(f, [x, y, b + 0.079], [0.024, 0.024, 0.008], bones)
        fit(
            [
                (0.79, 0.098, 0.107),
                (0.865, 0.103, 0.114),
                (0.927, 0.092, 0.126),
                (0.958, 0.083, 0.109),
            ],
            f.dark,
        )
        band(0.786, 0.102, 0.115, 0.022, f.accent)


def mantle(f):
    # Alternate cape slot. The large prints and tailored hems follow the hip springs.
    for d in (-1, 1):
        side = "L" if d > 0 else "R"

        def follow(p, side=side):
            if p[1] > 0.87:
                return split(smooth(0.87, 1.02, p[1]), side + "Tassel", "Hips")
            return split(smooth(0.57, 0.87, p[1]), side + "Tip", side + "Tassel")

        for j in (0, 1):
            pts, uv = [], []
            for s in np.linspace(0, 1, 16):
                for u in np.linspace(0, 1, 14):
                    a = 0.92 + 2.03 * u + 0.44 * s
                    x = 0.19 + 0.145 * s + 0.018 * j
                    pts.append(
                        [
                            d * x * sin(a),
                            0.993 - (0.71 - 0.228 * j) * s + 0.091 * s * s * cos(6 * u),
                            (0.15 + 0.143 * s + 0.017 * j) * cos(a)
                            - 0.537 * s * s
                            + s * 0.029 * cos(11 * u),
                        ]
                    )
                    uv.append([u, 1 - s])
            f.push(
                pts,
                ringfaces(16, 14, False),
                "ffffff" if j else f.dark,
                follow,
                SILK,
                invert=d == 1,
                uv=uv,
                tex=1 if j else None,
            )
            for i in (0, 13):
                f.tube(pts[i::14], 0.005, f.color, follow, GOLD, 6)
            f.tube(pts[-14:], 0.007, f.light if j else f.trim, follow, SILK, 5)
        for i in (0, 1):
            pos = [d * (0.192 + i * 0.018), 1.38 - i * 0.025, -0.007]
            f.orb(
                pos,
                [0.089, 0.049, 0.125],
                f.accent if not i else f.dark,
                "UpperChest",
                LEATHER,
                16,
            )
        stamp(
            f,
            [d * 0.195, 1.374, 0.112],
            [0.055, 0, 0],
            [0, 0.049, -0.009],
            [0, 0, 0.009],
            "UpperChest",
            2,
        )


def crown(f):
    # Separate, unlockable silhouette at each temple.
    for d in (-1, 1):
        p = vec(d * 0.091, 1.609, -0.009)
        for i in range(5):
            a = -0.52 + i * 0.37
            tip = p + vec(
                d * (0.072 + 0.028 * sin(a)),
                0.124 * cos(a) * (1 - i * 0.058),
                -0.129 * sin(a),
            )
            if f.who == "rumi":
                tip += vec(d * 0.037, 0.014, 0.061)
            f.tube(
                [p, mix(p, tip, 0.62), tip],
                [0.007, 0.019, 0.001],
                f.color if i % 2 == 0 else f.trim,
                "Head",
                GOLD,
                5,
                flat=0.35,
            )
        f.orb(p, [0.016, 0.027, 0.027], f.color, "Head", GOLD, 11)
        f.orb(p + [d * 0.01, 0, 0], 0.017, f.trim, "Head", GLOW, 10)


def footwear(f, d):
    # Split-sole slippers for Tara, and slim toe-capped boots for Veyra.
    side = "L" if d > 0 else "R"
    foot = side + "Foot"
    x = f.p[foot][0]
    boot = f.who == "veyra"

    def bone(p):
        if p[2] > 0.046:
            return split(smooth(0.057, 0.137, p[2]), foot, side + "ToeBase")
        return split(smooth(0.093, 0.189, p[1]), foot, side + "LowerLeg")

    def shoe(rows, col, mat):
        f.lathe([(h, w, l, x, z) for h, w, l, z in rows], col, bone, mat, 24)

    shoe(
        [
            (0.004, 0.003, 0.004, 0.053),
            (0.005, 0.052, 0.127, 0.046),
            (0.013, 0.054, 0.129, 0.046),
            (0.029, 0.053, 0.131, 0.046),
        ],
        f.dark if boot else "472023",
        LEATHER,
    )
    if boot:
        shoe([(0.019, 0.056, 0.13, 0.046), (0.029, 0.056, 0.132, 0.046)], f.color, GOLD)
    shoe(
        [
            (0.021, 0.055, 0.131, 0.046),
            (0.042, 0.056, 0.128, 0.044),
            (0.061, 0.055, 0.119, 0.035),
            (0.071, 0.052, 0.092, 0.011),
            (0.095, 0.05, 0.073, -0.013),
            (0.132, 0.051, 0.066, -0.025),
            (0.19, 0.053, 0.064, -0.03),
        ],
        f.dark if boot else f.accent,
        LEATHER,
    )
    if boot:
        for s in (-1, 1):
            f.tube(
                [
                    [x + 0.011 * s, 0.036, 0.166],
                    [x + 0.033 * s, 0.055, 0.129],
                    [x + 0.044 * s, 0.081, 0.053],
                    [x + 0.031 * s, 0.17, 0.024],
                ],
                [0.005, 0.012, 0.009, 0.004],
                f.trim,
                bone,
                GOLD,
                6,
                samples=13,
            )
        gem(f, [x, 0.075, 0.086], [0.031, 0.03, 0.009], bone)
    else:
        for i in range(5):
            s = (-1) ** i
            f.tube(
                [
                    [x - 0.05, 0.048, 0.055 - 0.032 * s - i * 0.012],
                    [x, 0.067 + 0.008 * i, 0.083 - 0.015 * i],
                    [x + 0.05, 0.049, 0.068 + 0.03 * s - i * 0.012],
                ],
                0.011,
                f.color if i % 2 else f.dark,
                bone,
                SILK,
                6,
                samples=8,
            )
        for j in range(12):
            ang = j * pi / 6
            f.orb(
                [x + 0.053 * sin(ang), 0.143, -0.025 + 0.064 * cos(ang)],
                0.009,
                f.color,
                bone,
                GOLD,
                8,
            )
