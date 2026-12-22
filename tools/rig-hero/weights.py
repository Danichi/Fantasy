import numpy as np, scipy.sparse as sp, time
from scipy.sparse.csgraph import maximum_flow, breadth_first_order, connected_components
from joints import *
b=np.load('base.npz'); W,T,C,N=b['W'],b['T'],b['C'],b['N']; nW=len(W); TOP=.40
def J_(n): return np.array(J[n],float)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
# ---- which triangles belong to which side of the arm seams
def edges(t): e=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); return np.unique(np.sort(e,1),axis=0)
def cut(region,arm,body):
    ids=np.where(region)[0]; g=-np.ones(nW,int); g[ids]=np.arange(len(ids)); e=edges(T[region[T].all(1)]); a,bb=e[:,0],e[:,1]; d=W[bb]-W[a]; L=np.linalg.norm(d,axis=1)+1e-9
    conc=np.einsum('ij,ij->i',N[bb]-N[a],d/L[:,None])/L; dc=np.abs(C[a]-C[bb]).sum(1); w=1/(1+np.maximum(0,-conc)/20)**2/(1+dc/.08); cap=np.maximum(1,(w*L/L.mean()*20000)).astype(np.int32)
    n=len(ids); q=np.where(arm[ids]&~body[ids])[0]; r=np.where(body[ids])[0]; big=2**26
    M=sp.csr_matrix((np.concatenate([cap,cap,np.full(len(q)+len(r),big)]).astype(np.int32),(np.concatenate([g[a],g[bb],np.full(len(q),n),r]),np.concatenate([g[bb],g[a],q,np.full(len(r),n+1)]))),(n+2,n+2))
    f=maximum_flow(M,n,n+1); res=M-f.flow; res.data=np.maximum(res.data,0); res.eliminate_zeros(); lab=np.zeros(n+2,bool); lab[breadth_first_order(res,n,return_predecessors=False)]=True
    k=lab[:n]; G=sp.csr_matrix((np.ones(len(e)),(g[a],g[bb])),(n,n)); _,cl=connected_components(G[k][:,k],directed=False); out=np.zeros(nW,bool); kk=ids[k]; out[kk[cl==np.bincount(cl).argmax()]]=True; return out
AL=np.load('armL0.npy'); AR0=np.load('armR0.npy')
ys=[.20,.24,.28,.32,.36,.42]; ax=np.array([[-.272,.063],[-.272,.056],[-.270,.044],[-.266,.030],[-.262,.018],[-.258,.01]])
r=W[:,[0,2]]-np.stack([np.interp(W[:,1],ys,ax[:,0]),np.interp(W[:,1],ys,ax[:,1])],1); rad=np.linalg.norm(r,axis=1)
regR=(W[:,0]<-.05)&(W[:,1]<TOP)&(W[:,1]>.215)
armS=(rad<.088)&(r[:,0]<.01)|((W[:,1]<.23)&AR0); bodS=(W[:,0]>-.165)|((W[:,1]<.23)&~AR0)
AR=cut(regR,armS,bodS); AR|=AR0&(W[:,1]<=.2155)
side=np.zeros(nW,int); side[AL]=1; side[AR]=2
np.save('armR1.npy',AR)
def assign():
    s=side[T]; mx=s.max(1); mn=s.min(1); mixed=(mx!=mn)&(W[T].max(1)[:,1]<np.where(W[T].mean(1)[:,0]>0,TOP-.002,.30)); lab=np.full(len(T),-1); cnt=(s==mx[:,None]).sum(1); lab[mixed]=np.where(cnt[mixed]>=2,mx[mixed],0); return lab
