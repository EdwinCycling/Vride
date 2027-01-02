const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function decodeTile(raw,step=10,size=1000){
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const heightBytes=bytes(raw.height),height=new Int16Array(heightBytes.buffer,heightBytes.byteOffset,heightBytes.byteLength/2);
  const cover=bytes(raw.cover),quality=bytes(raw.quality),n=size/step+1;
  if(height.length!==n*n||cover.length!==n*n||quality.length!==n*n)throw Error('Ongeldige terreintegel');
  return makeTerrainTile(raw.x,raw.north,n,step,height,cover,quality);
}

function makeTerrainTile(tileX,tileNorth,n,step,height,cover,quality){
  function sample(x,z){
    const u=clamp((x-tileX)/step,0,n-1),v=clamp((-z-tileNorth)/step,0,n-1);
    const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v)),a=u-i,b=v-j,k=j*n+i;
    const h00=height[k]/10,h10=height[k+1]/10,h01=height[k+n]/10,h11=height[k+n+1]/10;
    const h=a+b<=1?h00+(h10-h00)*a+(h01-h00)*b:h11+(h01-h11)*(1-a)+(h10-h11)*(1-b);
    const nearest=Math.round(v)*n+Math.round(u);
    const valid=quality[k]&&quality[k+1]&&quality[k+n]&&quality[k+n+1];
    return {height:valid?h:NaN,cover:cover[nearest],quality:valid?1:0};
  }
  return {x:tileX,north:tileNorth,n,height,cover,quality,sample};
}

// Pack format VRTRN001. Heights are signed decimetres in little-endian order.
export function unpackTerrain(buffer,manifest){
  const bytes=new Uint8Array(buffer),view=new DataView(buffer);
  const magic=String.fromCharCode(...bytes.subarray(0,8));
  const n=manifest.tileSize/manifest.step+1,cells=n*n,count=manifest.tiles.length;
  if(magic!=='VRTRN001'||bytes.length!==16+count*cells*4||
     view.getUint32(8,true)!==count||view.getUint32(12,true)!==n)throw Error('Ongeldig terreinbestand');
  let offset=16;
  return manifest.tiles.map(([x,north])=>{
    const height=new Int16Array(cells);
    for(let i=0;i<cells;i++)height[i]=view.getInt16(offset+i*2,true);
    offset+=cells*2;
    const cover=bytes.slice(offset,offset+cells);offset+=cells;
    const quality=bytes.slice(offset,offset+cells);offset+=cells;
    return makeTerrainTile(x,north,n,manifest.step,height,cover,quality);
  });
}
export function createTerrainStore(size=1000){
  const tiles=new Map(),key=(x,n)=>Math.floor(x/size)*size+'_'+Math.floor(n/size)*size;
  return {
    add(t){tiles.set(t.x+'_'+t.north,t);},
    sample(x,z){return tiles.get(key(x,-z))?.sample(x,z)??null;},
    ground(x,z){return this.sample(x,z)?.height??NaN;},
    water(x,z){return this.sample(x,z)?.cover===5;},
    get(x,n){return tiles.get(x+'_'+n);},
    get size(){return tiles.size;}
  };
}
