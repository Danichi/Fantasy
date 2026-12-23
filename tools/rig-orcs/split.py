# Splits the mesh along the seams cut.py found (none for the plain orc), closes every opening, and writes the parts. WHO=... python3 split.py <src> <out>
import numpy as np, scipy.sparse as sp, sys, os, json
from scipy.sparse.csgraph import connected_components
from collections import defaultdict
from joints import *
src,out=sys.argv[1:3]; b=np.load(src+'/base.npz'); W,T,C,tc=b['W'].astype(float),b['T'].astype(np.int64),b['C'].astype(float),b['tc'].astype(float); n=len(W); m=len(T)
rd=lambda f,d,k: np.fromfile(f'{src}/{f}',d).reshape(-1,k); I0=rd('idx.u32','u4',3).astype(np.int64); P0,N0,U0=rd('pos.f32','f4',3),rd('nrm.f32','f4',3),rd('uv.f32','f4',2); assert len(I0)==m
turn=np.radians(B['turn']); Ry=np.array([[np.cos(turn),0,np.sin(turn)],[0,1,0],[-np.sin(turn),0,np.cos(turn)]]); W=W@Ry.T; P0=P0@Ry.T; N0=N0@Ry.T
have=os.path.exists(out+'/label.npz'); lab=np.zeros(m,np.uint8); T2=T.copy(); hal=[]
if have:
    L=np.load(out+'/label.npz'); lab,seam,EF,EV=L['lab'],L['seam'],L['EF'],L['EV']
    # little islands join what surrounds them
    q=~seam; q&=~((lab[EF[:,0]]!=lab[EF[:,1]])&False); k,c=connected_components(sp.csr_matrix((np.ones(q.sum()),(EF[q,0],EF[q,1])),(m,m)),directed=False); sz=np.bincount(c); small=np.where(sz<1500)[0]; print('pieces',np.sort(sz)[::-1][:8],'islands',len(small))
    s2=seam.copy(); a,d=EF[seam].T
    for i in small:
        h=(c[a]==i)|(c[d]==i); 
        if h.any(): o=np.where(c[a[h]]==i,lab[d[h]],lab[a[h]]); lab[c==i]=np.bincount(o).argmax(); s2[np.where(seam)[0][h]]=False
    seam=s2; EFs,EVs=EF[seam],EV[seam]; sv=np.unique(EVs); isv=np.zeros(n,bool); isv[sv]=True
    # corners at a seam point fall into fans; each fan gets its own copy of the point
    corner=lambda f,v: f*3+(T[f]==v[:,None]).argmax(1); e=~seam&(isv[EV].any(1)); r,c_=[],[]
    for s in (0,1): v=EV[e,s]; r.append(corner(EF[e,0],v)); c_.append(corner(EF[e,1],v))
    k,cc=connected_components(sp.csr_matrix((np.ones(2*e.sum()),(np.concatenate(r),np.concatenate(c_))),(3*m,3*m)),directed=False); fl=T.reshape(-1); at=np.where(isv[fl])[0]; key=fl[at]*(k+1)+cc[at]; u,i1,inv=np.unique(key,return_index=True,return_inverse=True); own=fl[at][i1]; first=np.r_[True,own[1:]!=own[:-1]]; nid=np.where(first,own,0); nid[~first]=n+np.arange((~first).sum()); T2=T2.reshape(-1); T2[at]=nid[inv]; T2=T2.reshape(-1,3); W=np.concatenate([W,W[own[~first]]]); C=np.concatenate([C,C[own[~first]]]); print('new points',(~first).sum())
    for s in (0,1):
        f=EFs[:,s]; t=T[f]; k0=np.where((t==EVs[:,:1]).any(1),(t==EVs[:,:1]).argmax(1),-1); k1=(t==EVs[:,1:2]).argmax(1); fw=(k0+1)%3==k1; i=np.where(fw,k0,k1); j=(i+1)%3; g=np.arange(len(f)); hal+=list(zip(T2[f][g,j].tolist(),T2[f][g,i].tolist(),lab[f].tolist()))   # reversed: the direction the patch runs
