"""Dora: isolated, authored character art benchmark. Blender 4.3+.
blender -b -t 4 --python tools/characters/build-dora.py -- --out /workspace/work/villager-review
Uses the CC0 MakeHuman hm08 anatomical cage and two adult shape targets.
All costume, hair, eye surfaces, accessories and material textures authored here.
Not a replacement for the live NPC rig: approval precedes retopology/animation.
"""

import bpy, math, random, json, sys, argparse
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin, cos, pi, exp

random.seed(71)
ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src/characters/dora"
a = argparse.ArgumentParser()
a.add_argument("--out", default=str(ROOT / "screenshots/dora"))
a.add_argument("--draft", action="store_true")
args = a.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
TEX = SRC / "textures"
TEX.mkdir(exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
bpy.context.preferences.filepaths.save_version = 0
collection = bpy.data.collections.new("DORA • art approval model")
scene.collection.children.link(collection)


def move(o):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    collection.objects.link(o)
    return o


def mesh(name, verts, faces, mat, uv=None):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.update()
    o = bpy.data.objects.new(name, m)
    collection.objects.link(o)
    if mat:
        m.materials.append(mat)
    for p in m.polygons:
        p.use_smooth = True
    if uv:
        layer = m.uv_layers.new(name="UVMap")
        for poly, tex in zip(m.polygons, uv):
            for li, t in zip(poly.loop_indices, tex):
                layer.data[li].uv = t
    return o


def sub(o, level=1):
    mod = o.modifiers.new("Tailored smooth surface", "SUBSURF")
    mod.levels = level
    mod.render_levels = level
    return o


def solid(o, t=0.002):
    mod = o.modifiers.new("Real cloth edge", "SOLIDIFY")
    mod.thickness = t
    mod.offset = 0
    return o


def material(name, color, rough=0.65, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    return m


def image_texture(name, pixels, size, path, noncolor=False):
    # Generated shader colours are linear. Write real sRGB colour PNGs, then
    # reload them so Blender and glTF agree; normal/data maps stay linear.
    from PIL import Image

    data = np.asarray(pixels).reshape(size, size, 4)[:, :, :3]
    if not noncolor:
        data = np.where(
            data <= 0.0031308, data * 12.92, 1.055 * np.maximum(data, 0) ** (1 / 2.4) - 0.055
        )
    encoded = np.uint8(np.clip(data * 255 + 0.5, 0, 255))
    Image.fromarray(np.flipud(encoded)).save(str(path))
    im = bpy.data.images.load(str(path), check_existing=False)
    im.name = name
    im.colorspace_settings.name = "Non-Color" if noncolor else "sRGB"
    return im


# Small real texture maps, exported with glTF; Blender-only procedural nodes are avoided.
import numpy as np

rng = np.random.default_rng(71)
N = 1024
u, v = np.meshgrid(np.arange(N) / N, np.arange(N) / N)
fiber = (np.sin(u * 2 * pi * 192) * np.sin(v * 2 * pi * 192)) * 0.5 + 0.5
slub = (
    0.5
    + 0.25 * np.sin(u * 2 * pi * 19 + 0.3 * np.sin(v * 2 * pi * 7))
    + 0.25 * np.sin(v * 2 * pi * 23)
)
noise = rng.random((N, N))
height = 0.65 * fiber + 0.15 * slub + 0.2 * noise
nx = -np.gradient(height, axis=1) * 0.8
ny = -np.gradient(height, axis=0) * 0.8
normal = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, np.ones_like(nx), np.ones_like(nx)], -1).astype(
    "float32"
)
weave = image_texture(
    "Fine woven linen • normal", normal.ravel(), N, TEX / "weave-normal.png", True
)
vari = 0.78 + 0.10 * fiber + 0.07 * slub + 0.05 * noise
col = np.stack([vari, vari, vari, np.ones_like(vari)], -1).astype("float32")
cloth_map = image_texture("Linen yarn • albedo", col.ravel(), N, TEX / "weave.png")
rough_px = np.stack([vari * 0.1 + 0.8] * 3 + [np.ones_like(vari)], -1).astype("float32")
rough_map = image_texture(
    "Linen yarn • roughness", rough_px.ravel(), N, TEX / "weave-rough.png", True
)


