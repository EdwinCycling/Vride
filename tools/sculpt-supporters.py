"""Blender 5.2, run from project root with -- <local Rocketbox FBX and TGA directory>.
Use the original files listed in assets/roadside-models/ATTRIBUTION.md.
"""
import bpy
import sys
from pathlib import Path
from mathutils import Vector, Matrix
from math import sin, cos

source = Path(sys.argv[sys.argv.index('--')+1]).resolve()
dest = Path('assets/roadside-models').resolve()
variants = [
    ('Female_Adult_04','wave'), ('Female_Adult_12','banner'),
    ('Female_Adult_15','watch'), ('Female_Child_01','cheer'),
    ('Male_Adult_06','sign'), ('Male_Adult_12','cheer'),
    ('Male_Adult_16','watch'), ('Male_Child_02','wave')
]

def update():
    bpy.context.view_layer.update()

def build(file, gesture, index):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(source/(file+'.fbx')),use_anim=False,use_image_search=False)
    scene = bpy.context.scene
    arm = next(o for o in scene.objects if o.type=='ARMATURE')
    mesh = next(o for o in scene.objects if o.type=='MESH')
    bones = {b.name.split(' ',1)[-1]:b for b in arm.pose.bones}
    def at(b):
        return arm.matrix_world @ b.head
    def point(b,child,direction):
        delta = (at(child)-at(b)).rotation_difference(Vector(direction))
        pivot = Matrix.Translation(at(b))
        world = pivot @ delta.to_matrix().to_4x4() @ pivot.inverted()
        b.matrix = arm.matrix_world.inverted() @ world @ arm.matrix_world @ b.matrix
        update()

    # Wrist positions are computed from the actual upper and lower arm lengths.
    def pose(t):
        for b in arm.pose.bones:
            b.matrix_basis = Matrix.Identity(4)
        update()
        for side,sign in [('L ',1),('R ',-1)]:
            up,lo,hand=[bones[side+name] for name in ('UpperArm','Forearm','Hand')]
            if gesture in ('banner','sign'):
                wrist = Vector((sign*(.39 if gesture=='banner' else .31),-.32,at(up).z-.17))
                d = wrist-at(up)
                a,b=(at(up)-at(lo)).length,(at(lo)-at(hand)).length
                mid=(a*a-b*b+d.length_squared)/(2*d.length)
                unit=d.normalized()
                elbow=Vector((sign*.55,0,-1))
                elbow=(elbow-unit*elbow.dot(unit)).normalized()
                point(up,lo,unit*mid+elbow*max(0,a*a-mid*mid)**.5)
                point(lo,hand,wrist-at(lo))
            elif gesture=='cheer' or (gesture=='wave' and sign<0):
                point(up,lo,(sign*.70,-.47,.65+.21*t))
                point(lo,hand,(sign*(.42-.78*t),-.30,1))
            else:
                point(up,lo,(sign*(.18+.04*t),.12,-1))
                point(lo,hand,(-sign*.05,-.38-.12*t,-1))
        head=bones['Head']
        head.rotation_mode='QUATERNION'
        head.rotation_quaternion.rotate(Matrix.Rotation(.08*sin(index)+.065*t,4,'Y'))
        update()
        result=bpy.data.meshes.new_from_object(mesh.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        result.transform(mesh.matrix_world)
        return result

    base,move=pose(0),pose(1)
    floor=min(v.co.z for v in base.vertices)
    transform=Matrix.Translation((0,0,-floor))
    for g in (base,move):g.transform(transform)
    obj=bpy.data.objects.new('Vride '+gesture,base)
    scene.collection.objects.link(obj)
    obj.shape_key_add(name='Rest')
    frame=obj.shape_key_add(name='React')
    for a,b in zip(frame.data,move.vertices):a.co=b.co
    obj['gesture']=gesture
    obj['height']=max(v.co.z for v in base.vertices)
    if gesture in ('banner','sign'):obj['grip']=at(bones['L Hand']).z-floor
    for mat in base.materials:
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        nodes.clear()
        bsdf=nodes.new('ShaderNodeBsdfPrincipled')
        bsdf.inputs['Roughness'].default_value=.79
        output=nodes.new('ShaderNodeOutputMaterial')
        tex=nodes.new('ShaderNodeTexImage')
        image=bpy.data.images.load(str(source/(mat.name+'_color.tga')),check_existing=False)
        alpha='opacity' in mat.name
        size=256 if alpha else 512
        image.scale(size,size)
        image.file_format='PNG' if alpha else 'JPEG'
        image.filepath_raw=str(source/(mat.name+('.png' if alpha else '.jpg')))
        image.save()
        tex.image=image
        link=mat.node_tree.links.new
        link(tex.outputs['Color'],bsdf.inputs['Base Color'])
        if alpha:link(tex.outputs['Alpha'],bsdf.inputs['Alpha'])
        link(bsdf.outputs[0],output.inputs[0])
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    bpy.ops.export_scene.gltf(filepath=str(dest/('fan-%d.glb'%index)),use_selection=True,
        export_format='GLB',export_animations=False,export_morph=True,export_morph_normal=False,
        export_extras=True,export_image_format='AUTO',export_copyright='Microsoft Corporation (c) 2020, MIT. Vride pose adaptations.')
    print('BAKED',file,gesture,len(base.vertices),floor,flush=True)

for index,(file,gesture) in enumerate(variants):
    if len(sys.argv)>sys.argv.index('--')+2 and str(index) not in sys.argv[sys.argv.index('--')+2:]:continue
    build(file,gesture,index)
