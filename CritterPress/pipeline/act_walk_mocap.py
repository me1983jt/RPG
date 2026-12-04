"""Walk cycle driven by real motion capture (CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu).
A loop-closed gait cycle (mocap_cycle.py) is retargeted onto the MPFB game_engine rig:
  * legs: IK to the mocap ankle path (world space, scaled to our leg length), foot pitch from the mocap foot;
  * pelvis/spine/neck: mocap segment orientations (tilt + twist) applied on top of our rest pose;
  * arms: mocap upper-arm / forearm directions.
Timing/pacing from vanilla HMJMPSAB only: 8 frames/dir, 10 fps, per-frame body advance from its offsets (act_walk.pacing),
left heel strike on frame HS (vanilla contact frames are 2 and 6), so planted feet stay fixed in world space when the
engine moves the sprite by those offsets.
Env: CIV_MOCAP = cycle json (default 08_01), CIV_MOCAP_HS = heel-strike frame (default 2)."""
import math,json,os
import numpy as np
from mathutils import Vector,Matrix
import act_walk
NFRAMES=8
CYC=os.environ.get('CIV_MOCAP',os.path.join(os.path.dirname(os.path.abspath(__file__)),'mocap','cmu_08_01_walk.cycle.json'))
HS=int(os.environ.get('CIV_MOCAP_HS','2'))
ARM_OUT=float(os.environ.get('CIV_MOCAP_ARMOUT','0.16'))   # min lateral component of arm direction (keeps hands off the coat)
_J=None
ELBOW_DAMP=float(os.environ.get('CIV_MOCAP_ELBOW','0.3'))
ELBOW_MAX=float(os.environ.get('CIV_MOCAP_ELBOW_MAX','38'))
def J():
    global _J
    if _J is None: _J=json.load(open(CYC))
    return _J
def sample(name,u):
    """joint at unwrapped phase u (cycles; may be <0 or >=1), mocap char frame, loop-continuous in forward"""
    j=J(); N=j['N']; k=math.floor(u); p=(u-k)*N; i=int(math.floor(p)); a=p-i
    A=np.array(j['joints'][name][i%N]); B=np.array(j['joints'][name][(i+1)%N])
    if i+1>=N: B=B+np.array([0,j['stride'],0])
    v=A*(1-a)+B*a; v[1]+=k*j['stride']; return v
def frame_of(lat,up):
    lat=lat/np.linalg.norm(lat); up=up-lat*np.dot(up,lat); up/=np.linalg.norm(up); f=np.cross(up,lat)
    return np.stack([lat,f,up],1)
def to_rig(v):            # mocap char frame (X left, F fwd, Z up) -> rig armature space (X left, -Y fwd, Z up)
    return Vector((v[0],-v[1],v[2]))
def orient(c,bname,R):
    """set bone rotation = R (3x3 in mocap char frame, delta from neutral upright) applied to the bone's rest matrix"""
    S=np.diag([1,-1,1]); Rr=Matrix((S@R@S).tolist())
    pb=c.rig.pose.bones[bname]; c.upd()
    m=(Rr@c.rest[bname].to_3x3()).to_4x4(); m.translation=pb.matrix.translation; pb.matrix=m; c.upd()
def _v(P,spec):
    if isinstance(spec,tuple) and spec[0]=='mid':
        a=_v(P,spec[1]); b=_v(P,spec[2]); return a/np.linalg.norm(a)+b/np.linalg.norm(b)
    a,b=spec; return P(b)-P(a)
def seg_frame(P,lat,up): return frame_of(_v(P,lat),_v(P,up))
HIPL=('RightUpLeg','LeftUpLeg'); SHL=('RightArm','LeftArm')
SEG={'pelvis':(HIPL,('Hips','Spine')),'spine_01':(('mid',HIPL,SHL),('Spine','Spine1')),'spine_02':(('mid',HIPL,SHL),('Spine','Spine1')),
     'spine_03':(SHL,('Spine1','Neck1')),'neck_01':(SHL,('Neck1','Head')),'head':(SHL,('Head','HeadTop'))}
