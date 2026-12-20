"""Blender 4.3 background build: blender -b -P tools/characters/portrait.py -- DEST [size] [samples]"""

import bpy as B, numpy as np, random, sys
from pathlib import Path
from math import copysign, cos, exp, pi, radians, sin, sqrt
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index("--") + 1 :]
dest = Path(args[0]).resolve()
dest.mkdir(exist_ok=True, parents=True)
size = int(args[1]) if len(args) > 1 else 900
samples = int(args[2]) if len(args) > 2 else 36
random.seed(118)
U = random.uniform
B.ops.wm.read_factory_settings(use_empty=True)
scene = B.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = samples
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = False
scene.render.resolution_x = scene.render.resolution_y = size
scene.render.resolution_percentage = 100
scene.unit_settings.scale_length = 0.001
scene.world = B.data.worlds.new("Sky")
scene.world.color = (0.18, 0.21, 0.29)
scene.view_settings.look = "AgX - Medium High Contrast"


def obj(name, data):
    o = B.data.objects.new(name, data)
    scene.collection.objects.link(o)
    return o


def material(name, c, r=0.5):
    m = B.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*c, 1)
    p.inputs["Roughness"].default_value = r
    return m


def shader(m):
    n = m.node_tree
    return n.nodes.new, n.links.new, n.nodes.get("Principled BSDF").inputs


def grain(m, scale, strength, depth):
    new, link, p = shader(m)
    noise = new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = 2
    bump = new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = depth
    link(noise.outputs[0], bump.inputs["Height"])
    link(bump.outputs[0], p["Normal"])


def mesh(name, verts, faces, mat):
    d = B.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    d.update()
    o = obj(name, d)
    d.materials.append(mat)
    d.polygons.foreach_set("use_smooth", [True] * len(faces))
    return o


def smooth(o, n=2):
    m = o.modifiers.new("Surface", "SUBSURF")
    m.levels = n
    m.render_levels = n


def clamp(x):
    return max(0, min(1, x))


def g(x, s):
    return exp(-((x / s) ** 2))


skin = material("Sun and freckles", (0.49, 0.203, 0.109), 0.52)
new, link, p = shader(skin)
tex = new("ShaderNodeTexImage")
tex.image = B.data.images.load(
    str(root / "assets-src/characters/portrait/complexion.png")
)
tex.extension = "EXTEND"
attr = new("ShaderNodeAttribute")
attr.attribute_name = "Coverage"
mix = new("ShaderNodeMixRGB")
mix.inputs[1].default_value = (0.46, 0.191, 0.106, 1)
link(attr.outputs["Fac"], mix.inputs[0])
link(tex.outputs[0], mix.inputs[2])
# Root pigment follows the skull beneath the full strand groom.
roots = new("ShaderNodeAttribute")
roots.attribute_name = "Roots"
undercoat = new("ShaderNodeMixRGB")
undercoat.inputs[2].default_value = (0.023, 0.008, 0.004, 1)
link(roots.outputs["Fac"], undercoat.inputs[0])
link(mix.outputs[0], undercoat.inputs[1])
link(undercoat.outputs[0], p["Base Color"])
p["Subsurface Weight"].default_value = 0.07
p["Subsurface Scale"].default_value = 1.6
grain(skin, 660, 0.24, 0.14)


