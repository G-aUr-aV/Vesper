"""Short range, rest-pose contact shading. No lighting pass or shadow map at runtime."""

import numpy as np
from scipy.spatial import cKDTree


def shade(groups, warm):
    parts = [p for group in groups.values() for p in group]
    values = [v for v, _ in parts]
    starts = np.cumsum([0] + [len(v["POSITION"]) for v in values])
    points = np.concatenate([v["POSITION"] for v in values]).astype(np.float32)
    normals = np.concatenate([v["NORMAL"] for v in values]).astype(np.float32)
    faces = np.concatenate([f + i for (_, f), i in zip(parts, starts)])
    a, b, c = np.moveaxis(points[faces], 1, 0)
    cross = np.cross(b - a, c - a)
    area = 0.5 * np.linalg.norm(cross, axis=1)
    sites = (a + b + c) / 3
    tree = cKDTree(sites)
    total = []
    # Estimate how much of the outward hemisphere is covered by nearby cloth,
    # rivets, folds and hair. Cap each contribution over thin overlapping layers.
    for start in range(0, len(points), 2048):
        p = points[start : start + 2048, None, :]
        n = normals[start : start + 2048, None, :]
        _, i = tree.query(p[:, 0], k=92)
        delta = sites[i] - p
        d2 = np.sum(delta**2, axis=-1)
        weight = np.clip(
            (delta * n).sum(axis=-1) / (np.sqrt(d2) + 0.0002) - 0.045, 0, 1
        )
        angle = area[i] / (np.pi * d2 + area[i] + 1e-10)
        attenuation = np.clip(1 - d2 / 0.003, 0, 1) ** 2
        total.append(np.minimum(0.38, weight * angle * attenuation).sum(axis=-1))
    occlusion = np.concatenate(total)
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    u, v = edges.T
    counts = np.bincount(u, minlength=len(points))
    avg = np.bincount(u, occlusion[v], minlength=len(points)) / np.maximum(counts, 1)
    occlusion = 0.48 * occlusion + 0.52 * avg
    for attr, start, end in zip(values, starts, starts[1:]):
        f = attr["_FINISH"].ravel()
        # This is a one-time coloring operation in the studio. Banding and seam
        # colors travel with the costume, like ink on a hand-drawn animation cel.
        c = attr["COLOR_0"] ** (1 / 2.2)
        n = normals[start:end]
        up = n[:, 1]
        side = n[:, 0]
        front = n[:, 2]
        oc = np.clip(occlusion[start:end], 0, 2)
        ink = (1 - np.exp(-1.5 * oc))[:, None]
        fold = np.clip(0.57 * up + 0.23 * front - 0.31 * side, -1, 1)
        band = np.clip((fold + 0.08) * 8 + 0.5, 0, 1)[:, None]
        print_color = c * (np.array([0.65, 0.62, 0.81]) + band * [0.43, 0.41, 0.22])
        print_color *= 1 - ink * [0.44, 0.49, 0.38]
        print_color += np.maximum(0, up - 0.53)[:, None] * [0.14, 0.12, 0.14]
        if f[0] == 4:  # face plate, no cast lighting
            print_color = c
        elif f[0] == 1:  # bare skin
            print_color = c * ([0.93, 0.74, 0.76] + band * [0.09, 0.27, 0.25])
            print_color *= 1 - ink * [0.104, 0.236, 0.16]
        elif f[0] == 2:  # painted gilt and enamel
            spec = ((abs(up + 0.17) < 0.1) | (up > 0.4))[:, None]
            print_color = c * ([0.81, 0.67, 0.66] + band * [0.26, 0.37, 0.32])
            print_color += spec * ([0.23, 0.33, 0.29] if warm else [0.25, 0.32, 0.32])
            print_color *= 1 - ink * [0.2, 0.25, 0.21]
        elif f[0] == 8:  # inked hair panels
            print_color = c * (1 - ink * [0.10, 0.12, 0.08])
        elif f[0] == 9:  # painted hair
            print_color = c * ([0.69, 0.63, 0.78] + band * [0.39, 0.39, 0.25])
            print_color *= 1 - ink * [0.22, 0.27, 0.24]
            print_color += np.maximum(0, up - 0.24)[:, None] * (
                [0.16, 0.036, 0.044] if warm else [0.08, 0.08, 0.12]
            )
        elif f[0] == 7:  # luminous details
            print_color = c * 1.23 + 0.09
        else:
            print_color += [0.012, 0.01, 0.038]
        attr["COLOR_0"] = np.clip(print_color, 0, 1) ** 2.2
