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
link(mix.outputs[0], p["Base Color"])
p["Subsurface Weight"].default_value = 0.07
p["Subsurface Scale"].default_value = 1.6
grain(skin, 660, 0.34, 0.18)


# Shared unrigged hm08 and macro targets only. Work in mm relative to orbital centers.
def anatomy():
    src = root / "assets-src/characters"
    v = []
    faces = []
    group = ""
    for line in open(src / "dora/base.obj"):
        a = line.split()
        if not a:
            continue
        if a[0] == "v":
            v.append(list(map(float, a[1:4])))
        if a[0] == "g":
            group = a[1]
        if group == "body" and a[0] == "f":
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
    faces = [f for f in faces if min(v[f, 1]) > -166]
    indices = sorted(set(sum(faces, [])))
    idx = {i: j for j, i in enumerate(indices)}
    verts = []
    uv = []
    coverage = []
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
        cheek = g(z + 28, 24) * g(a - 45, 17)
        jaw = g(z + 88, 31) * g(a - 44, 27)
        smile = g(a - 26, 12) * g(z + 73, 10)
        X = x + front * (
            copysign(3.7 * jaw + 2 * cheek + 0.9 * eye, x)
            + 1.1 * g(x, 12) * g(z + 35, 24)
        )
        D = d + front * (
            3.3 * cheek
            + 3 * g(z + 105, 22) * g(x, 33)
            - 2 * smile
            - 2 * g(z + 41, 14) * g(x, 20)
            + 1.6 * g(z - 12, 10) * g(a - 29, 24)
        )
        Z = z + front * (
            smile * (2.6 + 0.06 * x)
            + eye * (z + 2) * (-0.105)
            + 0.75 * g(z - 11, 12) * g(x - 28, 15)
        )
        verts.append((X, -D, Z))
    o = mesh(
        "Wayfarer | facial planes", verts, [[idx[i] for i in f] for f in faces], skin
    )
    lay = o.data.uv_layers.new()
    for l in o.data.loops:
        lay.data[l.index].uv = uv[l.vertex_index]
    o.data.attributes.new("Coverage", "FLOAT", "POINT").data.foreach_set(
        "value", coverage
    )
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
                0.54
                + 0.22 * sin(101 * t + 0.6 * r)
                + 0.18 * sin(63 * t - 0.3 * r)
                + U(-0.12, 0.12)
            )
            colors.append(
                (
                    0.003 + k * q * (0.125 + 0.16 * g(r - 3, 1)),
                    0.002 + k * q * 0.127,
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
    o = obj(name, d)
    aim(o, loc, (0, 0, 0))
    return o


catch = light("Eye light", (-92, -405, 80), 0.145, 39, (1, 0.97, 0.9))
key = light("Window", (-340, -440, 380), 5, 370, (1, 0.86, 0.74))
rim = light("Sun", (270, 140, 220), 4, 200, (1, 0.65, 0.34))
fill = light("Bounce", (300, -350, 45), 1.6, 310, (0.72, 0.86, 1))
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
                (x, -5 + 52 * f * f, 67 - 16 * f),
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
        y = 39 + j * 7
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
        length = U(3, 9) if lip else U(3, 13)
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
            U(0.046, 0.11),
        )
    for i in range(510):
        x = U(11, 57)
        z = 10 + 5 * sin((x - 11) / 44 * pi) + U(-4, 4)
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
            pts.append(
                (
                    xc + (xr + w) * sin(t),
                    yc - (yr + w) * cos(t),
                    z + 2 * w + 7 * sin(3 * t) - 9 * cos(t),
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
        (-142, 69, 69, 0, 76),
        (-120, 67, 66, 0, 74),
        (-113, 71, 68, 0, 73),
    ],
    linen,
)
collar(
    "Tunic",
    [
        (-259, 310, 155, 0, 75),
        (-215, 247, 147, 0, 75),
        (-185, 204, 134, 0, 78),
        (-157, 125, 107, 0, 77),
        (-137, 84, 82, 0, 75),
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
    d_object = next(o for o in scene.objects if o.data == d)
    # Keep face hair fixed. Compress only the upper silhouette.
    for spline in d.splines:
        if len(spline.points) < 20:
            continue
        for point in spline.points:
            point.co.z -= max(0, point.co.z - 65) * 0.15
scene.world.use_nodes = True
nodes = scene.world.node_tree
bg = nodes.nodes.get("Background")
bg.inputs[0].default_value = (0.105, 0.145, 0.2, 1)
bg.inputs[1].default_value = 0.35
scene.cycles.sample_clamp_indirect = 2


def render(name, angle):
    t = radians(angle)
    aim(cam, (788 * sin(t), 50 - 788 * cos(t), 19), (0, 50, -9))
    scene.render.filepath = str(dest / (name + ".png"))
    B.ops.render.render(write_still=True)


aim(cam, (-241, -700, 19), (0, 50, -9))
B.ops.file.pack_all()
scene.render.filepath = "//wayfarer.png"
B.ops.wm.save_as_mainfile(filepath=str(dest / "Wayfarer.blend"), compress=True)
render("Portrait", -18)
scene.render.resolution_x = scene.render.resolution_y = round(size * 0.78)
scene.cycles.samples = max(6, samples // 2)
render("Front", 0)
key.data.energy = 2.3e6
fill.data.energy = 4.5e6
rim.data.color = (1, 0.85, 0.74)
render("Profile", 73)
