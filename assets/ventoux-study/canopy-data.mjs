// Five-byte little-endian records from pack_canopy.py.
// 18 bits hold the 500 x 500 cell, 9 bits the height in decimetres,
// and 8 bits the estimated crown width in decimetres.
export function decodeCanopyTile(buffer,count){
  if(!(buffer instanceof ArrayBuffer)||!Number.isInteger(count)||count<0||buffer.byteLength!==count*5)
    throw Error('Ongeldige grootte vegetatietegel');
  const view=new DataView(buffer),peaks=new Array(count);
  for(let i=0;i<count;i++){
    const word=view.getUint32(i*5,true),cell=word&0x3ffff,height=(word>>>18)&0x1ff,
      width=(word>>>27)|(view.getUint8(i*5+4)<<5);
    if(cell>=250000||height<30||width<24||width>140)throw Error('Ongeldige vegetatiehoogte');
    peaks[i]=[cell%500,Math.floor(cell/500),height/10,width/10];
  }
  return peaks;
}

// Rasterize observed crowns at four heights. The renderer projects these layers
// along the current sun direction onto the terrain.
export const CANOPY_SHADE_LEVELS = Object.freeze([3,7,13,22]);
export function stampCanopyShade(pixels,size,col,row,height,width){
  if(!(pixels instanceof Uint8Array)||!Number.isInteger(size)||size<1||pixels.length!==size*size*4||
    !Number.isFinite(col)||!Number.isFinite(row)||!Number.isFinite(height)||!Number.isFinite(width)||
    col<0||col>=500||row<0||row>=500||height<=0||width<=0)return;
  const cx=col*size/500-.5,cz=row*size/500-.5;
  const seed=(Math.imul(Math.round(col)+17,31)^Math.imul(Math.round(row)+5,71))>>>0;
  const aspect=.83+(seed%1000)/1000*.34;
  for(let layer=0;layer<4;layer++){
    const t=CANOPY_SHADE_LEVELS[layer]/height;
    if(t<=.30||t>=1)continue;
    const profile=Math.sqrt(Math.max(0,1-((t-.66)/.36)**2));
    const rx=width*.5*size/1000*profile,rz=rx*aspect;
    if(rx<.15||rz<.15)continue;
    const x0=Math.max(0,Math.floor(cx-rx*1.12)),x1=Math.min(size-1,Math.ceil(cx+rx*1.12));
    const z0=Math.max(0,Math.floor(cz-rz*1.12)),z1=Math.min(size-1,Math.ceil(cz+rz*1.12));
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const d=Math.hypot((x-cx)/rx,(z-cz)/rz);
      if(d>=1.12)continue;
      const grain=((Math.imul(x+41,73856093)^Math.imul(z+19,19349663))>>>0)/4294967295;
      const edge=Math.max(0,Math.min(1,(1.12-d)/.42));
      const density=edge*edge*(3-2*edge)*(.78+.22*grain);
      const i=(z*size+x)*4+layer;
      pixels[i]=Math.max(pixels[i],Math.round(density*255));
    }
  }
}
