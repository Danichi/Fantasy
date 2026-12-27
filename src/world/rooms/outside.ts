import * as THREE from 'three';
import { mulberry32 } from '../../core/math';

// What is seen through a room's windows: a painted strip of town, harbour or
// garden, a few metres beyond the glass so it slides as you walk. It is bright
// and hazy, as the outdoors is from inside.

export type Outlook = 'roofs' | 'harbour' | 'street' | 'garden';
const strips = new Map<Outlook, THREE.CanvasTexture>();
const W = 1024, H = 512;

function strip(kind: Outlook) {
  const had = strips.get(kind);
  if (had) return had;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, r = mulberry32(kind.length * 977 + 5);
  // Sky, white toward the horizon.
  const sky = g.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, '#a9c6de'); sky.addColorStop(0.6, '#d9e4e6'); sky.addColorStop(1, '#f4ead6');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.filter = 'blur(14px)';
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(255,252,244,${0.25 + r() * 0.35})`; g.beginPath(); g.ellipse(r() * W, H * (0.05 + r() * 0.4), 60 + r() * 130, 12 + r() * 26, 0, 0, 7); g.fill(); }
  const line = H * 0.6; // the horizon
  const house = (x: number, y: number, w: number, h: number, haze: number) => {
    const mix = (a: number[], k: number) => `rgb(${a.map((v, i) => Math.round(v + ([226, 222, 212][i] - v) * k)).join()})`;
    const wall = [[214, 190, 154], [200, 172, 140], [222, 205, 176], [190, 158, 130]][Math.floor(r() * 4)], roof = [[164, 92, 64], [150, 84, 62], [92, 104, 116], [176, 104, 70]][Math.floor(r() * 4)];
    g.fillStyle = mix(wall, haze); g.fillRect(x, y - h, w, h + 220);
    g.fillStyle = mix(wall.map((v) => v * 0.72), haze); g.fillRect(x + w * 0.72, y - h, w * 0.28, h + 220);
    g.fillStyle = mix(roof, haze); g.beginPath(); g.moveTo(x - 5, y - h + 2); g.lineTo(x + w * 0.5, y - h - w * (0.35 + r() * 0.3)); g.lineTo(x + w + 5, y - h + 2); g.fill();
    g.fillStyle = mix([70, 72, 80], haze);
    for (let j = 0; j < Math.floor(h / 30) + 2; j++) for (let i = 0; i < Math.floor(w / 24); i++) if (r() < 0.8) g.fillRect(x + 9 + i * 24, y - h + 12 + j * 32, 8, 14);
    if (r() < 0.6) { g.fillStyle = mix([150, 120, 100], haze); g.fillRect(x + w * 0.2, y - h - w * 0.36, 9, w * 0.3); }
  };
  const tree = (x: number, y: number, s: number, haze: number) => {
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * s, k = 0.5 + r() * 0.5;
      g.fillStyle = `rgba(${Math.round((96 + haze * 90) * k + 40)},${Math.round((128 + haze * 70) * k + 40)},${Math.round((60 + haze * 100) * k + 20)},0.6)`;
      g.beginPath(); g.ellipse(x + Math.cos(a) * d, y - s * 0.7 + Math.sin(a) * d * 0.8, s * 0.24, s * 0.18, r() * 3, 0, 7); g.fill();
    }
  };
  if (kind === 'harbour' || kind === 'roofs') {
    g.filter = 'blur(2px)';
    // The sea, a far headland, the light on the water.
    const sea = g.createLinearGradient(0, line, 0, H);
    sea.addColorStop(0, '#cfdcda'); sea.addColorStop(1, '#7fa6ac');
    g.fillStyle = sea; g.fillRect(0, line, W, H - line);
    g.fillStyle = 'rgba(176,190,192,.9)'; g.beginPath(); g.moveTo(0, line);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, line - 16 - 22 * Math.max(0, Math.sin(x * 0.006 + 1)) - r() * 4);
    g.lineTo(W, line); g.fill();
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,250,232,${r() * 0.5})`; g.fillRect(r() * W, line + 4 + r() * (H - line), 6 + r() * 26, 1.4); }
  }
  g.filter = 'blur(1.6px)';
  if (kind === 'harbour') {
    // Ships at the quay: hulls, masts, yards and stays.
    for (let i = 0; i < 6; i++) {
      const x = 60 + i * 165 + r() * 60, s = 0.6 + r() * 0.7, y = line + 40 + r() * 60;
      g.strokeStyle = 'rgba(104,88,74,.85)'; g.fillStyle = 'rgba(112,88,70,.9)';
      g.beginPath(); g.moveTo(x - 60 * s, y - 14 * s); g.quadraticCurveTo(x, y + 26 * s, x + 66 * s, y - 20 * s); g.lineTo(x + 54 * s, y + 14 * s); g.lineTo(x - 48 * s, y + 14 * s); g.fill();
      for (const m of [-26, 8, 36]) {
        g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x + m * s, y); g.lineTo(x + m * s, y - 190 * s); g.stroke();
        g.lineWidth = 2 * s;
        for (const k of [80, 120, 156]) { g.beginPath(); g.moveTo(x + (m - 20) * s, y - k * s); g.lineTo(x + (m + 20) * s, y - k * s); g.stroke(); }
        g.lineWidth = 0.8; g.beginPath(); g.moveTo(x + m * s, y - 185 * s); g.lineTo(x + (m - 40) * s, y - 8 * s); g.moveTo(x + m * s, y - 185 * s); g.lineTo(x + (m + 40) * s, y - 8 * s); g.stroke();
        if (r() < 0.5) { g.fillStyle = 'rgba(244,234,214,.8)'; g.fillRect(x + (m - 18) * s, y - 156 * s, 36 * s, 34 * s); g.fillStyle = 'rgba(112,88,70,.9)'; }
      }
    }
    for (let x = -20; x < W; x += 60 + r() * 40) house(x, H + 6, 50 + r() * 40, 40 + r() * 40, 0.25);
  } else if (kind === 'roofs') {
    for (const [y, haze, s] of [[line + 26, 0.7, 0.55], [line + 74, 0.5, 0.8], [H - 6, 0.28, 1.2]]) for (let x = -30; x < W; x += 44 * s + r() * 60 * s) house(x, y + r() * 14, (50 + r() * 46) * s, (38 + r() * 58) * s, haze);
    g.fillStyle = 'rgba(206,196,182,.95)'; g.fillRect(640, line - 130, 26, 180); g.beginPath(); g.moveTo(634, line - 128); g.lineTo(653, line - 190); g.lineTo(672, line - 128); g.fill();
  } else if (kind === 'street') {
    for (let x = -40; x < W; x += 120 + r() * 40) house(x, H, 118 + r() * 50, 210 + r() * 90, 0.3);
    for (let i = 0; i < 5; i++) tree(r() * W, H - 20, 40 + r() * 40, 0.3);
  } else {
    for (let x = 0; x < W; x += 50) tree(x + r() * 40, line + 30, 70 + r() * 50, 0.75);
    g.fillStyle = '#b9c79a'; g.fillRect(0, line + 40, W, H);
    for (let x = 0; x < W; x += 90) tree(x + r() * 60, H - 40 + r() * 30, 60 + r() * 60, 0.35);
    g.fillStyle = 'rgba(224,208,178,.95)'; for (let i = 0; i < 9; i++) g.fillRect(i * 120 + 20, line - 70, 14, 170);
    g.fillRect(0, line - 84, W, 16);
  }
  g.filter = 'none';
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.MirroredRepeatWrapping;
  strips.set(kind, t);
  return t;
}

const mats = new Map<Outlook, THREE.MeshBasicMaterial>();
/** A strip of the outdoors standing beyond a wall: `length` along it, its middle at (x, y, z), facing along ry. */
export function outlook(kind: Outlook, length: number, height: number, x: number, y: number, z: number, ry: number) {
  let m = mats.get(kind);
  if (!m) mats.set(kind, (m = new THREE.MeshBasicMaterial({ map: strip(kind), fog: false })));
  const g = new THREE.PlaneGeometry(length, height), uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * length) / (height * 2) + (x + z) * 0.013);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.name = 'outlook';
  mesh.frustumCulled = false;
  return mesh;
}
/** The hour outside, for every strip. */
export function lightOutlook(colour: THREE.Color) {
  for (const m of mats.values()) m.color.copy(colour);
}
