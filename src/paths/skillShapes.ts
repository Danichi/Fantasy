import * as THREE from 'three';
import type { Style } from '../magic/circles';

// What techniques throw, call up and raise out of the ground: an axe is an axe,
// a wolf is a wolf. Built from a few primitives each. Geometry is shared and
// kept; each model gets its own materials, which the effects dispose of.
// Everything points down +Z and is about a metre long at size 1.

export type Shape =
  // things with weight
  | 'arrow' | 'axe' | 'hammer' | 'knife' | 'sword' | 'spear' | 'rock' | 'shield' | 'anchor' | 'bone' | 'hook' | 'flask' | 'coin' | 'banner' | 'bell' | 'horn' | 'lantern' | 'totem'
  // magic
  | 'shard' | 'leaf' | 'feather' | 'star' | 'note' | 'card' | 'eye' | 'crescent' | 'flame' | 'drop' | 'moon' | 'sun'
  // spirits
  | 'wolf' | 'bear' | 'stag' | 'boar' | 'hawk' | 'raven' | 'bat' | 'serpent' | 'dragon' | 'shark' | 'skull' | 'fist' | 'ship' | 'figure' | 'moth';

const SOLID = new Set<Shape>(['arrow', 'axe', 'hammer', 'knife', 'sword', 'spear', 'rock', 'shield', 'anchor', 'bone', 'hook', 'flask', 'coin', 'banner', 'bell', 'horn', 'lantern', 'totem']);
/** thrown end over end */
export const TUMBLES = new Set<Shape>(['axe', 'hammer', 'knife', 'sword', 'rock', 'anchor', 'bone', 'flask', 'coin', 'card', 'star', 'shield', 'bell', 'horn', 'crescent']);
export const WINGED = new Set<Shape>(['hawk', 'raven', 'bat', 'dragon', 'moth']);

const GEO = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => {
  let g = GEO.get(key);
  if (!g) GEO.set(key, (g = make()));
  return g;
};

