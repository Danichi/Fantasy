import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { physics } from '../../physics/physics';
import { markClimbable } from '../../player/traversalSurfaces';
import type { Player } from '../../player/player';
import type { FX } from '../../fx/particles';
import type { WheelNode } from '../../story/sunwheel';
import type { Interactable } from '../../dungeon/instance';
import { Undead } from '../../enemies/undead';
import { LivingArmour } from '../../enemies/livingArmour';
import { normalAt } from '../terrainHeight';
import { darkHeightAt as heightAt } from './landform';
import { waterSurfaceAt } from '../waterLevel';
import { REGIONS } from '../regionDefinitions';
import { SCARS, onMap } from './land';
import type { Tether } from './tether';
import { DarkScenery } from './scenery';
import { wheelBronze } from './masonry/stone';
import { gravewoodClaims } from './gravewoodDark';
import { DARK_U } from '../../render/darkSky';
import { GLEN_FIRE } from './glenDark';
import { GLEN_PACKS, glenClaims } from './landform/glenLand';
import { AURELLE_HEARTH } from './aurelleDark';
import { AURELLE_PACKS, aurelleClaims, MID } from './landform/aurelleLand';
import { RuinKit, ruin, mirror, ruinMats, weathered, RUIN_KINDS, RUIN_R, type Ruin, type MirrorKind, type RuinKind } from './ruins';

// The explorable Dark (the old Gravewood mirror, everywhere): the same land in
// the same place, crimson by day and black by night. Nothing anyone built
// stands in it (the physics veil switches the living world's walls off). What
// grows, the water and the skyline are the scenery's (scenery.ts). Old ruins rise
// out of the fields, and every town has a burned mirror where it stands: the
// capital's is a palace older than the one above, with a statue whose face
// was cut away. Shades rise in packs, the seven scars keep their memories and
// their knights, and black-iron caches hold what the Dark's dead left behind.
//
// Everything streams around the player and is disposed on the way out.

const hash = (x: number, z: number, k = 0) => {
  const v = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

type Foe = Undead | LivingArmour;

export interface DarkWorldDeps {
  /** the danger of a place (the living world's zone level there) */
  level(x: number, z: number): number;
  /** hand out a cache's spoils; returns what was in it, for the toast */
  loot(at: THREE.Vector3, tier: number): string;
  toast(text: string): void;
  /** show a stone's words (a dialogue box) */
  read(title: string, text: string): void;
  /** a few things the living world lends the Dark (the Lost Lanterns' interaction) */
  borrowed(): Interactable[];
}

interface Site {
  key: string;
  x: number;
  z: number;
  r: number;
  build(): Ruin;
  built?: Ruin;
  solids?: RAPIER.Collider[];
  /** only mirrors: the name to tell you on first sight */
  seen?: { flag: string; text: string };
  /** only mirrors: a stone to read by the fire */
  stone?: Interactable;
}

interface Cache {
  key: string;
  at: THREE.Vector3;
  tier: number;
  mesh: THREE.Group;
  action: Interactable;
}

interface Pack {
  key: string;
  x: number;
  z: number;
  foes: Foe[];
}

/** The ruined mirror of every living place, by the place's kind. */
function mirrorKind(id: string, kind: string): MirrorKind | null {
  if (id === 'royalCapital') return 'palace';
  if (id === 'elvenSanctum') return 'tree';
  if (/frostpeak|deepHold|frosthold/.test(id)) return 'hold';
  if (/sunspire|rustMarket|waystop/.test(id)) return 'glass';
  if (kind === 'port' || id === 'portAurelle') return 'harbour';
  if (/town|city|capital|castle/.test(kind)) return 'town';
  return null;
}

/** Elder Glen's is no heap of ruins but a place of its own (glenDark.ts): only its words and its fire are kept here. */
const GLEN = { x: -30, z: -10, r: 40, seen: 'Elder Glen, in the Dark: a walled city on the river, older than the village by an age. The granaries are full. Nobody has lived here, on this side, for a very long time.' };
/** Nor is Port Aurelle's (aurelleDark.ts). */
const AURELLE = { r: 238, seen: 'Port Aurelle, in the Dark: a harbour dug in the bed of a sea that had gone away. When the water came back, they kept the gate shut. It has leaned on that wall ever since.' };
/** Ground these places keep: nothing is scattered on it. */
const claimed = (x: number, z: number) => glenClaims(x, z) > 0 || aurelleClaims(x, z) > 0;
const MIRROR_TEXT: Record<MirrorKind, (name: string) => string> = {
  town: (n) => `${n}, in the Dark: ash where the houses stand, and graves where the square is. Nobody has lived here, on this side, for a very long time.`,
  harbour: (n) => `${n}, in the Dark. The sea here is black and still, and the hulls on the shore are older than any ship you know.`,
  palace: () => 'A palace stands here in the Dark, older than the one above it. A sunwheel the size of a house has fallen in its court. Every statue\'s face has been cut away.',
  tree: () => 'The World Tree, in the Dark: stone to the crown, and long dead. Something burned this forest without ever letting the sun go down.',
  hold: (n) => `${n}, in the Dark: a gate split down the middle, and the mountain behind it burned hollow.`,
  glass: (n) => `${n}, in the Dark: spires of black glass, where a sun that never set melted the sand.`,
};

/** What's written by each mirror's fire: the old history, a line at a time. */
const MIRROR_STONE: Record<MirrorKind, [string, string]> = {
  town: ['A scorched hearthstone', 'Someone scratched words into it with a knife: "We kept the lamps lit, as we were told. We kept them lit."'],
  harbour: ['A mooring post', 'Carved with tally marks, hundreds of them, and underneath: "No nights between. Only days."'],
  palace: ['The faceless king\'s plinth', 'Its inscription has been chiselled away, all but one word, low in the corner where the chisel couldn\'t reach: LAMPLIGHTER.'],
  tree: ['The stone bark', 'Words cut in the elves\' oldest script: "The sun stood over us for a hundred years, and we burned rather than kneel to it."'],
  hold: ['The split gate', 'The dwarf rune for "debt", cut into the stone a hundred times over, each one deeper than the last.'],
  glass: ['Under the black glass', 'Furrows. Straight rows, a hand apart, sealed under the glass. This was farmland once.'],
};

/** An eight-spoked wheel, a little worn: the Dawn's own sign, standing in the Dark. */
function sunwheelGeo() {
  const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(1.2, 0.13, 10, 44), new THREE.TorusGeometry(0.98, 0.045, 8, 44), new THREE.TorusGeometry(0.27, 0.09, 10, 24), new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1, 0.7)];
  for (let i = 0; i < 8; i++) parts.push(new THREE.CylinderGeometry(0.045, 0.075, 0.86, 8).translate(0, 0.72, 0).rotateZ((i * Math.PI) / 4));
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  for (const p of parts) p.dispose();
  return g;
}