# Shared unrigged hm08 and macro targets only. Work in mm relative to orbital centers.
def register(vertices):
    """Regularized multi-view fit in millimetres using annotated feature centers."""
    # Source cage XYZ, front uv, profile uv, three-quarter uv. Image coordinates
    # use a top-left origin. Bilateral pairs share the visible side's measurements.
    marks = [
        ((0, -27, 20), (635, 407), (143, 310), (1160, 309)),
        ((0, -25, 0), (635, 526), (155, 371), (1160, 375)),
        ((0, -36, -21), (642, 635), (114, 438), (1134, 439)),
        ((0, -44, -40), (646, 750), (73, 504), (1115, 511)),
        ((0, -39, -49), (644, 800), (110, 543), (1159, 553)),
        ((16, -32, -44), (738, 754), (182, 512), (1244, 520)),
        ((0, -34, -68), (642, 884), (119, 600), (1167, 604)),
        ((0, -34, -71), (643, 905), (135, 615), (1176, 619)),
        ((0, -32, -78), (644, 941), (125, 638), (1170, 636)),
        ((26, -23, -70), (795, 904), (210, 616), (1295, 619)),
        ((0, -33, -103), (641, 1100), (115, 742), (1114, 745)),
        ((0, -16, -117), (640, 1170), (173, 792), (1170, 793)),
        ((41, -7, -94), (878, 1044), (250, 779), (1380, 762)),
        ((61, 44, -83), (963, 980), (473, 688), (1497, 689)),
        ((67, 15, -30), (1003, 672), (328, 482), (1467, 487)),
        ((51, -13, -26), (920, 657), (259, 470), (1374, 468)),
        ((47, -16, 39), (900, 304), (207, 223), (1368, 219)),
        ((84, 83, -48), (1073, 801), (529, 550), (1568, 552)),
    ]
    # Approximate weak-perspective cameras calibrated to the orbital plane.
    proj = np.array(
        [[1, 0, 0], [0, 0, -1], [0, 1, 0], [0, 0, -1], [0.81, 0.586, 0], [0, 0, -1]]
    )
    origin = np.array([635, 516, 231, 368, 1238, 368])
    scale = np.array([5.54, 5.54, 3.66, 3.66, 3.66, 3.66])
    anchors = []
    offsets = []
    for source, *views in marks:
        target = (np.ravel(views) - origin) / scale
        # Soft constraint on the authored base to absorb inconsistent projections.
        delta = np.linalg.solve(
            proj.T @ proj + 0.48 * np.eye(3), proj.T @ (target - proj @ source)
        )
        if source[0] == 0:
            delta[0] = 0
        for sign in ([1, -1] if source[0] else [1]):
            anchors.append(np.array(source) * [sign, 1, 1])
            offsets.append(np.clip(delta, -6, 6) * [sign, 1, 1])
    for x in (-46, -32, -18, 18, 32, 46):
        anchors.append((x, -17, -2))
        offsets.append((0, 0, 0))
    anchors = np.array(anchors)

    def basis(x):
        dist = np.sum((x[:, None, :] - anchors) ** 2, axis=2)
        return np.exp(-dist / (2 * 22**2))

    weights = np.linalg.solve(basis(anchors) + 0.16 * np.eye(len(anchors)), offsets)
    # Preserve eyelid contact, bring the angle up and free the under-chin plane.
    v = np.array(vertices)
    x, y, z = v.T
    lids = np.exp(
        -(((abs(x) - 32) / 18) ** 4) - ((z + 2) / 12) ** 4 - ((y + 17) / 20) ** 4
    )
    v += basis(v) @ weights * (1 - lids[:, None])
    v[:, 0] *= 1 - 0.10 * np.exp(-(((z + 113) / 26) ** 2) - ((y - 57) / 36) ** 2)
    v[:, 2] += 5 * np.exp(-(((z + 106) / 18) ** 2) - ((y - 44) / 46) ** 2)
    # Keep the tip slightly raised and soften the dorsal hump.
    nose = np.exp(-((x / 17) ** 2) - ((z + 36) / 19) ** 2) * np.clip(
        (-y - 21) / 15, 0, 1
    )
    v[:, 1] += 3.2 * nose
    v[:, 2] += 2.5 * nose
    return v.tolist()


