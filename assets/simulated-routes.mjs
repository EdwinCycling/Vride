import {loadD1091Metadata,withD1091Metadata} from './d1091-route-metadata.mjs?v=1';
import {inclineSeries} from './route-library-data.mjs?v=22';
import {isSimulatedLoopId,closeSimulatedLoop,periodicStation} from './simulated-loop.mjs?v=1';
import {SIMULATED_EXTRA_ROUTES,simulatedExtraRoute,simulatedClimbParts,simulatedClimbPart} from './simulated-route-catalogue.mjs';
import {SIMULATED_CLIMB_LANDMARKS,buildSimulatedClimbGates} from './simulated-climb-gates.mjs?v=1';
import {simulatedProfileClimbs} from './profile-climb-rises.mjs?v=1';
import {LOWER_PORDOI_CATALOGUE,LOWER_PORDOI_RELEASE_ENABLED,LOWER_PORDOI_GEOMETRY_REVISION,isLowerPordoiCatalogueRoute} from './simulated-sella-lower-pordoi-catalogue.mjs?v=1';

import {GARDENA_CATALOGUE,GARDENA_OWNER_RELEASE_ENABLED,GARDENA_OWNER_REVISION,isGardenaCatalogueRoute} from './simulated-sella-gardena-catalogue.mjs?v=2';

const REGIONS=['coast','sellaronda','france'];
const ID=/^sim-[a-z0-9][a-z0-9-]{0,80}$/;
const root=new URL('./simulated-routes/',import.meta.url);
const emptyOSM=()=>({buildings:[],trees:[],lines:[],woods:'',credit:''});
async function json(name,fetcher){
 const response=await fetcher(new URL(name,root),{credentials:'same-origin'});
 if(!response.ok)throw Error('Simulatieroutebestand ontbreekt');
 return response.json();
}
export function validateSimulatedIndex(index){
 if(index?.schema!=='vride.simulated-routes.v1'||!Array.isArray(index.routes)||index.routes.length!==30)throw Error('Ongeldige simulatieroutes');
 const ids=new Set();
 for(const r of index.routes){
  if(!ID.test(r.id)||r.sourceId!==('beta-'+r.id.slice(4))||!REGIONS.includes(r.region)||ids.has(r.id)
   ||!Number.isFinite(r.distanceMeters)||r.distanceMeters<=0||!Number.isFinite(r.ascentMeters)||r.ascentMeters<0
  ||typeof r.name!=='string'||!Number.isFinite(r.maxGrade)||!Number.isInteger(r.count)||r.count<2||r.count>100000)throw Error('Ongeldige simulatieroute');
  ids.add(r.id);
 }
 return index;
}
function unpack(encoded,bytes,scale=10){
 if(typeof encoded!=='string')throw Error('Simulatiegegevens ontbreken');
 const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)), view=new DataView(raw.buffer);
 if(raw.length%bytes)throw Error('Ongeldige simulatiegegevens');
 const result=new Float32Array(raw.length/bytes);
 for(let i=0;i<result.length;i++)result[i]=(bytes===2?view.getInt16(i*2,true):view.getInt32(i*4,true))/scale;
 return result;
}
function sampleProfile(profile,distance,length){
 const f=Math.max(0,Math.min(profile.length-1,distance/length*(profile.length-1))),i=Math.floor(f),j=Math.min(profile.length-1,i+1);
 return profile[i]+(profile[j]-profile[i])*(f-i);
}
function roadFromRegion(region,id){
 const profile=unpack(region.profiles?.[id],2),axis=unpack(region.axes?.[id],4);
 if(profile.length<2||axis.length!==profile.length*2)throw Error('Onvolledige simulatieroute');
 return Array.from(profile,(y,i)=>[axis[i*2],y,axis[i*2+1]]);
}
// Road points are quantized and smoothed near bends. Their horizontal spacing
// is not uniform, so row index is not physical distance. Scale cumulative plan
// distance to the published course length, retaining catalogue/finish metadata.
export function makeSimulatedStations(road,lengthM,{loop=false}={}){
 if(!Array.isArray(road)||road.length<2||!Number.isFinite(lengthM)||lengthM<=0)throw Error('Invalid simulation stations');
 const last=road.length-1,stations=new Float64Array(road.length);
 for(let i=1;i<=last;i++){
  const [x,y,z]=road[i],a=road[i-1],run=Math.hypot(x-a[0],z-a[2]);
  if(!(run>0)||!Number.isFinite(run)||!Number.isFinite(y)||!Number.isFinite(a[1]))throw Error('Invalid simulation station span');
  stations[i]=stations[i-1]+run;
 }
 const horizontalLengthM=stations[last],scale=lengthM/horizontalLengthM;
 for(let i=1;i<last;i++)stations[i]*=scale;
 stations[last]=lengthM;
 const clamp=(n,max)=>Math.max(0,Math.min(max,Number.isFinite(n)?n:0));
 const rowAtStation=distance=>{
  const s=loop?periodicStation(distance,lengthM):clamp(distance,lengthM);if(s===lengthM)return last;
  let a=0,b=last;
  while(b-a>1){const mid=(a+b)>>1;if(stations[mid]<=s)a=mid;else b=mid;}
  return a+(s-stations[a])/(stations[b]-stations[a]);
 };
 const atRow=(row,value)=>{
  const r=clamp(row,last),a=Math.floor(r),b=Math.min(last,a+1);
  return value(a)+(value(b)-value(a))*(r-a);
 };
 const stationAtRow=r=>atRow(r,i=>stations[i]);
 const elevationAt=s=>atRow(rowAtStation(s),i=>road[i][1]);
 const gradeAt=(s,windowM=24)=>{
  const d=loop?periodicStation(s,lengthM):clamp(s,lengthM),a=loop?d-windowM/2:Math.max(0,d-windowM/2),b=loop?d+windowM/2:Math.min(lengthM,d+windowM/2);
  return b>a?100*(elevationAt(b)-elevationAt(a))/((b-a)/scale):0;
 };
 return {lengthM,horizontalLengthM,rowAtStation,stationAtRow,elevationAt,gradeAt};
}

