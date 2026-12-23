# Frees what the generator fused: the sword in his fist, the bow on his back, the hanging half of his cape. python3 cut.py <src dir> <out dir>
import numpy as np, scipy.sparse as sp, sys, time, os
from scipy.sparse.csgraph import maximum_flow, breadth_first_order, connected_components
from scipy.spatial import cKDTree
src,out=sys.argv[1:3]; t0=time.time(); b=np.load(src+'/base.npz'); W,T,C=b['W'].astype(float),b['T'].astype(np.int64),b['C'].astype(float); n=len(W); m=len(T)
FC=C[T].mean(1); Q=W[T]; ctr=Q.mean(1); FN=np.cross(Q[:,1]-Q[:,0],Q[:,2]-Q[:,0]); FN/=np.linalg.norm(FN,axis=1)[:,None]+1e-15
e=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); f=np.tile(np.arange(m),3); key=np.minimum(e[:,0],e[:,1])*n+np.maximum(e[:,0],e[:,1]); o=np.argsort(key,kind='stable'); ks=key[o]
p=np.where(ks[1:]==ks[:-1])[0]; EF=np.stack([f[o[p]],f[o[p+1]]],1); EV=e[o[p]]; bad=(ks[2:]==ks[:-2]).sum(); print('edges',len(EF),'shared by three or more',bad)
el=np.linalg.norm(W[EV[:,0]]-W[EV[:,1]],axis=1); dc=ctr[EF[:,1]]-ctr[EF[:,0]]; ndot=(FN[EF[:,0]]*FN[EF[:,1]]).sum(1); concave=(FN[EF[:,0]]*dc).sum(1)>0; ang=np.arccos(np.clip(ndot,-1,1)); crease=np.where(concave,ang,0)
# smooth creasing and colour over a few neighbours so noise in the skin does not invite the seam
def mincut(reg,A,B,col=0.,k=6.):
    idx=np.where(reg)[0]; mp=np.full(m,-1); mp[idx]=np.arange(len(idx)); q=(mp[EF]>=0).all(1); a,c=mp[EF[q,0]],mp[EF[q,1]]; cost=el[q]*(np.exp(-k*crease[q])+.03)
    if col: cost=cost*np.exp(-col*np.linalg.norm(FC[EF[q,0]]-FC[EF[q,1]],axis=1))
    w=np.maximum(1,(cost*2e5)).astype(np.int32); N=len(idx); s,t=N,N+1; big=2**28; sa=mp[np.where(A&reg)[0]]; sb=mp[np.where(B&reg)[0]]
    G=sp.csr_matrix((np.r_[w,w,np.full(len(sa),big,np.int32),np.full(len(sb),big,np.int32)],(np.r_[a,c,np.full(len(sa),s),sb],np.r_[c,a,sa,np.full(len(sb),t)])),(N+2,N+2)); r=maximum_flow(G,s,t); R=G-r.flow; R.data=np.maximum(R.data,0); R.eliminate_zeros(); reach=breadth_first_order(R,s,return_predecessors=False); L=np.zeros(m,bool); reach=reach[reach<N]; L[idx[reach]]=True; print('cut worth',r.flow_value,'faces',L.sum(),'of',N,round(time.time()-t0,1),flush=True); return L
def poly(P,line): 
    d=np.full(len(P),9.); 
    for a,c in zip(line,line[1:]): a,c=np.array(a),np.array(c); v=c-a; t=np.clip((P-a)@v/(v@v),0,1); d=np.minimum(d,np.linalg.norm(P-a-t[:,None]*v,axis=1))
    return d
x,y,z=ctr.T; hue=FC/np.maximum(FC.sum(1,keepdims=True),1e-6); red=hue[:,0]-hue[:,1]
# --- the sword: everything along its line that is not skin
PO,TS,TI=np.array([-.53,.07,-.10]),np.array([-.335,-.165,.045]),np.array([.46,-1.0,.46]); blade=poly(ctr,[TS+(TI-TS)*.06,TI]); reg=(x<-.26)&(y<.14)&(y>-.32)&(z>-.22)&((poly(ctr,[PO,TS,TS+(TI-TS)*.15])<.13)|((x<-.49)&(z<-.055)))
u=(TS-PO)/np.linalg.norm(TS-PO); s=(ctr-PO)@u; L_=np.linalg.norm(TS-PO); r=np.linalg.norm(ctr-PO-s[:,None]*u,axis=1); print('handle length',L_)
A=(reg&(((s<.085)&(r<.034))|((s<.17)&(r<.038)&(red>.2))|((s<.03)&(r<.05))|((s>L_-.035)&(r<.10)&(y<-.12))|((y<-.17)&(poly(ctr,[TS,TI])<.06))|((x<-.495)&(z<-.055))))
hand=~((s<.17)&(red>.2))&(np.linalg.norm(ctr-[-.405,-.075,-.005],axis=1)<.085)&(red<.17)&(FC.sum(1)>.55); B=reg&((hand&(s>.12)&(s<L_-.05)&(r>.030))|((y>-.03)&(red<.17)&(np.linalg.norm(ctr[:,[0,2]]-[-.412,-.025],axis=1)<.075)&(r>.036)))
A&=~B; swR=mincut(reg,A,B,col=10); 
E=np.stack([np.concatenate([EF[:,0],EF[:,1]]),np.concatenate([EF[:,1],EF[:,0]])]); 
# the blade beyond the region is one free piece already: take every face still joined to the sword once the cut is made
def spread(core,reg):
    keep=~(reg&~core); q=keep[EF].all(1); k,c=connected_components(sp.csr_matrix((np.ones(q.sum()),(EF[q,0],EF[q,1])),(m,m)),directed=False); u=np.unique(c[core]); L=np.isin(c,u)&keep; return L
