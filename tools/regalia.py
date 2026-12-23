"""Optional cut garments and ornaments. Their vertices share the base rig."""

from math import cos, pi, sin

import numpy as np
import challengers
from mesh import rgb, ringfaces, smooth, split

METAL, LEATHER, KNIT = 2, 10, 11


def equip(f):
    parts = f.parts["Weave"]

    def count():
        return sum(len(v["POSITION"]) for v, _ in parts)

    # Ranges let the loader select a cut before a bout. No secondary
    # materials, shaders, per-frame culling or additional skeletons.
    f.outfit = {"base": count()}
    (challengers.mantle if f.cast else coat)(f)
    f.outfit["coat"] = count()
    (challengers.crown if f.cast else ornament)(f)
    ranges = []
    start = 0
    for values, _ in parts:
        end = start + len(values["POSITION"])
        if values["_FINISH"][0, 0] not in (1, 3, 4, 5, 6, 8, 9):
            if ranges and ranges[-1][1] == start:
                ranges[-1][1] = end
            else:
                ranges.append([start, end])
        start = end
    f.outfit["color"] = ranges


def coat(f):
    # Standing collar with a contrasting lining, double capelet and a
    # gradient split train. Each point below the belt follows the hip springs.
    ink, trim = ("26162d", "ffb246") if f.k else ("182050", "caeeff")
    main = "c21132" if f.k else "1553ca"
    bright = "fa3e27" if f.k else "42e8ff"
    bone = "UpperChest"
    f.lathe(
        [
            (1.352, 0.133, 0.133, 0, 0),
            (1.405, 0.106, 0.108, 0, -0.004),
            (1.468, 0.113, 0.122, 0, -0.006),
            (1.481, 0.127, 0.135, 0, -0.009),
        ],
        ink,
        bone,
        LEATHER,
        38,
        (0.53, 2 * pi - 0.53),
    )
    for h, r in [(1.479, 0.127), (1.464, 0.116)]:
        f.tube(
            [
                (sin(t) * r, h - 0.011 * cos(t), cos(t) * (r + 0.009) - 0.008)
                for t in np.linspace(0.53, 2 * pi - 0.53, 30)
            ],
            0.0052 if h > 1.47 else 0.002,
            trim,
            bone,
            METAL,
            5,
        )
    for d in (-1, 1):
        side = "L" if d > 0 else "R"
        # Sculpted shoulder bands, cut away under the arm.
        for layer in range(2):
            strip = []
            colors = []
            for u in np.linspace(0, 1, 8):
                for a in np.linspace(-1.34, 1.90, 15):
                    h = (
                        1.413
                        + 0.019 * layer
                        - u * (0.114 - 0.029 * layer)
                        - 0.044 * (sin(a) ** 2)
                    )
                    rad = 0.139 + 0.108 * u + 0.009 * layer
                    strip.append(
                        [
                            d * (rad * cos(a) + 0.019),
                            h,
                            (0.134 + 0.041 * u) * sin(a) - 0.002,
                        ]
                    )
                    colors.append(
                        rgb((main if layer else ink) if u < 1 else trim)
                        * (0.9 + 0.1 * cos(a * 5))
                    )
            f.push(strip, ringfaces(8, 15, False), colors, bone, LEATHER, invert=d < 0)
            f.tube(strip[-15:], 0.0045, trim if layer else bright, bone, METAL, 5)
        f.orb([d * 0.133, 1.307, 0.133], [0.026, 0.027, 0.017], ink, bone, METAL, 10)
        f.orb([d * 0.133, 1.308, 0.144], [0.016, 0.019, 0.011], trim, bone, METAL, 9)

        def tailor(p, side=side):
            if p[1] > 0.86:
                return split(smooth(0.86, 1.02, p[1]), side + "Tassel", "Hips")
            return split(smooth(0.61, 0.86, p[1]), side + "Tip", side + "Tassel")

        # Kaia gets long racing tails. Elara wears a shorter flared mantle
        # over the narrower ribbons of her original competition costume.
        length = 0.488 if f.k else 0.32
        pts = []
        colors = []
        for i, t in enumerate(np.linspace(0, 1, 18)):
            for j, x in enumerate(np.linspace(0, 1, 13)):
                a = 1.26 + x * 1.55 + t * (0.26 if f.k else 0.05)
                y = 1.009 - length * t + 0.147 * t * t * abs(x - 0.58)
                pts.append(
                    [
                        d * ((0.181 + 0.122 * t) * sin(a) + 0.031 * t * t),
                        y,
                        (0.146 + 0.068 * t) * cos(a)
                        - 0.23 * t * t
                        + 0.012 * sin(5 * pi * x) * t,
                    ]
                )
                dye = (
                    trim
                    if i == 17 or j in (0, 12)
                    else bright
                    if i == 15 or j in (2, 10)
                    else (ink if j in (1, 11) or i == 16 else main)
                )
                colors.append(
                    rgb(dye) * (0.91 + 0.09 * cos(x * 5 * pi)) * (1 - 0.18 * t)
                )
        f.push(pts, ringfaces(18, 13, False), colors, tailor, KNIT, invert=d > 0)
        f.tube(pts[::13], 0.0043, trim, tailor, METAL, 5, up=(1, 0, 0))


