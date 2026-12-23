import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { captureRest, retargetClip, HUMANOID_TO_UE } from '../anim/retarget';
import { dressFolk } from './sculpt';

// Character builder (docs/ART-DIRECTION.md §7). Everyone in the game, the hero
// included, is sculpted in code (npc/sculpt.ts). This file supplies what the
// sculptor needs: one of four 65-bone rigs (Quaternius' CC0 outfits, stripped to
// their skeletons by tools/strip-rigs.mjs) and the animations, retargeted onto it.

const BASE = '/assets/characters/';
const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();
const load = (file: string) => {
  if (!cache.has(file)) cache.set(file, loader.loadAsync(BASE + file));
  return cache.get(file)!;
};

export type Hair = 'long' | 'buns' | 'buzzed' | 'buzzedfemale' | 'simpleparted' | null;

/**
 * What sets a named character apart from the crowd (npc/sculpt.ts builds it):
 * a cut of clothes, armour, and the pieces worn over them.
 */
export interface Garb {
  /** the cut of the main garment: a fitted belted tunic, or a robe to the ankles under a mantle */
  cut?: 'tunic' | 'robe';
  /** plate: cuirass, gorget, both pauldrons, tassets, vambraces, greaves */
  armour?: boolean;
  /** a tabard down the front and back (accent colour) */
  tabard?: boolean;
  /** a cloak down the back, or a half-cape over the left shoulder (accent colour) */
  cloak?: 'full' | 'half';
  /** a broad sash at the waist with a tail at the hip (second colour) */
  sash?: boolean;
  /** a long scarf with two tails down the back (second colour) */
  scarf?: boolean;
  /** a work apron: bib and skirt */
  apron?: 'leather' | 'linen';
  hat?: 'kerchief' | 'straw';
  /** a satchel at the hip on a strap across the chest */
  satchel?: boolean;
  /** tall boots whatever the outfit */
  tallBoots?: boolean;
  /** a beard down to the chest */
  longBeard?: boolean;
  /** a broader, heavier frame (1 = as everyone) */
  build?: number;
  /** cloak, cape, mantle and tabard */
  accent?: number;
  /** sash and scarf */
  second?: number;
  /** edging on robes and mantles */
  trim?: number;
  /** plate */
  metal?: number;
}

export interface Look {
  /** Forest residents retain their pointed ears on the shared animated rig. */
  elven?: boolean;
  /** a named character's own outfit */
  garb?: Garb;
  body: 'female' | 'male';
  outfit: 'peasant' | 'ranger';
  hood?: boolean;
  pauldron?: boolean;
  bracers?: boolean;
  hair?: Hair;
  beard?: boolean;
  /** multiplies the painted base tone (white = as painted) */
  skin?: number;
  hairColor?: number;
  /** signature colour: saturated cloth is hue-rotated toward it */
  cloth?: number;
  /** pale linen is dyed toward this */
  linen?: number;
  /** standing height in metres */
  height?: number;
}

export interface BuiltCharacter {
  root: THREE.Group; // feet at the origin, facing +Z
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  bones: Map<string, THREE.Bone>;
  skeleton: THREE.Skeleton;
  /** load more clips onto this character later (only when needed) */
  addClips?: (keys: string[]) => Promise<void>;
}

// Measuring a character and retargeting every clip depend only on the rig and
// the look's silhouette, so they are done once per combination and shared.
const heightCache = new Map<string, number>();
const restCache = new Map<string, ReturnType<typeof captureRest>>();
const retargetCache = new Map<string, THREE.AnimationClip>();

// ---- animation clips --------------------------------------------------------------

const CLIP_FILES: Record<string, string> = {
  idle: '/assets/anims/idle.glb',
  idle_tired: '/assets/anims/idle_tired.glb',
  talk: '/assets/anims/talk.glb',
  walk: '/assets/anims/walk.glb',
  sit: '/assets/anims/sit.glb',
  farm: '/assets/anims/farm.glb',
  water: '/assets/anims/water.glb',
  chop: '/assets/anims/chop.glb',
  cheer: '/assets/anims/cheer.glb',
  drink: '/assets/anims/drink.glb',
  arms: '/assets/anims/arms.glb',
  fix: '/assets/anims/fix.glb',
  dance: '/assets/anims/dance.glb',
  crouch: '/assets/anims/crouch.glb',
  // Combat and work clips (phase 4): bandits, foraging, farming, fishing.
  ...Object.fromEntries(['sword_idle', 'sword_attack', 'sword_combo', 'hit', 'death', 'jog', 'bow_aim', 'bow_shoot', 'pickup', 'harvest', 'plant', 'watering', 'pick_tree', 'fish_cast', 'fish_idle', 'fish_reel'].map((k) => [k, `/assets/anims/${k}.glb`])),
};
const clipCache = new Map<string, Promise<{ clip: THREE.AnimationClip; rest: ReturnType<typeof captureRest> } | null>>();
function loadClip(key: string) {
  if (!clipCache.has(key)) {
    clipCache.set(key, loader.loadAsync(CLIP_FILES[key]).then((g) => {
      const clip = g.animations[0];
      if (!clip) return null;
      return { clip, rest: captureRest(g.scene) };
    }).catch(() => null));
  }
  return clipCache.get(key)!;
}

