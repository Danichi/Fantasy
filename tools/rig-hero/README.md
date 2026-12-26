# Rigging the adventurer

Turns the raw model (one 1.5 million triangle surface, no skeleton) into
`public/assets/characters/adventurer-full.glb` (from which `tools/thin-bodies.mjs` makes the `adventurer.glb` seen in play): the same surface and textures, bound
to the hero's 65-joint skeleton (`rig_male_ranger.json`), plus a hidden seam
mesh (skin and cloth behind the places where limbs part from the body) and a
60,000 triangle copy that casts his shadow and stands in for him in reflections.

Work in an empty folder holding these scripts and the model as `src.glb`, with
Python 3 (numpy, scipy, pillow) and `npm i draco3dgltf`. The Python scripts are
fitted to this one model: joint places and cut lines are measured on it.

```
node decode.mjs                 # surface, textures
node proxy.mjs                  # a 60k copy to solve on
python base.py                  # weld
python cutL.py; python cutR.py  # where each arm parts from the body
python weights.py               # skin weights and seams
python patches.py               # hidden seam mesh, pack/
node pack.mjs . adventurer-full.glb Adventurer 60000
```
