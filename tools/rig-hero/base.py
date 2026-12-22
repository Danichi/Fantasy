import numpy as np
from PIL import Image
P0=np.fromfile('pos.f32','f4').reshape(-1,3); weld=np.fromfile('weld.u32','u4').astype(int); U0=np.fromfile('uv.f32','f4').reshape(-1,2); I0=np.fromfile('idx.u32','u4').reshape(-1,3).astype(int)
nw=weld.max()+1; first=np.zeros(nw,int); first[weld[::-1]]=np.arange(len(weld))[::-1]
W=P0[first].astype(float); T=weld[I0]
im=np.asarray(Image.open('albedo.webp').convert('RGB')).astype(np.float32)/255
def tex(uv): return im[np.clip((uv[:,1]*4096).astype(int),0,4095),np.clip((uv[:,0]*4096).astype(int),0,4095)]
# vertex colour = mean over its triangles' centroid texels (robust at seams)
tc=tex(U0[I0].mean(1)); C=np.zeros((nw,3)); cnt=np.zeros(nw)
for k in range(3): np.add.at(C,T[:,k],tc); np.add.at(cnt,T[:,k],1)
C/=np.maximum(cnt,1)[:,None]
fn=np.cross(W[T[:,1]]-W[T[:,0]],W[T[:,2]]-W[T[:,0]]); N=np.zeros((nw,3))
for k in range(3): np.add.at(N,T[:,k],fn)
N/=np.linalg.norm(N,axis=1)[:,None]+1e-12
np.savez('base.npz',W=W,T=T,C=C,N=N,tc=tc)
