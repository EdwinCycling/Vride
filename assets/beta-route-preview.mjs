import {catalogueKindOf} from './route-landscape-rating.mjs';
import {SIENA_DEMO_RELEASE_ENABLED,SIENA_DEMO_PACKAGE,SIENA_DEMO_ROUTE,SIENA_CHIANTI_DEMO_RELEASE_ENABLED,SIENA_CHIANTI_DEMO_PACKAGE,SIENA_CHIANTI_DEMO_ROUTE,SIENA_MONTE_DEMO_RELEASE_ENABLED,SIENA_MONTE_DEMO_PACKAGE,SIENA_MONTE_DEMO_ROUTE} from './siena-demo-release.mjs';
// Named route previews use independently attributed public source packages.
// This is intentionally separate from routes that may drive a trainer or save an activity.
export const BETA_PACKAGES=Object.freeze(['coast','sellaronda','france']);
const KNOWN_PACKAGES=[...BETA_PACKAGES,SIENA_DEMO_PACKAGE,SIENA_CHIANTI_DEMO_PACKAGE,SIENA_MONTE_DEMO_PACKAGE];
const MAX_MANIFEST=2*1024*1024,MAX_WINDOW=8*1024*1024,MAX_POINTS=80000;
const idPattern=/^[a-z0-9][a-z0-9-]{0,80}$/;
const assetPattern=/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:json|f32|bin|webp|jpg|jpeg|png|glb|gz)$/i;
const text=(x,max=300)=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const fail=message=>{throw new Error('Beta route: '+message);};
function positive(v){return Number.isFinite(v)&&v>0;}
function safeOffer(value){try{return typeof value==='string'&&value.length<=1500&&new URL(value).protocol==='https:';}catch{return false;}}
function parseAsset(x){
 if(!x||!assetPattern.test(x.url)||!Number.isInteger(x.byteLength)||x.byteLength<=0||x.byteLength>MAX_WINDOW||!/^\w{64}$/.test(x.sha256)||!/^[a-f0-9]{64}$/i.test(x.sha256))fail('ongeldig bestand');
 return {url:x.url,byteLength:x.byteLength,sha256:x.sha256.toLowerCase()};
}
function parsePreview(x){
 if(!x||!idPattern.test(x.id)||!text(x.label)||!['both','forward','reverse'].includes(x.direction)||!['visual-window','landscape-overview'].includes(x.mode)||!Array.isArray(x.assets)||!x.assets.length||x.assets.length>64)fail('ongeldige 3D-preview');
 if(!Number.isFinite(x.fromM)||x.fromM<0||!positive(x.toM)||x.toM<=x.fromM)fail('ongeldige previewgrens');
 const assets=x.assets.map(parseAsset);if(new Set(assets.map(a=>a.url)).size!==assets.length||assets.reduce((s,a)=>s+a.byteLength,0)>MAX_WINDOW)fail('preview overschrijdt 8 MiB');
 // Preserve numeric bounds/descriptor metadata for a vetted fixed viewer; never execute manifest data.
 return {...x,assets};
}
export function validateBetaPackage(value,packageId){
 if(!KNOWN_PACKAGES.includes(packageId)||!value||value.schema!=='vride.route-beta-preview.v1'||value.packageId!==packageId)fail('onbekend pakket');
 if(!['trainer','saveRide','worldConnection','fullRoute'].every(k=>value.gates?.[k]===false))fail('previewpakket mag geen rit of trainer vrijgeven');
 if(!Array.isArray(value.routes)||!value.routes.length||value.routes.length>60||!Array.isArray(value.previews)||value.previews.length>60)fail('ongeldige routecollectie');
 const sources=Array.isArray(value.sources)?value.sources:[];
 const sourceOfferArtifact=value.sourceOfferArtifact?parseAsset(value.sourceOfferArtifact):null;
 if(!sources.length||sources.length>24||sources.some(s=>!text(s.product)||!text(s.license,600)||!text(s.attribution,600)||!safeOffer(s.sourceOffer)))fail('bronvermelding ontbreekt');
 const previews=value.previews.map(parsePreview),byId=new Map(previews.map(p=>[p.id,p]));if(byId.size!==previews.length)fail('dubbele previews');
 const routes=value.routes.map(r=>{
  if(!r||!idPattern.test(r.id)||!r.id.startsWith('beta-')||!['full','segment','combination'].includes(r.kind)||!text(r.name)||!text(r.region)||!['forward','reverse'].includes(r.direction)||typeof r.recommended!=='boolean'||(r.recommended&&r.kind!=='full'))fail('ongeldige routekaart');
  if(!positive(r.distanceMeters)&&r.distanceMeters!==null)fail('afstand ontbreekt of is ongeldig');
  if(!Array.isArray(r.mapParts)||!r.mapParts.length||r.mapParts.length>2000)fail('routekaart ontbreekt');
  let count=0;for(const part of r.mapParts){if(!Array.isArray(part)||part.length<2||part.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||Math.abs(v)>1e8)))fail('ongeldige kaartlijn');count+=part.length;}
  if(count>MAX_POINTS)fail('kaart te groot');
  if(!Array.isArray(r.coverage)||!r.coverage.length||r.coverage.length>500)fail('routegrenzen ontbreken');
  let end=0;for(const c of r.coverage){if(!Number.isFinite(c.fromM)||Math.abs(c.fromM-end)>.1||!positive(c.toM)||c.toM<=c.fromM||!['visual','hold'].includes(c.status)||!text(c.reason,900))fail('dekkingsgat of onduidelijke bronstatus');end=c.toM;}
  if(r.distanceMeters!==null&&Math.abs(end-r.distanceMeters)>.1)fail('dekking eindigt niet op route-eindpunt');
  if(!Array.isArray(r.previewIds)||new Set(r.previewIds).size!==r.previewIds.length||r.previewIds.some(id=>!byId.has(id)||!['both',r.direction].includes(byId.get(id).direction)))fail('ongeldige previewverwijzing');
  // Preview windows can be on package canonical station; no arithmetic or join is invented.
  const betaPreviews=r.previewIds.map(id=>byId.get(id));
  const sienaDemo=(packageId===SIENA_DEMO_PACKAGE&&r.id===SIENA_DEMO_ROUTE||packageId===SIENA_CHIANTI_DEMO_PACKAGE&&r.id===SIENA_CHIANTI_DEMO_ROUTE||packageId===SIENA_MONTE_DEMO_PACKAGE&&r.id===SIENA_MONTE_DEMO_ROUTE)&&r.betaRideDemo===true&&r.direction==='forward'&&positive(r.ascentMeters)&&positive(r.maxGrade);
  if(sienaDemo&&(!Array.isArray(r.profile)||r.profile.length<2||r.profile.length>900||r.profile.some(p=>![p.distance,p.elevation,p.grade].every(Number.isFinite))||Math.abs(r.profile.at(-1).distance-r.distanceMeters)>.1))fail('ongeldig Siena hoogteprofiel');
  if([SIENA_DEMO_PACKAGE,SIENA_CHIANTI_DEMO_PACKAGE,SIENA_MONTE_DEMO_PACKAGE].includes(packageId)&&!sienaDemo)fail('ongeldige Siena-demorit');
  return {...r,originKey:'beta-preview',availability:'beta-preview',startable:false,
   type:r.kind==='segment'?(r.climbDirection==='up'||r.climbDirection==='down'?'climb':'segment'):r.kind==='combination'?'collection':'standalone',
   terrain:['flat','hills','mountain'].includes(r.terrain)?r.terrain:r.region.includes('Alpen')||r.region.includes('Dolomieten')?'mountain':undefined,
   direction:r.climbDirection==='up'||r.climbDirection==='down'?r.climbDirection:undefined,
   betaDirection:r.direction,betaKind:r.kind,betaPackage:packageId,betaPreviews,betaSources:sources,betaSourceOffer:sourceOfferArtifact?.url??null,
   surface:'road',betaRideDemo:sienaDemo,source:'Open brondata · beta',estimatedSeconds:null,ascentMeters:sienaDemo?r.ascentMeters:null,maxGrade:sienaDemo?r.maxGrade:null,profile:sienaDemo?r.profile:[],climbs:[],
   description:text(r.description,1500)?r.description:'Volledige kaart op bronbasis. Bekijk beschikbare 3D-delen; geen trainingsrit zolang de route nog in aanleg is.'};
 });
 if(new Set(routes.map(r=>r.id)).size!==routes.length)fail('dubbele routekaart');
 return {routes,previews,sources};
}
async function boundedBody(response,limit){
 // Never allocate/retain an unbounded response if a file is missing or stale.
 if(!response.body?.getReader){const data=await response.arrayBuffer();if(data.byteLength>limit)fail('bestand te groot');return data;}
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();fail('bestand te groot');}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let at=0;for(const value of chunks){bytes.set(value,at);at+=value.byteLength;}return bytes.buffer;
}
export async function loadBetaRouteRows({fetcher=globalThis.fetch,includeSienaCandidate=false}={}){
 const packages=includeSienaCandidate?KNOWN_PACKAGES:[...BETA_PACKAGES,...(SIENA_DEMO_RELEASE_ENABLED?[SIENA_DEMO_PACKAGE]:[]),...(SIENA_CHIANTI_DEMO_RELEASE_ENABLED?[SIENA_CHIANTI_DEMO_PACKAGE]:[]),...(SIENA_MONTE_DEMO_RELEASE_ENABLED?[SIENA_MONTE_DEMO_PACKAGE]:[])];
 const bundles=await Promise.all(packages.map(async id=>{
  try{const response=await fetcher(new URL('./beta-route-packages/'+id+'/manifest.json',import.meta.url),{credentials:'same-origin',cache:'no-cache'});if(!response.ok)return [];
   const content=await boundedBody(response,MAX_MANIFEST);return validateBetaPackage(JSON.parse(new TextDecoder().decode(content)),id).routes;
  }catch{return [];}
 }));
 const rows=bundles.flat(),counts=new Map();for(const r of rows)counts.set(r.id,(counts.get(r.id)??0)+1);return rows.filter(r=>counts.get(r.id)===1);
}
export function betaRouteGroups(rows){
 // Display taxonomy only: preserve every existing catalogue ID and the original
 // type/origin used for normal trainer, lap, ETA and route-restore behavior.
 const simulated=[],simClimbs=[],simDescents=[],simCombos=[],simPoints=[],points=[],recommended=[],ordinary=[],full=[],segments=[],combinations=[],trials=[];
 for(const row of rows){
  if(row.originKey==='simulated-route'){
   const kind=catalogueKindOf(row);
   (kind==='climb'?simClimbs:kind==='descent'?simDescents:kind==='combination'?simCombos:kind==='point-to-point'?simPoints:simulated).push(row);
  }
  else if(row.originKey==='beta-preview'){
   if(row.recommended&&row.betaKind==='full')recommended.push(row);
   else if(row.betaKind==='segment')segments.push(row);
   else if(row.betaKind==='combination')combinations.push(row);
   else full.push(row);
  }else if(row.catalogueKind==='climb')simClimbs.push(row);
  else if(row.catalogueKind==='descent')simDescents.push(row);
  else if(row.catalogueKind==='point-to-point')points.push(row);
  else if(row.type==='time-trial'||row.originKey==='time-trial')trials.push(row);
  else if(row.type==='collection')combinations.push(row);
  else if(row.startable!==false&&(row.type==='circuit'||row.durationPerLap===true))recommended.push(row);
  else if(row.type==='climb'||row.type==='segment'||row.id==='gardena')segments.push(row);
  else ordinary.push(row);
 }
 return [{key:'simulated',label:'Volledige virtuele routes',rows:simulated},{key:'virtual-combos',label:'Combinaties',rows:simCombos},{key:'virtual-climbs',label:'Afzonderlijke klimmen',rows:simClimbs},{key:'virtual-descents',label:'Afdalingen',rows:simDescents},{key:'virtual-points',label:'Trajecten van A naar B',rows:simPoints},{key:'points',label:'Trajecten van A naar B · getimed',rows:points},{key:'recommended',label:'Aanbevolen · volledige routes',rows:recommended},{key:'full',label:'Andere volledige bronroutes',rows:full},{key:'ordinary',label:'Vrij rijden en losse ritten',rows:ordinary},{key:'segments',label:'Klimmen en trajecten',rows:segments},{key:'combinations',label:'Combinatieroutes',rows:combinations},{key:'trials',label:'Tijdritten',rows:trials}].filter(g=>g.rows.length);
}