def bake_skin(o, loops, front_uv):
    """Blend bilateral profile and frontal projections into the native seam layout."""
    m = o.data
    atlas = m.uv_layers.new(name="Head")
    front = m.uv_layers.new(name="Front")
    side = m.uv_layers.new(name="Profile")
    oblique = m.uv_layers.new(name="Oblique")
    temple = m.attributes.new("Temple", "FLOAT", "POINT")
    for v in m.vertices:
        x, y, z = v.co
        temple.data[v.index].value = (
            clamp((abs(x) - 51) / 10)
            * clamp((49 - y) / 25)
            * clamp((y + 10) / 17)
            * clamp((z + 46) / 32)
            * clamp((47 - z) / 26)
        )
    atlas, front, side, oblique = list(m.uv_layers)
    for l in m.loops:
        i = l.vertex_index
        x, y, z = m.vertices[i].co
        atlas.data[l.index].uv = loops[l.index]
        front.data[l.index].uv = front_uv[i]
        # The oblique reference gives continuous detail from the lateral orbit
        # to the sideburn. Blend out before reaching the mirrored brow scar.
        oblique.data[l.index].uv = (
            (1238 + 3.66 * (0.81 * abs(x) + 0.586 * y)) / 1774,
            1 - (368 - 3.66 * z) / 887,
        )
        # Keep the profile eye and brow out of the temple projection.
        shift = clamp((54 - y) / 54) * g(z - 4, 22) * 93
        side.data[l.index].uv = (
            (231 + 3.66 * y + shift) / 1774,
            1 - (368 - 3.66 * z) / 887,
        )
    m.uv_layers.active_index = 0
    atlas.active_render = True
    new, link, p = shader(skin)
    nodes = skin.node_tree.nodes

    def project(image, name):
        coord = new("ShaderNodeUVMap")
        coord.uv_map = name
        link(coord.outputs[0], image.inputs[0])

    project(tex, "Front")
    lateral = new("ShaderNodeTexImage")
    lateral.image = B.data.images.load(
        str(root / "assets-src/characters/portrait/angles.png")
    )
    project(lateral, "Profile")
    blend = new("ShaderNodeMixRGB")
    weight = new("ShaderNodeAttribute")
    weight.attribute_name = "Side"
    link(weight.outputs["Fac"], blend.inputs[0])
    link(mix.outputs[0], blend.inputs[1])
    link(lateral.outputs[0], blend.inputs[2])
    quarter = new("ShaderNodeTexImage")
    quarter.image = lateral.image
    project(quarter, "Oblique")
    edge = new("ShaderNodeMixRGB")
    mask = new("ShaderNodeAttribute")
    mask.attribute_name = "Temple"
    link(mask.outputs["Fac"], edge.inputs[0])
    link(blend.outputs[0], edge.inputs[1])
    link(quarter.outputs[0], edge.inputs[2])
    # Bake only diffuse pigment. Keep root tint, bump and light response live.
    output = nodes.get("Material Output")
    emit = new("ShaderNodeEmission")
    link(edge.outputs[0], emit.inputs[0])
    link(emit.outputs[0], output.inputs[0])
    target = new("ShaderNodeTexImage")
    target.image = B.data.images.new("Wayfarer skin", 3072, 3072, alpha=False)
    target.image.generated_color = (0.43, 0.19, 0.10, 1)
    nodes.active = target
    o.select_set(True)
    B.context.view_layer.objects.active = o
    scene.render.bake.use_clear = False
    scene.render.bake.margin_type = "EXTEND"
    scene.cycles.samples = 2
    B.ops.object.bake(type="EMIT", margin=12)
    scene.cycles.samples = samples
    target.image.pack()
    link(target.outputs[0], undercoat.inputs[1])
    link(nodes.get("Principled BSDF").outputs[0], output.inputs[0])
    # Remove temporary projection nodes and images from the shipped scene.
    keep = set()

    def walk(n):
        keep.add(n)
        for inp in n.inputs:
            for edge in inp.links:
                walk(edge.from_node)

    walk(output)
    for node in list(nodes):
        if node not in keep:
            nodes.remove(node)
    for image in list(B.data.images):
        if image.name in ("angles.png", "complexion.png"):
            B.data.images.remove(image)
    for name in ("Oblique", "Profile", "Front"):
        m.uv_layers.remove(m.uv_layers[name])
    target.location = (-680, 360)


