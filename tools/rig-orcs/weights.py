# Skin weights: every bone warms the skin nearest it and the warmth spreads along the surface; then cloth and armour get their own rules. WHO=... python3 weights.py <dir>
import numpy as np, scipy.sparse as sp, time, sys, os, subprocess
from scipy.sparse.linalg import splu
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from joints import *
D=sys.argv[1]; d=np.load(D+'/parts.npz'); W,T,Tl,PN=d['W'].astype(float),d['T'],d['Tl'],d['PN']; nW=len(W); t0=time.time(); NB=len(NAMES)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
body=(Tl==0)|(Tl==2); W.astype('f4').tofile(D+'/w.f32'); T[body].astype('u4').tofile(D+'/t.u32'); print(subprocess.run(['node',HERE+'/proxy.mjs',D,'180000'],capture_output=True,text=True).stdout.strip())
P=np.fromfile(D+'/px_pos.f32','f4').reshape(-1,3).astype(float); I=np.fromfile(D+'/px_idx.u32','u4').reshape(-1,3).astype(int); n=len(P)
part=np.zeros(nW,int); part[T[Tl==2].reshape(-1)]=2; part[T[Tl==0].reshape(-1)]=0; part[T[Tl==1].reshape(-1)]=1; part[T[Tl==3].reshape(-1)]=3
_,near0=cKDTree(W[body_pts:=np.unique(T[body])]).query(P); pp=part[body_pts[near0]]
def seg(p,a,c): e=c-a; t=np.clip(((p-a)@e)/(e@e),0,1); return np.linalg.norm(p-a-t[:,None]*e,axis=1)
RAD=dict(pelvis=.17,spine_01=.18,spine_02=.19,spine_03=.21,neck_01=.12,Head=.13,clavicle=.13,upperarm=.085,lowerarm=.065,hand=.05,thigh=.12,calf=.085,foot=.06,ball=.055); RAD.update(B.get('rad',{}))
bones=[q for q in NAMES if q!='root' and 'leaf' not in q and not q.startswith('cape') and not (q.endswith('_r') and '_0' in q)]
dist=np.full((n,len(bones)),9.); R=np.zeros(len(bones)); ch=dict(CH); ch['Head']=None
for i,q in enumerate(bones):
    a=np.array(J[q],float); k=q[:-2] if q[-2:] in ('_l','_r') else q; r=RAD.get(k,.016 if 'thumb' in q else .0145); R[i]=r
    if q=='Head': c=a+BR[IX['Head']]@KR[IX['Head']].T@np.array([0,.17,.02])
    elif q=='hand_r': c=SOCKET['at']
    elif q=='hand_l': c=(J['index_01_l']+J['ring_01_l'])/2
    else: c=np.array(J[ch[q]],float)
    if k in ('clavicle',): c=a+(c-a)*.8
    dist[:,i]=seg(P,a,c)/r
    if q=='pelvis': dist[:,i]=np.minimum(dist[:,i],seg(P,np.array(J['thigh_l']),np.array(J['thigh_r']))/r)
bi={q:i for i,q in enumerate(bones)}
def only(names,mask,cost=9.):
    for q in names: dist[~mask,bi[q]]=cost
ARM={s:[f'lowerarm_{s}',f'hand_{s}'] for s in 'lr'}; FNG=[q for q in bones if '_0' in q and q.endswith('_l')]
# where each limb may claim skin: the measured slices say where arms and legs hang free
for s,sg in (('l',1),('r',-1)):
    e,h,u=(np.array(J[f'{k}_{s}'],float) for k in ('lowerarm','hand','upperarm')); out=(P-np.array([(u[0]+e[0])/2-sg*.0,0,0]))[:,0]*sg
    only(ARM[s],(seg(P,e,h)<.13)&(P[:,0]*sg>abs(e[0])-.12) | (seg(P,h,h+(h-e)*.9)<.17)&(P[:,0]*sg>abs(h[0])-.11))
    only([f'thigh_{s}',f'calf_{s}',f'foot_{s}',f'ball_{s}'],(P[:,0]-B.get('mid',J['pelvis'][0]))*sg>-.01)
