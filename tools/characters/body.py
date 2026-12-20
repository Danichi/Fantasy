"""Blender 4.3. Open Portrait III before running this study. Pass -- destination [height] [samples]."""

import bpy as B
import numpy as np
from mathutils import Vector as V, Matrix
from math import sin, cos, pi, exp, radians
from pathlib import Path
import sys

args = sys.argv[sys.argv.index("--") + 1 :]
dest = Path(args[0]).resolve()
dest.mkdir(exist_ok=True, parents=True)
root = Path(__file__).resolve().parents[2]
scene = B.context.scene
scene.render.resolution_y = int(args[1]) if len(args) > 1 else 1100
scene.render.resolution_x = int(0.65 * scene.render.resolution_y)
scene.cycles.samples = int(args[2]) if len(args) > 2 else 16
scene.render.image_settings.file_format = "PNG"
scene.render.use_persistent_data = True
portrait = []
for ob in list(scene.objects):
    if ob.name in ["Tunic", "Undershirt", "Mantle"]:
        B.data.objects.remove(ob, do_unlink=True)
    elif ob.type in ("CURVE", "MESH"):
        portrait.append(ob)
        ob.location += V((0, -136, 1725))


def add(name, data):
    ob = B.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    return ob


def mat(name, col, r=0.55, metal=0, grain=0):
    m = B.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    p = tree.nodes.get("Principled BSDF").inputs
    p["Base Color"].default_value = (*col, 1)
    p["Roughness"].default_value = r
    p["Metallic"].default_value = metal
    if grain:
        tex = tree.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = grain
        coord = tree.nodes.new("ShaderNodeTexCoord")
        tree.links.new(coord.outputs["Object"], tex.inputs[0])
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.32
        bump.inputs["Distance"].default_value = 0.85
        tree.links.new(tex.outputs[0], bump.inputs["Height"])
        tree.links.new(bump.outputs[0], p["Normal"])
    return m


wool = mat("Madder and woad | worsted", (0.022, 0.061, 0.093), 0.78, grain=0.44)
linen = mat("Flax", (0.52, 0.389, 0.241), 0.78, grain=0.6)
leather = mat("Waxed oxhide", (0.094, 0.036, 0.016), 0.47, grain=0.21)
edge = mat("Burnished welt", (0.155, 0.062, 0.021), 0.46, grain=0.43)
pants = mat("Walnut cloth", (0.068, 0.044, 0.034), 0.78, grain=0.48)
sole = mat("Sole", (0.024, 0.013, 0.008), 0.65, grain=0.28)
brass = mat("Aged brass", (0.48, 0.252, 0.064), 0.31, 0.79)
gold = mat("Flax thread", (0.5, 0.264, 0.059), 0.57)
skin = mat("Forearms", (0.418, 0.177, 0.092), 0.5, grain=1.8)
floorMat = mat("Studio slate", (0.063, 0.083, 0.096), 0.79)


# Store the millimetre-space bind coordinates so the weave follows the pose.
for m, source, repeat in [
    (wool, "poly_wool_herringbone", 340),
    (linen, "rough_linen", 380),
    (pants, "rough_linen", 430),
    (leather, "brown_leather", 440),
    (edge, "brown_leather", 280),
]:
    tree = m.node_tree
    p = tree.nodes.get("Principled BSDF").inputs
    attr = tree.nodes.new("ShaderNodeAttribute")
    attr.attribute_name = "Rest_mm"
    tree.links.new(attr.outputs["Vector"], tree.nodes.get("Noise Texture").inputs[0])
    size = tree.nodes.new("ShaderNodeVectorMath")
    size.operation = "SCALE"
    size.inputs["Scale"].default_value = 1 / repeat
    tree.links.new(attr.outputs["Vector"], size.inputs[0])
    weave = tree.nodes.new("ShaderNodeTexImage")
    weave.image = B.data.images.load(
        str(root / "public/assets/wayfarer" / (source + "-Diffuse.webp")),
        check_existing=True,
    )
    weave.image.pack()
    weave.projection = "BOX"
    weave.projection_blend = 0.35
    tree.links.new(size.outputs[0], weave.inputs[0])
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    color = p["Base Color"].default_value[:3]
    mean = np.empty(len(weave.image.pixels), dtype=np.float32)
    weave.image.pixels.foreach_get(mean)
    mid = float(np.mean(mean.reshape((-1, 4))[:, :3] @ [0.2126, 0.7152, 0.0722]))
    lo, hi = ramp.color_ramp.elements
    lo.position = mid * 0.53
    hi.position = min(1, mid * 1.47)
    lo.color = (*[0.48 * c for c in color], 1)
    hi.color = (*[1.52 * c for c in color], 1)
    tree.links.new(weave.outputs[0], ramp.inputs[0])
    tree.links.new(ramp.outputs[0], p["Base Color"])


