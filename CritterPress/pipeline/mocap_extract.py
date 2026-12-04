"""Blender: import a CMU BVH and dump world joint positions (Z-up) per mocap frame to .npz.
usage: blender -b --python mocap_extract.py -- in.bvh out.npz"""
import bpy,sys,numpy as np
a=sys.argv[sys.argv.index('--')+1:]; src,dst=a[0],a[1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_anim.bvh(filepath=src,global_scale=1.0,update_scene_fps=False,update_scene_duration=True,rotate_mode='NATIVE',axis_forward='-Z',axis_up='Y')
arm=bpy.context.selected_objects[0]; f0,f1=map(int,arm.animation_data.action.frame_range)
names=[b.name for b in arm.pose.bones]
out={n:[] for n in names}; tails={n:[] for n in names}
sc=bpy.context.scene
for f in range(f0,f1+1):
    sc.frame_set(f)
    for n in names:
        pb=arm.pose.bones[n]; out[n].append(tuple(arm.matrix_world@pb.head)); tails[n].append(tuple(arm.matrix_world@pb.tail))
d={'H_'+n:np.array(v,np.float32) for n,v in out.items()}; d.update({'T_'+n:np.array(v,np.float32) for n,v in tails.items()})
fps=round(1/float(open(src).read().split('Frame Time:')[1].split()[0]))
np.savez_compressed(dst,fps=fps,names=np.array(names),**d); print('OK',dst,f1-f0+1,'frames',fps,'fps',names)
