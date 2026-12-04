# Plain base body (CC0 MPFB2 human + CC0 MakeHuman clothes, desaturated to neutral grey) for re-dressing later.
# Same 'CivRig' game_engine rig as MF3DCV/MFCIVF so all clips are shared.  args: {"gender":1|0,"out":path}
import bpy, sys, json, os
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
A=os.environ.get('MH_ASSETS',''); T=os.environ.get('GLB_TEX','')
if not A or not T:
    raise SystemExit('Set MH_ASSETS to your MakeHuman/MPFB2 asset root and GLB_TEX to the grey clothing textures folder.')
A=A.rstrip('/')+'/'; T=T.rstrip('/')+'/'
cfg=json.loads(sys.argv[sys.argv.index('--')+1]); g=cfg['gender']
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
md=TargetService.get_default_macro_info_dict()
if g: md.update(gender=1.0, age=0.5, muscle=0.6, weight=0.6, height=0.55, proportions=0.6, race={'caucasian':0.34,'african':0.33,'asian':0.33})
else: md.update(gender=0.0, age=0.5, muscle=0.5, weight=0.55, height=0.55, proportions=0.6, race={'caucasian':0.34,'african':0.33,'asian':0.33})
bm=HumanService.create_human(macro_detail_dict=md, scale=0.1)
rig=HumanService.add_builtin_rig(bm,"game_engine"); rig.name='CivRig'; bm.name='CivBody'
skin='middleage_caucasian_male' if g else 'middleage_caucasian_female'
HumanService.set_character_skin(A+f'skins/{skin}/{skin}.mhmat', bm, skin_type="MAKESKIN")
def add(p,kind): return HumanService.add_mhclo_asset(A+p, bm, asset_type=kind, subdiv_levels=0)
add('eyes/low-poly/low-poly.mhclo','Eyes'); add('eyebrows/eyebrow001/eyebrow001.mhclo','Eyebrows')
suit=add('clothes/male_casualsuit01/male_casualsuit01.mhclo' if g else 'clothes/female_casualsuit01/female_casualsuit01.mhclo','Clothes')
shoes=add('clothes/shoes01/shoes01.mhclo','Clothes')
hair=add('hair/short02/short02.mhclo' if g else 'hair/ponytail01/ponytail01.mhclo','Hair')
def swap_tex(obj,newpath):
    for slot in obj.material_slots:
        for n in slot.material.node_tree.nodes:
            if n.type=='TEX_IMAGE' and n.image and 'diffuse' in n.image.filepath.lower(): n.image=bpy.data.images.load(newpath,check_existing=True)
swap_tex(suit,T+('base_m_suit.png' if g else 'base_f_suit.png')); swap_tex(shoes,T+'base_shoes.png')
for slot in hair.material_slots:
    nt=slot.material.node_tree
    for n in nt.nodes:
        if n.type=='BSDF_PRINCIPLED':
            for l in list(n.inputs['Base Color'].links): nt.links.remove(l)
            n.inputs['Base Color'].default_value=(0.035,0.025,0.018,1)
for o in bpy.data.objects:
    if o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
bpy.ops.wm.save_as_mainfile(filepath=cfg['out']); print('SAVED',cfg['out'],[o.name for o in bpy.data.objects])
