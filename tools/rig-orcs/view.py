import numpy as np, sys
from PIL import Image, ImageDraw
def splat(W,C,N,yaw=0,S=900,box=((-.7,-1.02),(.7,1.02)),grid=.1,flat=False,pts=None,size=None,down=False):
    """orthographic: looks along -z after turning the model by yaw degrees; prints model-frame coordinates across/up"""
    a=np.radians(yaw); c,s=np.cos(a),np.sin(a); R=np.array([[c,0,s],[0,1,0],[-s,0,c]])
    if down: R=np.array([[1,0,0],[0,0,-1.],[0,1,0]])@R
    P=W@R.T; n=N@R.T; (x0,y0),(x1,y1)=box; k=S/(y1-y0); w,h=int((x1-x0)*k),S
    im=np.full((h,w,3),40,np.float32); o=np.argsort(P[:,2]); vis=(n[:,2]>-.05)[o]; o=o[vis]
    l=np.clip(n[o]@np.array([.35,.5,.79]),0,1)[:,None]*.85+.25; col=(C[o]*l*(1 if flat else 1.5)*255).clip(0,255)
    u=((P[o,0]-x0)*k).astype(int); v=((y1-P[o,1])*k).astype(int); r=max(1,int(np.ceil(k*.0016)))
    zb=np.full((h,w),-9.)
    for dx in range(r):
        for dy in range(r):
            uu,vv=u+dx,v+dy; g=(uu>=0)&(uu<w)&(vv>=0)&(vv<h); z=P[o[g],2]; ok=z>=zb[vv[g],uu[g]]-.003; im[vv[g][ok],uu[g][ok]]=col[g][ok]; zb[vv[g][ok],uu[g][ok]]=z[ok]
    I=Image.fromarray(im.astype('u1')); d=ImageDraw.Draw(I)
    if grid:
        for g in np.arange(np.ceil(x0/grid)*grid,x1,grid): X=(g-x0)*k; d.line([(X,0),(X,h)],fill=(255,255,0) if abs(g)<1e-6 else (110,110,60)); d.text((X+2,2),f'{g:.2f}',fill=(255,255,120))
        for g in np.arange(np.ceil(y0/grid)*grid,y1,grid): Y=(y1-g)*k; d.line([(0,Y),(w,Y)],fill=(255,255,0) if abs(g)<1e-6 else (110,110,60)); d.text((2,Y+1),f'{g:.2f}',fill=(255,255,120))
    if pts is not None:
        for q,p,col in pts:
            t=R@np.array(p); X,Y=(t[0]-x0)*k,(y1-t[1])*k; d.ellipse([X-3,Y-3,X+3,Y+3],fill=col); 
            if q: d.text((X+4,Y-5),q,fill=col)
    return I
def sheet(l,out):
    w=sum(i.width for i in l); h=max(i.height for i in l); S=Image.new('RGB',(w,h)); x=0
    for i in l: S.paste(i,(x,0)); x+=i.width
    S.save(out)
if __name__=='__main__':
    m=sys.argv[1]; b=np.load(m+'/base.npz'); W,C,N=b['W'],b['C'],b['N']; print(W.min(0),W.max(0),len(W))
    sheet([splat(W,C,N,y) for y in (0,90,180,270)],f'../g/{m}_4.png')
