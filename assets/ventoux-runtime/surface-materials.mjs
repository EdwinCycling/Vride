// Small, repeatable surface maps for the local study. These are authored
// textures; geographic elevation and footprints remain separate.
export function createSurfaceMaps(T){
  const hash=(x,y,s=0)=>{
    let n=Math.imul(x+31,0x632be5ab)^Math.imul(y+17,0x85157af5)^Math.imul(s+1,0x2c1b3c6d);
    n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  };
  const wrap=(v,n)=>(v%n+n)%n,fade=t=>t*t*(3-2*t);
  function noise(x,y,n,s){
    const a=Math.floor(x*n),b=Math.floor(y*n),u=fade(x*n-a),v=fade(y*n-b);
    const h=(i,j)=>hash(wrap(i,n),wrap(j,n),s);
    return (h(a,b)*(1-u)+h(a+1,b)*u)*(1-v)+(h(a,b+1)*(1-u)+h(a+1,b+1)*u)*v;
  }
  function map(size,fn){
    const pixels=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const v=Math.max(0,Math.min(255,Math.round(fn(x/size,y/size,x,y))));
      pixels.set([v,v,v,255],(y*size+x)*4);
    }
    const t=new T.DataTexture(pixels,size,size,T.RGBAFormat);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipMapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
    return t;
  }
  const terrain=map(256,(u,v,x,y)=>193+30*noise(u,v,8,1)+19*noise(u,v,32,2)+27*hash(x,y,3));
  const asphalt=map(512,(u,v,x,y)=>{
    const grain=hash(x,y,7),aggregate=noise(u,v,128,8),patch=noise(u,v,6,9);
    return 156+35*patch+34*aggregate+32*grain+(grain>.965?22:0);
  });
  const plaster=map(256,(u,v,x,y)=>205+18*noise(u,v,9,10)+23*noise(u,v,39,11)+12*hash(x,y,12));
  const roof=map(256,(u,v,x,y)=>{
    const row=Math.floor(v*12),a=v*12-row,col=Math.floor(u*16+(row%2)*.48);
    const b=u*16+(row%2)*.48-col;
    const groove=Math.min(1,Math.min(a,1-a)*13,Math.min(b,1-b)*12);
    return 163+38*groove+22*hash(wrap(col,16),wrap(row,12),14)+13*Math.sin(b*Math.PI)+9*hash(x,y,15);
  });
  const paving=map(256,(u,v,x,y)=>{
    const row=Math.floor(v*8),a=v*8-row,col=Math.floor(u*6+(row%2)*.5),b=u*6+(row%2)*.5-col;
    const joint=Math.min(1,Math.min(a,1-a)*22,Math.min(b,1-b)*22);
    return 156+51*joint+25*hash(wrap(col,6),wrap(row,8),17)+12*hash(x,y,18);
  });
  const limestoneWall=map(512,(u,v,x,y)=>{
    const yy=v*8,row=Math.floor(yy),fy=yy-row,xx=u*6+(row%2)*.5+.09*(noise(u,v,17,51)-.5);
    const col=Math.floor(xx),fx=xx-col;
    const joint=Math.min(1,Math.min(fx,1-fx)*22,Math.min(fy,1-fy)*18);
    return 125+joint*(60+37*hash(wrap(col,6),wrap(row,8),52))+17*noise(u,v,39,53)+13*hash(x,y,54);
  });
  const cloud=map(256,(u,v)=>255*(.55*noise(u,v,5,21)+.27*noise(u,v,11,22)+.13*noise(u,v,23,23)+.05*noise(u,v,47,24)));
  // Packed channels for a triplanar ground material. R is fractured stone,
  // G is vegetation cover, B is fine aggregate. All channels tile seamlessly.
  const size=256,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,warp=noise(u,v,7,30)-.5;
    const a=noise(u,v,19,31),b=noise(u,v,61,32),grain=hash(x,y,33);
    const vein=Math.abs(Math.sin(2*Math.PI*(u*11+v*5+warp*1.6)));
    const rock=.34*a+.25*b+.17*grain+.24*Math.min(1,vein*2.7);
    const grass=.46*noise(u,v,11,34)+.27*noise(u,v,39,35)+.27*grain;
    const i=(y*size+x)*4;
    pixels[i]=Math.round(255*rock);pixels[i+1]=Math.round(255*grass);
    pixels[i+2]=Math.round(255*grain);pixels[i+3]=255;
  }
  const landDetail=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  landDetail.wrapS=landDetail.wrapT=T.RepeatWrapping;landDetail.magFilter=T.LinearFilter;
  landDetail.minFilter=T.LinearMipMapLinearFilter;landDetail.generateMipmaps=true;
  landDetail.anisotropy=4;landDetail.needsUpdate=true;
  // Sparse, broken asphalt fissures. The channels also hold broad repairs
  // and aggregate, so the road shader can vary them at independent scales.
  const wearPixels=new Uint8Array(size*size*4),cells=14;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,px=u*cells,py=v*cells,ix=Math.floor(px),iy=Math.floor(py);
    let first=Infinity,second=Infinity;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const a=ix+i,b=iy+j,dx=a+hash(wrap(a,cells),wrap(b,cells),41)-px,
        dy=b+hash(wrap(a,cells),wrap(b,cells),42)-py,d=dx*dx+dy*dy;
      if(d<first){second=first;first=d;}else if(d<second)second=d;
    }
    const crack=1-Math.min(1,Math.max(0,(Math.sqrt(second)-Math.sqrt(first))/.048));
    const k=(y*size+x)*4;
    wearPixels[k]=255*(.65*noise(u,v,6,43)+.35*noise(u,v,19,44));
    wearPixels[k+1]=255*crack;wearPixels[k+2]=255*hash(x,y,45);wearPixels[k+3]=255;
  }
  const roadWear=new T.DataTexture(wearPixels,size,size,T.RGBAFormat);
  roadWear.wrapS=roadWear.wrapT=T.RepeatWrapping;roadWear.magFilter=T.LinearFilter;
  roadWear.minFilter=T.LinearMipMapLinearFilter;roadWear.generateMipmaps=true;
  roadWear.anisotropy=4;roadWear.needsUpdate=true;
  // Loose limestone fragments in fine gravel. R is relief, G is albedo.
  const rockSize=512,rockCells=24,rockPixels=new Uint8Array(rockSize*rockSize*4);
  for(let y=0;y<rockSize;y++)for(let x=0;x<rockSize;x++){
    const u=x/rockSize,v=y/rockSize,px=u*rockCells,py=v*rockCells,ix=Math.floor(px),iy=Math.floor(py);
    let relief=0,stone=0;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const a=ix+i,b=iy+j,wa=wrap(a,rockCells),wb=wrap(b,rockCells);
      const dx=a+.04+.92*hash(wa,wb,61)-px,dy=b+.04+.92*hash(wa,wb,62)-py;
      const angle=hash(wa,wb,64)*Math.PI,c=Math.cos(angle),s=Math.sin(angle);
      const rx=dx*c+dy*s,ry=-dx*s+dy*c,r=.16+.55*hash(wa,wb,65)**1.4;
      const d=Math.max(Math.abs(rx)*.92+Math.abs(ry)*.38,Math.abs(ry)*1.24+Math.abs(rx)*.18)/r;
      if(d>=1)continue;
      const edge=Math.min(1,(1-d)*11),shade=hash(wa,wb,63);
      const facet=Math.max(0,Math.min(1,1-d*.38+rx*.2-ry*.25));
      relief=Math.max(relief,edge*facet*(.55+.45*shade));
      stone=Math.max(stone,edge*(.40+.44*shade+rx*.16-ry*.09));
    }
    const grain=hash(x,y,66),height=.12+relief*.76+grain*.10;
    const albedo=Math.min(1,Math.max(0,.36+stone*.55+grain*.13));
    const k=(y*rockSize+x)*4;rockPixels[k]=255*height;rockPixels[k+1]=255*albedo;
    rockPixels[k+2]=255*grain;rockPixels[k+3]=255;
  }
  const rockSurface=new T.DataTexture(rockPixels,rockSize,rockSize,T.RGBAFormat);
  rockSurface.wrapS=rockSurface.wrapT=T.RepeatWrapping;rockSurface.magFilter=T.LinearFilter;
  rockSurface.minFilter=T.LinearMipMapLinearFilter;rockSurface.generateMipmaps=true;
  rockSurface.anisotropy=4;rockSurface.needsUpdate=true;
  // Small overlapping leaves form a broken outline on the middle-distance
  // canopy planes. This is an authored texture, independent of map data.
  function leafMap(){
    const n=256,rgba=new Uint8Array(n*n*4);let seed=14921;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let k=0;k<7300;k++){
      const x=random()*n,y=random()*n,dx=(x-n/2)/(n*.49),dy=(y-n/2)/(n*.49);
      if(dx*dx+dy*dy>1||random()<.12*(dx*dx+dy*dy))continue;
      const a=random()*Math.PI,c=Math.cos(a),s=Math.sin(a),l=1.5+random()*3.1,w=.65+random()*1.25;
      const shade=155+random()*100;
      for(let j=Math.max(0,Math.floor(y-l));j<Math.min(n,Math.ceil(y+l));j++)
        for(let i=Math.max(0,Math.floor(x-l));i<Math.min(n,Math.ceil(x+l));i++){
          const u=((i-x)*c+(j-y)*s)/l,v=(-(i-x)*s+(j-y)*c)/w,d=u*u+v*v;
          if(d>1)continue;
          const p=(j*n+i)*4,vv=Math.round(shade*(.86+.14*(1-d)));
          rgba[p]=rgba[p+1]=rgba[p+2]=vv;rgba[p+3]=255;
        }
    }
    const t=new T.DataTexture(rgba,n,n,T.RGBAFormat);t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipMapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;
  }
  return {terrain,asphalt,plaster,roof,paving,limestoneWall,cloud,landDetail,roadWear,rockSurface,leaves:leafMap()};
}
export function surfaceUV(T,geometry,kind,scale){
  const p=geometry.getAttribute('position'),uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    uv[2*i]=(kind==='wall'?x+z:x)/scale;
    uv[2*i+1]=(kind==='wall'?y:z)/scale;
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
}
