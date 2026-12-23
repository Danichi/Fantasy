# poses the rigged body from the kit's rest pose, with the solid viewer. WHO=... python3 pose.py <dir> <albedo> <out>
import numpy as np, sys, os
from joints import *
from tri import view; from view import sheet; from PIL import Image; from multiprocessing import Pool
D,alb,out=sys.argv[1:4]; d=np.load(D+'/parts.npz'); k=np.load(D+'/skin.npz'); V,F,L,U,pt=d['V'].astype(float),d['F'],d['L'],d['U'],d['pt']; Jn=k['J'][np.maximum(pt,0)]; Wt=k['W4'][np.maximum(pt,0)].copy(); r=pt<0; Jn[r]=IX['hand_r']; Wt[r]=[1,0,0,0]
im=np.asarray(Image.open(alb).convert('RGB').resize((2048,2048))).astype(np.float32)/255; uv=U[F].mean(1); tc=im[np.clip((uv[:,1]*2048).astype(int),0,2047),np.clip((uv[:,0]*2048).astype(int),0,2047)]
def ax(v,a): v=u_(v); a=np.radians(a); K_=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+np.sin(a)*K_+(1-np.cos(a))*K_@K_
Xx,Yy,Zz=np.eye(3)
def solve(rot):   # rot: bone -> world-space turn applied on top of its parent's
    n=len(NAMES); G=np.zeros((n,3,3)); p=np.zeros((n,3)); Q=np.zeros((n,3,3))
    for i,nm in enumerate(NAMES):
        a=PAR[i]; 
        if a<0: Q[i]=rot.get(nm,np.eye(3)); G[i]=Q[i]@KR[i]; p[i]=RP[i]; continue
        Q[i]=Q[a]@rot.get(nm,np.eye(3)); G[i]=Q[i]@KR[i]; p[i]=p[a]+G[a]@LT[i]
    return G,p
def skin(rot):
    G,p=solve(rot); O=np.zeros_like(V)
    for j in range(4):
        b=Jn[:,j]; O+=Wt[:,j,None]*(np.einsum('nij,nj->ni',(G@BR.transpose(0,2,1))[b],(V-P[b])*S)+p[b])
    return O
armd={'upperarm_l':ax(Zz,-68),'upperarm_r':ax(Zz,68)}
POSES={'rest':{},'stand':armd,
 'walk':{**armd,'thigh_l':ax(Xx,-38),'calf_l':ax(Xx,30),'thigh_r':ax(Xx,28),'calf_r':ax(Xx,38),'upperarm_l':ax(Xx,30)@ax(Zz,-65),'upperarm_r':ax(Xx,-30)@ax(Zz,65),'lowerarm_l':ax(Xx,-25),'spine_02':ax(Yy,12)},
 'over':{'upperarm_l':ax(Zz,40)@ax(Yy,-60),'upperarm_r':ax(Zz,-40)@ax(Yy,60),'lowerarm_l':ax(Yy,-55),'lowerarm_r':ax(Yy,55),'spine_02':ax(Xx,-14),'thigh_l':ax(Xx,-25),'calf_l':ax(Xx,25)},
 'low':{'upperarm_l':ax(Xx,-50)@ax(Zz,-55),'upperarm_r':ax(Xx,-50)@ax(Zz,55),'lowerarm_l':ax(Xx,-50),'lowerarm_r':ax(Xx,-50),'spine_01':ax(Xx,20),'spine_02':ax(Xx,15),'thigh_l':ax(Xx,-85)@ax(Yy,15),'calf_l':ax(Xx,90),'thigh_r':ax(Xx,-10),'calf_r':ax(Xx,80),'neck_01':ax(Xx,-20)},
 'fist':{**armd,**{f+a+'l':ax(Zz,-65) for f in ('index','middle','ring','pinky') for a in ('_01_','_02_','_03_')}}}
def job(a): nm,yaw,box,g=a; return view(dict(W=skin(POSES[nm]),T=F,tc=tc),yaw,8,box,S_,g)
S_=760
if __name__=='__main__':
    bx=((-1.05,-.1),(1.05,2.3)); H=S_
    J1=[('rest',0,bx,.5),('stand',0,((-.7,-.1),(.7,2.1)),.5),('stand',180,((-.7,-.1),(.7,2.1)),.5),('walk',60,((-.8,-.1),(.8,2.1)),.5)]
    J2=[('walk',200,((-.8,-.1),(.8,2.1)),.5),('over',20,bx,.5),('over',200,bx,.5),('low',40,((-1,-.5),(1,1.9)),.5)]
    if len(sys.argv)>4:
        def at(b,nm='fist'): return solve(POSES[nm])[1][IX[b]]
        def bx_(c,yaw,r): a=np.radians(yaw); R=np.array([np.cos(a),0,np.sin(a)]); u=R@c; return ((u-r,c[1]-r),(u+r,c[1]+r))
        q=[]
        for b,yaw,r in (('hand_l',90,.2),('hand_l',0,.2),('hand_l',-80,.2),('hand_r',-90,.2),('hand_r',60,.2)): q.append(('fist' if b=='hand_l' else 'stand',yaw,bx_(at(b),yaw,r),.1))
        q+=[('stand',90,bx_(at('clavicle_l'),90,.45),.2),('stand',-40,bx_(at('spine_03'),-40,.45),.2),('stand',180,bx_(at('pelvis'),180,.45),.2),('low',90,bx_(at('pelvis','low'),90,.6),.2),('walk',0,bx_(at('pelvis'),0,.6),.2)]
        with Pool(3) as p: r=p.map(job,q,chunksize=1)
        sheet(r[:5],out+'_h.png'); sheet(r[5:],out+'_d.png'); sys.exit()
    with Pool(3) as p: r=p.map(job,J1+J2,chunksize=1)
    sheet(r[:4],out+'_1.png'); sheet(r[4:],out+'_2.png')
