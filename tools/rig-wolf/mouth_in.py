# inside of the mouth (hidden while it is shut) + everything the packer needs
import numpy as np, json
from collections import defaultdict
from joints import *
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
d=np.load('skin.npz'); V,T,vs,twin,Jn,W4=(d[k] for k in ('V','T2','vs','twin','J','W4')); n=len(V); HI,JI=NAMES.index('head'),NAMES.index('jaw')
jw=((Jn==JI)*W4).sum(1); T0=np.load('base.npz')['T']; key=lambda t:(np.concatenate([t[:,0]*2000000+t[:,1],t[:,1]*2000000+t[:,2],t[:,2]*2000000+t[:,0]]).astype(np.int64))
T=T.astype(np.int64); k=key(T); rev=(k%2000000)*2000000+k//2000000; op=k[~np.isin(k,rev)]; k0=key(T0.astype(np.int64)); r0=(k0%2000000)*2000000+k0//2000000; was=set(k0[~np.isin(k0,r0)].tolist())
bd=[(int(x//2000000),int(x%2000000)) for x in op]; tw=lambda e:(int(twin[e[0]])*2000000+int(twin[e[1]])); bd=[e for e in bd if tw(e) not in was]; nx=defaultdict(list); [nx[a].append(c) for a,c in bd]
loops=[]
while nx:
    a=next(iter(nx)); lp=[a]
    while True:
        q=nx.get(lp[-1])
        if not q: break
        c=q.pop(); 
        if not q: del nx[lp[-1]]
        if c==lp[0]: break
        if c in lp: i=lp.index(c); loops.append(lp[i:]); lp=lp[:i+1]; continue
        lp.append(c)
    loops.append(lp)
loops.sort(key=len,reverse=True); print('rings',[len(l) for l in loops][:8]); L=np.array(loops[0]); p=V-HO; s,l,y=p@HF,p@HL,V[:,1]
shared=np.where(np.bincount(twin,minlength=n)[twin[L]]==1)[0]; ends=[shared[np.argmin(l[L[shared]])],shared[np.argmax(l[L[shared]])]]; print('corners',[(s[L[i]].round(3),l[L[i]].round(3),y[L[i]].round(3)) for i in ends])
a,b=sorted(ends); A,B=L[a:b+1],np.r_[L[b:],L[:a+1]]; 
def resample(ch,m):  # keep every ring point: the patch must meet the lips exactly
    return ch
PV,PN,PC,PJ,PT=[],[],[],[],[]; base=0
def emit(P,T_,C,J): 
    global base
    P=np.array(P); T_=np.array(T_); f=np.cross(P[T_[:,1]]-P[T_[:,0]],P[T_[:,2]]-P[T_[:,0]]); N=np.zeros_like(P); [np.add.at(N,T_[:,q],f) for q in range(3)]; N/=np.linalg.norm(N,axis=1)[:,None]+1e-12; PV.append(P); PN.append(N); PC.append(np.array(C)); PJ.append(np.array(J)); PT.append(T_+base); base+=len(P)
lip,gum,flesh=np.array([.018,.012,.011]),np.array([.10,.035,.035]),np.array([.30,.095,.085]); K=12; rows={}
LS=[-.075,-.063,-.05,-.04,-.018,.008,.034,.046,.06]; LY=[.150,.143,.134,.132,.118,.096,.085,.082,.082]; line=lambda x: np.interp(x,LS,LY)
for ch in (A,B):
    low=vs[ch].mean()>.4; S0,L0,Y0=s[ch],l[ch],y[ch]; P=[];C=[];J=[]
    for q in range(K+1):
        v=q/K; e=np.sin(v*np.pi/2); sc=np.where(S0>-.01,S0+(-.02-S0)*v**1.5,S0); lc=L0*(1-v); arch=(-.010 if low else .020)*np.sin(min(1,v*1.6)*np.pi/2); yc=Y0+(line(sc)-Y0)*ss(0,.6,v)+arch*min(1,v*3)
        P.append(HO+np.outer(sc,HF)+np.outer(lc,HL)+np.stack([0*sc,yc-HO[1],0*sc],1)); C.append(np.tile(lip+(gum-lip)*min(1,v*4)+(flesh-gum)*np.clip(v*2-.4,0,1),(len(ch),1))); tgt=ss(-.062,-.02,sc) if low else 1-ss(-.066,-.045,sc); tgt=.5+.5*tgt if low else .5*tgt; J.append(jw[ch]+(tgt-jw[ch])*ss(0,.35,v))
    m=len(ch); P=np.concatenate(P); g=lambda q,i:q*m+i; T_=[]
    for q in range(K):
        for i in range(m-1): T_+=[(g(q,i),g(q+1,i),g(q,i+1)),(g(q,i+1),g(q+1,i),g(q+1,i+1))]
    T_=np.array(T_)[:,::-1]; f=np.cross(P[T_[:,1]]-P[T_[:,0]],P[T_[:,2]]-P[T_[:,0]])[:,1].sum()
    if (f<0)==low: T_=T_[:,::-1]
    emit(P,T_,np.concatenate(C),np.concatenate(J)); rows['low' if low else 'up']=(P.reshape(K+1,m,3),np.concatenate(J).reshape(K+1,m))
# throat: join the two sheets' back rows (corner -> middle -> corner), bulging backwards
def back(r): P,J=r; l0=(P[0,0]-HO)@HL; f=P[:,0],J[:,0]; g=P[:,-1],J[:,-1]; x=[f,g] if l0<0 else [g,f]; return np.concatenate([x[0][0],x[1][0][::-1]]),np.concatenate([x[0][1],x[1][1][::-1]])
u,ju=back(rows['up']); w,jl=back(rows['low']); R=[];JR=[]; Z=6
for q in range(Z+1): v=q/Z; R.append(u+(w-u)*v-np.outer(np.sin(v*np.pi)*.03*np.linspace(0,1,len(u))*np.linspace(1,0,len(u))*4,HF)); JR.append(ju+(jl-ju)*v)
m=len(u); T_=[]
for q in range(Z):
    for i in range(m-1): T_+=[(q*m+i,(q+1)*m+i,q*m+i+1),(q*m+i+1,(q+1)*m+i,(q+1)*m+i+1)]
R=np.concatenate(R); T_=np.array(T_); f=(np.cross(R[T_[:,1]]-R[T_[:,0]],R[T_[:,2]]-R[T_[:,0]])@HF).sum(); T_=T_ if f>0 else T_[:,::-1]; emit(R,T_,np.tile(flesh*.35,(len(R),1)),np.concatenate(JR))
H=lambda s_,l_,y_: HO+HF*s_+HL*l_+np.array([0,y_-HO[1],0])
def tooth(s0,l0,y0,h,r,bend,jawed,flat=1.):
    P=[];C=[];T_=[]; R_=8; S_=5
    for q in range(S_+1):
        v=q/S_; rr=r*(1-v)**.75*(1 if v else 1.05)+.0003
        for i in range(R_): t=2*np.pi*i/R_; P.append(H(s0-bend*v*v+np.cos(t)*rr,l0+np.sin(t)*rr*flat,y0+h*v)); C.append(np.array([.42,.30,.17])*(1-v)+np.array([.80,.72,.56])*v if q<2 else [.80,.72,.56])
    for q in range(S_):
        for i in range(R_): a,b_=q*R_+i,q*R_+(i+1)%R_; T_+=[(a,b_,a+R_),(b_,b_+R_,a+R_)]
    T_=np.array(T_); P=np.array(P); c=P.mean(0); f=np.cross(P[T_[:,1]]-P[T_[:,0]],P[T_[:,2]]-P[T_[:,0]]); 
    if ((P[T_].mean(1)-c)*f).sum()<0: T_=T_[:,::-1]
    emit(P,T_,C,np.full(len(P),float(jawed)))
for g_ in (1,-1):
    tooth(.034,.0235*g_,line(.034)+.014,-.023,.005,.005,0); tooth(.0305,.0200*g_,line(.0305)-.012,.021,.0044,.004,1)
    for i,l_ in enumerate((.0045,.0125,.019)): tooth(.0475-.004*i,l_*.9*g_,line(.05)+.014,-.0095,.0031,.001,0); tooth(.036-.003*i,l_*.72*g_,line(.04)-.011,.008,.0026,.001,1)
    for i,(s_,h_,r_) in enumerate(((.020,.008,.004),(.006,.010,.005),(-.010,.013,.0065),(-.026,.010,.006),(-.040,.007,.005))): tooth(s_,(.030+.001*i)*g_,line(s_)+.009,-h_-.003,r_,.001,0,.5); tooth(s_-.004,(.0255+.001*i)*g_,line(s_)-.009,h_,r_*.9,.001,1,.5)
# tongue
P=[];C=[];T_=[]; A_,B_=18,12
for i in range(A_+1):
    v=i/A_; sc=-.062+.092*v; hw=.0175*np.sqrt(max(0,1-max(0,(v-.72)/.28)**2))+.0006
    for q in range(B_): t=2*np.pi*q/B_; P.append(H(sc,np.cos(t)*hw,line(sc)-.0085+.0035*np.sin(t)*(1+.4*(v<.5))-.0022*(np.cos(t)**2<.15)*(np.sin(t)>0))); C.append([.42,.13,.12])
for i in range(A_):
    for q in range(B_): a,b_=i*B_+q,i*B_+(q+1)%B_; T_+=[(a,b_,a+B_),(b_,b_+B_,a+B_)]
T_=np.array(T_); P=np.array(P); f=np.cross(P[T_[:,1]]-P[T_[:,0]],P[T_[:,2]]-P[T_[:,0]]); T_=T_ if ((P[T_].mean(1)-P.mean(0))*f).sum()>0 else T_[:,::-1]; emit(P,T_,C,.5+.5*ss(-.062,-.03,(P-HO)@HF))
P,N_,C,J,Tm=(np.concatenate(z) for z in (PV,PN,PC,PJ,PT)); print('mouth',len(P),'verts',len(Tm),'tris')
# ---- pack
weld=np.fromfile('weld.u32','u4').astype(int); P0=np.fromfile('pos.f32','f4').reshape(-1,3); N0=np.fromfile('nrm.f32','f4').reshape(-1,3); U0=np.fromfile('uv.f32','f4').reshape(-1,2); I0=np.fromfile('idx.u32','u4').reshape(-1,3).astype(int)
fl=I0.ravel(); vk=T.ravel(); key2=fl.astype(np.int64)*4000000+vk; uq,inv=np.unique(key2,return_inverse=True); src=uq//4000000; sk=uq%4000000
# normals into the rest stance are done by the skin itself
out=dict(pos=P0[src].astype('f4'),nrm=N0[src].astype('f4'),uv=U0[src].astype('f4'),idx=inv.astype('u4'),jnt=Jn[sk].astype('u1'),wgt=W4[sk].astype('f4'),ppos=P.astype('f4'),pnrm=N_.astype('f4'),pcol=C.astype('f4'),pidx=Tm.astype('u4'),pjnt=np.tile([HI,JI,0,0],(len(P),1)).astype('u1'),pwgt=np.stack([1-J,J,0*J,0*J],1).astype('f4'))
for k_,v in out.items(): np.ascontiguousarray(v).tofile(f'pack/{k_}.bin')
G=np.array([0,G0,0]); ib=[]
for q in NAMES: m4=np.eye(4); m4[:3,:3]=S*R_[q].T; m4[:3,3]=-m4[:3,:3]@M[q]; ib.append(m4.T.ravel().tolist())
t=[((Q[q]-(Q[PAR[q]] if PAR[q] else G))*S).tolist() for q in NAMES]
json.dump({'names':NAMES,'parent':[NAMES.index(PAR[q]) if PAR[q] else -1 for q in NAMES],'t':t,'r':[[0,0,0,1]]*len(NAMES),'ib':ib,'bind':[(R_[q].tolist(),M[q].tolist()) for q in NAMES],'S':S},open('pack/rig.json','w')); print('verts',len(src))
