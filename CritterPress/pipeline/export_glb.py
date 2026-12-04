"""Blend (CivRig character) -> phone-sized rigged GLB with FO2 action clips + render setup json.
args json: {"blend":..., "out": "X.glb", "name":"MF3DCV", "setup_json": optional path, "tex": 1024}
Clips use FO2 action codes: 'AA' (stand), 'AB' (walk, generic = E direction) and direction-specific 'AB_NE','AB_E',... (the walk
foot-lock compensates the engine's per-direction frame offsets, so each facing has its own baked pose).  Clip time t = frame/fps."""
import bpy, sys, json, os, math, importlib
import numpy as np
from mathutils import Vector, Matrix
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); import civlib as C
a=json.loads(sys.argv[sys.argv.index('--')+1])
OUT=a['out']; TEXDIR=os.path.splitext(OUT)[0]+'_tex'; os.makedirs(TEXDIR,exist_ok=True)
PPM=35; SS=8
sc=bpy.context.scene
import glob
for im in bpy.data.images:   # repair broken relative texture paths (copied .blend files)
    if im.filepath and not os.path.exists(bpy.path.abspath(im.filepath)):
        search_dirs=[d for d in (os.environ.get('MH_ASSETS'), os.environ.get('FO2_CIV3D'), os.path.join(HERE,'..','tex')) if d]
        hits=[h for d in search_dirs for h in glob.glob(d+'/**/'+os.path.basename(im.filepath),recursive=True)]
        if hits: im.filepath=hits[0]; im.reload(); print('FIXPATH',im.name,hits[0])
cam=C.setup_scene(ppm=PPM,ss=SS,samples=1)
def g(v): return [v[0],v[2],-v[1]]          # Blender Z-up -> glTF Y-up
def travel(o): return g((o.matrix_world.to_3x3()@Vector((0,0,-1))).normalized())
if a.get('setup_json'):
    mw=cam.matrix_world
    S=dict(note='Fallout 2 iso render setup exported from the Blender pipeline (civlib.setup_scene), glTF Y-up coords',
        ppm=PPM, ss=SS, sprite_w=56, sprite_h=88, res=[sc.render.resolution_x,sc.render.resolution_y], ortho_height=cam.data.ortho_scale,
        cam_pos=g(mw.translation), cam_forward=g((mw.to_3x3()@Vector((0,0,-1))).normalized()), cam_up=g((mw.to_3x3()@Vector((0,1,0))).normalized()),
        anchor_px=list(C.anchor_px(cam)), elev_deg=C.ELEV, dir_names=C.DIRN, dir_yaw_deg=[x+90 for x in C.DIR_ANG],
        key=dict(dir=travel(bpy.data.objects['Key']),energy=bpy.data.objects['Key'].data.energy,angle_deg=8),
        fill=dict(dir=travel(bpy.data.objects['Fill']),energy=bpy.data.objects['Fill'].data.energy,angle_deg=40),
        world=dict(color=[0.42,0.42,0.40],strength=0.55),
        shadow_sun=dict(dir=travel(bpy.data.objects['ShadowSun']),angle_deg=4),
        post=dict(sharpen=0.8,alpha_thr=0.5,shadow_thr=0.42,lab_weights=[0.8,1.15,1.15],usable='1..227',shadow_rgb=[26,23,20]),
        actions={'AA':dict(fps=8,frames=1,offsets=None),'AB':dict(fps=10,frames=8,offsets='vanilla HMJMPSAB (timing reference only)')})
    json.dump(S,open(a['setup_json'],'w'),indent=1)
rig=bpy.data.objects['CivRig']; ctl=C.Ctl()
# ---------- 1. record evaluated poses (IK/constraints included) ----------
CLIPS=[('AA','act_stand',1,[None]),('AB','act_walk_mocap',8,[0,1,2,3,4,5])]
rec={}
for code,mod,nf,dirs in CLIPS:
    m=importlib.import_module(mod)
    for d in dirs:
        frames=[]
        for f in range(nf):
            ctl.reset(); m.pose(ctl,f,PPM,1 if d is None else d); ctl.upd()
            frames.append({pb.name:pb.matrix.copy() for pb in rig.pose.bones})
        rec[code if d is None else f'{code}_{C.DIRN[d]}']=frames
