# Everything the packer needs. WHO=... python3 final.py <dir>
import numpy as np, sys, json, os
from joints import *
D=sys.argv[1]; d=np.load(D+'/parts.npz'); k=np.load(D+'/skin.npz'); V,N,U,F,L,pt=d['V'],d['N'],d['U'],d['F'],d['L'],d['pt']; Jn=k['J'][np.maximum(pt,0)]; Wt=k['W4'][np.maximum(pt,0)]
os.makedirs(D+'/pack',exist_ok=True); [os.remove(D+'/pack/'+f) for f in os.listdir(D+'/pack')]
def put(nm,v,n,u,f,j=None,w=None):
    for a,b,t in (('pos',v,'f4'),('nrm',n,'f4'),('uv',u,'f4'),('idx',f,'u4'),('jnt',j,'u1'),('wgt',w,'f4')):
        if b is not None: np.ascontiguousarray(b).astype(t).tofile(f'{D}/pack/{nm}.{a}.bin')
def take(m): q,i=np.unique(F[m],return_inverse=True); return q,i.reshape(-1,3)
q,f=take((L==0)|(L==2)); put('Body',V[q],N[q],U[q],f,Jn[q],Wt[q]); parts=['Body']; info={}
if (L==3).any():
    q,f=take(L==3); put('BackBow',V[q],N[q],U[q],f,Jn[q],Wt[q])
    G,at=SOCKET['frame'],SOCKET['at']; q,f=take(L==1); v=(V[q]-at)@G*S; put('Sword',v,N[q]@G,U[q],f); i=np.argmax(v[:,1]); info['sword']=dict(tip=v[i].tolist(),pommel=v[np.argmin(v[:,1])].tolist()); print('sword tip',v[i].round(3),'pommel',v[np.argmin(v[:,1])].round(3)); h=(v[:,1]>.45)&(v[:,1]<.5); e=v[h]; print('blade section',np.ptp(e,axis=0).round(3))
    c=v[(v[:,1]>.3)]; a=c[:,[0,2]]-c[:,[0,2]].mean(0); w_,ev=np.linalg.eigh(np.cov(a.T)); print('blade broad axis (x,z)',ev[:,1].round(3)); info['sword']['broad']=ev[:,1].tolist()
    # the bow for his hand: the clean upper half of the one on his back, mirrored at the grip. +Y up the limb, +Z away from him, string behind
    c=np.array([-.3365,.715,-.331]); m=(L==3); R_=np.stack([[0,0,1.],[0,1.,0],[-1.,0,0]],1); W_=(V-c)@R_*S; fy=W_[F].mean(1); a,b=np.array([-.255,.895,-.335]),np.array([-.205,.76,-.35]); a,b=(a-c)@R_*S,(b-c)@R_*S; t=np.clip((fy-a)@(b-a)/((b-a)@(b-a)),0,1); ds=np.linalg.norm(fy-a-t[:,None]*(b-a),axis=1); m&=(fy[:,1]>0)&~((ds<.008)&(t>.08)&(fy[:,1]<.165)); q,f=take(m); v=W_[q]; n=N[q]@R_; v[v[:,1]<.012,1]=np.minimum(v[v[:,1]<.012,1],0)
    M=np.array([1,-1,1]); put('Bow',np.concatenate([v,v*M]),np.concatenate([n,n*M]),np.concatenate([U[q],U[q]]),np.concatenate([f,f[:,::-1]+len(q)])); nk=v[np.argmin(np.abs(v[:,1]-.171)+np.abs(v[:,2]+.07)*2)]; info['bow']=dict(nock=nk.tolist(),half=float(v[:,1].max())); print('bow',v.min(0).round(3),v.max(0).round(3),'nock',nk.round(3)); parts+=['BackBow','Sword','Bow']
n=len(NAMES); ib=np.zeros((n,16),'f4')
for i in range(n): M=np.eye(4); M[:3,:3]=BR[i]/S; M[:3,3]=P[i]; ib[i]=np.linalg.inv(M).T.ravel()
json.dump(dict(names=NAMES,parent=PAR,t=[np.asarray(t).tolist() for t in LT],r=[list(map(float,r)) for r in LQ],ib=ib.tolist(),info=info,parts=parts),open(D+'/pack/rig.json','w')); print('ok',parts)
