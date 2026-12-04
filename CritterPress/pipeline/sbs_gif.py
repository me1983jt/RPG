"""Animated side-by-side, decoded from FRMs: top row = Blender-made, bottom row = browser-made, 6 facings in place.
usage: sbs_gif.py BLENDER.FRM BROWSER.FRM OUT.gif [scale]"""
import sys, os
from PIL import Image,ImageDraw
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import frm, preview3d as P
a,b,out=sys.argv[1:4]; S=int(sys.argv[4]) if len(sys.argv)>4 else 3
F=[frm.read_frm(a),frm.read_frm(b)]
cw=max(fr['w'] for f in F for d in f['dirs'] for fr in d)+6; ch=max(fr['h'] for f in F for d in f['dirs'] for fr in d)+16
order=[2,1,0,5,4,3]; frames=[]
for i in range(F[0]['fpd']):
    im=Image.new('RGBA',(cw*6,ch*2),P.BG); dr=ImageDraw.Draw(im)
    for r,(f,lab) in enumerate(zip(F,('Blender','browser (on-device)'))):
        dr.text((3,r*ch+1),lab,fill=(255,255,255))
        for k,d in enumerate(order):
            fr=f['dirs'][d][i]; ax=k*cw+cw//2; ay=r*ch+ch-6
            im.alpha_composite(P.rgba(fr['px']),(ax-fr['w']//2+f['sx'][d], ay-fr['h']+1+f['sy'][d]))
    frames.append(im.resize((im.width*S,im.height*S),Image.NEAREST).convert('RGB'))
frames[0].save(out,save_all=True,append_images=frames[1:],duration=int(1000/max(F[0]['fps'],1)),loop=0); print('ok',out)
