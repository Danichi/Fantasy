import { Tracer } from './trace';

// The light in a room, worked out once when you walk in (in a worker, about a
// second) and then only added up again as the sun moves (some tens of
// milliseconds). What is solved:
//   - texels: small squares on every big flat surface, kept as a lightmap
//   - probes: a coarse grid through the air, for everything too small or too
//     round for a lightmap, and for people
// Each looks round itself once, along a few dozen rays, and remembers what it
// saw. Bounced light is then only a matter of reading those lists: every texel
// sums what the texels it can see give off, four times over.
// Units are irradiance, as three.js counts it: a surface gives off albedo * E / PI.

export interface Panel {
  /** corner, the two edges (unit) and the way it faces */
  o: [number, number, number]; u: [number, number, number]; v: [number, number, number]; n: [number, number, number];
  w: number; h: number;
  /** texels across and up, and where they lie in the lightmap */
  nu: number; nv: number; x: number; y: number;
  albedo: [number, number, number];
}
/** A window, door or skylight: a rectangle that looks at the sky. `n` points into the room. */
export interface Portal {
  c: [number, number, number]; u: [number, number, number]; v: [number, number, number]; n: [number, number, number];
  hw: number; hh: number;
  /** how much light gets past its bars and dirt */
  clear: number;
}
export interface Lamp { p: [number, number, number]; color: [number, number, number]; size: number }
export interface RoomPlan {
  key: string;
  boxes: Float32Array;
  /** for each box, the panel on each of its six faces (-1: none) */
  faces: Int32Array;
  /** for each box, its colour */
  albedo: Float32Array;
  panels: Panel[];
  portals: Portal[];
  lamps: Lamp[];
  /** lightmap size */
  mw: number; mh: number;
  /** probe grid: first probe, spacing, counts */
  lo: [number, number, number]; gap: [number, number, number]; count: [number, number, number];
  rays: number;
}
export interface Sky {
  /** light of the sky seen through a window, and of the ground and houses across the street (radiance) */
  sky: [number, number, number]; ground: [number, number, number];
  /** where the sun is (toward it), and its light */
  sun: [number, number, number]; sunColor: [number, number, number];
  /** put the sun's own light in the lightmap too (when there are no shadows to draw it with) */
  direct: boolean;
  /** how brightly the lamps burn against the lightmap's lamp layer, for the probes */
  lamps: number;
}
export interface RoomLight { day: Uint16Array; lamp: Uint16Array | null; probes: Uint16Array; air: Float32Array }

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** A half float, for textures. */
export function half(v: number) {
  f32[0] = v < 0 ? Math.max(v, -65000) : Math.min(v, 65000);
  const x = u32[0], s = (x >> 16) & 0x8000, e = ((x >> 23) & 255) - 112;
  if (e <= 0) return s;
  return s | (e << 10) | ((x >> 13) & 1023);
}
const fract = (v: number) => v - Math.floor(v);

export class Solver {
  private tracer: Tracer;
  /** texels, then probes */
  private n = 0;
  private np = 0;
  private pos: Float32Array;
  private nor: Float32Array;
  private alb: Float32Array;
  private ok: Uint8Array;
  private panelOf: Uint16Array;
  /** what each ray met: a texel, a probe (for small things), or -1 */
  private seen: Int32Array;
  private rays: number;
  private skyE: Float32Array;
  private groundE: Float32Array;
  private lampE: Float32Array;
  /** probes: the same, in four numbers for each colour */
  private skyP: Float32Array;
  private groundP: Float32Array;
  private lampP: Float32Array;
  private dirs: Float32Array;
  private lampAir: Float32Array | null = null;
  private start: Int32Array;

