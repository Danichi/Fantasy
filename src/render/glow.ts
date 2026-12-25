import * as T from 'three';

// Light you can see in the air, for whoever builds a place: lamps and torches
// that hang a soft glow round themselves at night, shafts of sun that fall
// through a window or a broken roof, and surfaces polished or wet enough to
// mirror what stands on them. The screen pass draws them (render/air.ts,
// render/post.ts); on the lightest settings, which have none, they do nothing.
//
//   const off = addGlow({ at: lamp, colour: 0xffb060 });            // a lantern
//   const off = addSunShaft({ at: window, right, up, length: 7 });  // a sunbeam
//   material.userData.wet = 0.6;                                    // glossy paving
//
// Each call returns a function that takes the light away again.

export interface Glow {
  at: T.Vector3;
  /** default: lamp oil */
  colour?: T.ColorRepresentation;
  /** how strong, 1 = a street lamp */
  power?: number;
  /** metres the glow and its light on nearby walls carry (default 4.8) */
  reach?: number;
  /** only while it is dark out (default); false: always, as underground */
  night?: boolean;
}
export interface SunShaft {
  /** the middle of the opening the light comes through */
  at: T.Vector3;
  /** from the middle to its side, and to its top: half its width and height in metres */
  right: T.Vector3;
  up: T.Vector3;
  /** how far the beam reaches, metres */
  length: number;
  /** which way it travels; left out, it follows the real sun, and is out when the sun is not on that side */
  dir?: T.Vector3;
  colour?: T.ColorRepresentation;
  power?: number;
}
export const MAX_LAMPS = 12;
export const MAX_SHAFTS = 6;
const glows = new Set<Glow>(), shafts = new Set<SunShaft>();
export function addGlow(g: Glow) {
  glows.add(g);
  return () => void glows.delete(g);
}
export function addSunShaft(s: SunShaft) {
  shafts.add(s);
  return () => void shafts.delete(s);
}

