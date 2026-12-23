import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { compressedGltf } from '../core/gltf';
import { G, onGraphics, SOFTWARE_GL } from '../core/settings';
import { buildCharacter, finishCharacter, type BuiltCharacter, type Look } from '../npc/charBuilder';
import { dressHero } from '../npc/sculpt';
import type { StandIn } from '../render/standIns';

// The hero's own body, for the game and the character creator alike.
//
// The main character is the Adventurer: a scanned-quality model (1.5 million
// triangles, 4K textures) on the kit's 65-bone skeleton, fingers and all, so he
// plays every clip the kit bodies play. tools/rig-hero/ made the file; his
// surface and textures are the artist's, untouched. A feminine hero has no such
// model yet and is still sculpted in code (npc/sculpt.ts).
//
// The file holds three meshes:
// - Adventurer: him, drawn as he is.
// - AdventurerSeams: small hidden patches where his arms rested on his clothes.
// - AdventurerLight: the same body thinned to 60,000 triangles. It casts his
//   shadow, is what gets measured, and is drawn in his place only where there
//   is no graphics card to draw him with, or where the player asks for it
//   (Settings, Graphics, "Your hero's model"; never by a preset).

const FILE = '/assets/characters/adventurer.glb';
let file: Promise<GLTF> | null = null;

/** Is this look worn by the scanned Adventurer (rather than sculpted)? */
export const isAdventurer = (look: { body: 'male' | 'female' }) => look.body === 'male';

const inPlay = new Set<WeakRef<THREE.Object3D>>();
const casting = new WeakMap<THREE.Object3D, THREE.Material>();
/** Draw him in full, or his light copy, as the player chose. */
function wear(model: THREE.Object3D) {
  const s = model.userData.standIn as StandIn | undefined;
  if (!s) return;
  if (!casting.has(model)) casting.set(model, s.light.material as THREE.Material);
  s.full.visible = G.hero === 'full';
  s.light.material = G.hero === 'full' ? casting.get(model)! : s.full.material;
}
onGraphics((changed) => {
  if (!changed.has('hero')) return;
  for (const ref of inPlay) {
    const model = ref.deref();
    if (model) wear(model);
    else inPlay.delete(ref);
  }
});

async function adventurer() {
  file ??= compressedGltf.loadAsync(FILE);
  const gltf = await file.catch((e) => {
    file = null; // (let a later try fetch it again)
    throw e;
  });
  const model = SkeletonUtils.clone(gltf.scene);
  let anchor: THREE.SkinnedMesh | null = null, lightBody: THREE.SkinnedMesh | null = null;
  const own = new Map<THREE.Material, THREE.Material>();
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const light = m.name.endsWith('Light'), seams = m.name.endsWith('Seams');
    // Own materials (bodies get tinted and flashed); the textures stay shared.
    const src = m.material as THREE.MeshStandardMaterial;
    let mat = own.get(src) as THREE.MeshStandardMaterial | undefined;
    if (!mat) {
      mat = src.clone();
      mat.name = 'AdventurerSkin';
      mat.userData = { ...src.userData, styleSoftness: 0, styleRim: 0.2 }; // his textures as painted
      own.set(src, mat);
    }
    m.material = mat;
    m.frustumCulled = false;
    if (light) {
      lightBody = m;
      m.userData.measure = true;
      if (!SOFTWARE_GL) {
        const cast = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
        cast.name = 'AdventurerShadow';
        m.material = cast;
      }
    } else if (!seams) {
      anchor = m;
      m.userData.noShadow = true;
      m.visible = !SOFTWARE_GL;
    }
    // Without these, three would skin all 900,000 points on the CPU to find them.
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 4);
    if (!light) m.boundingBox = new THREE.Box3(new THREE.Vector3(-4, -4, -4), new THREE.Vector3(4, 4, 4));
  });
  if (!anchor || !lightBody) throw new Error('adventurer.glb: body missing');
  if (!SOFTWARE_GL) model.userData.standIn = { full: anchor, light: lightBody } satisfies StandIn;
  wear(model);
  inPlay.add(new WeakRef(model));
  return { model, anchor: anchor as THREE.SkinnedMesh };
}

/** The hero in `look`, on the 65-bone skeleton, with `clips` ready to play. Whoever asked sets the height. */
export async function buildHero(look: Look, clips: string[] = []): Promise<BuiltCharacter> {
  if (isAdventurer(look)) {
    const { model, anchor } = await adventurer();
    model.updateMatrixWorld(true);
    return finishCharacter(model, anchor, { ...look, height: undefined, elven: false }, clips, 'adventurer');
  }
  const built = await buildCharacter(look, clips, { bare: true });
  dressHero(built.model, look);
  return built;
}
