import * as T from 'three';
import { finish, block } from './masonry';
import { heightAt as ground } from '../terrainHeight';
import { StaticBatch } from '../cityKit';
import { physics } from '../../physics/physics';
import { mulberry32 } from '../../core/math';
import { worldUV } from '../buildings';
import { fenPools } from './hinterland';

const V=T.Vector3, up=new V(0,1,0);
export function buildVerges(scene:T.Scene){
  const group=new T.Group(), rng=mulberry32(29145),batch=new StaticBatch();
  const cut=finish('w',0xe5bb78), bark=finish('bark',0x756251),wood=finish('w',0x866844),
    iron=finish('',0x433d32), fungus=finish('',0x99522a), reed=finish('',0xa8894a);
  const point=(x:number,z:number,lift=0)=>new V(x,ground(x,z)+lift,z);
  function pole(a:T.Vector3,b:T.Vector3,r:number,mat:T.Material,taper=1){
    const axis=b.clone().sub(a);
    const obj=new T.Mesh(worldUV(new T.CylinderGeometry(r*taper,r,axis.length(),r>.11?12:6,1),1.8),mat);
    obj.position.lerpVectors(a,b,.5);obj.quaternion.setFromUnitVectors(up,axis.normalize()); group.add(obj);
    return obj;
  }
  // Stacks follow the road grade. Split ends stand proud of the bark.
  for(const [x,z,yaw] of [[-219,61,.71],[-239,76,.41],[-265,102,.38]]){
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
  // Split rail pasture fences, with breaks for the lane and cattle gates.
  for(const [x,z,angle,count] of [[-25,282,.1,17],[3,309,.12,14],[-17,346,.11,17],[9,366,.13,16],[-486,93,-1.77,18]]){
    let prev:T.Vector3|undefined;
    for(let j=0;j<=count;j++){
      const p=point(x+j*2.74*Math.sin(angle),z+j*2.74*Math.cos(angle));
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
  // Saturated edges of the two sink pools. Keep the deep water open.
  for(const pool of fenPools){
    for(let k=0;k<88;k++){
      const a=rng()*Math.PI*2,d=pool.radius*(.78+.48*rng());
      const x=pool.at[0]+Math.cos(a)*d,z=pool.at[1]+Math.sin(a)*d;
      const p=point(x,z);
      if(p.y<pool.level-.35||p.y>pool.level+.65)continue;
      for(let j=0;j<9;j++){
        const o=point(x+rng()-.5,z+rng()-.5,-.06),tip=o.clone().add(new V(.34*rng()-.08,.7+rng()*.84,rng()*.35-.175));
        pole(o,tip,.016,reed,.32);
        if(j<3)pole(tip,tip.clone().addScaledVector(up,.19),.03,bark,.85);
      }
    }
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
  const base=point(-169,-292), head=base.clone().add(new V(0,9,0)),tip=head.clone().add(new V(-9,-1.4,-2));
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