def anatomy():
    src = root / "assets-src/characters"
    v = []
    native = []
    corners = []
    faces = []
    group = ""
    for line in open(src / "dora/base.obj"):
        a = line.split()
        if not a:
            continue
        if a[0] == "v":
            v.append(list(map(float, a[1:4])))
        if a[0] == "vt":
            native.append(tuple(map(float, a[1:3])))
        if a[0] == "g":
            group = a[1]
        if group == "body" and a[0] == "f":
            corners.append([native[int(t.split("/")[1]) - 1] for t in a[1:]])
            faces.append([int(t.split("/")[0]) - 1 for t in a[1:]])
    v = np.array(v)
    for name, w in [
        ("caucasian-male-young", 0.87),
        ("caucasian-male-old", 0.13),
        ("universal-male-young-maxmuscle-averageweight", 0.47),
    ]:
        a = np.loadtxt(src / "wayfarer" / (name + ".target"))
        v[a[:, 0].astype(int)] += a[:, 1:] * w
    body = v[np.unique(faces)]
    v[:, 1] -= body[:, 1].min()
    v = v * (1840 / np.ptp(body[:, 1])) - [0, 1725, 136]
    loops = [
        uv for f, corner in zip(faces, corners) if min(v[f, 1]) > -166 for uv in corner
    ]
    faces = [f for f in faces if min(v[f, 1]) > -166]
    indices = sorted(set(sum(faces, [])))
    idx = {i: j for j, i in enumerate(indices)}
    verts = []
    uv = []
    coverage = []
    root_mask = []
    profile = []
    for x, z, d in v[indices]:
        a = abs(x)
        front = clamp((d + 67) / 60)
        # Face landmarks, including fine registration at lid and lip margins
        eye = g(a - 32, 18) * g(z + 2, 10)
        u = (
            635
            + x * (5.44 + 0.81 * eye + 0.41 * g(z + 41, 14) * g(x, 18))
            + 9 * g(z + 45, 38)
        )
        h = 516 - z * 5.48 + 6 * g(z + 67, 13) + 2 * g(z + 40, 15)
        u += copysign(18 * clamp((a - 40) / 24) * clamp((d + 68) / 60), x)
        uv.append((u / 1254, 1 - h / 1254))
        coverage.append(
            clamp((d + 68) / 43)
            * clamp((122 - z) / 26)
            * clamp((z + 146) / 26)
            * clamp((548 - abs(u - 635)) / 76)
        )
        root_mask.append(
            max(clamp((z - 67) / 18), clamp((-d - 105) / 25) * clamp((z + 50) / 23))
        )
        # Crossfade below the cheekbone before frontal texels run parallel to the skin.
        profile.append(
            clamp((a - 39) / 19)
            * clamp((10 - d) / 24)
            * clamp((d + 107) / 21)
            * clamp((46 - z) / 29)
            * clamp((z + 115) / 28)
        )
        cheek = g(z + 28, 24) * g(a - 45, 17)
        # Carry the mandible from the broad chin to a high corner below each ear.
        angle = g(z + 87, 22) * g(a - 54, 18) * g(d + 36, 44)
        chin = g(z + 106, 19) * g(x, 32) * clamp((d + 28) / 32)
        jaw = g(z + 98, 21) * g(a - 35, 24)
        throat = g(z + 133, 25) * g(d + 43, 33)
        smile = g(a - 26, 12) * g(z + 73, 10)
        X = (
            x
            + copysign(5.7 * angle, x)
            + front
            * (
                copysign(6.5 * jaw + 3.6 * cheek + 0.9 * eye, x)
                + 1.1 * g(x, 12) * g(z + 35, 24)
            )
        )
        D = (
            d
            + 5.6 * chin
            - 11 * throat
            + front
            * (
                4.8 * cheek
                - 2.9 * g(z + 61, 17) * g(a - 42, 15)
                + 3 * g(z + 105, 22) * g(x, 33)
                - 2 * smile
                - 4.8 * g(z + 41, 14) * g(x, 20)
                + 1.6 * g(z - 12, 10) * g(a - 29, 24)
            )
        )
        Z = (
            z
            + 7 * throat
            + 4.5 * chin
            + 2.5 * angle
            + front
            * (
                smile * (4.35 + 0.084 * x)
                + eye * (z + 2) * (-0.19)
                + 1.9 * g(z - 11, 12) * g(x - 28, 15)
            )
        )
        verts.append((X, -D, Z))
    verts = register(verts)
    o = mesh(
        "Wayfarer | facial planes", verts, [[idx[i] for i in f] for f in faces], skin
    )
    o.data.attributes.new("Side", "FLOAT", "POINT").data.foreach_set("value", profile)
    o.data.attributes.new("Coverage", "FLOAT", "POINT").data.foreach_set(
        "value", coverage
    )
    o.data.attributes.new("Roots", "FLOAT", "POINT").data.foreach_set(
        "value", root_mask
    )
    bake_skin(o, loops, uv)
    smooth(o)
    return o


face = anatomy()


def sphere(name, loc, scale, m):
    B.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=40, location=loc)
    o = B.context.object
    o.name = name
    o.scale = scale
    o.data.materials.append(m)
    B.ops.object.shade_smooth()
    return o


white = material("Sclera", (0.205, 0.171, 0.141), 0.12)
dark = material("Pupil", (0.003, 0.001, 0.0008), 0.07)
iris = material("Hazel", (0.1, 0.075, 0.02), 0.09)
new, link, p = shader(iris)
at = new("ShaderNodeAttribute")
at.attribute_name = "Fiber"
link(at.outputs[0], p["Base Color"])
for sign in [-1, 1]:
    x = 32.3 * sign
    z = -1.45
    globe = sphere("Globe", (x, -2, z), (16.1, 15.45, 14.9), white)
    verts = []
    colors = []
    faces = []
    for j in range(17):
        r = 0.01 + j * 0.408
        for i in range(256):
            t = i * pi / 128
            k = clamp((r - 2.1) * 4) * clamp((6.34 - r) * 1.35)
            q = (
                0.45
                + 0.22 * sin(101 * t + 0.6 * r)
                + 0.18 * sin(63 * t - 0.3 * r)
                + U(-0.12, 0.12)
            )
            colors.append(
                (
                    0.003 + k * q * (0.125 + 0.16 * g(r - 3, 1)),
                    0.002 + k * q * 0.109,
                    0.001 + k * q * 0.041,
                    1,
                )
            )
            verts.append(
                (
                    x + r * cos(t),
                    -2 - 15.45 * sqrt(1 - (r / 14.95) ** 2) - 0.22,
                    z + r * sin(t),
                )
            )
            a = j * 256 + i
            b = j * 256 + (i + 1) % 256
            if j:
                faces.append((a - 256, a, b, b - 256))
    o = mesh("Iris | radial fibers", verts, faces, iris)
    o.data.color_attributes.new(
        name="Fiber", type="FLOAT_COLOR", domain="POINT"
    ).data.foreach_set("color", np.array(colors, dtype="f").ravel())
    sphere("Pupil", (x, -17.65, z), (2.38, 0.12, 2.38), dark)


