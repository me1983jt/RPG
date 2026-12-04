import struct, numpy as np
from PIL import Image
def read_frm(path_or_bytes):
    b = open(path_or_bytes,'rb').read() if isinstance(path_or_bytes,str) else path_or_bytes
    ver,fps,act,fpd = struct.unpack('>IHHH',b[:10])
    sx = struct.unpack('>6h',b[10:22]); sy = struct.unpack('>6h',b[22:34])
    offs = struct.unpack('>6I',b[34:58]); size = struct.unpack('>I',b[58:62])[0]
    dirs=[]; seen={}
    for d in range(6):
        if offs[d] in seen: dirs.append(dirs[seen[offs[d]]]); continue
        seen[offs[d]]=d
        p=62+offs[d]; frames=[]
        for f in range(fpd):
            w,h,n = struct.unpack('>HHI',b[p:p+8]); ox,oy=struct.unpack('>hh',b[p+8:p+12])
            px=np.frombuffer(b[p+12:p+12+n],np.uint8).reshape(h,w).copy()
            frames.append(dict(w=w,h=h,ox=ox,oy=oy,px=px)); p+=12+n
        dirs.append(frames)
    ndirs=len(seen)
    return dict(version=ver,fps=fps,action=act,fpd=fpd,sx=sx,sy=sy,offs=offs,size=size,dirs=dirs,ndirs=ndirs,filesize=len(b))
def write_frm(path, fps, action, dirs, sx=(0,)*6, sy=(0,)*6, version=4, single=False):
    data=b''; offs=[]
    for d in range(6):
        if single and d>0: offs.append(0); continue
        offs.append(len(data))
        for fr in dirs[d]:
            px=np.ascontiguousarray(fr['px'],np.uint8); h,w=px.shape
            data+=struct.pack('>HHIhh',w,h,w*h,fr['ox'],fr['oy'])+px.tobytes()
    hdr=struct.pack('>IHHH',version,fps,action,len(dirs[0]))+struct.pack('>6h',*sx)+struct.pack('>6h',*sy)+struct.pack('>6I',*offs)+struct.pack('>I',len(data))
    assert len(hdr)==62
    open(path,'wb').write(hdr+data)
def load_pal(path):
    p=np.frombuffer(open(path,'rb').read()[:768],np.uint8).reshape(256,3).astype(np.int32)
    return np.clip(p*4,0,255).astype(np.uint8)
def to_rgba(px,pal):
    rgb=pal[px]; a=np.where(px==0,0,255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb,a]),'RGBA')
