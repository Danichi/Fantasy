# Rigging the wolf

Turns the raw model (one 1.5 million triangle surface, no skeleton, mouth shut)
into `assets-src/bodies/wolf.glb` (which `tools/thin-bodies.mjs` then makes light enough to play with): the same surface and textures bound to a
35-joint skeleton (`src/creatures/wolf/rig.ts`), the lips parted so the jaw
opens, the inside of a mouth (palate, tongue, teeth), and three thinner copies
for distance. How it moves is `src/creatures/wolf/motion.ts`.

Work in an empty folder holding these scripts and the model as `src.glb`, with
Python 3 (numpy, scipy, pillow, matplotlib) and `npm i draco3dgltf`. Joint
places and the lip line are measured on this one model.

```
node ../rig-hero/decode.mjs     # surface, textures; rename pos/nrm.f32 to raw_pos/raw_nrm.f32
python conv.py                  # turn to face +Z
node proxy.mjs; python base.py  # a 60k copy to solve on, weld
python mouth.py                 # the cut between the lips
python weights.py               # skin weights (heat diffusion)
python mouth_in.py              # palate, tongue, teeth, pack/
node pack.mjs . wolf.glb Wolf "Near:250000,Light:40000,Far:10000" Mouth .38
python rigts.py ../../src/creatures/wolf/rig.ts
```
