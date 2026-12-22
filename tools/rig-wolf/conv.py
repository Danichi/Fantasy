import numpy as np
for f in ('pos','nrm'):
    a=np.fromfile(f'raw_{f}.f32','f4').reshape(-1,3); b=np.stack([-a[:,2],a[:,1],a[:,0]],1).astype('f4')
    if f=='pos': print(b.min(0),b.max(0))
    b.tofile(f+'.f32')