lab=assign(); print('triangles across the seams',(lab>=0).sum(),{k:int((lab==k).sum()) for k in (0,1,2)})
# split: a vertex used by a triangle labelled for another side gets a twin on that side
T2=T.copy(); want=np.where(lab[:,None]>=0,lab[:,None],side[T]); need=want!=side[T]
keys=T[need]*4+want[need]; uk,inv=np.unique(keys,return_inverse=True); T2[need]=nW+inv
V=np.concatenate([W,W[uk//4]]); vs=np.concatenate([side,uk%4]); twin=np.concatenate([np.arange(nW),uk//4]); CC=C[twin]; n=len(V); print('twins',len(uk))
# ---- analytic weights
D={}; 
def add(name,w): D[name]=D.get(name,0)+w
def seg(p,a,b): d=b-a; t=np.clip(((p-a)@d)/(d@d),0,1); return np.linalg.norm(p-a-t[:,None]*d,axis=1),t
def past(p,a,j,c,band):  # how far p is past joint j on the chain a-j-c, 0..1 over the band
    u=(j-a)/np.linalg.norm(j-a); v=(c-j)/np.linalg.norm(c-j); m=u+v; m/=np.linalg.norm(m); return ss(-band,band,(p-j)@m)
x,y,z=V.T; bodyF=yaw(15); rightF=np.array([bodyF[2],0,-bodyF[0]])
wt={n_:np.zeros(n) for n_ in NAMES}
armW={}
for s,sg,k in (('l',1,1),('r',-1,2)):
    Sj,E,H=J_('upperarm_'+s),J_('lowerarm_'+s),J_('hand_'+s); o=rightF*sg; nrm=.95*o+.25*(E-Sj)/np.linalg.norm(E-Sj); nrm/=np.linalg.norm(nrm)
    t=ss(-.075,.055,(V-Sj)@nrm)
    low=ss(TOP,.30,y); t=np.where(vs==k,t+(1-t)*low,np.where(y<TOP,t*(1-ss(TOP,TOP-.03,y)),t)); t[(vs!=k)&(y<TOP-.03)]=0
    armW[s]=t
over=np.maximum(1,armW['l']+armW['r']); 
for s,k in (('l',1),('r',2)):
    t=armW[s]/over; E,H,U=J_('lowerarm_'+s),J_('hand_'+s),J_('upperarm_'+s); M1=J_('middle_01_'+s)
    e=past(V,U,E,H,.045)*(vs==k); h=past(V,E,H,M1,.032)*(vs==k)*(y<.12); hand=t*h; wt['upperarm_'+s]+=t*(1-e); wt['lowerarm_'+s]+=t*e*(1-h)
    # fingers: nearest finger by distance, then along it
    fs=('index','middle','ring','pinky','thumb'); q=np.where(hand>0)[0]; p=V[q]; ds=[]
    for f in fs:
        c=[J_(f+a+s) for a in ('_01_','_02_','_03_','_04_leaf_')]
        dd=np.min([seg(p,c[i],c[i+1])[0] for i in range(3)],0); ds.append(dd)
    ds=np.array(ds); soft=np.exp(-(ds-ds.min(0))/.0022); 
    pre=[]
    for i,f in enumerate(fs):
        c=[J_(f+a+s) for a in ('_01_','_02_','_03_','_04_leaf_')]
        if f=='thumb':
            m=np.clip(past(p,H,c[0],c[1],.022)*ss(.036,.018,ds[i]),0,1); pre.append(m)
        else: pre.append(past(p,H,c[0],c[1],.013))
    share=soft/soft.sum(0); pre=np.array(pre)
    tot=(share*pre).sum(0); wt['hand_'+s][q]+=hand[q]*(1-tot)
    for i,f in enumerate(fs):
        c=[J_(f+a+s) for a in ('_01_','_02_','_03_','_04_leaf_')]; g=hand[q]*share[i]*pre[i]; a2=past(p,c[0],c[1],c[2],.009); a3=past(p,c[1],c[2],c[3],.006)
        wt[f+'_01_'+s][q]+=g*(1-a2); wt[f+'_02_'+s][q]+=g*a2*(1-a3); wt[f+'_03_'+s][q]+=g*a2*a3
trunk=1-armW['l']/over-armW['r']/over; trunk=np.clip(trunk,0,1)
# head and neck: hair, face and jaw are the head; the hood and cape are cloth over the shoulders
hx=V-J_('Head'); rh=np.hypot(hx[:,0],hx[:,2]); axisN=np.hypot(x-np.interp(y,[.62,.8],[.012,.02]),z-np.interp(y,[.62,.8],[-.03,-.0]))
skin=(CC[:,0]>.30)&(CC[:,0]>CC[:,2]*1.55)
head=ss(.782,.794,y); head=np.maximum(head,ss(.738,.762,y)*(z>.035)*(rh<.15)*(y>.735)); head=np.maximum(head,((axisN<.092)&(y>.72))*ss(.735,.785,y+ (z-0)*.25))
neck=((axisN<.088)&skin&(y>.60))*ss(.60,.69,y)
np.save('dbg_head.npy',head>.5); np.save('dbg_neck.npy',(neck>.3)&(head<.5))
hood=ss(.60,.72,y)*.30
wH=trunk*head; rest=trunk-wH; wt['Head']+=wH; wN=rest*np.maximum(neck,hood); wt['neck_01']+=wN; rest=rest-wN
# clavicles
lat=(V-J_('neck_01'))@rightF
for s,sg in (('l',1),('r',-1)):
    c=ss(.04,.17,lat*sg)*ss(.44,.58,y)*.62; w=rest*c; wt['clavicle_'+s]+=w; rest=rest-w
# legs
dl=np.minimum(seg(V,J_('thigh_l'),J_('calf_l'))[0],seg(V,J_('calf_l'),J_('foot_l'))[0]); dr=np.minimum(seg(V,J_('thigh_r'),J_('calf_r'))[0],seg(V,J_('calf_r'),J_('foot_r'))[0])
axl,axr=(np.stack([np.interp(y,[J_('calf_'+s)[1],J_('thigh_'+s)[1]],[J_('calf_'+s)[i],J_('thigh_'+s)[i]]) for i in (0,2)],1) for s in 'lr'); lr=axl-axr; uu=((np.stack([x,z],1)-(axl+axr)/2)*lr).sum(1)/(lr**2).sum(1); sideL=ss(-.20,.20,uu); hard=ss(-.14,-.20,y); legs_sep=(dr-dl>0).astype(float); sideL=sideL*(1-hard)+legs_sep*hard
leg=ss(.15,-.03,y)
# things hung on the belt keep their shape: one even share of the hip for the whole object
brown=CC[:,0]>CC[:,2]*1.25
satchel=(vs==0)&(x<-.13)&(z<.075)&(y<.235)&(y>-.145)&(brown|(CC.sum(1)<.35))&(np.hypot(x+.0,z)>.15)&~((y<-.10)&~brown)
pouch=(vs==0)&(x<-.06)&(z>.10)&(y<.17)&(y>-.06)&brown&(np.hypot(x,z)>.165)
knife=(vs==0)&(x>.13)&(y<.18)&(y>-.115)&brown&(z>-.09)&(z<.12)
def biggest(m):
    ids=np.where(m)[0]; g=-np.ones(n,int); g[ids]=np.arange(len(ids)); e=edges(T2[m[T2].all(1)]); _,cl=connected_components(sp.csr_matrix((np.ones(len(e)),(g[e[:,0]],g[e[:,1]])),(len(ids),)*2),directed=False); o=np.zeros(n,bool); o[ids[cl==np.bincount(cl).argmax()]]=True; return o
satchel,pouch,knife=biggest(satchel),biggest(pouch),biggest(knife)
for nm,m in (('satchel',satchel),('pouch',pouch),('knife',knife)): np.save(f'dbg_{nm}.npy',m); print(nm,m.sum())
leg=np.where(satchel,.36,np.where(knife,.72,np.where(pouch,.6,leg))); sideL=np.where(satchel|pouch,0.,np.where(knife,1.,sideL))
wleg=rest*leg; rest=rest-wleg
for s,sh in (('l',sideL),('r',1-sideL)):
    H,Kn,A,B,Lf=(J_(q+s) for q in ('thigh_','calf_','foot_','ball_','ball_leaf_')); w=wleg*sh; k=past(V,H,Kn,A,.075)*(y<-.2); a=past(V,Kn,A,B,.038)*(y<-.7); bl=past(V,A,B,Lf,.026)*(y<-.85)
    wt['thigh_'+s]+=w*(1-k); wt['calf_'+s]+=w*k*(1-a); wt['foot_'+s]+=w*k*a*(1-bl); wt['ball_'+s]+=w*k*a*bl
# spine: smooth partition up the back
cs=[('pelvis',.10),('spine_01',.235),('spine_02',.37),('spine_03',.52)]
for i,(nm,c) in enumerate(cs):
    lo=0 if i==0 else ss(cs[i-1][1],c,y); hi=0 if i==len(cs)-1 else ss(c,cs[i+1][1],y); wt[nm]+=rest*((lo if i else 1)-hi if i else 1-hi)
A=np.stack([wt[q] for q in NAMES],1).astype(np.float32); s=A.sum(1); print('sum range',s.min(),s.max()); A/=s[:,None]
# ---- smooth over the surface (split at the seams), hands less than the rest
E=edges(T2); w=1/np.maximum(np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1),3e-4); G=sp.csr_matrix((np.r_[w,w],(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),(n,n)).astype(np.float32); G=sp.diags((1/np.asarray(G.sum(1)).ravel()).astype(np.float32))@G
handv=(A[:,[i for i,q in enumerate(NAMES) if q.startswith(('hand','thumb','index','middle','ring','pinky'))]].sum(1)>.02); keep=np.where(satchel|pouch|knife,.75,0).astype(np.float32)[:,None]
use=np.where(A.max(0)>0)[0]; X=A[:,use]; X0=X.copy(); t0=time.time(); free=(~handv).astype(np.float32)[:,None]
def run(cols):
    X=X0[:,cols].copy(); x0=X.copy()
    for it in range(140):
        Y=G@X; Y=Y*(1-keep)+x0*keep; X=.15*X+.85*Y if it<12 else X+free*.85*(Y-X)
    return X
from multiprocessing import get_context
blocks=np.array_split(np.arange(len(use)),3)
with get_context('fork').Pool(3) as pool: X=np.concatenate(pool.map(run,blocks),1)
print('smoothed',round(time.time()-t0,1),'s'); A=np.zeros_like(A); A[:,use]=X
# four influences
o=np.argsort(-A,1)[:,:4]; w4=np.take_along_axis(A,o,1); print('lost to the four-bone limit: max',(1-w4.sum(1)).max().round(3),'mean',(1-w4.sum(1)).mean().round(5)); w4/=w4.sum(1,keepdims=True)
np.savez('skin.npz',V=V,T2=T2,vs=vs,twin=twin,J=o.astype(np.uint8),W4=w4.astype(np.float32))