rec['AB']=rec['AB_E']
# ---------- 2. strip constraints / helper empties ----------
for pb in rig.pose.bones:
    for c in list(pb.constraints): pb.constraints.remove(c)
for o in list(bpy.data.objects):
    if o.type in ('EMPTY','CAMERA','LIGHT') or o.name=='Ground': bpy.data.objects.remove(o)
ctl.reset()
order=[]
def walk(b):
    order.append(b.name)
    for c in b.children: walk(c)
for b in rig.data.bones:
    if b.parent is None: walk(b)
sc.render.fps=10; sc.render.fps_base=1
if not rig.animation_data: rig.animation_data_create()
fps={'AA':8,'AB':10}
for name,frames in rec.items():
    act=bpy.data.actions.new(name); act.use_fake_user=True; rig.animation_data.action=act
    keys=list(enumerate(frames))+([(1,frames[0])] if len(frames)==1 else [])
    for fi,M in keys:
        for bn in order:
            pb=rig.pose.bones[bn]; pb.matrix=M[bn]; bpy.context.view_layer.update()
        for pb in rig.pose.bones:
            pb.keyframe_insert('location',frame=fi,group=pb.name); pb.keyframe_insert('rotation_quaternion',frame=fi,group=pb.name); pb.keyframe_insert('scale',frame=fi,group=pb.name)
    for fc in act.fcurves:
        for k in fc.keyframe_points: k.interpolation='LINEAR'
    tr=rig.animation_data.nla_tracks.new(); tr.name=name; tr.strips.new(name,0,act); tr.mute=True
rig.animation_data.action=None; ctl.reset()
for pb in rig.pose.bones: pb.matrix_basis=Matrix()
rig.rotation_euler=(0,0,0); bpy.context.view_layer.update()
# ---------- 3. freeze modifiers (except Armature) & shape keys ----------
meshes=[o for o in bpy.data.objects if o.type=='MESH']
for o in meshes:
    bpy.context.view_layer.objects.active=o
    if o.data.shape_keys:
        o.shape_key_add(name='mix',from_mix=True)
        kb=o.data.shape_keys.key_blocks
        for k in list(kb)[:-1]: o.shape_key_remove(k)
        o.shape_key_remove(o.data.shape_keys.key_blocks[0])
    arm=[m for m in o.modifiers if m.type=='ARMATURE']
    for m in arm: m.show_viewport=False; m.show_render=False
    if any(m.type!='ARMATURE' for m in o.modifiers):
        dg=bpy.context.evaluated_depsgraph_get()
        nm=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
        old=o.data; o.data=nm
        for m in [m for m in o.modifiers if m.type!='ARMATURE']: o.modifiers.remove(m)
    for m in arm: m.show_viewport=True; m.show_render=True
# ---------- 4. bake every material to simple glTF materials ----------
sc.render.engine='CYCLES'; sc.cycles.samples=1; sc.cycles.use_denoising=False
bk=sc.render.bake; bk.use_pass_direct=False; bk.use_pass_indirect=False; bk.use_pass_color=True; bk.margin=6; bk.target='IMAGE_TEXTURES'
def src_info(mat):
    """roughness, alpha image (if Alpha is driven by a texture)"""
    pr=[n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]
    rough=pr.inputs['Roughness'].default_value; aimg=None
    for l in pr.inputs['Alpha'].links:
        if l.from_node.type=='TEX_IMAGE': aimg=l.from_node.image
    return rough,aimg
def simple(mat_name,img=None,attr=None,rough=0.8,alpha=False):
    m=bpy.data.materials.new(mat_name); m.use_nodes=True; nt=m.node_tree; pr=nt.nodes['Principled BSDF']
    pr.inputs['Roughness'].default_value=rough; pr.inputs['Specular IOR Level'].default_value=0.5
    if img:
        t=nt.nodes.new('ShaderNodeTexImage'); t.image=img; nt.links.new(t.outputs['Color'],pr.inputs['Base Color'])
        if alpha: nt.links.new(t.outputs['Alpha'],pr.inputs['Alpha']); m.blend_method='CLIP'; m.alpha_threshold=0.5
    if attr:
        t=nt.nodes.new('ShaderNodeVertexColor'); t.layer_name=attr; nt.links.new(t.outputs['Color'],pr.inputs['Base Color'])
    return m
