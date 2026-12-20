"""Open the current portrait .blend, then pass -- previous.blend output_dir."""

import bpy
import sys
from pathlib import Path
from math import sin, cos, radians
from mathutils import Vector

previous, destination = map(Path, sys.argv[sys.argv.index("--") + 1 :])
scene = bpy.context.scene
for obj in list(scene.objects):
    if obj.type in {"MESH", "CURVE"}:
        bpy.data.objects.remove(obj, do_unlink=True)
with bpy.data.libraries.load(str(previous.resolve())) as (available, loaded):
    loaded.objects = available.objects
for obj in loaded.objects:
    if obj.type in {"MESH", "CURVE"}:
        scene.collection.objects.link(obj)


def aim(obj, position, target):
    obj.location = position
    obj.rotation_euler = (
        (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    )


destination.mkdir(parents=True, exist_ok=True)
scene.cycles.samples = 12
for name, angle in [("Portrait", 36), ("Front", 0), ("Profile", 90), ("Rear", 180)]:
    if name == "Front":
        scene.render.resolution_x = scene.render.resolution_y = round(
            scene.render.resolution_x * 0.86
        )
    if name == "Rear":
        key = scene.objects["Window"]
        fill = scene.objects["Bounce"]
        aim(key, (310, 420, 380), (0, 85, 0))
        key.data.energy = 6e6
        aim(fill, (-250, 390, 110), (0, 130, 0))
        fill.data.energy = 2.7e6
    t = radians(angle)
    aim(scene.camera, (788 * sin(t), 72 - 788 * cos(t), 4), (0, 72, -9))
    scene.render.filepath = str(destination.resolve() / (name + ".png"))
    bpy.ops.render.render(write_still=True)
