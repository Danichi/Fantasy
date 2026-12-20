"""Run with Blender after opening a saved portrait scene, with --python-exit-code 1."""

import bpy
import math

scene = bpy.context.scene
face = scene.objects["Wayfarer | facial planes"]
assert face.data.uv_layers.active
assert len(face.data.attributes["Coverage"].data) == len(face.data.vertices)
assert scene.camera and scene.render.engine == "CYCLES"
atlas = bpy.data.images["Wayfarer skin"]
assert atlas.packed_file and tuple(atlas.size) == (3072, 3072)
assert [u.name for u in face.data.uv_layers] == ["Head"]
assert len(face.data.attributes["Side"].data) == len(face.data.vertices)
assert max(v.value for v in face.data.attributes["Side"].data) > 0.95
assert face.data.uv_layers.active.active_render

assert not any(o.type == "ARMATURE" for o in scene.objects)
for part in ("Iris", "Pupil", "Globe"):
    assert len([o for o in scene.objects if o.name.startswith(part)]) == 2
for o in scene.objects:
    if o.type == "MESH":
        assert all(math.isfinite(a) for v in o.data.vertices for a in v.co)
        assert not o.data.validate()
curves = [o for o in scene.objects if o.type == "CURVE"]
assert len(curves) == 4
print(
    "Verified packed portrait with", sum(len(o.data.splines) for o in curves), "strands"
)

# Probe from behind. Check strand depth against the *evaluated* scalp so
# root pigment alone cannot hide an undersized groom.
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

scalp = BVHTree.FromObject(face, bpy.context.evaluated_depsgraph_get())
points = [
    pt.co.xyz
    for o in curves
    for spline in o.data.splines
    for pt in spline.points
    if pt.co.y > 100
]
index = KDTree(len(points))
for i, point in enumerate(points):
    index.insert((point.x, point.z, 0), i)
index.balance()
probes = 0
for z in range(-50, 101, 10):
    for x in range(-50, 51, 10):
        hit, *_ = scalp.ray_cast((x, 300, z), (0, -1, 0))
        if hit is None or hit.y < 105:
            continue
        probes += 1
        nearby = index.find_range((x, z, 0), 5)
        assert any(points[i].y > hit.y + 2 for _, i, _ in nearby), (x, z, hit.y)
assert probes > 130
print("Rear scalp probes passed", probes)
