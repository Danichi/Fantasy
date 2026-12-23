import sys,os
from tri import *; from view import sheet; from multiprocessing import Pool
from PIL import Image
d=np.load('rig/wl/parts.npz'); im=np.asarray(Image.open('warlord/albedo.webp').convert('RGB')).astype(np.float32)/255; V,F,L,U=d['V'],d['F'],d['L'],d['U']; uv=U[F].mean(1); tc=im[np.clip((uv[:,1]*4096).astype(int),0,4095),np.clip((uv[:,0]*4096).astype(int),0,4095)]; b=dict(W=V,T=F,tc=tc)
def h(a): m,g=a; return view(b,*g,mask=np.isin(L,m))
J=[([0],(180,0,((-.55,-.8),(.45,.5)),800,.1)),([0],(220,0,((-.55,-.8),(.45,.5)),800,.1)),([2],(0,0,((-.35,-.8),(.55,.4)),800,.1)),([2],(40,0,((-.35,-.8),(.55,.4)),800,.1)),([0,2],(180,0,((-.55,-.8),(.35,.4)),800,.1)),
 ([1],(0,0,((-.62,-1.02),(.5,.15)),800,.1)),([1],(0,0,((-.6,-.3),(-.25,.15)),800,.05)),([0],(0,0,((-.6,-.3),(-.25,.15)),800,.05)),([0],(180,0,((.25,-.3),(.6,.15)),800,.05)),([0],(140,0,((.0,.4),(.5,1.02)),800,.1))]
with Pool(3) as p: r=p.map(h,J)
sheet(r[:5],'../g/pt_c.png'); sheet(r[5:],'../g/pt_s.png')
