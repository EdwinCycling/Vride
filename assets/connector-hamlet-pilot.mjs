import {ObjectIndex} from './landscape-objects/placement-engine.mjs';
import {nativeAlpineYardAtlas} from './native-valley-tree-inventory.mjs';
import {planSettlementKit,SETTLEMENT_ZONES,connectorSettlementZones,PIENZA_VALLEY_HAMLET,ALPINE_VALLEY_HAMLET,ALPINE_VALLEY_FARM,ALPINE_VALLEY_CHAPEL} from './ride-settlement-kit.js';

// One proposed native Alpine connector hamlet, never a generic rule to build
// on every road. Not connected to the render pipeline until browser evidence.
// The previous 1193.69m lot hit 12 real static scene probe points; this
// source fraction was selected from six CPU-tested alternatives only.
// Its mounted native owner inventory is deliberately not yet approved.
export const CONNECTOR_HAMLET_PILOT=Object.freeze({edge:'valley-north-leck-link',from:'alpine-valley-b',to:'leckhampton-a',fraction:0.17616050083472687,length:7003.215784209443,station:1235.6751074687018});
// A new yard only: the native road gravel verge is a real owner, not an
// obstacle to ignore. Replan all lots from the original terrain and stop
// the entry farther out; all existing zones retain the original defaults.
const zone=Object.freeze([CONNECTOR_HAMLET_PILOT.edge,CONNECTOR_HAMLET_PILOT.fraction,'alpine','hamlet',Object.freeze({setbacks:Object.freeze([2]),entryVergeOffset:7.7})]);
const baseZones=segments=>[...SETTLEMENT_ZONES,...connectorSettlementZones(segments),PIENZA_VALLEY_HAMLET,ALPINE_VALLEY_HAMLET,ALPINE_VALLEY_FARM,ALPINE_VALLEY_CHAPEL];
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
const circle=(p,radius)=>({...p,radius});
function cover(site){
 // Conservative circles cover each house (including roof envelope), the
 // square, path strips, planted details and fences. No removal or re-seeding.
 const out=site.objects.map(o=>circle(o,o.radius));
 for(const path of site.yard.paths)for(let i=1;i<path.sections.length;i++){
  const a=path.sections[i-1][1],b=path.sections[i][1];
  out.push(circle({x:(a.x+b.x)/2,z:(a.z+b.z)/2},Math.hypot(path.width,Math.hypot(b.x-a.x,b.z-a.z))/2+.15));
 }
 for(const p of [...site.yard.plants,...site.yard.fences])out.push(circle(p,.7));
 return out;
}
const safeCircles=rows=>Array.isArray(rows)&&rows.every(p=>finite(p)&&Number.isFinite(p.radius)&&p.radius>0);
const intersects=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<=a.radius+b.radius+.25;
const ownerBox=p=>({...p,width:2*p.radius,depth:2*p.radius,yaw:0});
// Use the shared placement owner index as a broad phase only. Conservative
// circular footprints remain the exact collision predicate. Never reserve or
// modify anything in the mounted scene: this is a read-only snapshot.
function ownerConflict(envelope,owners){
 // Conservative envelope AABB is only a broad phase: every possible circle
 // collision is retained, no owner record is removed from the inventory.
 const bounds=envelope.reduce((b,p)=>[Math.min(b[0],p.x-p.radius-.25),Math.min(b[1],p.z-p.radius-.25),Math.max(b[2],p.x+p.radius+.25),Math.max(b[3],p.z+p.radius+.25)],[Infinity,Infinity,-Infinity,-Infinity]);
 const index=new ObjectIndex();for(const p of owners)if(p.x+p.radius>=bounds[0]&&p.z+p.radius>=bounds[1]&&p.x-p.radius<=bounds[2]&&p.z-p.radius<=bounds[3])index.reserve(ownerBox(p));
 for(const p of envelope){const conflict=index.query(ownerBox(p),.25).find(o=>intersects(p,o));if(conflict)return conflict;}
 return null;
}
function stageFourthYard(baseline,site){
 const old=baseline.filter(s=>s.style==='alpine'),before=nativeAlpineYardAtlas(old),after=nativeAlpineYardAtlas([...old,site]);
 if(before?.count!==3||after?.count!==4||before.overflow||after.overflow||before.size!==after.size||before.span!==after.span||JSON.stringify(before.origins)!==JSON.stringify(after.origins.slice(0,3)))return null;
 for(let j=0;j<before.size;j++)for(let i=0;i<before.width;i++)if(before.data[j*before.width+i]!==after.data[j*after.width+i])return null;
 return after;
}