def fabric(name, color, repeats=7, rough=0.86):
    m = material(name, color, rough)
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Sheen Weight"].default_value = 0.02 if "hide" in name else 0.08
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeVectorMath")
    mapping.operation = "SCALE"
    mapping.inputs[3].default_value = repeats
    nt.links.new(coord.outputs["UV"], mapping.inputs[0])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = cloth_map
    nt.links.new(mapping.outputs[0], tex.inputs["Vector"])
    mult = nt.nodes.new("ShaderNodeMixRGB")
    mult.blend_type = "MULTIPLY"
    mult.inputs[0].default_value = 1
    mult.inputs[2].default_value = (*color, 1)
    nt.links.new(tex.outputs["Color"], mult.inputs[1])
    nt.links.new(mult.outputs[0], p.inputs["Base Color"])
    # Constant color + separate normal: bake the tint into a reusable texture for glTF.
    tinted = col.copy()
    tinted[:, :, :3] *= np.array(color)
    img = image_texture(
        name + " • albedo",
        tinted.ravel(),
        N,
        TEX / (name.split(" •")[0].replace(" ", "-").lower() + ".png"),
    )
    tex.image = img
    nt.links.new(tex.outputs[0], p.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeTexImage")
    nm.image = weave
    nt.links.new(mapping.outputs[0], nm.inputs["Vector"])
    n = nt.nodes.new("ShaderNodeNormalMap")
    n.inputs["Strength"].default_value = 0.28
    nt.links.new(nm.outputs[0], n.inputs["Color"])
    nt.links.new(n.outputs[0], p.inputs["Normal"])
    return m


linen = fabric("Oat linen • blouse", (0.78, 0.72, 0.59), 9)
apronmat = fabric("Warm flax • apron", (0.64, 0.55, 0.39), 6)
green = fabric("Lichen wool • skirt", (0.085, 0.16, 0.105), 8)
bodice = fabric("Deep moss • bodice", (0.055, 0.115, 0.08), 8)
leather = fabric("Walnut hide • leather", (0.105, 0.055, 0.032), 3, 0.62)
thread = material("Flax stitching", (0.5, 0.39, 0.23), 0.88)
brass = material("Worn brass", (0.29, 0.18, 0.065), 0.43, 0.7)
hairmats = [
    material("Chestnut hair " + str(i), c, 0.72)
    for i, c in enumerate(
        [
            (0.047, 0.023, 0.012),
            (0.064, 0.030, 0.016),
            (0.09, 0.044, 0.022),
            (0.033, 0.017, 0.010),
            (0.12, 0.065, 0.037),
        ]
    )
]
# Hair micro-normal shares the fine texture, with a subdued strength.
for m in hairmats:
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Anisotropic"].default_value = 0.0
    p.inputs["Specular IOR Level"].default_value = 0.12
skin = material("Dora • complexion", (0.56, 0.33, 0.22), 0.57)
nt = skin.node_tree
p = nt.nodes.get("Principled BSDF")
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(str(SRC / "skin.png"))
nt.links.new(tex.outputs[0], p.inputs["Base Color"])
p.inputs["Subsurface Weight"].default_value = 0.065
p.inputs["Subsurface Radius"].default_value = (0.8, 0.3, 0.18)
# Gentle microrelief, no noisy displacement of the face.
pores = (rng.random((N, N)) - 0.5) * 0.12
normal2 = np.stack(
    [pores + 0.5, np.roll(pores, 1, 0) + 0.5, np.ones_like(pores), np.ones_like(pores)], -1
).astype("float32")
poren = image_texture("Skin micro-normal", normal2.ravel(), N, TEX / "skin-normal.png", True)
tn = nt.nodes.new("ShaderNodeTexImage")
tn.image = poren
nm = nt.nodes.new("ShaderNodeNormalMap")
nm.inputs["Strength"].default_value = 0.15
nt.links.new(tn.outputs[0], nm.inputs["Color"])
nt.links.new(nm.outputs[0], p.inputs["Normal"])
# Parse the anatomical cage, preserving original UVs and semantic joint helpers.
raw = []
uvs = []
polys = []
tfaces = []
groups = {}
g = ""
for line in (SRC / "base.obj").read_text().splitlines():
    s = line.split()
    if not s:
        continue
    if s[0] == "v":
        raw.append(list(map(float, s[1:])))
    elif s[0] == "vt":
        uvs.append(tuple(map(float, s[1:3])))
    elif s[0] == "g":
        g = s[1]
        groups[g] = []
    elif s[0] == "f":
        f = [int(t.split("/")[0]) - 1 for t in s[1:]]
        tf = [int(t.split("/")[1]) - 1 for t in s[1:]]
        groups[g].append((f, tf))
V = np.array(raw, dtype=float)
for target, w in [("caucasian-female-young.target", 0.8), ("caucasian-female-old.target", 0.2)]:
    for line in (SRC / target).read_text().splitlines():
        s = line.split()
        if s and not s[0].startswith("#"):
            V[int(s[0])] += w * np.array(list(map(float, s[1:])))
original = V.copy()
# Lower arms to a comfortable neutral stance. This is an art pose, not a baked animation.
for i, (x, y, z) in enumerate(V):
    w = max(0, min(1, (abs(x) - 1.25) / 0.65))
    angle = -math.copysign(math.radians(25) * w, x)
    cx = math.copysign(1.55, x)
    cy = 4.52
    if abs(x) > 1.25 and y > -0.2:
        V[i, 0] = cx + cos(angle) * (x - cx) - sin(angle) * (y - cy)
        V[i, 1] = cy + sin(angle) * (x - cx) + cos(angle) * (y - cy)
scale = 1.70 / (7.8391 + 8.1921)
V = np.stack([V[:, 0] * scale, -V[:, 2] * scale, (V[:, 1] + 8.1921) * scale], axis=1)
bodyfaces = groups["body"]
visible_skin = [
    (f, t)
    for f, t in bodyfaces
    if original[f].mean(0)[1] > 4.85 or abs(original[f].mean(0)[0]) > 3.98
]
body = mesh(
    "Dora • anatomical skin",
    V.tolist(),
    [f for f, t in visible_skin],
    skin,
    [[uvs[i] for i in t] for f, t in visible_skin],
)
sub(body, 2)
# Remove unreferenced helpers from the stored mesh and use evaluated surface normals for garments.
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="DESELECT")
bpy.ops.object.mode_set(mode="OBJECT")
body.select_set(False)
normalmesh = bpy.data.meshes.new("Anatomical normal source")
normalmesh.from_pydata(V.tolist(), [], [f for f, t in bodyfaces])
normalmesh.update()
normalv = [v.normal.copy() for v in normalmesh.vertices]
bvh = BVHTree.FromPolygons([Vector(t) for t in V], [f for f, t in bodyfaces])