LEAN=np.array(Matrix.Rotation(-math.radians(float(os.environ.get("CIV_MOCAP_LEAN","5"))),3,'X'))  # slight forward lean
MEAN={}
def _means():
    j=J()
    for bn,(lat,up) in SEG.items():
        Ls=[];Us=[]
        for i in range(j['N']):
            P=lambda n:np.array(j['joints'][n][i]); Ls.append(_v(P,lat)); Us.append(_v(P,up))
        L=np.mean([x/np.linalg.norm(x) for x in Ls],0); U=np.mean([x/np.linalg.norm(x) for x in Us],0)
        MEAN[bn]=frame_of(L,U)
CROUCH=float(os.environ.get('CIV_MOCAP_CROUCH','0.025'))   # m: soft knees through mid-stance
PH0=float(os.environ.get('CIV_MOCAP_PH0','-1'))   # phase shift so frame HS is the actual heel contact (-1 = auto)
STANCE=(0,4)     # frames after own heel strike that are planted (vanilla: contact .. 4 frames later)
def pacing2d(d):
    """vanilla cumulative screen offsets -> body advance on the ground (forward, lateral=character-left), world px, frame 0 = 0.
    Diagonal vanilla offsets zig-zag; solving both ground axes lets planted feet compensate exactly."""
    a=math.radians(act_walk.ANG[d]); E=act_walk.E_
    uf=(math.cos(a),-math.sin(a)*E); ul=(math.cos(a+math.pi/2),-math.sin(a+math.pi/2)*E)
    det=uf[0]*ul[1]-uf[1]*ul[0]; cx=cy=0; F=[]; L=[]
    for ox,oy in act_walk.VAN[d]:
        cx+=ox; cy+=oy; F.append((cx*ul[1]-cy*ul[0])/det); L.append((uf[0]*cy-uf[1]*cx)/det)
    return [x-F[0] for x in F],[x-L[0] for x in L],F[-1],L[-1]
def stance_frame(side,f):
    hs=HS if side=='l' else (HS+4)%NFRAMES
    k=(f-hs)%NFRAMES
    return k if STANCE[0]<=k<=STANCE[1] else None
def flat_spot(c,side,k,ppm,d):
    """world forward position of the ankle during the flat-foot part of this step (mocap, scaled)"""
    j=J(); Rpx,Lpx,Spx,SLpx=pacing2d(d); sf=(Spx/ppm)/j['stride']; ms='Left' if side=='l' else 'Right'
    hs=HS if side=='l' else HS+4
    u0=(hs-HS)/NFRAMES+PH0; best=None
    for t in np.linspace(u0,u0+0.5,41):          # pick the instant the foot is flattest & lowest
        a=sample(ms+'Foot',t); b=sample(ms+'ToeBase',t)
        ang=abs(math.degrees(math.atan2(b[2]-a[2],b[1]-a[1]))-j['flat_foot_deg'])
        sc=ang+3*(a[2]-j['ground_ankle'])
        if best is None or sc<best[0]: best=(sc,a[1])
    return sf*best[1]-c._mc[1]
