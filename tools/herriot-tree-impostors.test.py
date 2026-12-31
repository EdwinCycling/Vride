import hashlib, importlib.util, json, unittest
from pathlib import Path
import numpy as np
from PIL import Image
spec=importlib.util.spec_from_file_location('baker',Path(__file__).with_name('bake-herriot-tree-impostors.py'))
b=importlib.util.module_from_spec(spec); spec.loader.exec_module(b)

class Impostors(unittest.TestCase):
 def test_contract(self):
  path=b.A/'herriot-tree-impostors.webp'
  d=json.loads((b.A/'herriot-tree-impostors.json').read_text())
  self.assertLess(path.stat().st_size,700000)
  self.assertEqual(hashlib.sha256(path.read_bytes()).hexdigest(),d['atlasSHA256'])
  for f,h in d['sources'].items(): self.assertEqual(hashlib.sha256((b.A/f).read_bytes()).hexdigest(),h)
  a=np.asarray(Image.open(path).convert('RGBA'));self.assertEqual(a.shape,(1152,1536,4))
  models=b.unpack(b.A/'flora-trees.bin')
  for row,(name,meta) in enumerate(d['species'].items()):
   p=np.concatenate([v.reshape(-1,3) for v,_ in models[meta['speciesIndex']*2:meta['speciesIndex']*2+2]])
   self.assertAlmostEqual(meta['modelHeight'],float(p[:,1].max()))
   self.assertAlmostEqual(meta['modelWidth'],2*np.abs(p[:,[0,2]]).max())
   masks=[]
   for j,v in enumerate(meta['views']):
    tile=a[row*384:(row+1)*384,j*384:(j+1)*384]
    mask=tile[:,:,3]>0
    self.assertFalse(mask[:8].any() or mask[-8:].any() or mask[:,:8].any() or mask[:,-8:].any())
    self.assertAlmostEqual(mask[8:-8,8:-8].mean(),v['coverage'])
    self.assertGreater(v['coverage'],.2)
    self.assertLess(v['coverage'],.8)
    self.assertLess(np.abs(np.median(tile[mask,:3],axis=0)-np.array(v['medianRGB'])).max(),5)
    masks.append(mask); self.assertEqual(v['yaw'],90*j)
   self.assertFalse(np.array_equal(masks[0],masks[1]))
 def test_bleed(self):
  a=np.zeros((20,20,4),np.uint8);a[10,10]=[100,70,30,255];b.bleed(a,8)
  self.assertEqual(a[10,9].tolist(),[100,70,30,0])
  self.assertEqual(np.count_nonzero(a[:,:,3]),1)
if __name__=='__main__':unittest.main()