export function cropRouteParts(parts,from,to,horizontal){
 const length=parts.reduce((sum,p)=>sum+p.slice(1).reduce((s,b,i)=>s+horizontal(p[i],b),0),0);
 const low=length*from,high=length*to,out=[];let station=0;
 const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 for(const part of parts){
  let piece=[];
  for(let i=1;i<part.length;i++){
   const a=part[i-1],b=part[i],d=horizontal(a,b),end=station+d;
   if(d>0&&end>low&&station<high){
    const p=lerp(a,b,Math.max(0,(low-station)/d)),q=lerp(a,b,Math.min(1,(high-station)/d));
    if(!piece.length)piece.push(p);piece.push(q);
   }
   station=end;
  }
  if(piece.length>1)out.push(piece);
 }
 return out;
}
const cleanName=name=>name.replace(/\s*·\s*virtueel/gi,'').replace(/\s*·\s*(heen|terug)$/i,'').trim();
const partName=(entry,part)=>part.name??(cleanName(entry.name)+(part.parentId.endsWith('-reverse')?' · afdaling':'')+' · '+(part.label??((part.index+1)+'e stuk')));

function partProfile(entry,part){
 const profile=unpack(entry.displayProfile,2),start=entry.distanceMeters*part.from,distanceMeters=entry.distanceMeters*(part.to-part.from);
 const sample=d=>sampleProfile(profile,start+d,entry.distanceMeters);
 const points=inclineSeries(distanceMeters,sample);
 const ascentMeters=points.slice(1).reduce((n,p,i)=>n+Math.max(0,p.elevation-points[i].elevation),0);
 return {distanceMeters,ascentMeters,profile:points};
}
// Only tiny, explicitly bounded junctions are joined. Heights are eased over
// both approaches so a junction cannot create a step in the ride surface.
export function joinSimulatedRoads(roads){
 if(!roads.length||roads.some(r=>r.length<2))throw Error('Leeg routedeel');
 const output=roads[0].map(p=>[...p]);
 const ease=t=>t*t*(3-2*t);
 for(const source of roads.slice(1)){
  const next=source.map(p=>[...p]),a=output.at(-1),b=next[0],gap=Math.hypot(a[0]-b[0],a[2]-b[2]);
  if(gap>5||Math.abs(a[1]-b[1])>5)throw Error('Routedelen sluiten niet aan');
  const height=(a[1]+b[1])/2,da=height-a[1],db=height-b[1];
  let distance=0;
  for(let i=output.length-1;i>=0&&distance<64;i--){
   if(i<output.length-1)distance+=Math.hypot(output[i+1][0]-output[i][0],output[i+1][2]-output[i][2]);
   output[i][1]+=da*(1-ease(Math.min(1,distance/64)));
  }
  distance=0;
  for(let i=0;i<next.length&&distance<64;i++){
   if(i)distance+=Math.hypot(next[i][0]-next[i-1][0],next[i][2]-next[i-1][2]);
   next[i][1]+=db*(1-ease(Math.min(1,distance/64)));
  }
  if(gap<1){a[0]=(a[0]+b[0])/2;a[2]=(a[2]+b[2])/2;output.push(...next.slice(1));}
  else {const steps=Math.ceil(gap/3);for(let i=1;i<steps;i++){const t=i/steps;output.push([a[0]+(b[0]-a[0])*t,height,a[2]+(b[2]-a[2])*t]);}output.push(...next);}
 }
 return output;
}
const MARMOTTE_REVISION='marmotte-glandon-cuines-spur-v2';
// Corrected virtual map only: retain exact held source package and refuse any
// unexpected shape rather than accidentally deleting a legitimate hairpin.
function virtualMapParts(source,entry){
 if(!entry.geometryRevision)return source.mapParts;
 if(entry.geometryRevision!==MARMOTTE_REVISION||source.id!=='beta-marmotte-glandon')throw Error('Onbekende geometrieversie');
 const parts=source.mapParts,a=[19694.7,-33809.205],b=[19776.9,-33930.105],same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 if(parts.length!==1012||!same(parts[294]?.at(-1),a)||!same(parts[295],[a,b])||!same(parts[296],[b,a])||!same(parts[297]?.[0],a))throw Error('Virtuele broncorrectie klopt niet');
 return [...parts.slice(0,295),...parts.slice(297)];
}
function extraEntry(spec,index){
 const byId=new Map(index.routes.map(r=>[r.id,r]));
 const legs=spec.legs.map(token=>({entry:byId.get(token.replace(/^-/,'') ),reverse:token.startsWith('-')}));
 if(legs.some(l=>!l.entry||l.entry.region!==spec.region))throw Error('Onbekend combinatiedeel');
 const profiles=legs.map(({entry,reverse})=>{const p=unpack(entry.displayProfile,2);return reverse?p.reverse():p;});
 const distanceMeters=legs.reduce((s,l)=>s+l.entry.distanceMeters,0);
 // Uphill when reversing equals forward descent: forward ascent minus the
 // forward net elevation gain. These profiles already face the ride direction,
 // so their ending height minus starting height is the reverse net gain.
 const ascentMeters=legs.reduce((s,{entry,reverse},i)=>s+(reverse?Math.max(0,entry.ascentMeters+profiles[i].at(-1)-profiles[i][0]):entry.ascentMeters),0);
 const sample=d=>{let offset=0;for(let i=0;i<legs.length;i++){
  const length=legs[i].entry.distanceMeters;if(d<=offset+length||i===legs.length-1)return sampleProfile(profiles[i],d-offset,length);offset+=length;
 }};
 const geometryRevision=legs.filter(l=>l.entry.geometryRevision).map(({entry,reverse})=>entry.geometryRevision+(reverse?':reverse':'')).join('+')||undefined;
 return {legs,profiles,distanceMeters,ascentMeters,sample,geometryRevision};
}
let launchSource=null;
async function loadSimulatedSource(id,fetcher){
 if(!ID.test(id))throw Error('Onbekende simulatieroute');
 const index=validateSimulatedIndex(await json('index.json',fetcher)), spec=simulatedExtraRoute(id),part=simulatedClimbPart(id,index);
 const entry=spec??index.routes.find(r=>r.id===(part?.parentId??id));
 if(!entry)throw Error('Onbekende simulatieroute');
 const region=await json(entry.region+'.json',fetcher);
 return {index,spec,part,entry,region};
}
// Only retain the selected route's source until the route loader consumes it.
export function preloadSimulatedRoute(id,{fetcher=globalThis.fetch}={}){
 if(launchSource?.id===id&&launchSource.fetcher===fetcher)return launchSource.promise;
 const promise=loadSimulatedSource(id,fetcher);
 const request={id,fetcher,promise};launchSource=request;
 promise.catch(()=>{if(launchSource===request)launchSource=null;});
 return promise;
}
export async function loadSimulatedRoute(id,{fetcher=globalThis.fetch}={}){
 const promise=preloadSimulatedRoute(id,{fetcher});
 let source;
 try{source=await promise;}finally{if(launchSource?.promise===promise)launchSource=null;}
 const {index,spec,part,entry,region}=source;
 if(region.schema!=='vride.simulated-terrain.v1'||region.step!==60||region.terrainScale!==1
  ||!Number.isInteger(region.cells)||region.cells<2||region.cells>1000)throw Error('Ongeldig simulatieterrein');
 const heights=unpack(region.terrain,2,1);
 if(heights.length!==(region.cells+1)**2)throw Error('Onvolledig simulatieterrein');
 // Terrain is encoded in whole metres. Profile and axis values use decimetres.
 let road,simulation={...entry,name:cleanName(entry.name)};
 if(spec){
  const extra=extraEntry(spec,index);
  road=joinSimulatedRoads(extra.legs.map(({entry,reverse})=>{const r=roadFromRegion(region,entry.id);return reverse?r.reverse():r;}));
  simulation={...spec,name:cleanName(spec.name),distanceMeters:extra.distanceMeters,ascentMeters:extra.ascentMeters,...(extra.geometryRevision?{geometryRevision:extra.geometryRevision}:{})};

 }else {
  road=roadFromRegion(region,entry.id);if(road.length!==entry.count)throw Error('Onvolledige simulatieroute');
  if(part){
   road=cropRouteParts([road],part.from,part.to,(a,b)=>Math.hypot(b[0]-a[0],b[2]-a[2]))[0];
   const {distanceMeters,ascentMeters}=partProfile(entry,part);
   simulation={...entry,id:part.id,name:partName(entry,part),distanceMeters,ascentMeters,count:road.length};
  }
 }
 const loop=isSimulatedLoopId(id),closed=loop?closeSimulatedLoop(road):null;
 if(closed)road=closed.road;simulation={...simulation,loop};
 const stations=makeSimulatedStations(road,simulation.distanceMeters,{loop});
 const landmarks=(SIMULATED_CLIMB_LANDMARKS[entry.region]??[]).map(([id,name,referenceId])=>{
  const reference=roadFromRegion(region,referenceId);return {id,name,foot:reference[0],top:reference.at(-1)};
 });
 const climbs=buildSimulatedClimbGates({routeId:id,road,stations,landmarks,region:entry.region});
 const direction=id.endsWith('-reverse')||id.endsWith('-return')||id.startsWith('sim-reverse-')?'reverse':'forward';
 const profileClimbs=simulatedProfileClimbs({routeId:id,stations,named:climbs,direction});
 // The France axes use build-simulated-routes.py's Lambert-93 origin and
 // centre shift. Expose the transform for source-anchored visual landmarks.
 const terrainOriginEPSG2154=entry.region==='france'?[938000+region.centerX,6443000-region.centerZ]:null;
 const terrainOriginEPSG28992=entry.region==='coast'?[region.centerX,-region.centerZ]:null;
 const terrainOriginEPSG25832=entry.region==='sellaronda'?[716000+region.centerX,5156000-region.centerZ]:null;
 const real={name:simulation.name,simulation,loop,loopSeam:closed?.seam??null,size:region.cells*region.step,cells:region.cells,road,stations,climbs,profileClimbs,climbLandmarks:landmarks,lowerPordoiRelease:LOWER_PORDOI_RELEASE_ENABLED&&isLowerPordoiCatalogueRoute(id),lowerPordoiRevision:LOWER_PORDOI_RELEASE_ENABLED&&isLowerPordoiCatalogueRoute(id)?LOWER_PORDOI_GEOMETRY_REVISION:null,gardenaOwnerRelease:GARDENA_OWNER_RELEASE_ENABLED&&isGardenaCatalogueRoute(id),terrainOriginEPSG2154,terrainOriginEPSG28992,terrainOriginEPSG25832,h:heights,

  osm:emptyOSM(),credit:'Virtuele route · Copernicus DEM · kaartbronnen in routebibliotheek'};
 real.wood=()=>false;
 return real;
}
// Derived from the exact ride loader by tools/build-simulated-route-climbs.mjs.
// A missing/stale catalogue must never block the routes themselves. Reject
// invalid entries rather than displaying timing gates we cannot substantiate.
function catalogueClimbs(catalogue,id,distanceMeters){
 if(catalogue?.schema!=='vride.simulated-climb-catalogue.v1')return [];
 const row=catalogue.routes?.[id];if(row?.distanceMeters!==distanceMeters||!Array.isArray(row.climbs))return [];
 let last=0;
 for(const c of row.climbs){
  const named=c?.categoryStatus==='virtual'&&c.sourceKind==='terrain-derived-virtual'&&['HC',1,2,3,4].includes(c.category)&&typeof c.profileKey==='string'&&c.profileKey.startsWith('simulated-climb-v1:'+id+':');
  const profile=c?.categoryStatus==='profile'&&c.sourceKind==='terrain-profile'&&c.category===null&&c.lengthMeters>=80&&c.ascentMeters>=6&&typeof c.profileKey==='string'&&c.profileKey.startsWith('simulated-profile-v1:'+id+':');
  if(!c||typeof c.id!=='string'||!c.id.startsWith(id+':')||typeof c.name!=='string'||!c.name||
   !['forward','reverse'].includes(c.direction)||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<last||c.end<=c.start||c.end>=distanceMeters||
   !Number.isFinite(c.lengthMeters)||Math.abs(c.lengthMeters-(c.end-c.start))>.001||!Number.isFinite(c.ascentMeters)||
   !(named&&c.ascentMeters>=120||profile))return [];
  last=c.end;
 }
 return row.climbs;
}
function mergeCatalogueProfiles(named,all){
 const profiles=all.filter(c=>c.sourceKind==='terrain-profile'&&!named.some(n=>c.start<n.end&&c.end>n.start));
 return [...named,...profiles].sort((a,b)=>a.start-b.start);
}
export async function loadSimulatedRouteRows(sourceRows,{fetcher=globalThis.fetch,lowerPordoiProfile=LOWER_PORDOI_RELEASE_ENABLED,gardenaProfile=GARDENA_OWNER_RELEASE_ENABLED}={}){
 const index=validateSimulatedIndex(await json('index.json',fetcher));
 const [climbCatalogue,d1091Metadata]=await Promise.all([json('climbs.json?v=2',fetcher).catch(()=>null),loadD1091Metadata(fetcher).catch(()=>null)]);
 const sources=new Map(sourceRows.map(r=>[r.id,r]));
 if(index.routes.some(r=>sources.get(r.sourceId)?.betaPackage!==r.region))throw Error('Bronkaart voor simulatie ontbreekt');
 const rows=[],allParts=simulatedClimbParts(index);
 for(const regionId of REGIONS){
  for(const entry of index.routes.filter(r=>r.region===regionId)){
   const source=sources.get(entry.sourceId),profile=unpack(entry.displayProfile,2);
   if(profile.length<2||profile.length>900)throw Error('Onvolledig hoogteprofiel');
   const type=source.direction==='up'?'climb':source.direction==='down'?'descent':source.betaKind==='segment'?'segment':source.betaKind==='combination'?'collection':'standalone';
   const name=cleanName(source.name).replace(/\s+-\s+/g,' · ')+(source.direction==='down'?' · afdaling':'');
   const parts=allParts.filter(p=>p.parentId===entry.id);
   rows.push({...entry,name,region:source.region,terrain:source.terrain,
    originKey:'simulated-route',availability:'simulated',startable:true,type,direction:source.direction,catalogueKind:type==='climb'?'climb':type==='descent'?'descent':type==='collection'?'combination':type==='segment'?'point-to-point':'full',surface:'road',
    source:'Gesimuleerde rijroute',description:'Berijdbare simulatie op de bronkaart. Het wegdek, hoogteprofiel en de aankleding zijn virtueel aangevuld. Controleer echte wegen en bruggen afzonderlijk.',
    mapParts:virtualMapParts(source,entry),betaPackage:source.betaPackage,betaSources:source.betaSources,betaSourceOffer:source.betaSourceOffer,
    profile:inclineSeries(entry.distanceMeters,d=>sampleProfile(profile,d,entry.distanceMeters)),climbs:catalogueClimbs(climbCatalogue,entry.id,entry.distanceMeters),
    rideOptions:{canSetRoundGoal:isSimulatedLoopId(entry.id),connectionIds:[]}});
   const parent=rows.at(-1);
   for(const part of parts){
    const stats=partProfile(entry,part);
    rows.push({...parent,...stats,id:part.id,name:partName(entry,part),type:part.name?'climb':type,catalogueKind:part.name?'climb':(type==='descent'?'descent':'climb'),direction:part.name?'up':source.direction,
     mapParts:cropRouteParts(parent.mapParts,part.from,part.to,(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])),
     climbs:catalogueClimbs(climbCatalogue,part.id,stats.distanceMeters),parentRouteId:entry.id,rideOptions:{canSetRoundGoal:false,connectionIds:[]}});

   }
  }
 }
 for(const spec of SIMULATED_EXTRA_ROUTES){
  const extra=extraEntry(spec,index),sourceRows=extra.legs.map(({entry})=>sources.get(entry.sourceId));
  const mapParts=sourceRows.flatMap((source,i)=>{const leg=extra.legs[i],parts=virtualMapParts(source,leg.entry);return leg.reverse?[...parts].reverse().map(p=>[...p].reverse()):parts;});
  const type=spec.legs.length>1?'collection':'standalone';
  rows.push({id:spec.id,name:cleanName(spec.name),region:sourceRows[0].region,terrain:sourceRows[0].terrain,
   originKey:'simulated-route',availability:'simulated',startable:true,type,
   catalogueKind:type==='collection'?'combination':'full',surface:'road',source:'Gesimuleerde rijroute',description:spec.description,
   distanceMeters:extra.distanceMeters,ascentMeters:extra.ascentMeters,...(extra.geometryRevision?{geometryRevision:extra.geometryRevision}:{}),mapParts,sourceId:sourceRows[0].id,
   sourceIds:sourceRows.map(r=>r.id),betaPackage:spec.region,betaSources:sourceRows[0].betaSources,betaSourceOffer:sourceRows[0].betaSourceOffer,
   profile:inclineSeries(extra.distanceMeters,extra.sample),climbs:catalogueClimbs(climbCatalogue,spec.id,extra.distanceMeters),rideOptions:{canSetRoundGoal:false,connectionIds:[]}});
 }
 const finalRows=lowerPordoiProfile?rows.map(applyLowerPordoiCatalogueRow):rows;
 if(lowerPordoiProfile&&finalRows.filter(r=>r.lowerPordoiModel).length!==21)throw Error('Lower Pordoi route catalogue incomplete');
 const gardenaRows=gardenaProfile?finalRows.map(applyGardenaCatalogueRow):finalRows;
 if(gardenaProfile&&gardenaRows.filter(r=>r.gardenaModel).length!==21)throw Error('Gardena source catalogue incomplete');
 const calculated=gardenaRows.map(row=>({...row,maxGrade:Math.max(0,...row.profile.map(p=>p.grade).filter(Number.isFinite))}));
 if(d1091Metadata){try{
  // The D1091 source packet verifies named gates. Profile rises are additional
  // gates and retain their own fingerprints after that verification.
  const namedRows=calculated.map(row=>({...row,climbs:row.climbs.filter(c=>c.sourceKind!=='terrain-profile')}));
  return withD1091Metadata(namedRows,d1091Metadata).map((row,i)=>({...row,climbs:mergeCatalogueProfiles(row.climbs,calculated[i].climbs)}));
 }catch(error){console.warn('Updated D1091 catalogue unavailable; retaining original route profiles.',error?.message??error);}}return calculated;
}