const lampOil = new T.Color(3.9, 1.43, 0.35), ink = new T.Color(), daylight = new T.Color(1, 0.78, 0.48);
const box = new T.Matrix4(), way = new T.Vector3(), side = new T.Vector3();
/** What the shaders are given: the nearest few of each. */
export class NearLights {
  readonly uniforms = {
    /** place, and reach (0: none) */
    lamps: { value: Array.from({ length: MAX_LAMPS }, () => new T.Vector4()) },
    glow: { value: Array.from({ length: MAX_LAMPS }, () => new T.Color()) },
    lampCount: { value: 0 },
    /** world to the beam's own box: x and y -1..1 across it, z 0..1 along it */
    shaftBox: { value: Array.from({ length: MAX_SHAFTS }, () => new T.Matrix4()) },
    shaftPower: { value: new Float32Array(MAX_SHAFTS) },
    shaftCount: { value: 0 },
    /** the one colour all of it has in the air */
    airTint: { value: new T.Color(1, 0.4, 0.12) },
  };
  private near: { at: T.Vector3; glow?: Glow; d: number }[] = [];
  /** `lit`: 0 by day .. 1 at night. `sites`: a place's plain list of lamps. `sun`: toward the sun, and how bright it is. */
  update(eye: T.Vector3, lit: number, sites: T.Vector3[] | undefined, sun: T.Vector3, sunny: number) {
    const u = this.uniforms, near = this.near, tint = u.airTint.value.setRGB(0, 0, 0);
    let weight = 0, n = 0;
    near.length = 0;
    if (lit > 0.01) for (const at of sites ?? []) {
      const d = at.distanceToSquared(eye);
      if (d < 4900) near.push({ at, d });
    }
    for (const glow of glows) {
      const d = glow.at.distanceToSquared(eye);
      if (d < 4900 && (lit > 0.01 || glow.night === false)) near.push({ at: glow.at, glow, d });
    }
    near.sort((a, b) => a.d - b.d);
    for (; n < MAX_LAMPS && n < near.length; n++) {
      const { at, glow: g, d } = near[n], on = g?.night === false ? 1 : lit;
      u.lamps.value[n].set(at.x, at.y, at.z, g?.reach ?? 4.8);
      const c = u.glow.value[n];
      if (g?.colour !== undefined) c.copy(ink.set(g.colour)).multiplyScalar(3.9 / Math.max(0.05, ink.r, ink.g, ink.b));
      else c.copy(lampOil);
      // (the last one in line fades in as you come nearer, instead of appearing)
      c.multiplyScalar(on * (g?.power ?? 1) * (1 - T.MathUtils.smoothstep(Math.sqrt(d), 48, 70)));
      const w = Math.max(c.r, c.g, c.b) / (1 + d * 0.02);
      tint.add(ink.copy(c).multiplyScalar(w / Math.max(1e-4, c.r, c.g, c.b)));
      weight += w;
    }
    u.lampCount.value = n;
    let k = 0;
    for (const s of shafts) {
      if (k >= MAX_SHAFTS) break;
      if (s.at.distanceToSquared(eye) > 3600) continue;
      way.copy(s.dir ?? sun);
      if (!s.dir) way.negate();
      side.crossVectors(s.right, s.up).normalize();
      const into = Math.abs(way.dot(side)), power = (s.power ?? 1) * (s.dir ? 1 : sunny) * T.MathUtils.smoothstep(into, 0.05, 0.3);
      if (power < 0.01) continue;
      const e = box.elements;
      [e[0], e[1], e[2]] = [s.right.x, s.right.y, s.right.z];
      [e[4], e[5], e[6]] = [s.up.x, s.up.y, s.up.z];
      [e[8], e[9], e[10]] = [way.x * s.length, way.y * s.length, way.z * s.length];
      [e[12], e[13], e[14]] = [s.at.x, s.at.y, s.at.z];
      u.shaftBox.value[k].copy(box).invert();
      u.shaftPower.value[k++] = power;
      const c = s.colour === undefined ? ink.copy(daylight) : ink.set(s.colour);
      tint.add(c.multiplyScalar(power * 3));
      weight += power * 3;
    }
    u.shaftCount.value = k;
    if (weight > 0) tint.multiplyScalar(1 / weight);
  }
}
/** GLSL: how much light of lamps and shafts lies in the air along a ray, as far as `dist`. */
export const nearLightsGL = /* glsl */ `
uniform vec4 lamps[${MAX_LAMPS}];
uniform vec3 glow[${MAX_LAMPS}];
uniform int lampCount,shaftCount;
uniform mat4 shaftBox[${MAX_SHAFTS}];
uniform float shaftPower[${MAX_SHAFTS}];
float lampAir(vec3 ray,float dist,vec3 eye,float humidity){
 float sum=0.;
 for(int i=0;i<${MAX_LAMPS};i++){
   if(i>=lampCount)break;
   vec3 delta=lamps[i].xyz-eye;
   float t=dot(delta,ray);
   if(t<0.||t>dist+.08)continue;
   float r=length(delta-ray*t);
   float falloff=max(0.,1.-r/lamps[i].w);
   sum+=max(glow[i].r,max(glow[i].g,glow[i].b))*falloff*falloff*(.0045+.026*humidity)/(.34+r*r);
 }
 for(int i=0;i<${MAX_SHAFTS};i++){
   if(i>=shaftCount)break;
   vec3 o=(shaftBox[i]*vec4(eye,1.)).xyz,d=mat3(shaftBox[i])*ray;
   vec3 inv=1./(abs(d)+1e-6)*sign(d+1e-9);
   vec3 a=(vec3(-1.,-1.,0.)-o)*inv,b=(vec3(1.)-o)*inv;
   vec3 lo=min(a,b),hi=max(a,b);
   float t0=max(0.,max(lo.x,max(lo.y,lo.z))),t1=min(dist,min(hi.x,min(hi.y,hi.z)));
   if(t1<=t0)continue;
   vec3 m=o+d*(t0+t1)*.5;
   vec2 e=m.xy*m.xy;
   sum+=shaftPower[i]*(t1-t0)*.055*(1.-e.x*e.x)*(1.-e.y*e.y)*(1.-.72*m.z);
 }
 return sum;
}
`;
