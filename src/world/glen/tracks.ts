import * as T from 'three';

// A rolling 48 m contact field. Rebuild from recent world-space impressions
// when the player moves, so old tracks never wrap to the opposite edge.
export function contactField() {
  const n = 256,
    span = 48,
    scale = n / span;
  const pixels = new Uint8Array(n * n);
  const map = new T.DataTexture(pixels, n, n, T.RedFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const origin = new T.Vector2();
  const marks: { x: number; z: number; r: number; strength: number }[] = [];
  let elapsed = 1;
  function begin(dt: number, p: T.Vector3, wet: number) {
    elapsed += dt;
    if (elapsed < 0.075) return false;
    origin.set(Math.floor(p.x) - span / 2, Math.floor(p.z) - span / 2);
    pixels.fill(0);
    let kept = 0;
    for (const mark of marks) {
      mark.strength -= elapsed / (6 + 8 * wet);
      if (mark.strength <= 0 || Math.abs(mark.x - p.x) > 26 || Math.abs(mark.z - p.z) > 26) continue;
      marks[kept++] = mark;
      draw(mark.x, mark.z, mark.r, mark.strength);
    }
    marks.length = kept;
    elapsed = 0;
    map.needsUpdate = true;
    return true;
  }
  function draw(x: number, z: number, r: number, strength: number) {
    const a = (x - origin.x) * scale - 0.5,
      b = (z - origin.y) * scale - 0.5,
      w = r * scale;
    for (let j = Math.max(0, Math.ceil(b - w)); j <= Math.min(n - 1, b + w); j++)
      for (let i = Math.max(0, Math.ceil(a - w)); i <= Math.min(n - 1, a + w); i++) {
        const value = 1 - ((a - i) ** 2 + (b - j) ** 2) / (w * w);
        pixels[j * n + i] = Math.max(pixels[j * n + i], value * strength * 255);
      }
  }
  function press(x: number, z: number, r: number, strength: number) {
    if (
      elapsed !== 0 ||
      Math.abs(x - origin.x - span / 2) > span / 2 - 1 ||
      Math.abs(z - origin.y - span / 2) > span / 2 - 1
    )
      return;
    marks.push({ x, z, r, strength });
    draw(x, z, r, strength);
  }
  return { begin, press, map, origin };
}
export const tracks = contactField();
export const trackUniforms = { tTracks: { value: tracks.map }, trackOrigin: { value: tracks.origin } };
export const trackGL = `
uniform sampler2D tTracks;
uniform vec2 trackOrigin;
float compression(vec2 world){
 vec2 local=(world-trackOrigin)/48.;
 if(any(lessThan(local,vec2(0.)))||any(greaterThan(local,vec2(1.))))return 0.;
 return textureLod(tTracks,local,0.).r;
}
`;
