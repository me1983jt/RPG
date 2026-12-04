"""Blender-made FRM vs browser-made FRM: side-by-side 4x image + numbers. usage: cmp_browser.py BLENDER.FRM BROWSER.FRM OUT.png [frame,...]"""
import sys, os,os,json,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import frm,post3d
from PIL import Image,ImageDraw
PAL=post3d.PAL; LAB=post3d.srgb2lab(PAL.astype(np.float64))
def place(f,d,i):
    """frame pixels positioned relative to ground anchor (anchor at bottom-centre + sy)"""
    fr=f['dirs'][d][i]; return fr['px'],fr['w']//2,fr['h']-1-f['sy'][d]   # anchor col,row inside frame
def canvas(f,d,i,W=80,H=96,ax=40,ay=84):
    px,cx,cy=place(f,d,i); c=np.zeros((H,W),np.uint8); h,w=px.shape
    y0=ay-cy; x0=ax-cx; c[max(0,y0):y0+h,max(0,x0):x0+w]=px[max(0,-y0):H-y0,max(0,-x0):W-x0]; return c
def metrics(a,b):
    sh=post3d.SHADOW_IDX; ma=(a>0)&(a!=sh); mb=(b>0)&(b!=sh)
    iou=(ma&mb).sum()/max(1,(ma|mb).sum()); both=ma&mb
    de=np.sqrt(((LAB[a[both]]-LAB[b[both]])**2).sum(-1)); La=LAB[a[ma]][:,0].mean(); Lb=LAB[b[mb]][:,0].mean()
    sa=(a==sh).sum(); sb=(b==sh).sum()
    return dict(iou=round(float(iou),3),dE_mean=round(float(de.mean()),2),dE_median=round(float(np.median(de)),2),L_blender=round(float(La),1),L_browser=round(float(Lb),1),
                h_blender=int(np.ptp(np.nonzero(ma.any(1))[0])+1),h_browser=int(np.ptp(np.nonzero(mb.any(1))[0])+1),shadow_px=(int(sa),int(sb)))
def main(fa,fb,out,frames=None):
    A=frm.read_frm(fa); B=frm.read_frm(fb); frames=frames or list(range(A['fpd']))
    S=4; rows=[]; M=[]
    for i in frames:
        for lab,F in (('Blender',A),('browser',B)):
            tiles=[]
            for d in (2,1,0,5,4,3):
                c=canvas(F,d,i); rgb=PAL[c]; bg=np.array([84,80,72],np.uint8); rgb=np.where((c>0)[...,None],rgb,bg); tiles.append(rgb)
            rows.append((lab,i,np.concatenate(tiles,1)))
        for d in range(6): M.append(dict(frame=i,dir=d,**metrics(canvas(A,d,i),canvas(B,d,i))))
    W=rows[0][2].shape[1]*S; H=sum(r[2].shape[0]*S+14 for r in rows)
    im=Image.new('RGB',(W,H),(30,30,30)); dr=ImageDraw.Draw(im); y=0
    for lab,i,a in rows:
        dr.text((4,y+1),f'{lab}  frame {i}  (SE E NE NW W SW)',fill=(230,230,230)); y+=14
        im.paste(Image.fromarray(a).resize((a.shape[1]*S,a.shape[0]*S),Image.NEAREST),(0,y)); y+=a.shape[0]*S
    im.save(out)
    summ={k:round(float(np.mean([m[k] for m in M])),3) for k in ('iou','dE_mean','dE_median','L_blender','L_browser')}
    return dict(summary=summ,per=M)
if __name__=='__main__':
    fr=[int(x) for x in sys.argv[4].split(',')] if len(sys.argv)>4 else None
    r=main(sys.argv[1],sys.argv[2],sys.argv[3],fr); print(json.dumps(r['summary'])); json.dump(r,open(os.path.splitext(sys.argv[3])[0]+'.json','w'),indent=1)