/** hot: the bright core, body: the school's colour */
export function shapeModel(shape: Shape, style: Style, pal: { hot: number; cool: number; body: THREE.Color }): THREE.Group {
  const root = new THREE.Group();
  const physical = SOLID.has(shape);
  const lit = (color: number, metal = 0.1, rough = 0.6) =>
    new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive: style === 'steel' ? 0x000000 : pal.cool, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const steel = () => lit(0xbfc7d0, 0.75, 0.32), wood = () => lit(0x6b4a2c), stone = () => lit(0x77706a, 0, 0.95), pale = () => lit(0xe6dcc4, 0, 0.8);
  const ghost = (k = 1) => new THREE.MeshStandardMaterial({ color: pal.hot, emissive: pal.cool, emissiveIntensity: 1.1 * k, transparent: true, opacity: 0.78, roughness: 0.5, side: THREE.DoubleSide });
  const g = physical ? steel : ghost;
  const add = (key: string, make: () => THREE.BufferGeometry, m: THREE.Material, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1, parent: THREE.Object3D = root) => {
    const mesh = new THREE.Mesh(geo(key, make), m);
    mesh.position.set(...p);
    mesh.rotation.set(...r);
    if (typeof s === 'number') mesh.scale.setScalar(s);
    else mesh.scale.set(...s);
    parent.add(mesh);
    return mesh;
  };
  const box = () => new THREE.BoxGeometry(1, 1, 1), cyl = () => new THREE.CylinderGeometry(1, 1, 1, 10), cone = () => new THREE.ConeGeometry(1, 1, 8), ball = () => new THREE.SphereGeometry(1, 12, 9), cap = () => new THREE.CapsuleGeometry(1, 2, 4, 10), oct = () => new THREE.OctahedronGeometry(1);
  const H = Math.PI / 2;
  /** four legs, a barrel of a body, a head on a neck */
  const beast = (o: { len: number; girth: number; legs: number; head: number; neck: number; snout: number }) => {
    const m = ghost();
    add('cap', cap, m, [0, o.legs + o.girth * 0.6, 0], [H, 0, 0], [o.girth, o.len / 3.4, o.girth]);
    add('ball', ball, m, [0, o.legs + o.girth * 0.6 + o.neck, o.len * 0.58], [0, 0, 0], [o.head * 0.8, o.head * 0.85, o.head]);
    add('cone', cone, m, [0, o.legs + o.girth * 0.5 + o.neck, o.len * 0.58 + o.head + o.snout * 0.3], [H, 0, 0], [o.head * 0.55, o.snout, o.head * 0.55]);
    const legs: THREE.Mesh[] = [];
    for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) legs.push(add('leg', () => new THREE.CylinderGeometry(1, 0.6, 1, 6).translate(0, -0.5, 0), m, [x * o.girth * 0.6, o.legs + o.girth * 0.3, z * o.len * 0.36], [0, 0, 0], [o.girth * 0.3, o.legs + o.girth * 0.3, o.girth * 0.3]));
    root.userData.legs = legs;
    return { m, top: o.legs + o.girth * 0.6 + o.neck, front: o.len * 0.58 };
  };
  const wings = (span: number, chord: number, m: THREE.Material, y = 0, z = 0) => {
    const w = geo('wing', () => {
      const s = new THREE.Shape();
      s.moveTo(0, 0.35).quadraticCurveTo(0.5, 0.6, 1, 0.1).quadraticCurveTo(0.72, 0, 0.66, -0.3).quadraticCurveTo(0.45, -0.18, 0.36, -0.48).quadraticCurveTo(0.2, -0.3, 0, -0.42);
      return new THREE.ShapeGeometry(s, 6).rotateX(H);
    });
    const pair = [1, -1].map((side) => {
      const mesh = new THREE.Mesh(w, m);
      mesh.scale.set(side * span, 1, chord);
      mesh.position.set(0, y, z);
      root.add(mesh);
      return mesh;
    });
    root.userData.wings = pair;
  };
  switch (shape) {
    case 'arrow':
      add('cyl', cyl, wood(), [0, 0, 0], [H, 0, 0], [0.018, 0.95, 0.018]);
      add('cone', cone, steel(), [0, 0, 0.52], [H, 0, 0], [0.05, 0.16, 0.05]);
      for (const a of [0, 2.1, 4.2]) add('box', box, pale(), [Math.sin(a) * 0.04, Math.cos(a) * 0.04, -0.4], [0, 0, -a], [0.006, 0.08, 0.2]);
      break;
    case 'spear':
      add('cyl', cyl, wood(), [0, 0, -0.2], [H, 0, 0], [0.025, 1.7, 0.025]);
      add('cone', cone, steel(), [0, 0, 0.82], [H, 0, 0], [0.09, 0.42, 0.03]);
      break;
    case 'axe':
      add('cyl', cyl, wood(), [0, 0, 0], [H, 0, 0], [0.03, 1, 0.03]);
      add('axehead', () => new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16, 1, false, -0.7, 1.4).rotateZ(H), steel(), [0, 0, 0.3]);
      add('axehead', () => new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), steel(), [0, 0, 0.3], [Math.PI, 0, 0], 0.7);
      break;
    case 'hammer':
      add('cyl', cyl, wood(), [0, 0, 0], [H, 0, 0], [0.035, 1.05, 0.035]);
      add('box', box, style === 'earth' ? stone() : steel(), [0, 0, 0.45], [0, 0, 0], [0.24, 0.5, 0.26]);
      break;
    case 'knife':
      add('cone', cone, steel(), [0, 0, 0.16], [H, 0, 0], [0.06, 0.5, 0.014]);
      add('cyl', cyl, wood(), [0, 0, -0.18], [H, 0, 0], [0.024, 0.2, 0.024]);
      break;
    case 'sword':
      add('box', box, steel(), [0, 0, 0.3], [0, 0, 0], [0.09, 0.018, 1]);
      add('cone', cone, steel(), [0, 0, 0.86], [H, 0, 0], [0.045, 0.14, 0.01]);
      add('box', box, steel(), [0, 0, -0.22], [0, 0, 0], [0.34, 0.04, 0.05]);
      add('cyl', cyl, wood(), [0, 0, -0.36], [H, 0, 0], [0.025, 0.24, 0.025]);
      break;
    case 'rock': add('rock', () => new THREE.DodecahedronGeometry(0.42).scale(1, 0.8, 1.1), stone()); break;
    case 'shield':
      add('cyl', cyl, wood(), [0, 0, 0], [H, 0, 0], [0.44, 0.05, 0.44]);
      add('ring', () => new THREE.TorusGeometry(0.44, 0.035, 6, 24), steel());
      add('ball', ball, steel(), [0, 0, 0.03], [0, 0, 0], [0.12, 0.12, 0.08]);
      break;
    case 'anchor':
      add('cyl', cyl, steel(), [0, 0, 0], [H, 0, 0], [0.05, 1.1, 0.05]);
      add('arc', () => new THREE.TorusGeometry(0.4, 0.06, 6, 18, Math.PI).rotateX(-H), steel(), [0, 0, 0.2], [0, Math.PI, 0]);
      add('box', box, steel(), [0, 0, -0.36], [0, 0, 0], [0.5, 0.06, 0.06]);
      add('ring', () => new THREE.TorusGeometry(0.44, 0.035, 6, 24), steel(), [0, 0, -0.62], [0, H, 0], 0.25);
      break;
    case 'bone':
      add('cyl', cyl, pale(), [0, 0, 0], [H, 0, 0], [0.05, 0.7, 0.05]);
      for (const z of [-0.36, 0.36]) for (const x of [-0.05, 0.05]) add('ball', ball, pale(), [x, 0, z], [0, 0, 0], 0.085);
      break;
    case 'hook':
      add('hookarc', () => new THREE.TorusGeometry(0.22, 0.045, 6, 18, Math.PI * 1.35).rotateY(H), steel(), [0, 0, 0.2]);
      add('cone', cone, steel(), [0, 0.2, 0.36], [0.6, 0, 0], [0.07, 0.2, 0.07]);
      break;
    case 'flask':
      add('ball', ball, new THREE.MeshStandardMaterial({ color: pal.body, emissive: pal.cool, emissiveIntensity: 1, transparent: true, opacity: 0.85, roughness: 0.1 }), [0, 0, 0], [0, 0, 0], 0.2);
      add('cyl', cyl, pale(), [0, 0.22, 0], [0, 0, 0], [0.06, 0.18, 0.06]);
      add('cyl', cyl, wood(), [0, 0.34, 0], [0, 0, 0], [0.05, 0.08, 0.05]);
      break;
    case 'coin': add('cyl', cyl, lit(0xf0c050, 0.9, 0.25), [0, 0, 0], [0.4, 0, 0], [0.2, 0.03, 0.2]); break;
    case 'banner':
      add('cyl', cyl, wood(), [0, 1.2, 0], [0, 0, 0], [0.035, 2.4, 0.035]);
      add('box', box, new THREE.MeshStandardMaterial({ color: pal.body, emissive: pal.cool, emissiveIntensity: 0.5, side: THREE.DoubleSide }), [0.38, 1.85, 0], [0, 0, 0], [0.75, 0.95, 0.02]);
      add('cone', cone, steel(), [0, 2.5, 0], [0, 0, 0], [0.07, 0.24, 0.07]);
      break;
    case 'bell':
      add('bell', () => new THREE.CylinderGeometry(0.18, 0.46, 0.6, 16, 1, true), lit(0xc89a4a, 0.85, 0.35));
      add('ball', ball, lit(0xc89a4a, 0.85, 0.35), [0, 0.3, 0], [0, 0, 0], 0.18);
      add('ball', ball, steel(), [0, -0.3, 0], [0, 0, 0], 0.1);
      break;
    case 'horn': add('hornarc', () => new THREE.ConeGeometry(0.2, 1, 10).rotateX(-H), pale(), [0, 0, 0], [0.3, 0, 0]); break;
    case 'lantern':
      add('box', box, new THREE.MeshStandardMaterial({ color: pal.hot, emissive: pal.hot, emissiveIntensity: 1.6 }), [0, 0, 0], [0, 0, 0], [0.18, 0.26, 0.18]);
      for (const y of [-0.17, 0.17]) add('box', box, steel(), [0, y, 0], [0, 0, 0], [0.28, 0.05, 0.28]);
      break;
    case 'totem':
      for (let i = 0; i < 3; i++) add('box', box, i % 2 ? pale() : wood(), [0, 0.3 + i * 0.5, 0], [0, i * 0.3, 0], [0.42 - i * 0.05, 0.48, 0.42 - i * 0.05]);
      for (const x of [-1, 1]) add('ball', ball, new THREE.MeshBasicMaterial({ color: pal.hot }), [x * 0.09, 1.36, 0.17], [0, 0, 0], 0.05);
      break;
    case 'shard': add('oct', oct, ghost(1.3), [0, 0, 0], [0, 0, 0.4], [0.12, 0.12, 0.55]); break;
    case 'leaf': case 'feather':
      add('oct', oct, g(), [0, 0, 0], [0, 0, 0.5], shape === 'leaf' ? [0.2, 0.02, 0.36] : [0.09, 0.02, 0.5]);
      break;
    case 'star':
      add('star', () => {
        const s = new THREE.Shape();
        for (let i = 0; i < 10; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos((i / 10) * Math.PI * 2) * (i % 2 ? 0.16 : 0.42), Math.sin((i / 10) * Math.PI * 2) * (i % 2 ? 0.16 : 0.42));
        return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(H);
      }, ghost(1.5));
      break;
    case 'note':
      add('ball', ball, ghost(), [-0.05, -0.15, 0], [0, 0, 0.4], [0.16, 0.11, 0.06]);
      add('box', box, ghost(), [0.08, 0.12, 0], [0, 0, 0], [0.035, 0.6, 0.035]);
      add('box', box, ghost(), [0.18, 0.36, 0], [0, 0, -0.5], [0.24, 0.07, 0.035]);
      break;
    case 'card': add('box', box, ghost(), [0, 0, 0], [0, 0, 0], [0.32, 0.015, 0.46]); break;
    case 'eye':
      add('ball', ball, ghost(0.7), [0, 0, 0], [0, 0, 0], [0.46, 0.3, 0.3]);
      add('ball', ball, new THREE.MeshBasicMaterial({ color: 0x120818 }), [0, 0, 0.2], [0, 0, 0], [0.1, 0.22, 0.14]);
      break;
    case 'crescent': case 'moon':
      add('crescent', () => new THREE.RingGeometry(0.42, 0.72, 28, 1, -1.2, 2.4).rotateX(-H), ghost(1.3), [0, 0, 0], [0, H, 0]);
      if (shape === 'moon') add('ball', ball, ghost(0.5), [0, 0, 0], [0, 0, 0], 0.4);
      break;
    case 'sun': add('ball', ball, new THREE.MeshBasicMaterial({ color: pal.hot }), [0, 0, 0], [0, 0, 0], 0.4); add('ball', ball, ghost(1.4), [0, 0, 0], [0, 0, 0], 0.56); break;
    case 'flame': add('cone', cone, ghost(1.5), [0, 0.1, 0], [0, 0, 0], [0.2, 0.62, 0.2]); add('ball', ball, ghost(1.5), [0, -0.15, 0], [0, 0, 0], 0.21); break;
    case 'drop': add('ball', ball, ghost(), [0, 0, 0.05], [0, 0, 0], 0.2); add('cone', cone, ghost(), [0, 0, -0.2], [-H, 0, 0], [0.18, 0.42, 0.18]); break;
    case 'wolf': {
      const b = beast({ len: 1.15, girth: 0.2, legs: 0.42, head: 0.17, neck: 0.16, snout: 0.26 });
      for (const x of [-1, 1]) add('cone', cone, b.m, [x * 0.09, b.top + 0.19, b.front - 0.04], [0, 0, 0], [0.05, 0.16, 0.05]);
      add('cone', cone, b.m, [0, 0.62, -0.78], [-2.1, 0, 0], [0.07, 0.5, 0.07]);
      break;
    }
    case 'bear': {
      const b = beast({ len: 1.5, girth: 0.42, legs: 0.42, head: 0.29, neck: 0.12, snout: 0.26 });
      for (const x of [-1, 1]) add('ball', ball, b.m, [x * 0.2, b.top + 0.24, b.front - 0.06], [0, 0, 0], 0.08);
      break;
    }
    case 'boar': {
      const b = beast({ len: 1.2, girth: 0.33, legs: 0.28, head: 0.24, neck: -0.02, snout: 0.34 });
      for (const x of [-1, 1]) add('cone', cone, new THREE.MeshBasicMaterial({ color: 0xfff6e0 }), [x * 0.15, b.top - 0.02, b.front + 0.3], [0.5, 0, x * 0.4], [0.035, 0.24, 0.035]);
      break;
    }
    case 'stag': {
      const b = beast({ len: 1.25, girth: 0.24, legs: 0.72, head: 0.15, neck: 0.42, snout: 0.24 });
      add('cyl', cyl, b.m, [0, b.top - 0.22, b.front - 0.12], [0.5, 0, 0], [0.1, 0.5, 0.1]);
      for (const x of [-1, 1]) for (const [y, z, r] of [[0.3, 0, 0.5], [0.42, 0.14, 0.15], [0.5, -0.1, 0.9]]) add('cyl', cyl, b.m, [x * (0.1 + y * 0.35), b.top + y, b.front + z], [z * 2, 0, -x * r], [0.02, 0.4, 0.02]);
      break;
    }
    case 'hawk': case 'raven': case 'bat': case 'moth': {
      const m = ghost(shape === 'raven' ? 0.5 : 1);
      add('cap', cap, m, [0, 0, 0], [H, 0, 0], [0.11, 0.17, 0.11]);
      add('ball', ball, m, [0, 0.05, 0.34], [0, 0, 0], 0.11);
      if (shape === 'bat') for (const x of [-1, 1]) add('cone', cone, m, [x * 0.06, 0.18, 0.32], [0, 0, 0], [0.035, 0.14, 0.035]);
      else if (shape !== 'moth') add('cone', cone, m, [0, 0.03, 0.47], [H, 0, 0], [0.04, 0.14, 0.04]);
      add('oct', oct, m, [0, 0, -0.42], [0, 0, 0], [0.16, 0.015, 0.24]);
      wings(shape === 'bat' ? 0.75 : shape === 'moth' ? 0.6 : 1.0, shape === 'moth' ? 0.95 : 0.6, m, 0.04, 0.05);
      break;
    }
    case 'dragon': {
      const m = ghost(1.2);
      for (let i = 0; i < 9; i++) add('ball', ball, m, [0, Math.sin(i * 0.9) * 0.1, 0.5 - i * 0.2], [0, 0, 0], 0.22 - i * 0.02);
      add('cone', cone, m, [0, 0.04, 0.86], [H, 0, 0], [0.15, 0.42, 0.12]);
      for (const x of [-1, 1]) add('cone', cone, m, [x * 0.12, 0.24, 0.5], [-0.9, 0, 0], [0.04, 0.32, 0.04]);
      wings(1.5, 0.9, m, 0.12, 0.1);
      break;
    }
    case 'serpent': {
      const m = ghost();
      const segs: THREE.Mesh[] = [];
      for (let i = 0; i < 12; i++) segs.push(add('ball', ball, m, [0, 0, 0.6 - i * 0.14], [0, 0, 0], [0.13 - i * 0.008, 0.12 - i * 0.008, 0.13]));
      add('cone', cone, m, [0, 0, 0.8], [H, 0, 0], [0.12, 0.26, 0.09]);
      root.userData.segs = segs;
      break;
    }
    case 'shark':
      add('cap', cap, ghost(), [0, 0, 0], [H, 0, 0], [0.24, 0.36, 0.24]);
      add('cone', cone, ghost(), [0, 0, 0.78], [H, 0, 0], [0.24, 0.5, 0.2]);
      add('cone', cone, ghost(), [0, 0.34, -0.05], [-0.5, 0, 0], [0.05, 0.42, 0.2]);
      add('cone', cone, ghost(), [0, 0.12, -0.85], [-0.9, 0, 0], [0.04, 0.6, 0.16]);
      break;
    case 'skull': {
      const m = ghost(0.7), dark = new THREE.MeshBasicMaterial({ color: 0x0a0610 });
      add('ball', ball, m, [0, 0.06, 0], [0, 0, 0], [0.3, 0.31, 0.34]);
      add('box', box, m, [0, -0.22, 0.12], [0, 0, 0], [0.28, 0.16, 0.24]);
      for (const x of [-1, 1]) add('ball', ball, dark, [x * 0.12, 0.05, 0.28], [0, 0, 0], 0.085);
      add('cone', cone, dark, [0, -0.07, 0.33], [0, 0, 0], [0.04, 0.09, 0.03]);
      break;
    }
    case 'fist': {
      const m = ghost();
      add('box', box, m, [0, 0, 0], [0, 0, 0], [0.52, 0.5, 0.42]);
      for (let i = 0; i < 4; i++) add('cap', cap, m, [-0.2 + i * 0.133, 0.02, 0.26], [0, 0, 0], [0.066, 0.12, 0.09]);
      add('cap', cap, m, [0.24, -0.1, 0.2], [0, 0, 1.1], [0.07, 0.08, 0.07]);
      add('cyl', cyl, m, [0, 0, -0.45], [H, 0, 0], [0.2, 0.6, 0.2]);
      break;
    }
    case 'ship': {
      const m = ghost(0.8);
      add('hull', () => new THREE.CylinderGeometry(0.5, 0.18, 2.6, 5, 1).rotateX(H).scale(1, 0.75, 1), m, [0, 0.4, 0]);
      add('cone', cone, m, [0, 0.62, 1.7], [H, 0, 0], [0.32, 0.9, 0.2]);
      for (const z of [-0.6, 0.5]) {
        add('cyl', cyl, m, [0, 1.6, z], [0, 0, 0], [0.04, 2.2, 0.04]);
        add('sail', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1, true, -0.6, 1.2), m, [0, 1.8, z - 0.75], [0, 0, 0], [0.95, 1.3, 0.95]);
      }
      break;
    }
    case 'figure': {
      const m = ghost(0.7);
      add('robe', () => new THREE.CylinderGeometry(0.16, 0.42, 1.35, 12, 1, true).translate(0, 0.68, 0), m);
      add('ball', ball, m, [0, 1.5, 0.03], [0, 0, 0], [0.16, 0.19, 0.17]);
      for (const x of [-1, 1]) add('cap', cap, m, [x * 0.26, 1.12, 0.16], [0.9, 0, x * 0.25], [0.06, 0.18, 0.06]);
      add('box', box, m, [-0.34, 1.0, 0.62], [0.25, 0, 0], [0.05, 0.02, 0.95]);
      break;
    }
  }
  return root;
}