def aim(o, loc, target):
    o.location = loc
    o.rotation_euler = (
        (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    )


def light(name, loc, w, s, color):
    d = B.data.lights.new(name, "AREA")
    d.energy = w * 1e6
    d.shape = "DISK"
    d.size = s
    d.color = color
    if name in ("Window", "Bounce"):
        d.specular_factor = 0.28
    o = obj(name, d)
    aim(o, loc, (0, 0, 0))
    return o


catch = light("Eye light", (-92, -405, 80), 0.087, 27, (1, 0.97, 0.9))
key = light("Window", (-240, -490, 315), 5.6, 340, (1, 0.86, 0.74))
rim = light("Sun", (135, 270, 295), 4.4, 250, (1, 0.65, 0.34))
fill = light("Bounce", (380, -270, 90), 2.5, 275, (0.72, 0.86, 1))
cam = obj("Portrait", B.data.cameras.new("85mm"))
cam.data.lens = 85
cam.data.clip_end = 4000
scene.camera = cam


# GROOM
# Tapered strand sets, one editable Curve per material.
def bundle(name, c, r=0.42):
    d = B.data.curves.new(name, "CURVE")
    d.dimensions = "3D"
    d.bevel_depth = 1
    d.bevel_resolution = 0
    d.resolution_u = 1
    m = material(name, c, r)
    m.node_tree.nodes.get("Principled BSDF").inputs[
        "Specular IOR Level"
    ].default_value = 0.23
    d.materials.append(m)
    obj(name, d)
    return d


def strand(d, points, width):
    s = d.splines.new("POLY")
    n = len(points)
    s.points.add(n - 1)
    s.points.foreach_set(
        "co", np.column_stack((points, np.ones(n))).astype("f").ravel()
    )
    s.points.foreach_set("radius", np.linspace(width, 0.012, n, dtype="f"))


hair = [
    bundle("Chestnut " + str(i), c)
    for i, c in enumerate(
        [
            (0.021, 0.008, 0.004),
            (0.048, 0.016, 0.006),
            (0.097, 0.036, 0.012),
            (0.19, 0.069, 0.024),
        ]
    )
]


def choose():
    return random.choices(hair, [48, 36, 14, 2])[0]


# Interpolate hand-shaped lock spines with cardinal splines.
def lock(guide, count, radius):
    P = np.array([guide[0], *guide, guide[-1]], float)
    t = np.linspace(0, len(guide) - 1.0001, 30)
    k = t.astype(int)
    u = (t - k)[:, None]
    a, b, c, d = [P[k + j] for j in range(4)]
    base = b + 0.5 * u * (
        c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))
    )
    T = t[:, None] / (len(guide) - 1)
    for i in range(count):
        w = U(0.1, 0.85) if i % 8 else U(0.85, 1.45)
        offsets = np.array([U(-1, 1) for _ in range(3)])
        shift = offsets + sin(pi * w) * 0.24 * np.sin(
            T * U(5, 10) + [U(0, 6) for _ in range(3)]
        )
        strand(
            choose(),
            base + shift * (1 - 0.83 * T**3) * radius * w,
            U(0.135, 0.29) if w < 0.82 else U(0.069, 0.16),
        )


