import * as T from 'three';
import { apronGL, fieldMap, fieldNight, fieldTime } from './glen/fields';

// One repeating sampler with an independent mip chain per layer. Start with
// fallback colours, so missing or slow images never remove the ground.
const layers = [
  ['paving', 155, 143, 123],
  ['road', 145, 117, 86],
  ['grass', 96, 118, 58],
  ['rock', 136, 128, 117],
] as const;
const forget = (t: T.Texture) => void ((t as T.DataArrayTexture).image.data = null as never);
export function groundLayers(aniso: number) {
  function texture(data: Uint8Array, size: number) {
    const t = new T.DataArrayTexture(data, size, size, layers.length);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = aniso;
    t.generateMipmaps = true;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  const uniform = { value: texture(new Uint8Array(layers.flatMap(([, r, g, b]) => [r, g, b, 255])), 1) };
  const size = 1536,
    loader = new T.ImageLoader();
  let disposed = false;
  const ready = Promise.all(
    layers.map(([name]) => loader.loadAsync('/assets/elder-glen/' + name + '.webp').catch(() => null)),
  ).then((images) => {
    if (disposed) return;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.translate(0, size);
    ctx.scale(1, -1);
    const data = new Uint8Array(size * size * 4 * layers.length);
    images.forEach((img, i) => {
      if (img) ctx.drawImage(img, 0, 0, size, size);
      else {
        const [, r, g, b] = layers[i];
        ctx.fillStyle = 'rgb(' + [r, g, b].join(',') + ')';
        ctx.fillRect(0, 0, size, size);
      }
      data.set(ctx.getImageData(0, 0, size, size).data, i * size * size * 4);
    });
    uniform.value.dispose();
    uniform.value = texture(data, size);
    // (38 MB, and nobody reads it again once the graphics card has it)
    uniform.value.onUpdate = forget;
  });
  return {
    uniform,
    ready,
    dispose() {
      if (!disposed) uniform.value.dispose();
      disposed = true;
    },
  };
}
export const groundGL = `
uniform highp sampler2DArray tSurfaces;
vec3 pavingAt(vec2 p,vec2 dx,vec2 dy){return textureGrad(tSurfaces,vec3(p,0.),dx,dy).rgb;}
vec3 earthAt(vec2 p,vec2 dx,vec2 dy){return textureGrad(tSurfaces,vec3(p,1.),dx,dy).rgb;}
vec3 turfAt(vec2 p,vec2 dx,vec2 dy){return textureGrad(tSurfaces,vec3(p,2.),dx,dy).rgb;}
vec3 rockAt(vec2 p,vec2 dx,vec2 dy){return textureGrad(tSurfaces,vec3(p,3.),dx,dy).rgb;}`;

// Keep tile geometry, coverage and field colours even if a driver rejects the full shader.
export function simpleGround(coverage: T.Texture | null, rect: T.Vector4, tileSize: number) {
  return new T.ShaderMaterial({
    uniforms: {
      tCountry: fieldMap,
      night: fieldNight,
      clock: fieldTime,
      coverage: { value: coverage },
      rect: { value: rect },
      tileSize: { value: tileSize },
    },
    defines: coverage ? { FAR_TILE: 1 } : {},
    vertexShader: `varying vec3 world,slope;
 void main(){
 world=(modelMatrix*vec4(position,1.)).xyz;
 slope=normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
    fragmentShader:
      apronGL +
      `
 varying vec3 world,slope;
 uniform sampler2D coverage;
 uniform vec4 rect;
 uniform float night,clock,tileSize;
 void main(){
 if(apron(world.xz)<0.)discard;
 #ifdef FAR_TILE
 vec2 tile=floor(world.xz/tileSize)-rect.xy;
 if(all(greaterThanEqual(tile,vec2(0.)))&&all(lessThan(tile,rect.zw))&&texture2D(coverage,(tile+.5)/rect.zw).r>.5)discard;
 #endif
 vec3 n=normalize(slope);
 vec3 c=pasture(world,night,clock);
 float rock=1.-smoothstep(.51,.83,n.y);
 c=mix(c,vec3(.44,.414,.367)*(.68+.55*pastureNoise(world.xy*.61))*(1.-.63*night),rock);
 c*=.73+.38*max(0.,dot(n,normalize(vec3(.41,1.,.24))));
 gl_FragColor=sRGBTransferEOTF(vec4(c,1.));
 #include <colorspace_fragment>
 }`,
  });
}