// A CPU-only plan. Existing settlement objects are returned verbatim; this
// module cannot mutate terrain, remove vegetation, alter route or mount meshes.
// A native caller must provide an exhaustive, unchanged old owner inventory and
// a verified fourth-site shader consumer before preview.
export function stageConnectorHamlet({segments,samples,ground,near,isWater,nativeContains,existingSites,legacyOwners,ownersComplete=false,fourthYardMaskReady=false,ownerResolver}){
 const hold=(reason,extra={})=>({status:'HOLD',reason,releaseReady:false,...extra});
 const edge=segments?.find(e=>e.id===CONNECTOR_HAMLET_PILOT.edge);
 if(!edge||edge.kind!=='gpx-connector'||edge.from!==CONNECTOR_HAMLET_PILOT.from||edge.to!==CONNECTOR_HAMLET_PILOT.to||Math.abs(edge.lengthMeters-CONNECTOR_HAMLET_PILOT.length)>.03||typeof nativeContains!=='function')return hold('source changed');
 const options={segments,samples,ground,near,isWater};
 const baseline=existingSites??planSettlementKit(options),all=planSettlementKit({...options,zones:[...baseZones(segments),zone]});
 const site=all.find(s=>s.id===zone[0]&&s.fraction===zone[1]);
 const incumbent=all.filter(s=>s!==site);
 if(JSON.stringify(baseline)!==JSON.stringify(incumbent))return hold('previous settlement plan changed');
 if(!site||site.objects.length!==5||site.objects.filter(o=>o.kind==='house').length!==3||!site.objects.some(o=>o.kind==='barn')||!site.objects.some(o=>o.kind==='square')||Math.abs(site.station-CONNECTOR_HAMLET_PILOT.station)>.8)return hold('source candidate incomplete', {site});
 const envelope=cover(site);
 if(!safeCircles(envelope)||envelope.some(p=>!nativeContains(p.x,p.z,p.radius)))return hold('outside native terrain owner',{site});
 const oldEnvelope=baseline.flatMap(cover);
 if(ownerConflict(envelope,oldEnvelope))return hold('occupied original settlement',{site});
 const summary={site,oldSiteCount:baseline.length,oldObjectCount:baseline.reduce((n,s)=>n+s.objects.length,0),envelope,relief:site.objects.map(o=>o.y-o.base)};
 if(typeof ownerResolver==='function'){
  const resolved=ownerResolver(site);if(resolved?.reason)return hold(resolved.reason);legacyOwners=resolved?.owners;ownersComplete=resolved?.complete===true;
 }
 if(!existingSites||!ownersComplete||!safeCircles(legacyOwners)||legacyOwners.length===0)return hold('complete mounted owner inventory required',summary);
 const blocked=ownerConflict(envelope,legacyOwners);
 if(blocked)return hold('existing physical owner blocks pilot',{...summary,blockedOwner:blocked.owner??null});
 const yardAtlas=stageFourthYard(baseline,site);
 if(!yardAtlas)return hold('fourth yard grass mask could not preserve original strips',summary);
 if(!fourthYardMaskReady)return hold('fourth yard grass mask not installed',{...summary,yardAtlas});
 // The measurement gates authorize only isolated browser preview. Native
 // contact/occlusion/Lod checks and exact previous IDs are still required.
 return {status:'PREVIEW_ONLY',reason:'native visual proof required',releaseReady:false,...summary,yardAtlas};
}