for sign in [-1, 1]:

    def tuft(points, n, r):
        lock([(sign * x, y, z) for x, y, z in points], n, r)

    # Sweep from forehead to occiput, compress crown at temples.
    for j in range(15):
        f = j / 14
        x = -4 + 69 * f
        h = sqrt(1 - 0.73 * f * f)
        q = U(0, 6)
        tuft(
            [
                (x, -4 + 52 * f * f, 67 - 16 * f),
                (x + 5, -30 + 56 * f * f, 88 * h + q),
                (x + 16, -15 + 54 * f * f, 119 * h + q),
                (x + 9, 30, 132 * h + q),
                (x + 5, 75, 133 * h),
                (x + 15, 123, 105 * h),
                (x + 6, 155 - 22 * f, 68 * h),
                (x + U(-10, 8), 170 - 30 * f, 15),
                (x + 6, 160 - 34 * f, -26),
                (x + 12, 169 - 33 * f, -45),
            ],
            105,
            13,
        )
    for j in range(16):
        y = 55 + j * 6
        x = 82 - 34 * ((y - 70) / 100) ** 2
        z = U(68, 99) - max(0, y - 100) * 0.68
        end = U(-88, -56) if y > 74 else U(-38, -13)
        tuft(
            [
                (x - 17, y, z),
                (x + 4, y - 16, z - 8),
                (x + 14, y - 9, z - 34),
                (x + 6, y + 15, z - 53),
                (x + 10, y + 22, 0),
                (x + 3, y + 25, end * 0.7),
                (x + 12, y + 14, end),
                (x + 4, y + 5, end + 7),
            ],
            95,
            13,
        )
    for j in range(10):
        x = 7 * j
        tuft(
            [
                (x, 126, 70),
                (x + 12, 163 - x * 0.27, 46),
                (x + 4, 172 - x * 0.35, 4),
                (x + 13, 160 - x * 0.33, -36),
                (x + 10, 148 - x * 0.37, -79),
                (x + 21, 159 - x * 0.44, U(-89, -56)),
                (x + 32, 139 - x * 0.39, -88),
            ],
            90,
            14,
        )
    for j in range(6):
        y = j * 5
        tuft(
            [
                (48, y, 65),
                (68, y - 8, 67),
                (78, y - 8, 39),
                (72, y + 4, 19),
                (77, y + 20, -4),
                (74, y + 19, -15),
                (69, y + 13, -8),
            ],
            75,
            9,
        )
    tuft(
        [
            (26, 9, 98),
            (51, -27, 101),
            (75, -24, 78),
            (71, -29, 44),
            (61, -25, 29),
            (65, -21, 16),
        ],
        66,
        7,
    )
lock(
    [
        (-8, -8, 89),
        (-16, -44, 87),
        (-5, -50, 68),
        (-1, -42, 52),
        (-10, -35, 36),
        (-9, -34, 26),
    ],
    72,
    6,
)
lock(
    [(-12, -13, 89), (-34, -44, 88), (-57, -33, 57), (-55, -25, 40), (-47, -24, 34)],
    75,
    7,
)
# Short growth follows the evaluated skin, not the cage.
B.context.view_layer.update()
tree = BVHTree.FromObject(face, B.context.evaluated_depsgraph_get())
for s in [-1, 1]:
    for i in range(3900):
        x = U(0, 71)
        z = U(-123, -29)
        lip = abs(z + 59 + 0.33 * x) < 6 and x < 34
        if not lip and (
            z > -96 + 0.83 * x + U(-6, 6) or (x < 19 and z > U(-101, -88) and x > 6)
        ):
            continue
        hit, n, _, _ = tree.ray_cast((s * x, -100, z), (0, 1, 0))
        if hit is None or hit.y > 48 or n.z > 0.33:
            continue
        length = U(2, 6) if lip else U(1.4, 5)
        tangent = Vector((s * (0.69 if lip else U(-0.5, 0.45)), U(-0.1, 0.35), -1))
        tangent -= n * n.dot(tangent)
        strand(
            choose(),
            [
                hit
                + n * (sin(t * 2) * length * 0.24 - 0.2)
                + t * tangent * length
                + Vector((sin(t * 7) * 0.36, 0, 0))
                for t in (0, 0.25, 0.5, 0.75, 1)
            ],
            U(0.037, 0.073),
        )
    for i in range(260):
        x = U(11, 57)
        z = 10 + 5 * sin((x - 11) / 44 * pi) + U(-3, 3)
        if s == 1 and abs(x - 42 - 0.24 * (z - 14)) < 1.8:
            continue
        hit, n, _, _ = tree.ray_cast((s * x, -100, z), (0, 1, 0))
        if hit is None:
            continue
        strand(
            hair[0],
            [
                hit
                + n * (sin(t * 2.4) * 1.1 - 0.12)
                + Vector((s * t * 4, t * t, (3 if x < 30 else 1) * t - 2 * t * t))
                for t in (0, 0.3, 0.65, 1)
            ],
            0.083,
        )
    for i in range(100):
        a = U(-1, 1)
        x = s * (32.6 + 11.7 * a)
        z = 1.64 - 4.4 * a * a
        hit, n, _, _ = tree.ray_cast((x, -100, z), (0, 1, 0))
        if hit:
            strand(
                hair[0],
                [
                    hit + Vector((s * t * 1.9, -t * 2.5, t * t * 2.1 - 0.6 * t))
                    for t in (0, 0.4, 0.7, 1)
                ],
                0.086,
            )
# Crossing waves conceal the crown parting.
for i in range(8):
    x = i * 5 - 15
    lock(
        [
            (x - 12, -12, 66),
            (x - 7, -31, 93),
            (x + 11, -9, 118),
            (x + 13, 28, 132),
            (x - 6, 79, 134),
            (x + 9, 133, 99),
            (x + 16, 159, 53),
            (x, 164, 12),
        ],
        87,
        10,
    )
