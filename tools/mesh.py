"""Small skin authoring toolkit. All coordinates are in metres, Y up, +Z forward."""

from math import sin, cos, pi, sqrt
import numpy as np
from scipy.interpolate import CubicSpline
import struct, json
from pathlib import Path


def vec(*v):
    return np.array(v, float)


def unit(a):
    a = np.array(a)
    return a / np.maximum(1e-12, np.linalg.norm(a, axis=-1, keepdims=True))


def mix(a, b, t):
    return np.array(a) * (1 - t) + np.array(b) * t


def sat(v):
    return np.clip(v, 0.0, 1.0)


def smooth(a, b, v):
    t = sat((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def rgb(c):
    if isinstance(c, str):
        return np.frombuffer(bytes.fromhex(c), dtype=np.uint8).astype(float) / 255
    return np.asarray(c)


def split(t, a, b):
    return {a: 1 - t, b: t}


def merge(norm):
    return {k: t for k, t in norm.items() if t > 0}


def normals(p, f, flip=1):
    tri = p[f]
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]) * flip
    out = np.zeros_like(p)
    for i in range(3):
        np.add.at(out, f[:, i], n)
    d = np.linalg.norm(out, axis=-1)
    out[d < 1e-12] = [0, 1, 0]
    return unit(out)


def ringfaces(h, w, closed=True):
    i, j = np.meshgrid(np.arange(h - 1), np.arange(w - int(not closed)), indexing="ij")
    a = (i * w + j).ravel()
    b = (i * w + (j + 1) % w).ravel()
    return np.stack((a, b, a + w, b, b + w, a + w), axis=-1).reshape(-1, 3)


# Five atlas islands, with guard bands for bilinear and mip filtering.
tiles = {
    0: (0, 0, 1024, 1024),
    1: (1024, 0, 1024, 1024),
    2: (1024, 1024, 1024, 1024),
    3: (0, 1024, 1024, 512),
    4: (704, 1536, 256, 512),
}


def tile(k, uv):
    x, y, w, h = tiles[k]
    return (np.array([x, y]) + 4 + sat(uv) * np.array([w - 8, h - 8])) / 2048


