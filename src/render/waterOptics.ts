import * as T from 'three';

// Opt in by material so streamed meshes and static batches work identically.
// Standalone renders, the reflection camera and low quality retain the original shaders.
const surfaces = new WeakSet<T.Material>();
export function waterMaterial<M extends T.Material>(m: M): M {
  surfaces.add(m);
  return m;
}

// Spray, smoke and streaks of wind in front of the water: the composite takes
// the water's own picture there, so they're drawn into that picture as well.
const veils = new WeakSet<T.Material>();
export function overWater<M extends T.Material>(m: M): M {
  veils.add(m);
  return m;
}

const layer = 27, veilLayer = 28;
export class WaterOptics {
  readonly image = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthTexture: new T.DepthTexture(1, 1) });
  readonly uniforms = {
    waterColor: { value: this.image.texture },
    waterDepthMap: { value: this.image.depthTexture },
    waterLevel: { value: -1e5 },
    sunVisibility: { value: null as T.Texture | null },
    lightSpace: { value: new T.Matrix4() },
    waterLight: { value: 1 },
    waterRain: { value: 0 },
  };

  /** every piece of water in the scene, whatever veils it, its lights, and the top-level groups they are in */
  private wet: T.Mesh[] = [];
  private over: T.Object3D[] = [];
  private lights: T.Light[] = [];
  private roots = new Set<T.Object3D>();
  private surveyed: T.Object3D | null = null;
  private kids = -1;
  private due = 0;
  private empty = false;
  private eye = new T.Frustum();
  private toEye = new T.Matrix4();
  private ball = new T.Sphere();

  // Looking through the whole scene costs more than drawing the water: do it now and then.
  private survey(scene: T.Scene) {
    if (scene === this.surveyed && scene.children.length === this.kids && this.due-- > 0) return;
    this.surveyed = scene;
    this.kids = scene.children.length;
    this.due = 24;
    this.wet.length = this.over.length = this.lights.length = 0;
    this.roots.clear();
    for (const root of scene.children)
      root.traverse((o) => {
        if ((o as T.Light).isLight) this.lights.push(o as T.Light);
        else {
          const m = (o as T.Mesh).material as T.Material | undefined;
          if (!m) return;
          if ((o as T.Mesh).isMesh && surfaces.has(m)) this.wet.push(o as T.Mesh);
          else if (veils.has(m)) this.over.push(o);
          else return;
        }
        this.roots.add(root);
      });
  }
  private shown(o: T.Object3D, camera: T.Camera) {
    if (!camera.layers.test(o.layers)) return false;
    for (let p: T.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
    const m = o as T.InstancedMesh;
    if (!m.frustumCulled || !m.geometry) return true;
    if (m.boundingSphere === undefined && m.geometry.boundingSphere === null) m.geometry.computeBoundingSphere();
    const b = m.boundingSphere ?? m.geometry.boundingSphere;
    return !b || this.eye.intersectsSphere(this.ball.copy(b).applyMatrix4(o.matrixWorld));
  }
  /** Start the water's picture from the depth of what has been drawn: water behind a house is then never shaded. */
  private depthFrom(r: T.WebGLRenderer, world: T.WebGLRenderTarget) {
    const gl = r.getContext() as WebGL2RenderingContext, at = (t: T.WebGLRenderTarget) => (r.properties.get(t) as { __webglFramebuffer?: WebGLFramebuffer }).__webglFramebuffer;
    const from = at(world), to = at(this.image);
    if (!from || !to) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, world.width, world.height, 0, 0, this.image.width, this.image.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
  }

  // Capture only the nearest interface. Keep the opaque scene and its depth
  // intact for refraction, including geometry normally hidden by the water.
  capture(r: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, world: T.WebGLRenderTarget) {
    this.survey(scene);
    const nodes: Array<[T.Object3D, number]> = [];
    const materials = new Map<T.Material, [boolean, T.Blending, T.Side, boolean]>();
    const hidden: T.Object3D[] = [];
    const mask = camera.layers.mask;
    this.eye.setFromProjectionMatrix(this.toEye.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let sun: T.DirectionalLight | undefined, veiled = false;
    for (const l of this.lights) if ((l as T.DirectionalLight).isDirectionalLight && l.castShadow && this.shown(l, camera)) sun = l as T.DirectionalLight;
    for (const o of this.wet) {
      if (!this.shown(o, camera)) continue;
      nodes.push([o, o.layers.mask]);
      o.layers.set(layer);
      const m = o.material as T.Material;
      if (!materials.has(m)) materials.set(m, [m.depthWrite, m.blending, m.side, m.forceSinglePass]);
    }
    const auto = r.autoClear, sky = scene.background, shadows = r.shadowMap.autoUpdate;
    try {
      r.setRenderTarget(world);
      r.clear();
      r.render(scene, camera);
      if (materials.size) {
        for (const l of this.lights) {
          nodes.push([l, l.layers.mask]);
          l.layers.enable(layer);
          l.layers.enable(veilLayer);
        }
        for (const o of this.over) {
          if (!this.shown(o, camera)) continue;
          nodes.push([o, o.layers.mask]);
          o.layers.enable(veilLayer);
          veiled = true;
        }
        for (const m of materials.keys()) {
          m.depthWrite = true;
          m.blending = T.NoBlending;
          m.side = T.DoubleSide;
          m.forceSinglePass = true;
        }
        for (const o of scene.children) if (o.visible && !this.roots.has(o)) (hidden.push(o), (o.visible = false));
        r.setRenderTarget(this.image);
        r.clear();
        this.depthFrom(r, world);
        r.autoClear = r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
        scene.background = null;
        camera.layers.set(layer);
        r.render(scene, camera);
        if (veiled) {
          camera.layers.set(veilLayer);
          r.render(scene, camera);
        }
        this.empty = false;
      } else if (!this.empty) {
        r.setRenderTarget(this.image);
        r.clear();
        this.empty = true;
      }
      const shadow = sun?.shadow;
      const map = shadow?.map?.depthTexture;
      this.uniforms.sunVisibility.value = map?.compareFunction ? map : null;

      if (shadow) this.uniforms.lightSpace.value.copy(shadow.matrix);
    } finally {
      camera.layers.mask = mask;
      r.autoClear = auto;
      r.shadowMap.autoUpdate = shadows;
      scene.background = sky;
      for (const o of hidden) o.visible = true;
      for (const [o, previous] of nodes) o.layers.mask = previous;
      for (const [m, [write, blend, side, single]] of materials) {
        m.depthWrite = write;
        m.blending = blend;
        m.side = side;
        m.forceSinglePass = single;
      }
      r.setRenderTarget(world);
    }
  }
  setSize(w: number, h: number) {
    this.image.setSize(w, h);
    this.empty = false;
  }
}

export const waterGL = /* glsl */ `
uniform sampler2D waterColor,waterDepthMap;
#ifdef WATER_SHADOW
uniform highp sampler2DShadow sunVisibility;
#endif
uniform mat4 lightSpace;

uniform float waterLevel,waterLight,waterRain;
uniform vec4 reservoirs;uniform float outdoor;

float litWater(vec3 p){
#ifdef WATER_SHADOW
  vec3 q=(lightSpace*vec4(p,1.)).xyz;
  if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))return 1.;
  return textureLod(sunVisibility, q-vec3(0.,0.,.0014), 0.);
#else
  return 1.;
#endif
}
vec2 waves(vec2 p){
  float t=uTime;
  vec2 a=vec2(noise2(p*.072+vec2(.008,.039)*t),noise2(p.yx*.091-vec2(.026,.004)*t))-.5;
  return a+.42*(vec2(noise2(p*.32-.062*t),noise2(p.yx*.43+.077*t))-.5);
}
// The difference between the two closest moving wave centres narrows
// around a fold. Warp the sites to break up straight Voronoi edges.
float caustic(vec2 p){
  vec2 uv=mat2(.86,.5,-.5,.86)*p*1.54+waves(p*.86)*1.26;
  vec2 nearPair=vec2(9.);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    vec2 cell=vec2(float(i),float(j)), seed=mod(floor(uv)+cell,257.);
    vec3 hash=fract(seed.xyx*vec3(.1031,.1030,.0973));
    hash+=dot(hash,hash.yzx+33.33);
    vec2 phase=fract((hash.xx+hash.yz)*hash.zy);
    vec2 delta=cell+.5+.44*sin(phase*6.283+uTime*vec2(.71,.87))-fract(uv);
    float d=dot(delta,delta);
    nearPair=vec2(min(d,nearPair.x),min(max(d,nearPair.x),nearPair.y));
  }
  return exp(-12.*(sqrt(nearPair.y)-sqrt(nearPair.x)))*(.35+1.15*noise2(p*.24+uTime*.037));
}
vec3 waterPath(vec3 incident, vec3 start, vec3 endPoint, float level){
  vec3 path=endPoint-start;
  float len=min(45.,length(path));
  vec3 dir=path/max(length(path),.0001);
  float depthBelow=max(0.,level-endPoint.y);
  vec3 beam=-refract(-normalize(uSunDir),vec3(0,1,0),.751);
  float light=waterLight*(1.-.6*waterRain);
  vec3 tint=vec3(.008,.072,.086)*(.105+.895*waterLight);
  vec3 extinction=vec3(.29,.109,.089)*(1.+.45*waterRain);
  vec3 trans=exp(-len*extinction);
  if(depthBelow<9. && len<23. && light>.01){
    float focus=caustic(endPoint.xz+beam.xz*depthBelow/max(.45,beam.y));
    incident*=1.+light*litWater(endPoint)*exp(-.28*depthBelow)*smoothstep(.02,.3,depthBelow)*(2.9*focus-.18);
  }
  // Jittered single scattering with shadow tests through the water column.
  float phase=.38+2.1*pow(max(0.,dot(dir,beam)),7.);
  float steps=min(16.,len)/8.;
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  float shafts=0.;
  if(light>.01) for(int i=0;i<8;i++){
    float d=(float(i)+jitter)*steps;
    vec3 p=start+dir*d;
    float h=max(0.,level-p.y);
    vec2 footprint=p.xz+beam.xz*h/max(.45,beam.y);
    float bands=noise2(footprint*.084+vec2(.009,.018)*uTime);
    shafts+=litWater(p)*(.08+3.4*pow(bands,4.))*exp(-.18*d-.29*h)*steps;
  }
  return incident*trans+tint*(1.-trans)+light*phase*shafts*vec3(.015,.038,.034)*uSunColor;
}
vec3 waterComposite(vec3 background,vec3 wp,vec3 ray,float depth) {
  float wd=textureLod(waterDepthMap, vUv, 0.).r;
  bool visible=wd<depth;
  float submerged=waterLevel-uCamPos.y;
  if(!visible && submerged<=0.)return background;
  vec3 surface=(uCamWorld*vec4(viewPos(vUv,wd),1.)).xyz;
  vec3 skin=textureLod(waterColor, vUv, 0.).rgb;
  if(submerged>0.){
    vec3 endpoint=visible?surface:wp;
    vec3 incoming=textureLod(tColor, vUv, 0.).rgb;
    if(visible){
      vec2 delta=waves(surface.xz)*.032;
      float window=smoothstep(.62,.70,ray.y+delta.y);
      vec2 uv=clamp(.5+(vUv-.5)*1.12+delta,.001,.999);
      incoming=mix(vec3(.016,.086,.082)*(.2+waterLight)*(.62+1.9*delta.x+8.*abs(delta.y)+.41*noise2(surface.xz*.21+uTime*.048)),textureLod(tColor, uv, 0.).rgb,window);
    }
    return mix(background,waterPath(incoming,uCamPos,endpoint,waterLevel),smoothstep(0.,.09,submerged));
  }
  float gap=length(wp-surface);
  float dist=length(surface-uCamPos);
  if(reservoirs.w>.01 && outdoor>.5 && dist<120.){
    float cracks=noise2(surface.xz*.043);
    float sheet=smoothstep(.18,.82,reservoirs.w+.25*(cracks-.5))* (1.-smoothstep(.24,2.2,gap*max(.18,abs(ray.y))));
    vec3 ice=mix(vec3(.18,.36,.42),vec3(.64,.78,.82),clamp(cracks+reservoirs.y*.6,0.,1.))*(.15+.85*waterLight);
    skin=mix(skin,ice,sheet*.87);
  }
  if(dist>180.)return skin;
  vec2 slope=waves(surface.xz)*(.14+.08*waterRain);
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec3 transmitted=refract(ray,n,.751);
  // Screen-space ray approximation. Reject foreground silhouettes and
  // pixels outside the captured image instead of dragging the shore in.
  vec3 probe=surface+transmitted*min(gap,2.4);
  vec3 cam=transpose(mat3(uCamWorld))*(probe-uCamPos);
  vec2 uv=.5-.5*cam.xy/(min(-.01,cam.z)*vec2(uProjInv[0][0],uProjInv[1][1]));
  // Roll off displacement over two sample offsets before the frame edge.
  // A hard fallback here leaves a visible seam across the near bed.
  vec2 shift=.57*(uv-vUv);
  vec2 margin=mix(vUv,1.-vUv,step(vec2(0.),shift));
  vec2 room=margin/(abs(shift)+.001);
  uv=vUv+shift*smoothstep(0.,2.,min(room.x,room.y));
  float rd=textureLod(tDepth, uv, 0.).r;
  vec3 bed=(uCamWorld*vec4(viewPos(uv,rd),1.)).xyz;
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))||rd<=wd||bed.y>surface.y){
    uv=vUv;bed=wp;
  }
  float cosine=clamp(-dot(ray,n),0.,1.);
  float fresnel=.025+.975*pow(1.-cosine,5.);
  float foam=smoothstep(.27,.72,min(skin.r,min(skin.g,skin.b)));
  float weight=(1.-foam)*(1.-fresnel)*smoothstep(.065,.54,cosine)*(1.-smoothstep(42.,145.,dist));
  if(weight<.001)return skin;
  vec3 below=waterPath(textureLod(tColor, uv, 0.).rgb,surface,bed,surface.y);
  float edge=1.-smoothstep(.01,.29,gap*cosine);
  float wash=edge*smoothstep(.15,.54,slope.x*3.+slope.y*4.+.19*sin(gap*32.-uTime*2.));
  return mix(skin,below,weight*.91)+wash*.28*waterLight;
}
`;
