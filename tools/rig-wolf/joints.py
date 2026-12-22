import numpy as np
S=.88; G0=-.547   # model units -> metres; ground level under the rest stance
a_=np.array
HF=a_([-.788,0,.616]); HF/=np.linalg.norm(HF); HL=a_([HF[2],0,-HF[0]]); HO=a_([-.24,.25,.87])
head=lambda s,l,y: HO+HF*s+HL*l+a_([0,y-HO[1],0])
# model joints (x,y,z): his own mid-stride pose
M={ 'pelvis':(.083,.25,-.42),'spine':(.09,.295,-.2),'spine2':(.095,.305,0),'chest':(.093,.31,.2),'neck':(.062,.29,.42),'neck2':(.0,.31,.6),
 'head':tuple(head(-.165,0,.325)),'jaw':tuple(head(-.112,0,.195)),'muzzle_':tuple(head(.10,0,.15)),'chin_':tuple(head(.04,0,.07)),
 'earL':tuple(head(-.112,.108,.405)),'earL2':tuple(head(-.085,.125,.455)),'earLtip_':tuple(head(-.03,.135,.505)),'earR':tuple(head(-.112,-.108,.405)),'earR2':tuple(head(-.085,-.125,.46)),'earRtip_':tuple(head(-.03,-.128,.515)),
 'tail1':(.083,.283,-.525),'tail2':(.083,.178,-.62),'tail3':(.083,.05,-.725),'tail4':(.083,-.063,-.82),'tail5':(.083,-.168,-.90),'tailtip_':(.083,-.273,-.977),
 'fLb':(.135,.39,.35),'fLs':(.16,.168,.525),'fLe':(.155,.01,.41),'fLw':(.045,-.2,.693),'fLt':(.012,-.367,.667),'fLd_':(.0,-.45,.62),
 'fRb':(.03,.39,.33),'fRs':(-.045,.168,.46),'fRe':(-.062,.05,.278),'fRw':(-.078,-.315,.278),'fRt':(-.095,-.45,.325),'fRd_':(-.115,-.49,.43),
 'hLh':(.165,.25,-.40),'hLk':(.25,.047,-.21),'hLa':(.215,-.262,-.39),'hLt':(.24,-.457,-.2),'hLd_':(.265,-.475,-.1),
 'hRh':(.0,.25,-.40),'hRk':(-.075,-.03,-.378),'hRa':(-.045,-.2,-.725),'hRt':(-.075,-.462,-.70),'hRd_':(-.10,-.495,-.63) }
M={k:a_(v,float) for k,v in M.items()}
PAR={'pelvis':None,'spine':'pelvis','spine2':'spine','chest':'spine2','neck':'chest','neck2':'neck','head':'neck2','jaw':'head','earL':'head','earL2':'earL','earR':'head','earR2':'earR','tail1':'pelvis','tail2':'tail1','tail3':'tail2','tail4':'tail3','tail5':'tail4'}
for s in 'LR': PAR.update({f'f{s}b':'chest',f'f{s}s':f'f{s}b',f'f{s}e':f'f{s}s',f'f{s}w':f'f{s}e',f'f{s}t':f'f{s}w',f'h{s}h':'pelvis',f'h{s}k':f'h{s}h',f'h{s}a':f'h{s}k',f'h{s}t':f'h{s}a'})
NAMES=list(PAR); D=lambda a,b: np.linalg.norm(M[a]-M[b])
# rest stance (model units, x centred): square, level, head forward
def u(z,y): v=a_([0,y,z],float); return v/np.linalg.norm(v)
Q={}; 
for n in ('pelvis','spine','spine2','chest','neck','tail1','tail2','tail3','tail4','tail5','tailtip_'): Q[n]=a_([0,M[n][1],M[n][2]])
Q['neck2']=Q['neck']+u(1,.22)*D('neck','neck2'); Q['head']=Q['neck2']+u(1,.30)*D('neck2','head')
TILT=np.radians(20); hz=HF*np.cos(TILT)-a_([0,1,0])*np.sin(TILT); hy=np.cross(hz,HL); RH=np.stack([HL,hy,hz],1)   # head frame in his pose -> columns are rest x,y,z
for n in ('jaw','muzzle_','chin_','earL','earL2','earLtip_','earR','earR2','earRtip_'): Q[n]=Q['head']+RH.T@(M[n]-M['head'])
def sym(a,b):
    p,q=Q[a].copy(),Q[b].copy(); m=(p+q*a_([-1,1,1]))/2; Q[a]=m; Q[b]=m*a_([-1,1,1])
