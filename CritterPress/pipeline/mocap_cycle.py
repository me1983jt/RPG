"""Extract one clean, loop-closed gait cycle from a CMU mocap .npz (made by mocap_extract.py).
Output JSON: joint positions in a character frame (X = character left, F = forward, Z = up; mocap units),
sampled at N phases from left heel strike (phase 0) to the next left heel strike (phase 1, excluded).
usage: python3 mocap_cycle.py in.npz out.json [--n 64] [--cycle k]"""
import numpy as np,json,sys,argparse
JOINTS=['Hips','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase','LowerBack','Spine','Spine1',
        'Neck','Neck1','Head','HeadTop','LeftShoulder','LeftArm','LeftForeArm','LeftHand','LeftFingerBase','RightShoulder','RightArm','RightForeArm','RightHand','RightFingerBase']
def load(path):
    z=np.load(path); P={}
    for j in JOINTS:
        P[j]=z['T_Head'] if j=='HeadTop' else z['H_'+j]
    return P,int(z['fps'])
def heel_strikes(P,side):
    rel=P[side+'Foot'][:,1]-P['Hips'][:,1]       # in char frame after transform: index1 = forward
    n=len(rel); w=12
    return [i for i in range(w,n-w) if rel[i]==rel[i-w:i+w+1].max()]
def build(path,N=64,cycle=None):
    P,fps=load(path)
    H=P['Hips']; d=H[-1]-H[0]; u=np.array([d[0],d[1],0.]); u/=np.linalg.norm(u)
    z=np.array([0,0,1.]); l=np.cross(z,u)
    M=np.stack([l,u,z])                                    # rows: X(left),F,Z
    Q={j:(v.astype(np.float64)@M.T) for j,v in P.items()}
    hsL=heel_strikes(Q,'Left'); hsR=heel_strikes(Q,'Right')
    legs=[np.linalg.norm(Q['LeftUpLeg']-Q['LeftLeg'],axis=1)+np.linalg.norm(Q['LeftLeg']-Q['LeftFoot'],axis=1)]
    Lm=float(np.median(legs))
    pairs=list(zip(hsL[:-1],hsL[1:]))
    if cycle is None:   # most central cycle
        mid=len(H)/2; cycle=int(np.argmin([abs((a+b)/2-mid) for a,b in pairs]))
    t0,t1=pairs[cycle]; T=t1-t0
    def at(j,t):
        i=int(np.floor(t)); a=t-i; return Q[j][i]*(1-a)+Q[j][min(i+1,len(H)-1)]*a
    stride=float(at('Hips',t1)[1]-at('Hips',t0)[1])
    ph=np.arange(N)/N; out={}
    for j in JOINTS:
        r=at(j,t1)-at(j,t0)-np.array([0,stride,0])       # loop-closure residual
        out[j]=[(at(j,t0+p*T)-p*r).tolist() for p in ph]
    # lateral drift of hips removed above; centre X on mean hips
    xm=np.mean([v[0] for v in out['Hips']])
    for j in JOINTS:
        for v in out[j]: v[0]-=xm
    ga=float(min(min(v[2] for v in out['LeftFoot']),min(v[2] for v in out['RightFoot'])))
    rhs=[(h-t0)/T for h in hsR if t0<h<t1]
    # flat foot angle = median toe angle over the lowest 30% ankle heights
    ang=[];
    for s in ('Left','Right'):
        A=np.array(out[s+'Foot']); B=np.array(out[s+'ToeBase']); a=np.degrees(np.arctan2(B[:,2]-A[:,2],B[:,1]-A[:,1]))
        low=A[:,2]<np.percentile(A[:,2],30); ang.append(np.median(a[low]))
    return dict(src=path,fps=fps,frames=[int(t0),int(t1)],cycle_s=T/fps,stride=stride,leg=Lm,stride_per_leg=stride/Lm,
                ground_ankle=ga,right_hs_phase=rhs,flat_foot_deg=float(np.mean(ang)),N=N,joints=out)
if __name__=='__main__':
    ap=argparse.ArgumentParser(); ap.add_argument('inp'); ap.add_argument('out'); ap.add_argument('--n',type=int,default=64); ap.add_argument('--cycle',type=int)
    a=ap.parse_args(); r=build(a.inp,a.n,a.cycle); json.dump(r,open(a.out,'w'))
    print({k:v for k,v in r.items() if k!='joints'})