def sat(x):
    return max(0, min(1, x))


def mix(a, b, t):
    t = sat(t)
    t = t * t * (3 - 2 * t)
    return {a: 1 - t, b: t}


def G(x, w):
    return exp(-((x / w) ** 2))


# Load only the unrigged reference cage and anatomical joint markers.
src = root / "assets-src/characters"
groups = {}
vs = []
grp = ""
for line in open(src / "dora/base.obj"):
    fields = line.split()
    if not fields:
        continue
    if fields[0] == "v":
        vs.append(list(map(float, fields[1:4])))
    if fields[0] == "g":
        grp = fields[1]
    if fields[0] == "f":
        groups.setdefault(grp, []).append(
            tuple(int(i.split("/")[0]) - 1 for i in fields[1:])
        )
v = np.array(vs)
for name, factor in [
    ("caucasian-male-young", 0.87),
    ("caucasian-male-old", 0.13),
    ("universal-male-young-maxmuscle-averageweight", 0.47),
]:
    a = np.loadtxt(src / "wayfarer" / (name + ".target"))
    v[a[:, 0].astype(int)] += factor * a[:, 1:]
body = v[np.unique(groups["body"])]
v[:, 1] -= body[:, 1].min()
v *= 1840 / np.ptp(body[:, 1])
for x in v:
    x[0] *= 1 + 0.053 * G(x[1] - 1440, 125) - 0.045 * G(x[1] - 1180, 90)
    x[2] *= 1 + 0.04 * G(x[1] - 1360, 110)
    x[1] += 0.016 * (x[1] - 950) * G(x[1] - 950, 410)
v[:, 2] *= -1
v = v[:, [0, 2, 1]]
J = {
    name[6:]: V(v[np.unique(ff)].mean(0))
    for name, ff in groups.items()
    if name.startswith("joint-")
}

rig = add("Wayfarer | body FK", B.data.armatures.new("Wayfarer body mechanics"))
B.context.view_layer.objects.active = rig
rig.select_set(True)
B.ops.object.mode_set(mode="EDIT")


def bone(name, start, end, parent=None):
    b = rig.data.edit_bones.new(name)
    b.head = start
    b.tail = end
    if parent:
        b.parent = rig.data.edit_bones[parent]
    b.align_roll(V((0, -1, 0)))


bone("Root", (0, 0, 0), (0, 0, 175))
bone("Pelvis", (0, 0, 985), (0, 0, 1100), "Root")
bone("Spine", (0, 0, 1100), (0, 0, 1290), "Pelvis")
bone("Chest", (0, 0, 1290), (0, 0, 1500), "Spine")
bone("Neck", (0, 0, 1500), (0, -25, 1600), "Chest")
bone("Head", (0, -25, 1600), (0, -34, 1820), "Neck")
arms = {}
for s in "lr":

    def j(k):
        return J[s + "-" + k]

    A, E, H = map(j, ["shoulder", "elbow", "hand"])
    arms[s] = (A, E, H)
    bone(s + "Clavicle", j("clavicle"), A, "Chest")
    bone(s + "Upper", A, E, s + "Clavicle")
    bone(s + "Forearm", E, H, s + "Upper")
    bone(s + "Hand", H, j("finger-3-1"), s + "Forearm")
    for i in range(1, 6):
        for n in range(1, 4):
            base = s + str(i)
            bone(
                base + str(n),
                j(f"finger-{i}-{n}"),
                j(f"finger-{i}-{n+1}"),
                s + "Hand" if n == 1 else base + str(n - 1),
            )
    bone(s + "Thigh", j("upper-leg"), j("knee"), "Pelvis")
    bone(s + "Shin", j("knee"), j("ankle"), s + "Thigh")
    bone(s + "Foot", j("ankle"), j("foot-1"), s + "Shin")
    bone(s + "Toe", j("foot-1"), j("foot-2"), s + "Foot")
B.ops.object.mode_set(mode="OBJECT")
rig.data.display_type = "OCTAHEDRAL"
for ob in portrait:
    world = ob.matrix_world.copy()
    ob.parent = rig
    ob.parent_type = "BONE"
    ob.parent_bone = "Head"
    ob.matrix_world = world


