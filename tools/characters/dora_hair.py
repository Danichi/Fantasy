"""Fit and recolor Elvaerwyn's CC0 unkempt braid; add a modeled wheat pin."""

import math, random
import numpy as np
from mathutils import Vector
from math import sin, cos, pi, exp


def guide(points, count=64):
    p = [Vector(x) for x in points]
    out = []
    for q in np.linspace(0, len(p) - 1, count):
        i = min(len(p) - 2, int(q))
        t = q - i
        a = p[max(0, i - 1)]
        b = p[i]
        c = p[i + 1]
        d = p[min(len(p) - 1, i + 2)]
        out.append(
            (
                2 * b
                + (-a + c) * t
                + (2 * a - 5 * b + 4 * c - d) * t * t
                + (-a + 3 * b - 3 * c + d) * t * t * t
            )
            * 0.5
        )
    return out


def build_hair(c):
    """Fit Elvaerwyn's CC0 unkempt braid to the authored face and shoulder."""
    import bpy
    from PIL import Image

    folder = c.SRC / "hair"
    source = []
    uvs = []
    faces = []
    texfaces = []
    for line in (folder / "unkempt_mhbraidfr.obj").read_text().splitlines():
        s = line.split()
        if not s:
            continue
        if s[0] == "v":
            source.append(list(map(float, s[1:4])))
        elif s[0] == "vt":
            uvs.append(tuple(map(float, s[1:3])))
        elif s[0] == "f":
            faces.append([int(t.split("/")[0]) - 1 for t in s[1:]])
            texfaces.append([int(t.split("/")[1]) - 1 for t in s[1:]])
    scales = np.ones(3)
    mapping = []
    reading = False
    for line in (folder / "elvs_unkempt_french_braid.mhclo").read_text().splitlines():
        s = line.split()
        if not s or s[0].startswith("#"):
            continue
        if s[0] in ["x_scale", "y_scale", "z_scale"]:
            axis = ["x_scale", "y_scale", "z_scale"].index(s[0])
            a, b = int(s[1]), int(s[2])
            scales[axis] = abs(c.original[a, axis] - c.original[b, axis]) / float(s[3])
        elif s[0] == "verts":
            reading = True
        elif reading:
            if s[0] == "delete_verts":
                break
            if len(s) == 9:
                refs = list(map(int, s[:3]))
                weights = np.array(list(map(float, s[3:6])))
                offset = np.array(list(map(float, s[6:9])))
                mapping.append((c.original[refs] * weights[:, None]).sum(0) + offset * scales)
            elif len(s) == 1 and s[0].isdigit():
                mapping.append(c.original[int(s[0])].copy())
            elif not s[0].lstrip("-").replace(".", "", 1).isdigit():
                break
    if len(mapping) != len(source):
        raise RuntimeError("Hair proxy vertex count mismatch")
    raw = np.array(mapping)
    vertices = np.stack(
        [raw[:, 0] * c.scale, -raw[:, 2] * c.scale, (raw[:, 1] + 8.1921) * c.scale], axis=1
    )
    # Preserve the plait's cross sections while draping its centreline around
    # the shoulder. Per-vertex body projection distorts the woven geometry.
    original = vertices.copy()
    levels = np.array([1.13, 1.20, 1.30, 1.40, 1.50, 1.55, 1.58])
    medians = []
    for z in levels:
        sample = original[
            (abs(original[:, 2] - z) < 0.027)
            & (original[:, 1] > 0.02)
            & (abs(original[:, 0]) < 0.10)
        ]
        medians.append(np.median(sample, axis=0) if len(sample) else np.array([0, 0.07, z]))
    medians = np.array(medians)
    knots = np.array([1.20, 1.30, 1.40, 1.45, 1.49, 1.52, 1.58])
    tx = np.array([-0.10, -0.11, -0.12, -0.12, -0.11, -0.06, 0])
    ty = np.array([-0.22, -0.215, -0.21, -0.13, -0.015, 0.07, 0.07])
    # Select the braid and rear gathering strands by connected component,
    # rather than applying different weights across one braid cross section.
    parent = list(range(len(original)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for face in faces:
        for i in face[1:]:
            parent[root(i)] = root(face[0])
    components = {}
    for i in range(len(original)):
        components.setdefault(root(i), []).append(i)
    selected = set()
    for ids in components.values():
        part = original[ids]
        braid = part[:, 2].max() < 1.525
        gather = (
            part[:, 2].min() < 1.55 and part[:, 2].max() > 1.65 and np.max(abs(part[:, 0])) < 0.075
        )
        if braid or gather:
            selected.update(ids)
    path = guide([(tx[i], ty[i], knots[i]) for i in range(len(knots))], 140)
    path = np.array([tuple(p) for p in path])
    path = path[np.argsort(path[:, 2])]

    def at(z):
        return Vector(
            (np.interp(z, path[:, 2], path[:, 0]), np.interp(z, path[:, 2], path[:, 1]), z)
        )

    for i, p0 in enumerate(original):
        p = p0.copy()
        z = p[2]
        weight = max(0, min(1, (1.58 - z) / 0.075)) if i in selected else 0
        weight = weight * weight * (3 - 2 * weight)
        if weight > 0:
            nz = 1.56 - (1.56 - z) * 0.83
            ox = np.interp(z, levels, medians[:, 0])
            oy = np.interp(z, levels, medians[:, 1])
            tangent = (at(nz + 0.002) - at(nz - 0.002)).normalized()
            rotation = Vector((0, 0, 1)).rotation_difference(tangent)
            offset = rotation @ Vector(((p[0] - ox) * 0.68, (p[1] - oy) * 0.68, 0))
            target = np.array(at(nz) + offset)
            p = p * (1 - weight) + target * weight
        front = max(0, min(1, (-p[1] - 0.060) / 0.080))
        gate = max(0, min(1, (p[2] - 1.545) / 0.035))
        fringe = front * gate * exp(-(((p[2] - 1.630) / 0.080) ** 2))
        p[2] += 0.050 * fringe
        p[0] += (1 if p[0] > 0 else -1) * 0.010 * fringe
        vertices[i] = p
    # Shift the supplied copper texture to the approved dark chestnut palette;
    # keep the authored fine strand detail rather than painting broad grooves.
    im = Image.open(folder / "braid01_diffuse_brightginger.png").convert("RGBA")
    rgba = np.array(im, dtype=np.float32)
    luma = (rgba[:, :, 0] * 0.2126 + rgba[:, :, 1] * 0.7152 + rgba[:, :, 2] * 0.0722) / 255
    value = 0.035 + 0.155 * luma**0.72
    linear = value[:, :, None] * np.array([1, 0.51, 0.27])
    srgb = np.where(
        linear <= 0.0031308, linear * 12.92, 1.055 * np.maximum(linear, 0) ** (1 / 2.4) - 0.055
    )
    rgba[:, :, :3] = np.clip(srgb * 255, 0, 255)
    path = c.TEX / "unkempt-braid-chestnut.png"
    Image.fromarray(np.uint8(np.clip(rgba, 0, 255))).save(path)
    mat = c.material("Chestnut unkempt braid • Elvaerwyn CC0", (0.1, 0.04, 0.015), 0.68)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Specular IOR Level"].default_value = 0.18
    image = nt.nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(str(path))
    nt.links.new(image.outputs["Color"], bsdf.inputs["Base Color"])
    obj = c.mesh(
        "Unkempt braid • fitted and draped over left shoulder",
        vertices.tolist(),
        faces,
        mat,
        [[uvs[i] for i in f] for f in texfaces],
    )
    c.sub(obj, 1)
    # Hairpin is fitted to the outer left temple of the new hairstyle.
    center = Vector((0, -0.055, 1.588))
    direction = Vector((-0.92, 0.12, 0.38)).normalized()
    hit = c.bvh.ray_cast(center, direction)
    pin = hit[0] + direction * 0.017 if hit[0] is not None else Vector((-0.1, 0.01, 1.63))
    for stem in range(2):
        x = pin.x - stem * 0.006
        y = pin.y
        z = pin.z - stem * 0.004
        c.tube(
            "Grain hairpin stem", [(x, y, z - 0.015), (x - 0.004, y, z + 0.016)], 0.0009, c.brass, 2
        )
        for k in range(4):
            for sign in [-1, 1]:
                o = c.ellipsoid(
                    "Grain hairpin kernel",
                    (x + sign * 0.003, y - 0.001, z - 0.008 + k * 0.006),
                    (0.0022, 0.0014, 0.0045),
                    c.brass,
                )
                o.rotation_euler.y = sign * 0.5
    print(
        "DORA_HAIR_PROXY",
        len(vertices),
        vertices.min(0).tolist(),
        vertices.max(0).tolist(),
        flush=True,
    )