/** Give a model life: legs gallop, wings beat, serpents wind. `s` in seconds. */
export function animateShape(o: THREE.Object3D, s: number) {
  const legs = o.userData.legs as THREE.Mesh[] | undefined;
  legs?.forEach((l, i) => (l.rotation.x = Math.sin(s * 14 + (i % 3 ? Math.PI : 0)) * 0.7));
  const wings = o.userData.wings as THREE.Mesh[] | undefined;
  wings?.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (0.15 + Math.sin(s * 11) * 0.6)));
  const segs = o.userData.segs as THREE.Mesh[] | undefined;
  segs?.forEach((g, i) => (g.position.x = Math.sin(s * 9 - i * 0.7) * 0.12));
}

const ROCKY: Partial<Record<Style, number>> = { earth: 0x7a6248, steel: 0x8d949c, nature: 0x4c5a2a, blood: 0x6e1f1a, frost: 0xbfe6ff, void: 0x2a1840, shadow: 0x241c38 };

/** A cluster of spikes for `rise()`: stone, ice, roots, bone or iron by school. */
export function spikes(style: Style, height: number, spread: number, n: number, pal: { hot: number; cool: number }) {
  const g = new THREE.Group();
  const icy = style === 'frost' || style === 'light' || style === 'water' || style === 'storm' || style === 'gale' || style === 'wind';
  const fiery = style === 'fire';
  for (let i = 0; i < n; i++) {
    const m = new THREE.MeshStandardMaterial({
      color: ROCKY[style] ?? (fiery ? 0x3a2018 : pal.hot), roughness: icy ? 0.15 : 0.85, metalness: style === 'steel' ? 0.7 : 0,
      emissive: pal.cool, emissiveIntensity: fiery ? 1.2 : icy ? 0.7 : 0.35, transparent: true, opacity: icy ? 0.82 : 1, flatShading: true,
    });
    const mesh = new THREE.Mesh(geo('spike', () => new THREE.ConeGeometry(0.22, 1, 5).translate(0, 0.42, 0)), m);
    const a = (i / n) * Math.PI * 2 + i, r = i === 0 ? 0 : spread * (0.4 + 0.6 * ((i * 0.618) % 1));
    mesh.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    const h = height * (i === 0 ? 1 : 0.45 + 0.4 * ((i * 0.37) % 1));
    mesh.scale.set(0.5 + height * 0.45, h, 0.5 + height * 0.45);
    mesh.rotation.set(Math.sin(a) * 0.35 * Math.min(1, r * 2), a, -Math.cos(a) * 0.35 * Math.min(1, r * 2));
    g.add(mesh);
  }
  return g;
}

