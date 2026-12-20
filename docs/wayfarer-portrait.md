# The Wayfarer • head study

Use Blender 4.3.2 with Cycles. From the repository root run the following in a fresh output directory.

```sh
blender -b --python-exit-code 1 -P tools/characters/portrait.py -- /tmp/portrait 900 36
blender -b /tmp/portrait/Wayfarer.blend --python-exit-code 1 -P tools/characters/check_portrait.py
```

The last two arguments set the main render width and sample count. The build saves an editable scene before rendering Portrait, Front, Profile and Rear. The face views share the same lights, camera radius and focal length. Rear shows the waves down the back of the head with the lights repositioned. All artwork is embedded in the scene. The camera, lights and temporary collar pieces are for portrait review. The open neck and shoulders are cropped for this framing.

The face uses the CC0 MakeHuman hm08 mesh and three macro targets listed in public/assets/wayfarer/CREDITS.txt. The script adjusts the cheeks, brows, nose, jaw and mouth in millimetres. The reference files in assets-src/characters/portrait are AI-generated studies of the Elder Glen concept. The front image and the two panels of angles.png were annotated manually in pixels. The register function fits 18 feature centers with regularized least squares, mirrors bilateral corrections, and interpolates them across the mesh with Gaussian radial basis functions. The cameras approximate an orthographic projection. The input images are illustrations with small inconsistencies, so this fit provides an artistic guide. Eye contact constraints and local sculpt adjustments preserve the eyelids, soften the nasal bridge and raise the jaw angle.

The build blends the front image with the profile on both sides of the head and the oblique view at the temples, bakes pigment to a 3072-square atlas using the base mesh UV seams and packs the result. The hidden scalp and neck use fallback pigmentation. Some shading, stubble and eyebrow detail remain baked in. The sclera, iris and pupils use separate meshes. Hair is grouped by colour into editable curves.

To compare the previous Blender study at the same camera positions and illumination, load the new scene and supply the old scene path and an empty output directory. The comparison uses 12 samples per view to limit CPU time.

```sh
blender -b /tmp/portrait/Wayfarer.blend --python-exit-code 1 -P tools/characters/compare_portrait.py -- /tmp/old/Wayfarer.blend /tmp/portrait/previous
```

This is a static Blender asset. It uses no legacy skeleton and is independent of the playable preview. The scene has no animation controls or runtime hair cards. Do not export the dense curve geometry directly into the game.

The revised jaw uses separate controls for the mandibular corner, chin projection and the transition to the neck. The rear scalp check probes the evaluated skin on a 10 mm grid. Each probe needs a strand point within 5 mm in projection and at least 2 mm outside the skin. This catches guide curves buried in the head. Use the rear render to check visual density between probes.
