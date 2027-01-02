// Shared representative CC0 dry-stack wall surface, authored once for any
// approved existing owner. Physical metre UVs; no extra mesh/displacement.
export const DRY_STONE_MATERIAL=Object.freeze({id:'cc0.polyhaven.stacked_stone_wall',metersPerTile:2,source:'https://polyhaven.com/a/stacked_stone_wall',license:'CC0-1.0',albedo:new URL('./cc0-materials/stacked-stone-wall/albedo.jpg',import.meta.url),normal:new URL('./cc0-materials/stacked-stone-wall/normal.jpg',import.meta.url)});
// Linear-light reflectance correction from actual Dales reverse wall-face QA.
// Keep the authoritative source map/normal and physical owner unchanged. The
// calibrated map's channel maxima remain below one after this multiplier.
export const DRY_STONE_REFLECTANCE_GAIN=Object.freeze([1.33,1.48,1.39]);
// Actual F/R shaded road-face measurements for the two field walls;
// one common local profile, same source maps, no scene exposure/normal change.
export const DRY_STONE_SHADE_GAIN=Object.freeze([1.38,1.30,1.18]);
export const isDryStoneScanKey=k=>k==='dry-stone-scan'||k==='dry-stone-scan-shade';
export const dryStonePilotOwner=item=>item?.kind==='herriot-wall'&&item.segment==='herriot-dales-road'&&item.objectId===JSON.stringify(['herriot-dales-road','wall-620']);
// Release scope: exactly three native-proven wall owners in both full itineraries.
// A stale placement cache, changed terrain or duplicate identity must fail back
// to the ordinary wall. Only validated owner reference may use the material.
const GRAND_TOUR_IDS=Object.freeze(['herriot-grand-tour','herriot-grand-tour-reverse']);
export const DRY_STONE_OWNER_PROOF=Object.freeze({id:JSON.stringify(['herriot-dales-road','wall-620']),segment:'herriot-dales-road',points:84,sha256:'da57b87d0d7d29be15d725aa152210304e1ba120393a1ca995de0352b7c1a9bc',routeIds:GRAND_TOUR_IDS});
// The two additional exact existing owners passed native F/R placement,
// material and LOD-transition checks. They use the same CC0 package.
export const DRY_STONE_EXTENSION_PROOFS=Object.freeze([
 Object.freeze({id:JSON.stringify(['herriot-swaledale','swale-verge-stone']),segment:'herriot-swaledale',points:51,sha256:'48bf4612cc668cf4db99131a1a4ed2a28c86613cc291522cfd4ecc3c6e544bfa',routeIds:GRAND_TOUR_IDS}),
 Object.freeze({id:JSON.stringify(['herriot-wensleydale','wensley-verge-stone']),segment:'herriot-wensleydale',points:59,sha256:'600709ea34caca14f235a67fced0910505453000eb1da51227e629148d654ec4',routeIds:GRAND_TOUR_IDS})
]);
export const dryStoneProfileForOwner=item=>DRY_STONE_EXTENSION_PROOFS.some(p=>p.id===item?.objectId)?'shade-v1':'standard';
export function dryStoneOwnerCanonical(item){return JSON.stringify([item.objectId,item.segment,item.kind,item.assetId,item.station,item.x,item.y,item.z,item.yaw??0,item.roll??0,item.tilt??null,item.width,item.depth,item.height,item.high===true,item.animationSeed,item.near,item.points]);}
async function verifyDryStoneProof(items,routeId,proof,subtle){
 if(!proof.routeIds.includes(routeId)||!subtle||!Array.isArray(items))return null;
 const matches=items.filter(p=>p?.objectId===proof.id);if(matches.length!==1)return null;
 const p=matches[0];if(p.kind!=='herriot-wall'||p.segment!==proof.segment||!Array.isArray(p.points)||p.points.length!==proof.points||p.points.some(v=>!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)))return null;
 try{const hash=[...new Uint8Array(await subtle.digest('SHA-256',new TextEncoder().encode(dryStoneOwnerCanonical(p))))].map(v=>v.toString(16).padStart(2,'0')).join('');return hash===proof.sha256?p:null;}catch{return null;}
}
export function verifiedDryStoneWallOwner(items,routeId,subtle=globalThis.crypto?.subtle){return verifyDryStoneProof(items,routeId,DRY_STONE_OWNER_PROOF,subtle);}
export async function verifiedDryStoneWallOwners(items,routeId,{subtle=globalThis.crypto?.subtle}={}){
 const proofs=[DRY_STONE_OWNER_PROOF,...DRY_STONE_EXTENSION_PROOFS];
 return (await Promise.all(proofs.map(proof=>verifyDryStoneProof(items,routeId,proof,subtle)))).filter(Boolean);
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
 if(signal?.aborted)return {kit:null,owners:[]};
 let owners=await verifiedDryStoneWallOwners(items,routeId),maps=null;
 if(signal?.aborted)return {kit:null,owners:[]};
 if(owners.length)try{maps=await loadMaps();}catch(e){owners=[];if(!signal?.aborted)onFailure(e);}
 if(signal?.aborted){maps?.dispose();return {kit:null,owners:[]};}
 try{return {kit:createHerriot({dryStoneMaps:maps}),owners};}catch(e){maps?.dispose();throw e;}
}
export function createSharedDryStoneMaterial(T,maps,profile='standard'){
 if(!maps?.albedo||!maps?.normal)throw Error('Dry stone maps unavailable');
 const shade=profile==='shade-v1',gain=shade?DRY_STONE_REFLECTANCE_GAIN.map((v,i)=>v*DRY_STONE_SHADE_GAIN[i]):DRY_STONE_REFLECTANCE_GAIN;
 const mat=new T.MeshStandardMaterial({name:'Shared CC0 dry-stone far wall',vertexColors:true,color:new T.Color().setRGB(...gain,T.LinearSRGBColorSpace),map:maps.albedo,normalMap:maps.normal,normalScale:new T.Vector2(.58,.58),roughness:.94,metalness:0});
 mat.userData={source:DRY_STONE_MATERIAL.id,license:DRY_STONE_MATERIAL.license,metersPerTile:DRY_STONE_MATERIAL.metersPerTile,representative:true,displacement:false};
 if(shade){
  // Texture samples times the stronger local gain rarely exceed physical unit
  // reflectance (~9 pixels/1M in the source map). Clamp only this variant's
  // diffuse reflectance before lighting; the live wall620 standard shader is
  // untouched. Same normal, contrast, map objects and draw count.
  mat.userData.profile='shade-v1';mat.customProgramCacheKey=()=> 'vride-dry-stone-shade-v1-bounded-reflectance';
  mat.onBeforeCompile=shader=>{const chunk='#include <color_fragment>';if(!shader.fragmentShader.includes(chunk))throw Error('Missing standard color fragment');shader.fragmentShader=shader.fragmentShader.replace(chunk,chunk+'\n diffuseColor.rgb = clamp(diffuseColor.rgb, vec3(0.0), vec3(1.0));');};
 }
 return mat;
}