def trunk(z):
    if z < 1180:
        return mix("Pelvis", "Spine", (z - 1010) / 170)
    if z < 1440:
        return mix("Spine", "Chest", (z - 1180) / 220)
    return mix("Chest", "Neck", (z - 1495) / 80)


def leg(s, z):
    if z < 145:
        return mix(s + "Foot", s + "Shin", (z - 50) / 90)
    if z < 800:
        return mix(s + "Shin", s + "Thigh", (z - 470) / 135)
    return mix(s + "Thigh", "Pelvis", (z - 865) / 164)


def arm(s, point):
    A, E, H = arms[s]
    upper = (E - A).normalized()
    fore = (H - E).normalized()
    along = (point - A).dot(upper)
    if along < 70:
        return mix(s + "Clavicle", s + "Upper", (along + 30) / 100)
    t = (point - E).dot((upper + fore).normalized())
    if t < 65:
        return mix(s + "Upper", s + "Forearm", (t + 65) / 130)
    if (point - H).dot(fore) < 36:
        return mix(s + "Forearm", s + "Hand", ((point - H).dot(fore) + 30) / 65)
    best = 1e5
    w = {s + "Hand": 1}
    for i in range(1, 6):
        for n in range(1, 4):
            k = s + str(i)
            b = rig.data.bones[k + str(n)]
            axis = b.tail_local - b.head_local
            u = (point - b.head_local).dot(axis) / axis.length_squared
            dist = (point - b.head_local - axis * sat(u)).length
            if dist < best:
                best = dist
                if u > 0.5 and n < 3:
                    w = mix(k + str(n), k + str(n + 1), (u - 0.66) / 0.68)
                else:
                    w = mix(
                        s + "Hand" if n == 1 else k + str(n - 1),
                        k + str(n),
                        (u + 0.34) / 0.68,
                    )
    return w


def weights(p):
    x, y, z = p
    s = "l" if x > 0 else "r"
    if abs(x) > 186 and z > 948:
        if abs(x) > 238:
            return arm(s, p)
        w = sat((abs(x) - 186) / 52)
        w = w * w * (3 - 2 * w)
        return {"Chest": 1 - w, **{b: w * t for b, t in arm(s, p).items()}}
    if z < 1030:
        return leg(s, z)
    return trunk(z)


def build(name, points, faces, m, ws, sub=1):
    data = B.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.attributes.new("Rest_mm", "FLOAT_VECTOR", "POINT").data.foreach_set(
        "vector", np.array(points, dtype="f").ravel()
    )
    data.update()
    o = add(name, data)
    data.materials.append(m)
    data.polygons.foreach_set("use_smooth", [True] * len(faces))
    banks = {}
    for i, entry in enumerate(ws):
        if type(entry) == str:
            entry = {entry: 1}
        for key, w in entry.items():
            if w <= 0:
                continue
            if key not in banks:
                banks[key] = o.vertex_groups.new(name=key)
            banks[key].add([i], w, "REPLACE")
    mod = o.modifiers.new("Volume preserving skin", "ARMATURE")
    mod.object = rig
    mod.use_deform_preserve_volume = True
    if sub:
        sm = o.modifiers.new("Finish", "SUBSURF")
        sm.levels = 1
        sm.render_levels = sub
    return o


faces = [f for f in groups["body"] if max(v[list(f), 2]) < 1585]
inds = sorted(set(i for f in faces for i in f))
remap = {i: k for k, i in enumerate(inds)}
verts = list(map(V, v[inds]))
# Increase the forearm belly without changing wrist or finger landmarks.
for pt in verts:
    if abs(pt.x) > 350:
        _, E, H = arms["l" if pt.x > 0 else "r"]
        axis = (H - E).normalized()
        t = (pt - E).dot(axis)
        pt += (pt - E - axis * t) * (0.27 * G(t - 117, 99))
base = build(
    "Anatomy | fitting cage",
    verts,
    [[remap[i] for i in f] for f in faces],
    pants,
    list(map(weights, verts)),
    2,
)
# Keep opaque fitted base layers on the body. Mask covered regions under outer cloth.
base.data.materials.append(skin)
for f in base.data.polygons:
    if abs(f.center.x) > 365 or f.center.z > 1520:
        f.material_index = 1
visible = base.vertex_groups.new(name="Exposed")
visible.add(
    [
        i
        for i, p in enumerate(verts)
        if abs(p.x) > 361 or (p.z > 1540 and abs(p.x) < 78)
    ],
    1,
    "REPLACE",
)
mask = base.modifiers.new("Hide covered skin", "MASK")
mask.vertex_group = "Exposed"