  constructor(readonly plan: RoomPlan) {
    const { panels, count, rays } = plan;
    this.tracer = new Tracer(plan.boxes);
    this.start = new Int32Array(panels.length);
    for (let i = 0; i < panels.length; i++) { this.start[i] = this.n; this.n += panels[i].nu * panels[i].nv; }
    this.np = count[0] * count[1] * count[2];
    this.rays = rays;
    const all = this.n + this.np;
    this.pos = new Float32Array(all * 3);
    this.nor = new Float32Array(this.n * 3);
    this.alb = new Float32Array(this.n * 3);
    this.ok = new Uint8Array(all).fill(1);
    this.panelOf = new Uint16Array(this.n);
    this.seen = new Int32Array(all * rays).fill(-1);
    this.skyE = new Float32Array(this.n);
    this.groundE = new Float32Array(this.n);
    this.lampE = new Float32Array(this.n * 3);
    this.skyP = new Float32Array(this.np * 4);
    this.groundP = new Float32Array(this.np * 4);
    this.lampP = new Float32Array(this.np * 12);
    // The probes' rays: even over the whole sphere (a Fibonacci spiral).
    this.dirs = new Float32Array(rays * 3);
    for (let i = 0; i < rays; i++) {
      const y = 1 - (2 * i + 1) / rays, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      this.dirs.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    }
    this.place();
    this.look();
  }

