import * as T from 'three';
import { finish, block } from './masonry';
import { heightAt as ground } from '../terrainHeight';
import { StaticBatch } from '../cityKit';
import { physics } from '../../physics/physics';
import { mulberry32 } from '../../core/math';
import { worldUV } from '../buildings';
import { landscapeWaterAt } from '../landscape/layout';
import { road, pointAlong } from '../roadNetwork';
import { fenPools, quarryLake } from './glenlands';
import { wayGap } from './woods';

const V=T.Vector3, up=new V(0,1,0);
export function buildVerges(scene:T.Scene){
  const group=new T.Group(), rng=mulberry32(29145),batch=new StaticBatch();
  const cut=finish('w',0xe5bb78), bark=finish('bark',0x756251),wood=finish('w',0x866844),
    iron=finish('',0x433d32), fungus=finish('',0x99522a);
  const point=(x:number,z:number,lift=0)=>new V(x,ground(x,z)+lift,z);
  function pole(a:T.Vector3,b:T.Vector3,r:number,mat:T.Material,taper=1){
    const axis=b.clone().sub(a);
    const obj=new T.Mesh(worldUV(new T.CylinderGeometry(r*taper,r,axis.length(),r>.11?12:6,1),1.8),mat);
    obj.position.lerpVectors(a,b,.5);obj.quaternion.setFromUnitVectors(up,axis.normalize()); group.add(obj);
    return obj;
  }
  // Nudge a stack to the flattest dry ground nearby, clear of the road.
  const settle=(x:number,z:number)=>{
    let best=[x,z],low=Infinity;
    for(let i=0;i<60;i++){
      const a=i*2.4,d=1.4*Math.sqrt(i),u=x+d*Math.cos(a),v=z+d*Math.sin(a);
      if(landscapeWaterAt(u,v)||wayGap(u,v)<2.4)continue;
      const h=ground(u,v),rise=Math.max(...[0,1.57,3.14,4.71].map(k=>Math.abs(ground(u+2.6*Math.cos(k),v+2.6*Math.sin(k))-h)))+d*.012;
      if(rise<low){low=rise;best=[u,v];}
    }
    return best;
  };
  // Timber felled out of the woods, stacked where a cart can reach it. Split
  // ends stand proud of the bark.
  for(const [ax,az,yaw] of [[-58,-345,.67],[-70,-352,.6],[-468,84,.12],[-262,172,.41],[-116,232,.7],[-30,480,1.5]]){
    const [x,z]=settle(ax,az);
    const q=new T.Quaternion().setFromAxisAngle(up,yaw);
    const local=(u:number,v:number,w:number)=>new V(u,v,w).applyQuaternion(q).add(point(x,z));
    for(let row=0;row<4;row++)for(let i=0;i<6-row;i++){
      const a=local(-2.35-rng()*.39,.17+row*.34,(i-2.5+row*.5)*.407);
      const b=local(2.3+rng()*.45,.17+row*.34,(i-2.5+row*.5)*.407);
      const radius=.182+.024*rng();
      pole(a,b,radius,bark,.95);
      for(const p of [a,b]){
        const inset=p.clone().lerp(p===a?b:a,-.002);
        pole(p,inset,radius*.89,cut);
        const ring=new T.Mesh(new T.RingGeometry(radius*.55,radius*.6,18),wood);
        ring.position.copy(inset).lerp(p,-.2); ring.quaternion.setFromUnitVectors(new V(0,0,1),inset.sub(p).normalize());group.add(ring);
      }
    }
    physics.addBox(local(0,.59,0),new V(2.56,.65,1.05),q);
    for(const side of [-1,1])for(const a of [-1.5,1.5])pole(local(a,-.32,side*1.22),local(a,.86,side*1.31),.076,wood,.8);
  }
  // Split rail fences keep stock off the lanes, with a gap for each gate.
  for(const [way,from,to,side] of [['south',96,166,1],['south',104,172,-1],['south',226,288,1],['south',232,276,-1],['west',150,228,1],['west',158,214,-1]] as const){
    const line=road(way),count=Math.round((to-from)/2.74);
    let prev:T.Vector3|undefined;
    for(let j=0;j<=count;j++){
      const at=pointAlong(line,from+j*2.74);
      const p=point(at.x-side*at.dir.y*6.4,at.z+side*at.dir.x*6.4);
      if(landscapeWaterAt(p.x,p.z,true)){prev=undefined;continue;}
      pole(p.clone().addScaledVector(up,-.24),p.clone().addScaledVector(up,1.26+rng()*.09),.104,wood,.82);
      if(prev&&j!==7)for(const level of [.46,.98]){
        const a=prev.clone().addScaledVector(up,level),b=p.clone().addScaledVector(up,level);
        const rail=block(group,wood,0,0,0,.095,.147,a.distanceTo(b)+.13,.018);
        rail.position.lerpVectors(a,b,.5);rail.lookAt(b);
        const dir=b.sub(a),yaw=Math.atan2(dir.x,dir.z);
        if(level>.5)physics.addBox(rail.position.clone().addScaledVector(up,-.4),new V(.094,.63,dir.length()/2),new T.Quaternion().setFromAxisAngle(up,yaw));
      }
      prev=p;
    }
  }
  // Drowned trunks at the edge of each fen pool, shelved with bracket fungus.
  for(const pool of fenPools){
    for(let j=0;j<7;j++){
      const a=rng()*6.28,x=pool.at[0]+Math.cos(a)*pool.radius,z=pool.at[1]+Math.sin(a)*pool.radius;
      const p=point(x,z,.16),end=point(x-4*rng(),z+3+rng()*2,.12);
      pole(p,end,.23,bark,.46);
      for(let k=0;k<8;k++){
        const b=p.clone().lerp(end,rng()*.8);
        pole(b,b.clone().add(new V(.65*rng(),.18+rng()*.6,.35)),.058,bark,.09);
        const cap=new T.Mesh(new T.SphereGeometry(.14,9,5),fungus);
        cap.scale.y=.24;cap.position.copy(b).add(new V(.14,.11,0));group.add(cap);
      }
    }
  }
  // A cantilever derrick above the flooded cut. Match its ropes to the sheaves.
  const base=point(-203,-280),out=new V(quarryLake.at[0]-base.x,0,quarryLake.at[1]-base.z).normalize();
  const head=base.clone().add(new V(0,9,0)),tip=head.clone().addScaledVector(out,10).add(new V(0,-1.4,0));
  pole(base.clone().addScaledVector(up,-.6),head,.37,wood,.74);
  pole(head.clone().addScaledVector(up,-2.35),tip,.25,wood,.62);
  pole(base.clone().addScaledVector(up,1.6),head.clone().lerp(tip,.58).addScaledVector(up,-1),.2,wood);
  pole(head,tip,.047,bark);
  const hook=tip.clone().addScaledVector(up,-5.6);
  for(const dx of [-.19,.19])pole(tip.clone().add(new V(dx,0,0)),hook.clone().add(new V(dx,0,0)),.032,bark);
  for(const p of [tip,hook]){
    const sheave=new T.Mesh(new T.TorusGeometry(.205,.062,8,24),iron);
    sheave.position.copy(p);group.add(sheave);
  }
  physics.addCylinder(base.clone().addScaledVector(up,4.5),4.5,.37);
  batch.addObject(group);batch.build(scene,46);
  group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose()});
}
