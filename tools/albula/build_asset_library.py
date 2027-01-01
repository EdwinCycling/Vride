"""Create an editable Blender asset library from the authored Albula GLBs.

blender -b -t 2 -P tools/albula/build_asset_library.py -- --models assets/landscape-objects/models --output tools/landscape-objects/albula-assets.blend
"""
import argparse
import sys
from pathlib import Path
import bpy

parser=argparse.ArgumentParser()
parser.add_argument('--models',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    bpy.data.collections.remove(collection)
for name,label in [('alpine-rhb-locomotive','Albula locomotive'),('alpine-rhb-coach','Albula rijtuig'),
                   ('engadine-house','Engadiner huis'),('alpine-church','Alpine kerk')]:
    collection=bpy.data.collections.new(label)
    bpy.context.scene.collection.children.link(collection)
    bpy.ops.import_scene.gltf(filepath=str((args.models/(name+'.glb')).resolve()))
    for obj in list(bpy.context.selected_objects):
        for old in list(obj.users_collection):
            old.objects.unlink(obj)
        collection.objects.link(obj)
    collection.asset_mark()
    collection.asset_data.description='Vride · Albula · oorspronkelijk Blender-model'
args.output.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(args.output.resolve()),compress=True)