const VIEWERS={coast:()=>import('./beta-route-packages/coast/viewer.mjs'),sellaronda:()=>import('./beta-route-packages/sellaronda/viewer.mjs'),france:()=>import('./beta-route-packages/france/viewer.mjs?v=3'),siena:()=>import('./beta-route-packages/siena/viewer.mjs'),'siena-chianti':()=>import('./beta-route-packages/siena-chianti/viewer.mjs'),'siena-monte':()=>import('./beta-route-packages/siena-monte/viewer.mjs')};
async function verifyBytes(body,descriptor,crypto=globalThis.crypto){
 if(body.byteLength!==descriptor.byteLength)fail('onjuiste bestandsgrootte');
 const digest=await crypto.subtle.digest('SHA-256',body);const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');if(hash!==descriptor.sha256)fail('bronbestand beschadigd');return new Uint8Array(body);
}
export async function mountBetaPreview({host,route,previewId,onExit,signal,fetcher=globalThis.fetch,crypto=globalThis.crypto,viewers=VIEWERS}){
 if(!host||route?.originKey!=='beta-preview'||route.startable!==false||!KNOWN_PACKAGES.includes(route.betaPackage)||!['forward','reverse'].includes(route.betaDirection))fail('geen previewroute');
 const preview=route.betaPreviews?.find(p=>p.id===previewId&&['both',route.betaDirection].includes(p.direction));if(!preview)fail('preview bestaat niet');
 const descriptor=parsePreview(preview),assets=[];
 for(const item of descriptor.assets){if(signal?.aborted)throw new DOMException('Aborted','AbortError');const response=await fetcher(new URL('./beta-route-packages/'+route.betaPackage+'/'+item.url,import.meta.url),{credentials:'same-origin',signal});if(!response.ok)fail('bestand ontbreekt');assets.push({...item,verifiedBytes:await verifyBytes(await boundedBody(response,item.byteLength),item,crypto)});}
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const module=await viewers[route.betaPackage]();if(signal?.aborted)throw new DOMException('Aborted','AbortError');if(typeof module.mount!=='function')fail('3D-viewer ontbreekt');
 host.replaceChildren?.();
 const result=await module.mount({host,preview:{...descriptor,assets},direction:route.betaDirection,onExit});
 const dispose=typeof result==='function'?result:result?.dispose;if(typeof dispose!=='function')fail('viewer heeft geen cleanup');
 if(signal?.aborted){dispose();throw new DOMException('Aborted','AbortError');}return dispose;
}
