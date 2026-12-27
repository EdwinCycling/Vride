"""Small CPU-only orthographic shaded polygon comparison; not ride renderer.
No real photos or external assets; no GPU/Chrome."""
import argparse,json,math,numpy as np
from PIL import Image,ImageDraw
p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('output');a=p.parse_args();d=json.load(open(a.input,encoding='utf8'));W,H=250,340
def render(q,yaw):
 pos=np.asarray(q['position'],dtype=float).reshape(-1,3);norm=np.asarray(q['normal']).reshape(-1,3);col=np.asarray(q['color']).reshape(-1,3);idx=np.asarray(q['index']).reshape(-1,3);c,s=math.cos(yaw),math.sin(yaw)
 xx=pos[:,0]*c+pos[:,2]*s;zz=-pos[:,0]*s+pos[:,2]*c;xy=np.stack((W/2+xx*27,H-23-pos[:,1]*27),axis=1)
 light=np.array([-0.5,.75,.43]);light/=np.linalg.norm(light);shade=.52+.54*np.maximum(0,norm@light);rgb=np.clip(col*shade[:,None],0,1)**(1/2.2);img=np.full((H,W,3),[222,228,218],dtype=np.uint8);img[H-23:]=[172,181,160];zbuf=np.full((H,W),-np.inf)
 for ids in idx:
  u,v,w=xy[ids];x0=max(0,int(np.floor(min(u[0],v[0],w[0]))));x1=min(W,int(np.ceil(max(u[0],v[0],w[0])))+1);y0=max(0,int(np.floor(min(u[1],v[1],w[1]))));y1=min(H,int(np.ceil(max(u[1],v[1],w[1])))+1)
  if x0>=x1 or y0>=y1:continue
  mat=np.column_stack((v-u,w-u));det=np.linalg.det(mat)
  if abs(det)<1e-8:continue
  Y,X=np.mgrid[y0:y1,x0:x1];coords=np.stack((X+.5-u[0],Y+.5-u[1]),axis=-1)@np.linalg.inv(mat).T;p0=1-coords[:,:,0]-coords[:,:,1];p1,p2=coords[:,:,0],coords[:,:,1];Z=p0*zz[ids[0]]+p1*zz[ids[1]]+p2*zz[ids[2]];mask=(p0>=0)&(p1>=0)&(p2>=0)&(Z>zbuf[y0:y1,x0:x1]);zbuf[y0:y1,x0:x1][mask]=Z[mask]
  color=(p0[...,None]*rgb[ids[0]]+p1[...,None]*rgb[ids[1]]+p2[...,None]*rgb[ids[2]])*255;img[y0:y1,x0:x1][mask]=color[mask].astype(np.uint8)
 return Image.fromarray(img)
rows=[('broad','near',0),('broad','proxy',0),('pine','near',0),('pine','proxy',0),('broad','near',1),('pine','near',1)]
sheet=Image.new('RGB',(W*4,(H+22)*3),'white');draw=ImageDraw.Draw(sheet)
for i,(kind,detail,v) in enumerate(rows):
 # First four columns pairs per row; first two variants grouped.
 row=i//2;pair=i%2
 for j,mode in enumerate(('old','new')):
  x=(pair*2+j)*W;y=row*(H+22);sheet.paste(render(d[f'{kind}-{detail}-{v}-{mode}'],.54),(x,y+22));draw.text((x+7,y+5),f'{kind} {detail} v{v} {mode}',fill='#222')
sheet.save(a.output,quality=93)