// Sparse source model overlay: original chart samples outside the adjusted
// corridor remain byte-for-byte identical. Corrected elevations and grades
// inside use exact modeled runtime values, not the old decimated display data.
export function applyLowerPordoiCatalogueRow(row){
 if(!isLowerPordoiCatalogueRoute(row.id))return row;const m=LOWER_PORDOI_CATALOGUE.routes[row.id];
 if(LOWER_PORDOI_CATALOGUE.schema!=='vride.lower-pordoi-catalogue.v1'||row.distanceMeters!==m.distanceMeters||Math.abs(row.ascentMeters-m.ascentBefore)>1e-6||row.profile.length!==m.profileCount)throw Error('Lower Pordoi source catalogue mismatch '+row.id);
 const profile=row.profile.slice();let prev=-1;for(const [i,de,dg,e,g] of m.profileDelta){if(!Number.isInteger(i)||i<=prev||i>=profile.length||![de,dg,e,g].every(Number.isFinite)||Math.abs(de)>11||Math.abs(dg)>11)throw Error('Lower Pordoi source profile mismatch '+row.id);prev=i;profile[i]={...profile[i],...(Math.abs(de)>1e-8?{elevation:e}:{}),...(Math.abs(dg)>1e-8?{grade:g}:{})};}
 const climbs=catalogueClimbs({schema:'vride.simulated-climb-catalogue.v1',routes:{[row.id]:{distanceMeters:m.distanceMeters,climbs:m.climbs}}},row.id,row.distanceMeters);
 if(climbs.length!==m.climbs.length)throw Error('Lower Pordoi source climb catalogue mismatch '+row.id);
 return {...row,profile,ascentMeters:m.ascentMeters,climbs:mergeCatalogueProfiles(climbs,row.climbs),lowerPordoiModel:true,sourceModelRevision:LOWER_PORDOI_GEOMETRY_REVISION,geometryRevision:LOWER_PORDOI_GEOMETRY_REVISION};
}

