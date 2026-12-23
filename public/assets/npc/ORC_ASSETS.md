# Orc dungeon assets

Place these three binary GLB files in exactly these paths:

- `public/assets/characters/orc.glb` - the regular orcs, and Varga One-Eye and Ulgra (rigged by `tools/rig-orcs/`).
- `public/assets/characters/grukk.glb` - Grukk, the orc warlord (rigged by `tools/rig-orcs/`).
- `public/assets/npc/orcWarchief.glb` - the White Mountains' rock trolls.
- `public/assets/models/orcHouse.glb` — overworld dungeon entrance.

The game code already references these paths, so adding the files to GitHub at those exact locations is enough for Vite to serve them automatically. No import statement or additional asset registration is required.

None of the models carries animation clips: all of them play the hero's.

Keep the asset licenses/attribution files with the project when required by the asset source.
