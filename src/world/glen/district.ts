import * as T from 'three';
import { physics } from '../../physics/physics';
import { Q } from '../../core/settings';
import { DOORS, type InteriorKind } from '../doors';
import { heightAt } from '../terrainHeight';
import type { Farmstead } from '../farmstead';
import type { Village } from '../village';
import type { Interactable } from '../../dungeon/instance';
import { makeValley, type Valley } from './valley.js';
import { inValley } from './layout.js';

const at = (x: number, z: number) => new T.Vector3(x, heightAt(x, z), z);
const up = new T.Vector3(0, 1, 0);
const rotation = (yaw: number) => new T.Quaternion().setFromAxisAngle(up, yaw);
const shops: Record<number, InteriorKind> = { 4: 'tavern', 3: 'home', 13: 'library', 16: 'home', 17: 'smithy' };

function registerPlots(v: Valley) {
  for (const p of v.lots) {
    const { w, d, floors, roof } = p;
    DOORS.push({
      name: p.name,
      kind: shops[p.type] ?? 'shop',
      spec: { w, d, floors, roof: roof === 'straw' ? 'thatch' : roof, seed: p.id + 1 },
      yaw: p.a,
      pos: at(p.px + 0.45 * Math.sin(p.a), p.pz + 0.45 * Math.cos(p.a)),
    });
  }
  const door = at(-25.1, 4.82);
  DOORS.push({
    name: 'Elder Glen Adventurers’ Guild',
    kind: 'guild',
    spec: { w: 23.6, d: 13.6, floors: 2, roof: 'slate', seed: 741 },
    yaw: -0.14,
    pos: door,
  });
  return door;
}

function colliders(v: Valley) {
  // Rendered parcel boxes carry half sizes and the original yaw basis.
  for (const [x, z, w, d, c, s, top] of v.obstacles) {
    const height = top ?? (w > 3 && d > 2 ? 8 : w > 1.9 && d > 1 ? 2.3 : w < 0.24 && d < 0.24 ? 1.4 : 1.12);
    const center = at(x, z);
    center.y += height * 0.5 - 0.28;
    physics.addBox(center, new T.Vector3(w, height * 0.5 + 0.28, d), rotation(Math.atan2(s, c)));
  }
  // Match the crown of the bridge deck and its two parapets.
  for (let i = -15; i <= 15; i++) {
    const x = 64 + i,
      y = v.deck(x);
    const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.atan(-0.014 * i));
    physics.addBox(new T.Vector3(x, y - 0.078, 12), new T.Vector3(0.545, 0.14, 2.89), q);
    for (const side of [-1, 1]) physics.addBox(new T.Vector3(x, y + 0.42, 12 + side * 2.71), new T.Vector3(0.53, 0.44, 0.22), q);
  }
  return v.gates.map((g) => {
    const body = physics.addBox(at(g.x + 1.2, g.z).add(new T.Vector3(0, 0.67, 0)), new T.Vector3(1.2, 0.68, 0.09)).parent()!;
    let yaw = 0;
    return () => {
      const a = g.group.rotation.y;
      if (a === yaw) return;
      yaw = a;
      body.setTranslation({ x: g.x + 1.2 * Math.cos(a), y: g.group.position.y + 0.67, z: g.z - 1.2 * Math.sin(a) }, false);
      body.setRotation(rotation(a), false);
    };
  });
}

export async function district(scene: T.Scene, renderer: T.WebGLRenderer) {
  const valley = await makeValley(renderer, !Q.post);
  scene.add(valley.group);
  const syncGates = colliders(valley);
  const door = registerPlots(valley);
  const village: Village = {
    lanternMat: new T.MeshStandardMaterial(),
    treeSpots: [],
    flowerSpots: [],
    houses: valley.lots.map((p) => ({
      x: p.x,
      z: p.z,
      rot: p.a,
      half: new T.Vector3(p.w / 2, p.floors * 1.45, p.d / 2),
      chimney: null,
    })),
    update: () => syncGates.forEach((fn) => fn()),
  };
  const pasture = (x: number, z: number, radius: number) => ({ center: at(x, z), radius });
  const farm: Farmstead = {
    ranges: {
      cows: pasture(-43, 88, 9),
      sheep: pasture(-48, 106, 8),
      horses: pasture(-58, 75, 6),
      pigs: pasture(-62, 96, 6),
      chickens: pasture(-11, 57, 4),
      dogs: pasture(18, 9, 5),
    },
    spots: { mill: [at(106, -37)], barn: [at(-47, 83)], granary: [at(30, 74)], pasture: [at(-42, 87)], stable: [at(-55, 72)] },
    clearings: [[0, 0, 186]],
    wheelPos: at(106, -38),
    setWheelJammed(on) {
      valley.group.userData.jammed = on;
    },
    update() {},
  };
  const orchards = [{ center: at(-22, 109), trees: valley.orchard, fruit: 'apple' as const }];
  const trophies = new T.Group();
  trophies.name = 'Guild honours';
  valley.group.add(trophies);
  const medallion = new T.CylinderGeometry(0.19, 0.19, 0.055, 24);
  const brass = new T.MeshStandardMaterial({ color: 0xd69c45, roughness: 0.32, metalness: 0.58 });
  function setTrophies(ids: string[]) {
    trophies.clear();
    for (const [i, id] of ids.entries()) {
      const badge = new T.Mesh(medallion, brass);
      badge.name = id;
      badge.rotation.set(Math.PI / 2, 0, 0.14);
      const x = (i % 2 ? 1 : -1) * (2.4 + 0.52 * (Math.floor(i / 2) % 8));
      badge.position.set(-24 + x * 0.99 - 1.32, door.y + 4.48 + 0.42 * Math.floor(i / 16), -3 + 9.5 * 0.99 + 0.14 * x);
      trophies.add(badge);
    }
  }
  const guildHall = { door, porch: [at(-25, 6)], setTrophies, update: village.update };
  return { valley, village, farm, orchards, guildHall };
}

export function safeResume(v: Valley, old: T.Vector3) {
  if (!inValley(old.x, old.z)) return old;
  if (Math.abs(old.z - 12) < 2.4 && Math.abs(old.x - 64) < 15.55) return old.setY(v.deck(old.x) + 0.28);
  const blocked = v.obstacles.some(
    ([x, z, w, d, c, s]) =>
      Math.abs((old.x - x) * c - (old.z - z) * s) < w + 0.48 && Math.abs((old.x - x) * s + (old.z - z) * c) < d + 0.48,
  );
  return (blocked || heightAt(old.x, old.z) < 0.35 ? at(6, 13) : at(old.x, old.z)).add(new T.Vector3(0, 0.25, 0));
}
export function services(
  v: Valley,
  h: { bell: () => void; drink: () => void; rest: () => void; trade: (name: string, id: number) => void },
): Interactable[] {
  return v.hot.map(({ x, z, range, name, id }) => ({
    pos: at(x, z),
    radius: range,
    enabled: () => true,
    label: () =>
      name === 'market'
        ? 'Browse ' + v.wares[id]
        : name === 'gate'
          ? v.gates[id].open
            ? 'Close gate'
            : 'Open gate'
          : name === 'bell'
            ? 'Ring the market bell'
            : name === 'rest'
              ? 'Rest under the oak'
              : 'Drink from the spring',
    action: () => {
      if (name === 'gate') v.gates[id].open = !v.gates[id].open;
      else if (name === 'market') h.trade(v.wares[id], id);
      else if (name === 'spring') h.drink();
      else h[name]();
    },
  }));
}