  private place() {
    const { panels, lo, gap, count } = this.plan, T = this.tracer, P = this.pos;
    let t = 0;
    panels.forEach((p, pi) => {
      for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++, t++) {
        const a = ((i + 0.5) / p.nu) * p.w, b = ((j + 0.5) / p.nv) * p.h;
        for (let k = 0; k < 3; k++) {
          P[t * 3 + k] = p.o[k] + p.u[k] * a + p.v[k] * b + p.n[k] * 0.015;
          this.nor[t * 3 + k] = p.n[k];
          this.alb[t * 3 + k] = p.albedo[k];
        }
        this.panelOf[t] = pi;
        this.ok[t] = T.inside(P[t * 3], P[t * 3 + 1], P[t * 3 + 2]) ? 0 : 1;
      }
    });
    for (let z = 0; z < count[2]; z++) for (let y = 0; y < count[1]; y++) for (let x = 0; x < count[0]; x++, t++) {
      P[t * 3] = lo[0] + x * gap[0];
      P[t * 3 + 1] = lo[1] + y * gap[1];
      P[t * 3 + 2] = lo[2] + z * gap[2];
      this.ok[t] = T.inside(P[t * 3], P[t * 3 + 1], P[t * 3 + 2]) ? 0 : 1;
    }
  }

  /** Which texel (or probe) a hit belongs to. */
  private owner(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const T = this.tracer, p = this.plan.faces[T.hit * 6 + T.face];
    const x = ox + dx * T.dist, y = oy + dy * T.dist, z = oz + dz * T.dist;
    if (p >= 0) {
      const q = this.plan.panels[p], ex = x - q.o[0], ey = y - q.o[1], ez = z - q.o[2];
      const a = Math.min(q.nu - 1, Math.max(0, Math.floor(((ex * q.u[0] + ey * q.u[1] + ez * q.u[2]) / q.w) * q.nu)));
      const b = Math.min(q.nv - 1, Math.max(0, Math.floor(((ex * q.v[0] + ey * q.v[1] + ez * q.v[2]) / q.h) * q.nv)));
      const t = this.start[p] + b * q.nu + a;
      if (this.ok[t]) return t;
    }
    // Something small: what falls on it is what the air there has.
    return this.probeAt(x - dx * 0.12, y - dy * 0.12, z - dz * 0.12);
  }
  private probeAt(x: number, y: number, z: number) {
    const { lo, gap, count } = this.plan;
    const c = (v: number, k: number) => Math.min(count[k] - 1, Math.max(0, Math.round((v - lo[k]) / gap[k])));
    return this.n + c(x, 0) + count[0] * (c(y, 1) + count[1] * c(z, 2));
  }

  /** Every texel and probe looks about: along its rays, at each window, at each lamp. */
  private look() {
    const { lamps } = this.plan, T = this.tracer, P = this.pos, N = this.nor, R = this.rays;
    for (let t = 0; t < this.n; t++) {
      if (!this.ok[t]) continue;
      const px = P[t * 3], py = P[t * 3 + 1], pz = P[t * 3 + 2], nx = N[t * 3], ny = N[t * 3 + 1], nz = N[t * 3 + 2];
      // Neighbours look along different rays (a 4 x 4 pattern): the blur afterwards makes them one.
      const pan = this.plan.panels[this.panelOf[t]], q = t - this.start[this.panelOf[t]], cell = ((q % pan.nu) % 4) + 4 * (Math.floor(q / pan.nu) % 4);
      const j0 = fract(cell * 0.7548777 + 0.31), j1 = fract(cell * 0.5698403 + 0.17);
      const ax = Math.abs(nx) > 0.6 ? 0 : 1, sx = ax ? 1 : 0, sy = ax ? 0 : 1;
      let tx = -nz * sy, ty = nz * sx, tz = nx * sy - ny * sx;
      const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
      const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx;
      for (let i = 0; i < R; i++) {
        const a = (i + j0) / R, f = 6.2831853 * fract(i * 0.61803399 + j1), r = Math.sqrt(a), up = Math.sqrt(1 - a), c = Math.cos(f) * r, s = Math.sin(f) * r;
        const dx = tx * c + bx * s + nx * up, dy = ty * c + by * s + ny * up, dz = tz * c + bz * s + nz * up;
        if (T.nearest(px, py, pz, dx, dy, dz)) this.seen[t * R + i] = this.owner(px, py, pz, dx, dy, dz);
      }
      this.windows(px, py, pz, nx, ny, nz, cell, (sky, ground) => { this.skyE[t] += sky; this.groundE[t] += ground; });
      for (const l of lamps) for (let k = 0; k < 4; k++) {
        const o = l.size, qx = l.p[0] + (fract(cell * 0.618 + k * 0.7549) - 0.5) * o, qy = l.p[1] + (fract(cell * 0.324 + k * 0.5698) - 0.5) * o, qz = l.p[2] + (fract(cell * 0.7548 + k * 0.4301) - 0.5) * o;
        let dx = qx - px, dy = qy - py, dz = qz - pz;
        const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
        dx /= d; dy /= d; dz /= d;
        const c = dx * nx + dy * ny + dz * nz;
        if (c <= 0 || T.blocked(px, py, pz, dx, dy, dz, d - o)) continue;
        const e = (0.25 * c) / (d2 + 0.12);
        for (let m = 0; m < 3; m++) this.lampE[t * 3 + m] += l.color[m] * e;
      }
    }
    const S4 = 1 / (4 * Math.PI);
    for (let i = 0; i < this.np; i++) {
      const t = this.n + i;
      if (!this.ok[t]) continue;
      const px = P[t * 3], py = P[t * 3 + 1], pz = P[t * 3 + 2];
      let lost = 0;
      for (let r = 0; r < R; r++) {
        const dx = this.dirs[r * 3], dy = this.dirs[r * 3 + 1], dz = this.dirs[r * 3 + 2];
        if (T.nearest(px, py, pz, dx, dy, dz)) this.seen[t * R + r] = this.owner(px, py, pz, dx, dy, dz); else lost++;
      }
      // Up over the roof, where there is nothing: take the light of the ones inside.
      if (lost > R * 0.4) { this.ok[t] = 0; continue; }
      this.windows(px, py, pz, 0, 0, 0, i % 16, (sky, ground, dx, dy, dz) => {
        const a = this.skyP, b = this.groundP, s = sky * S4, g = ground * S4;
        a[i * 4] += s; a[i * 4 + 1] += s * dx; a[i * 4 + 2] += s * dy; a[i * 4 + 3] += s * dz;
        b[i * 4] += g; b[i * 4 + 1] += g * dx; b[i * 4 + 2] += g * dy; b[i * 4 + 3] += g * dz;
      });
      for (const l of lamps) {
        let dx = l.p[0] - px, dy = l.p[1] - py, dz = l.p[2] - pz;
        const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1e-3;
        dx /= d; dy /= d; dz /= d;
        if (T.blocked(px, py, pz, dx, dy, dz, d - l.size)) continue;
        for (let m = 0; m < 3; m++) {
          const e = (l.color[m] / (d2 + 0.35)) * S4, o = i * 12 + m * 4;
          this.lampP[o] += e; this.lampP[o + 1] += e * dx; this.lampP[o + 2] += e * dy; this.lampP[o + 3] += e * dz;
        }
      }
    }
  }
  /** Light from every window at a point: how much of the sky, and how much of the street, shines on it. */
  private windows(px: number, py: number, pz: number, nx: number, ny: number, nz: number, cell: number, add: (sky: number, ground: number, dx: number, dy: number, dz: number) => void) {
    const T = this.tracer, probe = nx === 0 && ny === 0 && nz === 0;
    for (const w of this.plan.portals) {
      const ex = px - w.c[0], ey = py - w.c[1], ez = pz - w.c[2], out = ex * w.n[0] + ey * w.n[1] + ez * w.n[2];
      if (out < 0.02) continue;
      const area = 4 * w.hw * w.hh, far = Math.hypot(ex, ey, ez);
      const k = far < Math.max(w.hw, w.hh) * 3 ? 3 : 2, share = (area / (k * k)) * w.clear;
      for (let i = 0; i < k * k; i++) {
        const a = (((i % k) + fract(cell * 0.7548777 + i * 0.382)) / k) * 2 - 1, b = ((Math.floor(i / k) + fract(cell * 0.5698403 + i * 0.618)) / k) * 2 - 1;
        let dx = w.c[0] + w.u[0] * a * w.hw + w.v[0] * b * w.hh - px, dy = w.c[1] + w.u[1] * a * w.hw + w.v[1] * b * w.hh - py, dz = w.c[2] + w.u[2] * a * w.hw + w.v[2] * b * w.hh - pz;
        const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2);
        dx /= d; dy /= d; dz /= d;
        const c = probe ? 1 : dx * nx + dy * ny + dz * nz, cw = -(dx * w.n[0] + dy * w.n[1] + dz * w.n[2]);
        if (c <= 0 || cw <= 0 || T.blocked(px, py, pz, dx, dy, dz, d - 0.03)) continue;
        const e = (c * cw * share) / (d2 + share * 0.3), up = Math.min(1, Math.max(0, dy * 4 + 0.5));
        add(e * up, e * (1 - up), dx, dy, dz);
      }
    }
  }

  /** How much sun falls on each texel (its own light only). */
  private sunlit(sun: [number, number, number]) {
    const E = new Float32Array(this.n), T = this.tracer, P = this.pos;
    let t = 0;
    for (const p of this.plan.panels) {
      const c = p.n[0] * sun[0] + p.n[1] * sun[1] + p.n[2] * sun[2], du = p.w / p.nu / 4, dv = p.h / p.nv / 4;
      for (let i = p.nu * p.nv; i--; t++) {
        if (c <= 0.01 || !this.ok[t]) continue;
        let lit = 0;
        for (let k = 0; k < 4; k++) {
          const a = (k & 1 ? 1 : -1) * du, b = (k & 2 ? 1 : -1) * dv;
          if (!T.blocked(P[t * 3] + p.u[0] * a + p.v[0] * b, P[t * 3 + 1] + p.u[1] * a + p.v[1] * b, P[t * 3 + 2] + p.u[2] * a + p.v[2] * b, sun[0], sun[1], sun[2], 1e9)) lit++;
        }
        E[t] = (lit / 4) * c;
      }
    }
    return E;
  }

  /** Bounce first light (irradiance on the texels) round the room; returns what the texels and probes get back. */
  private bounce(first: Float32Array, turns: number) {
    const { n, np, rays: R, seen, alb, ok } = this;
    const give = new Float32Array((n + np) * 3), got = new Float32Array(n * 3), air = new Float32Array(np * 12);
    for (let turn = 0; turn <= turns; turn++) {
      for (let t = 0; t < n; t++) for (let m = 0; m < 3; m++) give[t * 3 + m] = (alb[t * 3 + m] * (first[t * 3 + m] + got[t * 3 + m])) / Math.PI;
      // Small things give back a little of what is in the air round them.
      if (turn) for (let i = 0; i < np; i++) for (let m = 0; m < 3; m++) give[(n + i) * 3 + m] = air[i * 12 + m * 4] * 0.35;
      if (turn < turns) for (let t = 0; t < n; t++) {
        if (!ok[t]) continue;
        let a = 0, b = 0, c = 0;
        for (let i = t * R, e = i + R; i < e; i++) {
          const s = seen[i] * 3;
          if (s >= 0) { a += give[s]; b += give[s + 1]; c += give[s + 2]; }
        }
        const k = Math.PI / R;
        got[t * 3] = a * k; got[t * 3 + 1] = b * k; got[t * 3 + 2] = c * k;
      }
      if (turn === 0 || turn === turns) {
        air.fill(0);
        for (let i = 0; i < np; i++) {
          if (!ok[n + i]) continue;
          for (let r = 0; r < R; r++) {
            const s = seen[(n + i) * R + r] * 3;
            if (s < 0) continue;
            const dx = this.dirs[r * 3], dy = this.dirs[r * 3 + 1], dz = this.dirs[r * 3 + 2];
            for (let m = 0; m < 3; m++) {
              const g = give[s + m] / R, o = i * 12 + m * 4;
              air[o] += g; air[o + 1] += g * dx; air[o + 2] += g * dy; air[o + 3] += g * dz;
            }
          }
        }
      }
    }
    return { got, air };
  }

  /** Smooth over the pattern the rays were dealt in, within each panel. */
  private smooth(E: Float32Array) {
    const out = new Float32Array(E.length);
    this.plan.panels.forEach((p, pi) => {
      const s = this.start[pi];
      for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) {
        let w = 0, a = 0, b = 0, c = 0;
        // (a 4 x 4 tent: every texel's four neighbours each way, whatever the phase)
        for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
          const u = i + x, v = j + y;
          if (u < 0 || v < 0 || u >= p.nu || v >= p.nv) continue;
          const t = s + v * p.nu + u;
          if (!this.ok[t]) continue;
          const k = (Math.abs(x) === 2 ? 0.5 : 1) * (Math.abs(y) === 2 ? 0.5 : 1);
          w += k; a += E[t * 3] * k; b += E[t * 3 + 1] * k; c += E[t * 3 + 2] * k;
        }
        if (!w) continue;
        const t = (s + j * p.nu + i) * 3;
        out[t] = a / w; out[t + 1] = b / w; out[t + 2] = c / w;
      }
    });
    return out;
  }

  /** Lay texels out as the lightmap (texels hidden under something take their neighbours' light). */
  private map(E: Float32Array) {
    const { mw, mh } = this.plan, img = new Uint16Array(mw * mh * 4), one = half(1);
    this.plan.panels.forEach((p, pi) => {
      const s = this.start[pi], { nu, nv } = p, own = E.slice(s * 3, (s + nu * nv) * 3), ok = this.ok.slice(s, s + nu * nv);
      for (let pass = 0; pass < 6; pass++) {
        const was = ok.slice();
        let left = 0;
        for (let t = 0; t < nu * nv; t++) {
          if (was[t]) continue;
          let w = 0, a = 0, b = 0, c = 0;
          const i = t % nu, j = (t - i) / nu;
          for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const u = i + x, v = j + y, q = v * nu + u;
            if (u < 0 || v < 0 || u >= nu || v >= nv || !was[q]) continue;
            w++; a += own[q * 3]; b += own[q * 3 + 1]; c += own[q * 3 + 2];
          }
          if (!w) { left++; continue; }
          own[t * 3] = a / w; own[t * 3 + 1] = b / w; own[t * 3 + 2] = c / w;
          ok[t] = 1;
        }
        if (!left) break;
      }
      for (let j = -1; j <= nv; j++) for (let i = -1; i <= nu; i++) {
        const t = (Math.min(nv - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))) * 3, o = ((p.y + 1 + j) * mw + p.x + 1 + i) * 4;
        img[o] = half(own[t]); img[o + 1] = half(own[t + 1]); img[o + 2] = half(own[t + 2]); img[o + 3] = one;
      }
    });
    return img;
  }

  /** The light for this hour. The lamps' own map comes once, the first time. */
  light(s: Sky, lampsToo = false): RoomLight {
    const { n, np } = this, first = new Float32Array(n * 3), sunE = this.sunlit(s.sun);
    for (let t = 0; t < n; t++) for (let m = 0; m < 3; m++) first[t * 3 + m] = this.skyE[t] * s.sky[m] + this.groundE[t] * s.ground[m];
    const calm = this.smooth(first);
    for (let t = 0; t < n; t++) for (let m = 0; m < 3; m++) first[t * 3 + m] += sunE[t] * s.sunColor[m];
    const { got, air } = this.bounce(first, 4), back = this.smooth(got);
    for (let i = 0; i < back.length; i++) back[i] += calm[i];
    if (s.direct) for (let t = 0; t < n; t++) for (let m = 0; m < 3; m++) back[t * 3 + m] += sunE[t] * s.sunColor[m];
    for (let i = 0; i < np; i++) for (let m = 0; m < 3; m++) for (let k = 0; k < 4; k++) air[i * 12 + m * 4 + k] += this.skyP[i * 4 + k] * s.sky[m] + this.groundP[i * 4 + k] * s.ground[m];
    let lamp: Uint16Array | null = null;
    if (!this.lampAir || lampsToo) {
      const l = this.bounce(this.lampE, 3), b = this.smooth(l.got), own = this.smooth(this.lampE);
      for (let i = 0; i < b.length; i++) b[i] += own[i];
      for (let i = 0; i < l.air.length; i++) l.air[i] += this.lampP[i];
      // Eyes get used to a room: bring its lamps most of the way to the same level everywhere.
      let sum = 0, many = 0;
      for (let t = 0; t < n; t++) if (this.ok[t]) { sum += 0.3 * b[t * 3] + 0.55 * b[t * 3 + 1] + 0.15 * b[t * 3 + 2]; many++; }
      const gain = sum ? Math.min(6, Math.max(0.6, Math.pow((0.9 * many) / sum, 0.75))) : 1;
      for (let i = 0; i < b.length; i++) b[i] *= gain;
      for (let i = 0; i < l.air.length; i++) l.air[i] *= gain;
      this.lampAir = l.air;
      lamp = this.map(b);
    }
    for (let i = 0; i < air.length; i++) air[i] += this.lampAir[i] * s.lamps;
    this.fill(air);
    return { day: this.map(back), lamp, probes: this.volume(air), air };
  }
  /** Probes inside a cupboard or a wall take the light of the ones beside them. */
  private fill(air: Float32Array) {
    const [cx, cy, cz] = this.plan.count, ok = this.ok.slice(this.n);
    for (let pass = 0; pass < 4; pass++) {
      const was = ok.slice();
      for (let z = 0; z < cz; z++) for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) {
        const t = x + cx * (y + cy * z);
        if (was[t]) continue;
        let w = 0;
        const sum = new Float32Array(12);
        for (const [a, b, c] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) {
          const u = x + a, v = y + b, q = z + c;
          if (u < 0 || v < 0 || q < 0 || u >= cx || v >= cy || q >= cz) continue;
          const o = u + cx * (v + cy * q);
          if (!was[o]) continue;
          w++;
          for (let k = 0; k < 12; k++) sum[k] += air[o * 12 + k];
        }
        if (!w) continue;
        for (let k = 0; k < 12; k++) air[t * 12 + k] = sum[k] / w;
        ok[t] = 1;
      }
    }
  }
  /** One 3D picture: red's four numbers, then green's, then blue's, stacked in depth. */
  private volume(air: Float32Array) {
    const out = new Uint16Array(this.np * 12);
    for (let m = 0; m < 3; m++) for (let i = 0; i < this.np; i++) {
      const o = (m * this.np + i) * 4, a = i * 12 + m * 4;
      out[o] = half(air[a] * Math.PI);
      for (let k = 1; k < 4; k++) out[o + k] = half(air[a + k] * 2 * Math.PI);
    }
    return out;
  }
}
