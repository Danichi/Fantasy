# solid view: every triangle's centre painted as a small square of its own size (no holes)
import numpy as np
from PIL import Image, ImageDraw
def view(m,yaw=0,pitch=0,box=((-.6,-1),(.6,1)),S=900,grid=.1,pts=None,mask=None,W=None,colour=None):
    b=np.load(m+'/base.npz') if isinstance(m,str) else m; V=b['W'] if W is None else W; T=b['T']; C=b['tc'] if colour is None else colour
    if mask is not None: T=T[mask]; C=C[mask]
    a,p=np.radians(yaw),np.radians(pitch); R=np.array([[1,0,0],[0,np.cos(p),-np.sin(p)],[0,np.sin(p),np.cos(p)]])@np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); Q=V@R.T
    (x0,y0),(x1,y1)=box; k=S/(y1-y0); w=int((x1-x0)*k); q=Q[T]; n=np.cross(q[:,1]-q[:,0],q[:,2]-q[:,0]); n/=np.linalg.norm(n,axis=1)[:,None]+1e-12
    c=q.mean(1); g=(n[:,2]>0)&(c[:,0]>x0)&(c[:,0]<x1)&(c[:,1]>y0)&(c[:,1]<y1); q,c,n,C=q[g],c[g],n[g],C[g]
    L=np.clip(n@np.array([.35,.5,.79]),0,1)*.9+.25; col=(np.clip(C*L[:,None]*1.45,0,1)**.8*255).astype('u1'); im=np.full((S,w,3),45,'u1'); zb=np.full(S*w,-9.)
    e=np.max(np.abs(q-c[:,None]),axis=(1,2))*k; r=np.clip(np.ceil(e),1,6).astype(int); X=(c[:,0]-x0)*k; Y=(y1-c[:,1])*k; sl=-n[:,:2]/np.maximum(n[:,2:],.15)
    fl=im.reshape(-1,3)
    for dx in range(-6,7):
        for dy in range(-6,7):
            h=(r>=max(abs(dx),abs(dy)))if (dx or dy) else np.ones(len(r),bool)
            u=(X[h]+dx).astype(int); v=(Y[h]+dy).astype(int); z=c[h,2]+(dx*sl[h,0]-dy*sl[h,1])/k; ok=(u>=0)&(u<w)&(v>=0)&(v<S); i=v[ok]*w+u[ok]; z=z[ok]; cc=col[h][ok]; o=np.argsort(z); i,z,cc=i[o],z[o],cc[o]; g2=z>zb[i]; i,z,cc=i[g2],z[g2],cc[g2]; fl[i]=cc; zb[i]=z
    I=Image.fromarray(im); d=ImageDraw.Draw(I)
    if grid:
        for g_ in np.arange(np.ceil(x0/grid)*grid,x1,grid): X_=(g_-x0)*k; d.line([(X_,0),(X_,S)],fill=(120,120,70)); d.text((X_+2,2),f'{g_:.2f}',fill=(255,255,120))
        for g_ in np.arange(np.ceil(y0/grid)*grid,y1,grid): Y_=(y1-g_)*k; d.line([(0,Y_),(w,Y_)],fill=(120,120,70)); d.text((2,Y_+1),f'{g_:.2f}',fill=(255,255,120))
    if pts:
        for nm,p_,cl in pts:
            t=R@np.array(p_); x,y=(t[0]-x0)*k,(y1-t[1])*k; d.ellipse([x-3,y-3,x+3,y+3],fill=cl); d.text((x+4,y-5),nm,fill=cl)
    return I
