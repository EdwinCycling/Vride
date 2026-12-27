"""CPU orthographic true local-coordinate texture preview. Not WebGL proof."""
import argparse,json,math,numpy as np
from PIL import Image,ImageDraw
p=argparse.ArgumentParser();p.add_argument('input');p.add_argument('output');p.add_argument('--previous');p.add_argument('--legacy');p.add_argument('--close',action='store_true');a=p.parse_args();d=json.load(open(a.input,encoding='utf8'));W,H=300,350
tex={}
for kind,q in d['textures'].items():
 t=np.array(q['data'],dtype=float).reshape(q['size'],q['size'],4)[:,:,:3]/255;levels=[t]
 while len(t)>1:
  n=len(t)//2;t=t.reshape(n,2,n,2,3).mean(axis=(1,3));levels.append(t)
 tex[kind]=levels
def sample(kind,uv,scale):
 levels=tex[kind];lod=max(0,min(len(levels)-1,math.log2(128*scale)));i=int(lod);f=lod-i
 def level(t):
  n=len(t);q=uv*n-.5;ij=np.floor(q).astype(int);r=q-ij;x=ij[...,0]%n;y=ij[...,1]%n;xx=(x+1)%n;yy=(y+1)%n;u=r[...,0,None];v=r[...,1,None]
  return (t[y,x]*(1-u)+t[y,xx]*u)*(1-v)+(t[yy,x]*(1-u)+t[yy,xx]*u)*v
 return level(levels[i])*(1-f)+level(levels[min(i+1,len(levels)-1)])*f
def render(q,kind,textured,close=False,yaw=.54):
 pos=np.asarray(q['position'],dtype=float).reshape(-1,3);norm=np.asarray(q['normal']).reshape(-1,3);col=np.asarray(q['color']).reshape(-1,3);idx=np.asarray(q['index']).reshape(-1,3);maskV=np.asarray(q.get('mask',np.zeros(len(pos))));c,s=math.cos(yaw),math.sin(yaw);px=65 if close else 28;center=200 if close else H-25;base=7.1 if close else 0
 xx=pos[:,0]*c+pos[:,2]*s;zz=-pos[:,0]*s+pos[:,2]*c;xy=np.stack((W/2+xx*px,center-(pos[:,1]-base)*px),axis=1);light=np.array([-0.5,.75,.43]);light/=np.linalg.norm(light);img=np.full((H,W,3),[222,228,218],dtype=np.uint8);img[H-25:]=[172,181,160] if not close else [222,228,218];zbuf=np.full((H,W),-np.inf)
 for ids in idx:
  u,v,w=xy[ids];x0=max(0,int(np.floor(min(u[0],v[0],w[0]))));x1=min(W,int(np.ceil(max(u[0],v[0],w[0])))+1);y0=max(0,int(np.floor(min(u[1],v[1],w[1]))));y1=min(H,int(np.ceil(max(u[1],v[1],w[1])))+1)
  if x0>=x1 or y0>=y1:continue
  mat=np.column_stack((v-u,w-u));det=np.linalg.det(mat)
  if abs(det)<1e-8:continue
  Y,X=np.mgrid[y0:y1,x0:x1];coords=np.stack((X+.5-u[0],Y+.5-u[1]),axis=-1)@np.linalg.inv(mat).T;p0=1-coords[:,:,0]-coords[:,:,1];p1,p2=coords[:,:,0],coords[:,:,1];Z=p0*zz[ids[0]]+p1*zz[ids[1]]+p2*zz[ids[2]];mask=(p0>=0)&(p1>=0)&(p2>=0)&(Z>zbuf[y0:y1,x0:x1]);zbuf[y0:y1,x0:x1][mask]=Z[mask]
  if not np.any(mask):continue
  weights=np.stack((p0[mask],p1[mask],p2[mask]),axis=1);N=weights@norm[ids];N/=np.maximum(1e-9,np.linalg.norm(N,axis=1)[:,None]);C=weights@col[ids];shade=.52+.54*np.maximum(0,N@light)
  if textured:
   scale=1.05 if kind=='pine' else .75;P=weights@pos[ids]*scale;Wn=np.abs(N)**3;Wn/=Wn.sum(axis=1)[:,None];pig=(sample(kind,P[:,[2,1]]+[.17,.43],scale/px)*Wn[:,0,None]+sample(kind,P[:,[0,2]]+[.51,.23],scale/px)*Wn[:,1,None]+sample(kind,P[:,[0,1]]+[.07,.79],scale/px)*Wn[:,2,None]);r,g,b=pig.T;leaf=np.stack((.42+r*1.10,.42+r*1.14,.36+r*1.08),axis=1)*np.stack((.90+g*.20,.88+g*.24,.92+g*.16),axis=1);bark=.71+b*.56;fol=(weights@maskV[ids])[:,None];C*=leaf*fol+bark[:,None]*(1-fol)
  img[y0:y1,x0:x1][mask]=(np.clip(C*shade[:,None],0,1)**(1/2.2)*255).astype(np.uint8)
 return Image.fromarray(img)
if a.previous and a.legacy:
 prev=json.load(open(a.previous,encoding='utf8'));legacy=json.load(open(a.legacy,encoding='utf8'));rows=[('broad','near',0),('pine','near',0),('broad','near',1),('pine','near',1)];sheet=Image.new('RGB',(W*4,(H+22)*len(rows)),'white');draw=ImageDraw.Draw(sheet)
 for i,(kind,detail,v) in enumerate(rows):
  key=f'{kind}-{detail}-{v}';variants=[('legacy',legacy[key+'-old'],False),('R3 plain',prev[key],False),('R3 surface',prev[key],True),('feathered surface',d[key],True)]
  for j,(label,q,textured) in enumerate(variants):
   x=j*W;y=i*(H+22);sheet.paste(render(q,kind,textured,a.close),(x,y+22));draw.text((x+5,y+5),f'{kind} v{v} {label}',fill='#222')
else:
 rows=[('broad','near',0),('pine','near',0),('broad','proxy',1),('pine','proxy',1)];sheet=Image.new('RGB',(W*4,(H+22)*len(rows)),'white');draw=ImageDraw.Draw(sheet)
 for i,(kind,detail,v) in enumerate(rows):
  for j,(textured,close) in enumerate([(False,False),(True,False),(False,True),(True,True)]):
   x=j*W;y=i*(H+22);sheet.paste(render(d[f'{kind}-{detail}-{v}'],kind,textured,close),(x,y+22));draw.text((x+5,y+5),f'{kind} {detail} {"surface" if textured else "plain"} {"close" if close else "whole"}',fill='#222')
sheet.save(a.output,quality=95)