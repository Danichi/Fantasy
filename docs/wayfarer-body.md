# Wayfarer body study I

Use Blender 4.3.2 with Cycles. Follow [the portrait instructions](wayfarer-portrait.md) to build Portrait III first. Keep its scene and the body output in separate directories. The following commands start at the repository root.

```sh
blender -b /tmp/portrait/Wayfarer.blend --python-exit-code 1 -P tools/characters/body.py -- /tmp/wayfarer-body 1152 20
blender -b /tmp/wayfarer-body/Body.blend --python-exit-code 1 -P tools/characters/check_body.py
```

The final two arguments select image height and sample count. The output includes a packed Blender scene, four standing views and two deformation tests. All coordinates are millimetres. The nominal 1.84 m body uses the unrigged CC0 MakeHuman base and targets documented in public/assets/wayfarer/CREDITS.txt. Cloth and leather use Poly Haven CC0 sources listed there. The portrait remains attached as one assembly. A reversible mask hides its shoulder overlap beneath the shirt collar.

Select the Wayfarer body armature in Pose Mode. The 52 bones use forward kinematics. Each finger has three joints. The fitting mesh retains the underlying anatomy beneath an opaque base layer. Its mask hides areas covered by the clothes. The tunic, sleeves, trousers, boots and belt are separate weighted pieces. Their poses use dual quaternion deformation. Rest_mm stores the original surface coordinates used by Blender materials.

| Frame | Pose |
| --- | --- |
| 1, 41, 81 | Rest |
| 21 | Left arm reach |
| 61 | Stride |

These keyframes test how the clothes follow the joints. The stride is a single pose, without a walk cycle or root travel. The reach has no object constraint. The root has a baked height correction for the current clip. If you change the poses, check the soles again. The validation script checks packed assets, mesh weights, the reaching hand, the return to rest and minimum sole height at every frame. It does not certify joint or garment intersections in arbitrary poses.

The body is a Blender authoring study. Runtime export would require material baking, hair conversion, testing linear skinning and suitable animation clips. No changes to campaign or Sunwheel player assets are required to view this study.
