"""Offline central bridge tile bake. Python requires Pillow; runtime needs no dependency."""
import subprocess
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]
folder=root/'assets/landscape-objects/herriot'
script="import {buildBridgeMasonryPixels} from './assets/landscape-objects/herriot/bridge-masonry.mjs';const {color,relief}=buildBridgeMasonryPixels();process.stdout.write(Buffer.concat([color,relief]));"
raw=subprocess.check_output(['node','--input-type=module','-e',script],cwd=root)
n=512*512*4
assert len(raw)==2*n
for i,k in enumerate(('color','relief')):
 im=Image.frombytes('RGBA',(512,512),raw[i*n:(i+1)*n])
 im.save(folder/f'bridge-masonry-{k}.webp',lossless=True,method=6)
