"""Remove tiny detached specks (<4 px, 8-connected) from a finished FRM in place: shadow crumbs under a lifted foot
and single-pixel fingertip islands. Header/offsets/timing are kept. usage: clean_frm.py FILE.FRM"""
import sys, os,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import frm
from scipy import ndimage as ndi
p=sys.argv[1]; f=frm.read_frm(p); n_rm=0
for d in range(6):
    for fr in f['dirs'][d]:
        occ=fr['px']>0; lab,n=ndi.label(occ,structure=np.ones((3,3)))
        for k in range(1,n+1):
            m=lab==k
            if m.sum()<4: fr['px'][m]=0; n_rm+=int(m.sum())
single=f['ndirs']==1
frm.write_frm(p,f['fps'],f['action'],f['dirs'],sx=f['sx'],sy=f['sy'],version=f['version'],single=single)
print('removed px',n_rm)
