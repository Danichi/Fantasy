import * as T from 'three';
import { mulberry32 } from '../core/math';

// Periodic fractal density. Bake once so sky, mirrors, irradiance and cloud
// shadows sample the same 256 KiB volume without evaluating noise per step.
let volume: T.Data3DTexture | undefined;
function cloudVolume() {
  if (volume) return volume;
  const size = 64,
    rand = mulberry32(27051),
    field = new Float32Array(size ** 3);
  for (let n = 4; n <= size; n *= 2) {
    const lattice = Float32Array.from({ length: n ** 3 }, () => rand() - 0.5);
    const at = (x: number, y: number, z: number) => lattice[(x % n) + n * ((y % n) + n * (z % n))];
    const weight = (4 / n) ** 0.82;
    const axis = Array.from({ length: size }, (_, i) => {
      const u = (i * n) / size,
        k = Math.floor(u),
        t = u - k;
      return [k, t * t * (3 - 2 * t)];
    });
    let idx = 0;
    for (const [z, w] of axis)
      for (const [y, v] of axis)
        for (const [x, u] of axis) {
          const plane = (k: number) =>
            (1 - v) * ((1 - u) * at(x, y, k) + u * at(x + 1, y, k)) +
            v * ((1 - u) * at(x, y + 1, k) + u * at(x + 1, y + 1, k));
          field[idx++] += weight * ((1 - w) * plane(z) + w * plane(z + 1));
        }
  }
  volume = new T.Data3DTexture(
    Uint8Array.from(field, (x) => Math.round(255 * T.MathUtils.clamp(0.5 + 0.86 * x, 0, 1))),
    size,
    size,
    size,
  );
  volume.format = T.RedFormat;
  volume.wrapS = volume.wrapT = volume.wrapR = T.RepeatWrapping;
  volume.generateMipmaps = true;
  volume.magFilter = T.LinearFilter;
  volume.minFilter = T.LinearMipmapLinearFilter;
  volume.needsUpdate = true;
  return volume;
}
export function airUniforms() {
  return {
    cloudField: { value: cloudVolume() },
    airDrift: { value: 0 },
    overcast: { value: 0.05 },
    valleyMist: { value: 0 },
    airFloor: { value: 0 }, // the level haze and mist lie on
    // Clean air off the open sea: deep blue overhead, crisp white cumulus.
    seaAir: { value: 0 },
  };
}
export const densityGL = /* glsl */ `
uniform highp sampler3D cloudField;
uniform float airDrift,overcast,valleyMist,seaAir,airFloor;
const float baseHeight=410.;
const float thickness=230.;
float density(vec3 p,float footprint){
 float h=(p.y-baseHeight)/thickness;
 if(h<=0.||h>=1.)return 0.;
 vec3 q=(p-vec3(airDrift,0.,airDrift*.32))/1830.;
 float body=textureLod(cloudField,q*vec3(1.,1.64,1.),max(0.,footprint-1.85)).r;
 float detail=textureLod(cloudField,q.zxy*4.27+vec3(.13,.54,airDrift*.00012),footprint).r;
 float profile=smoothstep(.0,.18,h)*(1.-smoothstep(.37,1.,h));
 float shape=body*.77+detail*.23+.44*overcast-.16*h*h;
 float haze=profile*smoothstep(.495,.75,shape);
 if(seaAir<.01)return haze;
 float fair=body*.66+detail*.34+.44*overcast-.13*h*h;
 float soft=.036+.007*footprint; // no finer than the march can resolve
 float heap=smoothstep(.0,.07,h)*(1.-smoothstep(.75,1.,h))*smoothstep(.582-soft,.582+soft,fair)*1.7;
 return mix(haze,heap,seaAir);
}
float cloudShade(vec3 p,vec3 light){
 if(light.y<=.035||p.y>=baseHeight+thickness)return 0.;
 float optical=0.;
 for(int j=0;j<4;j++){
   float y=baseHeight+thickness*(float(j)+.5)*.25;
   if(y>p.y)optical+=density(p+light*((y-p.y)/light.y),.9);
 }
 return (1.-exp(-optical*1.55))*smoothstep(.035,.18,light.y);
}
`;