for t in ('ear#','ear#2','ear#tip_'): sym(t.replace('#','L'),t.replace('#','R'))
for n in ('jaw','muzzle_','chin_'): Q[n][0]=0
av=lambda a,b: (D('L'.join(a),'L'.join(b))+D('R'.join(a),'R'.join(b)))/2
F_=lambda x: ('f',x); H_=lambda x: ('h',x)
for s,g in (('L',1),('R',-1)):
    f=lambda n:f'f{s}{n}'; h=lambda n:f'h{s}{n}'
    Q[f('b')]=a_([g*.055,.39,.345]); Q[f('s')]=a_([g*.098,.175,.47]); 
    Q[f('e')]=Q[f('s')]+u(-.15,-.142)*av(F_('s'),F_('e')); Q[f('w')]=Q[f('e')]+u(.0,-1)*av(F_('e'),F_('w')); Q[f('t')]=Q[f('w')]+u(.045,-.15)*av(F_('w'),F_('t')); Q[f('d_')]=Q[f('t')]+a_([0,-.042,.10])
    Q[h('h')]=a_([g*.085,.25,-.40]); Q[h('k')]=Q[h('h')]+u(np.sin(np.radians(34)),-np.cos(np.radians(34)))*av(H_('h'),H_('k')); Q[h('a')]=Q[h('k')]+u(-np.sin(np.radians(50)),-np.cos(np.radians(50)))*av(H_('k'),H_('a')); Q[h('t')]=Q[h('a')]+u(.045,-.262)*av(H_('a'),H_('t')); Q[h('d_')]=Q[h('t')]+a_([0,-.036,.10])
    for n in 'k','a','t','d_': Q[h(n)][0]=g*.092
    for n in 'e','w','t','d_': Q[f(n)][0]=g*.088
CH={'pelvis':'spine','spine':'spine2','spine2':'chest','chest':'neck','neck':'neck2','neck2':'head','head':None,'jaw':None,'earL':'earL2','earL2':'earLtip_','earR':'earR2','earR2':'earRtip_','tail1':'tail2','tail2':'tail3','tail3':'tail4','tail4':'tail5','tail5':'tailtip_'}
for s in 'LR': CH.update({f'f{s}b':f'f{s}s',f'f{s}s':f'f{s}e',f'f{s}e':f'f{s}w',f'f{s}w':f'f{s}t',f'f{s}t':f'f{s}d_',f'h{s}h':f'h{s}k',f'h{s}k':f'h{s}a',f'h{s}a':f'h{s}t',f'h{s}t':f'h{s}d_'})
LAT={'pelvis':(1,-.02,-.03),'spine':(1,0,-.02),'spine2':(1,0,.02),'chest':(.995,-.01,.10)}   # which way his left points in his own pose
def lat(n):
    if n in LAT: v=a_(LAT[n],float)
    elif n[:2] in('fL','fR'): v=a_([.99,0,.12])
    elif n[0]=='h' and n[1] in 'LR': v=a_([1,0,-.03]) if n[1]=='L' else a_([1,0,0.])
    elif n.startswith('tail'): v=a_([1,0,-.03])
    elif n=='neck': v=a_([.95,0,.32])
    elif n=='neck2': v=a_([.80,0,.60])
    else: v=HL
    return v/np.linalg.norm(v)
def fr(d,x): d=d/np.linalg.norm(d); x=x-d*(x@d); x/=np.linalg.norm(x); return np.stack([x,np.cross(d,x),d],1)
R_={}
for n in NAMES:
    if CH[n] is None or n.startswith('ear'): R_[n]=RH
    else: R_[n]=fr(M[CH[n]]-M[n],lat(n))@fr(Q[CH[n]]-Q[n],a_([1.,0,0])).T
for f,dy in (('fL',.016),('fR',-.004),('hL',.013),('hR',-.017)): M[f+'t']=M[f+'t']+R_[f+'t']@a_([0,dy,0])   # every sole on the same ground
if __name__=='__main__':
    for a,b in (('fLb','fLs'),('fLs','fLe'),('fLe','fLw'),('fLw','fLt'),('hLh','hLk'),('hLk','hLa'),('hLa','hLt'),('neck','neck2'),('neck2','head')): print(a,b,D(a,b).round(3),D(a.replace('L','R'),b.replace('L','R')).round(3),np.linalg.norm(Q[a]-Q[b]).round(3))
    print({k:((v-[0,G0,0])*S).round(3).tolist() for k,v in Q.items()})
    for n in NAMES: print(n,'turned',np.degrees(np.arccos(np.clip((np.trace(R_[n])-1)/2,-1,1))).round(),end=' ')
