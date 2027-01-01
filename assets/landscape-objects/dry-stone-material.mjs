// Shared representative CC0 dry-stack wall surface, authored once for any
// approved existing owner. Physical metre UVs; no extra mesh/displacement.
export const DRY_STONE_MATERIAL=Object.freeze({id:'cc0.polyhaven.stacked_stone_wall',metersPerTile:2,source:'https://polyhaven.com/a/stacked_stone_wall',license:'CC0-1.0',albedo:new URL('./cc0-materials/stacked-stone-wall/albedo.jpg',import.meta.url),normal:new URL('./cc0-materials/stacked-stone-wall/normal.jpg',import.meta.url)});
// Linear-light reflectance correction from actual Dales reverse wall-face QA.
// Keep the authoritative source map/normal and physical owner unchanged. The
// calibrated map's channel maxima remain below one after this multiplier.
export const DRY_STONE_REFLECTANCE_GAIN=Object.freeze([1.33,1.48,1.39]);
export const dryStonePilotOwner=item=>item?.kind==='herriot-wall'&&item.segment==='herriot-dales-road'&&item.objectId===JSON.stringify(['herriot-dales-road','wall-620']);
// Release scope: exactly the native-proven Dales wall, in both full itineraries.
// A stale placement cache, changed terrain or duplicate identity must fail back
// to the ordinary wall. Only validated owner reference may use the material.
export const DRY_STONE_OWNER_PROOF=Object.freeze({points:84,sha256:'da57b87d0d7d29be15d725aa152210304e1ba120393a1ca995de0352b7c1a9bc',routeIds:Object.freeze(['herriot-grand-tour','herriot-grand-tour-reverse'])});
export function dryStoneOwnerCanonical(item){return JSON.stringify([item.objectId,item.segment,item.kind,item.assetId,item.station,item.x,item.y,item.z,item.yaw??0,item.roll??0,item.tilt??null,item.width,item.depth,item.height,item.high===true,item.animationSeed,item.near,item.points]);}
export async function verifiedDryStoneWallOwner(items,routeId,subtle=globalThis.crypto?.subtle){
 if(!DRY_STONE_OWNER_PROOF.routeIds.includes(routeId)||!subtle||!Array.isArray(items))return null;
 const matches=items.filter(p=>p?.objectId===JSON.stringify(['herriot-dales-road','wall-620']));if(matches.length!==1)return null;
 const p=matches[0];if(!dryStonePilotOwner(p)||!Array.isArray(p.points)||p.points.length!==DRY_STONE_OWNER_PROOF.points||p.points.some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)))return null;
 try{const hash=[...new Uint8Array(await subtle.digest('SHA-256',new TextEncoder().encode(dryStoneOwnerCanonical(p))))].map(v=>v.toString(16).padStart(2,'0')).join('');return hash===DRY_STONE_OWNER_PROOF.sha256?p:null;}catch{return null;}
}
// One stable phase per physical owner, continuous slow warp/tone along arclength.
// Seed is independent of the existing geometry RNG. No abrupt per-block UV reset.
export function dryStonePhase(seed){let h=2166136261;for(const c of String(seed))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return [(h&65535)/65535,((h>>>16)&65535)/65535];}
export function dryStoneSurfaceAt(s,cross,height,face,phase){
 if(![s,cross,height,...phase].every(Number.isFinite))throw Error('Missing metres/phase');
 const metre=DRY_STONE_MATERIAL.metersPerTile,u=s/ metre+phase[0]+.04*Math.sin(s*.37+phase[0]*6.283),v0=phase[1]+.027*Math.sin(s*.21+phase[1]*6.283);
 // Long sides course continuously with wall length; top and exposed ends
 // map their actual metres, not stretched unit-box UVs.
 const uv=face==='top'?[u,cross/metre+v0]:face==='end'?[u+cross/metre,height/metre+v0]:[u,height/metre+v0];
 const tone=.95+.025*Math.sin(s*.31+phase[0]*6.283)+.015*Math.sin(s*.093+phase[1]*6.283);
 return {uv,tone};
}
// A slow image must not hold the shared Herriot kit indefinitely. Each late
// successful texture has a disposer even after timeout/abort/partial failure.
export function loadSharedDryStoneMaps(T,loader=new T.TextureLoader(),{timeoutMs=4000,signal}={}){
 return new Promise((resolve,reject)=>{
  const loaded=new Map(),released=new Set();let done=false,timer;
  const release=t=>{if(t&&!released.has(t)){released.add(t);t.dispose();}};
  const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);};
  const fail=error=>{if(done)return;done=true;cleanup();for(const t of loaded.values())release(t);reject(error);};
  const abort=()=>fail(Error('Dry stone textures cancelled'));
  if(signal?.aborted){abort();return;}
  signal?.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>fail(Error('Dry stone texture deadline')),Number.isFinite(timeoutMs)&&timeoutMs>0?timeoutMs:4000);
  for(const [key,url] of [['albedo',DRY_STONE_MATERIAL.albedo],['normal',DRY_STONE_MATERIAL.normal]]){
   Promise.resolve().then(()=>done?null:loader.loadAsync(url.href)).then(t=>{
    if(done){release(t);return;}if(!t){fail(Error('Dry stone texture missing'));return;}
    loaded.set(key,t);if(loaded.size!==2)return;
    try{const albedo=loaded.get('albedo'),normal=loaded.get('normal');for(const t of [albedo,normal]){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(1,1);t.anisotropy=4;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;}albedo.colorSpace=T.SRGBColorSpace;normal.colorSpace=T.NoColorSpace;
     done=true;cleanup();resolve({albedo,normal,dispose(){release(albedo);release(normal);}});
    }catch(error){fail(error);}
   },fail);
  }
 });
}
// Do not instantiate a kit after its owning stream has been retired. The
// successful workshop takes map ownership; failures/late cancellation release it.
export async function createScopedDryStoneKit({T,items,routeId,createHerriot,signal,loadMaps=()=>loadSharedDryStoneMaps(T,undefined,{signal}),onFailure=()=>{}}){
 if(signal?.aborted)return {kit:null,owner:null};
 let owner=await verifiedDryStoneWallOwner(items,routeId),maps=null;
 if(signal?.aborted)return {kit:null,owner:null};
 if(owner)try{maps=await loadMaps();}catch(e){owner=null;if(!signal?.aborted)onFailure(e);}
 if(signal?.aborted){maps?.dispose();return {kit:null,owner:null};}
 try{return {kit:createHerriot({dryStoneMaps:maps}),owner};}catch(e){maps?.dispose();throw e;}
}
export function createSharedDryStoneMaterial(T,maps){if(!maps?.albedo||!maps?.normal)throw Error('Dry stone maps unavailable');const mat=new T.MeshStandardMaterial({name:'Shared CC0 dry-stone far wall',vertexColors:true,color:new T.Color().setRGB(...DRY_STONE_REFLECTANCE_GAIN,T.LinearSRGBColorSpace),map:maps.albedo,normalMap:maps.normal,normalScale:new T.Vector2(.58,.58),roughness:.94,metalness:0});mat.userData={source:DRY_STONE_MATERIAL.id,license:DRY_STONE_MATERIAL.license,metersPerTile:DRY_STONE_MATERIAL.metersPerTile,representative:true,displacement:false};return mat;}
