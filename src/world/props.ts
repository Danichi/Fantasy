import * as THREE from 'three';
import { paintedMaterials, paintedMaterial, paintedDecal } from '../render/painted';
import type { WorldMats } from './buildings';
import { buildCrypt } from './crypt';
import { buildVerges } from './glen/verges';
import { buildMineEntrance } from './mineEntrance';
import { district } from './glen/district';
import type { FX } from '../fx/particles';

const TEX = '/assets/textures/';

/**
 * The photographic sets these surfaces used to be made of, each with the
 * painting that replaces it and the photo's average colour (linear). Dungeon
 * and landmark tints were tuned against the photos, so a painting is tinted
 * to come out the same colour on the whole: the mood stays, the surface is
 * now hand-painted like the rest of the world (docs/ART-DIRECTION.md §1).
 */
const PAINTED: Record<string, [string, number, number, number]> = {
  castle_brick_07: ['dungeon_wall', 0.188, 0.085, 0.042],
  cobblestone_floor_08: ['flagstones', 0.298, 0.271, 0.228],
  rock_face_03: ['rock', 0.23, 0.144, 0.082],
  weathered_peeling_timber: ['timber', 0.171, 0.148, 0.118],
  wood_planks_grey: ['planks', 0.062, 0.059, 0.052],
  white_plaster_rough_01: ['plaster', 0.204, 0.167, 0.097],
};

/** `painting` picks another painting than the photo's usual stand-in (dressed blocks for a pillar, not a rock face). */
export function pbr(loader: THREE.TextureLoader, id: string, opts: THREE.MeshStandardMaterialParameters = {}, aniso = 4, desaturate = 0, painting?: string) {
  const swap = PAINTED[id];
  if (swap) {
    // What the photo came out as: its average, greyed as asked, times the tint.
    const avg = new THREE.Color(swap[1], swap[2], swap[3]);
    const grey = avg.r * 0.3 + avg.g * 0.55 + avg.b * 0.15;
    avg.lerp(new THREE.Color(grey, grey, grey), desaturate);
    if (opts.color !== undefined) avg.multiply(new THREE.Color(opts.color as THREE.ColorRepresentation));
    const painted = paintedMaterial(painting ?? swap[0], opts, aniso, avg);
    if (painted) return painted;
  }
  const load = (m: string, srgb: boolean) => {
    const t = loader.load(`${TEX}${id}_${m}_1k.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const arm = load('arm', false);
  const mat = new THREE.MeshStandardMaterial({ map: load('diff', true), normalMap: load('nor_gl', false), roughnessMap: arm, aoMap: arm, aoMapIntensity: 0.6, ...opts });
  if (desaturate > 0) {
    // Pull the texture's own colour toward grey (e.g. reddish photo rock -> granite).
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), ${desaturate.toFixed(2)});`,
      );
    };
  }
  return mat;
}

export type World = Awaited<ReturnType<typeof buildWorld>>;

export async function buildWorld(scene: THREE.Scene, renderer: THREE.WebGLRenderer, fx: FX) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // Shared valley materials for regional buildings and landmarks.
  const m: WorldMats = {
    ...paintedMaterials(aniso),
    // Windows read dark by day with only a faint warm glow.
    glass: new THREE.MeshStandardMaterial({ color: 0x2c3440, emissive: 0xffa040, emissiveIntensity: 0.28, roughness: 0.25, metalness: 0.2 }),
    // Painted leaded windows (dark, and lit from inside) and plank doors for houses.
    window: paintedDecal('window', aniso) ?? undefined,
    windowLit: paintedDecal('window', aniso, 0xffb055) ?? undefined,
    door: paintedDecal('door', aniso) ?? undefined,
  };

  const glen = await district(scene, renderer);
  const crypt = buildCrypt(scene, m, fx);
  buildVerges(scene);
  const mineEntrance = buildMineEntrance(scene, m, fx);
  return { ...glen, crypt, mineEntrance, mineDoor: mineEntrance.door, mats: m, update: glen.village.update };
}