def tube(name, m, profiles, weight, wave=0, n=60, fn=None):
    points = []
    faces = []
    ws = []
    for k, row in enumerate(profiles):
        z, x, y, rx, ry = row
        for i in range(n):
            a = i * 2 * pi / n
            f = wave * (
                sin(13 * a + 0.022 * z)
                + 0.38 * sin(19 * a - 0.041 * z)
                + 0.42 * sin(7 * a + 0.064 * z)
            )
            p = V((x + (rx + f) * sin(a), y - (ry + f) * cos(a), z))
            if fn:
                p = fn(p, a, k)
            points.append(p)
            ws.append(weight(p) if callable(weight) else weight)
            if k:
                h = k * n + i
                j = k * n + (i + 1) % n
                faces.append((h - n, j - n, j, h))
    return build(name, points, faces, m, ws)


def pipe(name, m, points, r, weight):
    pts = []
    faces = []
    ws = []
    points = list(map(V, points))
    n = 8
    for i, p in enumerate(points):
        t = (points[min(i + 1, len(points) - 1)] - points[max(0, i - 1)]).normalized()
        a = t.cross(V((0, 1, 0))).normalized()
        b = t.cross(a)
        for j in range(n):
            q = p + r * (a * cos(2 * pi * j / n) + b * sin(2 * pi * j / n))
            pts.append(q)
            ws.append(weight(q) if callable(weight) else weight)
            if i:
                k = i * n + j
                h = i * n + (j + 1) % n
                faces.append((k - n, h - n, h, k))
    return build(name, pts, faces, m, ws)


def center(rows):
    return [(z, 0, y, x, r) for z, x, r, y in rows]


def torso(p):
    return trunk(p.z)


def garment(p, a, k):
    z = p.z
    drape = (4.6 * sin(9 * a + 0.013 * z) + 2.7 * sin(15 * a - 0.033 * z)) * G(
        z - 1150, 112
    )
    fold = 7 * sin(0.095 * z + 3 * sin(2 * a)) * G(z - 1144, 62)
    fold += 4 * sin(12 * a + 0.016 * z) * G(z - 942, 68)
    fold += 6 * sin(0.069 * z + 6 * cos(a)) * G(z - 1340, 96) * abs(sin(a)) ** 3
    p += V((sin(a), -cos(a), 0)) * (drape + fold)
    p.z -= 11 * abs(sin(a)) ** 3 * G(z - 1500, 65)
    return p


def refine(rows):
    return [
        tuple(np.array(a) * (1 - t) + np.array(b) * t)
        for a, b in zip(rows, rows[1:])
        for t in np.arange(0, 1, 0.2)
    ] + [rows[-1]]


doublet = tube(
    "Indigo doublet",
    wool,
    refine(
        center(
            [
                (895, 225, 170, -17),
                (903, 226, 172, -17),
                (958, 214, 155, -18),
                (1020, 190, 135, -25),
                (1060, 172, 123, -34),
                (1085, 173, 124, -34),
                (1105, 195, 142, -34),
                (1120, 183, 134, -34),
                (1150, 172, 123, -35),
                (1220, 169, 128, -35),
                (1300, 187, 142, -33),
                (1360, 212, 148, -31),
                (1405, 224, 141, -30),
                (1460, 244, 131, -20),
                (1500, 252, 107, -12),
                (1527, 222, 90, -13),
                (1549, 149, 81, -21),
                (1554, 79, 70, -24),
            ]
        )
    ),
    torso,
    2.9,
    n=104,
    fn=garment,
)


# Use the shirt's own ring coordinates for the back yoke and stitched centre seam.
def seam_point(row, i):
    p = doublet.data.vertices[row * 104 + i].co.copy()
    a = i * 2 * pi / 104
    return p + V((sin(a), -cos(a), 0)) * 2.5


for row in (66, 67):
    pipe(
        "Back yoke",
        gold if row == 66 else wool,
        [seam_point(row, i) for i in range(29, 76)],
        1.9,
        torso,
    )
for i in (51, 53):
    pipe("Centre fell", wool, [seam_point(row, i) for row in range(27, 67)], 2.4, torso)