def front(x, z, extra=0.0):
    hit = bvh.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
    return (hit[0].y if hit[0] is not None else -0.09) - extra


def garment(name, predicate, mat, offset, fold=0):
    fs = []
    uv = []
    vs = V.copy()
    for i, p0 in enumerate(vs):
        n = normalv[i]
        wave = fold * (0.5 + 0.5 * sin(p0[2] * 110 + p0[0] * 55)) * sin(p0[0] * 88 + p0[2] * 35)
        vs[i] = p0 + np.array(n) * (offset + wave)
    for f, t in bodyfaces:
        c = original[f].mean(0)
        if predicate(c):
            if name.startswith("Linen blouse") and abs(c[0]) < 1.55:
                angle = math.atan2(-c[2] * scale + 0.010, c[0] * scale)
                edge = 1.30 + 0.022 * abs(cos(angle)) - 0.010 * max(0, -sin(angle)) ** 3
                if (c[1] + 8.1921) * scale < edge - 0.006:
                    continue
            fs.append(f)
            uv.append([uvs[j] for j in t])
    o = mesh(name, vs.tolist(), fs, mat, uv)
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(o.data)
    for iteration in range(8):
        boundary = [v for v in bm.verts if any(e.is_boundary for e in v.link_edges)]
        updates = []
        for vtx in boundary:
            adjacent = [e.other_vert(vtx).co for e in vtx.link_edges if e.is_boundary]
            if len(adjacent) == 2:
                updates.append((vtx, (adjacent[0] + adjacent[1]) * 0.25 + vtx.co * 0.5))
        for vtx, co in updates:
            vtx.co = co
    bm.to_mesh(o.data)
    bm.free()
    sub(o, 2)
    solid(o)
    return o


shirt = garment(
    "Linen blouse • gathered sleeves",
    lambda c: 1.45 < c[1] < 5.25 and abs(c[0]) < 4.05,
    linen,
    0.006,
    0.003,
)


# Tailored torso shell sampled radially from the anatomical surface; its edges
# are authored curves, not a cropped row of anatomy polygons.
def vestpoint(q, t, extra=0):
    top = 1.30 + 0.022 * abs(cos(t)) - 0.010 * max(0, -sin(t)) ** 3
    z = 1.026 + (top - 1.026) * q
    direction = Vector((cos(t), sin(t), 0))
    hit = bvh.ray_cast(Vector((0, -0.010, z)), direction)
    r = (hit[0] - Vector((0, -0.010, z))).length if hit[0] is not None else 0.14
    r += 0.016 + extra + 0.001 * sin(t * 18 + q * 7) * sin(q * pi)
    limit = 0.185 - 0.023 * max(0, (q - 0.65) / 0.35)
    return (max(-limit, min(limit, r * cos(t))), -0.010 + r * sin(t), z)


vs = []
fs = []
uv = []
K = 128
R = 44
for j in range(R):
    for i in range(K + 1):
        vs.append(vestpoint(j / (R - 1), i / K * 2 * pi))
for j in range(R - 1):
    for i in range(K):
        b = j * (K + 1) + i
        fs.append((b, b + 1, b + K + 2, b + K + 1))
        uv.append(
            (
                (i / K, j / (R - 1)),
                ((i + 1) / K, j / (R - 1)),
                ((i + 1) / K, (j + 1) / (R - 1)),
                (i / K, (j + 1) / (R - 1)),
            )
        )
vest = mesh("Moss wool • tailored waistcoat", vs, fs, bodice, uv)
sub(vest)
solid(vest, 0.0025)
boots = None  # Authored closed boots are built below, rather than inflating bare toes.


# Tube paths for finished edges, seams, stitches, hair strands and lacing.
def tube(name, points, r, mat, res=3):
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 2
    curve.bevel_depth = r
    curve.bevel_resolution = res
    curve.resolution_u = 2
    spl = curve.splines.new("POLY")
    spl.points.add(len(points) - 1)
    for p0, co in zip(spl.points, points):
        p0.co = (*co[:3], 1)
        p0.radius = co[3] if len(co) > 3 else 1
    o = bpy.data.objects.new(name, curve)
    collection.objects.link(o)
    curve.materials.append(mat)
    return o


def ellipsoid(name, loc, size, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, location=loc)
    o = move(bpy.context.object)
    o.name = name
    o.scale = size
    o.data.materials.append(mat)
    for f in o.data.polygons:
        f.use_smooth = True
    return o


