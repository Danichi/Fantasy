# Rigging the orc and the orc warlord

Turns the two raw models (one closed surface each, no skeleton) into
`assets-src/bodies/orc.glb` and `grukk.glb` (which `tools/thin-bodies.mjs` then makes light enough to play with): the same surface and
textures bound to the hero's 65-joint skeleton, so every clip the hero has works
on them. The orc's cleaver stays in his fist. The warlord is cut into parts: his
sword (a loose object that fits the hand's grip), the bow on his back, a second
bow to hold, and a cape with three joints of its own. Each file also holds three
thinner copies for distance and shadows.

The numbers in `bodies.py` (joint places, cut lines, the way each head faces) are
measured on these two models. Needs Python 3 (numpy, scipy, pillow).

```
# in an empty folder per model, with the raw file as src.glb: decode and weld
node ../rig-hero/decode.mjs && python ../rig-hero/base.py
# then from here, <src> being that folder and <out> an empty one
python cut.py <src> <out>                       # warlord only: sword, bow, cape
WHO=orc|warlord python split.py <src> <out>     # parts, with their openings closed
WHO=orc|warlord python weights.py <out>         # skin weights
WHO=orc|warlord python final.py <out>           # pack/
node pack.mjs <out> <src> orc.glb Orc           # or grukk.glb Grukk
```

`pose.py`, `showcut.py` and `showparts.py` draw check sheets into `../g/`.