# A non-destructive neckline mask trims only the shoulder overlap of the portrait bust.
bust = scene.objects["Wayfarer | facial planes"]
group = bust.vertex_groups.new(name="Neck seam")
group.add(
    [v.index for v in bust.data.vertices if v.co.z > -132 or abs(v.co.x) < 60],
    1,
    "REPLACE",
)
clip = bust.modifiers.new("Tuck under collar", "MASK")
clip.vertex_group = group.name
tube(
    "Collar",
    linen,
    center(
        [
            (1534, 119, 111, -26),
            (1550, 108, 101, -26),
            (1584, 87, 90, -26),
            (1589, 90, 94, -26),
            (1591, 52, 45, -26),
        ]
    ),
    "Neck",
    1.3,
    fn=lambda p, a, k: p
    + V((0, 0, (-18 * max(0, cos(a)) ** 8 + 2 * sin(4 * a)) * k / 4)),
)
# Weave the two borders directly into the hem so they cannot clip through folds.
doublet.data.materials.append(gold)
for f in doublet.data.polygons:
    if f.index // 104 in (2, 3, 6):
        f.material_index = 1
tube(
    "Belt",
    leather,
    center([(z, 190, 142, -32) for z in [1041, 1043, 1084, 1086]]),
    "Pelvis",
)
for z in (1046, 1081):
    tube(
        "Belt piping",
        edge,
        center([(h, 191, 143, -32) for h in (z, z + 2, z + 3)]),
        "Pelvis",
    )
pipe(
    "Brass frame",
    brass,
    [
        (-30, -182, 1039),
        (-35, -182, 1039),
        (-35, -182, 1090),
        (-31, -182, 1090),
        (35, -182, 1090),
        (35, -182, 1087),
        (35, -182, 1039),
        (31, -182, 1039),
        (-35, -182, 1039),
    ],
    5,
    "Pelvis",
)
pipe(
    "Prong", brass, [(-35, -185, 1064), (0, -188, 1064), (39, -186, 1064)], 3, "Pelvis"
)


# Inlaid placket with twin lines of wheat, following the front of the chest.
def bib(x, z):
    depth = np.interp(
        z,
        [1310, 1360, 1405, 1460, 1500, 1527, 1554],
        [177, 179, 171, 151, 119, 103, 94],
    )
    radius = np.interp(z, [1310, 1420, 1500, 1554], [190, 225, 250, 79])
    return V((x, -depth - 5 + 126 * (1 - (1 - (x / radius) ** 2) ** 0.5), z))


def ribbon(name, material, left, right, offset):
    pts = []
    faces = []
    for i in range(45):
        t = i / 44
        z = 1356 + 193 * t
        for j in range(5):
            p = bib(left(t) * (1 - j / 4) + right(t) * j / 4, z)
            p.y -= offset
            pts.append(p)
            k = len(pts) - 1
            if i * j:
                faces.append((k - 6, k - 5, k, k - 1))
    build(name, pts, faces, material, list(map(torso, pts)))


ribbon("Linen opening", linen, lambda t: -31 * t, lambda t: 31 * t, 1)
for side in (-1, 1):
    ribbon(
        "Bound neckline",
        wool,
        lambda t: side * 31 * t,
        lambda t: side * (32 + 31 * t),
        2,
    )
    for off in (2, 16, 32):
        pipe(
            "Couching",
            gold,
            [
                bib(side * (off + 31 * i / 32), 1356 + 193 * i / 32) - V((0, 4, 0))
                for i in range(33)
            ],
            1.55,
            torso,
        )
    for i in range(10):
        for direction in (-1, 1):
            z = 1370 + i * 16
            p = bib(side * (16 + 31 * (z - 1356) / 193), z) - V((0, 4, 0))
            q = bib(p.x + direction * 10 + 2 * side, z + 11) - V((0, 4, 0))
            pipe("Wheat", gold, [p, p.lerp(q, 0.5) - V((0, 2, 0)), q], 2.3, torso)
for z in [1410, 1443, 1476]:
    for sign in (-1, 1):
        pipe(
            "Throat lace",
            leather,
            [
                bib(sign * x, z + t) - V((0, 7, 0))
                for x, t in [(-18, 0), (0, 8), (18, 16)]
            ],
            2.6,
            torso,
        )
# Leather keepers, hand-bound coin purse and a line of punch holes.
for x in (-145, -67, 67, 145):
    y = -32 - 142 * (1 - (x / 190) ** 2) ** 0.5
    tube(
        "Belt keeper",
        edge,
        [(z, x, y, 10, 12) for z in (1038, 1040, 1086, 1088)],
        "Pelvis",
        n=24,
    )
