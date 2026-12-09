# Character motion

The humanoid cast uses one semantic joint contract over two existing delivery skeletons: the player's assembled UE body and townsfolk, and the Mixamo combat bodies used by orcs and undead. Model materials and textures are independent of this contract.

## Runtime contract

- `src/anim/humanoid.ts` resolves semantic joints without renaming an imported skeleton. Animation masks recognise both naming schemes and include leg twist/helper/toe descendants. Pelvis/root motion belongs to the lower body; spine, shoulders and arms belong to the upper body.
- `Animator` evaluates explicitly timed clips. Full-body actions can give locomotion a chosen amount of leg mobility. Upper-body overrides share a normalised weight budget. Forward-only clip libraries retain a gait when asked to move sideways or backwards. Gait speed uses body height relative to the ground origin, and locomotion keeps a small, smoothly limited lateral pelvis weight shift instead of weaving the torso.
- Each update starts from the last clean mixer pose. Procedural spine, hand, head and foot edits happen afterward. `Character.animate` provides this for combat actors; `HumanoidMotion` provides it for built town actors. Never feed the final IK pose back into the next mixer evaluation.
- `twoBoneIK` solves in world metres, preserves segment lengths, clamps inner and outer reach, and handles straight chains and collinear poles. It leaves wrist/ankle orientation to the grip/contact layer. Uniform character scaling is supported; nonuniform limb scaling is not an authoring target.
- `HumanoidGrounding` adapts contact heights and step distances to leg proportions. It preserves animated foot lift, matches fore/aft and lateral slopes, lowers the pelvis for downhill reach, and permits alternating repositioning steps when a planted stance turns. Contact history advances only with positive time. Release contacts on teleport, actor recycling, flight or death; shift them with moving decks.
- The player evaluates animation and attack contacts on the fixed gameplay step. Rendering interpolates captured poses. Foot IK never moves the physics capsule or advances attack timers.

Town actors apply ground contact only nearby and while upright; seated, dancing and fallen poses retain their authored legs. Enemy contact probes use physical support so dungeon floors and decks work as well as terrain. Nonhumanoid creatures keep their own gait rigs.

## Inspecting motion

Run the Vite dev server and visit `/tools/motion-review.html`. The workshop loads the live player, orc and villager without the world or save system. It provides:

- walking/reversing, running/decelerating, lateral movement, walking guard, mobile attack, turning and reach/deep-knee examples;
- a sloped surface, skeleton overlay, optional ground contact, and individual character views;
- normal, quarter and tenth speed, pause, and single-frame stepping;
- orbit and zoom to inspect shoulders, wrists, knees, ankles and weapon grips.

The villager previews town locomotion and talking rather than borrowing a fighter's stance. The workshop is a development entry point and is not part of the production game's navigation.

## Bringing in revised meshes

Keep the delivery skeleton and semantic joints compatible. In Blender, keep animator controls/IK separate from deformation bones and bake constraints into exported clips. Use a ground-level root, metres, an upright bind pose, stable knee/elbow bend planes and consistent forward direction. Bind garments to the same skeleton; normalise weights and keep at most four influences per vertex.

Review arms overhead, wide reach, a two-handed grip, torso twist, deep crouch, a long stride and death with clothing and attached weapons visible. Add twist/garment bones when the mesh needs them and author their weights; runtime IK cannot repair poor shoulder topology or fabric weighting. New nonhumanoid families need their own limb/contact definitions.

This pass improves the runtime movement foundation and leaves the existing meshes, skin weights, textures and authored clip timing intact. Bespoke animation polish and deformation reweighting can follow without replacing that foundation.

## Verification

`tests/character-motion.spec.ts` exercises both skeleton naming schemes, mobile/guarded legs, upper-layer weight budgets, missing directional clips, straight/unreachable IK at multiple scales, cross-slope grounding and repeated held-pose evaluation. It also runs the real three-character workshop through its practice modes.

Run the existing combat-feel, poseframes and sandbox tests when changing this pipeline. They cover render-rate-independent melee contacts, weapon ranges, pose interpolation and sandbox save isolation.
