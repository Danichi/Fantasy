import * as THREE from 'three';
import { DARK_U } from '../../render/darkSky';
import { TILE } from '../terrainHeight';
import { darkGL, darkTex, SCANS } from './surfaces';

// The ground of the Dark: the living land's own shape, burned. Ash and grit
// lie on the level, plates of black vein-shot rock show through wherever the
// land tips, scree gathers under them, and what grass there was is straw.
// Water leaves a wide dark margin.

/** Places the ground is told about: x, z, radius, how trodden (0 wild .. 1 swept bare). */
export const DARK_PLACES = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0.001, 0)) };
/** A round hole in the land (a shaft goes down there): x, z, radius. */
export const DARK_HOLE = { value: new THREE.Vector3(0, 0, 0) };

/** The material for the near tiles, and for the far sheet (which gives way where tiles are). */
export function darkGround(far?: { coverage: THREE.Texture; rect: THREE.Vector4 }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.userData.styleSoftness = 0;
  m.name = 'dark-ground';
  const T = (k: keyof typeof SCANS) => ({ a: { value: darkTex(SCANS[k][0]) }, n: { value: darkTex(SCANS[k][1], true) } });
  const slate = T('slate'), gravel = T('gravel'), litter = T('litter'), rock = T('rock');
  const uniforms: Record<string, THREE.IUniform> = {
    ...DARK_U, gSlate: slate.a, gSlateN: slate.n, gGrav: gravel.a, gGravN: gravel.n, gLit: litter.a, gLitN: litter.n, gRock: rock.a, gRockN: rock.n,
    gPlaces: DARK_PLACES, gHole: DARK_HOLE,
    ...(far ? { gCover: { value: far.coverage }, gRect: { value: far.rect } } : {}),
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vDW, vDN; ${far ? '' : 'attribute float flooded;'} varying float vWet;`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvDW=(modelMatrix*vec4(transformed,1.)).xyz; vDN=normal; vWet=${far ? '0.' : 'flooded'};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vDW, vDN; varying float vWet;
      uniform sampler2D gSlate,gSlateN,gGrav,gGravN,gLit,gLitN,gRock,gRockN;
      uniform vec4 gPlaces[6]; uniform vec3 gHole;
      ${far ? 'uniform sampler2D gCover; uniform vec4 gRect;' : ''}
      ${darkGL}
      float dRough=1.; vec3 dn, dGlow=vec3(0.);
      const mat2 TURN=mat2(.809,.588,-.588,.809);
      vec3 lay(vec4 a){ return a.xyz*2.-1.; }`)
      .replace('#include <map_fragment>', `
      ${far ? `{ vec2 tile=floor(vDW.xz/${TILE.toFixed(1)})-gRect.xy;
        if(all(greaterThanEqual(tile,vec2(0.)))&&all(lessThan(tile,gRect.zw))&&texture2D(gCover,(tile+.5)/gRect.zw).r>.5)discard; }` : ''}
      if(gHole.z>0. && distance(vDW.xz,gHole.xy)<gHole.z) discard;
      vec3 N=normalize(vDN); vec2 p=vDW.xz;
      float dist=length(vViewPosition), close=1.-smoothstep(24.,90.,dist), mid=1.-smoothstep(120.,420.,dist);
      vec3 P=vec3(p.x,0.,p.y);
      float big=dF(P*.018), broad=dF(P*.071+5.), fine=dF(P*.37+11.);
      float trod=0.;
      for(int i=0;i<6;i++){ vec4 g=gPlaces[i]; trod=max(trod,g.w*(1.-smoothstep(g.z*.72,g.z,distance(p,g.xy)+(broad-.5)*9.))); }
      // Ash and grit, sampled at two sizes and turned so the tile never shows.
      vec3 gr=mix(texture2D(gGrav,p*.31).rgb,texture2D(gGrav,TURN*p*.083+.37).rgb,.42)/.2;
      float grL=dot(gr,vec3(.2126,.7152,.0722));
      vec3 ash=mix(vec3(.070,.064,.063),vec3(.148,.133,.125),smoothstep(.3,.7,broad*.6+fine*.4))*mix(vec3(1.),mix(vec3(grL),gr,.3),.95);
      vec3 n1=lay(texture2D(gGravN,p*.31)), n2=lay(texture2D(gGravN,TURN*p*.083+.37));
      vec2 tilt=n1.xy*.95*close+n2.xy*.7*mid;
      // Old litter and straw grass, in drifts.
      vec3 li=mix(texture2D(gLit,TURN*p*.27).rgb,texture2D(gLit,p*.093).rgb,.35)/.13;
      float liL=dot(li,vec3(.2126,.7152,.0722));
      float straw=smoothstep(.47,.62,big*.55+fine*.45+.04)*(1.-trod)*smoothstep(.90,.975,N.y);
      vec3 strawC=mix(vec3(.098,.068,.042),vec3(.182,.130,.076),fine)*mix(1.,liL,.85);
      float litK=straw*smoothstep(.25,.75,.5+.5*(liL-grL));
      vec3 col=mix(ash,strawC,straw*.45+litK*.5);
      tilt=mix(tilt,lay(texture2D(gLitN,TURN*p*.27)).xy*1.1*close+n2.xy*.5*mid,straw*.7);
      dn=normalize(N+vec3(tilt.x,0.,tilt.y));
      dRough=.97;
      // Black rock, coming up through it: always where the land tips, and in plates on the level.
      float slope=1.-N.y;
      float plate=smoothstep(.585,.64,broad*.6+big*.25+fine*.17+slope*2.4-trod*.25);
      float crag=max(plate,smoothstep(.045,.15,slope+(fine-.5)*.09));
      if(crag>.004){
        vec3 w=dBlend(N), q=vDW*.17;
        vec3 sl=dTri(gSlate,q,w)/.045, rk=dTri(gRock,vDW*.071,w)/.16;
        float sL=dot(sl,vec3(.2126,.7152,.0722)), rL=dot(rk,vec3(.2126,.7152,.0722));
        // Beds of paler stone through the black, following the lie of the rock.
        float bed=vDW.y*.55+vDW.x*.05+vDW.z*.035+dF(vDW*.11)*3.2+dF(vDW*.017)*9.;
        float pale=smoothstep(.30,.78,dN(vec3(bed,2.,5.))*.75+fine*.3)*smoothstep(.02,.12,slope+.04)*mix(1.,.28,smoothstep(70.,260.,dist));
        vec3 rc=mix(vec3(.050,.046,.052)*mix(vec3(1.),sl,.8),vec3(.225,.195,.180)*mix(1.,sL,.25),pale)*mix(1.,rL,.55);
        rc=mix(rc,vec3(.098,.085,.082)*mix(1.,rL,.6),smoothstep(60.,240.,dist)*.72);
        vec3 rn=dTriN(gSlateN,q,N,w,1.15); rn=normalize(rn+(dTriN(gRockN,vDW*.071,N,w,1.3)-N)*.9);
        // Ash settles in the rock's own hollows: the edge between them is broken, never a line.
        float edge=smoothstep(.28,.72,crag+(rL*.5+sL*.18-.55)*.55*step(crag,.985));
        col=mix(col,rc,edge); dn=normalize(mix(dn,rn,edge)); dRough=mix(dRough,mix(.62,.86,pale),edge);
        float vn=dVein(vDW,.009)*edge*(1.-smoothstep(90.,200.,dist));
        col*=1.-.7*vn; dGlow+=vec3(.20,.10,1.)*vn*.95;
      }
      // Wet margins: dark, slick, with standing films in the dips.
      if(vWet>.004){ float wet=smoothstep(.02,.75,vWet+(fine-.5)*.3);
        col*=mix(1.,.34,wet); dRough=mix(dRough,.24,wet*smoothstep(.45,.6,1.-fine)); dn=normalize(mix(dn,N,wet*.55)); }
      col*=mix(.80,1.14,big);
      // Far off, the dead forest is a dark nap on the hills.
      col=mix(col,vec3(.046,.030,.031),smoothstep(240.,620.,dist)*.55*smoothstep(.35,.6,broad));
      diffuseColor.rgb*=col;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=dRough;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal=normalize((viewMatrix*vec4(dn,0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=dGlow;`);
  };
  m.customProgramCacheKey = () => 'dark-ground' + (far ? '-far' : '');
  return m;
}
