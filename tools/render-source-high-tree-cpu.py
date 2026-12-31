"""CPU albedo evidence from the existing central tree pack; no new model/atlas."""
import argparse,importlib.util,pathlib,numpy as np
from PIL import Image,ImageDraw
root=pathlib.Path(__file__).resolve().parents[1];p=argparse.ArgumentParser();p.add_argument('--out',type=pathlib.Path,required=True);a=p.parse_args();spec=importlib.util.spec_from_file_location('bake',root/'tools/bake-herriot-tree-impostors.py');b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
models=b.unpack(root/'assets/flora-trees.bin');leaf=np.asarray(Image.open(root/'assets/near-tree-broadleaf-spray.png').convert('RGBA'));bark=np.zeros((1,1,4),np.uint8);bark[0,0,:3]=b.srgb(b.linear([105,82,66])*b.linear([184,162,138]));bark[:,:,3]=255
out=Image.new('RGB',(960,520),'#d8e6e9');d=ImageDraw.Draw(out);d.text((12,8),'Existing central Flora species at exact candidate source dimensions - CPU albedo only',fill='black')
for j,(name,i,height,width) in enumerate([('Poplar',8,15.47,8.66),('Birch',7,11.91,6.67)]):
 parts=models[2*i:2*i+2];p=np.concatenate([q.reshape(-1,3) for q,c in parts]);mw=2*np.abs(p[:,[0,2]]).max();mh=p[:,1].max()
 for k,yaw in enumerate([0,45,90]):
  tile=b.render(parts,[bark,leaf],yaw,mw,mh,size=300);img=Image.fromarray(tile).resize((int(300*width/height),300),Image.Resampling.LANCZOS);x=j*480+k*160+80-img.width//2;out.paste(img,(x,90),img);d.text((j*480+k*160+40,410),f'{name} {yaw} deg',fill='black')
 d.text((j*480+20,440),f'{height} m height / {width} m source envelope',fill='black')
d.text((12,490),'Same Flora tree pack, shared materials, no new model; native lighting / fade verification still required.',fill='black');out.save(a.out,quality=95)
