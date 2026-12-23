import numpy as np, json, os
from bodies import BODY, yaw
WHO=os.environ['WHO']; B=BODY[WHO]; HERE=os.path.dirname(os.path.abspath(__file__))
K=json.load(open(HERE+'/../rig-hero/rig_male_ranger.json')); NAMES=[k['name'] for k in K]; IX={n:i for i,n in enumerate(NAMES)}; PAR=[k['parent'] for k in K]
KW=np.array([np.array(k['world']).reshape(4,4).T for k in K]); KR=KW[:,:3,:3]/np.linalg.norm(KW[:,:3,:3],axis=1,keepdims=True); KP=KW[:,:3,3]
S=B['height']/B['span']; LOW=B['low']; J={k:np.array(v,float) for k,v in B['J'].items()}
u_=lambda v: np.array(v,float)/np.linalg.norm(v)
FS=('index','middle','ring','pinky','thumb'); PARTS=('_01_','_02_','_03_','_04_leaf_')
for f,c in B['fingers'].items():
    c=[None if q is None else np.array(q,float) for q in c]
    if c[2] is None: c[2]=c[1]+(c[3]-c[1])*.52
    for a,q in zip(PARTS,c): J[f+a+'l']=q
# the right fist: the hand bone is turned so that the game's grip frame (player/rigLayer.ts, buildHand) lies along the weapon he holds
TILT=.52
def gripframe(w,m,i,p,side):
    F=u_(m-w); A=i-p; A=u_(A-F*(A@F)); A=u_(A*np.cos(TILT)+F*np.sin(TILT)); Z=u_(np.cross(A,F) if side=='r' else np.cross(F,A)); return A,Z,F
