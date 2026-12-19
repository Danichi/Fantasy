"""Run with Blender after opening a saved portrait scene, with --python-exit-code 1."""

import bpy
import math

scene = bpy.context.scene
face = scene.objects["Wayfarer | facial planes"]
assert face.data.uv_layers.active
assert len(face.data.attributes["Coverage"].data) == len(face.data.vertices)
assert scene.camera and scene.render.engine == "CYCLES"
assert bpy.data.images["complexion.png"].packed_file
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