def spreadcheck(L,nm): print(nm,L.sum(),ctr[L].min(0).round(2),ctr[L].max(0).round(2))
sword=swR.copy(); far=(y<-.17)&(poly(ctr,[TS,TI])<.11)&~reg
k,c=connected_components(sp.csr_matrix((np.ones((sword|far)[EF].all(1).sum()),tuple(EF[(sword|far)[EF].all(1)].T)),(m,m)),directed=False); q=np.bincount(c[sword],minlength=k); sword=np.isin(c,np.argsort(-q)[:2])&(sword|far); print('pieces',[(int(q[j]),ctr[c==j].mean(0).round(2).tolist()) for j in np.argsort(-q)[:4]]); spreadcheck(sword,'sword')
# --- the bow on his back: limbs, wrap and string
limb=[(-.37,1.0,-.33),(-.285,.99,-.33),(-.265,.92,-.33),(-.265,.88,-.33),(-.31,.79,-.33),(-.335,.72,-.33),(-.33,.65,-.33),(-.29,.58,-.33),(-.235,.535,-.335),(-.19,.52,-.34)]
np.save(out+'/limb.npy',limb)
bowc=np.load(out+'/bowline.npy') if os.path.exists(out+'/bowline.npy') else np.array(limb)
db=poly(ctr,bowc); string=[(-.255,.895,-.335),(-.205,.76,-.35)]; ds=poly(ctr,string)
reg=((db<.075)|(ds<.03))&(z<-.25)&(y>.48)&(x<-.165); A=reg&(((db<.045)&(y>.66))|((db<.024)&(y>.545)&(x<-.24))|((ds<.012)&(y>.80))); B=reg&((db>.066)&(y<.66)|((ds>.022)&(db>.05)&(y<.80)))|(reg&(y<.505)); B&=~A
bow=mincut(reg,A,B,col=3,k=4); k,c=connected_components(sp.csr_matrix((np.ones(bow[EF].all(1).sum()),tuple(EF[bow[EF].all(1)].T)),(m,m)),directed=False); bow=(c==np.bincount(c[bow]).argmax()); spreadcheck(bow,'bow')
# --- the cape below the waist: only the hanging half comes free, the top stays part of him
TOP=.17; reg=(y<.34)&(y>-.76)&(z<-.02)&(x>-.32)&(x<.47)&~sword; quiver=(poly(ctr,[(-.04,.36,-.42),(.115,.03,-.40)])<.09)&(z<-.36)&(y>-.02)
ys=[-.6,-.5,-.42,-.3,-.15,0,.1,.2]; xr=np.interp(y,ys,[.14,.10,.07,-.15,-.19,-.21,-.18,-.16]); zr=np.interp(y,ys,[-.245,-.22,-.225,-.27,-.26,-.22,-.21,-.21]); xl=np.interp(y,ys,[.29,.285,.27,.32,.31,.28,.27,.22]); zl=np.interp(y,ys,[-.22,-.20,-.19,-.15,-.14,-.13,-.15,-.16])
zc=zr+(zl-zr)*np.clip((x-xr)/(xl-xr),0,1.3); A=reg&(((z<zc-.03)&(y<.24))|quiver|((y<-.445)&(x<xr-.015)&(x>-.09)&(z<-.215))|((y<-.655)&(z<-.27))); B=reg&(((z>zc+.02)&(y>-.60))|((z>-.25)&(y<-.58)&(x>.10)&(x<.28))|(y>.335)|(x>np.interp(y,[0,.1,.15],[.41,.365,.342]))&(y>-.0))
B|=reg&(y>.24)&(FN[:,2]>-.1); B|=reg&(y>-.445)&(y<-.28)&(x<-.11)&(z>-.27); A&=~B; cape=mincut(reg,A,B,col=4,k=5)
cape&=reg; k,c=connected_components(sp.csr_matrix((np.ones(cape[EF].all(1).sum()),tuple(EF[cape[EF].all(1)].T)),(m,m)),directed=False); cape=(c==np.bincount(c[cape]).argmax()); spreadcheck(cape,'cape')
lab=np.zeros(m,np.uint8); lab[cape]=2; lab[sword]=1; lab[bow]=3; ey=W[EV].mean(1)[:,1]; a,c=lab[EF[:,0]],lab[EF[:,1]]; seam=(a!=c)&~((np.minimum(a,c)==0)&(np.maximum(a,c)==2)&(ey>TOP)); lab[(lab==2)&(y>TOP+.12)]=0
np.savez(out+'/label.npz',lab=lab,seam=seam,EF=EF,EV=EV); print('seam edges',seam.sum(),{k:int((a!=c)[(np.maximum(a,c)==k)].sum()) for k in (1,2,3)},round(time.time()-t0,1))