tube(
    "Purse",
    leather,
    [
        (932, -134, -154, 4, 4),
        (938, -134, -154, 39, 26),
        (958, -134, -155, 52, 36),
        (989, -134, -151, 49, 34),
        (1012, -134, -146, 28, 21),
        (1025, -134, -143, 20, 16),
        (1045, -134, -142, 37, 24),
        (1046, -134, -142, 3, 3),
    ],
    "Pelvis",
    3.2,
)
for z in (1019, 1024, 1029):
    tube("Purse cord", gold, [(z + i, -134, -146, 30, 23) for i in (0, 2, 4)], "Pelvis")
pipe(
    "Purse hanger",
    edge,
    [(-145, -130, 1085), (-145, -150, 1054), (-134, -166, 1024)],
    6,
    "Pelvis",
)

for s, sign in [("l", 1), ("r", -1)]:
    A, E, H = arms[s]

    def sleeve(p, a, k):
        t = p.z
        axis = (E - A).normalized()
        fore = (H - E).normalized()
        d = axis.lerp(fore, sat((t - 192) / 135)).normalized()
        center = A + axis * min(t, (E - A).length) + fore * max(0, t - (E - A).length)
        u = d.cross(V((0, 1, 0))).normalized()
        return center + p.x * u + p.y * d.cross(u)

    def sleeve_weight(p):
        return arm(s, p)

    def rows(seq):
        return [(t, 0, 0, r, r) for t, r in seq]

    tube(
        "Sleeve " + s,
        wool,
        rows(
            [
                (-52, 2),
                (-45, 49),
                (-20, 78),
                (12, 86),
                (62, 83),
                (146, 75),
                (180, 71),
                (196, 80),
                (212, 72),
                (241, 77),
                (252, 83),
                (268, 77),
                (298, 72),
                (318, 77),
                (344, 65),
                (353, 61),
                (356, 55),
            ]
        ),
        sleeve_weight,
        3.4,
        fn=sleeve,
    )
    tube(
        "Turned linen cuff " + s,
        linen,
        rows(
            [
                (308, 75),
                (311, 80),
                (323, 79),
                (330, 75),
                (337, 78),
                (360, 74),
                (366, 68),
                (368, 39),
            ]
        ),
        sleeve_weight,
        2.4,
        fn=sleeve,
    )

    def lower(seq, m, name, w=0, foot=False):
        def profile(p, a, k):
            if m == pants:
                t = p.z
                r = 6 * sin(0.091 * t + 3 * sin(2 * a)) * G(t - 500, 90) + 3.8 * sin(
                    9 * a + 0.021 * t
                ) * G(t - 700, 150)
                p += V((sin(a), -cos(a), 0)) * r
            if foot:
                p.x += sign * 5 * sin(a) * (-p.y / 200)
                p.x -= sin(a) * 10 * max(0, p.y / 75)
            return p

        return tube(
            name + " " + s,
            m,
            [
                (
                    z,
                    sign * (205 - 0.096 * max(0, z - 76) - 30 * sat((z - 730) / 180)),
                    y,
                    rx,
                    ry,
                )
                for z, rx, ry, y in (refine(seq) if m == pants else seq)
            ],
            lambda p: leg(s, p.z),
            w,
            fn=profile,
        )

    lower(
        [
            (335, 63, 64, 0),
            (370, 69, 75, 0),
            (392, 84, 80, 0),
            (409, 76, 74, 0),
            (418, 69, 71, 0),
            (438, 85, 79, -4),
            (456, 70, 72, -9),
            (486, 77, 82, -18),
            (513, 65, 72, -27),
            (548, 72, 83, -31),
            (575, 77, 85, -34),
            (600, 73, 80, -37),
            (664, 86, 91, -37),
            (760, 98, 103, -37),
            (850, 93, 102, -31),
            (885, 92, 99, -24),
            (929, 87, 90, -22),
            (954, 78, 77, -22),
        ],
        pants,
        "Trousers",
        3.6,
    )
    lower(
        [
            (7, 58, 144, -84),
            (18, 62, 144, -84),
            (37, 61, 138, -79),
            (57, 57, 122, -65),
            (76, 52, 87, -36),
            (96, 53, 68, -17),
            (119, 64, 76, -14),
            (128, 52, 65, -11),
            (147, 61, 72, -5),
            (168, 55, 65, -3),
            (195, 58, 66, -2),
            (272, 68, 73, 0),
            (338, 78, 83, 0),
            (375, 80, 84, 0),
            (380, 75, 79, 0),
        ],
        leather,
        "Boot",
        1.6,
        True,
    )
    lower(
        [
            (-2, 1, 2, -83),
            (-2, 59, 143, -83),
            (0, 63, 149, -83),
            (12, 64, 149, -83),
            (18, 62, 146, -83),
            (20, 60, 142, -83),
        ],
        sole,
        "Outsole",
        0,
        True,
    )
    for z, w, d, y in [
        (19, 63, 147, -83),
        (163, 62, 72, -5),
        (326, 80, 85, 0),
        (367, 84, 89, 0),
    ]:
        band = 7 if z < 25 else 20
        lower(
            [
                (z, w - 3, d - 3, y),
                (z + 1, w, d, y),
                (z + band, w, d, y),
                (z + band + 1, w - 3, d - 3, y),
            ],
            edge,
            "Boot strap",
            0,
            z < 25,
        )
    for z in (178, 338):
        x = sign * (205 - 0.096 * (z - 76) + (0.61 * (64 if z < 200 else 84)))
        y = -55 if z < 200 else -69
        pipe(
            "Boot clasp",
            brass,
            [
                (x - 10, y - 8, z - 11),
                (x - 13, y - 8, z - 11),
                (x - 13, y - 8, z + 11),
                (x + 13, y - 8, z + 11),
                (x + 13, y - 8, z - 11),
                (x - 13, y - 8, z - 11),
            ],
            3,
            s + "Shin",
        )


