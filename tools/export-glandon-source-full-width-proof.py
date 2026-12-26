"""Export only derived source QA mesh, never raw point cloud/ortho. Local ignored folder."""
import argparse,pathlib,json,numpy as np,shutil
from PIL import Image,ImageDraw
p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('repo',type=pathlib.Path);p.add_argument('--intervals',nargs='+',default=['west','bend']);p.add_argument('--tag',default='');args=p.parse_args()
for direction in args.intervals:
 data=np.load(args.source/(direction+'-full-width-source-proof.npz'));meta=json.loads(str(data['metadata']));assert meta['contact']['contactGate'] and meta['outerRawDTMSeamMaxM']<1e-8 and not meta['trainerEligible'];target=args.repo/'.vride-local'/('glandon-full-width-'+direction+args.tag);target.mkdir(parents=True,exist_ok=True)
 for key,name in [('broad','broad.bin'),('camera','camera.bin')]:np.asarray(data[key],dtype='<f4').tofile(target/name)
 if 'adaptiveVertices' in data.files:
  np.asarray(data['adaptiveVertices'],dtype='<f4').tofile(target/'adaptive.bin');np.asarray(data['adaptiveIndices'],dtype='<u4').tofile(target/'adaptive-indices.bin')
 else:np.asarray(data['fine'],dtype='<f4').tofile(target/'fine.bin')
 np.asarray(data['cameraStation'],dtype='<f8').tofile(target/'station.bin');fine=data['fine'];lane=data['lane'];xmin,xmax=float(fine[:,:,0].min()),float(fine[:,:,0].max());zmin,zmax=float(fine[:,:,2].min()),float(fine[:,:,2].max());meta['fineBounds']=[xmin,xmax,zmin,zmax];size=2048;mask=Image.new('L',(size*2,size*2));draw=ImageDraw.Draw(mask)
 def pix(q):return ((q[0]-xmin)/(xmax-xmin)*(size*2-1),(zmax-q[1])/(zmax-zmin)*(size*2-1))
 # Mesh UV v is reversed north/south, texture file pixel top corresponds first grid row (zmax).
 draw.polygon([pix(q)for q in lane[:,0]]+[pix(q)for q in lane[::-1,1]],fill=255);mask.resize((size,size),Image.Resampling.LANCZOS).save(target/'survey-mask.png',optimize=True)
 # Independent CPU barycentric truth for actual browser raycasts against
 # rendered source mesh (direct crown-vs-ground error is separately proven).
 rows,cols=fine.shape[:2]; gx=fine[0,:,0].astype(float); gz=fine[:,0,2].astype(float); Z=fine[:,:,1].astype(float)
 samples=lane[np.unique(np.r_[np.arange(0,len(lane),10),len(lane)-1])];Q=(samples[:,:1,:]+(samples[:,1:,:]-samples[:,:1,:])*np.linspace(0,1,5)[None,:,None]).reshape(-1,2)
 def mesh_y(P):
  u=(P[:,0]-gx[0])/(gx[1]-gx[0]);v=(P[:,1]-gz[0])/(gz[1]-gz[0]);ix=np.clip(np.floor(u).astype(int),0,cols-2);iy=np.clip(np.floor(v).astype(int),0,rows-2);f=u-ix;g=v-iy;A=Z[iy,ix];B=Z[iy+1,ix];C=Z[iy,ix+1];D=Z[iy+1,ix+1];return np.where(f+g<=1,A+(C-A)*f+(B-A)*g,D+(B-D)*(1-f)+(C-D)*(1-g))
 y=mesh_y(Q);np.column_stack([Q[:,0],y,Q[:,1]]).astype('<f4').tofile(target/'road-rays.bin');meta['roadRayCount']=len(Q)
 # Both coarse and fine meshes should meet exact native-grid line. Fine
 # boundary vertices at 0.25m sample, every fourth to cover 1m seam.
 n=int(round(1/meta['renderGridM']));boundary=np.r_[fine[0,::n],fine[-1,::n],fine[::n,0],fine[::n,-1]];np.asarray(boundary,dtype='<f4').tofile(target/'seam-rays.bin');meta['seamRayCount']=len(boundary)
 (target/'meta.json').write_text(json.dumps(meta,indent=2));shutil.copyfile(args.repo/'tools'/'glandon-source-full-width-proof-template.html',target/'index.html');print(direction,target)




