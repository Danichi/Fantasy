import numpy as np, scipy.sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import Delaunay
from matplotlib.path import Path
from joints import *
d=np.load('skin.npz'); b=np.load('base.npz'); V,T,vs,twin,Jn,W4=d['V'],d['T2'],d['vs'],d['twin'],d['J'],d['W4']; N=b['N'][twin]; C=b['C'][twin]; n=len(V)
A=np.zeros((n,65),np.float32); np.put_along_axis(A,Jn.astype(int),W4,1)
e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]).astype(np.int64); k=e[:,0]*n+e[:,1]; rk=e[:,1]*n+e[:,0]; uk0,c0=np.unique(np.minimum(k,rk),return_inverse=True); sg=np.where(e[:,0]<e[:,1],1,-1); sg[e[:,0]==e[:,1]]=0; net=np.bincount(c0,sg)
T0=b['T'].astype(np.int64); e0=np.concatenate([T0[:,[0,1]],T0[:,[1,2]],T0[:,[2,0]]]); lo,hi=np.minimum(e0[:,0],e0[:,1]),np.maximum(e0[:,0],e0[:,1]); u1,i1=np.unique(lo*n+hi,return_inverse=True); n0=np.bincount(i1,np.where(e0[:,0]<e0[:,1],1,np.where(e0[:,0]>e0[:,1],-1,0)))
bd=[]
for i in np.where(net!=0)[0]:
    a_,b_=int(uk0[i]//n),int(uk0[i]%n); bd+=[(a_,b_) if net[i]>0 else (b_,a_)]*int(abs(net[i]))
bd=np.array(bd); print('open edges',len(bd),'open in the original',int((n0!=0).sum()))
from collections import defaultdict
nx=defaultdict(list)
for a,c in bd: nx[a].append(c)
loops=[]
while nx:
    a=next(iter(nx)); lp=[a]; 
    while True:
        q=nx.get(lp[-1])
        if not q: print('open chain of',len(lp)); break
        c=q.pop(); 
        if not q: del nx[lp[-1]]
        if c==lp[0]: break
        if c in lp: # pinch: take the small ring off as its own loop
            i=lp.index(c); loops.append(lp[i:]); lp=lp[:i+1]; continue
        lp.append(c)
    loops.append(lp)
loops=[l for l in loops if len(l)>=3]; 
for l in loops:
    if len(l)>12: print(len(l),'sides',np.bincount(vs[l],minlength=3),V[l].min(0).round(3),V[l].max(0).round(3))
PV,PN,PC,PW,PT=[],[],[],[],[]; base=0
from mapbox_earcut import triangulate_float64
def earcut(Q): return np.array(triangulate_float64(Q,np.array([len(Q)],dtype=np.uint32))).reshape(-1,3).astype(int)
AX=A
# colour for the patches comes from a little way back from the seam, where the texture is clean
EE=np.unique(np.sort(e,1),axis=0); GA=sp.csr_matrix((np.ones(2*len(EE)),(np.r_[EE[:,0],EE[:,1]],np.r_[EE[:,1],EE[:,0]])),(n,n)); f=np.zeros(n); f[np.unique(bd)]=1; near=f.copy(); q=f.copy()
for it in range(12):
    q=((GA@q)>0).astype(float)
    if it==4: near=q.copy()
band=(q>0)&(near==0); num=np.where(band[:,None],C,0.); den=band.astype(float); GN=GA+sp.eye(n)
zone=q>0; gz=GN[zone][:,zone]; nz,dz=num[zone],den[zone]
for it in range(60): nz=gz@nz; dz=gz@dz; k_=dz.max(); nz/=k_; dz/=k_
CS=C.copy(); CS[zone]=nz/np.maximum(dz,1e-12)[:,None]
def axis(k,y):
    if k==1: ys=[.23,.28,.32,.36,.42]; a=[[.275,-.10],[.262,-.110],[.255,-.120],[.249,-.121],[.245,-.115]]
    else: ys=[-.06,0,.04,.08,.12,.16,.2,.24,.28,.36]; a=[[-.255,.14],[-.260,.137],[-.272,.126],[-.277,.110],[-.281,.092],[-.277,.076],[-.272,.066],[-.271,.058],[-.270,.044],[-.262,.018]]
    a=np.array(a); return np.stack([np.interp(y,ys,a[:,0]),np.interp(y,ys,a[:,1])],1)
def ring_tris(P):  # least-area triangulation of a closed ring in space: every edge of the ring is used
    m=len(P); D=np.zeros((m,m)); K_=np.zeros((m,m),int)
    for L in range(2,m):
        for i in range(0,m-L):
            j=i+L; k=np.arange(i+1,j); c=np.cross(P[k]-P[i],P[j]-P[i]); v=D[i,k]+D[k,j]+np.sqrt((c*c).sum(1)); q=v.argmin(); D[i,j]=v[q]; K_[i,j]=k[q]
    out=[]; st=[(0,m-1)]
    while st:
        i,j=st.pop()
        if j-i<2: continue
        k=K_[i,j]; out.append((i,k,j)); st+=[(i,k),(k,j)]
    return out
nbr=GA.tolil().rows
def fill(l,mode):
    global base
    l=np.array(l); P0=V[l]; nb=len(l); h=.0042; pts=[p for p in P0]; G2=set((min(i,(i+1)%nb),max(i,(i+1)%nb)) for i in range(nb))
    import heapq
    adj=defaultdict(set); tris=dict(enumerate(ring_tris(P0))); nid=len(tris)
    for i,q in tris.items():
        for j in range(3): adj[tuple(sorted((q[j],q[(j+1)%3])))].add(i)
    L2=lambda ed: float(np.linalg.norm(pts[ed[0]]-pts[ed[1]])); h=max(h,1.3*max(L2(x_) for x_ in G2))
    hp=[(-L2(ed),ed) for ed in adj if ed not in G2]; heapq.heapify(hp)
    while hp:
        ln,ed=heapq.heappop(hp)
        if -ln<h: break
        if not adj.get(ed): continue
        mi=len(pts); pts.append((pts[ed[0]]+pts[ed[1]])/2)
        for i in list(adj[ed]):
            q=tris.pop(i)
            for j in range(3): adj[tuple(sorted((q[j],q[(j+1)%3])))].discard(i)
            for old in ed:
                r_=tuple(mi if v==old else v for v in q); tris[nid]=r_
                for j in range(3):
                    e_=tuple(sorted((r_[j],r_[(j+1)%3])))
                    if not adj.get(e_) and e_ not in G2: heapq.heappush(hp,(-L2(e_),e_))
                    adj[e_].add(nid)
                nid+=1
        del adj[ed]
    t=np.array(list(tris.values())); m=len(pts)
    if m>nb:
        def graph(tt,mm):
            E=np.unique(np.sort(np.concatenate([tt[:,[0,1]],tt[:,[1,2]],tt[:,[2,0]]]),1),axis=0); return E
        E=graph(t,m); lap=lambda E_,M: (lambda G: sp.diags(np.asarray(G.sum(1)).ravel()+1e-9)-G)(sp.csr_matrix((np.ones(2*len(E_)),(np.r_[E_[:,0],E_[:,1]],np.r_[E_[:,1],E_[:,0]])),(M,M)))
        Lp=lap(E,m); solve=lambda B: np.asarray(spsolve(Lp[nb:,nb:].tocsc(),-(Lp[nb:,:nb]@B))).reshape(m-nb,-1)
        # shape: carry on the slope of the surface around the hole (the ring's own neighbours are held)
        ex={}; E3=[]
        for i,v in enumerate(l):
            if v>=n: continue
            for q in nbr[v]:
                if vs[q]==vs[v] and q not in lset: ex.setdefault(q,m+len(ex)); E3.append((i,ex[q]))
        M=m+len(ex); EA=np.concatenate([E,np.array(E3).reshape(-1,2)]).astype(int); LB=lap(EA,M); LB=sp.diags(1/np.maximum(LB.diagonal(),1))@LB
        fx=np.r_[np.arange(nb),np.arange(m,M)]; fr=np.arange(nb,m); X_=np.concatenate([P0,V[list(ex)]]) if ex else P0
        rows=np.arange(m); A1=LB[rows]; sol=spsolve((A1[:,fr].T@A1[:,fr]+1e-9*sp.eye(len(fr))).tocsc(),-(A1[:,fr].T@(A1[:,fx]@X_))); Pi=np.asarray(sol).reshape(-1,3)
        flat=solve(P0); lim=.03; dv=Pi-flat; dn=np.linalg.norm(dv,axis=1,keepdims=True); Pi=flat+dv*np.minimum(1,lim/np.maximum(dn,1e-9))
        Ci=solve(CS[l]); use=np.where(AX[l].max(0)>0)[0]; Wi=np.zeros((m-nb,65)); Wi[:,use]=solve(AX[l][:,use])
    else: Pi=np.zeros((0,3)); Ci=np.zeros((0,3)); Wi=np.zeros((0,65))
    P=np.concatenate([P0,Pi]); s0=0; ed={(l_,(l_+1)%nb) for l_ in range(nb)}
    for q in t:
        for a_,b_ in ((q[0],q[1]),(q[1],q[2]),(q[2],q[0])): s0+=((b_,a_) in ed)-((a_,b_) in ed)
    if s0<0: t=t[:,::-1]
    f=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]); vn=np.zeros((m,3)); [np.add.at(vn,t[:,i],f) for i in range(3)]; vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-12
    vn[:nb]=N[l]
    if nb>12: print(' filled',nb,'inside points',m-nb,'tris',len(t),'edges met',abs(s0),'bulge max',np.abs(dn).max().round(4) if m>nb else '')
    PV.append(P); PN.append(vn); PC.append(np.concatenate([CS[l],Ci])); PW.append(np.concatenate([AX[l],Wi])); PT.append(t+base); base+=m
