"""Build the Sunwheel traveller from unrigged CC0 source geometry. See docs/sunwheel-lane.md."""

import sys, json, struct
from pathlib import Path
import numpy as np
from math import sin, cos, pi
from collections import defaultdict

root = Path(__file__).resolve().parents[2]
src = root / "assets-src/characters/dora"
out = root / "public/assets/wayfarer"
data = root / "assets-src/characters/wayfarer"


def obj(path):
    v = []
    uv = []
    faces = defaultdict(list)
    g = "body"
    for line in open(path):
        a = line.split()
        if not a:
            continue
        if a[0] == "v":
            v.append(list(map(float, a[1:4])))
        if a[0] == "vt":
            uv.append(list(map(float, a[1:3])))
        if a[0] == "g":
            g = a[1]
        if a[0] == "f":
            faces[g].append(
                [(int(p.split("/")[0]) - 1, int(p.split("/")[1] or 1) - 1 if "/" in p else 0) for p in a[1:]]
            )
    return np.array(v), np.array(uv), faces


v, uv, groups = obj(src / "base.obj")
for name, w in [
    ("caucasian-male-young", 0.87),
    ("caucasian-male-old", 0.13),
    ("universal-male-young-maxmuscle-averageweight", 0.47),
]:
    a = np.loadtxt(data / (name + ".target"))
    v[a[:, 0].astype(int)] += a[:, 1:] * w


def ids(g):
    return sorted({i for f in groups[g] for i, t in f})


floor = v[ids("body"), 1].min()
scale = 1.84 / (v[ids("body"), 1].max() - floor)
v[:, 1] -= floor
v *= scale
J = {g[6:]: v[ids(g)].mean(axis=0) for g in groups if g.startswith("joint-")}
if "--inspect" in sys.argv:
    for k, p in J.items():
        if not k.startswith("r-") and "toe" not in k:
            print(k, p.round(3))
    for h in [0.05, 0.2, 0.5, 0.8, 0.94, 1.05, 1.2, 1.32, 1.44, 1.5, 1.58, 1.66, 1.72, 1.8]:
        b = v[ids("body")]
        b = b[(abs(b[:, 1] - h) < 0.018) & (abs(b[:, 0]) < 0.205)]
        if len(b):
            print(h, b.min(axis=0).round(3), b.max(axis=0).round(3))
    sys.exit()
# Build our own deform hierarchy. Bind frames have parallel axes in metres.
bones = {}
parents = {}
parts = defaultdict(lambda: [[], [], [], []])


def bone(n, p, parent=None):
    bones[n] = np.array(p)
    parents[n] = parent


bone("pelvis", J["pelvis"])
bone("lumbar", [0, 1.103, 0.014], "pelvis")
bone("ribs", [0, 1.26, 0.013], "lumbar")
bone("sternum", [0, 1.412, 0.015], "ribs")
bone("throat", [0, 1.519, 0.04], "sternum")
bone("skull", [0, 1.632, 0.048], "throat")
bone("jaw", [0, 1.69, 0.09], "skull")
for s in "lr":

    def joint(n):
        return J[s + "-" + n]

    for n, k, p in [
        ("hip", "upper-leg", "pelvis"),
        ("knee", "knee", s + "hip"),
        ("ankle", "ankle", s + "knee"),
        ("collar", "clavicle", "sternum"),
        ("arm", "shoulder", s + "collar"),
        ("elbow", "elbow", s + "arm"),
        ("palm", "hand", s + "twist"),
        ("eye", "eye", "skull"),
    ]:
        bone(s + n, joint(k), p)
    bone(s + "twist", joint("elbow") * 0.43 + joint("hand") * 0.57, s + "elbow")
    bone(s + "toe", joint("foot-1") + [0, 0.035, 0], s + "ankle")
    for i in range(1, 6):
        for j in range(1, 4):
            bone(
                s + str(i) + str(j),
                joint(f"finger-{i}-{j}"),
                s + "palm" if j == 1 else s + str(i) + str(j - 1),
            )


def blend(a, b, t):
    t = max(0, min(1, t))
    t = t * t * (3 - 2 * t)
    return {a: 1 - t, b: t}