/** Bars round a prison. */
export function bars(style: Style, radius: number, height: number, pal: { hot: number; cool: number; body: THREE.Color }) {
  const g = new THREE.Group(), n = Math.max(8, Math.round(radius * 5));
  const solid = style === 'steel' || style === 'earth' || style === 'blood' || style === 'nature';
  const mat = () => solid
    ? new THREE.MeshStandardMaterial({ color: ROCKY[style], metalness: style === 'steel' ? 0.7 : 0.05, roughness: 0.6, emissive: pal.cool, emissiveIntensity: 0.3 })
    : new THREE.MeshBasicMaterial({ color: pal.hot, transparent: true, opacity: 0.8 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const b = new THREE.Mesh(geo('bar', () => new THREE.CylinderGeometry(0.035, 0.06, 1, 6).translate(0, 0.5, 0)), mat());
    b.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    b.scale.set(1, height, 1);
    b.rotation.set(Math.sin(a) * -0.18, 0, Math.cos(a) * 0.18);
    g.add(b);
  }
  const rim = new THREE.Mesh(geo('ring', () => new THREE.TorusGeometry(0.44, 0.035, 6, 24)), mat());
  rim.rotation.x = Math.PI / 2;
  rim.position.y = height * 0.94;
  rim.scale.set((radius * 0.86) / 0.44, (radius * 0.86) / 0.44, 1.4);
  g.add(rim);
  return g;
}

/** A breaking wave (or a rolling wall of fire, sand, shadow), `w` metres across. */
export function waveModel(style: Style, w: number, h: number, pal: { hot: number; body: THREE.Color }) {
  const g = new THREE.Group();
  const curl = geo('wave', () => new THREE.CylinderGeometry(1, 1, 1, 14, 6, true, -0.5, 2.3).rotateZ(Math.PI / 2).translate(0, 0.15, -0.6));
  const body = new THREE.Mesh(curl, new THREE.MeshStandardMaterial({ color: pal.body, emissive: pal.body, emissiveIntensity: 0.5, transparent: true, opacity: 0.72, roughness: 0.15, side: THREE.DoubleSide }));
  body.scale.set(w, h, h);
  const crest = new THREE.Mesh(curl, new THREE.MeshBasicMaterial({ color: pal.hot, transparent: true, opacity: 0.4, side: THREE.DoubleSide, wireframe: style === 'storm' }));
  crest.scale.set(w * 0.98, h * 1.05, h * 1.05);
  g.add(body, crest);
  return g;
}
