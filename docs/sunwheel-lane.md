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

The traveller uses the bundled CC0 Quaternius male base, ranger clothing and hair, the campaign Character, Animator, RigLayer and Equipment classes, and a separate relaxed idle. The mantle follows the shoulder line with procedural wind and turn response. The lane walker remains the authority for floor and wall collisions. Jump elevates the visual body and viewpoint, so it cannot clear blockers. Reaching is an IK gesture toward action anchors. It does not grasp objects or control hinges.

Run `npx playwright test tests/traveller.spec.ts tests/architecture.spec.ts` to exercise movement, equipment restoration, camera clearance and the lane routes.