def _auto_ph0():
    global PH0
    if PH0>=0: return
    j=J(); g=j['ground_ankle']; zs=[v[2] for v in j['joints']['LeftFoot']]; N=j['N']
    lo=min(zs[:N//2]); i=next(i for i in range(N//2) if zs[i]-lo<0.25*(zs[0]-lo)+0.05)
    PH0=i/N
def pose(c,f,ppm,d=1):
    _auto_ph0()
    if not MEAN: _means()
    j=J(); act_walk.DIR=d
    Rpx,Lpx,Spx,SLpx=pacing2d(d)
    u=(f-HS)/NFRAMES+PH0
    s=c.leg/j['leg']                               # mocap units -> metres (by leg length)
    sf=(Spx/ppm)/j['stride']                       # forward scale so one cycle advances exactly the vanilla pace
    # constant so the pelvis sits over the anchor on average
    if not hasattr(c,'_mc') or c._mc[0]!=(d,ppm):
        C=np.mean([sf*sample('Hips',(g-HS)/NFRAMES)[1]-Rpx[g]/ppm for g in range(NFRAMES)])
        c._mc=((d,ppm),C)
    C=c._mc[1]
    def P(name):
        v=sample(name,u); return np.array([s*v[0]+(u*SLpx-Lpx[f])/ppm, sf*v[1]-Rpx[f]/ppm-C, s*(v[2]-j['ground_ankle'])])
    # ---------- pelvis position (hip joints centre) ----------
    hipc=(P('LeftUpLeg')+P('RightUpLeg'))/2
    rest_hip=(c.rest['thigh_l'].translation+c.rest['thigh_r'].translation)/2
    ank0=c.ankle_rest('l').z
    tgt=Vector((hipc[0],-hipc[1],hipc[2]+ank0))
    # ---------- feet ----------
    feet={}
    for side,ms in (('l','Left'),('r','Right')):
        a=P(ms+'Foot'); t=P(ms+'ToeBase')
        ang=math.degrees(math.atan2(t[2]-a[2],t[1]-a[1]))-j['flat_foot_deg']
        ar=c.ankle_rest(side)
        pos=Vector((ar.x+(u*SLpx-Lpx[f])/ppm,-a[1],a[2]+ank0))         # our own stance width, + engine lateral compensation
        g=stance_frame(side,f)
        if g is not None:
            # foot lock: the flat-foot ankle spot of this step is fixed in world space; roll over the heel (toe up)
            # or the ball (heel up) about that spot, so the contact point never slides
            W=flat_spot(c,side,f-g,ppm,d)-(Spx/ppm if f<(HS if side=='l' else HS+4) else 0.0)
            fw,fz=act_walk.pivot_ankle(ank0,ang,W-Rpx[f]/ppm)
            uu=(f-g-HS)/NFRAMES   # phase of this step's own contact frame -> its lateral spot
            pos=Vector((ar.x+(uu*SLpx-Lpx[f])/ppm,-fw,fz))
        feet[side]=(pos,ang)
    # limit pelvis height by leg reach (stretched stride can exceed it)
    L=c.leg*0.998; dz=tgt.z-rest_hip.z-CROUCH
    for side in 'lr':
        a,_=feet[side]; h=c.rest['thigh_'+side].translation+Vector((tgt.x-rest_hip.x,tgt.y-rest_hip.y,0))
        horiz=((h.x-a.x)**2+(h.y-a.y)**2)**0.5
        zmax=a.z+max(L*L-horiz*horiz,0)**0.5-h.z
        dz=min(dz,zmax)
    c.pelvis(tgt.x-rest_hip.x,tgt.y-rest_hip.y,dz)
    # ---------- trunk orientation ----------
    hipl=P('LeftUpLeg')-P('RightUpLeg'); shl=P('LeftArm')-P('RightArm')
    for bn,(lat,up) in SEG.items():
        R=seg_frame(P,lat,up)@MEAN[bn].T           # deviation from the cycle-mean posture
        if bn=='spine_01': R=R@LEAN
        orient(c,bn,R)
    # ---------- arms ----------
    for side,ms,sg in (('l','Left',1),('r','Right',-1)):
        up_=P(ms+'ForeArm')-P(ms+'Arm'); up_/=np.linalg.norm(up_)
        lo_=P(ms+'Hand')-P(ms+'ForeArm'); lo_/=np.linalg.norm(lo_)
        ang=math.acos(max(-1,min(1,float(np.dot(up_,lo_))))); new=min(ang*(1-ELBOW_DAMP),math.radians(ELBOW_MAX))
        if ang>1e-4:                                                         # soften elbow flexion (relaxed arms, heavy coat)
            w=lo_-up_*np.dot(up_,lo_); w/=np.linalg.norm(w); lo_=up_*math.cos(new)+w*math.sin(new)
        for bn,v,mn in (('upperarm_'+side,up_,ARM_OUT),('lowerarm_'+side,lo_,ARM_OUT*0.6)):
            v=v.copy()
            if sg*v[0]<mn: v[0]=sg*mn
            c.aim(bn,to_rig(v/np.linalg.norm(v)))
        c.rotate('hand_'+side,(0,0,1),sg*-10)
        for fn in ('index','middle','ring','pinky'):
            for i in (1,2,3): c.rotate(f'{fn}_0{i}_{side}',(sg*1,0,0),-30)
    for side in 'lr':
        pos,ang=feet[side]; c.foot(side,pos,ang)