kh,km,ki,kp=(KP[IX[q]] for q in ('hand_r','middle_01_r','index_01_r','pinky_01_r')); kA,kZ,kF=gripframe(kh,km,ki,kp,'r'); L=np.linalg.norm(km-kh)
A=u_(B['grip']['axis']); Z=np.array(B['grip']['palm'],float); Z=u_(Z-A*(A@Z)); at=np.array(B['grip']['at'],float)
Gk=np.stack([np.cross(kA,kZ),kA,kZ],1); Gm=np.stack([np.cross(A,Z),A,Z],1); HR=Gm@Gk.T@KR[IX['hand_r']]
Fm=np.sin(TILT)*A+np.cos(TILT)*np.cross(Z,A); Lm=L/S; J['hand_r']=at-Lm*(.95*Fm+.32*Z); SOCKET=dict(at=at,frame=Gm)
CH={'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'Head'}
for s in 'lr': CH.update({f'clavicle_{s}':f'upperarm_{s}',f'upperarm_{s}':f'lowerarm_{s}',f'lowerarm_{s}':f'hand_{s}',f'thigh_{s}':f'calf_{s}',f'calf_{s}':f'foot_{s}',f'foot_{s}':f'ball_{s}',f'ball_{s}':f'ball_leaf_{s}'})
CH['hand_l']='middle_01_l'
for f in FS:
    for a,b in zip(PARTS,PARTS[1:]): CH[f+a+'l']=f+b+'l'
FZ=np.array([0,0,1.])
def frame(y,z): y=u_(y); x=u_(np.cross(y,z)); return np.stack([x,y,np.cross(x,y)],1)
def lh():
    i,p,h,m=(J[q+'l'] for q in ('index_01_','pinky_01_','hand_','middle_01_')); t=u_(i-p); return t,u_(np.cross(m-h,t))
def sec(n):
    s=n[-1]
    if n.startswith(('pelvis','spine','clav','upperarm')): return FZ,yaw(B['chest'])
    if n=='neck_01': return FZ,yaw(B['neck'])
    if n=='lowerarm_l': return FZ,u_(yaw(B['chest'])+lh()[0])
    if n=='lowerarm_r': return FZ,u_(yaw(B['chest'])+HR@KR[IX['hand_r']].T@FZ)
    if n=='hand_l': return FZ,lh()[0]
    if n.startswith(('thigh','calf')): return FZ,yaw(B['legs'][s]*(.8 if n[0]=='t' else 1))
    if n.startswith(('foot','ball')): return np.array([0,1.,0]),np.array([0,1.,0])
    return np.array([0,1.,0]),-lh()[1]
BR=np.zeros((65,3,3)); P=np.zeros((65,3))
for i,n in enumerate(NAMES):
    p=PAR[i]
    if n=='root': BR[i]=KR[i]; P[i]=J[n]; continue
    if n in J: P[i]=J[n]
    else: P[i]=P[p]+BR[p]@np.array(K[i]['t'])/S; J[n]=P[i]
    if n=='Head':
        y,r,d=np.radians(B['face']); up=np.array([np.sin(r),np.cos(r),0.]); f=yaw(B['face'][0]); f=f*np.cos(d)-np.array([0,1,0])*np.sin(d); BR[i]=frame(up if r else u_(np.cross(f,np.cross(np.array([0,1.,0]),f))),f)@frame(np.array([0,1.,0]),FZ).T@KR[i]
    elif n=='hand_r': BR[i]=HR
    elif n in CH: c=CH[n]; kz,mz=sec(n); BR[i]=frame(J[c]-P[i],mz)@frame(KP[IX[c]]-KP[i],kz).T@KR[i]
    else: BR[i]=BR[p]@(KR[p].T@KR[i])
# cloth that hangs on its own: extra joints, straight in the rest pose
LQ=[k['r'] for k in K]; EX=B.get('cape',[]); NCAPE=max(0,len(EX)-1)
LT=np.zeros((65,3)); RP=np.zeros((65,3))
for i in range(65):
    p=PAR[i]
    if p<0: continue
    LT[i]=BR[p].T@(P[i]-P[p])*S
    if NAMES[i]=='pelvis': LT[i]=KR[p].T@np.array([0,(P[i][1]-LOW)*S,KP[i][2]])
    RP[i]=RP[p]+KR[p]@LT[i]
if NCAPE:
    from numpy.linalg import inv
    def quat(R):
        import math; w=math.sqrt(max(0,1+R[0,0]+R[1,1]+R[2,2]))/2; return [(R[2,1]-R[1,2])/(4*w),(R[0,2]-R[2,0])/(4*w),(R[1,0]-R[0,1])/(4*w),w]
    bp=IX['spine_03']; BR=list(BR); KR_=list(KR); P=list(P); LT=list(LT); RP=list(RP)
    for k in range(NCAPE):
        n=f'cape_0{k+1}'; p=bp if k==0 else len(NAMES)-1; y=u_(np.array(EX[k])-np.array(EX[k+1])); R=frame(y,FZ); a=np.array(EX[k],float)
        kr=np.eye(3) # hangs plumb at rest
        NAMES.append(n); IX[n]=len(NAMES)-1; PAR.append(p); J[n]=a; BR.append(R); KR_.append(kr); P.append(a); lt=BR[p].T@(a-P[p])*S; LT.append(lt); RP.append(RP[p]+KR_[p]@lt); LQ.append(quat(KR_[p].T@kr))
    BR=np.array(BR); KR=np.array(KR_); P=np.array(P); LT=np.array(LT); RP=np.array(RP)
if __name__=='__main__':
    for i,n in enumerate(NAMES):
        if not n.endswith('_r') and PAR[i]>=0 and not ('_0' in n and n[0] in 'mr'): print(n.ljust(15),'rest',RP[i].round(3),'kit',KP[i].round(3) if i<65 else '','len',round(np.linalg.norm(LT[i]),3),round(np.linalg.norm(KP[i]-KP[PAR[i]]),3) if i<65 else '','R',round(np.linalg.norm(LT[IX[n[:-1]+'r']]),3) if n.endswith('_l') else '')
    print('wrist put at',J['hand_r'].round(3)); 
    for s in 'lr': print('grip length',s)
    def ang(a,b): return round(np.degrees(np.arccos(np.clip((np.trace(a.T@b)-1)/2,-1,1))),0)
    print('turn from the pose he was made in to rest:',{n:ang(BR[i],KR[i]) for i,n in enumerate(NAMES) if '_0' not in n or n.startswith('spine')})
