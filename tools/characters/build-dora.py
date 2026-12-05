"""Dora: isolated, authored character art benchmark. Blender 4.3+.
blender -b -t 4 --python tools/characters/build-dora.py -- --out /workspace/work/villager-review
Uses CC0 MakeHuman anatomy/expression targets and Elvaerwyn's CC0 braid asset.
Reference-led face, fitted braid, layered workwear and PBR maps made with free tools.
Not a replacement for the live NPC rig: approval precedes retopology/animation.
"""

import bpy, math, random, json, sys, argparse
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from math import sin, cos, pi, exp

random.seed(71)
sys.path.insert(0, str(Path(__file__).resolve().parent))
ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets-src/characters/dora"
a = argparse.ArgumentParser()
a.add_argument("--out", default=str(ROOT / "screenshots/dora"))
a.add_argument("--draft", action="store_true")
a.add_argument(
    "--skip-renders", action="store_true", help="Save source and export without offline renders"
)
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


import numpy as np
from types import SimpleNamespace
from dora_surfaces import make_surfaces, paint_skin
from dora_pose import arm_pose, settle_pose
from dora_costume import build_costume
from dora_hair import build_hair

rng = np.random.default_rng(71)
globals().update(make_surfaces(SRC, TEX, image_texture, material))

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
for target, w in [("caucasian-female-young.target", 0.65), ("caucasian-female-old.target", 0.35)]:
    for line in (SRC / target).read_text().splitlines():
        s = line.split()
        if s and not s[0].startswith("#"):
            V[int(s[0])] += w * np.array(list(map(float, s[1:])))
# CC0 anatomy/expression targets shape the approved broad, expressive face.
for item in json.loads((SRC / "morphs/recipe.json").read_text()):
    for line in (SRC / "morphs" / item["file"]).read_text().splitlines():
        fields = line.split()
        if fields and not fields[0].startswith("#"):
            V[int(fields[0])] += item["weight"] * np.array(list(map(float, fields[1:])))
original = V.copy()
scale = 1.70 / (7.8391 + 8.1921)
V = np.stack([V[:, 0] * scale, -V[:, 2] * scale, (V[:, 1] + 8.1921) * scale], axis=1)
V = arm_pose(V, groups)
bodyfaces = groups["body"]
skin.node_tree.nodes["Complexion"].image = paint_skin(SRC, TEX, V, bodyfaces, uvs)
visible_skin = [
    (f, t)
    for f, t in bodyfaces
    if original[f].mean(0)[1] > 4.65 or abs(original[f].mean(0)[0]) > 2.70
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


shirt, boots = build_costume(SimpleNamespace(**globals()))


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
        0.10 + 0.035 * fib + 0.05 * (1 - rr),
        0.06 + 0.025 * fib + 0.025 * (1 - rr),
        0.022 + 0.012 * fib,
    ],
    -1,
)
iris[:, :, :3] *= (1 - 0.6 * np.clip((rr - 0.83) / 0.17, 0, 1))[..., None]
iris[rr < 0.37, :3] = 0.004
iris[:, :, 3] = 1
irisimg = image_texture(
    "Hazel iris • radial fibres", iris.astype("float32").ravel(), I, TEX / "iris.png"
)
eye = material("Warm sclera", (0.42, 0.40, 0.34), 0.26)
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
    # A small shared gaze turn meets the portrait camera while preserving the
    # spherical iris surface and its UVs.
    gaze = -0.27
    for k, p0 in enumerate(pts):
        dx, dy = p0[0] - c[0], p0[1] - c[1]
        pts[k] = (
            c[0] + dx * cos(gaze) - dy * sin(gaze),
            c[1] + dx * sin(gaze) + dy * cos(gaze),
            p0[2],
        )
    mesh("Eye " + side + " • iris", pts, fs, irismat, [[uv[k] for k in f] for f in fs])
    # Separate brows comprised of short directional hairs, following the forehead surface.
    sign = 1 if side == "l" else -1
    for i in range(80):
        t = i / 79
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
            0.00020,
            hairmats[i % 4],
            1,
        )

build_hair(SimpleNamespace(**globals()))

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
settle_pose(collection)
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
scene.cycles.samples = 24 if args.draft else 96
scene.cycles.use_denoising = False
scene.world.color = (0.15, 0.15, 0.15)
world = scene.world
world.use_nodes = True
world.node_tree.nodes.get("Background").inputs[0].default_value = (0.16, 0.18, 0.20, 1)
world.node_tree.nodes.get("Background").inputs[1].default_value = 0.32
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


light("Neutral softbox", (-2, -3, 3.2), 210, (1, 0.93, 0.85), 1.6)
light("Cool fill", (2, -1, 2.2), 65, (0.75, 0.84, 1), 2)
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
cam.location = (-0.9, -3.2, 1.6)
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
    ("portrait", (-0.72, -2.5, 1.62), (0, -0.005, 1.565), 0.47, 1200, 1400),
    ("full", (-0.9, -3.2, 1.6), (0, 0, 0.88), 1.96, 1000, 1400),
    ("front", (0, -3, 1.1), (0, 0, 0.87), 1.94, 1000, 1400),
    ("side", (3, -0.08, 1.1), (0, 0, 0.87), 1.94, 1000, 1400),
    ("back", (0.5, 3, 1.3), (0, 0, 0.87), 1.94, 1000, 1400),
]
if args.draft:
    views = views[:2]
if args.skip_renders:
    views = []
for name, pos, target, ortho, w, h in views:
    cam.location = pos
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
    camdata.ortho_scale = ortho
    scene.render.resolution_x = w if not args.draft else w // 2
    scene.render.resolution_y = h if not args.draft else h // 2
    scene.render.filepath = str(OUT / (name + ".png"))
    bpy.ops.render.render(write_still=True)
    print("DORA_RENDER", name, flush=True)