def ornament(f):
    # Kaia wears broadcast headphones with two raised fins. Elara wears a
    # hair comb in three swept layers with a suspended crystal on each side.
    bone = "Head"
    ink = "15142e"
    for d in [-1, 1]:
        if f.k:
            for x, r, c in [
                (0.099, 0.056, ink),
                (0.114, 0.049, "ef1435"),
                (0.12, 0.041, ink),
                (0.127, 0.026, "ffb337"),
                (0.132, 0.017, ink),
            ]:
                f.orb([d * x, 1.578, -0.021], [0.012, r, r], c, bone, METAL, 14)
            f.tube(
                [
                    (d * 0.087, 1.637, -0.029),
                    (d * 0.109, 1.715, -0.036),
                    (d * 0.037, 1.683, -0.03),
                ],
                [0.013, 0.009, 0.014],
                ink,
                bone,
                LEATHER,
                8,
            )
            f.tube(
                [
                    (d * 0.096, 1.651, -0.015),
                    (d * 0.108, 1.711, -0.023),
                    (d * 0.053, 1.681, -0.016),
                ],
                0.0049,
                "ffbb54",
                bone,
                METAL,
                6,
            )
            f.tube(
                [
                    (d * 0.112, 1.602, -0.02),
                    (d * 0.098, 1.658, -0.029),
                    (d * 0.063, 1.691, -0.028),
                    (0, 1.708, -0.023),
                ],
                0.014,
                "241d31",
                bone,
                LEATHER,
                8,
                samples=10,
            )
        else:
            for j in range(3):
                a = 0.045 * j
                f.tube(
                    [
                        (d * 0.086, 1.589, 0.016),
                        (d * 0.122, 1.632 - 0.41 * a, -0.006 - a),
                        (d * (0.154 - 0.019 * j), 1.714 - 1.08 * a, -0.059 - a),
                    ],
                    [0.012, 0.02, 0.001],
                    "c0eaff" if j != 1 else "2546ae",
                    bone,
                    METAL,
                    6,
                    flat=0.31,
                )
                f.tube(
                    [
                        (d * 0.103, 1.599, 0.013),
                        (d * 0.12, 1.64 - 0.41 * a, 0.004 - a),
                        (d * (0.154 - 0.019 * j), 1.714 - 1.08 * a, -0.055 - a),
                    ],
                    [0.003, 0.003, 0.001],
                    "fff6b6",
                    bone,
                    METAL,
                    5,
                )
            f.orb([d * 0.1, 1.596, 0.025], 0.024, "21214f", bone, METAL)
            f.orb([d * 0.106, 1.604, 0.033], 0.018, "6cffff", bone, METAL)
            f.tube(
                [(d * 0.113, 1.599, 0.016), (d * 0.116, 1.523, 0.016)],
                0.002,
                "fff2b1",
                bone,
                METAL,
                5,
            )
            f.tube(
                [
                    (d * 0.116, 1.529, 0.016),
                    (d * 0.116, 1.509, 0.016),
                    (d * 0.116, 1.489, 0.016),
                ],
                [0.001, 0.013, 0.001],
                "4af9ff",
                bone,
                METAL,
                5,
            )
