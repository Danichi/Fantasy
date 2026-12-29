import * as THREE from 'three';
import { along, caskTable, dummy, hung, OAK, on, rack } from './aurelle';
import { CLOTH } from './dress';
import { pictured } from './stuff';
import { railing, shell, stair, tableSet, type Room } from './shell';

// The Adventurer's Guild: two storeys under one roof. The Quest Wall across the
// back under the gallery, the Registrar on the right, the common room with its
// hearth, and up the stair the Hunt Map, the Rank Ladder and the Quartermaster.

/** The guild's painted boards (world/interior.ts paints them from the state of the game). */
export interface Boards { wall: THREE.Texture; map: THREE.Texture; ladder: THREE.Texture }

const ALL: [number, number, number, number] = [0, 0, 1, 1];
const H = 8.2, UP = 3.8, GD = 5.6; // height, the gallery's floor, its depth

export function guild(r: Room) {
  const { k, d, W, D } = r, back = -D / 2, front = D / 2, left = -W / 2, right = W / 2;
  Object.assign(r.look, { sunFrom: 'w', views: { w: r.port ? 'roofs' : 'garden', e: 'street' }, mirror: 0.3, haze: 1.3, lampsByDay: 0.7 });
  const wz = along(3, D / 2 - 1.2, 0.8);
  if (!r.bones) shell(r, { h: H - 1.8, ridge: H + 1.6, wall: 'limewash', wallLook: { tint: '#dcc8a4' }, floor: 'waxed', floorLook: { tint: '#b8a48e' }, ceiling: 'open', thick: 0.5, doorW: 2.4, doorH: 3.3, panel: 1.3, windows: { w: { at: wz.slice(1), s: { w: 1.6, y0: 3.4, y1: 6.0, arch: 0.8, cols: 4, rows: 5, iron: true, sill: false } }, e: { at: [wz[1] - 0.2], s: { w: 1.6, y0: 3.5, y1: 6.0, arch: 0.8, cols: 4, rows: 5, iron: true, sill: false } }, s: { at: [-W / 2 + 3.4, W / 2 - 3.4], s: { w: 1.6, y0: 1.6, y1: 4.6, arch: 0.8, cols: 4, rows: 6, iron: true } } } });
  // (in Elder Glen the bell tower stands in the far corner, and windows where the port has walls)
  const glen = !!r.bones, rz = glen ? back + 3.1 : back + GD + 2.2, rl = glen ? 3.2 : 4.2, fz = glen ? 1.2 : front - 3.4, qz = back + (glen ? 3.5 : 2.6);
  // The gallery on hewn posts.
  const gz = back + GD;
  k.box('joinery', W, 0.12, GD, 0, UP - 0.06, back + GD / 2, { tint: '#b8a28a', rough: 0.8 });
  k.beam('joinery', [left, UP - 0.28, gz - 0.1], [right, UP - 0.28, gz - 0.1], 0.28, 0.34, OAK);
  for (let x = left + 0.6; x < right; x += 1.1) k.beam('joinery', [x, UP - 0.2, back], [x, UP - 0.2, gz - 0.2], 0.12, 0.16, { ...OAK, solid: false });
  for (const x of [left + 4.2, -2.2, 2.2, right - 1.2]) { k.beam('joinery', [x, 0, gz - 0.1], [x, UP - 0.4, gz - 0.1], 0.28, 0.28, OAK, 0.02); for (const s of [-1, 1]) k.beam('joinery', [x + s * 0.1, UP - 1.1, gz - 0.1], [x + s * 0.75, UP - 0.42, gz - 0.1], 0.13, 0.14, OAK); }
  // Trophies over the hearth, banners on the trusses, wheels of candles.
  for (const [x, i] of [[-W * 0.27, 0], [W * 0.27, 1]] as const) k.at(x, gz, 0, () => d.banner(1.3, 2.5, UP - 0.62 + 4.6, [CLOTH.indigo, CLOTH.madder][i], 2));
  d.wheel(-W * 0.12, 4.0, front - 4, H + 1.2, 1.15, 14, 20); d.wheel(W * 0.2, 4.2, front - 5.6, H + 0.6, 0.95, 12, 18); d.lantern(left + 3.2, 2.7, back + 2.4, UP - 0.1, 6);
  // Its floor to walk on, its rail, and the stair up the left wall.
  const sx = left + 1.0, sw = 1.6, from = sx + sw / 2 + 0.2, steps = 15, run = 0.42;
  r.solid(W, 0.3, GD, 0, UP - 0.15, back + GD / 2); r.solid(right - from, 1.1, 0.12, (right + from) / 2, UP + 0.55, gz); railing(r, [from, gz - 0.05], [right, gz - 0.05], UP, 1.0, OAK);
  stair(r, sx, gz + steps * run, sw, steps, run, UP / steps, 1, { tint: '#b39c84' });
  for (let i = 0; i < steps; i++) r.solid(sw, ((i + 1) * UP) / steps, run + 0.02, sx, ((i + 1) * UP) / steps / 2, gz + (steps - i - 0.5) * run);
  r.solid(0.1, 1.0, steps * run, sx + sw / 2 + 0.05, UP / 2 + 0.5, gz + (steps * run) / 2); r.solid(sw, 0.3, 0.8, sx, UP - 0.15, gz + 0.2); k.box('joinery', sw, 0.12, 0.3, sx, UP - 0.06, gz + 0.1, OAK);
  // The Quest Wall.
  const board = (name: string, map: THREE.Texture, w: number, h: number, x: number, y: number, z: number) => {
    const mat = pictured(name, () => map); // (the wall changes as the ranks do)
    if (mat.map !== map) { mat.map?.dispose(); mat.map = map; }
    k.picture(mat, ALL, w, h, x, y, z, 0);
    for (const s of [-1, 1]) { k.box('joinery', w + 0.36, 0.18, 0.14, x, y + s * (h / 2 + 0.09), z - 0.02, OAK); k.box('joinery', 0.18, h, 0.14, x + s * (w / 2 + 0.09), y, z - 0.02, OAK); }
  };
  const ww = glen ? 11.4 : W - 5, wx = glen ? -0.4 : 0.9, b = r.boards!;
  board('quest wall', b.wall, ww, 2.6, wx, 1.85, back + 0.14);
  for (const x of [-ww / 2 + 1.2, 0.9, ww / 2 + 0.6]) d.lantern(x, 2.6, back + 1.7, UP - 0.1, 6);
  // The Registrar.
  k.at(right - 2.2, rz, -Math.PI / 2, () => { const y = d.counter(rl, { brass: true }); d.openBook(0.3, y, 0, 0.1, 1.2); d.stack(-1.6, y, -0.1, 6); d.stack(-1.3, y, 0.05, 3); d.ink(0.85, y, -0.1); d.candelabrum(1.5, y, -0.05, 3, 0, 2.2); d.scroll(-0.7, y, 0.1, 0.36, 0.5); d.paper('list', 0.22, 0.3, -0.35, y, 0.12, 0.2); k.prop('bust', -1.95, y, 0, 0.3, { s: 0.5 }); });
  r.keeper(right - 1.1, rz, -Math.PI / 2);
  on(r, 'e', glen ? back + 3.95 : gz + 0.75, () => d.shelves(glen ? 1.35 : 1.7, 2.5, 0.36, 6, (y, w, i, c) => d.stock(i % 3 === 2 ? 'scrolls' : 'books', y, w, c, 0.3)));
  // The hearth, the common tables.
  on(r, 'e', fz, () => { const m = d.hearth(2.6, H - 2.2); k.prop('shield', 0, 2.75, 0.72, 0); for (const q of [-1, 1]) k.prop('sabre', 0, 2.7, 0.68, 0, { rz: q * 0.75 }); d.candles(-0.7, m, 0.76, 3); k.prop('mantelClock', 0.6, m, 0.76); });
  const tw = Math.min(W - 7, 5.5);
  for (const z of [front - 5.2, front - 2.6]) tableSet(r, -0.6, z, tw, 1.0, 0, { laid: 1 });
  d.rug(right - 2.4, fz, 1.9, 2.6, 0, 1); k.at(right - 2.4, front - 1.7, Math.PI, () => d.settle());
  caskTable(r, left + 5.2, front - 1.3); caskTable(r, right - 5.4, front - 4.6); dummy(r, left + 3.4, front - 1.4);
  d.rug(-0.6, front - 3.9, tw + 1.6, 4.6, 0, 3);
  hung(r, [[-4, gz + 0.06], [3.4, gz + 0.06], [6.6, gz + 0.06]], UP - 0.45);
  d.barrel(right - 0.7, front - 0.7); d.barrel(right - 1.5, front - 0.6, 0, 0.9); d.crate(left + 0.8, front - 0.8, 0.7); k.prop('basket', left + 1.6, 0, front - 0.6, 0.4);
  on(r, 'w', front - 2.2, () => { rack(r, 2.4, ['sabre', 'axe', 'estoc', 'mace'], 1.6); }); on(r, 's', left + 1.3, () => d.pegs(1.2, 3));
  // Up on the gallery: the Hunt Map.
  k.at(0.6, back + GD / 2 + 0.2, 0, () => {
    k.box('joinery', 3.7, 0.08, 2.5, 0, UP + 0.8, 0, OAK); for (const x of [-1, 1]) { for (const z of [-1, 1]) k.box('joinery', 0.13, 0.76, 0.13, x * 1.6, UP + 0.38, z * 1.0, OAK); k.box('joinery', 0.08, 0.1, 1.9, x * 1.6, UP + 0.2, 0, OAK); } k.box('joinery', 3.2, 0.1, 0.08, 0, UP + 0.2, 0, OAK);
    k.picture(pictured('hunt map', () => b.map), ALL, 3.4, 2.2, 0, UP + 0.846, 0, -Math.PI / 2);
    for (let i = 0; i < 7; i++) { const x = (k.rnd() - 0.5) * 2.8, z = (k.rnd() - 0.5) * 1.7; k.cyl('plain', 0.004, 0.09, x, UP + 0.89, z, { tint: '#c0b8a8', metal: 1, rough: 0.4 }, 5); k.lathe('plain', [[0, 0], [0.02, 0.012], [0.02, 0.028], [0, 0.04]], x, UP + 0.93, z, { tint: '#b01a14', rough: 0.35 }, 8); }
    d.candelabrum(-1.45, UP + 0.845, -0.85, 3, 0, 2.6); d.candelabrum(1.45, UP + 0.845, -0.8, 3, 0, 2.6); k.prop('compass', 1.2, UP + 0.845, 0.7, 0.4); d.scroll(-1.2, UP + 0.845, 0.85, 0.5, 0.2); d.stack(1.4, UP + 0.845, 0.2, 3);
  });
  r.solid(3.6, 0.9, 2.4, 0.6, UP + 0.45, back + GD / 2 + 0.2);
  // The Rank Ladder, and the Quartermaster at the right end with his racks.
  board('rank ladder', b.ladder, 3.4, 2.5, -3.6, UP + (glen ? 1.36 : 1.55), back + 0.14); for (const s of [-1, 1]) k.at(-3.6 + s * 2.1, back + 0.02, 0, () => d.candle(0, UP + 1.6, 0.14, true, 1.6));
  k.at(right - 2.0, qz, -Math.PI / 2, () => { const y = d.counter(2.6, { brass: true }); k.prop('strongbox', -0.7, y, 0, 0.1, { s: 0.6 }); d.scales(0.2, y, 0, 0.42); d.candles(0.85, y, 0, 3, 1.6); k.prop('knife', 0.5, y, 0.15, 0.5); }, UP);
  r.solid(0.7, 1, 2.6, right - 2.0, UP + 0.5, qz);
  k.at(right, qz, -Math.PI / 2, () => rack(r, 3.2, ['axe', 'warHammer', 'estoc', 'mace', 'sabre'], 1.5), UP);
  k.at(right - 2.6, back + (glen ? 1.5 : 0), 0, () => { k.prop('shield', 0, 1.7, 0.1, 0); k.prop('shield', -0.9, 1.7, 0.1, 0, { s: 0.85 }); }, UP);
  d.crate(right - 0.7, back + 4.9, 0.6, UP, 0.2, true); k.prop('chest', left + 1.0, UP, back + 0.6, 0);
  d.litter(W * 0.7, D * 0.5, 'straw', 40, (x, z) => z > gz && x > sx + sw);
  // Whatever hangs in the smoke.
  k.prop('bull', 0, H - (glen ? 2.9 : 2.2), front - 0.35, Math.PI, { s: 1.3 });
}