lset=set(int(v) for v in np.unique(bd))
for l in loops:
    s=vs[l]; big=len(l)>120; k=s.max()
    if k==1 and (s==0).any() or (k==0 and big and V[l][:,0].mean()>0):
        # the left slit: one ring made of the arm's edge and the body's edge
        arm=[v for v in l if vs[v]==1]; 
        l=np.array(l); a=vs[l]==1; i=np.where(a&~np.roll(a,1))[0]; print('slit runs',len(i))
        i=i[0]; l=np.roll(l,-i); a=np.roll(a,-i); m=a.sum(); p,q=l[-1],l[m]; s_=np.linspace(0,1,34)[1:-1][:,None]; mid=V[p]+(V[q]-V[p])*s_; mid[:,1]+=.004*np.sin(np.pi*s_[:,0]); base_n=len(V); ids=np.arange(base_n,base_n+32)
        V=np.concatenate([V,mid]); lerp=lambda X: np.concatenate([X,X[p]+(X[q]-X[p])*s_]); N=lerp(N); C=lerp(C); CS=lerp(CS); AX=lerp(AX)
        fill(np.r_[l[-1:],l[:m],l[m:m+1],ids[::-1]],1); fill(np.r_[l[m:],ids],0)
    elif k and big: fill(l,int(k))
    else: fill(l,0)
