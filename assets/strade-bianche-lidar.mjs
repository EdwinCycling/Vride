// Stream only reviewed LiDAR tiles. Coordinates use the manifest's UTM32N origin.
const mod=(n,d)=>((n%d)+d)%d;
export function validateLidarManifest(m){
  if(m?.schema!=='vride.strade-lidar.v1'||m.crs!=='EPSG:32632'||
    ![1,2,4,8].includes(m.cellM)||!Number.isInteger(m.tileCells)||m.tileCells<16||m.tileCells>512||
    ![m.origin?.easting,m.origin?.northing].every(Number.isFinite)||!Array.isArray(m.tiles)||
    !['dtm','dsm'].every(layer=>['url','license','attribution','verticalDatum','acquired'].every(k=>
      typeof m.sources?.[layer]?.[k]==='string'&&m.sources[layer][k].trim())&&
      Number.isFinite(m.sources[layer].resolutionM)&&m.sources[layer].resolutionM>0)||
    typeof m.verticalDatum!=='string'||!m.verticalDatum||m.sources.dtm.verticalDatum!==m.verticalDatum||
    m.sources.dsm.verticalDatum!==m.verticalDatum||m.coverage?.complete!==true)
    throw Error('Onvolledig LiDAR-manifest');
  const keys=new Set();
  for(const t of m.tiles){
    const key=`${t.x}_${t.y}`;
    if(!Number.isSafeInteger(t.x)||!Number.isSafeInteger(t.y)||keys.has(key)||t.file!==key+'.f32'||
      !/^[0-9a-f]{64}$/.test(t.sha256))throw Error('Ongeldige LiDAR-tegel');
    keys.add(key);
  }
  if(!keys.size)throw Error('Geen LiDAR-tegels');
  return m;
}
export function createStradeLidar(manifest,baseUrl,{fetcher=globalThis.fetch,maxTiles=96,verify=true}={}){
  const m=validateLidarManifest(manifest),n=m.tileCells,cell=m.cellM,known=new Map(m.tiles.map(t=>[`${t.x}_${t.y}`,t]));
  const cache=new Map(),pending=new Map();let disposed=false;
  function touch(key,data){cache.delete(key);cache.set(key,data);}
  async function load(key){
    if(cache.has(key)){const d=cache.get(key);touch(key,d);return d;}
    if(pending.has(key))return pending.get(key);
    const tile=known.get(key);if(!tile)throw Error('LiDAR-dekking ontbreekt: '+key);
    const task=(async()=>{
      const response=await fetcher(new URL(tile.file,baseUrl));if(!response.ok)throw Error('LiDAR-tegel '+response.status);
      const bytes=await response.arrayBuffer();if(bytes.byteLength!==n*n*8)throw Error('Ongeldige tegelgrootte');
      if(verify){
        if(!globalThis.crypto?.subtle)throw Error('SHA-256 niet beschikbaar');
        const digest=await crypto.subtle.digest('SHA-256',bytes);
        const hash=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
        if(hash!==tile.sha256)throw Error('LiDAR-controlesom wijkt af');
      }
      const view=new DataView(bytes),data=new Float32Array(n*n*2);
      for(let i=0;i<data.length;i++)data[i]=view.getFloat32(i*4,true);
      if(disposed)throw Error('LiDAR-stream gesloten');
      touch(key,data);return data;
    })().finally(()=>pending.delete(key));
    pending.set(key,task);return task;
  }
  const easting=x=>m.origin.easting+x,northing=z=>m.origin.northing-z;
  function value(gx,gy,layer){
    const tx=Math.floor(gx/n),ty=Math.floor(gy/n),key=`${tx}_${ty}`,data=cache.get(key);
    if(!data)return NaN;
    touch(key,data);
    const col=mod(gx,n),row=n-1-mod(gy,n);return data[layer*n*n+row*n+col];
  }
  function sample(x,z){
    if(disposed||![x,z].every(Number.isFinite))return null;
    const gx=easting(x)/cell-.5,gy=northing(z)/cell-.5,ix=Math.floor(gx),iy=Math.floor(gy),u=gx-ix,v=gy-iy;
    const interp=layer=>{
      const a=value(ix,iy,layer),b=value(ix+1,iy,layer),c=value(ix,iy+1,layer),d=value(ix+1,iy+1,layer);
      return [a,b,c,d].every(Number.isFinite)?(a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v:NaN;
    };
    const ground=interp(0),surface=interp(1);
    return Number.isFinite(ground)&&Number.isFinite(surface)&&surface>=ground-.25?{ground,surface,height:Math.max(0,surface-ground)}:null;
  }
  async function loadAround(x,z,radius=250){
    if(disposed||![x,z,radius].every(Number.isFinite)||radius<0)throw Error('Ongeldig LiDAR-bereik');
    const e=easting(x),north=northing(z),span=n*cell,pad=radius+cell*2,keys=[];
    for(let i=Math.floor((e-pad)/span);i<=Math.floor((e+pad)/span);i++)
      for(let j=Math.floor((north-pad)/span);j<=Math.floor((north+pad)/span);j++){
        const key=`${i}_${j}`;if(known.has(key))keys.push(key);
      }
    if(keys.length>maxTiles)throw Error('LiDAR-bereik groter dan cache');
    await Promise.all(keys.map(load));
    const keep=new Set(keys);
    for(const key of cache.keys()){if(cache.size<=maxTiles)break;if(!keep.has(key))cache.delete(key);}
    return keys.length;
  }
  return {sample,loadAround,stats:()=>({loaded:cache.size,pending:pending.size}),
    dispose(){disposed=true;cache.clear();pending.clear();}};
}

// Render one terrain tile using the same DTM sampler as road contact. Shared
// boundary samples avoid seams at equal LOD. Missing data leaves a hole.
export function createStradeTerrainTile(T,manifest,tx,ty,{sample,colorAt,step=4,material}={}){
  const m=validateLidarManifest(manifest),n=m.tileCells,cell=m.cellM;
  if(typeof sample!=='function'||typeof colorAt!=='function'||!Number.isInteger(step)||step<1||n%step!==0)
    throw Error('Terreinbron, landgebruik en geldige detailstap vereist');
  const count=n/step+1,positions=[],colors=[],indices=[],valid=[];
  for(let row=0;row<count;row++)for(let col=0;col<count;col++){
    const east=(tx*n+col*step)*cell,north=((ty+1)*n-row*step)*cell;
    const x=east-m.origin.easting,z=m.origin.northing-north,s=sample(x,z);
    const ok=Number.isFinite(s?.ground),color=ok?colorAt(x,z,s):null;
    if(ok&&(color===null||color===undefined))throw Error('Landgebruikskleur ontbreekt');
    const c=new T.Color(color??0);positions.push(x,ok?s.ground:0,z);colors.push(c.r,c.g,c.b);valid.push(ok);
  }
  for(let row=0;row<count-1;row++)for(let col=0;col<count-1;col++){
    const a=row*count+col,b=a+1,c=a+count,d=c+1;
    if(valid[a]&&valid[b]&&valid[c])indices.push(a,c,b);
    if(valid[b]&&valid[c]&&valid[d])indices.push(b,c,d);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  const own=!material,mat=material??new T.MeshStandardMaterial({vertexColors:true,roughness:.97});
  const mesh=new T.Mesh(g,mat);mesh.name=`Strade LiDAR ${tx}_${ty}`;mesh.receiveShadow=true;
  return {mesh,dispose(){mesh.removeFromParent();g.dispose();if(own)mat.dispose();}};
}
