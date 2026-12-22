import numpy as np, scipy.sparse as sp, time
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from joints import *
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def edges(t): return np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0)
b=np.load('base.npz'); W,T,C=b['W'],b['T'],b['C']; nW=len(W); t0=time.time()
# ---- heat weights on a light copy: every bone warms the skin nearest it, and the warmth spreads along the surface
P=np.fromfile('px_pos.f32','f4').reshape(-1,3).astype(float); I=np.fromfile('px_idx.u32','u4').reshape(-1,3).astype(int); n=len(P)
def seg(p,a,c): d=c-a; t=np.clip(((p-a)@d)/(d@d),0,1); return np.linalg.norm(p-a-t[:,None]*d,axis=1)
RAD={'pelvis':.155,'spine':.15,'spine2':.17,'chest':.20,'neck':.17,'neck2':.15,'head':.13,'earL':.045,'earL2':.04,'earR':.045,'earR2':.04,'tail1':.07,'tail2':.08,'tail3':.09,'tail4':.09,'tail5':.07}
for s in 'LR': RAD.update({f'f{s}b':.10,f'f{s}s':.085,f'f{s}e':.055,f'f{s}w':.04,f'f{s}t':.045,f'h{s}h':.12,f'h{s}k':.06,f'h{s}a':.04,f'h{s}t':.045})
BN=[q for q in NAMES if q!='jaw']; dist=np.zeros((n,len(BN)))
for i,q in enumerate(BN):
    a,c=M[q],M[CH[q]] if CH[q] else M['muzzle_']
    if q=='head': d=np.minimum(seg(P,M['head'],M['muzzle_']),seg(P,M['head'],head(-.12,0,.33)))
    elif q=='pelvis': d=np.minimum(seg(P,a,c),seg(P,M['hLh'],M['hRh']))
    else: d=seg(P,a,c)
    if q[1:2] in 'LR' and q[2:]=='b': d=seg(P,a+[0,-.03,0],c)
    dist[:,i]=d/RAD[q]
hs=(P-HO)@HF; hl=(P-HO)@HL
for i,q in enumerate(BN):   # an ear only owns what stands up from the skull
    if q.startswith('ear'): dist[(P[:,1]<.375+.25*np.clip(-hs-.10,0,.1))|(hs<-.19)|(hl*(1 if 'L' in q else -1)<.035),i]=9
    if q.startswith('tail'): dist[(P[:,2]>-.47),i]=9
    if q.startswith('neck') or q=='head': dist[P[:,1]<.0,i]=9
near=dist.min(1); own=dist<near[:,None]*1.02; p=own/own.sum(1,keepdims=True)
c=np.zeros(3*len(I)); A=np.zeros(n); ii=[];jj=[];vv=[]
for k in range(3):
    i,j,l=I[:,k],I[:,(k+1)%3],I[:,(k+2)%3]; u=P[i]-P[l]; v=P[j]-P[l]; cr=np.linalg.norm(np.cross(u,v),axis=1)+1e-12; w=np.clip((u*v).sum(1)/cr,.02,20)/2; ii+=[i,j];jj+=[j,i];vv+=[w,w]; np.add.at(A,i,cr/6)