def trunk(y):
    for a, b, h, w in [
        ("pelvis", "lumbar", 1.1, 0.09),
        ("lumbar", "ribs", 1.245, 0.055),
        ("ribs", "sternum", 1.403, 0.09),
        ("sternum", "throat", 1.526, 0.03),
        ("throat", "skull", 1.609, 0.05),
    ]:
        if y <= h + w:
            return blend(a, b, (y - h + w) / (2 * w))
    return "skull"


def append(name, points, tex, faces, weights):
    P, U, I, W = parts[name]
    off = len(P)
    P.extend(points)
    U.extend(tex)
    W.extend(weights)
    I.extend([[off + x for x in f] for f in faces])


def surface(name, rows, n, fn, weight, repeat=1):
    P = []
    U = []
    I = []
    W = []
    for i in range(rows + 1):
        t = i / rows
        for j in range(n + 1):
            a = 2 * pi * j / n
            p = fn(t, a)
            P.append(p)
            U.append([j / n * repeat, t])
            W.append(weight(t) if callable(weight) else weight)
            k = len(P) - 1
            if i * j:
                I.extend([[k - n - 2, k - n - 1, k], [k - n - 2, k, k - 1]])
    append(name, P, U, I, W)


def tube(name, profiles, weight, n=48, wrinkle=0, repeat=1):
    # profiles run from bottom to top, centre x/z, elliptical radii.
    def coord(t, a):
        f = t * (len(profiles) - 1)
        i = min(int(f), len(profiles) - 2)
        y, x, z, w, d = [A + (B - A) * (f - i) for A, B in zip(profiles[i], profiles[i + 1])]
        m = wrinkle * (
            0.53 * sin(13 * a + t * 6)
            + 0.35 * sin(26 * a + 3 * t)
            + 0.6 * sin(49 * t + 3 * sin(3 * a) + a * 2)
            + 0.18 * cos(105 * t + 5 * cos(a * 4))
        )
        return [x + (w + m) * sin(a), y, z + (d + m) * cos(a)]

    surface(name, max(len(profiles) - 1, 56 if wrinkle else 0), n, coord, weight, repeat)


