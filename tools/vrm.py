import struct, json, io
from fractions import Fraction

import av
import numpy as np


class Vrm:
    def __init__(self, file):
        with open(file, "rb") as f:
            n = struct.unpack("<5I", f.read(20))
            self.j = j = json.loads(f.read(n[3]))
            self.data = f.read()[8:]
        self.nodes = j["nodes"]
        self.parents = {
            ch: i for i, n in enumerate(self.nodes) for ch in n.get("children", [])
        }
        self.joints = np.array([self.loc(i) for i in range(len(self.nodes))])

    def loc(self, i):
        return np.array(self.nodes[i].get("translation", [0, 0, 0])) + (
            self.loc(self.parents[i]) if i in self.parents else 0
        )

    def span(self, i):
        v = self.j["bufferViews"][i]
        st = v.get("byteOffset", 0)
        return self.data[st : st + v["byteLength"]]

    def thumbnail(self, index, path):
        data = self.span(self.j["images"][index]["bufferView"])
        with av.open(io.BytesIO(data)) as src:
            frame = next(src.decode(video=0))
        encoder = av.CodecContext.create("png", "w")
        encoder.width = encoder.height = 315
        encoder.pix_fmt = "rgba"
        encoder.time_base = Fraction(1, 1)
        image = frame.reformat(width=315, height=315, format="rgba")
        with open(path, "wb") as out:
            for packet in encoder.encode(image) + encoder.encode(None):
                out.write(bytes(packet))

    def read(self, i):
        a = self.j["accessors"][i]
        return np.frombuffer(
            self.span(a["bufferView"]),
            {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]],
        ).reshape(a["count"], -1)

    def mesh(self, i):
        s = next(n["skin"] for n in self.nodes if n.get("mesh") == i)
        j = self.j
        bones = np.array(j["skins"][s]["joints"])
        prim = j["meshes"][i]["primitives"]
        a = prim[0]["attributes"]
        xyz, nrm, uv, joint, weight = [
            self.read(a[k]).copy()
            for k in ("POSITION", "NORMAL", "TEXCOORD_0", "JOINTS_0", "WEIGHTS_0")
        ]
        return (
            xyz,
            nrm,
            uv,
            bones[joint],
            weight,
            [(p["material"], self.read(p["indices"]).reshape(-1, 3)) for p in prim],
        )


if __name__ == "__main__":
    v = Vrm(".studio/hair-sample-female.vrm")
    v.thumbnail(24, ".temp/thumb.png")
    for i in range(2):
        xyz, n, uv, j, w, groups = v.mesh(i)
        for mat, g in groups:
            pts = xyz[g.ravel()]
            print(mat, pts.min(axis=0).round(3), pts.max(axis=0).round(3))
    for i, p in enumerate(v.joints):
        if (
            "Bip" in v.nodes[i]["name"]
            and ("L_" not in v.nodes[i]["name"] or i >= 100)
            and not any(
                x in v.nodes[i]["name"]
                for x in ["Index", "Little", "Middle", "Ring", "Thumb"]
            )
        ):
            print(i, v.nodes[i]["name"], p.round(4))
    print(v.j["meshes"][0].keys())
    print(v.j["extensions"]["VRM"]["blendShapeMaster"]["blendShapeGroups"][:3])