function dry(x: number, z: number, slope = 0.82) {
  if (!onMap(x, z)) return false;
  const w = waterSurfaceAt(x, z);
  if (w !== null && w > heightAt(x, z) - 0.2) return false;
  return normalAt(x, z).y > slope;
}
/** The nearest dry, level spot to a point (searching outward), or null. */
function dryNear(x: number, z: number, reach: number, slope = 0.86) {
  if (dry(x, z, slope)) return [x, z] as [number, number];
  for (let r = 8; r <= reach; r += 8)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r * 0.1,
        px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r;
      if (dry(px, pz, slope)) return [px, pz] as [number, number];
    }
  return null;
}
/** Walk the far country before anyone arrives, a few milliseconds at a time: the lie of
 * the land is remembered once looked up, and arriving mustn't wait on it. */
export async function surveyDark() {
  const spots: [number, number, number][] = [...SCARS.map((s) => [s.x, s.z, Math.max(120, s.r)] as [number, number, number]), ...Object.values(REGIONS).flatMap((reg) => reg.landmarks).filter((l) => mirrorKind(l.id, l.kind)).map((l) => [l.x, l.z, 160] as [number, number, number])];
  let t = performance.now();
  for (const [x, z, reach] of spots)
    for (let r = 0; r <= reach; r += 8) {
      let found = false;
      for (let i = 0; i < (r ? 16 : 1) && !found; i++) {
        const a = (i / 16) * Math.PI * 2 + r * 0.1;
        found = dry(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.8);
      }
      if (found) break;
      if (performance.now() - t > 4) {
        await new Promise((ok) => setTimeout(ok, 8));
        t = performance.now();
      }
    }
}

