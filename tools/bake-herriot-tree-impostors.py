"""Offline CPU prototype from the shipped central tree pack. Requires Pillow/numpy."""
import hashlib
import json
import struct
from pathlib import Path
import numpy as np
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
A=ROOT/'assets'
SPECIES={'willow':9,'spruce':0,'oak':6}
CELL=384
PAD=8
N=CELL-PAD*2

def linear(rgb):
    rgb=np.asarray(rgb)/255.
    return np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)

def srgb(rgb):
    rgb=np.clip(rgb,0,1)
    return np.uint8(np.round(255*np.where(rgb<=.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)))

def unpack(path):
    stream=path.read_bytes(); p=0; models=[]
    for i in range(32):
        n=struct.unpack_from('<I',stream,p)[0]; p+=4
        raw=np.frombuffer(stream,dtype=np.uint8,count=n*36,offset=p).reshape(n,4,9)
        pos=np.ascontiguousarray(raw[:,:,:6]).view('<i2').reshape(n,4,3)*.001
        color=raw[:,:,6:9]/(124 if i%2 else 168)
        models.append((pos,color));p+=n*36
    assert p==len(stream)
    return models

def render(parts, maps, yaw, width, height, size=N):
    # +Z camera at yaw 0. Match library width (symmetric about X/Z origin),
    # height = maxY; root at y=0 (subsurface root clipped as by terrain).
    a=np.deg2rad(yaw); c,s=np.cos(a),np.sin(a)
    out=np.zeros((size,size,4),dtype=np.uint8)
    depth=np.full((size,size),-np.inf)
    uv=np.array([[0,1],[1,1],[1,0],[0,0]],float) # image top-down
    for part,(pos,col) in enumerate(parts):
        proj=np.stack(((pos[:,:,0]*c-pos[:,:,2]*s)/width*size+size/2,
                       size-pos[:,:,1]/height*size,
                       pos[:,:,0]*s+pos[:,:,2]*c),axis=2)
        tex=maps[part]
        for q,p in enumerate(proj):
            for ids in ((0,1,2),(0,2,3)):
                ids=list(ids); v=p[ids]; lo=np.maximum(0,np.floor(v[:,:2].min(0)).astype(int))
                hi=np.minimum(size,np.ceil(v[:,:2].max(0)).astype(int))
                if np.any(hi<=lo): continue
                x,y=np.meshgrid(np.arange(lo[0],hi[0])+.5,np.arange(lo[1],hi[1])+.5)
                e,f=v[1]-v[0],v[2]-v[0]; det=e[0]*f[1]-e[1]*f[0]
                if abs(det)<1e-10: continue
                b=((x-v[0,0])*f[1]-(y-v[0,1])*f[0])/det
                g=(e[0]*(y-v[0,1])-e[1]*(x-v[0,0]))/det
                z=v[0,2]+e[2]*b+f[2]*g
                d=depth[lo[1]:hi[1],lo[0]:hi[0]]
                ok=(b>=0)&(g>=0)&(b+g<=1)&(z>d)
                if not ok.any(): continue
                bary=np.stack((1-b-g,b,g),axis=-1)[ok]
                u=bary@uv[ids]
                sx=np.clip((u[:,0]*tex.shape[1]).astype(int),0,tex.shape[1]-1)
                sy=np.clip((u[:,1]*tex.shape[0]).astype(int),0,tex.shape[0]-1)
                sample=tex[sy,sx]
                good=sample[:,3]>= (108 if part else 1)
                if not good.any(): continue
                iy,ix=np.where(ok); iy,ix=iy[good],ix[good]
                # Shared vertex colors * sRGB texture decoded to linear; bake
                # diffuse albedo, not the current weather/sun/exposure.
                rgb=srgb((bary[good]@col[q,ids])*linear(sample[good,:3]))
                pix=out[lo[1]:hi[1],lo[0]:hi[0]]
                pix[iy,ix,:3]=rgb; pix[iy,ix,3]=255; d[iy,ix]=z[iy,ix]
    return out

def bleed(tile, rounds=8):
    # Nearest opaque color into transparent neighbors, never modify alpha.
    rgb=tile[:,:,:3]; filled=tile[:,:,3]>0
    for _ in range(rounds):
        newer=filled.copy()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            a=np.roll(filled,(dy,dx),(0,1)); a &= ~newer
            if dy==1:a[0]=False
            if dy==-1:a[-1]=False
            if dx==1:a[:,0]=False
            if dx==-1:a[:,-1]=False
            rgb[a]=np.roll(rgb,(dy,dx),(0,1))[a]
            newer|=a
        filled=newer

def main():
    maps={k:np.asarray(Image.open(A/f'near-tree-{k}-spray.png').convert('RGBA')) for k in ('pine','broadleaf')}
    # Native barkMap is canvas-generated at runtime (not a shipped texture).
    # Bake its neutral base color and existing bark material tint: subtle bark
    # pattern differences are below the far-view texel budget.
    bark=np.zeros((1,1,4),np.uint8); bark[0,0,:3]=srgb(linear([105,82,66])*linear([184,162,138]));bark[:,:,3]=255
    models=unpack(A/'flora-trees.bin')
    atlas=np.zeros((CELL*3,CELL*4,4),np.uint8)
    hashes={n:hashlib.sha256((A/n).read_bytes()).hexdigest() for n in ('flora-trees.bin','flora-library.mjs','near-tree-pine-spray.png','near-tree-broadleaf-spray.png')}
    data={'schema':1,'cell':CELL,'bleed':PAD,'sources':hashes,'species':{}}
    for row,(name,index) in enumerate(SPECIES.items()):
        parts=models[index*2:index*2+2]; p=np.concatenate([v.reshape(-1,3) for v,_ in parts])
        width=2*np.abs(p[:,[0,2]]).max();height=p[:,1].max()
        d={'speciesIndex':index,'modelWidth':float(width),'modelHeight':float(height),'pivot':[.5,0],'views':[]}
        for j in range(4):
            yaw=j*90; rendered=render(parts,[bark,maps['pine' if index<6 else 'broadleaf']],yaw,width,height)
            assert rendered[:,:,3].any()
            # Meta mirrors existing cardBounds(kind) in UV space.
            tile=atlas[row*CELL:(row+1)*CELL,j*CELL:(j+1)*CELL]
            tile[PAD:-PAD,PAD:-PAD]=rendered;bleed(tile)
            opacity=rendered[:,:,3]>0
            d['views'].append({'yaw':yaw,'crop':[(j*CELL+PAD)/(CELL*4),((2-row)*CELL+PAD)/(CELL*3),N/(CELL*4),N/(CELL*3)],'coverage':float(opacity.mean()),'medianRGB':np.median(rendered[opacity,:3],axis=0).tolist()})
        data['species'][name]=d
    Image.fromarray(atlas).save(A/'herriot-tree-impostors.webp',quality=90,alpha_quality=100,method=6,exact=True)
    data['atlasSHA256']=hashlib.sha256((A/'herriot-tree-impostors.webp').read_bytes()).hexdigest()
    (A/'herriot-tree-impostors.json').write_text(json.dumps(data,indent=2)+'\n')
if __name__=='__main__':main()