PV,PN,PC,PW,PT=map(np.concatenate,(PV,PN,PC,PW,PT)); o=np.argsort(-PW,1)[:,:4]; w=np.take_along_axis(PW,o,1); w/=w.sum(1,keepdims=True)
np.savez('patch.npz',V=PV,N=PN,C=PC,J=o.astype(np.uint8),W=w.astype(np.float32),T=PT); print('patch verts',len(PV),'tris',len(PT))
# ---- everything the packer needs, on the file's own vertices
weld=np.fromfile('weld.u32','u4').astype(np.int64); P0=np.fromfile('pos.f32','f4').reshape(-1,3); N0=np.fromfile('nrm.f32','f4').reshape(-1,3); U0=np.fromfile('uv.f32','f4').reshape(-1,2); I0=np.fromfile('idx.u32','u4').reshape(-1,3).astype(np.int64)
want=T.reshape(-1); have=weld[I0].reshape(-1); fl=I0.reshape(-1).copy(); mv=want!=have; key=fl[mv]*(n+1)+want[mv]; uk,inv=np.unique(key,return_inverse=True); fl[mv]=len(P0)+inv; src=np.r_[np.arange(len(P0)),uk//(n+1)]; sk=np.r_[weld,uk%(n+1)]
out={'pos':P0[src],'nrm':N0[src],'uv':U0[src],'idx':fl.astype('u4'),'jnt':Jn[sk].astype('u1'),'wgt':W4[sk].astype('f4'),'ppos':PV.astype('f4'),'pnrm':PN.astype('f4'),'pcol':np.clip(PC,0,1).astype('f4')**2.2,'pjnt':o.astype('u1'),'pwgt':w.astype('f4'),'pidx':PT.astype('u4')}
import os; os.makedirs('pack',exist_ok=True)
for k_,v in out.items(): np.ascontiguousarray(v).tofile(f'pack/{k_}.bin')
ib=np.zeros((65,16),'f4')
for i in range(65):
    M=np.eye(4); M[:3,:3]=BR[i]/S; M[:3,3]=P[i] if P.shape==(65,3) else 0; ib[i]=np.linalg.inv(M).T.ravel()
json.dump({'names':NAMES,'parent':PAR,'t':LT.tolist(),'r':LQ,'ib':ib.tolist(),'bind':[(BR[i].tolist(),np.array(J[NAMES[i]],float).tolist()) for i in range(65)],'S':S},open('pack/rig.json','w')); print('verts',len(src),'tris',len(fl)//3)