export const skyVolumeGL = /* glsl */ `
uniform int cloudSteps;
uniform vec3 skyGrid; // steps between the pixels drawn, and which of them these are
float hashSky(vec3 p){
 p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
// Approximate slant optical depth for the sun and view ray. Coefficients
// describe RGB Rayleigh extinction plus a neutral aerosol contribution.
vec3 firmament(vec3 d){
 float mu=clamp(dot(d,sun),-1.,1.);
 float altitude=max(d.y,0.);
 float dawn=1.-smoothstep(.0,.36,abs(sun.y));
 float day=smoothstep(-.19,.085,sun.y);
 float mass=1./sqrt(altitude*altitude+.023);
 vec3 beta=vec3(.054,.129,.291);
 vec3 extinction=exp(-(beta+.035)*mass);
 vec3 solar=exp(-beta*.55/sqrt(max(sun.y,0.)*max(sun.y,0.)+.003));
 float rayleigh=.75*(1.+mu*mu);
 float mie=.405/max(.04,pow(1.59-1.54*mu,1.5));
 vec3 zenith=vec3(.055,.194,.43)+vec3(.095,.155,.215)*rayleigh;
 vec3 horizon=mix(vec3(.78,.825,.87),vec3(1.,.38,.145),dawn*(.43+.57*max(mu,0.)));
 vec3 skyDay=mix(horizon,zenith,exp(-.33*(mass-1.))*smoothstep(-.08,.52,altitude));
 skyDay+=solar*(1.-extinction)*(.38*rayleigh+.31*mie);
 float lift=pow(clamp(altitude/.6,0.,1.),.55);
 vec3 marine=mix(vec3(.36,.59,.86),vec3(.02,.125,.43),lift);
 marine=mix(marine,vec3(1.,.72,.42),dawn*.55*(1.-lift)*(.35+.65*max(mu,0.)))+solar*mie*.05;
 skyDay=mix(skyDay,marine,seaAir*.95);
 skyDay=mix(skyDay,vec3(.285,.35,.431)*(.87+.24*mass/6.),overcast*.88);
 return mix(vec3(.003,.009,.029)+.024*exp(-altitude*6.),skyDay,day);
}
// What stands sharp in the sky, behind the clouds: the sun's disc, the stars, the moon.
vec3 heavens(vec3 d){
 float day=smoothstep(-.19,.085,sun.y);
 vec3 solar=exp(-vec3(.054,.129,.291)*.55/sqrt(max(sun.y,0.)*max(sun.y,0.)+.003));
 vec3 col=solar*day*(1.-smoothstep(.005,.008,length(d-sun)))*6.;
 // Sparse stars in direction space, with no panorama seam.
 if(night>.05&&d.y>0.){
  vec3 grid=d*315.;
  float star=hashSky(floor(grid));
  float core=1.-smoothstep(.035,.26,length(fract(grid)-.5));
  col+=vec3(.71,.82,1.)*core*step(.987,star)*night*smoothstep(.0,.21,d.y);
  vec3 right=normalize(cross(moon,vec3(0.,1.,.001)));
  vec2 uv=vec2(dot(d,right),dot(d,cross(right,moon)))/.015;
  float r=dot(uv,uv);
  float phase=moonPhase*6.283185;
  float light=dot(vec2(uv.x,sqrt(max(0.,1.-r))),vec2(sin(phase),cos(phase)));
  float disc=(1.-smoothstep(.86,1.,r))*step(.99,dot(d,moon));
  col+=vec3(.63,.75,1.)*night*(disc*(.045+1.65*smoothstep(-.04,.04,light))+.065*exp(-length(d-moon)*12.));
 }
 return col;
}
// Fair-weather cumulus off the sea: heaps standing on five rings round the port,
// each with a flat base, piled crowns and its own shadow side. A march through a
// thin slab smears into streaks near the horizon, which is where these are seen.
const vec2 ROADSTEAD=vec2(4080.,-1200.);
float heap(vec3 p,float up){
 float cover=textureLod(cloudField,p/11800.+.31,0.).r*.7+textureLod(cloudField,p.zyx/4700.+.17,0.).r*.3;
 float crown=1650.*smoothstep(.45-.2*overcast,.65,cover)-330.;
 vec3 q=vec3(p.x,p.y*1.15,p.z);
 float billow=textureLod(cloudField,q/2300.,0.).r-.5;
 float curl=textureLod(cloudField,q.zxy/690.+.4,0.).r-.5;
 return (crown-up)/430.+billow*2.7+curl*1.15;
}
vec3 cumulus(vec3 d,vec3 back,vec3 light,vec3 beam,vec3 ambient,inout float open){
 float flat_=length(d.xz);
 if(d.y<.012||d.y>.62||flat_<.01)return back;
 vec2 e=cameraPosition.xz-ROADSTEAD,dir2=d.xz/flat_;
 vec3 side=normalize(vec3(-dir2.y,0.,dir2.x));
 vec3 across=normalize(side*dot(light,side)+vec3(0.,max(light.y,.22),0.));
 float forward=pow(max(0.,dot(d,light)),6.);
 float b=dot(e,dir2),c=dot(e,e);
 vec3 col=back;
 for(int i=0;i<5;i++){
  float R=i==0?16500.:i==1?11200.:i==2?7600.:i==3?5200.:3700.;
  float disc=b*b-c+R*R;
  if(disc<=0.)continue;
  float t=sqrt(disc)-b;
  float y=cameraPosition.y+t*d.y/flat_,up=y-560.;
  if(t<=0.||up<-60.||up>1750.)continue;
  vec3 p=vec3(cameraPosition.x+dir2.x*t-airDrift*.6,y,cameraPosition.z+dir2.y*t-airDrift*.2)+vec3(float(i)*3100.,0.,float(i)*1700.);
  float s=heap(p,up);
  float ragged=(textureLod(cloudField,p.zxy/520.,0.).r-.5)*120.;
  float a=smoothstep(.0,.2,s)*smoothstep(-34.,42.,up+ragged);
  if(a<.004)continue;
  float s1=heap(p+across*95.,up+across.y*95.),s2=heap(p+across*260.,up+across.y*260.);
  float relief=clamp(.46+(s-s1)*1.15+(s-s2)*.36,0.,1.);
  float crownward=smoothstep(-30.,760.,up);
  float lit=mix(relief*relief,relief,.5)*(.1+.9*crownward);
  lit=max(lit,(1.-smoothstep(.0,.7,s))*(.35+.65*forward)*crownward);
  vec3 tone=ambient*(.5+.55*crownward)+beam*(.05+.92*lit+.8*forward*(1.-smoothstep(.0,1.1,s)));
  tone=mix(tone,back,1.-exp(-R/30000.));
  a*=smoothstep(.012,.04,d.y);
  col=mix(col,tone,a);
  open*=1.-a*seaAir;
 }
 return col;
}
// (a: how much of what lies behind the clouds still shows)
vec4 cloudSky(vec3 d,vec3 back){
 float open=1.;
 vec3 eye=cameraPosition;
 float slope=abs(d.y)<.0001?.0001:d.y;
 float a=(baseHeight-eye.y)/slope,b=(baseHeight+thickness-eye.y)/slope;
 float start=max(0.,min(a,b)),end=min(mix(5300.,9500.,seaAir),max(a,b));
 float stepLen=(end-start)/float(cloudSteps);
 // Filter detail smaller than a marching interval. A fixed subpixel
 // offset breaks up slices near the horizon without temporal flicker.
 float footprint=clamp(log2(stepLen/12.),0.,3.);
 float offset=fract(52.982*fract(dot(floor(gl_FragCoord.xy)*skyGrid.x+skyGrid.yz,vec2(.06711,.005837))));
 float t=start+stepLen*(.5+(offset-.5)*smoothstep(17.,110.,stepLen)*mix(.83,.72,seaAir));
 vec3 light=mix(sun,moon,smoothstep(.4,.6,night));
 float forward=pow(max(0.,dot(d,light)),9.);
 float warm=1.-smoothstep(.01,.33,abs(sun.y));
 vec3 beam=mix(vec3(1.16,1.1,1.),vec3(1.5,.57,.235),warm);
 beam=mix(beam,vec3(.052,.079,.14),night)*(1.-.77*overcast);
 vec3 ambient=mix(vec3(.37,.466,.61),vec3(.009,.017,.039),night)*(1.-.57*overcast);
 float overhead=mix(1.,smoothstep(.36,.6,d.y),seaAir);
 if(seaAir>.004)back=mix(back,cumulus(d,back,light,beam,ambient,open),seaAir);
 if(overhead<.004||end<=start)return vec4(back,open);
 vec3 radiance=vec3(0.);
 float trans=1.;
 for(int i=0;i<32;i++){
   if(i>=cloudSteps||trans<.018)break;
   vec3 p=eye+d*t;
   float rho=density(p,footprint);
   if(rho>.001){
     float tau=.96*density(p+light*35.,footprint)+1.19*density(p+light*94.,footprint)+1.5*density(p+light*185.,footprint);
     float alpha=1.-exp(-rho*stepLen*.021);
     vec3 lit=ambient*(.6+.74*(p.y-baseHeight)/thickness)+beam*(.14+exp(-tau)*(.85+1.65*forward));
     radiance+=trans*alpha*lit;
     trans*=1.-alpha;
   }
   t+=stepLen;
 }
 float near=overhead*(1.-smoothstep(mix(1050.,5200.,seaAir),mix(5300.,9500.,seaAir),start));
 return vec4(mix(back,radiance+trans*back,near),open*mix(1.,trans,near));
}
`;