# Direction targets in armature space keep shoulder and forearm poses independent.
def direct(key, direction):
    pb = rig.pose.bones[key]
    mat = pb.matrix.copy()
    pb.matrix = (
        Matrix.Translation(mat.translation)
        @ (pb.tail - pb.head).rotation_difference(V(direction)).to_matrix().to_4x4()
        @ mat.to_3x3().to_4x4()
    )
    B.context.view_layer.update()


def pose(frame, mode):
    scene.frame_set(frame)
    for b in rig.pose.bones:
        b.matrix_basis = Matrix.Identity(4)
    B.context.view_layer.update()
    # Opposing rotations at the pelvis and thorax as the limbs swing.
    for key, angle in [
        ("Pelvis", -6 if mode == "Stride" else 0),
        ("Spine", 7 if mode == "Stride" else 0),
        ("Chest", 5 if mode == "Stride" else (-7 if mode == "Reach" else 0)),
        ("Neck", -5 if mode == "Stride" else 0),
    ]:
        b = rig.pose.bones[key]
        b.rotation_quaternion = Matrix.Rotation(radians(angle), 3, "Y").to_quaternion()
    B.context.view_layer.update()
    for s, f in [("l", 1), ("r", -1)]:
        reach = mode == "Reach" and f == 1
        step = mode == "Stride"
        direct(
            s + "Upper",
            (
                0.205 * f,
                -0.76 if reach else (0.30 * f if step else 0.04),
                -0.64 if reach else -1,
            ),
        )
        direct(
            s + "Forearm",
            (
                0.135 * f,
                -1 if reach else (-0.2 + 0.39 * f if step else -0.22),
                0.1 if reach else -1,
            ),
        )
        # Roll the palm inwards and flex each phalanx around the palm's lateral axis.
        b = rig.pose.bones[s + "Hand"]

        def rotate(b, axis, angle):
            M = b.matrix.copy()
            b.matrix = (
                Matrix.Translation(M.translation)
                @ Matrix.Rotation(radians(angle), 4, axis)
                @ M.to_3x3().to_4x4()
            )
            B.context.view_layer.update()

        rotate(b, (b.tail - b.head).normalized(), f * (2 if not reach else 54))
        across = (
            rig.pose.bones[s + "21"].head - rig.pose.bones[s + "51"].head
        ).normalized()
        for i in range(2, 6):
            for j in range(1, 4):
                b = rig.pose.bones[s + str(i) + str(j)]
                b.rotation_mode = "QUATERNION"
                rotate(b, across, -f * (5 if reach else (8, 18, 8)[j - 1] + i))
        if step:
            direct(s + "Thigh", (0.05 * f, -0.34 * f, -1))
            direct(s + "Shin", (0.04 * f, -0.14 if f == 1 else 0.48, -1))
        else:
            direct(s + "Thigh", (0.04 * f, -0.065, -1))
            direct(s + "Shin", (0.04 * f, 0.035, -1))
    if mode == "Stride":
        rig.pose.bones["Root"].location.y = -28

    # Align the load-bearing sole with the floor and roll the trailing boot onto the toe.
    def ground(s):
        B.context.view_layer.update()
        o = scene.objects["Outsole " + s].evaluated_get(
            B.context.evaluated_depsgraph_get()
        )
        return min((o.matrix_world @ v.co).z for v in o.data.vertices)

    if mode == "Stride":
        pitch = 0
        for _ in range(3):
            diff = ground("r") - ground("l")
            pitch += diff / 212
            direct("rFoot", (0, -cos(pitch + 0.46), -sin(pitch + 0.46)))
    rig.pose.bones["Root"].location.y += -4 - min(ground("l"), ground("r"))
    for b in rig.pose.bones:
        b.keyframe_insert("rotation_quaternion", frame=frame)
        b.keyframe_insert("location", frame=frame)
    scene.timeline_markers.new(mode, frame=frame)


