"""Original walk cycle for the 3D civilian.
Timing/pacing only from vanilla HMJMPSAB: 8 frames/dir, 10 fps, per-frame body advance from its E-direction frame offsets
(9,6,9,9,9,6,11,10 px; cycle = 69 px). Feet are planted in world space so they do not slide when the engine applies those offsets."""
import math
from mathutils import Vector
NFRAMES=8
OX=[9,6,9,9,9,6,11,10]
CUM=[sum(OX[:i+1]) for i in range(8)]
R=[c-CUM[0] for c in CUM]          # body advance at frame i (frame 0 = 0)
S=sum(OX)                           # 69 px per cycle
A_FRONT=17                          # px heel ahead of body at contact
CONTACT={'l':2,'r':6}
import math as _m
VAN={0:[(3,-4),(5,-2),(5,0),(3,-7),(4,-3),(5,-1),(5,-1),(4,-7)],1:[(9,0),(6,0),(9,0),(9,0),(9,0),(6,0),(11,0),(10,0)],
     2:[(1,1),(4,6),(5,7),(4,0),(4,0),(5,3),(6,8),(5,0)],3:[(-3,0),(-4,4),(-6,6),(-3,0),(-3,1),(-5,6),(-5,7),(-5,1)],
     4:[(-9,0),(-6,0),(-9,0),(-8,0),(-9,0),(-7,0),(-10,0),(-11,0)],5:[(-2,-1),(-5,-1),(-5,-1),(-4,-6),(-4,-5),(-5,-2),(-4,-1),(-5,-8)]}
ANG=[60,0,-60,-120,180,120]; E_=_m.sin(_m.radians(25.4))
def pacing(d):
    """body advance per frame for direction d, in world px, projected from vanilla screen offsets (least squares)"""
    a=_m.radians(ANG[d]); ux,uy=_m.cos(a),-_m.sin(a)*E_
    cx=cy=0; cum=[]
    for ox,oy in VAN[d]: cx+=ox; cy+=oy; cum.append((cx*ux+cy*uy)/(ux*ux+uy*uy))
    return [c-cum[0] for c in cum], cum[-1]
DIR=1
def Ru(t):
    R_,S_=pacing(DIR); return R_[t%8]+S_*(t//8)
def foot_state(side,f):
    tc0=CONTACT[side]; p=(f-tc0)%8; tc=f-p
    S_=pacing(DIR)[1]; Pc=Ru(tc)+A_FRONT*S_/69.0
    if p<=4:
        W=Pc; lift=0.0; pitch=[16,4,0,-4,-24][p]; air=False
    else:
        k=[0.14,0.50,0.86][p-5]; W=Pc+S_*k
        lift=[0.085,0.075,0.035][p-5]; pitch=[-38,-12,8][p-5]; air=True
    return W-Ru(f), lift, pitch, air
# sagittal foot geometry (f = forward, z = up) relative to the ankle at rest
def pivot_ankle(ankle_rest_z, pitch, f_local):
    import math
    th=math.radians(pitch)
    if pitch>=0: piv=(-0.055,0.0)      # heel
    else: piv=(0.125,0.0)              # ball of foot
    rel=(0-piv[0], ankle_rest_z-piv[1])
    rf=rel[0]*math.cos(th)-rel[1]*math.sin(th); rz=rel[0]*math.sin(th)+rel[1]*math.cos(th)
    return f_local+piv[0]+rf, piv[1]+rz
def pose(c,f,ppm,d=1):
    global DIR; DIR=d
    m=1.0/ppm
    ph=2*math.pi*(f-2)/8
    feet={}
    for s,sg in (('l',1),('r',-1)):
        fl,lift,pitch,air=foot_state(s,f)
        ar=c.ankle_rest(s); fl_m=fl*m
        if air: af,az=fl_m, ar.z+lift
        else: af,az=pivot_ankle(ar.z,pitch,fl_m)
        feet[s]=(Vector((sg*0.105,ar.y-af,az)),pitch)
    # pelvis height: gait profile, limited by leg reach
    prof={0:-0.012,1:-0.002,2:-0.028,3:-0.045,4:-0.012,5:-0.002,6:-0.028,7:-0.045}[f]
    hip0={s:c.rest['thigh_'+s].translation for s in 'lr'}
    L=c.leg*0.985; need=0.0
    dz=prof
    for s in 'lr':
        a,_=feet[s]; h=hip0[s].copy(); horiz=((h.x*0.9-a.x)**2+(h.y-a.y)**2)**0.5
        zmax=a.z+max(L*L-horiz*horiz,0)**0.5-h.z
        dz=min(dz,zmax)
    sway=0.012*math.sin(ph)   # toward stance leg
    c.pelvis(sway,0.0,dz)
    tw=-7*math.cos(ph)
    c.rotate('pelvis',(0,0,1),tw); c.rotate('pelvis',(0,1,0),2.5*math.sin(ph))
    c.rotate('spine_01',(0,0,1),-0.5*tw); c.rotate('spine_03',(0,0,1),-0.9*tw)
    c.rotate('spine_01',(1,0,0),-3)        # slight forward lean
    c.rotate('neck_01',(0,0,1),0.4*tw); c.rotate('neck_01',(1,0,0),2)
    for s,sg in (('l',1),('r',-1)):
        phi=(-1 if s=='l' else 1)*(-22*math.cos(ph))
        p=math.radians(phi)
        c.aim('upperarm_'+s,(sg*0.16,-math.sin(p),-math.cos(p)))
        b=math.radians(14+16*max(0,phi/22))
        c.aim('lowerarm_'+s,(sg*0.09,-math.sin(p+b),-math.cos(p+b)))
        c.rotate('hand_'+s,(0,0,1),sg*-10)
        for fn in ('index','middle','ring','pinky'):
            for i in (1,2,3): c.rotate(f'{fn}_0{i}_{s}',(sg*1,0,0),-30)
    for s in 'lr':
        pos,pitch=feet[s]; c.foot(s,pos,pitch)
