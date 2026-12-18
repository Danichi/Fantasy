# Lantern Bridge lighting study

Run `npm run desktop:journey` and press **B** for the river camera.
**G** switches the arch lighting and waterline material together. **T** changes
time of day. **H** hides the controls. Use **B** again to reset the view.

## Lighting

The offline WebGPU solver treats one arch as a convex enclosure with open
ends. It divides the inner stone and water into 2,304 patches. Each pass
integrates the visible solid angle of the other patches with a cosine weight
at both ends. The first pass estimates exposure to uniform exterior light.
Three further passes propagate the diffuse return of limestone and water.

The game samples a shared 64 × 24 linear texture across five openings. RGB
holds total transfer and alpha records exterior visibility for comparison.
The shader scales ambient and environment light with this result while
the direct sun and its shadows remain live. A separate wetness mask changes
stone colour and roughness above the river. The runtime remains WebGL 2.

This approximation assumes a constant water level and identical surroundings
at every opening. It omits the banks, individual projecting blocks and moving
objects from the bake. It cannot reproduce moving caustics or mirror reflections.

## Rebuilding

From the project root run `node tools/bake-lantern.mjs` with Playwright
Chromium installed. Set CHROMIUM to a local Chromium executable if needed.
On software-only test machines set PW_SWIFTSHADER=1. The bake runs on a
blank page served in memory by Playwright and writes lanternBake.json.

If the bridge dimensions or water level change, update the solver geometry
and run `npx playwright test tests/lanternLight.spec.ts` to verify alignment.