N=np.zeros((len(W),3)); f=np.cross(W[T2[:,1]]-W[T2[:,0]],W[T2[:,2]]-W[T2[:,0]]); [np.add.at(N,T2[:,k],f) for k in range(3)]; N/=np.linalg.norm(N,axis=1)[:,None]+1e-15
# trace the openings, part by part
def ring_tris(P):
    P=np.asarray(P); m=len(P); D=np.zeros((m,m)); K_=np.zeros((m,m),np.int32)
    for L in range(2,m):
        for i in range(0,m-L):
            j=i+L; k=np.arange(i+1,j) if L<60 else np.unique(np.r_[np.arange(i+1,j,max(1,L//60)),i+1,j-1]); c=np.cross(P[k]-P[i],P[j]-P[i]); v=D[i,k]+D[k,j]+np.sqrt((c*c).sum(1)); q=v.argmin(); D[i,j]=v[q]; K_[i,j]=k[q]
    o=[]; st=[(0,m-1)]
    while st:
        i,j=st.pop()
        if j-i<2: continue
        k=K_[i,j]; o.append((i,k,j)); st+=[(i,k),(k,j)]
    return np.array(o)
loops=[]
for l in np.unique([h[2] for h in hal]) if hal else []:
    nx=defaultdict(list); inn=defaultdict(int)
    for a,c,q in hal:
        if q==l: nx[a].append(c); inn[c]+=1
    while nx:
        st=[a for a in nx if len(nx[a])>inn[a]]; a=st[0] if st else next(iter(nx)); lp=[a]
        while nx.get(lp[-1]):
            c=nx[lp[-1]].pop(); inn[c]-=1
            if not nx[lp[-1]]: del nx[lp[-1]]
            if c in lp: i=lp.index(c); loops.append((l,lp[i:])); lp=lp[:i+1]; continue
            lp.append(c)
        if len(lp)>2: loops.append((l,lp))
loops=[(l,q) for l,q in loops if len(q)>2]; loops.sort(key=lambda q:-len(q[1]))
for l,q in loops[:12]: print('opening on part',l,len(q),'sides',W[q].min(0).round(2),W[q].max(0).round(2),'chord',np.linalg.norm(W[q[0]]-W[q[-1]]).round(3))
def thin(q,mx=420):   # long rings: patch from every other point (the patch lies hidden behind the edge)
    return q if len(q)<=mx else [q[i] for i in np.unique(np.linspace(0,len(q)-1,mx).astype(int))]
from multiprocessing import Pool
work=[(l,thin(q)) for l,q in loops if not (l==1 and len(q)>40)]
with Pool(4) as p: tris=p.map(ring_tris,[W[q] for _,q in work],chunksize=1)
uvc=np.zeros((len(W),2)); uvc[T2.reshape(-1)]=np.repeat(U0[I0].mean(1),3,0); FCx=np.zeros((len(W),3)); FCx[T2.reshape(-1)]=np.repeat(tc,3,0)
# final vertex table: (file vertex, point)
key=I0.reshape(-1)*len(W)+T2.reshape(-1); u,inv=np.unique(key,return_inverse=True); fv,pt=u//len(W),u%len(W); F=inv.reshape(-1,3); VP,VN,VU,VS=[P0[fv]],[N0[fv]],[U0[fv]],[pt]; base=len(fv); FF,FL=[F],[lab]; nP=len(W); addW=[]
for (l,q),t in zip(work,tris):
    if not len(t): continue
    q=np.array(q); P=W[q]; fn=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]]); vn=np.zeros((len(q),3)); [np.add.at(vn,t[:,k],fn) for k in range(3)]; g=fn.sum(0); vn+=g*1e-6; vn/=np.linalg.norm(vn,axis=1)[:,None]+1e-15
    lum=FCx[q].sum(1); pick=q[np.argsort(lum)[int(len(q)*(.35 if l==2 else .5))]]; VP.append(P); VN.append(vn); VU.append(np.repeat(uvc[pick][None],len(q),0)); VS.append(q); FF.append(t+base); FL.append(np.full(len(t),l,np.uint8)); base+=len(q)
if have:   # the length of handle his fist hides: a plain wrapped rod between the two visible ends
    at,A=SOCKET['at'],SOCKET['frame'][:,1]; ends=[q for l,q in loops if l==1 and len(q)>40][:2]; cs=[W[q].mean(0) for q in ends]; s=[(c-at)@A for c in cs]; print('handle ends',[(c.round(3).tolist(),round(x,3)) for c,x in zip(cs,s)])
    hh=C/np.maximum(C.sum(1,keepdims=True),1e-6); on=np.zeros(len(W),bool); on[T2[lab==1].reshape(-1)]=True; red_=on&(hh[:,0]-hh[:,1]>.2)
    ax=np.array([-.335,-.165,.045])-np.array([-.53,.07,-.10]); L0=np.linalg.norm(ax); ax/=L0; o0=np.array([-.53,.07,-.10])
    for it in range(4):   # centre of the visible wrap at both ends, read square to the line between them
        t=(W-o0)@ax; r=np.linalg.norm(W-o0-t[:,None]*ax,axis=1); g=red_&(r<.042)&~((W[:,0]<-.5)&(W[:,1]<.045)); mid=lambda a,b: (lambda q:(q.min(0)+q.max(0))/2)(W[g&(t>a)&(t<b)]); c0,c1=mid(.05,.075),mid(L0-.075,L0-.055); ax=(c1-c0)/np.linalg.norm(c1-c0); o0=c0-ax*.0625; L0=np.linalg.norm(c1-c0)+.1275
    h=np.linalg.norm(c1-c0); t=(W-c0)@ax; r=np.linalg.norm(W-c0-t[:,None]*ax,axis=1); rad=float(np.median(r[red_&(r<.042)&(t>-.01)&(t<.012)]))-.0015; print('handle',c0.round(3),c1.round(3),'radius',rad,'line',ax.round(3))
    X=np.cross(ax,[0,0,1.]); X/=np.linalg.norm(X); Y=np.cross(ax,X); ts=np.linspace(-.012,h+.012,30); th=np.linspace(0,2*np.pi,17)[:-1]
    cand=np.where(red_&(r<.05)&(np.abs(t-h/2)<h/2+.03)&(FCx[:,0]-1.9*FCx[:,1]>.05))[0]; q=cand[np.argsort(FCx[cand].sum(1))]; pick,dark=q[int(len(q)*.6)],q[int(len(q)*.15)]; print('colours',FCx[pick].round(2),FCx[dark].round(2))
    P=[];NN=[];UU=[]
    for i,t in enumerate(ts):
        for j,a in enumerate(th): d=np.cos(a)*X+np.sin(a)*Y; wrap=(i+j)%4==0 or (i-j)%4==0; P.append(c0+ax*t+d*(rad+(.0 if wrap else .0022))); NN.append(d); UU.append(uvc[pick])
    t=[]
    for i in range(len(ts)-1):
        for j in range(16): a_,b_,c_,d_=i*16+j,i*16+(j+1)%16,(i+1)*16+j,(i+1)*16+(j+1)%16; t+=[(a_,b_,c_),(b_,d_,c_)]
    t=np.array(t); P=np.array(P); f=np.cross(P[t[0,1]]-P[t[0,0]],P[t[0,2]]-P[t[0,0]]); t=t if f@NN[0]>0 else t[:,::-1]
    VP.append(P); VN.append(np.array(NN)); VU.append(np.array(UU)); VS.append(np.full(len(P),-1)); FF.append(t+base); FL.append(np.full(len(t),1,np.uint8))
V,VN,VU,VS,F,FL=(np.concatenate(q) for q in (VP,VN,VU,VS,FF,FL))
np.savez(out+'/parts.npz',V=V.astype('f4'),N=VN.astype('f4'),U=VU.astype('f4'),pt=VS,F=F,L=FL,W=W,C=C,T=T2,Tl=lab,PN=N); print('points',len(V),'tris',len(F),{int(k):int((FL==k).sum()) for k in np.unique(FL)})
