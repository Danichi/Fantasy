"""Run in the exported Blender body study with --python-exit-code 1."""

import bpy
import math

scene = bpy.context.scene
rig = scene.objects["Wayfarer | body FK"]
assert len(rig.data.bones) == 52
assert bpy.data.images["Wayfarer skin"].packed_file
for name in ("brown_leather", "poly_wool_herringbone", "rough_linen"):
    assert bpy.data.images[name + "-Diffuse.webp"].packed_file, name
assert scene.objects["Wayfarer | facial planes"].parent_bone == "Head"
bound = 0
for obj in scene.objects:
    if obj.type != "MESH" or not any(m.type == "ARMATURE" for m in obj.modifiers):
        continue
    deform = {g.index for g in obj.vertex_groups if g.name in rig.data.bones}
    for v in obj.data.vertices:
        total = sum(g.weight for g in v.groups if g.group in deform)
        assert abs(total - 1) < 1e-5, (obj.name, v.index, total)
    bound += 1
print("Weighted meshes", bound)
hands = {}
worst = 0
for t in range(1, 82):
    scene.frame_set(t)
    dg = bpy.context.evaluated_depsgraph_get()
    hands[t] = rig.pose.bones["lHand"].head.copy()
    feet = [
        min(
            v.co.z
            for v in scene.objects["Outsole " + side].evaluated_get(dg).data.vertices
        )
        for side in "lr"
    ]
    worst = max(worst, abs(min(feet) + 4))
    if t in [1, 21, 41, 61, 81]:
        print("Sole distances in mm", t, [round(h + 4, 3) for h in feet])
        for o in scene.objects:
            if o.type == "MESH" and o.parent != rig:
                assert all(
                    math.isfinite(x) for v in o.evaluated_get(dg).bound_box for x in v
                )
print("Max ground error in mm", worst)
assert worst < 1
assert hands[21].y < hands[1].y - 250
assert (hands[1] - hands[81]).length < 0.1