# Closed leather boot lasts: a continuous toe box, welt, ankle and calf.
# A displaced anatomical foot preserves individual toes, so it is not a shoe.
solemat = material("Layered leather sole", (0.030, 0.018, 0.011), 0.9)
for side in [-1, 1]:
    cx = side * 0.182
    rows = [
        (0.012, 0.058, 0.132, -0.086),
        (0.025, 0.058, 0.132, -0.086),
        (0.055, 0.058, 0.130, -0.086),
        (0.095, 0.043, 0.052, -0.030),
        (0.15, 0.042, 0.050, -0.026),
        (0.25, 0.052, 0.056, -0.012),
    ]
    bv = []
    bf = []
    bt = []
    K = 80
    for j, (z, rx, ry, cy) in enumerate(rows):
        for i in range(K + 1):
            t = i / K * 2 * pi
            lift = 0.020 * (1 + sin(t)) / 2 if j == 2 else 0
            bv.append((cx + rx * cos(t), cy + ry * sin(t), z + lift))
    for j in range(len(rows) - 1):
        for i in range(K):
            k = j * (K + 1) + i
            bf.append((k, k + 1, k + K + 2, k + K + 1))
            bt.append(
                (
                    (i / K, j / 5),
                    ((i + 1) / K, j / 5),
                    ((i + 1) / K, (j + 1) / 5),
                    (i / K, (j + 1) / 5),
                )
            )
    boot = mesh("Turned boot • continuous toe and shaft", bv, bf, leather, bt)
    sub(boot, 2)
    solid(boot, 0.002)
    boots = boot
    # A separate welt and sole hide the open lower ring and hold the ground.
    soleverts = []
    for z in [0.004, 0.022]:
        for i in range(K):
            t = i / K * 2 * pi
            soleverts.append((cx + 0.059 * cos(t), -0.086 + 0.133 * sin(t), z))
    solefaces = [tuple(reversed(range(K))), tuple(range(K, K * 2))]
    for i in range(K):
        solefaces.append((i, (i + 1) % K, (i + 1) % K + K, i + K))
    mesh("Boot • layered sole", soleverts, solefaces, solemat)
    for zz in [0.026, 0.031]:
        tube(
            "Boot welt seam",
            [
                (cx + 0.058 * cos(t), -0.086 + 0.132 * sin(t), zz)
                for t in np.linspace(0, 2 * pi, 100)
            ],
            0.0012,
            thread,
            2,
        )
    tube(
        "Boot rolled cuff",
        [
            (cx + 0.052 * cos(t), -0.012 + 0.056 * sin(t), 0.249)
            for t in np.linspace(0, 2 * pi, 100)
        ],
        0.0025,
        leather,
        2,
    )
    tube(
        "Boot rear seam", [(cx, 0.025, zz) for zz in np.linspace(0.10, 0.24, 40)], 0.0013, thread, 2
    )
# Woven cuff bands bridge the wrist opening with a deliberate finished edge.
for side in ["l", "r"]:

    def helper(name):
        ids = {i for f, t in groups[name] for i in f}
        return Vector(V[list(ids)].mean(0))

    wrist = helper("joint-" + side + "-hand")
    elbow = helper("joint-" + side + "-elbow")
    axis = (wrist - elbow).normalized()
    center0 = wrist - axis * 0.012
    tangent = axis.cross(Vector((0, 1, 0))).normalized()
    bitangent = axis.cross(tangent).normalized()
    cv = []
    cf = []
    cu = []
    K = 64
    for j in range(2):
        for i in range(K + 1):
            t = i / K * 2 * pi
            p0 = (
                center0
                + axis * (j - 0.5) * 0.024
                + tangent * cos(t) * 0.027
                + bitangent * sin(t) * 0.024
            )
            cv.append(tuple(p0))
    for i in range(K):
        cf.append((i, i + 1, i + K + 2, i + K + 1))
        cu.append(((i / K, 0), ((i + 1) / K, 0), ((i + 1) / K, 1), (i / K, 1)))
    cuff = mesh("Linen • turned wrist cuff", cv, cf, linen, cu)
    sub(cuff)
    solid(cuff, 0.0015)
    for j in [-1, 1]:
        tube(
            "Cuff bound edge",
            [
                tuple(
                    center0
                    + axis * j * 0.012
                    + tangent * cos(t) * 0.027
                    + bitangent * sin(t) * 0.024
                )
                for t in np.linspace(0, 2 * pi, 80)
            ],
            0.0012,
            linen,
            2,
        )

for q0 in [0, 1]:
    tube(
        "Waistcoat • leather bound edge",
        [vestpoint(q0, i / 150 * 2 * pi, 0.001) for i in range(151)],
        0.0022,
        leather,
        2,
    )
for t in [-2.40, -0.74, 0.70, 2.44]:
    tube(
        "Waistcoat • tailored panel seam",
        [vestpoint(q, t, 0.001) for q in np.linspace(0.01, 0.99, 70)],
        0.0009,
        thread,
        2,
    )
# Broad shoulder straps are separate tailored ribbons. Sampling the actual
# shoulder surface avoids floating caps where a radial torso shell meets arms.
for sign in [-1, 1]:

    def strappt(u, q, offset=0.010):
        x = sign * (0.105 + u * 0.018)
        phi = 1.69 - 3.38 * q
        origin = Vector((x, -0.005, 1.28))
        direction = Vector((0, -sin(phi), cos(phi)))
        hit = bvh.ray_cast(origin, direction)
        p0 = hit[0] + hit[1] * offset if hit[0] is not None else origin + direction * 0.12
        return tuple(p0)

    sv = []
    sf = []
    st = []
    K = 16
    R = 90
    for j in range(R + 1):
        for i in range(K + 1):
            sv.append(strappt(-1 + 2 * i / K, j / R))
    for j in range(R):
        for i in range(K):
            k = j * (K + 1) + i
            sf.append((k, k + 1, k + K + 2, k + K + 1))
            st.append(
                (
                    (i / K, j / R),
                    ((i + 1) / K, j / R),
                    ((i + 1) / K, (j + 1) / R),
                    (i / K, (j + 1) / R),
                )
            )
    strap = mesh("Waistcoat • fitted shoulder strap", sv, sf, bodice, st)
    sub(strap)
    solid(strap, 0.002)
    for u0 in [-0.97, 0.97]:
        tube(
            "Strap bound seam",
            [strappt(u0, q, 0.011) for q in np.linspace(0.01, 0.99, 90)],
            0.0012,
            leather,
            2,
        )


