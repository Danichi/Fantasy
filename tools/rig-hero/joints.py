import numpy as np, json
K=json.load(open('rig_male_ranger.json')); NAMES=[k['name'] for k in K]; IX={n:i for i,n in enumerate(NAMES)}; PAR=[k['parent'] for k in K]
KW=np.array([np.array(k['world']).reshape(4,4).T for k in K]); KR=KW[:,:3,:3]/np.linalg.norm(KW[:,:3,:3],axis=1,keepdims=True); KP=KW[:,:3,3]
S=1.8/1.991; LOW=-.997
J={ 'root':(.0,LOW,-.03),'pelvis':(.015,.052,-.045),'spine_01':(.018,.189,-.01),'spine_02':(.018,.306,0),'spine_03':(.015,.453,0),'neck_01':(.010,.684,-.05),'Head':(.018,.775,-.02),
'clavicle_l':(.045,.65,.006),'upperarm_l':(.200,.58,-.115),'lowerarm_l':(.258,.30,-.115),'hand_l':(.322,.045,-.050),
'clavicle_r':(-.021,.65,.024),'upperarm_r':(-.195,.58,-.005),'lowerarm_r':(-.272,.30,.046),'hand_r':(-.272,.043,.124),
'thigh_l':(.115,.07,-.045),'calf_l':(.107,-.43,-.155),'foot_l':(.075,-.892,-.256),'ball_l':(.185,-.968,-.162),'ball_leaf_l':(.245,-.968,-.108),
'thigh_r':(-.085,.07,.01),'calf_r':(-.192,-.43,.120),'foot_r':(-.275,-.90,.100),'ball_r':(-.295,-.968,.240),'ball_leaf_r':(-.306,-.968,.318)}
def chain(n,s,p):
    for k,q in zip(('_01_','_02_','_03_','_04_leaf_'),p): J[n+k+s]=q
def mid(a,b,t): return tuple(np.array(a)+(np.array(b)-np.array(a))*t)
def fing(n,s,m,p,t,bend=.004):
    d=np.array(mid(p,t,.52)); chain(n,s,[m,p,tuple(d),t])
fing('index','l',(.336,-.038,.006),(.331,-.093,.007),(.303,-.128,.003)); fing('middle','l',(.340,-.040,-.018),(.333,-.097,-.017),(.303,-.131,-.019))
fing('ring','l',(.340,-.041,-.040),(.331,-.095,-.037),(.294,-.119,-.036)); fing('pinky','l',(.335,-.043,-.062),(.325,-.087,-.056),(.295,-.108,-.053))
chain('thumb','l',[(.306,.018,-.012),(.2915,-.018,.008),(.289,-.050,.016),(.2855,-.081,.022)])
fing('index','r',(-.247,-.052,.172),(-.242,-.100,.172),(-.225,-.130,.157)); fing('middle','r',(-.266,-.053,.156),(-.258,-.106,.156),(-.236,-.134,.138))
fing('ring','r',(-.276,-.053,.138),(-.270,-.104,.137),(-.247,-.133,.118)); fing('pinky','r',(-.282,-.051,.116),(-.276,-.096,.116),(-.259,-.119,.104))
chain('thumb','r',[(-.245,.018,.143),(-.220,-.016,.154),(-.217,-.050,.154),(-.2145,-.080,.155)])
P=np.array([J[n] for n in NAMES],float)
def yaw(d): a=np.radians(d); return np.array([np.sin(a),0,np.cos(a)])
def frame(y,z):
    y=y/np.linalg.norm(y); x=np.cross(y,z); x/=np.linalg.norm(x); return np.stack([x,y,np.cross(x,y)],1)
CH={'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'Head'}
for s in 'lr': CH.update({f'clavicle_{s}':f'upperarm_{s}',f'upperarm_{s}':f'lowerarm_{s}',f'lowerarm_{s}':f'hand_{s}',f'hand_{s}':f'middle_01_{s}',f'thigh_{s}':f'calf_{s}',f'calf_{s}':f'foot_{s}',f'foot_{s}':f'ball_{s}',f'ball_{s}':f'ball_leaf_{s}'})
for s in 'lr':
    for f in ('thumb','index','middle','ring','pinky'):
        for a,b in (('_01_','_02_'),('_02_','_03_'),('_03_','_04_leaf_')): CH[f+a+s]=f+b+s
FZ=np.array([0,0,1.]); body=yaw(15)
def sec(n):  # (reference direction in the kit, the same direction on the model)
    s=n[-1]
    if n in('pelvis','spine_01','spine_02','spine_03'): return FZ,body
    if n=='neck_01': return FZ,yaw(8)
    if n.startswith('clav'): return FZ,body
    if s in 'lr':
        i,p,h,m=(P[IX[q+s]] for q in ('index_01_','pinky_01_','hand_','middle_01_'))
        thumbward=(i-p)/np.linalg.norm(i-p); along=(m-h); palm=np.cross(along,thumbward)*(1 if s=='l' else -1); palm/=np.linalg.norm(palm)
        ki,kp=KP[IX['index_01_'+s]],KP[IX['pinky_01_'+s]]
        if n.startswith('hand'): return FZ,thumbward
        if n.startswith('upperarm'): return FZ,yaw(15)
        if n.startswith('lowerarm'): v=yaw(15)+thumbward; return FZ,v/np.linalg.norm(v)
        if n.startswith('thigh'): return FZ,yaw({'l':38,'r':-2}[s])
        if n.startswith('calf'): return FZ,yaw({'l':43,'r':-5}[s])
        if n.startswith('foot') or n.startswith('ball'): return np.array([0,1.,0]),np.array([0,1.,0])
        if n.startswith('thumb'): return np.array([0,1.,0]),-palm
        return np.array([0,1.,0]),-palm
    raise KeyError(n)
BR=np.zeros((65,3,3))
for i,n in enumerate(NAMES):
    if n=='root': BR[i]=KR[i]; continue
    if n=='Head':
        a=np.radians(4.5); up=np.array([np.sin(a),np.cos(a),0.]); BR[i]=frame(up,yaw(0))@frame(np.array([0,1.,0]),FZ).T@KR[i]; continue
    if n in CH:
        c=IX[CH[n]]; kz,mz=sec(n); BR[i]=frame(P[c]-P[i],mz)@frame(KP[c]-KP[i],kz).T@KR[i]
    else: BR[i]=BR[PAR[i]]@(KR[PAR[i]].T@KR[i])
def leaf_dirs(): return CH
# rest: kit orientations, offsets fitted to him (metres)
LT=np.zeros((65,3)); RP=np.zeros((65,3)); LQ=[k['r'] for k in K]
for i in range(65):
    p=PAR[i]
    if p<0: continue
    LT[i]=BR[p].T@(P[i]-P[p])*S; 
    if NAMES[i]=='pelvis': LT[i]=KR[p].T@np.array([0,(P[i][1]-LOW)*S,KP[i][2]])
    RP[i]=RP[p]+KR[p]@LT[i]
if __name__=='__main__':
    for i,n in enumerate(NAMES):
        if n[-1]!='r' and PAR[i]>=0: print(n.ljust(16),'rest',RP[i].round(3),'kit',KP[i].round(3),'len',round(np.linalg.norm(LT[i]),3),round(np.linalg.norm(KP[i]-KP[PAR[i]]),3),'R',round(np.linalg.norm(LT[IX[n[:-1]+'r']]),3) if n[-2:]=='_l' else '')