for sign in (-1, 1):
    for i in range(6):
        h = 4 * i
        lock(
            [
                (sign * 28, -6 + h, 93),
                (sign * 53, -32 + h, 85),
                (sign * 79, -27 + h, 63),
                (sign * 86, -11 + h, 37),
                (sign * 77, 5 + h, 25),
                (sign * 68, -3 + h, 34),
            ],
            44,
            6,
        )
    for i in range(9):
        y = 105 + i * 6
        lock(
            [
                (sign * 48, y, 29),
                (sign * 77, y, 10),
                (sign * 74, y, -29),
                (sign * 81, y - 12, -54),
                (sign * 69, y - 22, -66),
                (sign * 57, y - 12, -59),
            ],
            48,
            9,
        )
# Portrait collar and draped shoulder mass, separate from final equipment.
wool = material("Petrol wool", (0.016, 0.046, 0.071), 0.76)
linen = material("Flax", (0.45, 0.34, 0.23), 0.8)
moss = material("Moss twill", (0.063, 0.078, 0.035), 0.72)
for m in [linen, wool, moss]:
    grain(m, 300, 0.64, 0.67)


def collar(name, rows, m):
    pts = []
    faces = []
    for j, (z, xr, yr, xc, yc) in enumerate(rows):
        for i in range(192):
            t = i * pi / 96
            w = sin(13 * t + 0.08 * z) + 0.28 * sin(21 * t - 0.05 * z)
            x = xc + (xr + w) * sin(t)
            # Keep the folded inner return of the mantle under the shirt.
            tuck = 80 * clamp((82 - x) / 52) if m == moss else 0
            pts.append(
                (
                    x,
                    yc - (yr + w) * cos(t),
                    z + w + 4 * sin(3 * t) - 17 * cos(t) - tuck,
                )
            )
            if j:
                a = 192 * j + i
                b = 192 * j + (i + 1) % 192
                faces.append((a - 192, b - 192, b, a))
    o = mesh(name, pts, faces, m)
    smooth(o, 1)
    o.modifiers.new("Bound edge", "SOLIDIFY").thickness = 2


collar(
    "Undershirt",
    [
        (-247, 268, 147, 0, 86),
        (-198, 216, 127, 0, 80),
        (-150, 106, 100, 0, 81),
        (-142, 94, 104, 0, 93),
        (-120, 74, 91, 0, 95),
        (-113, 78, 88, 0, 96),
    ],
    linen,
)
collar(
    "Tunic",
    [
        (-259, 310, 155, 0, 75),
        (-215, 247, 147, 0, 75),
        (-185, 204, 134, 0, 78),
        (-157, 141, 126, 0, 92),
        (-137, 99, 112, 0, 97),
    ],
    wool,
)
collar(
    "Mantle",
    [
        (-231, 195, 154, 101, 74),
        (-192, 157, 146, 99, 77),
        (-157, 124, 117, 89, 77),
        (-139, 109, 108, 81, 80),
        (-124, 103, 95, 75, 81),
        (-122, 96, 93, 73, 85),
        (-145, 80, 75, 66, 84),
        (-208, 71, 75, 65, 82),
    ],
    moss,
)
for d in hair:

    # Keep face hair fixed. Compress only the upper silhouette.
    for spline in d.splines:
        if len(spline.points) < 20:
            continue
        for point in spline.points:
            p = point.co
            p.z -= max(0, p.z - 65) * 0.13
            # Old guides stopped inside the occipital bone (184 mm at the rear).
            p.y += 34 * clamp((p.y - 82) / 72) * g(p.x, 98)
            p.x += 5.5 * sin(0.084 * p.z + 0.055 * p.y) * clamp((abs(p.x) - 20) / 40)
# Layer offset S waves down the back with loose curling ends at the nape.
for i in range(29):
    x = (i - 14) * 5.2
    f = x / 74
    depth = 198 - 54 * f * f
    end = U(-111, -77) + 9 * f * f
    wave = U(7, 15) * (-1 if i % 3 == 0 else 1)
    lock(
        [
            (x * 0.45, 81, 97),
            (x * 0.62, 139, 113 - 31 * f * f),
            (x * 0.83 + wave, depth - 9, 78 - 19 * f * f),
            (x, depth + U(2, 10), 39),
            (x - wave, depth, 9),
            (x, depth - 7, -27),
            (x + wave, depth - 20, end + 22),
            (x, depth - 9, end),
            (x - wave, depth + 2, end + 6),
        ],
        68,
        10,
    )
