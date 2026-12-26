"""Export only derived source QA mesh, never raw point cloud/ortho. Local ignored folder."""
import argparse,pathlib,json,numpy as np,shutil
from PIL import Image,ImageDraw
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('repo',type=pathlib.Path);args=p.parse_args()
for direction in ('west','bend'):
 data=np.load(args.source/(direction+'-full-width-source-proof.npz'));meta=json.loads(str(data['metadata']));assert meta['contact']['contactGate'] and meta['outerRawDTMSeamMaxM']<1e-8 and not meta['trainerEligible'];target=args.repo/'.vride-local'/('glandon-full-width-'+direction);target.mkdir(parents=True,exist_ok=True)
 for key,name in [('fine','fine.bin'),('broad','broad.bin'),('camera','camera.bin')]:np.asarray(data[key],dtype='<f4').tofile(target/name)
 np.asarray(data['cameraStation'],dtype='<f8').tofile(target/'station.bin');fine=data['fine'];lane=data['lane'];xmin,xmax=float(fine[:,:,0].min()),float(fine[:,:,0].max());zmin,zmax=float(fine[:,:,2].min()),float(fine[:,:,2].max());size=2048;mask=Image.new('L',(size*2,size*2));draw=ImageDraw.Draw(mask)
 def pix(q):return ((q[0]-xmin)/(xmax-xmin)*(size*2-1),(zmax-q[1])/(zmax-zmin)*(size*2-1))
 # Mesh UV v is reversed north/south, texture file pixel top corresponds first grid row (zmax).
 draw.polygon([pix(q)for q in lane[:,0]]+[pix(q)for q in lane[::-1,1]],fill=255);mask.resize((size,size),Image.Resampling.LANCZOS).save(target/'survey-mask.png',optimize=True)
 (target/'meta.json').write_text(json.dumps(meta,indent=2));shutil.copyfile(args.repo/'tools'/'glandon-source-full-width-proof-template.html',target/'index.html');print(direction,target)