// Atomic QA-gated catalogue overlay; current source gate is disabled. Preserve
// existing Lower Pordoi corrections and untouched route sample identities.
export function applyGardenaCatalogueRow(row){
 if(!isGardenaCatalogueRoute(row.id))return row;const m=GARDENA_CATALOGUE.routes[row.id];
 if(GARDENA_CATALOGUE.schema!=='vride.gardena-catalogue.v1'||row.distanceMeters!==m.distanceMeters||Math.abs(row.ascentMeters-m.ascentBefore)>1e-6||row.profile.length!==m.profileCount)throw Error('Gardena source catalogue mismatch '+row.id);
 const profile=row.profile.slice();let prev=-1;for(const [i,e,g] of m.profileDelta){if(!Number.isInteger(i)||i<=prev||i>=profile.length||![e,g].every(Number.isFinite))throw Error('Gardena source profile mismatch '+row.id);prev=i;profile[i]={...profile[i],elevation:e,grade:g};}
 const climbs=catalogueClimbs({schema:'vride.simulated-climb-catalogue.v1',routes:{[row.id]:{distanceMeters:m.distanceMeters,climbs:m.climbs}}},row.id,row.distanceMeters);
 if(climbs.length!==m.climbs.length)throw Error('Gardena source climb catalogue mismatch '+row.id);
 return {...row,profile,ascentMeters:m.ascentMeters,climbs:mergeCatalogueProfiles(climbs,row.climbs),gardenaModel:true,sourceModelRevision:GARDENA_OWNER_REVISION,geometryRevision:row.geometryRevision?row.geometryRevision+'+'+GARDENA_OWNER_REVISION:GARDENA_OWNER_REVISION};
}
