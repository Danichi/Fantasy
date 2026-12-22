# the slit between the lips: which vertices belong to the lower jaw
import numpy as np, scipy.sparse as sp
from scipy.sparse.csgraph import maximum_flow, breadth_first_order, connected_components
from joints import *
b=np.load('base.npz'); W,T,C,N=b['W'],b['T'],b['C'],b['N']; nW=len(W)
p=W-HO; s,l,y=p@HF,p@HL,W[:,1]
LS=[-.075,-.063,-.05,-.04,-.018,.008,.034,.046,.06]; LY=[.150,.143,.134,.132,.118,.096,.085,.082,.082]; line=np.interp(s,LS,LY)
reg=(s>-.060)&(y<.19)&(y>.02)&(np.abs(l)<.075)&(s<.12); ids=np.where(reg)[0]; g=-np.ones(nW,int); g[ids]=np.arange(len(ids)); t=T[reg[T].all(1)]
e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0); a,c=e.T; d=W[c]-W[a]; L=np.linalg.norm(d,axis=1)+1e-9
conc=np.einsum('ij,ij->i',N[c]-N[a],d/L[:,None])/L; dark=(C[a].mean(1)+C[c].mean(1))/2; print('dark pct',np.percentile(dark,[5,25,50,75]))
w=1/(1+np.maximum(0,-conc)/40)**2*(.05+np.clip(dark/.35,0,1.5)); cap=np.maximum(1,w*L/L.mean()*20000).astype(np.int32); n=len(ids)
ny=N[:,1]; low=(y<line-.014)&(s<.046)&(ny<.35); up=(y>line+.012)|(s>.060)|((np.abs(l)>.052)&(y>line-.004)&(s>-.03))
q=np.where(low[ids]&~up[ids])[0]; r=np.where(up[ids])[0]; big=2**26
K=sp.csr_matrix((np.concatenate([cap,cap,np.full(len(q)+len(r),big)]).astype(np.int32),(np.concatenate([g[a],g[c],np.full(len(q),n),r]),np.concatenate([g[c],g[a],q,np.full(len(r),n+1)]))),(n+2,n+2)); f=maximum_flow(K,n,n+1); res=K-f.flow; res.data=np.maximum(res.data,0); res.eliminate_zeros(); lab=np.zeros(n+2,bool); lab[breadth_first_order(res,n,return_predecessors=False)]=True; k=lab[:n]
G=sp.csr_matrix((np.ones(len(e)),(g[a],g[c])),(n,n))
def main(k):
    _,cl=connected_components(G[k][:,k],directed=False); o=np.zeros(n,bool); o[np.where(k)[0][cl==np.bincount(cl).argmax()]]=True; return o
k=main(k); k=~main(~k); J=np.zeros(nW,bool); J[ids[k]]=True; np.save('jaw.npy',J.astype('u1')); print('flow',f.flow_value,'jaw verts',J.sum(),'of',n)
st=T[(J[T].sum(1)%3>0)&reg[T].all(1)]; print('across',len(st),'s',s[st].min().round(3),s[st].max().round(3))
