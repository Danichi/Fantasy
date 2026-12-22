import numpy as np, scipy.sparse as sp
from scipy.sparse.csgraph import maximum_flow, breadth_first_order, connected_components
b=np.load('base.npz'); W,T,C,N=b['W'],b['T'],b['C'],b['N']
R=(W[:,0]<-.12)&(W[:,1]<.30)&(W[:,1]>-.22)&(W[:,2]>-.2); ids=np.where(R)[0]; g=-np.ones(len(W),int); g[ids]=np.arange(len(ids))
t=T[R[T].all(1)]; e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); e=np.unique(np.sort(e,1),axis=0)
a,bb=e[:,0],e[:,1]; d=W[bb]-W[a]; L=np.linalg.norm(d,axis=1)+1e-9; d/=L[:,None]
conc=(np.einsum('ij,ij->i',N[bb]-N[a],d))/L   # curvature: <0 concave
dc=np.abs(C[a]/(C[a].sum(1,keepdims=True)+.05)-C[bb]/(C[bb].sum(1,keepdims=True)+.05)).sum(1)+.5*np.abs(C[a]-C[bb]).sum(1)
w=1/(1+np.maximum(0,-conc)/25)**2/(1+dc/.03)**2; cap=np.maximum(1,(w*L/L.mean()*20000)).astype(np.int32)
n=len(ids); S,K=n,n+1; c=C[ids]; w_=W[ids]
rat=c[:,0]/(c[:,2]+.02)
arm=(c[:,0]>.40)&(rat>1.45)&(w_[:,0]<-.2)&(w_[:,1]<.2)&(w_[:,1]>-.13)
arm&=~((w_[:,2]<-.0)&(w_[:,1]<.0)); arm|=(w_[:,1]>.2)&(w_[:,0]<-.255)&(w_[:,1]<.25)&(rat>1.45)&(c[:,0]>.4)
body=(c[:,2]>c[:,0]*.92)&(c.sum(1)>.12)&(w_[:,1]<.2)|(w_[:,0]>-.165)|(w_[:,1]<-.16)|((w_[:,2]<-.02)&(w_[:,1]<.02)&(w_[:,0]>-.40))&(c[:,0]<.35)

from scipy.sparse.csgraph import dijkstra
GG=sp.csr_matrix((np.r_[L,L],(np.r_[g[a],g[bb]],np.r_[g[bb],g[a]])),(n,n))
for p,r in [((-.345,.03,.02),.05),((-.345,-.03,.04),.05),((-.335,.10,.0),.05),((-.30,.0,-.09),.08),((-.25,.12,-.02),.05),((-.24,.15,.0),.03),((-.3,-.05,-.03),.05),((-.33,-.055,.05),.035)]:
    v=np.argmin(np.linalg.norm(w_-p,axis=1)); m=dijkstra(GG,indices=v,limit=r)<np.inf; print(p,w_[v].round(3),c[v].round(2),m.sum(),arm[m].sum()); body|=m
arm&=~body; print('n',n,'arm',arm.sum(),'body',body.sum())
ex=[]; ey=[]; ec=[]
ex+= [g[a],g[bb]]; ey+=[g[bb],g[a]]; ec+=[cap,cap]
big=2**28; q=np.where(arm)[0]; ex.append(np.full(len(q),S)); ey.append(q); ec.append(np.full(len(q),big//4)); q=np.where(body)[0]; ex.append(q); ey.append(np.full(len(q),K)); ec.append(np.full(len(q),big//4))
M=sp.csr_matrix((np.concatenate(ec).astype(np.int32),(np.concatenate(ex),np.concatenate(ey))),(n+2,n+2)); f=maximum_flow(M,S,K); res=M-f.flow; res.data=np.maximum(res.data,0); res.eliminate_zeros()
o=breadth_first_order(res,S,return_predecessors=False); lab=np.zeros(n+2,bool); lab[o]=True; A=np.zeros(len(W),bool); A[ids[lab[:n]]]=True
print('flow',f.flow_value,'arm verts',A.sum()); np.save('armR0.npy',A)
st=T[(A[T].sum(1)>0)&(A[T].sum(1)<3)&(W[T].mean(1)[:,1]<.2)]; print('straddling tris',len(st), W[st].reshape(-1,3).min(0),W[st].reshape(-1,3).max(0))

nc,cl=connected_components(sp.csr_matrix((np.ones(len(e)),(g[a],g[bb])),(n,n))[A[ids]][:,A[ids]],directed=False); bc=np.bincount(cl); print('arm comps',np.sort(bc)[::-1][:6]); k=ids[A[ids]]; A[:]=False; A[k[cl==bc.argmax()]]=True; np.save('armR0.npy',A)
