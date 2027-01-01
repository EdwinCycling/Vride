// Load only the terrain packs needed around the rider.
export function createAlbulaTileProvider(base) {
  let indexPromise=null;
  const packs=new Map();
  async function index(){
    if(!indexPromise)indexPromise=fetch(new URL('pack-index.json',base)).then(r=>{
      if(!r.ok)throw Error('Albula-tegelindex ontbreekt');return r.json();
    }).then(i=>{if(i.schema!=='vride.albula.packs.v1')throw Error('Ongeldige tegelindex');return i;});
    return indexPromise;
  }
  async function pack(name){
    if(packs.has(name)){
      const p=packs.get(name);packs.delete(name);packs.set(name,p);return p;
    }
    const p=fetch(new URL(name,base)).then(async r=>{
      if(!r.ok||!r.body)throw Error('Albula-tegelpakket ontbreekt');
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).catch(e=>{packs.delete(name);throw e;});
    packs.set(name,p);
    while(packs.size>5)packs.delete(packs.keys().next().value);
    return p;
  }
  return async id=>{
    const i=await index(),t=i.tiles[id];
    if(!t)throw Error('Onbekende Albula-tegel '+id);
    const data=await pack(t.pack);
    if(![t.heightOffset,t.heightLength,t.imageOffset,t.imageLength].every(Number.isSafeInteger)||t.heightOffset<0||t.imageOffset<0||t.heightLength!==201*201*2||t.imageLength<=0||t.heightOffset+t.heightLength>data.byteLength||t.imageOffset+t.imageLength>data.byteLength)throw Error('Onvolledig tegelpakket');
    return {height:data.slice(t.heightOffset,t.heightOffset+t.heightLength),
      image:new Blob([data.slice(t.imageOffset,t.imageOffset+t.imageLength)],{type:'image/webp'})};
  };
}

// Surface-derived crowns are packed by neighbouring tiles to limit requests.
export function createAlbulaCanopyProvider(base){
  const packs=new Map();
  return async meta=>{
    let p=packs.get(meta.pack);
    if(!p){
      p=fetch(new URL(meta.pack,base)).then(r=>{
        if(!r.ok)throw Error('Albula-vegetatiepakket ontbreekt');
        return r.arrayBuffer();
      }).catch(e=>{packs.delete(meta.pack);throw e;});
      packs.set(meta.pack,p);
      while(packs.size>4)packs.delete(packs.keys().next().value);
    }
    const raw=await p;
    if(meta.offset+meta.bytes>raw.byteLength||meta.bytes!==meta.count*5)
      throw Error('Onvolledig vegetatiepakket');
    return raw.slice(meta.offset,meta.offset+meta.bytes);
  };
}
