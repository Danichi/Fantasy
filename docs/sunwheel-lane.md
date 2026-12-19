# Sunwheel Lane

Run `npm run desktop:architecture` or use `/?architecture&quality=balanced&showers` on the Vite server. The optional showers flag starts the paving wet. The lane uses the shared sky, renderer, post-processing and weather. It has its own temporary bag and never touches the campaign save. Reloading resets the study.

Drag to turn, walk with WASD, hold Shift to run and press E near the target. I opens your pack, T steps through daylight and C cycles clear, rain and fog. H hides the interface.

## Walking routes

- Turn left at the cottage. Walk through to the back garden, gather lavender and return to the copper still.
- At the inn across from the shop, take a commission from the papers by the entrance. Buy a blank at the shop, temper it at the anvil and return to the papers for the reward.
- Rent a room at the inn counter. Take the stairs up, cross the gallery, open the balcony doors and return to a bed to rest.
- Visit the shop's top floor by following the first landing around to the second staircase. The private chest is locked.

## Building conventions

Each Plot uses metres, with the front at local +Z. Its root and colliders share the same horizontal translation and yaw. Shells, fittings and interactive anchors use local coordinates. Kit batches repeated primitives by shape and material. Animated door leaves use independent pivots. A door action only changes the target hinge angle. Walker advances through the physical opening in small increments and follows a ramp under each stair flight. Update the rise, tread span, opening and guard colliders together when changing stairs.

The study uses a level site and a walking-only collision model. Campaign adoption still needs terrain attachment, integration with character physics and navigation, regional styles, streaming and persistent quest and ownership state. The existing campaign door registry is unchanged.

Run `npx playwright test tests/architecture.spec.ts` for the route and sample economy checks.

## Player study

Launch `/?architecture&player&quality=balanced&hour=9` to test the traveller. Drag to orbit and roll the wheel to change camera distance. V switches perspective. WASD jogs, X held while moving walks, Shift sprints and Space jumps. E triggers the nearest available action. Open the pack with I and use 1–3 to stow or wear the cloak, pauldrons and gauntlets.

This variant stores the lane counters and equipped item IDs in local storage under `sunwheel.traveller.v1`. Reloading restores those values at the entrance. The campaign save, position, time of day and door angles are independent. The original architecture view still resets on reload.

Use `/?architecture&player&portrait&quality=balanced&hour=9` for a close inspection. Scroll back to return to the wider view.

The traveller loads an independently skinned 59-joint GLB. The raw hm08 mesh supplies anatomical landmarks. The builder defines the hierarchy, bind transforms and weights. The runtime computes stance, swing, foot targets, grip, gaze and blinking directly from distance, time and interaction state. It shares the generic two-bone solver and item slot logic with the campaign. It does not load the combat body, Quaternius rig or animation clips. The mantle follows the shoulder line with procedural wind and turn response. The lane walker remains the authority for floor and wall collisions. Jump elevates the visual body and viewpoint, so it cannot clear blockers. Reaching is an IK gesture toward action anchors. It does not grasp objects or control hinges.

Run `npx playwright test tests/traveller.spec.ts tests/architecture.spec.ts` to exercise movement, equipment restoration, camera clearance and the lane routes.

### Rebuilding the traveller

Run `python3 tools/characters/wayfarer.py` with NumPy installed. This rebuilds the GLB from the checked-in CC0 base, male morphs and hair proxy. The finished maps are separate WebP files. See `public/assets/wayfarer/CREDITS.txt` for authors and sources. The skin uses the Bronze diffuse and Aksel normal textures in the same hm08 UV space. The wool, linen and leather maps are 1024px derivatives of the Dora material sources.

The rest frame uses +Y up, +Z forward and metres. Left and right joints use l and r prefixes. Finger names encode side, digit (thumb first) and phalanx (proximal first). Inspect both sides of the body after changes, particularly hip flexion, elbow poles and the cloak's shoulder line.
