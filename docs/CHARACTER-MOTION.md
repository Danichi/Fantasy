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

## Technique motions

Class techniques move by `src/combat/skillMotions.ts`: hand stations, torso and hip tracks layered over the legs. `/tools/skill-motions.html` draws them as film strips with any weapon in hand. See [design/skill-rework.md](design/skill-rework.md).

## Bringing in revised meshes

Keep the delivery skeleton and semantic joints compatible. In Blender, keep animator controls/IK separate from deformation bones and bake constraints into exported clips. Use a ground-level root, metres, an upright bind pose, stable knee/elbow bend planes and consistent forward direction. Bind garments to the same skeleton; normalise weights and keep at most four influences per vertex.

Review arms overhead, wide reach, a two-handed grip, torso twist, deep crouch, a long stride and death with clothing and attached weapons visible. Add twist/garment bones when the mesh needs them and author their weights; runtime IK cannot repair poor shoulder topology or fabric weighting. New nonhumanoid families need their own limb/contact definitions.

This pass improves the runtime movement foundation and preserves the existing meshes, skin weights and textures. Enemy attacks stage existing clips to match their gameplay phases. Bespoke animation polish and deformation reweighting can follow without replacing that foundation.

## Verification

`tests/character-motion.spec.ts` exercises both skeleton naming schemes, mobile/guarded legs, upper-layer weight budgets, missing directional clips, straight/unreachable IK at multiple scales, cross-slope grounding and repeated held-pose evaluation. It also runs the real three-character workshop through its practice modes.

Run the existing combat-feel, poseframes and sandbox tests when changing this pipeline. They cover render-rate-independent melee contacts, weapon ranges, pose interpolation and sandbox save isolation.

## Enemy motion and counterplay

`src/combat/enemyMotion.ts` supplies shared preparation, commitment, strike and recovery samples, bounded early tracking, smooth strike advances and an imported-clip clock. Facing locks before contact; a sidestep changes whether an attack hits rather than redirecting an attack already under way. Roaming, circling and pursuit remain adaptive. Persistent beam sweeps and radial attacks retain their authored behavior.

The shared humanoid brain uses that commitment rule for its fighters, cadets, undead, bandits and orc warriors. Its advances are tied to individual swings, and a procedural body layer loads the torso and knees over the authored weapon animation. The big fighters (`src/enemies/orc.ts`, moves in `warMoves.ts`) follow the same rule: a readable raise, a committed beat, the blow, a recovery. Grukk's war bow locks its aim before release and fires once per draw; late in the fight a volley is three deliberate shots.

Wolves have a distinct alert/circling stance, compressed bite preparation, a fixed strike lane, follow-through, and a visible recovery before retreat. An attack slot remains occupied through recovery and is released on interruption, death or disposal. Old Greyjaw uses the same body poses and commitment rules while retaining his phases, pack calls and pounces.

The base wolf is a scanned-quality model on a 35-joint skeleton (`src/creatures/wolf/rig.ts`, made by `tools/rig-wolf/`), and wolves move by `src/creatures/wolf/motion.ts`. It is driven from the paws: each stays where it was put down while the body passes over it, and their timing gives a walk, a trot or a gallop. The shoulder blades, spine, neck, ears and tail follow from that, on springs, so moods blend instead of switching. The hips and chest sink when a planted paw would not reach. `WolfVisual` only says what the wolf means (stalk, snarl, howl, bite). Up close the two nearest wolves are drawn with every triangle; further off, thinner copies take over (`wolf/scan.ts`).

The common creature gait now solves limb reach and ankle offsets in world units. Gait transitions unwrap phase offsets consistently, paw swings complete on their own clock, held poses do not advance contact history, and teleports reset contacts. This reaches the boars, spiders, stags, rats, crabs and delvers that use `Gait`. Scaled wildlife capsules match their feet origin, and contact probes include physical decks and bridges.

Boars, spiders, bats, slimes, living armour, the corrupted brother, tide wardens, sand golems and desert attackers also use committed directions or saved targets for their discrete strikes. Bats brace before diving; ordinary slime travel hops do not announce an attack. Legacy imported beasts use the preparation/strike/recovery clock for both their clips and contact window. Contact hazards such as jellyfish tentacles remain continuous hazards.

Visit `/tools/enemy-motion.html` on the dev server to practice against actual enemy controllers and rigs. Choose a wolf, alpha, orc warrior/warlord, boar, spider, bat or imported beast; observe, sidestep on commitment, or parry. WASD moves the target. Pause, step, slow motion, skeleton display, a committed-heading marker and actual-contact counters make preparation and misses inspectable without loading or changing adventure saves.

`tests/enemy-motion.spec.ts` covers update-rate-independent commitment, clip phase continuity, scaled quadruped contact, held poses, teleports, bridge support, planted paws and joint smoothness for the wolf, wolf counterplay/pack-slot cancellation, the orc capsule origin, exact bow-volley counts and the real practice roster. The creature and Old Greyjaw integration tests cover the wider fight behavior, parries, population and rewards.
