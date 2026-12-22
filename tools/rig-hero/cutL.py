import numpy as np, scipy.sparse as sp
from scipy.sparse.csgraph import maximum_flow, breadth_first_order, connected_components
b=np.load('base.npz'); W,T,C,N=b['W'],b['T'],b['C'],b['N']
TOP=.40
R=(W[:,0]>.08)&(W[:,1]<TOP)&(W[:,1]>-.2); ids=np.where(R)[0]; g=-np.ones(len(W),int); g[ids]=np.arange(len(ids))
t=T[R[T].all(1)]; e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); e=np.unique(np.sort(e,1),axis=0)
a,bb=e[:,0],e[:,1]; d=W[bb]-W[a]; L=np.linalg.norm(d,axis=1)+1e-9; d/=L[:,None]
conc=np.einsum('ij,ij->i',N[bb]-N[a],d)/L
dc=np.abs(C[a]-C[bb]).sum(1)
w=1/(1+np.maximum(0,-conc)/20)**2/(1+dc/.08); cap=np.maximum(1,(w*L/L.mean()*20000)).astype(np.int32)
n=len(ids); S,K=n,n+1; w_=W[ids]
# arm axis from the slices: centre (x,z) by height
ys=[-.1,.0,.1,.2,.26,.30,.34,.38,.42]; ax=np.array([[.32,-.03],[.315,-.035],[.303,-.06],[.283,-.085],[.262,-.105],[.255,-.12],[.250,-.12],[.245,-.11],[.24,-.10]])
A=np.stack([np.interp(w_[:,1],ys,ax[:,0]),np.interp(w_[:,1],ys,ax[:,1])],1); r=w_[:,[0,2]]-A; rad=np.linalg.norm(r,axis=1)
arm=((rad<.085)&(r[:,0]>.0)&(w_[:,1]>.0))|((w_[:,0]>.27)&(w_[:,1]<.1)&(rad<.075))
dark=C[ids].sum(1)<.55
body=(w_[:,0]<.165)|((w_[:,1]<.24)&(w_[:,0]<.19))|((w_[:,1]<.24)&(w_[:,0]<.21)&dark)|((w_[:,1]<.1)&(w_[:,0]<.24))|(w_[:,1]<-.16)
arm&=~body; print(n,arm.sum(),body.sum())
ex=[g[a],g[bb]]; ey=[g[bb],g[a]]; ec=[cap,cap]; big=2**26
q=np.where(arm)[0]; ex.append(np.full(len(q),S)); ey.append(q); ec.append(np.full(len(q),big)); q=np.where(body)[0]; ex.append(q); ey.append(np.full(len(q),K)); ec.append(np.full(len(q),big))
M=sp.csr_matrix((np.concatenate(ec).astype(np.int32),(np.concatenate(ex),np.concatenate(ey))),(n+2,n+2)); f=maximum_flow(M,S,K); res=M-f.flow; res.data=np.maximum(res.data,0); res.eliminate_zeros()
o=breadth_first_order(res,S,return_predecessors=False); lab=np.zeros(n+2,bool); lab[o]=True; k=lab[:n]
G=sp.csr_matrix((np.ones(len(e)),(g[a],g[bb])),(n,n)); nc,cl=connected_components(G[k][:,k],directed=False); bc=np.bincount(cl); print('flow',f.flow_value,'arm comps',np.sort(bc)[::-1][:5])
Am=np.zeros(len(W),bool); kk=ids[k]; Am[kk[cl==bc.argmax()]]=True; np.save('armL0.npy',Am)
st=T[(Am[T].sum(1)>0)&(Am[T].sum(1)<3)&(W[T].max(1)[:,1]<TOP-.004)]; q=W[st].reshape(-1,3); print('straddling',len(st),q.min(0),q.max(0))
Bm=np.zeros(len(W),bool); Bm[ids]=True; Bm&=~Am; np.save('bodyL0.npy',Bm)
