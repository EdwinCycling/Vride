import subprocess,unittest
from pathlib import Path
from PIL import Image
root=Path(__file__).resolve().parents[1]
class Bake(unittest.TestCase):
 def test_baked_tiles_match_canonical_cpu_pixels(self):
  folder=root/'assets/landscape-objects/herriot'
  script="import {buildBridgeMasonryPixels} from './assets/landscape-objects/herriot/bridge-masonry.mjs';const {color,relief}=buildBridgeMasonryPixels();process.stdout.write(Buffer.concat([color,relief]));"
  raw=subprocess.check_output(['node','--input-type=module','-e',script],cwd=root)
  n=512*512*4
  self.assertEqual(len(raw),2*n)
  for i,k in enumerate(('color','relief')):
   f=folder/f'bridge-masonry-{k}.webp'
   self.assertLess(f.stat().st_size,300000)
   im=Image.open(f).convert('RGBA')
   self.assertEqual(im.size,(512,512));self.assertEqual(im.tobytes(),raw[i*n:(i+1)*n])
if __name__=='__main__':unittest.main()
