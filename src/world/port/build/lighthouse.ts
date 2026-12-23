import * as THREE from 'three';
import { AURELLE, LEVEL, LIGHTHOUSE_LOCAL, toLocal, type P2 } from '../../portCity';
import type { PortYard } from './context';
import { TINT, mix, tone, type V3 } from './mason';
import { boulder, niche } from './harbour-kit';
import { barrel, bush, chimney, crate, seeded, steps, wallLantern } from './parts';

// The Aurelle Light on its rock: a stout tapering tower of cream stone, a
// corbelled gallery, and the bronze lantern the whole coast steers by.

const TAU = Math.PI * 2;
/** Tower measures above the terrace: shaft radius at foot and gallery, heights. */
const R0 = 6.3, R1 = 5.05, SHAFT = 23.5, TERRACE = 1.7;

export function buildLighthouse(y: PortYard) {
  const { m } = y, [lu, lv] = LIGHTHOUSE_LOCAL, base = LEVEL.light, r = seeded(455);
  rocks(y);
  surf(y);
  m.at(lu, lv, base, 0, () => {
    terrace(y);
    m.at(0, 0, TERRACE, 0, () => {
      // Shaft: a battered plinth, then even courses, each a little differently weathered.
      m.lathe('ashlar', [[R0 + 0.7, -TERRACE], [R0 + 0.62, 0.9], [R0 + 0.3, 1.2], [R0 + 0.1, 1.35]], 0, 0, 0, 36, { tint: [TINT.shade, TINT.aged, TINT.cream, TINT.cream] });
      const n = 26, rad = (h: number) => R0 + (R1 - R0) * Math.pow(h / SHAFT, 0.86), prof: P2[] = [], tints: number[] = [];
      for (let i = 0; i <= n; i++) { const h = 1.35 + ((SHAFT - 1.35) * i) / n; prof.push([rad(h) + (i % 2 ? 0.015 : 0), h]); tints.push(tone(mix(TINT.honey, TINT.pale, 0.5 + r() * 0.16), 0.975 + r() * 0.025)); }
      m.lathe('ashlar', prof, 0, 0, 0, 36, { tint: tints });
      // Slits winding up with the stair inside, and the sun over harbour and sea.
      for (const [a, h] of [[-0.55, 3.6], [0.1, 6.9], [0.8, 9.6], [1.85, 12.6], [2.3, 4.6], [3, 8], [3.6, 11.4], [4.2, 14], [4.9, 6], [5.5, 9.4]] as const) m.at(0, 0, h, a, () => { const f = rad(h) + 0.02; m.decal('dark', 0.55, 1.1, 0, 0, f + 0.02); m.box('ashlar', 0.95, 0.2, 0.3, 0, 1.1, f - 0.05, { tint: TINT.pale }); m.box('ashlar', 0.95, 0.16, 0.34, 0, -0.16, f - 0.03, { tint: TINT.pale }); for (const s of [-1, 1]) m.box('ashlar', 0.18, 1.1, 0.24, s * 0.37, 0, f - 0.04, { tint: TINT.pale }); });
      // (yaw of +z: toward the open roads east-south-east, and back over the harbour)
      for (const a of [1.3, -0.75]) m.at(0, 0, 17.6, a, () => { sunwheelRelief(y, rad(17.6) + 0.06); });
      // The door, up three steps, looking down the breakwater.
      m.at(0, 0, 0, -Math.PI / 2 - 0.12, () => {
        m.box('ashlar', 3.1, 3.6, 1.5, 0, 0, R0 - 0.15, { tint: TINT.cream }); m.box('ashlar', 3.5, 0.3, 1.8, 0, 3.6, R0 - 0.1, { tint: TINT.pale });
        m.decal('arched', 1.5, 2.6, 0, 0.12, R0 + 0.63); m.archTrim('ashlar', 0, 0.12, R0 + 0.6, 1.5, 1.85, 0.34, 1, 'round', TINT.pale); wallLantern(m, 1.3, 2.9, R0 + 0.6, 0.9); wallLantern(m, -1.3, 2.9, R0 + 0.6, 0.9);
        m.box('ashlar', 2.6, 0.12, 1, 0, 0, R0 + 1.1, { tint: TINT.aged });
        y.door(0, 0.1, R0 + 1.9, { kind: 'lighthouse', name: 'The Aurelle Light · Signal Chamber', w: 10, d: 12 });
        y.sign('THE AURELLE LIGHT', 'A promise to every homeward ship', 0, 4.75, R0 + 0.6, 3);
      });
      m.solid(R0 * 1.75, SHAFT, R0 * 1.75, 0, 0, 0); m.solid(R0 * 1.75, SHAFT, R0 * 1.75, 0, 0, 0, Math.PI / 4);
      crown(y, SHAFT);
    });
  });
  keepers(y);
  y.fish('The Aurelle Light', 'sea', lu + 21, 5, lv + 13, lu + 46, lv + 24);
}
/** The gilded sun fixed to the tower: a boss and long and short rays. */
function sunwheelRelief(y: PortYard, z: number) {
  const { m } = y, R = 1.8;
  m.sphere('metal', R * 0.3, 0, 0, z + 0.02, TINT.gold, 12);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, L = i % 2 ? R * 0.66 : R, w = i % 2 ? 0.1 : 0.17, c = Math.cos(a), s = Math.sin(a), q = (l: number, side: number, h: number): V3 => [c * l - s * side, s * l + c * side, z + h]; m.face('metal', [q(R * 0.24, -w, 0.05), q(L, 0, 0.05), q(R * 0.24, 0, 0.17)], TINT.gold); m.face('metal', [q(L, 0, 0.05), q(R * 0.24, w, 0.05), q(R * 0.24, 0, 0.17)], tone(TINT.gold, 0.8)); }
}
/** Gallery, lantern room, dome and finial. */
function crown(y: PortYard, h: number) {
  const { m } = y, G = R1 + 1.25;
  // Corbel table.
  m.lathe('ashlar', [[R1 + 0.02, h - 0.3], [R1 + 0.22, h - 0.1], [R1 + 0.16, h + 0.2], [R1 + 0.1, h + 1.5]], 0, 0, 0, 36, { tint: TINT.cream });
  for (let i = 0; i < 22; i++) m.at(0, 0, 0, (i / 22) * TAU, () => { m.box('ashlar', 0.42, 0.55, 0.5, 0, h + 0.15, R1 + 0.3, { tint: TINT.cream }); m.box('ashlar', 0.42, 0.55, 0.95, 0, h + 0.65, R1 + 0.5, { tint: TINT.pale }); });
  m.lathe('ashlar', [[R1 + 0.1, h + 1.2], [G - 0.1, h + 1.2], [G, h + 1.35], [G, h + 1.75], [G - 0.12, h + 1.85], [0, h + 1.85]], 0, 0, 0, 36, { tint: TINT.pale });
  // Balustrade round the gallery.
  const f = h + 1.85, rail = G - 0.3;
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; if (i % 5 === 0) m.at(Math.cos(a) * rail, Math.sin(a) * rail, f, -a, () => { m.box('ashlar', 0.36, 1.1, 0.36, 0, 0, 0, { tint: TINT.cream }); m.box('ashlar', 0.46, 0.12, 0.46, 0, 1.1, 0, { tint: TINT.pale }); }); else m.lathe('plain', [[0.07, 0], [0.12, 0.25], [0.06, 0.55], [0.09, 0.9]], Math.cos(a) * rail, f, Math.sin(a) * rail, 6, { tint: 0xe6d6b4 }); }
  m.lathe('ashlar', [[rail - 0.2, f + 0.88], [rail + 0.2, f + 0.88], [rail + 0.22, f + 1.06], [rail - 0.2, f + 1.06], [rail - 0.2, f + 0.88]], 0, 0, 0, 40, { tint: TINT.cream });
  // Bronze drum.
  const D = 3.4, bz = 0x9c6f3a, dk = 0x6e4c28;
  m.lathe('metal', [[D + 0.3, f], [D + 0.3, f + 0.3], [D + 0.05, f + 0.45], [D, f + 1.9], [D + 0.35, f + 2.05], [D + 0.42, f + 2.2], [D + 0.1, f + 2.35]], 0, 0, 0, 32, { tint: [dk, bz, bz, dk, bz, 0xb98544, bz] });
  for (let i = 0; i < 16; i++) m.at(0, 0, 0, ((i + 0.5) / 16) * TAU, () => m.box('metal', 0.85, 1.05, 0.06, 0, f + 0.62, D + 0.02, { tint: 0x835c30 }));
  // Glass: pale panes behind bronze astragals, the great lens glowing within.
  const g0 = f + 2.35, gh = 4.7;
  const glass = y.own(new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb84f, emissiveIntensity: 0.35, roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })), pane = new THREE.Mesh(y.own(new THREE.CylinderGeometry(D - 0.06, D - 0.06, gh, 16, 1, true)), glass);
  y.place(pane, 0, g0 + gh / 2, 0);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, c = Math.cos(a) * D, s = Math.sin(a) * D; m.beam('metal', [c, g0, s], [c, g0 + gh, s], 0.12, 0.12, bz); }
  for (const k of [0.34, 0.67]) m.lathe('metal', [[D - 0.04, g0 + gh * k - 0.05], [D + 0.05, g0 + gh * k], [D - 0.04, g0 + gh * k + 0.05]], 0, 0, 0, 32, { tint: bz });
  m.lathe('metal', [[0.9, g0 - 0.2], [0.7, g0 + 0.5], [1.05, g0 + 0.7]], 0, 0, 0, 12, { tint: dk });
  const lens = new THREE.Mesh(y.own(new THREE.IcosahedronGeometry(1.35, 2).scale(1, 1.3, 1)), y.own(new THREE.MeshStandardMaterial({ color: 0xffdf8d, emissive: 0xffce76, emissiveIntensity: 2, roughness: 0.2 })));
  y.place(lens, 0, g0 + gh * 0.52, 0); y.landmarks.set('lens', lens);
  const cone = new THREE.ConeGeometry(11, 130, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 65), beam = new THREE.Mesh(y.own(cone), y.own(new THREE.MeshBasicMaterial({ color: 0xffe3a1, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
  y.place(beam, 0, g0 + gh * 0.52, 0); beam.visible = false; y.landmarks.set('beam', beam);
  y.moving.push((t, night) => { beam.rotation.y = t * 0.14; glass.emissiveIntensity = 0.3 + night * 1.6; });
  // Dome, ribs, ventilator and the ball that every sailor looks for.
  const d0 = g0 + gh, dome: P2[] = [[D + 0.12, d0], [D + 0.5, d0 + 0.12], [D + 0.5, d0 + 0.34], [D + 0.14, d0 + 0.46]];
  for (let i = 0; i <= 9; i++) { const a = (i / 9) * Math.PI * 0.46; dome.push([Math.cos(a) * (D + 0.1), d0 + 0.5 + Math.sin(a) * 3.15]); }
  m.lathe('metal', dome, 0, 0, 0, 32, { tint: dome.map((_, i) => (i < 4 ? bz : mix(0xa87440, 0xc08a50, i / dome.length))) });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; for (let k = 0; k < 5; k++) { const p = (j: number): V3 => { const q = (j / 5) * Math.PI * 0.45, rr = Math.cos(q) * (D + 0.13); return [Math.cos(a) * rr, d0 + 0.52 + Math.sin(q) * 3.18, Math.sin(a) * rr]; }; m.beam('metal', p(k), p(k + 1), 0.1, 0.1, dk); } }
  const top = d0 + 3.6;
  m.lathe('metal', [[0.62, top], [0.7, top + 0.15], [0.42, top + 0.3], [0.34, top + 0.75], [0.55, top + 0.85], [0.3, top + 1], [0.62, top + 1.3], [0.7, top + 1.6], [0.5, top + 1.95], [0.14, top + 2.1], [0.1, top + 2.9], [0.24, top + 3.05], [0.08, top + 3.25], [0, top + 3.9]], 0, 0, 0, 14, { tint: [dk, bz, bz, dk, bz, bz, 0xc6904e, 0xd29c55, 0xc6904e, bz, bz, 0xd9a53a, bz, bz] });
}
/** The buttressed stone terrace the tower stands on, with the stair from the breakwater. */
function terrace(y: PortYard) {
  const { m } = y, S = 12.8, n = 10, pt = (i: number, R: number): P2 => { const a = ((i + 0.5) / n) * TAU; return [Math.cos(a) * R, Math.sin(a) * R]; };
  const ring = Array.from({ length: n }, (_, i) => pt(i, S));
  m.prism('ashlar', ring, -5, TERRACE, { tint: TINT.cream, foot: TINT.shade, topMat: 'paving', topTint: TINT.pale });
  m.solid(S * 1.9, TERRACE + 3, S * 1.35, 0, -3, 0); m.solid(S * 1.35, TERRACE + 3, S * 1.9, 0, -3, 0);
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], gate = i === 4; // the side that faces the breakwater
    m.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + Math.PI, () => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      m.box('ashlar', len, 0.3, 0.5, 0, TERRACE - 0.3, 0.05, { tint: TINT.pale });
      if (gate) for (const s of [-1, 1]) m.box('ashlar', (len - 3) / 2, 1, 0.5, s * (3 + (len - 3) / 2) / 2, TERRACE, -0.2, { tint: TINT.cream, solid: true });
      else { m.box('ashlar', len, 0.95, 0.5, 0, TERRACE, -0.2, { tint: TINT.cream, solid: true }); m.box('ashlar', len + 0.1, 0.16, 0.66, 0, TERRACE + 0.95, -0.2, { tint: TINT.pale }); if (i % 2) { niche(m, 0, -1.6, 0.01, 1.7, 0.85, 0.3); } }
      if (gate) steps(m, 3, TERRACE, 0, 0, TERRACE * 2, { cheeks: true });
    });
    // Corner buttresses rising into square piers.
    m.at(a[0], a[1], 0, -((i + 0.5) / n) * TAU + Math.PI / 2, () => { m.box('ashlar', 1.5, TERRACE + 4.4, 1.5, 0, -3, 0, { tint: TINT.cream, foot: TINT.shade, batter: 0.1 }); m.box('ashlar', 1.55, 0.22, 1.55, 0, TERRACE + 1.4, 0, { tint: TINT.pale }); m.box('ashlar', 1.2, 0.3, 1.2, 0, TERRACE + 1.62, 0, { tint: TINT.cream, batter: 0.25 }); });
  }
  for (const [x, z, k] of [[8.8, 4, 0], [9.5, 3, 1], [-3.4, 9.8, 2]] as const) (k === 1 ? barrel : crate)(m, x, TERRACE, z);
}
function keepers(y: PortYard) {
  const { m } = y, [u, v] = toLocal(...AURELLE.keeperHouse);
  // The keeper's lodging: a low gabled cottage tucked under the tower, door to the lane.
  m.at(u, v - 1, LEVEL.light - 0.8, -0.35, () => {
    const w = 9, d = 6.6; m.box('rubble', w + 0.3, 4.6, d + 0.3, 0, -4, 0, { tint: TINT.aged, foot: TINT.shade }); m.box('ashlar', w, 3.1, d, 0, 0.6, 0, { tint: TINT.cream, solid: true });
    m.gable(w, d, 2.7, 0, 3.7, 0, { wall: 'ashlar', wallTint: TINT.cream, coping: true }); chimney(m, w * 0.38, 4.6, -0.6, 3, 2);
    m.decal('plank', 1.05, 2.1, -1, 0.65, d / 2 + 0.02); m.archTrim('ashlar', -1, 0.65, d / 2, 1.05, 1.6, 0.22, 1, 'round', TINT.pale);
    for (const x of [-3.1, 1.6, 3.3]) { m.decal('casement', 0.9, 1.3, x, 1.5, d / 2 + 0.02); m.box('ashlar', 1.3, 0.16, 0.2, x, 1.34, d / 2 + 0.05, { tint: TINT.pale }); m.box('ashlar', 1.3, 0.2, 0.16, x, 2.8, d / 2 + 0.05, { tint: TINT.pale }); }
    m.box('ashlar', 2.2, 0.3, 1.3, -1, 0.3, d / 2 + 0.6, { tint: TINT.aged, solid: true }); wallLantern(m, 0.1, 2.7, d / 2, 0.8);
    y.door(-1, 0.6, d / 2 + 0.9, { kind: 'hall', name: 'The Lighthouse Keeper’s House', keeper: 'aurelle-keeper', w: 9, d: 7, floors: 1 });
  });
}
/** The rock itself: great split boulders heaped from the sea to the terrace, turf in the joints. */
/** Swell breaking white round the rock: a sheet on the water, foam where it meets the stone. */
function surf(y: PortYard) {
  const geo = y.own(new THREE.RingGeometry(32, 78, 96, 8)).rotateX(-Math.PI / 2);
  const mat = y.own(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uDay: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vP; uniform float uT; void main(){ vP = position.xz; vec3 p = position; float r = length(p.xz); p.y += .28 * sin(r * .5 + uT * 1.1 + p.x * .06) * smoothstep(28., 40., r); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; uniform float uT, uDay;
      float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + vec2(1,1)), f.x), f.y); }
      void main(){
        float r = length(vP) + 4. * (n2(vP * .11) - .5), a = atan(vP.y, vP.x);
        float lace = n2(vP * .55 + uT * .16) * .55 + n2(vP * 1.4 - uT * .24) * .3 + n2(vP * 3.3) * .15;
        float set = .5 + .5 * sin(r * .42 + uT * .8 + 3. * n2(vec2(a * 3., uT * .07)));
        float near = 1. - smoothstep(43., 53. + 6. * set, r), out_ = (1. - smoothstep(50., 75., r)) * set;
        float foam = smoothstep(.6 - .36 * near, .78 - .3 * near, lace) * near + smoothstep(.5, .68, lace) * out_ * .7;
        if (foam < .01) discard;
        gl_FragColor = vec4(vec3(.93, .96, .97) * (.1 + .9 * uDay), clamp(foam, 0., 1.) * .92);
        #include <colorspace_fragment>
      }`,
  }));
  const sheet = new THREE.Mesh(geo, mat); sheet.renderOrder = 3;
  y.place(sheet, LIGHTHOUSE_LOCAL[0], -0.6, LIGHTHOUSE_LOCAL[1]);
  y.moving.push((t, night) => { mat.uniforms.uT.value = t; mat.uniforms.uDay.value = 1 - night; });
}
function rocks(y: PortYard) {
  const { m } = y, [lu, lv] = LIGHTHOUSE_LOCAL, r = seeded(9), lane = (a: number) => Math.cos(a) < -0.955; // keep the breakwater's landing open
  const ring = (n: number, R: number, y0: number, size: number, jit: number, squash = 0.85) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.7) / n) * TAU; if (lane(a) && R > 12) continue;
      const low = R > 34 && a > 1.75 && a < 2.75; // the near shoulder stays low, so the breakwater shows past it from the sea
      const q = R + (r() - 0.5) * jit, s = size * (0.75 + r() * 0.55) * (low ? 0.7 : 1);
      boulder(m, lu + Math.cos(a) * q, y0 - (low ? 0.6 : 0) + (r() - 0.5) * s * 0.35, lv + (Math.sin(a) * q) / 1.12, s, i * 7 + Math.round(R), { sx: 1 + r() * 0.35, sz: 1 + r() * 0.35, sy: squash + r() * 0.35, solid: s > 3 });
    }
  };
  ring(24, 38, -1.7, 5, 4, 0.8); ring(20, 32, 0.2, 6, 4, 0.95); ring(26, 30, 0.8, 4.4, 3, 0.9); ring(20, 26, 2.2, 5.4, 3, 0.95); ring(17, 20.2, 2.6, 4, 2, 0.8);
  for (const [du, dv, s] of [[39, 9, 4.6], [37, 1, 4.2], [52, 8, 4.4], [49, 22, 3.2], [59, -6, 2.6], [30, 44, 3.4], [12, 47, 2.4], [-22, -36, 3]] as const) boulder(m, lu + du, -1.5, lv + dv, s, du + dv, { sy: 0.9 });
  for (let i = 0; i < 90; i++) { const a = r() * TAU, q = 15 + r() * 15; if (lane(a)) continue; const u = lu + Math.cos(a) * q, v = lv + Math.sin(a) * q; bush(m, u, 6.9 - (q - 15) * 0.17 + r() * 0.9, v, 1 + r() * 0.9, r() < 0.8 ? 'ivy' : 'broad', mix(0xe6f0b0, 0xc8d890, r())); }
}