def orb(name, center, radii, weight, n=24):
    def fn(t, a):
        b = pi * (t - 0.5)
        return center + np.array([sin(a) * cos(b), sin(b), cos(a) * cos(b)]) * radii

    surface(name, n // 2, n, fn, weight)


def project(name, verts, UV, faces, include, weight):
    lookup = {}
    P = []
    U = []
    I = []
    W = []
    for face in faces:
        if not all(include(verts[i]) for i, t in face):
            continue
        ring = []
        for pair in face:
            if pair not in lookup:
                i, t = pair
                lookup[pair] = len(P)
                P.append(verts[i])
                U.append(UV[t])
                W.append(weight(verts[i]))
            ring.append(lookup[pair])
        for j in range(2, len(ring)):
            I.append([ring[0], ring[j - 1], ring[j]])
    append(name, P, U, I, W)


for s in "lr":
    bone(s + "lid", bones[s + "eye"], "skull")


def skin(p):
    x, y, z = p
    d = abs(x)
    if z > 0.131 and 0.012 < d < 0.05 and 1.725 < y < 1.74:
        return blend(
            "skull",
            ("l" if x > 0 else "r") + "lid",
            min((1.74 - y) / 0.009, (d - 0.012) / 0.009, (0.05 - d) / 0.009),
        )
    if z > 0.1 and y < 1.662:
        return blend("skull", "jaw", (1.662 - y) / 0.019)
    return trunk(y)


project("Face", v, uv, groups["body"], lambda p: p[1] > 1.516 and abs(p[0]) < 0.15, skin)
for s in "lr":
    sign = 1 if s == "l" else -1
    A, E, H = [bones[s + k] for k in ["arm", "elbow", "palm"]]
    arm = (H - E) / np.linalg.norm(H - E)

    def hand(p):
        dist = (p - H) @ arm
        if dist < 0.031:
            return blend(s + "twist", s + "palm", (dist + 0.036) / 0.06)
        best = 1
        for i in range(1, 6):
            for j in range(1, 4):
                a = J[f"{s}-finger-{i}-{j}"]
                d = J[f"{s}-finger-{i}-{j+1}"] - a
                t = np.clip((p - a) @ d / (d @ d), 0, 1)
                gap = np.linalg.norm(p - a - d * t)
                if gap < best:
                    best = gap
                    key = s + str(i)
                    w = (
                        blend(
                            s + "palm" if j == 1 else key + str(j - 1),
                            key + str(j),
                            ((p - a) @ d / (d @ d) + 0.38) / 0.76,
                        )
                        if t < 0.5 or j == 3
                        else blend(key + str(j), key + str(j + 1), (t - 0.62) / 0.76)
                    )
        return w

    project("Hands", v, uv, groups["body"], lambda p: p[0] * sign > 0.38 and (p - H) @ arm > -0.098, hand)
    center = bones[s + "eye"].copy()
    for name, offset, radii in [
        ("Ivory", 0.0017, [0.016, 0.013, 0.016]),
        ("Iris", 0.0171, [0.006, 0.006, 0.0011]),
        ("Pupil", 0.0182, [0.0027, 0.0027, 0.00042]),
        ("Glint", 0.01845, [0.00049, 0.00049, 0.0004]),
    ]:
        orb(
            name,
            center
            + [
                0.001 if name == "Glint" else 0,
                0.0006 if name == "Glint" else (-0.0005 if name == "Ivory" else -0.0018),
                offset,
            ],
            radii,
            s + "eye",
            32,
        )

    # Tailored sleeves, elbow gathers and wrist guards around the A-pose.
    def sleeve(t, a):
        u = t * 2
        if u < 1:
            p = H + (E - H) * u
            normal = E - H
        else:
            p = E + (A - E) * (u - 1)
            normal = A - E
        cross = np.cross(normal, [0, 0, 1])
        cross /= np.linalg.norm(cross)
        axis = np.cross(cross, normal)
        axis /= np.linalg.norm(axis)
        radius = np.interp(
            t,
            [0, 0.22, 0.38, 0.47, 0.54, 0.7, 0.92, 1],
            [0.042, 0.058, 0.066, 0.064, 0.073, 0.078, 0.087, 0.077],
        )
        radius += 0.004 * sin(14 * a + t * 5) + 0.004 * cos(69 * t + cos(3 * a) * 2)
        return p + (cross * sin(a) + axis * cos(a)) * radius

    def aw(t):
        if t < 0.12:
            return blend(s + "palm", s + "twist", t / 0.12)
        if t < 0.4:
            return blend(s + "twist", s + "elbow", (t - 0.13) / 0.24)
        return blend(s + "elbow", s + "arm", (t - 0.4) / 0.2)

    surface("Linen", 64, 48, sleeve, aw, 1)

    def band(name, start, end, extra, weight):
        def f(t, a):
            q = start + t * (end - start)
            p = H + (E - H) * q * 2 if q < 0.5 else E + (A - E) * (2 * q - 1)
            d = sleeve(q, a) - p
            return p + d / np.linalg.norm(d) * (
                extra
                + np.interp(q, [0, 0.34, 0.5, 0.85, 1], [0.048, 0.074, 0.073, 0.095, 0.09])
                + 0.002 * sin(t * pi)
            )

        surface(name, 7, 48, f, weight)

    band("Bracer", 0.027, 0.361, 0.002, s + "twist")
    for q in [0.036, 0.287]:
        band("BracerTrim", q, q + 0.049, 0.008, s + "twist")
        band("BracerGold", q, q + 0.006, 0.01, s + "twist")
    for q in [0.75, 0.825, 0.9]:
        band("Pauldron", q, q + 0.103, 0.018 + (q - 0.75) * 0.075, s + "arm")
        band("PauldronGold", q, q + 0.012, 0.022 + (q - 0.75) * 0.075, s + "arm")
    orb("Pauldron", A, [0.112, 0.092, 0.116], s + "collar")
    for q in [0.77, 0.845, 0.92]:
        for j in range(8):
            a = 2 * pi * (j + 0.5) / 8
            p = E + (A - E) * (2 * q - 1)
            d = sleeve(q, a) - p
            orb(
                "PauldronGold",
                p + d / np.linalg.norm(d) * (0.112 + 0.074 * (q - 0.75)),
                [0.0052] * 3,
                s + "arm",
                10,
            )
    for j in range(5):
        q = 0.105 + 0.034 * j
        p = H + (E - H) * q * 2
        d = sleeve(q, sign * 1.3) - p
        orb("BracerGold", p + d / np.linalg.norm(d) * (0.05 + q * 0.081), [0.0045] * 3, s + "twist", 10)

    # Fitted trousers, boot uppers, welt and a shaped toe box.
    hip, knee, ankle = [bones[s + k] for k in ("hip", "knee", "ankle")]

    def leg(y):
        return (
            hip + (knee - hip) * ((hip[1] - y) / (hip[1] - knee[1]))
            if y > 0.538
            else knee + (ankle - knee) * ((0.538 - y) / 0.462)
        )

    def lower(name, rows, weight, noise=0):
        tube(name, [(y, leg(y)[0], leg(y)[2] + z, w, d) for y, w, d, z in rows], weight, 52, noise)

    lower(
        "Breeches",
        [
            (0.31, 0.056, 0.066, 0),
            (0.44, 0.062, 0.069, 0),
            (0.52, 0.079, 0.082, 0),
            (0.61, 0.081, 0.088, 0),
            (0.8, 0.083, 0.094, 0),
            (0.91, 0.065, 0.077, 0),
            (0.985, 0.06, 0.07, 0),
        ],
        lambda t: blend(s + "knee", s + "hip", (t - 0.24) / 0.18),
        0.006,
    )
    lower(
        "Boot",
        [
            (0.068, 0.061, 0.083, 0.008),
            (0.13, 0.052, 0.062, 0),
            (0.18, 0.061, 0.065, 0),
            (0.22, 0.057, 0.068, 0),
            (0.35, 0.08, 0.087, -0.009),
            (0.415, 0.076, 0.083, 0),
            (0.434, 0.086, 0.089, 0),
        ],
        s + "knee",
        0.003,
    )
    for y, w, d in [(0.158, 0.065, 0.076), (0.381, 0.085, 0.094), (0.43, 0.089, 0.095)]:
        lower(
            "Straps",
            [
                (y - 0.014, w, d, 0),
                (y - 0.011, w + 0.003, d + 0.003, 0),
                (y + 0.012, w, d, 0),
                (y + 0.017, w - 0.003, d, 0),
            ],
            s + "knee",
        )
        orb("Brass", leg(y) + [sign * w * 0.7, 0, d * 0.74], [0.012, 0.012, 0.008], s + "knee", 12)
    for name, profile in [
        (
            "Sole",
            [
                (0.005, 0.062, 0.145, 0.081),
                (0.01, 0.068, 0.151, 0.081),
                (0.034, 0.068, 0.151, 0.081),
                (0.038, 0.065, 0.146, 0.081),
            ],
        ),
        (
            "Boot",
            [
                (0.032, 0.065, 0.146, 0.081),
                (0.063, 0.067, 0.144, 0.081),
                (0.092, 0.062, 0.13, 0.072),
                (0.115, 0.061, 0.091, 0.037),
                (0.143, 0.056, 0.064, 0.005),
            ],
        ),
    ]:
        first = len(parts[name][0])
        tube(name, [(y, ankle[0], ankle[2] + z, w, d) for y, w, d, z in profile], s + "ankle")
        for i in range(first, len(parts[name][0])):
            parts[name][3][i] = blend(s + "ankle", s + "toe", (parts[name][0][i][2] - 0.126) / 0.06)
# Quilted doublet, split skirts, chest facing, belt with inset brass studs.
profile = np.array(
    [
        [0.806, 0.257, 0.192, 0.012],
        [0.86, 0.242, 0.179, 0.012],
        [0.98, 0.218, 0.164, 0.015],
        [1.09, 0.173, 0.138, 0.021],
        [1.15, 0.17, 0.133, 0.019],
        [1.24, 0.186, 0.144, 0.018],
        [1.355, 0.219, 0.16, 0.026],
        [1.436, 0.24, 0.156, 0.019],
        [1.488, 0.236, 0.133, 0.013],
        [1.526, 0.176, 0.101, 0.016],
        [1.558, 0.087, 0.078, 0.035],
    ]
)


def torso(y, a):
    w, d, z = [np.interp(y, profile[:, 0], p) for p in profile.T[1:]]
    k = (
        0.004 * sin(26 * a + sin(y * 12))
        + 0.003 * sin(63 * y + 4 * cos(3 * a))
        + 0.003 * cos(26 * a + 76 * y) * cos(26 * a - 76 * y)
    )
    return np.array([(w + k) * sin(a), y, z + (d + k) * cos(a)])


def coat(t, a):
    y = 0.806 + t * 0.752
    return torso(y, a)


surface("Wool", 105, 128, coat, lambda t: trunk(0.806 + t * 0.752), 1.75)


def skirt(name):
    pts, _, _, weights = parts[name]
    for i, (x, y, z) in enumerate(pts):
        if y < 1.0:
            weights[i] = blend(
                "pelvis", ("l" if x > 0 else "r") + "hip", min(0.89, (1 - y) * 4.7) * min(1, abs(x) / 0.09)
            )


skirt("Wool")
for y, w, d, z, h, mat in [
    (0.818, 0.262, 0.196, 0.012, 0.026, "Facing"),
    (1.077, 0.196, 0.157, 0.02, 0.093, "Straps"),
    (1.042, 0.198, 0.16, 0.02, 0.006, "Brass"),
    (1.113, 0.191, 0.157, 0.02, 0.004, "Brass"),
    (1.526, 0.094, 0.088, 0.028, 0.038, "Facing"),
]:
    tube(
        mat,
        [(y - h / 2, 0, z, w, d), (y, 0, z, w + 0.002, d + 0.002), (y + h / 2, 0, z, w - 0.004, d - 0.003)],
        trunk(y),
        80,
    )
skirt("Facing")
for j in range(28):
    a = j * pi / 14
    orb("Brass", np.array([0.198 * sin(a), 1.076, 0.02 + 0.16 * cos(a)]), [0.005] * 3, "pelvis", 10)
for j in range(8):
    y = 1.16 + j * 0.045
    orb("Brass", torso(y, 0) + [0, 0, 0.007], [0.009, 0.009, 0.006], trunk(y), 14)
for s in [-1, 1]:
    surface(
        "Facing",
        42,
        5,
        lambda t, a: torso(1.124 + 0.396 * t, s * (0.057 + 0.054 * a / pi)) + [0, 0, 0.004],
        lambda t: trunk(1.124 + 0.396 * t),
    )
orb("Brass", np.array([0, 1.077, 0.182]), [0.047, 0.04, 0.009], "pelvis")
orb("Straps", np.array([0, 1.077, 0.187]), [0.036, 0.03, 0.007], "pelvis")
orb("Brass", np.array([0, 1.077, 0.193]), [0.017, 0.017, 0.006], "pelvis")


# Narrow brass edging and a relief sunburst on the leather baldric.
def sling(t, a):
    y = 1.132 + t * 0.348
    return torso(y, (-1.18 + 2.01 * t) + 0.24 * (a / (2 * pi) - 0.5)) + [0, 0, 0.013]


surface("Straps", 64, 8, sling, lambda t: trunk(1.132 + t * 0.348))
for a in [0.08, 6.21]:
    for j in range(30):
        t = (j + 0.5) / 30
        orb("Brass", sling(t, a) + [0, 0, 0.001], [0.0015, 0.002, 0.001], trunk(1.132 + t * 0.348), 6)
for i in range(8):
    a = i * pi / 4
    orb("Brass", np.array([0.026 * sin(a), 1.077 + 0.023 * cos(a), 0.195]), [0.0026] * 3, "pelvis", 10)
# Proxy weights here fit a static hairstyle to the sculpt, independent of the rig.
hair, hu, hf = obj(data / "mhair02.obj")
proxy = np.loadtxt(data / "culturalibre_hair_02.mhclo", skiprows=15)
hair = (v[proxy[:, :3].astype(int)] * proxy[:, 3:6, None]).sum(axis=1) + proxy[:, 6:] * scale
project("Hair", hair, hu, [f for g in hf.values() for f in g], lambda p: True, lambda p: "skull")
# Root whiskers by area on outward-facing skin triangles. Trim against the lips
# and cheek line in head space. Shorter, denser, swept hairs form the brows.
rng = np.random.default_rng(721)
P, U, F, W = parts["Face"]
tris = np.array(P)[F]
cross = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
area = np.linalg.norm(cross, axis=1)
for n, tri in enumerate(tris):
    if area[n] < 1e-10:
        continue
    x, y, z = tri.mean(axis=0)
    if y > 1.757 or z < 0.045:
        continue
    normal = cross[n] / area[n]
    if normal[2] < -0.25 or np.dot(normal, [x, 0, z - 0.05]) < 0.01:
        continue
    count = int(rng.random() + area[n] * 440000)
    for r in rng.dirichlet([1, 1, 1], size=count):
        pt = r @ tri
        x, y, z = pt
        d = abs(x)
        s = 1 if x >= 0 else -1
        brow = (
            0.012 < d < 0.054
            and abs(y - (1.741 + 0.007 * sin((d - 0.012) * 70))) < 0.0029 * (1.2 - d * 12)
            and z > 0.113
        )
        lip = 1.643 < y < 1.673 and d < 0.03
        chin = y < 1.651 and y > 1.602 and z > 0.102
        mustache = 1.666 < y < 1.681 and z > 0.14 and 0.002 < d < 0.032 and y < 1.681 - d * 0.31
        cheek = (
            0.023 < d < 0.086
            and 1.613 < y < 1.657 + max(0, d - 0.027) * 0.84 + rng.uniform(-0.004, 0.004)
            and z > 0.073
            and not lip
        )
        if not (brow or (chin and not lip) or mustache or (cheek and y < 1.701)):
            continue
        direct = (
            [s * 0.005, 0.0002, 0]
            if brow
            else [s * 0.004, -0.005, 0] if mustache else [s * 0.0008, -0.005, 0.0005]
        )
        delta = (
            np.array(direct) * rng.uniform(0.54, 1.27)
            + normal * rng.uniform(0.0007, 0.003)
            + rng.normal(0, 0.00075, 3)
        )
        width = np.cross(normal, delta)
        width *= rng.uniform(0.00026, 0.00066) / (np.linalg.norm(width) + 1e-8)
        p = pt - normal * 0.0003
        append(
            "Sable" if rng.random() < 0.81 else "Umber",
            [p - width, p + width, p + delta],
            [[0, 0], [1, 0], [0.5, 1]],
            [[0, 1, 2]],
            ["skull"] * 3,
        )

# GLB with local bind translations and explicit inverse bind matrices.
blob = bytearray()
doc = dict(
    asset=dict(version="2.0", generator="Sunwheel tailor"),
    scene=0,
    scenes=[dict(nodes=[0])],
    nodes=[],
    meshes=[],
    bufferViews=[],
    accessors=[],
)


def accessor(array, kind="VEC3", dtype="<f4"):
    a = np.array(array, dtype=dtype)
    blob.extend(bytes(-len(blob) % 4))
    start = len(blob)
    blob.extend(a.tobytes())
    doc["bufferViews"].append(dict(buffer=0, byteOffset=start, byteLength=a.nbytes))
    desc = dict(
        bufferView=len(doc["bufferViews"]) - 1,
        componentType=5126 if dtype == "<f4" else 5123,
        count=len(a),
        type=kind,
    )
    if kind == "VEC3":
        desc.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
    doc["accessors"].append(desc)
    return len(doc["accessors"]) - 1


names = list(bones)
inverse = []
for key, pos in bones.items():
    par = parents[key]
    b = dict(name=key, translation=(pos - bones.get(par, 0)).tolist())
    children = [names.index(n) for n, p in parents.items() if p == key]
    if children:
        b["children"] = children
    doc["nodes"].append(b)
    mat = np.eye(4)
    mat[3, :3] = -pos
    inverse.append(mat.flatten())
doc["skins"] = [
    dict(joints=list(range(len(bones))), skeleton=0, inverseBindMatrices=accessor(inverse, "MAT4"))
]
for name, (P, U, F, W) in parts.items():
    P = np.array(P)
    F = np.array(F)
    N = np.zeros_like(P)
    a, b, c = P[F].transpose(1, 0, 2)
    normals = np.cross(b - a, c - a)
    for col in F.T:
        np.add.at(N, col, normals)
    # Weld the shading normals across UV seams.
    _, idx = np.unique(P.round(6), axis=0, return_inverse=True)
    idx = idx.reshape(-1)
    avg = np.zeros_like(P)
    np.add.at(avg, idx, N)
    N = avg[idx]
    N /= np.maximum(np.linalg.norm(N, axis=1)[:, None], 1e-14)
    jw = np.zeros((len(P), 4))
    ji = jw.copy()
    for i, w in enumerate(W):
        if isinstance(w, str):
            w = {w: 1}
        for k, (key, t) in enumerate(w.items()):
            jw[i, k] = t
            ji[i, k] = names.index(key)
    assert len(P) < 65536 and np.allclose(jw.sum(axis=1), 1) and np.isfinite(P).all()
    attr = dict(
        POSITION=accessor(P),
        NORMAL=accessor(N),
        TEXCOORD_0=accessor(U, "VEC2"),
        JOINTS_0=accessor(ji, "VEC4", "<u2"),
        WEIGHTS_0=accessor(jw, "VEC4"),
    )
    # Pigment at hair roots and local occlusion in the orbital folds.
    if name == "Face":
        x, y, z = P.T
        d = np.abs(x)

        def smooth(t):
            u = np.clip(t, 0, 1)
            return u * u * (3 - 2 * u)

        forehead = smooth((y - 1.77) / 0.04)
        cheek = (
            smooth((1.658 + np.maximum(d - 0.025, 0) * 0.79 - y) / 0.012)
            * smooth((1.707 - y) / 0.015)
            * smooth((z - 0.067) / 0.026)
        )
        lip = smooth((y - 1.64) / 0.009) * smooth((0.035 - d) / 0.015)
        moustache = (
            smooth((1.681 - d * 0.32 - y) / 0.007)
            * smooth((y - 1.665) / 0.005)
            * smooth((0.035 - d) / 0.009)
            * smooth((z - 0.128) / 0.01)
        )
        stubble = np.maximum(cheek * (1 - lip), moustache)
        eye = np.exp(-(((d - 0.032) / 0.023) ** 2) - ((y - 1.73) / 0.013) ** 2) * smooth((z - 0.1) / 0.02)
        brow = (
            np.exp(-(((y - 1.741 - 0.007 * np.sin((d - 0.012) * 70)) / 0.0037) ** 2))
            * smooth((d - 0.009) / 0.008)
            * smooth((0.057 - d) / 0.008)
            * smooth((z - 0.1) / 0.02)
        )
        shade = (1 - 0.79 * stubble) * (1 - 0.67 * brow) * (1 - 0.39 * eye) * (1 - 0.66 * forehead)
        attr["COLOR_0"] = accessor(np.repeat(shade[:, None], 3, axis=1))
    doc["scenes"][0]["nodes"].append(len(doc["nodes"]))
    doc["nodes"].append(dict(name=name, mesh=len(doc["meshes"]), skin=0))
    doc["meshes"].append(
        dict(name=name, primitives=[dict(attributes=attr, indices=accessor(F.flatten(), "SCALAR", "<u2"))])
    )
blob.extend(bytes(-len(blob) % 4))
doc["buffers"] = [dict(byteLength=len(blob))]
text = json.dumps(doc).encode()
text += b" " * (-len(text) % 4)
(out / "wayfarer.glb").write_bytes(
    struct.pack("<4sIII4s", b"glTF", 2, 28 + len(text) + len(blob), len(text), b"JSON")
    + text
    + struct.pack("<I4s", len(blob), b"BIN\0")
    + blob
)
print(len(bones), "bones", sum(len(p[2]) for p in parts.values()), "triangles")
