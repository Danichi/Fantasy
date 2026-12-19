import * as T from 'three';
import { mulberry32 } from '../core/math';

// A woven sunwheel and oak sprays on the local cloth UVs. The hem follows the
// silhouette when the panel flexes, including the narrow gold piping.
function wool() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const c = canvas.getContext('2d')!,
    r = mulberry32(193);
  c.fillStyle = '#772032';
  c.fillRect(0, 0, 768, 1024);
  c.strokeStyle = '#c59950';
  for (const n of [18, 25, 48]) {
    c.lineWidth = n === 25 ? 5 : 2;
    c.strokeRect(n, n, 768 - 2 * n, 1024 - 2 * n);
  }
  for (let i = 0; i < 31; i++) {
    c.save();
    c.translate(39 + i * 23, 987);
    c.rotate(Math.PI / 4);
    c.strokeRect(-4, -4, 8, 8);
    c.restore();
  }
  c.translate(384, 344);
  for (const radius of [42, 72, 81]) {
    c.beginPath();
    c.arc(0, 0, radius, 0, Math.PI * 2);
    c.lineWidth = radius === 72 ? 5 : 2;
    c.stroke();
  }
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    c.beginPath();
    c.moveTo(0, -6);
    c.lineTo(8, -51);
    c.lineTo(0, -119);
    c.lineTo(-8, -51);
    c.closePath();
    c.stroke();
  }
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    c.beginPath();
    c.moveTo(-15, 175);
    c.quadraticCurveTo(174, 94, 142, -75);
    c.lineWidth = 3;
    c.stroke();
    for (let i = 0; i < 12; i++) {
      const t = i / 12;
      c.save();
      c.translate(
        -15 * (1 - t) ** 2 + 348 * t * (1 - t) + 142 * t * t,
        175 * (1 - t) ** 2 + 188 * t * (1 - t) - 75 * t * t,
      );
      c.rotate(-0.45 - t * 1.28);
      c.fillStyle = '#bf9550';
      for (const j of [-1, 1]) {
        c.beginPath();
        c.ellipse(13, 10 * j, 16, 4, 0.67 * j, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    c.restore();
  }
  c.resetTransform();
  for (let x = 0; x < 768; x += 2) {
    c.fillStyle = '#260e1780';
    c.fillRect(x, 0, 1, 1024);
  }
  for (let y = 0; y < 1024; y += 3) {
    c.fillStyle = '#ebc89723';
    c.fillRect(0, y, 768, 1);
  }
  for (let i = 0; i < 45000; i++) {
    c.fillStyle = r() < 0.5 ? '#12060a42' : '#f3be841f';
    c.fillRect(r() * 768, r() * 1024, 1, 1 + r() * 4);
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
export class Mantle {
  private geo = new T.PlaneGeometry(1, 1, 40, 36);
  mesh = new T.Mesh(this.geo, new T.MeshStandardMaterial({ map: wool(), side: T.DoubleSide, roughness: 0.92 }));
  private collar = new T.Group();
  private trail = 0;
  private swing = 0;
  constructor() {
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.add(this.collar);
    // Rolled wool yoke pinned over the top edge of the mantle.
    const profile = [
      [0.069, 0.112],
      [0.078, 0.142],
      [0.095, 0.15],
      [0.112, 0.136],
      [0.127, 0.112],
      [0.155, 0.109],
      [0.163, 0.098],
      [0.188, 0.091],
      [0.21, 0.077],
      [0.216, 0.06],
      [0.21, 0.049],
      [0.181, 0.053],
      [0.069, 0.087],
      [0.069, 0.112],
    ];
    const geom = new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      72,
    );
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i),
        a = Math.atan2(z, x),
        r = Math.hypot(x, z);
      pos.setXYZ(i, x * 1.17, pos.getY(i) - Math.max(0, z) * 0.34 + 0.008 * Math.sin(a * 7 + r * 47), z * 0.91);
    }
    const uv = geom.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 0.22);
    geom.computeVertexNormals();
    const wool = new T.Mesh(
      geom,
      new T.MeshStandardMaterial({
        color: 0xb49999,
        map: this.mesh.material.map,
        side: T.DoubleSide,
        roughness: 0.93,
      }),
    );
    wool.castShadow = wool.receiveShadow = true;
    this.collar.add(wool);
    const brass = new T.MeshStandardMaterial({ color: 0xe6b866, metalness: 0.62, roughness: 0.34 });
    const clasp = new T.Mesh(new T.TorusGeometry(0.028, 0.005, 8, 32), brass);
    clasp.position.set(0.077, 0.033, 0.186);
    clasp.rotation.y = 0.28;
    this.collar.add(clasp);
    const pin = new T.Mesh(new T.CylinderGeometry(0.002, 0.003, 0.074, 8), brass);
    pin.rotation.z = -0.9;
    pin.position.z = 0.006;
    clasp.add(pin);
  }
  update(
    dt: number,
    time: number,
    left: T.Vector3,
    right: T.Vector3,
    speed: number,
    turn: number,
    wind: number,
    wet: number,
  ) {
    const a = this.geo.attributes.position;
    const shoulder = left.clone().lerp(right, 0.5),
      axis = left.clone().sub(right).normalize();

    this.collar.position.copy(shoulder);
    this.collar.rotation.set(0, -Math.atan2(axis.z, axis.x), Math.asin(axis.y), 'YXZ');
    this.trail = T.MathUtils.damp(this.trail, speed * 0.073, 5, dt);
    this.swing = T.MathUtils.damp(this.swing, T.MathUtils.clamp(turn * 0.041, -0.23, 0.23), 6, dt);
    this.mesh.material.color.setScalar(1 - 0.37 * wet);
    for (let j = 0; j <= 36; j++) {
      const t = j / 36,
        lag = t * t,
        flutter = Math.sin(time * 3.6 - t * 5) * (0.012 + 0.035 * wind + 0.058 * this.trail);
      for (let i = 0; i <= 40; i++) {
        const u = (i - 20) / 20,
          fold = Math.cos(16 * u + t * 0.8) * (0.018 + 0.013 * t) + 0.012 * Math.sin(29 * u - t);
        const x = shoulder.x * (1 - t) + u * (0.225 + 0.136 * t) + lag * (this.swing + flutter);
        const y =
          shoulder.y +
          0.086 -
          0.99 * t -
          0.057 * u * u +
          0.035 * lag * Math.sin(8 * u + time * 3) +
          lag * this.trail * 0.32;
        const z =
          shoulder.z * (1 - t) -
          0.165 -
          0.103 * Math.sin(t * 1.68) +
          fold +
          0.138 * u * u * Math.pow(1 - t, 8) -
          lag * (this.trail + flutter);
        const twist = Math.pow(1 - t, 3);
        const lateral = x - shoulder.x * (1 - t),
          depth = z - shoulder.z * (1 - t);
        a.setXYZ(
          j * 41 + i,
          x + twist * ((axis.x - 1) * lateral - axis.z * depth),
          y + twist * axis.y * lateral,
          z + twist * (axis.z * lateral + (axis.x - 1) * depth),
        );
      }
    }
    a.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}
