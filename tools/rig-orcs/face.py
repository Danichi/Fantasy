import sys; from pose import *
nm='stand'; c=solve(POSES[nm])[1][IX['Head']]+[0,.1,0]
q=[(nm,a,((np.cos(np.radians(a))*c[0]-.25+np.sin(np.radians(a))*c[2],c[1]-.25),(np.cos(np.radians(a))*c[0]+.25+np.sin(np.radians(a))*c[2],c[1]+.25)),.1) for a in (0,20,40,90)]
with Pool(3) as p: sheet(p.map(job,q),out+'_f.png')