// ---- assembly -----------------------------------------------------------------------

const firstSkinned = (o: THREE.Object3D) => {
  let found: THREE.SkinnedMesh | null = null;
  o.traverse((c) => {
    if (!found && (c as THREE.SkinnedMesh).isSkinnedMesh) found = c as THREE.SkinnedMesh;
  });
  return found as THREE.SkinnedMesh | null;
};

/**
 * Build a character in `look`: the body, face and clothes sculpted as one smooth
 * mesh (one draw call). `bare: true` returns the undressed rig instead, for the
 * hero and the creator, who are sculpted in parts (`dressHero`).
 */
export async function buildCharacter(look: Look, clips: string[] = ['idle', 'talk'], opts: { bare?: boolean } = {}): Promise<BuiltCharacter> {
  const rigG = await load(`rig_${look.body}_${look.outfit}.glb`);
  const model = SkeletonUtils.clone(rigG.scene);
  model.updateMatrixWorld(true);
  if (!opts.bare) dressFolk(model, look);
  // (A bare rig has no body to measure: whoever dresses it sets its height.)
  return finishCharacter(model, firstSkinned(model)!, opts.bare ? { ...look, height: undefined } : look, clips);
}

/** Height, animations and bounds for a dressed character (`rig` names its skeleton, for the shared caches). */
export async function finishCharacter(model: THREE.Object3D, anchor: THREE.SkinnedMesh, look: Look, clips: string[], rig = `${look.body}|${look.outfit}`): Promise<BuiltCharacter> {
  // Normalise height (the rig is in metres already; this only fine-tunes).
  const root = new THREE.Group();
  root.add(model);
  // The rig's rest pose, before any height scaling (retargeting is scale-independent).
  let rest = restCache.get(rig);
  if (!rest) {
    rest = captureRest(model);
    restCache.set(rig, rest);
  }
  if (look.height) {
    const hk = `${rig}|${!!look.hood}|${!!look.pauldron}|${look.hair ?? ''}|${!!look.beard}`;
    let h = heightCache.get(hk);
    if (h === undefined) {
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      h = box.max.y - box.min.y;
      heightCache.set(hk, h);
    }
    if (h > 0.5) model.scale.multiplyScalar(look.height / h);
  }

  // Animations, retargeted onto this rig (once per rig and clip).
  const mixer = new THREE.AnimationMixer(model);
  const addClips = async (keys: string[]) => {
    for (const key of keys) {
      const ck = `${rig}|${key}`;
      let clip = retargetCache.get(ck);
      if (!clip) {
        const c = await loadClip(key);
        if (!c) continue;
        clip = retargetClip(c.clip, c.rest, rest, HUMANOID_TO_UE);
        clip.name = key;
        retargetCache.set(ck, clip);
      }
      mixer.clipAction(clip);
    }
  };
  await addClips(clips);
  const bones = new Map<string, THREE.Bone>();
  for (const b of anchor.skeleton.bones) bones.set(b.name, b);
  if (look.elven) {
    const head = bones.get('Head') ?? [...bones.values()].find(b => /^head$/i.test(b.name));
    if (head) for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.32, 5), new THREE.MeshStandardMaterial({ color: look.skin ?? 0xe6d7bd, roughness: 0.85 }));
      ear.name = 'ElvenEar'; ear.position.set(side * 0.15, 0.08, 0.01); ear.rotation.z = -side * 1.1; head.add(ear);
    }
  }
  // A SkinnedMesh with no bounding sphere gets one on its first render (three
  // sorts by it even with frustum culling off) by skinning every vertex on the
  // CPU: a stall each time a townsperson is built or baked for a sprite. The
  // bind-pose sphere of the (shared, cheap to measure) geometry, a little
  // inflated for limbs in motion, does the same job.
  model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || m.boundingSphere) return;
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    const s = m.geometry.boundingSphere;
    if (s) m.boundingSphere = new THREE.Sphere(s.center.clone(), s.radius * 1.5);
  });
  return { root, model, mixer, bones, skeleton: anchor.skeleton, addClips };
}