report=[]
for o in meshes:
    for s in bpy.data.objects: s.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o
    mats=[s.material for s in o.material_slots]
    info=[src_info(m) for m in mats]
    rough=float(np.mean([r for r,_ in info])) if info else 0.8
    aimg=next((ai for _,ai in info if ai),None) if any(k in o.name.lower() for k in ('bob','ponytail','short','eyebrow','hair','braid','long0','afro')) else None
    nverts=len(o.data.vertices)
    flat=all(not any(n.type in('TEX_IMAGE','TEX_COORD') for n in m.node_tree.nodes) for m in mats)
    if flat:   # plain colour materials: keep as factors (exact, zero bytes)
        for i,m in enumerate(mats):
            pr=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]
            nm=simple(m.name+'_g',rough=pr.inputs['Roughness'].default_value)
            nm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=pr.inputs['Base Color'].default_value
            o.material_slots[i].material=nm
        report.append((o.name,'flat',nverts)); continue
    if o.data.uv_layers:
        size=a.get('tex',1024) if nverts>1500 else 512
        img=bpy.data.images.new(o.name+'_bc',size,size,alpha=bool(aimg))
        for m in mats:
            t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=img; m.node_tree.nodes.active=t
        bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'},margin=6)
        if aimg:   # carry the hair/eyebrow card alpha (same UVs) into the baked texture
            apx=np.array(aimg.pixels[:]); sw,sh=aimg.size; ap=apx.reshape(sh,sw,4)[...,3]
            ys=(np.arange(size)*sh//size); xs=(np.arange(size)*sw//size)
            px=np.array(img.pixels[:]).reshape(size,size,4); px[...,3]=ap[ys][:,xs]; img.pixels[:]=px.ravel()
        img.filepath_raw=os.path.join(TEXDIR,o.name.replace('.','_')+('.png' if aimg else '.jpg'))
        img.file_format='PNG' if aimg else 'JPEG'; img.save(); img.reload()
        nm=simple(o.name+'_g',img=img,rough=rough,alpha=bool(aimg))
        report.append((o.name,f'tex {size} alpha={bool(aimg)}',nverts))
    else:
        ca=o.data.color_attributes.new('Col','BYTE_COLOR','CORNER'); o.data.color_attributes.active_color=ca
        bk.target='VERTEX_COLORS'; bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'}); bk.target='IMAGE_TEXTURES'
        nm=simple(o.name+'_g',attr='Col',rough=rough); report.append((o.name,'vertex colours',nverts))
    o.data.materials.clear(); o.data.materials.append(nm)
    for p in o.data.polygons: p.material_index=0
print('MATREPORT',json.dumps(report))
# ---------- 5. export ----------
sc['fo2']=json.dumps(dict(name=a.get('name',os.path.splitext(os.path.basename(OUT))[0]),rig='CivRig (MPFB2 game_engine, 53 bones)',key_fps=10,
    clips={'AA':dict(frames=1,fps=8,offsets='zero'),'AB':dict(frames=8,fps=10,offsets='vanilla',per_direction=True)},
    dir_suffix=C.DIRN,ppm=PPM,licence='Body/clothes: MakeHuman/MPFB2 assets CC0. Walk: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu) clip 08_01, free to use.'))
for s in bpy.data.objects: s.select_set(s.type in ('MESH','ARMATURE'))
rig.data.pose_position='POSE'
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',use_selection=True,export_apply=False,export_yup=True,
    export_animations=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_frame_step=1,export_anim_single_armature=True,
    export_skins=True,export_all_influences=False,export_morph=False,export_vertex_color='MATERIAL',export_image_format='AUTO',
    export_jpeg_quality=88,export_extras=True,export_cameras=False,export_lights=False,export_reset_pose_bones=True,export_def_bones=False,
    export_optimize_animation_size=True,export_texcoords=True,export_normals=True)
print('EXPORTED',OUT,os.path.getsize(OUT))