# Full wool skirt with controlled weight and broad pleats.
def skirt_r(z, t):
    q = max(0, min(1, (1.015 - z) / 0.82))
    return (
        0.145
        + 0.18 * q**0.72
        + (0.007 + 0.01 * q) * sin(t * 18 + 0.4 * sin(q * 4))
        + 0.004 * q * sin(t * 31)
    )


def skirt_pt(z, t, lift=0):
    r = skirt_r(z, t) + lift
    return (r * cos(t), r * 0.78 * sin(t), z + 0.003 * sin(t * 9) * (1.015 - z))


vs = []
fs = []
ts = []
K = 160
R = 65
for j in range(R):
    z = 1.015 - 0.82 * j / (R - 1)
    for i in range(K + 1):
        vs.append(skirt_pt(z, i / K * 2 * pi))
for j in range(R - 1):
    for i in range(K):
        a = j * (K + 1) + i
        fs.append((a, a + 1, a + K + 2, a + K + 1))
        ts.append(
            (
                (i / K, j / (R - 1)),
                ((i + 1) / K, j / (R - 1)),
                ((i + 1) / K, (j + 1) / (R - 1)),
                (i / K, (j + 1) / (R - 1)),
            )
        )
skirt = mesh("Heavy wool skirt • eighteen irregular pleats", vs, fs, green, ts)
sub(skirt)
solid(skirt, 0.003)
for z in [0.205, 0.214]:
    tube(
        "Skirt bound hem",
        [skirt_pt(z, i / 160 * 2 * pi, 0.001) for i in range(161)],
        0.0013,
        bodice,
        2,
    )


# Apron follows the skirt rather than cutting through it; lower edge gently irregular.
def apronpt(u, q, extra=0):
    z = 1.02 - 0.75 * q + 0.006 * sin(u * pi * 2) * q * q
    x = u * (0.126 + 0.074 * q)
    theta = math.acos(max(-0.999, min(0.999, x / skirt_r(z, -pi / 2))))
    y = -(skirt_r(z, -theta) * 0.78) * sin(theta) - 0.012 - extra - 0.003 * sin(u * 20 + q * 5) * q
    return (x, y, z)


vs = []
fs = []
uv = []
KU = 64
RQ = 65
for j in range(RQ):
    for i in range(KU + 1):
        vs.append(apronpt(-1 + 2 * i / KU, j / (RQ - 1)))
for j in range(RQ - 1):
    for i in range(KU):
        b = j * (KU + 1) + i
        fs.append((b, b + 1, b + KU + 2, b + KU + 1))
        uv.append(
            (
                (i / KU, j / (RQ - 1)),
                ((i + 1) / KU, j / (RQ - 1)),
                ((i + 1) / KU, (j + 1) / (RQ - 1)),
                (i / KU, (j + 1) / (RQ - 1)),
            )
        )
apron = mesh("Flax apron • draped and edge bound", vs, fs, apronmat, uv)
sub(apron)
solid(apron, 0.0018)
for u0 in [-0.97, 0.97]:
    tube("Apron side seam", [apronpt(u0, j / 80, 0.001) for j in range(81)], 0.0009, thread, 2)
tube(
    "Apron lower hem",
    [apronpt(-0.98 + 1.96 * i / 100, 0.99, 0.001) for i in range(101)],
    0.0012,
    thread,
    2,
)
# Small functional apron pocket, curved over the upper skirt.
vs = []
fs = []
uv = []
for j in range(15):
    for i in range(23):
        u0 = -0.47 + 0.94 * i / 22
        q = 0.27 + 0.19 * j / 14
        x, y, z = apronpt(u0, q, 0.008)
        vs.append((x, y - 0.008 * sin(i / 22 * pi) * sin(j / 14 * pi), z))
for j in range(14):
    for i in range(22):
        b = j * 23 + i
        fs.append((b, b + 1, b + 24, b + 23))
        uv.append(
            (
                (i / 22, j / 14),
                ((i + 1) / 22, j / 14),
                ((i + 1) / 22, (j + 1) / 14),
                (i / 22, (j + 1) / 14),
            )
        )
pocket = mesh("Apron • reinforced pocket", vs, fs, apronmat, uv)
sub(pocket)
solid(pocket, 0.001)
tube(
    "Pocket lip",
    [apronpt(-0.47 + 0.94 * i / 50, 0.27, 0.009) for i in range(51)],
    0.0012,
    thread,
    2,
)
for u0 in [-0.46, 0.46]:
    for q0 in np.linspace(0.28, 0.445, 24):
        tube(
            "Pocket hand stitch",
            [apronpt(u0, q0, 0.010), apronpt(u0, q0 + 0.003, 0.010)],
            0.0004,
            thread,
            1,
        )
for u0 in np.linspace(-0.94, 0.94, 70):
    tube(
        "Apron hem stitch",
        [apronpt(u0, 0.977, 0.002), apronpt(u0 + 0.012, 0.977, 0.002)],
        0.0004,
        thread,
        1,
    )


# Leather belt, brass buckle, punched holes, tabs.
def band(name, z, h, mat):
    vs = []
    fs = []
    uv = []
    for j in range(2):
        for i in range(129):
            t = i / 128 * 2 * pi
            bx, by, _ = vestpoint(0, t, 0.004)
            vs.append((bx, by, z + (j - 0.5) * h))
    for i in range(128):
        fs.append((i, i + 1, 130 + i, 129 + i))
        uv.append(((i / 128, 0), ((i + 1) / 128, 0), ((i + 1) / 128, 1), (i / 128, 1)))
    o = mesh(name, vs, fs, mat, uv)
    solid(o, 0.003)
    return o


