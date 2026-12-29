"""Export edited asset collections from the shared Blender library.

blender -b tools/landscape-objects/albula-assets.blend -P tools/landscape-objects/export_assets.py -- --output assets/landscape-objects/models
"""
import argparse
import json
import sys
from pathlib import Path
import bpy

parser=argparse.ArgumentParser()
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
mapping=json.loads(Path(__file__).with_name('blender-collections.json').read_text())
args.output.mkdir(parents=True,exist_ok=True)
for collection_name,filename in mapping.items():
    collection=bpy.data.collections.get(collection_name)
    if collection is None or not collection.all_objects:
        raise ValueError(f'Ontbrekende of lege collectie {collection_name}')
    if Path(filename).name!=filename or not filename.endswith('.glb'):
        raise ValueError(f'Ongeldige bestandsnaam {filename}')
    bpy.ops.object.select_all(action='DESELECT')
    for obj in collection.all_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active=next(iter(collection.all_objects))
    bpy.ops.export_scene.gltf(filepath=str((args.output/filename).resolve()),
        export_format='GLB',use_selection=True,export_apply=True,export_materials='EXPORT')