export class DarkWorld {
  readonly group = new THREE.Group();
  readonly actions: Interactable[] = [];
  readonly foes = new Map<string, Foe>();
  private nodes: WheelNode[] = [];
  private mats = ruinMats();
  private crackMat = new THREE.MeshBasicMaterial({ color: 0x6a3cff, side: THREE.DoubleSide, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  private glow = wheelBronze();
  /** A memory: a drop of the living world's own daylight, turning over on itself. */
  private echo = new THREE.ShaderMaterial({
    uniforms: DARK_U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float dkTime; varying vec3 vN,vV,vO; void main(){ vO=position; vec3 q=position; q.y+=sin(dkTime*.9+modelMatrix[3].x)*.09; vec4 p=modelViewMatrix*vec4(q,1.); vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `uniform float dkTime; varying vec3 vN,vV,vO;
      void main(){ float f=max(0.,dot(normalize(vN),normalize(vV))); vec3 p=vO*3.4; float t=dkTime*.35;
        for(int i=0;i<4;i++) p+=.62*sin(p.yzx*1.35+t+float(i)*1.7);
        float w=pow(.5+.5*sin(p.x+p.y*.7),3.), core=pow(f,7.), halo=pow(f,2.2);
        vec3 c=vec3(.20,.50,.56)*halo*(.16+.55*w)+vec3(.95,1.02,.86)*core*(.55+.35*w)+vec3(.95,.72,.38)*halo*w*.10;
        gl_FragColor=vec4(c*smoothstep(0.,.25,f),1.); }`,
  });
  /** Soft at its edges, and lost in the sky as it climbs. */
  private shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN,vV; varying float vH; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-p.xyz; vH=position.y/60.+.5; gl_Position=projectionMatrix*p; }`,
    fragmentShader: `varying vec3 vN,vV; varying float vH; void main(){ vec3 n=normalize(vN),v=normalize(vV); float e=abs(dot(normalize(n.xz+1e-5),normalize(v.xz+1e-5))); gl_FragColor=vec4(vec3(1.,.66,.34)*.045*pow(e,2.5)*pow(1.-vH,2.2)*smoothstep(0.,.03,vH),1.); }`,
  });
  private props = new THREE.Group();
  private graves: THREE.InstancedMesh;
  private solids: RAPIER.Collider[] = [];
  private sites: Site[] = [];
  private mirrors: Site[] = [];
  private caches = new Map<string, Cache>();
  private packs = new Map<string, Pack>();
  private cleared = new Set<string>();
  private fireLight = new THREE.PointLight(0xa66bff, 0, 22, 1.6);
  private dressedAt = new THREE.Vector3(Infinity, 0, Infinity);
  private sitesAt = new THREE.Vector3(Infinity, 0, Infinity);
  private memorySpots = new Map<string, THREE.Vector3>();
  private ashT = 0;
  private geos: THREE.BufferGeometry[] = [];

  constructor(
    private scene: THREE.Scene,
    private fx: FX,
    private tether: Tether,
    private wheel: (n: WheelNode) => void,
    private memory: (id: string, text: string) => void,
    private d: DarkWorldDeps,
    readonly scenery: DarkScenery
  ) {
    this.group.name = 'The explorable Dark';
    this.group.add(this.props, this.fireLight);
    const graveGeo = weathered(0.72, 1.5, 0.24, 5, 0.05);
    this.geos.push(graveGeo);
    this.graves = new THREE.InstancedMesh(graveGeo, this.mats.stone, 1400);
    this.graves.count = 0;
    this.graves.frustumCulled = false;
    this.graves.castShadow = true;
    this.group.add(this.graves);
    scenery.wilds.claims = (x, z) => Math.max(gravewoodClaims(x, z), this.onSite(x, z, 3) || this.nearNode(x, z, 9) ? 1 : 0);
    scenery.enter(this.group.position);
  }
  /** How many of the dead forest's trees stand round you. */
  get standing() {
    return this.scenery.wilds.standing;
  }

  /** The ground in the Dark is the living ground. */
  height = (x: number, z: number) => heightAt(x, z);
  at(x: number, z: number, above = 0) {
    return new THREE.Vector3(x, heightAt(x, z) + above, z);
  }
  /** Where a scar's memory stone stands. */
  memoryAt(id: string) {
    return this.memorySpots.get(id) ?? null;
  }

  private nearNode(x: number, z: number, r: number) {
    return this.nodes.some((n) => Math.hypot(n.pos.x - x, n.pos.z - z) < r);
  }
  private onSite(x: number, z: number, pad = 0) {
    for (const s of this.sites) if (Math.hypot(s.x - x, s.z - z) < s.r + pad) return true;
    for (const s of this.mirrors) if (Math.hypot(s.x - x, s.z - z) < s.r + pad) return true;
    return false;
  }

  start(nodes: WheelNode[]) {
    this.nodes = nodes;
    this.scene.add(this.group);
    // The Sunwheels: a low dais, the ring, and a shaft of light you can see from far off.
    const ring = sunwheelGeo(),
      dais = weathered(4.4, 0.42, 4.4, 9, 0.06),
      shaft = new THREE.CylinderGeometry(0.16, 0.3, 60, 16, 1, true);
    this.geos.push(ring, dais, shaft);
    for (const n of nodes) {
      const p = n.pos.clone();
      p.y = heightAt(p.x, p.z);
      const r = new THREE.Mesh(ring, this.glow);
      r.position.copy(p).y += 1.7;
      r.rotation.y = Math.PI / 5; // (square to the sun's arc)
      r.castShadow = true;
      const s = new THREE.Mesh(shaft, this.shaftMat);
      s.position.copy(p).y += 30;
      this.props.add(r, s);
      // (in the Gravewood the wheel stands in its own court)
      if (gravewoodClaims(p.x, p.z) < 0.5) {
        const b = new THREE.Mesh(dais, this.mats.stone);
        b.position.copy(p).y -= 0.08;
        b.receiveShadow = true;
        this.props.add(b);
      }
      this.actions.push({ pos: p, radius: 4.3, level: 4, label: () => `Sunwheel • ${n.name}`, enabled: () => true, action: () => this.wheel(n) });
    }
    // The seven scars: a floor of fused glass, a ring of leaning stones, a memory on a plinth.
    for (const s of SCARS) {
      const spot = dryNear(s.x, s.z, Math.max(120, s.r), 0.8) ?? [s.x, s.z];
      const [cx, cz] = spot;
      const R = Math.min(46, s.r * 0.4);
      if (glenClaims(cx, cz) > 0.5) this.orb(s.id, cx, cz); // (the First Wound is a crater of its own)
      else this.scar(s.id, cx, cz, R);
      const p = this.at(cx, cz);
      this.memorySpots.set(s.id, p);
      this.actions.push({
        pos: p,
        radius: 3,
        level: 4,
        label: () => (this.tether.flags['dark:memory:' + s.id] ? `Recall • ${s.name}` : `Ancient memory • ${s.name} (+${Math.min(18, 900 - this.tether.capacity)}s tether)`),
        enabled: () => true,
        action: () => this.memory(s.id, s.text),
      });
      this.sites.push({ key: 'scar:' + s.id, x: cx, z: cz, r: R + 6, build: () => ({ group: new THREE.Group(), boxes: [], fires: [] }) });
    }
    // The mirrors of the living places.
    const seenAt: [number, number, number][] = [[MID.x, MID.z, 262]];
    const order = Object.values(REGIONS)
      .flatMap((reg) => reg.landmarks)
      .map((l) => ({ l, kind: mirrorKind(l.id, l.kind) }))
      .filter((m) => m.kind)
      .sort((a, b) => (b.kind === 'palace' || b.kind === 'tree' ? 1 : 0) - (a.kind === 'palace' || a.kind === 'tree' ? 1 : 0));
    for (const { l, kind } of order) {
      const k = kind!;
      const size = k === 'palace' ? 50 : k === 'tree' ? 30 : l.kind === 'city' || l.kind === 'capital' ? 34 : l.kind === 'castle' ? 22 : 26;
      if (l.id === 'portAurelle') {
        // (not the living port's place but the harbour's own; its heights are asked for only when somebody is near)
        const [title, text] = MIRROR_STONE.harbour, pos = new THREE.Vector3(AURELLE_HEARTH.post[0], 0, AURELLE_HEARTH.post[1]);
        this.mirrors.push({
          key: 'mirror:' + l.id, x: MID.x, z: MID.z, r: AURELLE.r,
          build: () => {
            pos.copy(this.at(pos.x, pos.z));
            return { group: new THREE.Group(), boxes: [], fires: [this.at(...AURELLE_HEARTH.fire, 1)] };
          },
          seen: { flag: 'dark:seen:' + l.id, text: AURELLE.seen },
          stone: { pos, radius: 3.4, level: 4, label: () => `Read • ${title}`, enabled: () => true, action: () => { this.tether.flags['dark:read:harbour'] = true; this.d.read(title, text); } },
        });
        seenAt.push([l.x, l.z, size + 30]);
        continue;
      }
      if (seenAt.some(([x, z, r]) => Math.hypot(x - l.x, z - l.z) < r + size)) continue;
      if (l.id === 'elderGlen') {
        const fire = this.at(GLEN_FIRE.x, GLEN_FIRE.z, 1), [title, text] = MIRROR_STONE.town, pos = this.at(GLEN_FIRE.x + 4, GLEN_FIRE.z - 3.4);
        this.mirrors.push({
          key: 'mirror:' + l.id, x: GLEN.x, z: GLEN.z, r: GLEN.r,
          build: () => ({ group: new THREE.Group(), boxes: [], fires: [fire] }),
          seen: { flag: 'dark:seen:' + l.id, text: GLEN.seen },
          stone: { pos, radius: 3.2, level: 4, label: () => `Read • ${title}`, enabled: () => true, action: () => { this.tether.flags['dark:read:town'] = true; this.d.read(title, text); } },
        });
        seenAt.push([l.x, l.z, size + 30]);
        continue;
      }
      const spot = dryNear(l.x, l.z, 160, 0.8);
      if (!spot) continue;
      const [x, z] = spot;
      seenAt.push([x, z, k === 'palace' ? 320 : k === 'tree' ? 220 : size + 30]);
      const seed = Math.floor(hash(x, z, 9) * 1e6);
      this.mirrors.push({
        key: 'mirror:' + l.id,
        x,
        z,
        r: size + 8,
        build: () => {
          const kit = new RuinKit(x, z, hash(x, z, 3) * Math.PI * 2, seed, k !== 'palace');
          mirror(kit, k, size);
          return kit.finish(this.mats, this.crackMat);
        },
        seen: { flag: 'dark:seen:' + l.id, text: MIRROR_TEXT[k](l.name) },
        stone: (() => {
          const [title, text] = MIRROR_STONE[k];
          const f = k === 'palace' ? [-14, 10] : k === 'tree' ? [24, 0] : k === 'hold' ? [0, -8] : k === 'glass' ? [0, 0] : [-4, -4];
          const yaw = hash(x, z, 3) * Math.PI * 2,
            c = Math.cos(yaw),
            sn = Math.sin(yaw);
          const px = x + f[0] * c + f[1] * sn + 2.2,
            pz = z - f[0] * sn + f[1] * c;
          return {
            pos: new THREE.Vector3(px, heightAt(px, pz), pz),
            radius: 3.2,
            level: 4,
            label: () => `Read • ${title}`,
            enabled: () => true,
            action: () => {
              this.tether.flags['dark:read:' + k] = true;
              this.d.read(title, text);
            },
          };
        })(),
      });
    }
  }

  /** A scar: fused glass underfoot, cracks of violet, leaning monoliths you can climb. */
  private scar(id: string, cx: number, cz: number, R: number) {
    const disc = new THREE.RingGeometry(0.5, R, 40, 8).rotateX(-Math.PI / 2);
    const pos = disc.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx,
        z = pos.getZ(i) + cz;
      pos.setXYZ(i, x, heightAt(x, z) + 0.07, z);
    }
    disc.computeVertexNormals();
    this.geos.push(disc);
    const glass = new THREE.Mesh(disc, this.mats.glass);
    glass.receiveShadow = true;
    this.props.add(glass);
    const kit = new RuinKit(cx, cz, hash(cx, cz) * 6.28, Math.floor(hash(cx, cz, 1) * 1e6));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2,
        h = 14 + kit.r() * 14;
      kit.box(3.5 + kit.r() * 2, h, 4, Math.cos(a) * (R + 3), h * 0.42, Math.sin(a) * (R + 3), 0, -a, (kit.r() - 0.5) * 0.4);
    }
    for (let i = 0; i < 12; i++) kit.crack(0, 0, R * (0.5 + kit.r() * 0.5), (i / 12) * Math.PI * 2 + kit.r() * 0.3);
    kit.box(1.6, 1.1, 1.6, 0, 0.4, 0, 0, 0, 0, 'stone', false);
    const built = kit.finish(this.mats, this.crackMat);
    this.props.add(built.group);
    physics.dark(() => {
      for (const b of built.boxes) this.solids.push(markClimbable(physics.addBox(b.c, b.h, b.q)));
    });
    this.orb(id, cx, cz);
  }
  private orb(id: string, cx: number, cz: number) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 40, 26), this.echo);
    this.geos.push(orb.geometry);
    orb.position.set(cx, heightAt(cx, cz) + 1.6, cz);
    orb.name = 'memory:' + id;
    this.props.add(orb);
  }

  // ---- streaming --------------------------------------------------------------------------------
  /** Load what's near a point now (before a teleport lands there). */
  warm(p: THREE.Vector3) {
    this.stream(p, true);
    this.dress(p, true);
    this.scenery.warm(p);
  }

  /** Lone graves around the player (rebuilt every 24 m). */
  private dress(p: THREE.Vector3, force = false) {
    if (!force && this.dressedAt.distanceToSquared(p) < 24 * 24) return;
    this.dressedAt.copy(p);
    const R = 230;
    const C = 22;
    const i0 = Math.floor((p.x - R) / C),
      i1 = Math.floor((p.x + R) / C),
      j0 = Math.floor((p.z - R) / C),
      j1 = Math.floor((p.z + R) / C);
    const graves: THREE.Vector3[] = [];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const h = hash(i, j, 11);
        const x = (i + hash(i, j, 12)) * C,
          z = (j + hash(i, j, 13)) * C;
        if (h <= 0.9 || Math.hypot(x - p.x, z - p.z) > R) continue;
        if (dry(x, z, 0.85) && !this.onSite(x, z) && !this.nearNode(x, z, 8) && gravewoodClaims(x, z) < 0.3) {
          const n = 1 + Math.floor(hash(i, j, 16) * 4);
          for (let g = 0; g < n; g++) graves.push(new THREE.Vector3(x + (hash(i, j, 20 + g) - 0.5) * 8, 0, z + (hash(i, j, 30 + g) - 0.5) * 8));
        }
      }
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      s = new THREE.Vector3(),
      at = new THREE.Vector3();
    this.graves.count = 0;
    for (const g of graves) {
      if (this.graves.count >= 1400) break;
      const e = new THREE.Euler((hash(g.x, g.z, 1) - 0.5) * 0.5, hash(g.x, g.z, 2) * 6, (hash(g.x, g.z, 3) - 0.5) * 0.5);
      m.compose(at.set(g.x, heightAt(g.x, g.z) + 0.4, g.z), q.setFromEuler(e), s.set(1, 0.8 + hash(g.x, g.z, 4) * 0.5, 1));
      this.graves.setMatrixAt(this.graves.count++, m);
    }
    this.graves.instanceMatrix.needsUpdate = true;
  }

  /** Ruins, mirrors, caches and packs: which exist near a point. */
  private stream(p: THREE.Vector3, force = false) {
    if (!force && this.sitesAt.distanceToSquared(p) < 30 * 30) return;
    this.sitesAt.copy(p);
    // Wild ruins: one cell in two of a 300 m grid has one.
    const RC = 300;
    const want = new Set<string>();
    for (let i = Math.floor((p.x - 450) / RC); i <= Math.floor((p.x + 450) / RC); i++)
      for (let j = Math.floor((p.z - 450) / RC); j <= Math.floor((p.z + 450) / RC); j++) {
        if (hash(i, j, 40) > 0.55) continue;
        const key = `ruin:${i},${j}`;
        want.add(key);
        if (this.sites.some((s) => s.key === key)) continue;
        const x = (i + 0.15 + hash(i, j, 41) * 0.7) * RC,
          z = (j + 0.15 + hash(i, j, 42) * 0.7) * RC;
        const kind: RuinKind = RUIN_KINDS[Math.floor(hash(i, j, 43) * RUIN_KINDS.length)];
        if (!dry(x, z, 0.88) || claimed(x, z) || this.nearNode(x, z, 30) || Math.hypot(x + 340, z - 330) < 190 || this.mirrors.some((m) => Math.hypot(m.x - x, m.z - z) < m.r + 40)) continue;
        const seed = Math.floor(hash(i, j, 44) * 1e6);
        this.sites.push({
          key,
          x,
          z,
          r: RUIN_R[kind],
          build: () => {
            const kit = new RuinKit(x, z, hash(i, j, 45) * Math.PI * 2, seed);
            ruin(kit, kind);
            return kit.finish(this.mats, this.crackMat);
          },
        });
      }
    this.sites = this.sites.filter((s) => {
      if (s.key.startsWith('scar:') || want.has(s.key)) return true;
      this.unbuild(s);
      return false;
    });
    for (const s of [...this.sites, ...this.mirrors]) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      const show = s.key.startsWith('mirror:') && (s.r > 30 || s.key.includes('elvenSanctum')) ? 1500 : 520;
      if (d < show && !s.built && !s.key.startsWith('scar:')) {
        s.built = s.build();
        this.group.add(s.built.group);
        if (s.stone) this.actions.push(s.stone);
      } else if (d > show + 120 && s.built) this.unbuild(s);
      if (s.built && d < 160 && !s.solids) physics.dark(() => (s.solids = s.built!.boxes.map((b) => markClimbable(physics.addBox(b.c, b.h, b.q)))));
      else if (s.solids && d > 200) {
        for (const c of s.solids) physics.removeStatic(c);
        s.solids = undefined;
      }
    }
    // Black-iron caches: one cell in three of a 260 m grid.
    const CC = 260;
    const caches = new Set<string>();
    for (let i = Math.floor((p.x - 320) / CC); i <= Math.floor((p.x + 320) / CC); i++)
      for (let j = Math.floor((p.z - 320) / CC); j <= Math.floor((p.z + 320) / CC); j++) {
        if (hash(i, j, 60) > 0.33) continue;
        const key = `${i},${j}`;
        const x = (i + 0.2 + hash(i, j, 61) * 0.6) * CC,
          z = (j + 0.2 + hash(i, j, 62) * 0.6) * CC;
        if (Math.hypot(x - p.x, z - p.z) > 320 || !dry(x, z, 0.85) || claimed(x, z) || this.nearNode(x, z, 15)) continue;
        caches.add(key);
        if (!this.caches.has(key)) this.addCache(key, x, z);
      }
    for (const [key, c] of this.caches) if (!caches.has(key)) this.dropCache(c);
    // Packs of shades: one cell in two of a 180 m grid, while you're near.
    const PC = 180;
    for (let i = Math.floor((p.x - 260) / PC); i <= Math.floor((p.x + 260) / PC); i++)
      for (let j = Math.floor((p.z - 260) / PC); j <= Math.floor((p.z + 260) / PC); j++) {
        if (hash(i, j, 80) > 0.5) continue;
        const key = `pack:${i},${j}`;
        if (this.packs.has(key) || this.cleared.has(key)) continue;
        const x = (i + 0.2 + hash(i, j, 81) * 0.6) * PC,
          z = (j + 0.2 + hash(i, j, 82) * 0.6) * PC;
        if (!dry(x, z, 0.8) || claimed(x, z) || this.nearNode(x, z, 28)) continue;
        this.packs.set(key, { key, x, z, foes: [] });
      }
    for (const [place, packs] of [['glen', GLEN_PACKS], ['aurelle', AURELLE_PACKS]] as const) packs.forEach(([x, z], i) => {
      const key = `pack:${place}${i}`;
      if (Math.hypot(x - p.x, z - p.z) < 260 && !this.packs.has(key) && !this.cleared.has(key)) this.packs.set(key, { key, x, z, foes: [] });
    });
  }

  private unbuild(s: Site) {
    if (s.stone) {
      const i = this.actions.indexOf(s.stone);
      if (i >= 0) this.actions.splice(i, 1);
    }
    if (s.solids) for (const c of s.solids) physics.removeStatic(c);
    s.solids = undefined;
    if (s.built) {
      s.built.group.removeFromParent();
      s.built.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    }
    s.built = undefined;
  }

  private addCache(key: string, x: number, z: number) {
    const at = this.at(x, z);
    const tier = Math.max(1, Math.round(this.d.level(x, z) / 8));
    const g = new THREE.Group();
    g.position.copy(at);
    g.rotation.y = hash(x, z, 63) * 6.28;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.8), this.mats.char);
    body.position.y = 0.35;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.18, 0.86), this.mats.stone);
    lid.position.y = 0.78;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.05, 0.88), this.crackMat);
    seam.position.y = 0.69;
    g.add(body, lid, seam);
    const open = () => !!this.tether.flags['dark:cache:' + key];
    if (open()) {
      lid.rotation.x = -1.2;
      lid.position.set(0, 0.9, -0.4);
      seam.visible = false;
    }
    this.group.add(g);
    const action: Interactable = {
      pos: at,
      radius: 2.4,
      level: 3,
      label: () => (open() ? 'An empty cache' : 'Open the black-iron cache'),
      enabled: () => !open(),
      action: () => {
        if (open()) return;
        this.tether.flags['dark:cache:' + key] = true;
        lid.rotation.x = -1.2;
        lid.position.set(0, 0.9, -0.4);
        seam.visible = false;
        this.fx.add.spawn({ pos: at.clone().setY(at.y + 0.8), spread: 0.6, count: 30, life: [0.4, 1.1], size: [0.14, 0.03], color: 0x9a5aff, color2: 0x0a0414, upBias: 1.6 });
        this.d.toast(`The cache opens cold under your hand. Inside: ${this.d.loot(at.clone(), tier)}.`);
      },
    };
    this.actions.push(action);
    this.caches.set(key, { key, at, tier, mesh: g, action });
  }

  private dropCache(c: Cache) {
    c.mesh.removeFromParent();
    c.mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    const i = this.actions.indexOf(c.action);
    if (i >= 0) this.actions.splice(i, 1);
    this.caches.delete(c.key);
  }

  /** A foe of the Dark, risen out of the ground, as strong as the place it stands in. */
  private rise(id: string, kind: 'skeleton' | 'zombie' | 'knight', x: number, z: number, level: number) {
    const at = this.at(x, z);
    const f: Foe = kind === 'knight' ? new LivingArmour(at, this.scene, this.fx) : new Undead(kind, at, hash(x, z) * 6.28, this.scene, this.fx);
    const k = Math.max(0, level - 3);
    f.maxHp = f.hp = Math.round(f.maxHp * (1 + k * 0.12));
    f.damageScale = 1 + k * 0.06;
    if (f instanceof Undead) f.level = level;
    this.foes.set(id, f);
    this.fx.add.spawn({ pos: at.clone().setY(at.y + 0.5), spread: 1.2, count: 22, life: [0.4, 0.9], size: [0.22, 0.05], color: 0x4a1a6a, color2: 0x000000, upBias: 1.4 });
    return f;
  }

  /** `look`: someone flies over it all in creative mode; load what is under them, and wake nothing. */
  update(dt: number, player: Player, look: THREE.Vector3 | null = null) {
    const p = look ?? player.pos;
    this.stream(p);
    this.dress(p);
    if (!onMap(p.x, p.z)) return;
    // The scars keep their knights, and two shades each.
    if (!look) for (const s of SCARS) {
      const c = this.memorySpots.get(s.id);
      if (!c || c.distanceTo(p) > 95) continue;
      const lvl = this.d.level(c.x, c.z) + 4 + SCARS.indexOf(s);
      for (let i = 0; i < 3; i++) {
        const id = `${s.id}:${i}`;
        if (this.foes.has(id) || this.tether.flags['dark:slain:' + id]) continue;
        const a = i * 2.1 + 0.4;
        this.rise(id, i === 0 ? 'knight' : 'skeleton', c.x + Math.cos(a) * 12, c.z + Math.sin(a) * 12, lvl);
      }
    }
    // Packs rise when you come within 110 m.
    if (!look && this.foes.size < 14)
      for (const pack of this.packs.values()) {
        if (pack.foes.length || Math.hypot(pack.x - p.x, pack.z - p.z) > 110) continue;
        const lvl = this.d.level(pack.x, pack.z) + 2;
        const n = 2 + Math.floor(hash(pack.x, pack.z, 90) * 3);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2,
            x = pack.x + Math.cos(a) * 3.5,
            z = pack.z + Math.sin(a) * 3.5;
          pack.foes.push(this.rise(`${pack.key}:${i}`, hash(pack.x, pack.z, 91 + i) < 0.35 ? 'zombie' : 'skeleton', x, z, lvl));
        }
        break;
      }
    const crowd = [...this.foes.values()].filter((f): f is Undead => f instanceof Undead);
    for (const [id, f] of this.foes) {
      if (f instanceof Undead) f.update(dt, player, crowd);
      else f.update(dt, player);
      if (!f.alive && !id.startsWith('pack:')) this.tether.flags['dark:slain:' + id] = true;
      if (f.dead || f.position.distanceTo(p) > 230) {
        f.dispose();
        this.foes.delete(id);
      }
    }
    for (const pack of this.packs.values()) {
      if (!pack.foes.length) continue;
      if (pack.foes.every((f) => !f.alive)) {
        this.cleared.add(pack.key);
        this.packs.delete(pack.key);
      } else if (pack.foes.every((f) => !this.foes.has(`${pack.key}:${pack.foes.indexOf(f)}`))) pack.foes = [];
    }
    // The nearest violet fire lights its ruin.
    let best: THREE.Vector3 | null = null,
      bd = 70;
    for (const s of [...this.sites, ...this.mirrors])
      if (s.built)
        for (const f of s.built.fires) {
          const d = f.distanceTo(p);
          if (d < bd) {
            bd = d;
            best = f;
          }
        }
    this.fireLight.intensity = best ? 7 * (0.85 + Math.sin(performance.now() / 140) * 0.15) : 0;
    if (best) this.fireLight.position.copy(best).y += 1.6;
    // What you see first in each mirror.
    if (!look) for (const s of this.mirrors)
      if (s.seen && !this.tether.flags[s.seen.flag] && Math.hypot(s.x - p.x, s.z - p.z) < s.r + 30) {
        this.tether.flags[s.seen.flag] = true;
        this.d.toast(s.seen.text);
      }
    // Ash falls; now and then a mote of violet drifts up out of the cracks.
    this.ashT += dt;
    if (Math.random() < dt * 46) {
      const a = Math.random() * Math.PI * 2,
        rr = Math.random() * 30;
      // (flakes, not lights: nothing up there may pass for a star)
      this.fx.alpha.spawn({ pos: new THREE.Vector3(p.x + Math.cos(a) * rr, p.y + 6 + Math.random() * 6, p.z + Math.sin(a) * rr), vel: new THREE.Vector3(0.3, -0.6, 0.1), spread: 1, count: 1, life: [3, 5], size: [0.07, 0.04], color: 0x1c1413, alpha: 0.7, gravity: 0.1 });
    }
    if (Math.random() < dt * 3) {
      const a = Math.random() * Math.PI * 2,
        rr = 4 + Math.random() * 20,
        x = p.x + Math.cos(a) * rr,
        z = p.z + Math.sin(a) * rr;
      this.fx.add.spawn({ pos: new THREE.Vector3(x, heightAt(x, z) + 0.2, z), vel: new THREE.Vector3(0, 0.8, 0), spread: 0.4, count: 1, life: [2, 3.5], size: [0.09, 0.02], color: 0x9a5aff, color2: 0x200838, gravity: -0.05 });
    }
    // The Lost Lanterns lend the Dark their interaction.
    for (const b of this.d.borrowed()) if (!this.actions.includes(b)) this.actions.push(b);
  }

  dispose() {
    for (const f of this.foes.values()) f.dispose();
    this.foes.clear();
    for (const s of [...this.sites, ...this.mirrors]) this.unbuild(s);
    this.sites = [];
    this.mirrors = [];
    for (const c of [...this.caches.values()]) this.dropCache(c);
    for (const c of this.solids) physics.removeStatic(c);
    this.solids = [];
    this.props.traverse((o) => {
      if (o instanceof THREE.Mesh && !this.geos.includes(o.geometry)) o.geometry.dispose();
    });
    this.group.removeFromParent();
    this.actions.length = 0;
    this.graves.dispose();
    this.scenery.leave();
    for (const g of this.geos) g.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    for (const m of [this.crackMat, this.glow, this.echo, this.shaftMat]) m.dispose();
  }
}