belt = band("Hand-cut belt", 1.028, 0.030, leather)
buckley = front(0, 1.028, 0.025)
tube(
    "Forged belt buckle",
    [
        (-0.025, buckley, 1.01),
        (0.018, buckley, 1.01),
        (0.018, buckley, 1.047),
        (-0.025, buckley, 1.047),
        (-0.025, buckley, 1.01),
    ],
    0.0027,
    brass,
)
tube(
    "Buckle tongue",
    [(-0.025, buckley - 0.004, 1.028), (0.014, buckley - 0.004, 1.028)],
    0.0015,
    brass,
)
for x in [0.037, 0.048, 0.059]:
    ellipsoid("Belt punched hole", (x, buckley, 1.029), (0.0016, 0.001, 0.0016), hairmats[3])
# Bodice bound opening and crossed hemp lacing.
for x in [-0.019, 0.019]:
    tube(
        "Bodice placket",
        [(x, front(x, z, 0.032), z) for z in np.linspace(1.06, 1.265, 50)],
        0.0025,
        leather,
        2,
    )
for i in range(7):
    z = 1.075 + i * 0.029
    for s in [-1, 1]:
        x = s * 0.020
        y = front(x, z, 0.035)
        ellipsoid("Lacing eyelet", (x, y, z), (0.003, 0.0015, 0.003), brass)
    if i < 6:
        for s in [-1, 1]:
            tube(
                "Crossed flax cord",
                [
                    (s * 0.019, front(s * 0.019, z, 0.038), z),
                    (0, front(0, z + 0.015, 0.039), z + 0.015),
                    (-s * 0.019, front(-s * 0.019, z + 0.031, 0.038), z + 0.031),
                ],
                0.0010,
                thread,
                2,
            )
# Shirt neck edge, naturally following the skin.
tube(
    "Linen neckline",
    [
        (0.053 * cos(t), -0.011 + 0.055 * sin(t), 1.418 + 0.012 * sin(t))
        for t in np.linspace(0, 2 * pi, 90)
    ],
    0.003,
    linen,
)
# A small grain tally booklet hangs at the belt, rather than combat equipment.
ellipsoid("Belt pouch body", (0.167, 0.015, 0.92), (0.041, 0.029, 0.058), leather)
tube(
    "Pouch piping",
    [(0.167 + 0.038 * cos(t), -0.009, 0.92 + 0.051 * sin(t)) for t in np.linspace(0, 2 * pi, 70)],
    0.0015,
    thread,
)
ellipsoid("Pouch brass stud", (0.167, -0.016, 0.94), (0.004, 0.002, 0.004), brass)


# Eyes: real sclera, radial iris texture and a separate pupil, placed at anatomical joint centers.
def joint(name):
    ids = {i for f, t in groups[name] for i in f}
    return V[list(ids)].mean(0)


I = 512
iu, iv = np.meshgrid(np.linspace(-1, 1, I), np.linspace(-1, 1, I))
rr = np.hypot(iu, iv)
ang = np.arctan2(iv, iu)
fib = (np.sin(ang * 147 + rr * 31) + 0.6 * np.sin(ang * 83 - rr * 53)) * 0.5
iris = np.zeros((I, I, 4))
iris[:, :, :3] = np.stack(
    [
        0.16 + 0.08 * fib + 0.12 * (1 - rr),
        0.105 + 0.075 * fib + 0.07 * (1 - rr),
        0.046 + 0.035 * fib,
    ],
    -1,
)
iris[:, :, :3] *= (1 - 0.6 * np.clip((rr - 0.83) / 0.17, 0, 1))[..., None]
iris[rr < 0.31, :3] = 0.004
iris[:, :, 3] = 1
irisimg = image_texture(
    "Hazel iris • radial fibres", iris.astype("float32").ravel(), I, TEX / "iris.png"
)
eye = material("Warm sclera", (0.61, 0.59, 0.53), 0.26)
irismat = material("Hazel iris", (0.22, 0.12, 0.045), 0.4)
irismat.node_tree.nodes.get("Principled BSDF").inputs["Specular IOR Level"].default_value = 0.15
it = irismat.node_tree.nodes.new("ShaderNodeTexImage")
it.image = irisimg
irismat.node_tree.links.new(
    it.outputs[0], irismat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"]
)
for side in ["l", "r"]:
    c = joint("joint-" + side + "-eye")
    c[1] -= 0.0012
    ellipsoid("Eye " + side + " • sclera", c, (0.0124, 0.0124, 0.0124), eye)
    # Concentric spherical iris cap. A flat cone intersects the sclera and
    # exposes white between pupil and limbus, so follow the eye's true radius.
    pts = []
    uv = []
    fs = []
    rings = 12
    segs = 96
    for j in range(rings + 1):
        r = 0.0059 * j / rings
        for i in range(segs + 1):
            t = i / segs * 2 * pi
            pts.append(
                (
                    c[0] + r * cos(t),
                    c[1] - math.sqrt(0.0124**2 - r * r) - 0.00030,
                    c[2] + r * sin(t),
                )
            )
            uv.append((0.5 + 0.5 * j / rings * cos(t), 0.5 + 0.5 * j / rings * sin(t)))
    for j in range(rings):
        for i in range(segs):
            k = j * (segs + 1) + i
            fs.append((k, k + 1, k + segs + 2, k + segs + 1))
    mesh("Eye " + side + " • iris", pts, fs, irismat, [[uv[k] for k in f] for f in fs])
    # Separate brows comprised of short directional hairs, following the forehead surface.
    sign = 1 if side == "l" else -1
    for i in range(70):
        t = i / 69
        x = sign * (0.012 + 0.040 * t)
        z = c[2] + 0.020 + 0.006 * sin(t * pi) - 0.007 * t
        y = front(x, z, 0.001)
        tube(
            "Brow " + side,
            [
                (x, y, z, 0.7),
                (x + sign * 0.002, y - 0.0005, z + 0.0035, 0.9),
                (x + sign * 0.003, y, z + 0.004, 0.1),
            ],
            0.00035,
            hairmats[i % 4],
            1,
        )