low=B['skirt'][0]; only(['calf_l','calf_r'],P[:,1]<low-.02); only(['foot_l','foot_r','ball_l','ball_r'],P[:,1]<J['calf_l'][1]-.12); only(['spine_02','spine_03','clavicle_l','clavicle_r','neck_01','Head','spine_01'],P[:,1]>-.12)
hl=np.array(J['hand_l'],float); fdir=(np.array(J['middle_01_l'],float)-hl); fdir/=np.linalg.norm(fdir); only(FNG,((P-hl)@fdir>.03)&(np.linalg.norm(P-hl,axis=1)<.32)&(P[:,0]>hl[0]-.12))
near=dist.min(1); own=dist<near[:,None]*1.02; p=own/own.sum(1,keepdims=True)
A=np.zeros(n); ii,jj,vv=[],[],[]
for k in range(3):
    i,j,l=I[:,k],I[:,(k+1)%3],I[:,(k+2)%3]; u=P[i]-P[l]; v=P[j]-P[l]; cr=np.linalg.norm(np.cross(u,v),axis=1)+1e-12; w=np.clip((u*v).sum(1)/cr,.02,20)/2; ii+=[i,j];jj+=[j,i];vv+=[w,w]; np.add.at(A,i,cr/6)
Lw=sp.csr_matrix((np.concatenate(vv),(np.concatenate(ii),np.concatenate(jj))),(n,n)); L=sp.diags(np.asarray(Lw.sum(1)).ravel())-Lw
rr=R[dist.argmin(1)]; H=1.3/(np.maximum(near,.6)*rr)**2; X=splu((L+sp.diags(A*H)+1e-9*sp.eye(n)).tocsc()).solve((A*H)[:,None]*p); X=np.maximum(X,0); X/=X.sum(1,keepdims=True); print('heat',round(time.time()-t0,1))
# stray scraps that hang in the air (fringe, straps the generator left loose) take the weights of the nearest real surface
_,cc=connected_components(Lw,directed=False); sz=np.bincount(cc); okp=sz[cc]>400; kd=cKDTree(P[okp]); _,q=kd.query(P[~okp]) if (~okp).any() else (0,np.zeros(0,int)); X[~okp]=X[np.where(okp)[0][q]] if (~okp).any() else X[~okp]; print('scraps',(~okp).sum(),'pieces',(sz>400).sum())
# ---- carry over to every point, from proxy points of the same part facing the same way
A1=np.zeros((nW,NB),np.float32); cols=[IX[q] for q in bones]; NP=np.zeros((n,3)); fn=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); [np.add.at(NP,I[:,q],fn) for q in range(3)]; NP/=np.linalg.norm(NP,axis=1)[:,None]+1e-12
for g in (0,2):
    a=np.where(part==g)[0]; b_=np.where(pp==g)[0]
    if not len(a) or not len(b_): continue
    dd,i=cKDTree(P[b_]).query(W[a],6,workers=-1); i=b_[i]; w=1/(dd+1e-4)**2; w*=np.clip(np.einsum('ij,ikj->ik',PN[a],NP[i])+.3,.02,1); w/=w.sum(1,keepdims=True); acc=np.zeros((len(a),len(cols)),np.float32)
    for q in range(6): acc+=(w[:,q,None]*X[i[:,q]]).astype(np.float32)
    A1[np.ix_(a,cols)]=acc
x,y,z=W.T
# ---- skirt: plates and mail hang from the belt and are carried by the thighs, more toward the hem
def skirt(A1):
    lo,hi=B['skirt']; mid=B.get('mid',J['pelvis'][0]); legs=[IX[q] for q in ('thigh_l','thigh_r','calf_l','calf_r')]; sk=(part==0)&(y>lo-.05)&(y<hi)&B['skirtmask'](W); r=ss(hi,lo,y)*B.get('hem',.72)*sk; side=ss(-.11,.11,x-mid); keep=ss(lo-.05,lo,y)*sk
    lower=A1[:,legs+[IX['pelvis'],IX['spine_01']]].sum(1); t=np.zeros_like(A1); t[:,IX['thigh_l']]=r*side; t[:,IX['thigh_r']]=r*(1-side); up=ss(.02,.17,y)*sk; t[:,IX['pelvis']]=(1-r)*(1-up*.8); t[:,IX['spine_01']]=(1-r)*up*.8
    k=keep[:,None]*lower[:,None]; o=A1.copy(); o[:,legs+[IX['pelvis'],IX['spine_01']]]*=(1-keep)[:,None]; return o+t.astype(np.float32)*k.astype(np.float32)