Lw=sp.csr_matrix((np.concatenate(vv),(np.concatenate(ii),np.concatenate(jj))),(n,n)); L=sp.diags(np.asarray(Lw.sum(1)).ravel())-Lw
rr=np.array([RAD[q] for q in BN])[dist.argmin(1)]; H=1.6/(np.maximum(near,.5)*rr)**2; X=splu((L+sp.diags(A*H)).tocsc()).solve((A*H)[:,None]*p); X=np.maximum(X,0); X/=X.sum(1,keepdims=True); print('heat',round(time.time()-t0,1))
# ---- carry over to every vertex: the light copy's own points, weighted by closeness, then smoothed along the real surface
k=cKDTree(P); d,i=k.query(W,6); w=1/(d+1e-4)**2; NP=np.zeros((n,3)); fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); [np.add.at(NP,I[:,q],fn) for q in range(3)]; NP/=np.linalg.norm(NP,axis=1)[:,None]+1e-12
w*=np.clip(np.einsum('ij,ikj->ik',b['N'],NP[i])+.3,.02,1); w/=w.sum(1,keepdims=True); A0=np.zeros((nW,len(NAMES)),np.float32); cols=[NAMES.index(q) for q in BN]
for q in range(6): A0[:,cols]+=(w[:,q,None]*X[i[:,q]]).astype(np.float32)
# ---- split the lips
jaw=np.load('jaw.npy').astype(bool); s_=(W-HO)@HF; reg=(s_>-.060)&(W[:,1]<.19)&(W[:,1]>.02)&(np.abs((W-HO)@HL)<.075)&(s_<.12)
c3=jaw[T].sum(1); mix=(c3%3>0)&reg[T].all(1); lab=np.where(mix,c3>=2,False); want=np.where(mix[:,None],lab[:,None],jaw[T]); need=want!=jaw[T]; keys=T[need]*2+want[need]; uk,inv=np.unique(keys,return_inverse=True); T2=T.copy(); T2[need]=nW+inv
V=np.concatenate([W,W[uk//2]]); vs=np.concatenate([jaw,(uk%2).astype(bool)]).astype(int); twin=np.concatenate([np.arange(nW),uk//2]); N_=len(V); print('twins',len(uk),'triangles across',mix.sum())
A1=A0[twin]; hd=A1[:,NAMES.index('head')].copy(); q=V-HO; s,y,l=q@HF,V[:,1],q@HL
# jaw: all of it ahead of the corner of the mouth, easing off back to the hinge and up the cheek
bottom=np.interp(s,[-.17,-.112,-.06],[.17,.165,.140]); back=ss(-.155,-.065,s)*ss(bottom+.012,bottom-.022,y)
j=np.where(s>-.060,vs,back)*(y<.22)*(s>-.17); hd=hd+A1[:,NAMES.index('neck2')]*(s>-.17)*(y<.2)*j; A1[:,NAMES.index('neck2')]*=1-j*(s>-.17); A1[:,NAMES.index('jaw')]=hd*j; A1[:,NAMES.index('head')]=hd*(1-j); A1/=A1.sum(1,keepdims=True)
E=edges(T2); w=1/np.maximum(np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1),5e-4); G=sp.csr_matrix((np.r_[w,w],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(N_,N_)).astype(np.float32); G=sp.diags((1/np.maximum(np.asarray(G.sum(1)).ravel(),1e-9)).astype(np.float32))@G
fine=(s>-.02)&(y<.22)&(y>0); free=np.where(fine,.05,.85).astype(np.float32)[:,None]
def run(c):
    X=A1[:,c].copy()
    for it in range(60): X=X+free*(G@X-X)
    return X
from multiprocessing import get_context
with get_context('fork').Pool(3) as pool: A1=np.concatenate(pool.map(run,np.array_split(np.arange(len(NAMES)),3)),1)
# four bones a point is the limit: take the fifth-strongest share off every bone, so one that drops out has already faded to nothing (a hard cut tears creases where many bones meet)
np.save('full.npy',A1.astype(np.float32))
def fade(X): X=np.maximum(X-np.partition(X,-5,1)[:,-5][:,None],0); return X/X.sum(1,keepdims=True)
for rnd in range(10):   # fade, let the skin settle, fade again: each time less has to go
    A1=fade(A1)
    for it in range(30): A1=A1+free*(G@A1-A1)
A1=fade(A1)
o=np.argsort(-A1,1)[:,:4]; w4=np.take_along_axis(A1,o,1); print('four bones hold: least',w4.sum(1).min().round(3)); w4/=w4.sum(1,keepdims=True); np.savez('skin.npz',V=V,T2=T2,vs=vs,twin=twin,J=o.astype(np.uint8),W4=w4.astype(np.float32)); print('done',round(time.time()-t0,1))