# Anatomical scalp cap with higher hairline at the forehead and lower at nape.
center = Vector((0, -0.055, 1.588))
rx = 0.080
ry = 0.095
rz = 0.117


def scalp(phi, t, offset=0.002):
    direction = Vector((sin(phi) * cos(t), sin(phi) * sin(t), cos(phi)))
    hit = bvh.ray_cast(center, direction)
    if hit[0] is not None:
        p0 = hit[0] + direction * offset
        return tuple(p0)
    return (rx * sin(phi) * cos(t), center.y + ry * sin(phi) * sin(t), center.z + rz * cos(phi))


vs = []
fs = []
uv = []
P = 80
Q = 36
for j in range(Q + 1):
    for i in range(P + 1):
        t = i / P * 2 * pi
        end = 1.53 + 0.47 * sin(t)
        phi = 0.015 + (end - 0.015) * j / Q
        vs.append(scalp(phi, t))
for j in range(Q):
    for i in range(P):
        k = j * (P + 1) + i
        fs.append((k, k + 1, k + P + 2, k + P + 1))
        uv.append(
            ((i / P, j / Q), ((i + 1) / P, j / Q), ((i + 1) / P, (j + 1) / Q), (i / P, (j + 1) / Q))
        )
cap = mesh("Chestnut • fitted scalp", vs, [tuple(reversed(f)) for f in fs], hairmats[0], uv)
sub(cap)
# Swept individual locks follow the skull, with finer strands riding the broad locks.
for i in range(1000):
    t = 2 * pi * i / 1000 + random.uniform(-0.001, 0.001)
    end = 1.53 + 0.47 * sin(t)
    points = []
    for j in range(24):
        q = j / 23
        phi = end * (1 - q) + 0.10 * q
        theta = t + 0.32 * sin(q * pi)
        p0 = scalp(phi, theta, 0.0033)
        points.append((*p0, max(0.07, sin(q * pi) ** 0.35)))
    tube(
        "Swept hair strand",
        points,
        random.uniform(0.00010, 0.00025),
        hairmats[random.choices(range(5), [4, 3, 2, 3, 1])[0]],
        1,
    )
partmat = material("Natural scalp part", (0.30, 0.17, 0.105), 0.86)
tube(
    "Soft side part",
    [(*scalp(phi, -pi / 2 + 0.15, 0.0029), 0.55) for phi in np.linspace(0.96, 0.10, 70)],
    0.00075,
    partmat,
    2,
)
for i in range(48):
    t = -pi / 2 + random.uniform(-1.2, 1.2)
    end = 1.53 + 0.47 * sin(t)
    pts = []
    for j in range(8):
        q = j / 7
        phi = end + 0.025 * (1 - q)
        p0 = scalp(phi, t + 0.005 * sin(q * pi), 0.0021)
        pts.append((*p0, max(0.04, q)))
    tube("Fine irregular hairline", pts, 0.00022, hairmats[i % 4], 1)
# Three interwoven strands in an understated low bun at the nape.
bun_y = scalp(pi / 2, pi / 2)[1] + 0.018
ellipsoid("Bun • core", (0, bun_y, 1.592), (0.045, 0.031, 0.044), hairmats[0])
for strand in range(3):
    for line in range(12):
        pts = []
        for j in range(140):
            t = j / 139 * 2 * pi * 2.2
            r = 0.013 + 0.027 * j / 139
            phase = t * 6 + strand * 2 * pi / 3
            off = 0.004 * cos(phase) + line * 0.00035
            pts.append(
                (
                    (r + off) * cos(t),
                    bun_y
                    + 0.031 * math.sqrt(max(0.04, 1 - ((r + off) / 0.047) ** 2))
                    + 0.002
                    + 0.001 * sin(phase),
                    1.59 + (r + off) * sin(t),
                    0.4 + 0.6 * sin(j / 139 * pi) ** 0.3,
                )
            )
        tube("Woven bun strand", pts, 0.0011, hairmats[(strand + line) % 4], 2)
# Wisps are fine enough to soften the silhouette rather than forming solid spikes.
for side in [-1, 1]:
    for i in range(9):
        pts = []
        for j in range(25):
            q = j / 24
            pts.append(
                (
                    side * (0.067 + 0.004 * sin(q * 5 + i) + i * 0.0004),
                    -0.009 + 0.034 * q,
                    1.625 - 0.105 * q,
                    1 - q * 0.93,
                )
            )
        tube("Loose temple wisp", pts, 0.00032, hairmats[i % 4], 1)
# Small bronze wheat pin, an understated personal mark.
ellipsoid("Wheat pin disc", (-0.075, -0.005, 1.63), (0.007, 0.0025, 0.009), brass)
# Store only the character in the GLB, using real geometry for curves and applied modifiers.
# Convert all filaments together to avoid one dependency-graph rebuild per hair.
bpy.ops.object.select_all(action="DESELECT")
curves = [o for o in collection.objects if o.type == "CURVE"]
for o in curves:
    o.select_set(True)
