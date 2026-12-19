# The Wayfarer • head study

Use Blender 4.3.2 with Cycles. From the repository root run the following in a fresh output directory.

```sh
blender -b --python-exit-code 1 -P tools/characters/portrait.py -- /tmp/portrait 900 36
blender -b /tmp/portrait/Wayfarer.blend --python-exit-code 1 -P tools/characters/check_portrait.py
```

The last two arguments set the main render width and sample count. The build saves an editable scene before rendering Portrait, Front, Profile and Rear. The side view uses a cooler light balance. Rear shows the waves down the back of the head with the lights repositioned. All artwork is embedded in the scene. The camera, lights and temporary collar pieces are for portrait review. The open neck and shoulders are cropped for this framing.

The face uses the CC0 MakeHuman hm08 mesh and three macro targets listed in public/assets/wayfarer/CREDITS.txt. The script adjusts the cheeks, brows, nose, jaw and mouth in millimetres. The generated complexion reference in assets-src/characters/portrait was derived from the original Elder Glen character concept using OpenAI image generation. It is projected onto the face and blended out toward the back of the skull. Some shading, stubble and eyebrow detail remain baked into that reference. For animation, separate the remaining hair and eyelid detail from the base colour and replace the projection with a seam-tested UV bake. The sclera, iris and pupils use separate meshes. Hair is grouped by colour into editable curves.

This is a static Blender asset. It uses no legacy skeleton and is independent of the playable preview. The scene has no animation controls or runtime hair cards. Do not export the dense curve geometry directly into the game.

The revised jaw uses separate controls for the mandibular corner, chin projection and the transition to the neck. The rear scalp check probes the evaluated skin on a 10 mm grid. Each probe needs a strand point within 5 mm in projection and at least 2 mm outside the skin. This catches guide curves buried in the head. Use the rear render to check visual density between probes.
