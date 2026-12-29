import type { Portal, RoomPlan } from '../../rooms/bake';
import { Dresser, METAL } from '../../rooms/dress';
import { RoomKit, type Flame } from '../../rooms/kit';
import { propsAt } from '../../rooms/props';
import type { Boards } from '../../rooms/guild';
import type { Door } from '../../doors';
import type { Deed, House } from './bones';
import { furnishHouse } from './rooms';
import type { Site } from './sites';

// Puts a house's room together away from the game's own thread: a hundred
// thousand triangles of joinery, and the plan its light is worked out from.

export interface Pile { material: string; shadow: boolean; attributes: Record<string, { array: Float32Array | Int8Array | Uint8Array | Uint16Array; size: number; normalized: boolean }>; index: Uint16Array | Uint32Array; radius: number }
export interface Built {
  id: number;
  plan: RoomPlan;
  piles: Pile[];
  /** the inside of the front door, leaf by leaf */
  leaves: { x: number; z: number; piles: Pile[] }[];
  portals: (Portal & { arch: number; bars: [number, number, number]; view: number })[];
  flames: Flame[];
  lo: [number, number, number]; hi: [number, number, number];
  solids: { w: number; h: number; d: number; x: number; y: number; z: number; ry: number; rx: number }[];
  deeds: { x: number; y: number; z: number; radius: number; label: string; deed: Deed }[];
  took: number;
}

function piles(kit: RoomKit, plan: RoomPlan): Pile[] {
  return kit.meshes(plan).map((m) => {
    m.geometry.computeBoundingSphere();
    return {
      material: (m.material as { uuid: string }).uuid, shadow: m.castShadow, radius: m.geometry.boundingSphere!.radius, index: m.geometry.index!.array as Uint16Array,
      attributes: Object.fromEntries(Object.entries(m.geometry.attributes).map(([k, a]) => [k, { array: a.array as Uint8Array, size: a.itemSize, normalized: a.normalized }])),
    };
  });
}
/** The front door from inside: boards, ledges, the latch. */
function frontDoor(site: Site): Built['leaves'] {
  const { w, h } = site.door, n = site.door.leaves, wide = w / n;
  return Array.from({ length: n }, (_, i) => {
    const flip = i === 1, x0 = flip ? w / 2 - wide : -w / 2, z = (site.kind === 'mill' ? 4.6 : site.kind === 'house' || site.kind === 'inn' ? site.D / 2 + 0.39 : site.D / 2 + 0.38) - 0.002, k = new RoomKit(`door ${site.id} ${i}`, site.id + i, () => {}), planks = Math.max(4, Math.round(wide / 0.2));
    for (let j = 0; j < planks; j++) k.box('boards', wide / planks - 0.005, h - 0.04, 0.03, x0 + (wide * (j + 0.5)) / planks, h / 2 + 0.01, z, { tint: '#a08a72', solid: false });
    for (const y of [h * 0.18, h * 0.5, h * 0.82]) k.box('joinery', wide - 0.1, 0.15, 0.035, x0 + wide / 2, y, z - 0.03, { tint: '#8f7a62', solid: false });
    const hx = flip ? x0 + 0.12 : x0 + wide - 0.12;
    k.lathe('plain', [[0, 0], [0.045, 0.004], [0.045, 0.012], [0.016, 0.02], [0.014, 0.042], [0.03, 0.055], [0.027, 0.074], [0, 0.078]], hx, h * 0.5, z - 0.045, { ...METAL.IRON, solid: false }, 10, -Math.PI / 2);
    k.box('plain', 0.15, 0.03, 0.02, hx + (flip ? 0.1 : -0.1), h * 0.5 + 0.12, z - 0.052, { ...METAL.IRON, solid: false });
    return { x: flip ? w / 2 : -w / 2, z: z - 0.05, piles: piles(k, { mw: 4, mh: 4 } as RoomPlan) };
  });
}

onmessage = async (e: MessageEvent<{ id: number; site: Site; props: string; rays: number; texels: number }>) => {
  const { id, site, props, rays, texels } = e.data, t0 = performance.now();
  propsAt(props);
  const solids: Built['solids'] = [], deeds: Built['deeds'] = [], stood: { x: number; y: number; z: number }[] = [];
  const kit = new RoomKit(`glen ${site.id}`, site.id * 7 + 11, (_name, at) => { stood.push(at); });
  const solid = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rx = 0) => { if (w > 0.001) solids.push({ w, h, d, x, y, z, ry, rx }); };
  const act: House['act'] = (x, y, z, radius, label, deed) => { deeds.push({ x, y, z, radius, label, deed }); };
  const none = () => {};
  const bare: House['bare'] = (x, z, w, d, y = 0) => !stood.some((p) => p.y > y - 0.2 && p.y < y + 0.7 && Math.abs(p.x - x) < w / 2 + 0.3 && Math.abs(p.z - z) < d / 2 + 0.3)
    && !solids.some((s) => {
      const c = Math.abs(Math.cos(s.ry)), n = Math.abs(Math.sin(s.ry)), up = s.h / 2 + (Math.abs(Math.sin(s.rx)) * s.d) / 2, hw = (s.w * c + s.d * n) / 2, hd = (s.d * c + s.w * n) / 2;
      return s.y + up > y + 0.05 && s.y - up < y + 1.7 && Math.abs(s.x - x) < w / 2 + hw + 0.04 && Math.abs(s.z - z) < d / 2 + hd + 0.04;
    });
  const house: House = {
    k: kit, d: new Dresser(kit, solid), W: site.W, D: site.D, door: { name: site.name } as Door, look: {}, solid, lot: site.lot, floors: site.floors, eave: site.eave, hearth: 'n', tall: 'w', lights: site.lights, act, bare,
    boards: { wall: null, map: null, ladder: null } as unknown as Boards,
    seat: none, keeper: none, spot: none,
    inspect: (x, z, label, text) => act(x, 0.4, z, 1.3, label, ['read', label.replace(/^(Read|Look at|Look over|Look into|Taste) /, ''), text]),
    station: (kind, x, z, where) => act(x, 0.4, z, 1.3, '', ['station', kind, where]),
  };
  furnishHouse(house, site);
  await kit.furnish();
  const plan = kit.plan(rays, texels);
  plan.key = site.name;
  const out: Built = { id, plan: { ...plan, panels: plan.panels }, piles: piles(kit, plan), leaves: frontDoor(site), portals: kit.portals, flames: kit.flames, lo: kit.lo.toArray(), hi: kit.hi.toArray(), solids, deeds, took: performance.now() - t0 };
  const give = [...out.piles, ...out.leaves.flatMap((l) => l.piles)].flatMap((p) => [p.index.buffer, ...Object.values(p.attributes).map((a) => a.array.buffer)]);
  postMessage(out, { transfer: give as ArrayBuffer[] });
};