for t, name in [(1, "Rest"), (21, "Reach"), (41, "Rest"), (61, "Stride"), (81, "Rest")]:
    pose(t, name)
# Sample the actual subdivided soles at every frame to correct floor penetration.
for frame in range(1, 82):
    scene.frame_set(frame)
    graph = B.context.evaluated_depsgraph_get()
    height = min(
        v.co.z
        for s in "lr"
        for v in scene.objects["Outsole " + s].evaluated_get(graph).data.vertices
    )
    pivot = rig.pose.bones["Root"]
    pivot.location.y += -4 - height
    pivot.keyframe_insert("location", frame=frame)
scene.frame_start = 1
scene.frame_end = 81
scene.frame_set(1)
B.context.view_layer.update()
B.ops.mesh.primitive_plane_add(size=160000, location=(0, 0, -4))
B.context.object.data.materials.append(floorMat)


def aim(o, p, target):
    o.location = p
    o.rotation_euler = (V(target) - V(p)).to_track_quat("-Z", "Y").to_euler()


for name, loc, en, r in [
    ("Window", (-1600, -2300, 2900), 112, 1470),
    ("Sun", (950, 950, 2100), 85, 910),
    ("Bounce", (1400, -1700, 1400), 46, 1100),
    ("Eye light", (0, -1300, 1700), 1.8, 200),
]:
    o = scene.objects[name]
    aim(o, loc, (0, 0, 1070))
    o.data.energy = en * 1e6
    o.data.size = r
cam = scene.camera
cam.data.clip_end = 200000
cam.data.lens = 75


def view(angle, frame):
    a = radians(angle)
    scene.frame_set(frame)
    aim(
        cam, (4530 * sin(a), -4530 * cos(a), 1280), (0, -135 if frame == 21 else 0, 925)
    )


view(0, 1)
scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (
    0.035,
    0.054,
    0.067,
    1,
)
# A faint distance fade on the floor blends into the environment.
tree = floorMat.node_tree
dist = tree.nodes.new("ShaderNodeCameraData")
fade = tree.nodes.new("ShaderNodeMapRange")
fade.inputs[1].default_value = 5000
fade.inputs[2].default_value = 11000
tree.links.new(dist.outputs["View Distance"], fade.inputs[0])
em = tree.nodes.new("ShaderNodeEmission")
em.inputs[0].default_value = (0.01225, 0.0189, 0.02345, 1)
blend = tree.nodes.new("ShaderNodeMixShader")
tree.links.new(fade.outputs[0], blend.inputs[0])
tree.links.new(tree.nodes.get("Principled BSDF").outputs[0], blend.inputs[1])
tree.links.new(em.outputs[0], blend.inputs[2])
tree.links.new(blend.outputs[0], tree.nodes.get("Material Output").inputs[0])
scene.render.filepath = "//Wayfarer-body.png"
B.ops.object.select_all(action="DESELECT")
rig.select_set(True)
B.context.view_layer.objects.active = rig
for screen in B.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.clip_end = 200000
            space.region_3d.view_location = (0, 0, 925)
            space.region_3d.view_distance = 2450
            space.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
            space.shading.color_type = "MATERIAL"
            space.overlay.show_extras = False
            space.overlay.show_relationship_lines = False
for m in B.data.materials:
    if m.use_nodes:
        shader = m.node_tree.nodes.get("Principled BSDF")
        if shader:
            m.diffuse_color = shader.inputs["Base Color"].default_value
B.ops.wm.save_as_mainfile(filepath=str(dest / "Body.blend"), compress=True)
for name, a, f in [
    ("ThreeQuarter", 26, 1),
    ("Front", 0, 1),
    ("Stride", -30, 61),
    ("Reach", 65, 21),
    ("Back", 180, 1),
    ("Profile", 90, 1),
]:
    view(a, f)
    scene.render.filepath = str(dest / (name + ".png"))
    B.ops.render.render(write_still=True)