if 'skirtmask' in B: A1=skirt(A1)
# ---- the fist and what it holds are one stiff piece
wr=np.array(J['hand_r'],float); fa=wr-np.array(J['lowerarm_r'],float); fa/=np.linalg.norm(fa); s=(W-wr)@fa; nearw=(np.linalg.norm(W-SOCKET['at'],axis=1)<.17)&(x<B['fistx']); wp=B['weapon'](W) if 'weapon' in B else np.zeros(nW,bool); f=np.where(wp,1,np.where(nearw,ss(-.03,.03,s),0)); f=f*(part==0); 
arm_=A1[:,[IX[q] for q in ('hand_r','lowerarm_r')]].sum(1); A1*=(1-f)[:,None]; A1[:,IX['hand_r']]+=f; g=(~wp)&nearw&(f<1)&(part==0); mv=A1[g,IX['hand_r']]-f[g]; A1[g,IX['hand_r']]=f[g]; A1[g,IX['lowerarm_r']]+=np.maximum(mv,0); A1/=np.maximum(A1.sum(1,keepdims=True),1e-9)
# ---- the hanging cape
if NCAPE:
    c=part==2; top=c|((part==0)&B['capemask'](W)); ys=[p[1] for p in EX]; cp=[IX[f'cape_0{k+1}'] for k in range(NCAPE)]; t=np.zeros((nW,NB),np.float32); c1=ss(.24,.02,y); c2=ss(ys[1]+.09,ys[1]-.13,y); c3=ss(ys[2]+.10,ys[2]-.13,y); t[:,cp[0]]=c1*(1-c2); t[:,cp[1]]=c1*c2*(1-c3); t[:,cp[2]]=c1*c2*c3; k=(c1*top)[:,None].astype(np.float32); A1=A1*(1-k)+t*top[:,None]; A1[c&(y<-.3)]*=np.array([1. if q.startswith('cape') else 0. for q in NAMES],np.float32); A1/=np.maximum(A1.sum(1,keepdims=True),1e-9)
    # nothing of the cape answers to legs, belt or arms
    ban=[i for i,q in enumerate(NAMES) if q.startswith(('thigh','calf','pelvis','lowerarm','hand','spine_01'))]; A1[np.ix_(np.where(top&(z<-.24))[0],ban)]=0; A1/=np.maximum(A1.sum(1,keepdims=True),1e-9)
# ---- the head turns as one piece; only the neck under it twists
CC=d['C']; hue=CC/np.maximum(CC.sum(1,keepdims=True),1e-6); red=hue[:,0]-hue[:,1]; hy=B['chin']; hc=np.array(B['skull']); hr=np.linalg.norm((W-hc)*[1,.8,1],axis=1); hf=ss(hy-.015,hy+.02,y)*ss(B['skullr']+.03,B['skullr'],hr)*(part==0)*((red<.16)|(y>hy+.17)|(((W-hc)@yaw(B['face'][0])>.02)&(np.abs((W-hc)@yaw(B['face'][0]+90))<.08)&(red<.4))); print('head centre',hc.round(3)); A1=A1*(1-hf)[:,None].astype(np.float32); A1[:,IX['Head']]+=hf.astype(np.float32)
quiver=B['stiff'](W)&(part==0) if 'stiff' in B else np.zeros(nW,bool)
def edges(t): return np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0)
E=edges(T[body]); w=1/np.maximum(np.linalg.norm(W[E[:,0]]-W[E[:,1]],axis=1),5e-4); G=sp.csr_matrix((np.r_[w,w],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(nW,nW)).astype(np.float32); G=sp.diags((1/np.maximum(np.asarray(G.sum(1)).ravel(),1e-9)).astype(np.float32))@G
fing=((W-hl)@fdir>.06)&(np.linalg.norm(W-hl,axis=1)<.3); free=np.where(wp|(part==1)|(part==3),0,np.where(fing|(hf>.98),.12,.85)).astype(np.float32)[:,None]
use=np.where(A1.max(0)>0)[0]; Aa=A1[:,use]
def run(c):
    X=Aa[:,c].copy()
    for it in range(50): X=X+free*(G@X-X)
    return X
from multiprocessing import get_context
with get_context('fork').Pool(3) as pool: Aa=np.concatenate(pool.map(run,np.array_split(np.arange(len(use)),3)),1)
Aa[quiver]=0; Aa[quiver,list(use).index(IX['spine_03'])]=1
def fade(X): X=np.maximum(X-np.partition(X,-5,1)[:,-5][:,None],0); return X/np.maximum(X.sum(1,keepdims=True),1e-9)
fz=free*(~quiver)[:,None]
for rnd in range(6):
    Aa=fade(Aa)
    for it in range(12): Aa=Aa+fz*(G@Aa-Aa)
Aa=fade(Aa); A1=np.zeros((nW,NB),np.float32); A1[:,use]=Aa; A1[part==3]=0; A1[part==3,IX['spine_03']]=1; A1[part==1]=0; A1[part==1,IX['hand_r']]=1
bad=A1.sum(1)<.5; print('unset',bad.sum()); A1[bad,IX['spine_03']]=1
o=np.argsort(-A1,1)[:,:4]; w4=np.take_along_axis(A1,o,1); print('four bones hold: least',w4.sum(1).min().round(3)); w4/=w4.sum(1,keepdims=True); np.savez(D+'/skin.npz',J=o.astype(np.uint8),W4=w4.astype(np.float32)); print('done',round(time.time()-t0,1))