if curves:
    bpy.context.view_layer.objects.active = curves[0]
    bpy.ops.object.convert(target="MESH")
bpy.ops.object.select_all(action="DESELECT")
for o in list(collection.objects):
    if o.type in {"MESH", "CURVE"}:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        for mod in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
        # Strip unreferenced anatomy/helper vertices from partial clothing meshes.
        if o in [body, shirt, boots]:
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.mesh.delete_loose()
            bpy.ops.object.mode_set(mode="OBJECT")
        o.select_set(False)
# Join filament geometry by material, keeping source categories in mesh names before joining.
for index, mat in enumerate(hairmats):
    items = [
        o
        for o in collection.objects
        if o.type == "MESH" and len(o.data.materials) == 1 and o.data.materials[0] == mat
    ]
    if len(items) > 1:
        for o in items:
            o.select_set(True)
        bpy.context.view_layer.objects.active = items[0]
        bpy.ops.object.join()
        bpy.context.object.name = "Hair • chestnut tone " + str(index)
        bpy.ops.object.select_all(action="DESELECT")
# Export in metres, Y-up. The same GLB is used in the browser review.
for o in collection.objects:
    o.select_set(True)
export = ROOT / "public/assets/characters/benchmark/dora.glb"
export.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(export),
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_extras=True,
    export_animations=False,
    export_image_format="AUTO",
)
bpy.ops.object.select_all(action="DESELECT")
stats = {
    "objects": len(collection.objects),
    "triangles": sum(
        sum(len(p.vertices) - 2 for p in o.data.polygons)
        for o in collection.objects
        if o.type == "MESH"
    ),
    "height_m": 1.70,
    "glb_bytes": export.stat().st_size,
    "rigged": False,
    "purpose": "Single-villager art approval; not rolled out to the live cast",
}
(OUT / "model-info.json").write_text(json.dumps(stats, indent=2))
print("DORA_STATS", json.dumps(stats), flush=True)
# A restrained neutral studio; character lights do not get exported with the model.
scene.render.engine = "CYCLES"
scene.cycles.samples = 20 if args.draft else 64
scene.cycles.use_denoising = False
scene.world.color = (0.15, 0.15, 0.15)
world = scene.world
world.use_nodes = True
world.node_tree.nodes.get("Background").inputs[0].default_value = (0.22, 0.24, 0.27, 1)
world.node_tree.nodes.get("Background").inputs[1].default_value = 0.45
floor = material("Studio floor", (0.055, 0.064, 0.070), 0.9)
bpy.ops.mesh.primitive_plane_add(size=200)
plane = bpy.context.object
plane.name = "Studio floor"
plane.data.materials.append(floor)


def light(name, loc, power, color, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy = power
    data.color = color
    data.shape = "DISK"
    data.size = size
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 1.25)) - o.location).to_track_quat("-Z", "Y").to_euler()


light("Neutral softbox", (-2, -3, 3.2), 170, (1, 0.91, 0.82), 2.2)
light("Cool fill", (2, -1, 2.2), 85, (0.75, 0.84, 1), 2)
light("Hair separator", (1, 2, 2.7), 190, (1, 0.85, 0.65), 1.4)
camdata = bpy.data.cameras.new("Review camera")
cam = bpy.data.objects.new("Review camera", camdata)
scene.collection.objects.link(cam)
scene.camera = cam
camdata.type = "ORTHO"
camdata.lens = 72
scene.view_settings.view_transform = "AgX"
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.render.resolution_percentage = 100
notes = bpy.data.texts.new("READ ME • Dora approval model")
notes.write((ROOT / "public/assets/characters/benchmark/LICENSE.txt").read_text())
# Open the editable source on the character, with a usable full-figure camera.
cam.location = (0.9, -3.2, 1.6)
cam.rotation_euler = (Vector((0, 0, 0.88)) - cam.location).to_track_quat("-Z", "Y").to_euler()
camdata.ortho_scale = 1.96
scene.render.resolution_x, scene.render.resolution_y = 1000, 1400
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            region = area.spaces.active.region_3d
            region.view_location = (0, 0, 0.88)
            region.view_distance = 2.8
            region.view_rotation = cam.rotation_euler.to_quaternion()
            area.spaces.active.shading.type = "MATERIAL"
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "dora-source.blend"))
views = [
    ("portrait", (0.72, -2.5, 1.62), (0, -0.005, 1.565), 0.47, 1200, 1400),
    ("full", (0.9, -3.2, 1.6), (0, 0, 0.88), 1.96, 1000, 1400),
    ("front", (0, -3, 1.1), (0, 0, 0.87), 1.94, 1000, 1400),
    ("side", (3, -0.08, 1.1), (0, 0, 0.87), 1.94, 1000, 1400),
    ("back", (0.5, 3, 1.3), (0, 0, 0.87), 1.94, 1000, 1400),
]
if args.draft:
    views = views[:2]
for name, pos, target, ortho, w, h in views:
    cam.location = pos
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    camdata.ortho_scale = ortho
    scene.render.resolution_x = w if not args.draft else w // 2
    scene.render.resolution_y = h if not args.draft else h // 2
    scene.render.filepath = str(OUT / (name + ".png"))
    bpy.ops.render.render(write_still=True)
    print("DORA_RENDER", name, flush=True)
