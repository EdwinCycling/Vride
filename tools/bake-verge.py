"""Bake the Poly Haven 1K glTFs from ../source-<name>/<name>.gltf with Blender 5.2."""
import bpy
import bmesh
from math import sin, cos
from mathutils import Vector
from pathlib import Path

def bake(key, asset, variant, width, height):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(Path('../source-'+asset, asset+'.gltf').resolve()))
    objects = [o for o in s.objects if o.type=='MESH']
    target = next(o for o in objects if variant in o.name)
    for o in objects:
        o.hide_render = o!=target
    corners = [target.matrix_world @ Vector(c) for c in target.bound_box]
    if key=='shrub':
        # The source contains a row of specimens. Keep the second whole plant.
        lo=min(v.x for v in corners)
        span=max(v.x for v in corners)-lo
        bm=bmesh.new()
        bm.from_mesh(target.data)
        bmesh.ops.delete(bm,geom=[v for v in bm.verts if not .11<(target.matrix_world@v.co).x/span-lo/span<.27],context='VERTS')
        bm.to_mesh(target.data)
        bm.free()
        target.data.update()
        bpy.context.view_layer.update()
    if key!='grass':
        h=target.dimensions.z
        base=sum((Vector(c) for c in target.bound_box),Vector())/8
        base.z=min(c[2] for c in target.bound_box)
        for i in range(18):
            obj=target.copy()
            s.collection.objects.link(obj)
            a=i*2.39996
            r=h*(.12+.024*i)
            obj.rotation_euler.z+=a
            obj.scale*=1.08-.025*i
            obj.location=Vector((cos(a)*r,sin(a)*r,0))
            bpy.context.view_layer.update()
            obj.location-=obj.matrix_world.to_3x3()@base
        target.hide_render=True
        bpy.context.view_layer.update()
        corners=[o.matrix_world@Vector(c) for o in s.objects if not o.hide_render for c in o.bound_box]
    center = sum(corners, Vector())/len(corners)
    center.z=(max(v.z for v in corners)+min(v.z for v in corners))/2
    extent = [max(p[i] for p in corners)-min(p[i] for p in corners) for i in range(3)]
    bpy.ops.object.camera_add(location=center+Vector((0,-10,.6)))
    cam=bpy.context.object
    cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'
    cam.data.ortho_scale=max(extent[0],extent[2]*width/height)*1.02
    cam.location.z+=max(0,(cam.data.ortho_scale-extent[2])*.46)
    s.camera=cam
    s.world=bpy.data.worlds.new('Sky')
    s.world.color=(.83,.87,.93)
    bpy.ops.object.light_add(type='SUN',location=(0,0,6))
    sun=bpy.context.object
    sun.rotation_euler=(.55,-.48,-.3)
    sun.data.energy=2.1
    sun.data.angle=.3
    s.render.engine='CYCLES'
    s.cycles.samples=4
    s.cycles.max_bounces=2
    s.cycles.use_denoising=True
    s.render.resolution_x=width
    s.render.resolution_y=height
    s.render.resolution_percentage=100
    s.render.film_transparent=True
    s.render.image_settings.file_format='WEBP'
    s.render.image_settings.color_mode='RGBA'
    s.render.image_settings.quality=93
    s.view_settings.view_transform='Standard'
    s.view_settings.exposure=1.35
    s.render.filepath=str(Path('assets','verge-'+key+'.webp').resolve())
    bpy.ops.render.render(write_still=True)

bake('grass','grass_medium_01','large_b',512,512)
bake('shrub','shrub_01','shrub_01_a',1024,1024)
bake('scrub','shrub_02','shrub_02_a',768,768)