class Couturier:
    def __init__(self, who):
        self.who = who
        self.names = []
        self.parents = []
        self.p = {}
        self.parts = {}

    def bone(self, name, pt, parent=None):
        self.names.append(name)
        self.parents.append(parent)
        self.p[name] = np.array(pt, dtype=float)

    def push(
        self,
        pos,
        faces,
        col,
        joints,
        surf=0,
        n=None,
        uv=None,
        tex=None,
        group="Weave",
        invert=False,
    ):
        p = np.asarray(pos, dtype=float).reshape(-1, 3)
        f = np.array(faces, dtype=np.int32).reshape(-1, 3)
        if invert:
            f = f[:, ::-1]
        if not len(f):
            return
        if n is None:
            n = normals(p, f)
        if uv is None or tex is None:
            uv = np.broadcast_to([0.24, 0.86], (len(p), 2))
        else:
            uv = np.array(uv).reshape(-1, 2)
        if tex is not None:
            uv = tile(tex, uv)
        c = rgb(col)
        if c.ndim == 1:
            c = np.tile(c, (len(p), 1))
        c = c.reshape(-1, 3)
        if isinstance(joints, tuple):
            ji, we = joints
        else:
            if callable(joints):
                joints = [joints(v) for v in p]
            else:
                joints = [joints] * len(p)
            ji = np.zeros((len(p), 4), np.uint8)
            we = np.zeros_like(ji, dtype=float)
            for i, js in enumerate(joints):
                for l, (name, v) in enumerate(
                    ({js: 1} if isinstance(js, str) else js).items()
                ):
                    ji[i, l] = self.names.index(name)
                    we[i, l] = v
        v = dict(
            POSITION=p,
            NORMAL=unit(np.array(n).reshape(-1, 3)),
            COLOR_0=np.power(sat(c), 2.2),
            TEXCOORD_0=uv,
            JOINTS_0=ji,
            WEIGHTS_0=we,
            _FINISH=np.broadcast_to(np.array(surf).reshape(-1, 1), (len(p), 1)),
        )
        self.parts.setdefault(group, []).append((v, f))

    def lathe(
        self,
        sections,
        color,
        joint,
        kind=0,
        count=24,
        angle=None,
        flip=False,
        project=None,
        **kw,
    ):
        # Rows bottom to top (height, x radius, depth, centre x, centre z)
        a = np.linspace(*(angle or (0, 2 * pi)), count, endpoint=angle is not None)
        points = []
        cs = []
        uv = []
        for i, row in enumerate(sections):
            h, rx, rz, x, z = (list(row) + [0, 0])[:5]
            for j, t in enumerate(a):
                points.append([x + sin(t) * rx, h, z + cos(t) * rz])
                cs.append(rgb(color(i, j, t) if callable(color) else color))
                uv.append(
                    project(i, j, t)
                    if project
                    else (j / (count - 1), 1 - i / (len(sections) - 1))
                )
        self.push(
            points,
            ringfaces(len(sections), count, angle is None),
            cs,
            joint,
            kind,
            uv=uv,
            invert=flip,
            **kw,
        )

    def tube(
        self, pts, r, c, joint, kind=0, num=9, up=(0, 1, 0), flat=1, samples=None, **kw
    ):
        pts = np.array(pts, dtype=float)
        r = np.broadcast_to(np.array(r, dtype=float), (len(pts),))
        if samples:
            xx = np.linspace(0, len(pts) - 1, samples)
            pts = CubicSpline(np.arange(len(pts)), pts)(xx)
            r = np.interp(xx, np.arange(len(r)), r)
        tan = unit(np.gradient(pts, axis=0))
        side = []
        p = np.asarray(up)
        for d in tan:
            a = p - d * np.dot(d, p)
            if np.linalg.norm(a) < 0.01:
                a = np.cross(d, vec(0, 0, 1) if abs(d[2]) < 0.9 else vec(1, 0, 0))
            p = a / np.linalg.norm(a)
            side.append(p)
        side = np.array(side)
        cr = np.cross(tan, side)
        angles = np.arange(num) * 2 * pi / num
        dr = (
            np.cos(angles)[None, :, None] * side[:, None, :]
            + np.sin(angles)[None, :, None] * cr[:, None, :] * flat
        )
        shape = pts[:, None, :] + dr * r[:, None, None]
        if callable(c):
            c = np.array(
                [
                    [rgb(c(i, j, ang)) for j, ang in enumerate(angles)]
                    for i in range(len(pts))
                ]
            )
        self.push(shape, ringfaces(len(pts), num), c, joint, kind, **kw)

    def orb(self, xyz, r, c, joint, kind=0, ct=12):
        x, y, z = xyz
        a, b, d = r if isinstance(r, (tuple, list, np.ndarray)) else (r, r, r)
        self.lathe(
            [
                (y + b * sin(t), a * cos(t), d * cos(t), x, z)
                for t in np.linspace(-1.57, 1.57, max(6, ct // 2 + 1))
            ],
            c,
            joint,
            kind,
            count=ct,
        )

    def box(self, pos, dims, c, joint, kind=0, tilt=None):
        from scipy.spatial.transform import Rotation

        p = []
        f = []
        uv = []
        for i in range(3):
            for s in [-1, 1]:
                n = len(p)
                for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1)]:
                    p.append(np.roll(vec(s, s * a, b), i) * dims * 0.5)
                    uv.append([(a + 1) / 2, (1 - b) / 2])
                f.extend([[n, n + 1, n + 2], [n, n + 2, n + 3]])
        p = np.array(p)
        if tilt is not None:
            p = Rotation.from_euler("xyz", tilt).apply(p)
        self.push(p + pos, f, c, joint, kind, uv=uv)

    def export(self, path, atlas):
        from bounce import shade

        # Optional clothing must never paint a shadow on the base costume.
        if hasattr(self, "outfit"):
            parts = self.parts["Weave"]
            bounds = np.cumsum([len(v["POSITION"]) for v, _ in parts])
            start = 0
            for stop in [self.outfit["base"], self.outfit["coat"], bounds[-1]]:
                end = int(np.searchsorted(bounds, stop)) + 1
                shade({"Weave": parts[start:end]}, self.k)
                start = end
        else:
            shade(self.parts, self.k)
        doc = {
            "asset": {"version": "2.0", "generator": "Vesper studio"},
            "buffers": [],
            "bufferViews": [],
            "accessors": [],
            "nodes": [],
            "meshes": [],
            "skins": [],
            "scenes": [{"nodes": [0]}],
            "scene": 0,
            "images": [],
            "textures": [{"source": 0}],
            "extensionsUsed": ["KHR_materials_unlit"],
            "materials": [
                {
                    "name": "Ink",
                    "extensions": {"KHR_materials_unlit": {}},
                    "pbrMetallicRoughness": {
                        "metallicFactor": 0.08,
                        "roughnessFactor": 0.64,
                        "baseColorTexture": {"index": 0},
                    },
                    "doubleSided": True,
                    "alphaMode": "OPAQUE",
                }
            ],
        }
        blob = bytearray()

        def view(data):
            while len(blob) % 4:
                blob.extend(b"\0")
            doc["bufferViews"].append(
                dict(buffer=0, byteLength=len(data), byteOffset=len(blob))
            )
            blob.extend(data)
            return len(doc["bufferViews"]) - 1

        def write(arr, dt="<f4", bounds=False, normalized=False):
            data = np.ascontiguousarray(arr, dtype=dt)
            a = dict(
                bufferView=view(data.tobytes()),
                componentType={"<f4": 5126, "<u2": 5123, "u1": 5121}[dt],
                count=len(data),
                type={1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4", 16: "MAT4"}[
                    data.shape[-1]
                ],
            )
            if normalized:
                a["normalized"] = True
            if bounds:
                a.update(min=data.min(0).tolist(), max=data.max(0).tolist())
            if data.shape[-1] != 16:
                doc["bufferViews"][a["bufferView"]]["target"] = (
                    34963 if data.shape[-1] == 1 else 34962
                )
            doc["accessors"].append(a)
            return len(doc["accessors"]) - 1

        inv = []
        for k, (name, parent) in enumerate(zip(self.names, self.parents)):
            pt = self.p[name]
            local = pt.copy()
            if parent:
                local -= self.p[parent]
                doc["nodes"][self.names.index(parent)].setdefault(
                    "children", []
                ).append(k)
            doc["nodes"].append(dict(name=name, translation=local.tolist()))
            m = np.eye(4)
            m[3, :3] = -pt
            inv.append(m.flatten())
        doc["skins"].append(
            dict(
                inverseBindMatrices=write(np.array(inv)),
                joints=list(range(len(self.names))),
                skeleton=0,
            )
        )
        for group, parts in self.parts.items():
            offset = 0
            allf = []
            for vs, f in parts:
                allf.append(f + offset)
                offset += len(vs["POSITION"])
            assert offset < 65535, (group, offset)
            # Exact unit sums are required for glTF skinning. Give the
            # rounding remainder to the strongest influence on each vertex.
            weights = np.concatenate([v["WEIGHTS_0"] for v, f in parts])
            weights = np.rint(65535 * weights / weights.sum(1, keepdims=True)).astype(
                "int64"
            )
            weights[np.arange(offset), weights.argmax(axis=1)] += 65535 - weights.sum(
                axis=1
            )
            attr = {}
            for key in parts[0][0]:
                data = np.concatenate([v[key] for v, f in parts])
                assert len(data) == offset and np.isfinite(data).all(), key
                if key == "JOINTS_0":
                    data[weights == 0] = 0
                    attr[key] = write(data, "u1")
                elif key == "WEIGHTS_0":
                    attr[key] = write(weights, "<u2", normalized=True)
                elif key in ("COLOR_0", "TEXCOORD_0"):
                    # Keep glTF's linear color convention, including the deep inks.
                    if key == "COLOR_0":
                        data = np.column_stack([data, np.ones(len(data))])
                    assert np.min(data) >= 0 and np.max(data) <= 1
                    attr[key] = write(np.rint(data * 65535), "<u2", normalized=True)
                elif key == "NORMAL":
                    # Only the offline simplifier uses these. Unlit materials
                    # require no normal stream in the download or vertex shader.
                    assert np.all(np.linalg.norm(data, axis=-1) > 0.999)
                    data.astype("<f4").tofile(f".temp/{self.who}-{group}.normals")
                elif key != "_FINISH":
                    attr[key] = write(data, bounds=key == "POSITION")
            faces = np.concatenate(allf)
            print(group, offset, len(faces), "triangles")
            prim = dict(
                material=0, attributes=attr, indices=write(faces.reshape(-1, 1), "<u2")
            )
            mesh = dict(name=group, primitives=[prim])
            if hasattr(self, "outfit"):
                mesh["extras"] = {"outfit": self.outfit}
            doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
            doc["nodes"].append(dict(name=group, skin=0, mesh=len(doc["meshes"])))
            doc["meshes"].append(mesh)
        doc["images"].append(
            dict(mimeType="image/jpeg", bufferView=view(Path(atlas).read_bytes()))
        )
        while len(blob) % 4:
            blob.extend(b"\0")
        doc["buffers"] = [dict(byteLength=len(blob))]
        desc = json.dumps(doc, separators=(",", ":")).encode()
        desc += b" " * ((-len(desc)) % 4)
        with open(path, "wb") as f:
            f.write(
                struct.pack(
                    "<4sIII4s",
                    b"glTF",
                    2,
                    28 + len(blob) + len(desc),
                    len(desc),
                    b"JSON",
                )
            )
            f.write(desc)
            f.write(struct.pack("<I4s", len(blob), b"BIN\0"))
            f.write(blob)
