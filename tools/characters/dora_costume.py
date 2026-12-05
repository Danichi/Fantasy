"""Reference-led layered workwear: real cloth surfaces, seams and useful props."""

import bpy, math
import numpy as np
from mathutils import Vector
from math import sin, cos, pi, exp


def build_costume(c):
    mesh, sub, solid, tube, ellipsoid = c.mesh, c.sub, c.solid, c.tube, c.ellipsoid

    def patch(name, fn, mat, nu=72, nv=50, thickness=0.002, closed=False):
        vs = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
        fs = []
        uv = []
        for j in range(nv):
            for i in range(nu):
                k = j * (nu + 1) + i
                fs.append((k, k + 1, k + nu + 2, k + nu + 1))
                uv.append(
                    (
                        (i / nu, j / nv),
                        ((i + 1) / nu, j / nv),
                        ((i + 1) / nu, (j + 1) / nv),
                        (i / nu, (j + 1) / nv),
                    )
                )
        o = mesh(name, vs, fs, mat, uv)
        sub(o)
        solid(o, thickness)
        return o

    def box(name, pos, size, mat, bevel=0.005):
        bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
        o = c.move(bpy.context.object)
        o.name = name
        o.scale = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        o.data.materials.append(mat)
        if bevel:
            b = o.modifiers.new("Soft worked edges", "BEVEL")
            b.width = bevel
            b.segments = 3
            n = o.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
        return o

    def outside(point, clearance=0.030):
        p = Vector(point)
        hit = c.bvh.find_nearest(p)
        if hit[0] is not None and (p - hit[0]).dot(hit[1]) < clearance:
            p = hit[0] + hit[1] * clearance
        return tuple(p)

    def helper(name):
        ids = {i for f, t in c.groups[name] for i in f}
        return Vector(c.V[list(ids)].mean(0))

    def torso(q, t, lift=0):
        top = 1.39 - 0.055 * max(0, -sin(t)) ** 3 - 0.025 * abs(cos(t)) ** 5
        z = 0.99 + (top - 0.99) * q
        center = Vector((0, -0.012, z))
        direction = Vector((cos(t), sin(t), 0))
        hit = c.bvh.ray_cast(center, direction)
        r = (hit[0] - center).length if hit[0] is not None else 0.145
        r += 0.026 + lift + 0.0015 * sin(t * 14 + q * 6) * sin(q * pi)
        limit = 0.19 - 0.026 * max(0, (q - 0.7) / 0.3)
        point = (max(-limit, min(limit, r * cos(t))), center.y + r * sin(t), z)
        # Radial fitting alone can cut through the blouse below the bust.
        # Keep the finished bodice outside its offset linen surface.
        clearance = Vector(outside(point, 0.036 + lift))
        weight = max(0, min(1, (1.34 - z) / 0.05))
        weight = weight * weight * (3 - 2 * weight)
        return tuple(Vector(point).lerp(clearance, weight))

    bodice = patch(
        "Teal bodice • fitted separate panels",
        lambda u, q: torso(q, u * 2 * pi),
        c.bodice,
        112,
        52,
        0.003,
    )
    # Blouse only beneath the wool and along the arms; exposed forearms use skin.
    shirt = c.garment(
        "Ivory linen • gathered rolled sleeves",
        lambda p: 0.7 < p[1] < 5.23 and abs(p[0]) < 3.23,
        c.linen,
        0.014,
        0.005,
    )
    for side in ["l", "r"]:
        elbow = helper("joint-" + side + "-elbow")
        shoulder = helper("joint-" + side + "-shoulder")
        axis = (elbow - shoulder).normalized()
        normal = axis.cross(Vector((0, 1, 0))).normalized()
        cross = axis.cross(normal).normalized()
        center = elbow - axis * 0.012

        def cuff(u, v):
            t = u * 2 * pi
            r = 0.047 + 0.003 * sin(v * pi * 3)
            p = center + axis * (v - 0.5) * 0.045 + normal * cos(t) * r + cross * sin(t) * r * 0.94
            return tuple(p)

        patch("Blouse • heavy rolled linen cuff", cuff, c.linen, 64, 14, 0.002)
        for v in [0.02, 0.98]:
            tube("Rolled cuff binding", [cuff(i / 80, v) for i in range(81)], 0.0015, c.thread, 2)
    for q in [0, 1]:
        tube(
            "Bodice bound neckline and waist",
            [torso(q, t, 0.0015) for t in np.linspace(0, 2 * pi, 180)],
            0.002,
            c.leather,
            2,
        )
    for t in [-2.40, -0.74, 0.65, 2.5]:
        tube(
            "Bodice panel topstitch",
            [torso(q, t, 0.001) for q in np.linspace(0.015, 0.99, 80)],
            0.00085,
            c.thread,
            2,
        )

    # Lacing rests on the real front of the wool, not on the skin below it.
    def face_at(x, z, lift=0.036):
        return c.front(x, z, lift)

    for x in [-0.023, 0.023]:
        tube(
            "Bodice lacing facing",
            [(x, face_at(x, z), z) for z in np.linspace(1.045, 1.32, 80)],
            0.0024,
            c.leather,
            2,
        )
    for i in range(8):
        z = 1.05 + i * 0.034
        for s in [-1, 1]:
            ellipsoid(
                "Bodice worn brass eyelet",
                (s * 0.023, face_at(s * 0.023, z, 0.040), z),
                (0.0028, 0.0013, 0.0028),
                c.brass,
            )
        if i < 7:
            for s in [-1, 1]:
                tube(
                    "Bodice crossed flax lacing",
                    [
                        (s * 0.023, face_at(s * 0.023, z, 0.043), z),
                        (0, face_at(0, z + 0.017, 0.045), z + 0.017),
                        (-s * 0.023, face_at(-s * 0.023, z + 0.034, 0.043), z + 0.034),
                    ],
                    0.0010,
                    c.thread,
                    2,
                )

    # Two layers of wool with irregular, load-bearing folds and a hitched side.
    def angle_delta(a, b):
        return math.atan2(sin(a - b), cos(a - b))

    def skirt_radius(q, t, under=False):
        q = max(0, min(1.2, q))
        r = 0.17 + (0.145 if not under else 0.125) * q**0.8
        folds = (0.006 + 0.022 * q) * sin(11 * t + 0.7 * sin(3 * t) + q * 0.8) + 0.005 * q * sin(
            19 * t + q
        )
        return r + folds

    def skirtpoint(u, q, under=False, lift=0):
        t = u * 2 * pi
        hitch = exp(-((angle_delta(t, -2.4) / 0.55) ** 2))
        hem = 0.18 if under else 0.245 + 0.105 * hitch + 0.012 * sin(t * 5 + 0.4)
        z = 0.995 - (0.995 - hem) * q
        r = skirt_radius(q, t, under) + lift
        return (r * cos(t), r * 0.80 * sin(t), z)

    patch(
        "Russet underskirt • visible lower layer",
        lambda u, q: skirtpoint(u, q, True),
        c.underskirt,
        128,
        60,
        0.003,
    )
    patch(
        "Olive skirt • gathered and hitched at one hip",
        lambda u, q: skirtpoint(u, q),
        c.green,
        160,
        64,
        0.0035,
    )
    for under, mat in [(True, c.rust), (False, c.green)]:
        for q in [0.985, 1]:
            tube(
                "Wool bound irregular hem",
                [skirtpoint(t / 160, q, under, 0.001) for t in range(161)],
                0.0013,
                mat,
                2,
            )

    # A visibly gathered over-panel breaks the skirt's cylinder silhouette.
    def overpanel(u, q):
        t = -2.30 + (u - 0.5) * (0.35 + 0.95 * q)
        z = 0.995 - (0.48 + 0.15 * u) * q + 0.028 * sin(pi * u) * sin(pi * q)
        r = skirt_radius((0.995 - z) / 0.77, t) + 0.017 + 0.021 * sin(u * pi * 6 + q) * sin(pi * q)
        return (r * cos(t), r * 0.80 * sin(t), z)

    patch("Skirt • hitched gathered outer panel", overpanel, c.green, 64, 54, 0.003)
    tube(
        "Gathered panel bound edge",
        [overpanel(u, 1) for u in np.linspace(0, 1, 100)],
        0.0014,
        c.green,
        2,
    )

    # An uneven, shorter work apron. It has its own non-repeating flour map.
    def apron(u, q, lift=0):
        z = 1.01 - 0.51 * q + 0.045 * u * q * q + 0.009 * sin(u * 8 + q * 3) * q
        x = u * (0.115 + 0.073 * q) + 0.018 * q
        r = skirt_radius((1 - z) / 0.77, -pi / 2)
        y = (
            -math.sqrt(max(0.002, r * r - x * x)) * 0.80
            - 0.020
            - 0.006 * sin(u * 10 + q * 4) * q
            - lift
        )
        return (x, y, z)

    patch(
        "Flax apron • asymmetric drape and work stains",
        lambda u, q: apron(u * 2 - 1, q),
        c.apronmat,
        72,
        60,
        0.0018,
    )
    for side in [-0.98, 0.98]:
        tube(
            "Apron side hem",
            [apron(side, q, 0.001) for q in np.linspace(0, 1, 100)],
            0.0012,
            c.thread,
            2,
        )
    tube(
        "Apron turned uneven hem",
        [apron(u, 0.992, 0.001) for u in np.linspace(-1, 1, 130)],
        0.0013,
        c.thread,
        2,
    )
    for u in np.linspace(-0.95, 0.95, 85):
        tube(
            "Apron hem hand stitch",
            [apron(u, 0.973, 0.002), apron(u + 0.010, 0.973, 0.002)],
            0.0004,
            c.thread,
            1,
        )

    # Sewn repair on the same apron surface; irregular edges, real thickness.
    def repair(u, v):
        return apron(
            0.38 + u * 0.32 + 0.018 * sin(v * 9), 0.72 + v * 0.12 + 0.008 * sin(u * 7), 0.003
        )

    patch("Apron • russet hand-sewn repair", repair, c.patchmat, 16, 14, 0.0012)
    for side in [0, 1]:
        for t in np.linspace(0.05, 0.94, 13):
            for a, b in [((side, t), (side + 0.025, t)), ((t, side), (t, side + 0.02))]:
                tube("Repair cross stitch", [repair(*a), repair(*b)], 0.00055, c.thread, 1)

    # Broad leather belt follows the anatomical waist on every side.
    def beltpt(u, v):
        x, y, _ = torso(0, u * 2 * pi, 0.006)
        return (x, y, 1.012 + (v - 0.5) * 0.043)

    patch("Walnut working belt", beltpt, c.leather, 144, 4, 0.003)
    for v in [0.10, 0.90]:
        tube("Belt edge stitching", [beltpt(i / 160, v) for i in range(161)], 0.0007, c.thread, 2)
    by = beltpt(0.75, 0.5)[1] - 0.007
    tube(
        "Belt substantial brass buckle",
        [
            (-0.035, by, 0.991),
            (0.024, by, 0.991),
            (0.024, by, 1.034),
            (-0.035, by, 1.034),
            (-0.035, by, 0.991),
        ],
        0.0037,
        c.brass,
        3,
    )
    tube(
        "Buckle tongue",
        [(-0.034, by - 0.003, 1.013), (0.018, by - 0.003, 1.013)],
        0.0017,
        c.brass,
        2,
    )
    for x in [0.043, 0.054, 0.065]:
        ellipsoid("Belt punched hole", (x, by + 0.003, 1.013), (0.0016, 0.001, 0.0018), c.darkmetal)
    # Ties and soft bow at the back of the apron.
    back = torso(0, pi / 2, 0.013)

    def ribbon(name, points, width, mat):
        pts = [Vector(p) for p in points]
        # Simple interpolated ribbon; enough cross sections to carry broad folds.
        from dora_hair import guide

        path = guide(points, 60)

        def ribbon_point(u, v):
            p = path[min(59, int(v * 59))] + Vector(
                ((u - 0.5) * width, 0, 0.0015 * sin(u * 9 + v * 4))
            )
            return outside(p, 0.032) if name.startswith("Scarf") else tuple(p)

        return patch(name, ribbon_point, mat, 14, 59, 0.0015)

    bx, by2, bz = back
    ribbon(
        "Apron bow • left loop",
        [
            (bx, by2, 1.015),
            (-0.045, by2 + 0.015, 1.04),
            (-0.07, by2 + 0.016, 1.005),
            (bx, by2, 1.008),
        ],
        0.026,
        c.apronmat,
    )
    ribbon(
        "Apron bow • right loop",
        [
            (bx, by2, 1.015),
            (0.045, by2 + 0.015, 1.05),
            (0.068, by2 + 0.016, 1.015),
            (bx, by2, 1.008),
        ],
        0.026,
        c.apronmat,
    )
    for s in [-1, 1]:
        ribbon(
            "Apron bow • hanging tie",
            [(bx, by2, 1.008), (s * 0.018, by2 + 0.016, 0.94), (s * 0.028, by2 + 0.028, 0.85)],
            0.027,
            c.apronmat,
        )

    # One asymmetrical wool mantle: a curved shoulder surface with a leather lining.
    def cape(u, q, lift=0):
        t = -0.95 + 2.65 * u
        rx = 0.066 + 0.208 * q
        ry = 0.071 + 0.123 * q
        z = (
            1.447
            - 0.205 * q
            + 0.037 * sin(q * pi)
            + 0.033 * q * sin(t + 0.7)
            + 0.003 * q * sin(t * 11)
        )
        x = -rx * cos(t)
        y = -0.012 + ry * sin(t)
        p = Vector(outside((x, y, z + lift), 0.031))
        p += Vector((-cos(t), sin(t), 0.12)) * 0.005 * sin(t * 5 + q * 4) * sin(q * pi)
        return tuple(p)

    cloak = patch(
        "Left shoulder mantle • heavy draped wool",
        lambda u, q: cape(u, q),
        c.cloakmat,
        96,
        48,
        0.005,
    )
    cloak.data.materials.append(c.leather)
    cloak.modifiers[-1].material_offset = 1
    cloak.modifiers[-1].material_offset_rim = 1
    for edge in [0, 1]:
        tube(
            "Mantle leather bound side",
            [cape(edge, q, 0.001) for q in np.linspace(0, 1, 100)],
            0.0025,
            c.leather,
            3,
        )
    tube(
        "Mantle substantial curved hem",
        [cape(u, 1, 0.001) for u in np.linspace(0, 1, 150)],
        0.003,
        c.leather,
        3,
    )
    for u in np.linspace(0.03, 0.98, 85):
        tube(
            "Mantle hem hand stitching",
            [cape(u, 0.976, 0.002), cape(u + 0.007, 0.976, 0.002)],
            0.0006,
            c.thread,
            2,
        )
    pin = Vector(cape(0.03, 0.26, 0.007))
    ellipsoid("Mantle antique brass fastening", pin, (0.012, 0.004, 0.012), c.brass)
    tube(
        "Mantle pin ring",
        [
            (pin.x + 0.011 * cos(t), pin.y - 0.004, pin.z + 0.011 * sin(t))
            for t in np.linspace(0, 2 * pi, 64)
        ],
        0.0011,
        c.thread,
        2,
    )

    # The rust scarf has broad folded cloth forms, not stacks of smooth toruses.
    def scarf(u, v):
        t = u * 2 * pi
        rx = 0.069 + 0.039 * v
        ry = 0.065 + 0.041 * v
        ruffle = 0.0035 * sin(v * pi * 7 + t * 0.8) + 0.002 * sin(t * 5) * sin(v * pi)
        z = 1.477 - 0.093 * v - 0.045 * v * max(0, -sin(t)) + 0.005 * sin(t * 3 + v * 8)
        p = Vector(outside((rx * cos(t), -0.012 + ry * sin(t), z), 0.028))
        fold = 0.007 * (0.5 + 0.5 * sin(v * pi * 7 + t * 0.7))
        p += Vector((cos(t), sin(t), 0.10)) * fold
        return tuple(p)

    patch("Terracotta scarf • wrapped soft folds", scarf, c.rust, 128, 48, 0.003)
    ribbon(
        "Scarf • short tucked end",
        [(-0.025, -0.111, 1.378), (0.02, -0.14, 1.36), (0.03, -0.145, 1.34)],
        0.055,
        c.rust,
    )
    # Actual leather satchel, flap, clasp and stitched edges.
    bag = box(
        "Grain keeper leather satchel",
        (-0.211, -0.015, 0.925),
        (0.105, 0.063, 0.128),
        c.leather,
        0.012,
    )
    flap = box(
        "Satchel folded flap", (-0.211, -0.051, 0.967), (0.108, 0.012, 0.067), c.leather, 0.008
    )
    tube(
        "Satchel flap stitching",
        [
            (-0.258, -0.059, 0.990),
            (-0.258, -0.059, 0.942),
            (-0.164, -0.059, 0.942),
            (-0.164, -0.059, 0.990),
        ],
        0.0008,
        c.thread,
        2,
    )
    box("Satchel closure strap", (-0.211, -0.061, 0.939), (0.014, 0.008, 0.055), c.leather, 0.003)
    ellipsoid("Satchel brass catch", (-0.211, -0.067, 0.930), (0.004, 0.002, 0.004), c.brass)
    for x in [-0.242, -0.18]:
        box("Satchel belt loop", (x, 0.006, 1.003), (0.019, 0.020, 0.056), c.leather, 0.003)
    # Provisioning book held at the right hip; real page block and spine.
    bookcenter = (0.236, -0.108, 0.91)
    pages = box("Grain tally book • page block", bookcenter, (0.092, 0.027, 0.162), c.linen, 0.002)
    for yy in [-0.127, -0.089]:
        box(
            "Grain tally book • leather cover",
            (0.236, yy, 0.91),
            (0.103, 0.006, 0.174),
            c.leather,
            0.003,
        )
    box(
        "Grain tally book • rounded spine",
        (0.187, -0.108, 0.91),
        (0.010, 0.041, 0.174),
        c.leather,
        0.004,
    )
    for z in [0.84, 0.845, 0.852, 0.861, 0.876, 0.891, 0.912, 0.931, 0.951, 0.969]:
        tube("Book page edge", [(0.19, -0.128, z), (0.28, -0.128, z)], 0.00035, c.thread, 1)
    box(
        "Book leather closing strap", (0.257, -0.134, 0.91), (0.020, 0.009, 0.034), c.leather, 0.002
    )
    ellipsoid("Book brass clasp", (0.257, -0.140, 0.91), (0.004, 0.002, 0.004), c.brass)
    # Two long iron granary keys and a short one, hanging from one ring.
    ring = Vector((-0.084, by - 0.015, 0.992))
    tube(
        "Granary key ring",
        [
            (ring.x + 0.015 * cos(t), ring.y, ring.z + 0.015 * sin(t))
            for t in np.linspace(0, 2 * pi, 80)
        ],
        0.0018,
        c.darkmetal,
        2,
    )
    for i, (x, z, length) in enumerate(
        [(-0.095, 0.975, 0.078), (-0.078, 0.973, 0.092), (-0.061, 0.979, 0.063)]
    ):
        y = ring.y - 0.003 * i
        tube(
            "Iron key bow",
            [(x + 0.006 * cos(t), y, z + 0.006 * sin(t)) for t in np.linspace(0, 2 * pi, 60)],
            0.0016,
            c.darkmetal,
            2,
        )
        tube(
            "Iron key stem", [(x, y, z - 0.006), (x + 0.003, y, z - length)], 0.0018, c.darkmetal, 2
        )
        for zz in [z - length + 0.004, z - length + 0.012]:
            box("Key cut ward", (x + 0.006, y, zz), (0.011, 0.004, 0.004), c.darkmetal, 0.0007)
    # Closed boot lasts with folded ankles, layered soles, eyelets and laces.
    solemat = c.material("Dark layered leather soles", (0.020, 0.012, 0.007), 0.9)
    boots = None
    for side in [-1, 1]:
        cx = side * 0.175
        rows = [
            (0.012, 0.057, 0.130, -0.086),
            (0.027, 0.058, 0.132, -0.086),
            (0.061, 0.058, 0.130, -0.086),
            (0.10, 0.044, 0.054, -0.030),
            (0.17, 0.043, 0.050, -0.026),
            (0.31, 0.054, 0.058, -0.012),
        ]
        bv = []
        bf = []
        bt = []
        K = 80
        for j, (z, rx, ry, cy) in enumerate(rows):
            for i in range(K + 1):
                t = i / K * 2 * pi
                wrinkle = 0.0015 * sin(t * 9 + j * 2) if j > 2 else 0
                lift = 0.019 * (1 + sin(t)) / 2 if j == 2 else 0
                bv.append((cx + (rx + wrinkle) * cos(t), cy + (ry + wrinkle) * sin(t), z + lift))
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
        boots = mesh("Laced working boot • shaped leather upper", bv, bf, c.leather, bt)
        sub(boots, 2)
        solid(boots, 0.002)
        sv = []
        for z in [0.003, 0.025]:
            for i in range(K):
                t = i / K * 2 * pi
                sv.append((cx + 0.059 * cos(t), -0.086 + 0.133 * sin(t), z))
        sf = [tuple(reversed(range(K))), tuple(range(K, K * 2))] + [
            (i, (i + 1) % K, (i + 1) % K + K, i + K) for i in range(K)
        ]
        mesh("Boot • layered stitched sole", sv, sf, solemat)
        tube(
            "Boot welt stitching",
            [
                (cx + 0.059 * cos(t), -0.086 + 0.132 * sin(t), 0.028)
                for t in np.linspace(0, 2 * pi, 140)
            ],
            0.0009,
            c.thread,
            2,
        )
        for i in range(6):
            z = 0.12 + i * 0.028
            y = -0.086 + 0.013 * i / 5
            for s in [-1, 1]:
                ellipsoid(
                    "Boot lacing eyelet", (cx + s * 0.016, y, z), (0.0025, 0.0015, 0.0025), c.brass
                )
            if i < 5:
                for s in [-1, 1]:
                    tube(
                        "Boot crossed lace",
                        [(cx + s * 0.016, y - 0.003, z), (cx - s * 0.016, y - 0.001, z + 0.028)],
                        0.0010,
                        c.thread,
                        2,
                    )
        tube(
            "Boot quarter seam",
            [(cx - 0.042, -0.026, z) for z in np.linspace(0.09, 0.30, 65)],
            0.0011,
            c.thread,
            2,
        )
        for i in range(4):
            z = 0.086 + i * 0.008
            tube(
                "Boot ankle tension crease",
                [
                    (cx + u * 0.037, -0.078 - 0.005 * cos(u * pi), z + 0.003 * cos(u * 3))
                    for u in np.linspace(-1, 1, 50)
                ],
                0.0012,
                c.leather,
                2,
            )
    return shirt, boots
