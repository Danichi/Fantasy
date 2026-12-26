// Pure, continuous fields in world metres. Worker tiles and the collision
// heightfield sample identical coordinates even on opposite sides of a seam.
function hash(x: number, z: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function rockNoise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z);
  let u = x - a,
    v = z - b;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  return (
    (1 - v) * ((1 - u) * hash(a, b) + u * hash(a + 1, b)) + v * ((1 - u) * hash(a, b + 1) + u * hash(a + 1, b + 1))
  );
}

// Fold broad spurs and cut narrow branching gullies into uplift. Scale by
// local relief, fading to zero at the existing edge of each formation.
export function erodedRise(x: number, z: number, rise: number) {
  const amount = Math.min(1, Math.abs(rise) / 32);
  const warp = rockNoise(x / 91, z / 91) - 0.5;
  const a = x + 34 * warp,
    b = z - 21 * warp;
  const fold = rockNoise(a / 53, b / 72);
  const joint = rockNoise(a / 16, b / 19) - 0.5;
  const cut = Math.max(0, 1 - Math.abs(fold - 0.49 + 0.16 * joint) * 7);
  const amplitude = Math.min(12, Math.abs(rise) * 0.11) * amount;
  return rise + amplitude * (0.86 * warp + 0.69 * joint + 0.46 * (rockNoise(a / 7, b / 7) - 0.5) - 0.85 * cut * cut);
}

// Shared by terrain, scanned cliff faces and overhanging rock instances.
// x = tilted bedding, y = broken vertical joints, z = trapped moisture,
// w = silicate inclusions. Attenuate thin seams before the pixel footprint
// becomes larger than a joint.
export const strataGL = `
#ifdef GROUND_NOISE
#define fractureNoise latticeNoise
#else
float fractureNoise(vec2 coord){
  vec2 i=floor(coord),u=fract(coord);
  u=u*u*(3.-2.*u);
  vec4 h=fract((i.x+vec4(0.,1.,0.,1.))*.1031+(i.y+vec4(0.,0.,1.,1.))*.13787);
  h=fract(h*(h+33.33)*(h+11.91));
  return mix(mix(h.x,h.y,u.x),mix(h.z,h.w,u.x),u.y);
}
#endif
vec4 rockFabric(vec3 q,float distanceM){
  vec2 w=q.xz+q.y*vec2(.21,-.13);
  float tilt=dot(q.xz,vec2(.095,-.057));
  float bed=q.y+tilt+1.25*sin(.046*w.x+.032*w.y)+.16*sin(.39*w.x-.28*w.y);
  vec2 plane=vec2(.77*w.x+.64*w.y,bed);
  float grain=fractureNoise(plane*3.2);
  float fault=fractureNoise(plane*.65);
  float stonePatch=fractureNoise(w*.4+bed*.28);
  bed+=.37*(fault-.5)+.113*(grain-.5)+.61*(stonePatch-.5);
  float seam=abs(fract(bed*.365+.087*sin(bed*1.31+.13*w.x))-.5);
  float joint=abs(fract(.167*w.x+.103*w.y+.08*sin(bed*.95+w.y*.22))-.5);
  float fine=1.-smoothstep(38.,152.,distanceM);
  float vein=sin(bed*3.8+sin(w.y*.7))*.5+.5;
  float exposedVein=smoothstep(.32,.76,.63*stonePatch+.23*grain+.14*fault);
  return vec4((1.-smoothstep(.0,.02+.055*fault,seam))*fine*exposedVein,
    (1.-smoothstep(.0,.033,joint))*fine*smoothstep(.16,.6,vein),
    .39+.17*sin(.28*w.x+.16*w.y)+.18*cos(.17*w.x-.24*w.y+bed*.42)+.22*grain,
    .5+.31*sin(bed*1.31)+.19*vein*fine);
}
vec3 mineralColour(vec3 albedo,vec4 f,float moisture,float shelf){
  vec3 mineral=mix(vec3(.72,.78,.86),vec3(1.19,1.065,.88),f.w);
  float pocket=clamp(f.x+.73*f.y,0.,1.);
  float moss=smoothstep(.73,1.23,f.z+.3*pocket+.32*shelf+.26*moisture);
  return albedo*mix(mineral,vec3(.46,.66,.29),moss)*(1.-.32*pocket)*(1.-.23*moisture);
}
`;