# Broken curls frame the temples and loosen the frontal hairline.
for side in (-1, 1):
    for j in range(5):
        x = side * (44 + j * 6)
        lock(
            [
                (x * 0.49, 8, 83),
                (x * 0.72, -25, 106 - j * 3),
                (x, -44 + j * 4, 84),
                (x + side * 13, -39 + j * 4, 57),
                (x + side * 6, -35 + j * 4, 39 - j * 4),
                (x, -31 + j * 4, 46 - j * 4),
            ],
            39,
            6,
        )
    for j in range(7):
        y = 48 + j * 14
        lock(
            [
                (side * 66, y, 55),
                (side * 90, y - 20, 64),
                (side * 97, y - 10, 38),
                (side * 84, y + 7, 14),
                (side * 93, y + 17, -17 - j * 6),
                (side * 101, y + 5, -9 - j * 6),
            ],
            46,
            8,
        )

# Irregular ringlets break up the outline behind the ear and at the nape.
for side in (-1, 1):
    for i in range(13):
        u = i / 12
        y = 110 + 71 * u
        x = side * (78 - 38 * u**2)
        z = U(-94, -56) - 25 * u
        length = U(13, 25)
        lock(
            [
                (x * 0.81, y - 13, 46),
                (x + side * 10, y + 6, 21),
                (x + side * 14, y + 11, -9),
                (x - side * 4, y + 17, z + 36),
                (x + side * 4, y + 14, z + 8),
                (x + side * length, y + 3, z),
                (x + side * (length + 5), y - 8, z + 15),
                (x + side * (length - 3), y - 13, z + 19),
            ],
            42,
            6,
        )
    # Loose swoops alternate in front of and behind the temple.
    for i in range(5):
        y = -22 + 11 * i
        x = side * (62 + i * 4)
        lock(
            [
                (x * 0.43, y + 18, 87),
                (x * 0.66, y - 6, 106),
                (x + side * 12, y - 9, 86),
                (x + side * 20, y - 7, 62),
                (x + side * 7, y, 28),
                (x + side * 12, y + 18, 10),
                (x + side * 23, y + 23, 16),
                (x + side * 22, y + 15, 29),
            ],
            43,
            6,
        )

# Part strands around the helix and vary the phase of neighbouring waves.
for d in hair:
    for spline in d.splines:
        if len(spline.points) < 20:
            continue
        for pt in spline.points:
            p = pt.co
            fall = g(p.y - 84, 38) * g(p.z + 24, 46) * clamp((abs(p.x) - 58) / 12)
            p.z += 34 * fall
            p.y += 14 * fall
            p.x += (
                copysign(1, p.x)
                * clamp((abs(p.x) - 44) / 27)
                * 4
                * sin(0.12 * p.y + 0.135 * p.z)
            )
            p.y += clamp((p.z - 32) / 40) * clamp((28 - p.y) / 36) * 11
            temple = clamp((abs(p.x) - 41) / 32) * g(p.y - 13, 42) * g(p.z - 15, 38)
            p.z += 20 * temple
            p.y += 19 * temple
            p.x *= 1 - 0.068 * temple
            p.x += 5 * sin(0.119 * p.z + 0.046 * p.y) * clamp((p.y - 93) / 70)
            p.z += 4 * sin(0.131 * p.x + 0.021 * p.y) * clamp((p.y - 137) / 44)
scene.world.use_nodes = True
nodes = scene.world.node_tree
bg = nodes.nodes.get("Background")
bg.inputs[0].default_value = (0.105, 0.145, 0.2, 1)
bg.inputs[1].default_value = 0.35
scene.cycles.sample_clamp_indirect = 1.5
scene.cycles.sample_clamp_direct = 4


def render(name, angle):
    t = radians(angle)
    aim(cam, (788 * sin(t), 72 - 788 * cos(t), 4), (0, 72, -9))
    scene.render.filepath = str(dest / (name + ".png"))
    B.ops.render.render(write_still=True)


aim(cam, (788 * sin(radians(36)), 72 - 788 * cos(radians(36)), 4), (0, 72, -9))
B.ops.file.pack_all()
scene.render.filepath = "//wayfarer.png"
B.ops.wm.save_as_mainfile(filepath=str(dest / "Wayfarer.blend"), compress=True)
render("Portrait", 36)
scene.render.resolution_x = scene.render.resolution_y = round(size * 0.86)
scene.cycles.samples = max(6, round(samples * 0.65))
render("Front", 0)
render("Profile", 90)
aim(key, (310, 420, 380), (0, 85, 0))
key.data.energy = 6e6
aim(fill, (-250, 390, 110), (0, 130, 0))
fill.data.energy = 2.7e6
render("Rear", 180)
