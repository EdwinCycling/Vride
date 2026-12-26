import {inclineSeries} from './route-library-data.mjs';
import {SIMULATED_EXTRA_ROUTES,simulatedExtraRoute,SIMULATED_CLIMB_PARTS,simulatedClimbPart} from './simulated-route-catalogue.mjs';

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
const partName=(entry,part)=>cleanName(entry.name)+' · '+(part.index+1)+'e stuk';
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
function extraEntry(spec,index){
 const byId=new Map(index.routes.map(r=>[r.id,r]));
 const legs=spec.legs.map(token=>({entry:byId.get(token.replace(/^-/,'') ),reverse:token.startsWith('-')}));
 if(legs.some(l=>!l.entry||l.entry.region!==spec.region))throw Error('Onbekend combinatiedeel');
 const profiles=legs.map(({entry,reverse})=>{const p=unpack(entry.displayProfile,2);return reverse?p.reverse():p;});
 const distanceMeters=legs.reduce((s,l)=>s+l.entry.distanceMeters,0);
 const ascentMeters=legs.reduce((s,{entry,reverse},i)=>s+(reverse?Math.max(0,entry.ascentMeters+profiles[i][0]-profiles[i].at(-1)):entry.ascentMeters),0);
 const sample=d=>{let offset=0;for(let i=0;i<legs.length;i++){
  const length=legs[i].entry.distanceMeters;if(d<=offset+length||i===legs.length-1)return sampleProfile(profiles[i],d-offset,length);offset+=length;
 }};
 return {legs,profiles,distanceMeters,ascentMeters,sample};
}
export async function loadSimulatedRoute(id,{fetcher=globalThis.fetch}={}){
 if(!ID.test(id))throw Error('Onbekende simulatieroute');
 const index=validateSimulatedIndex(await json('index.json',fetcher)), spec=simulatedExtraRoute(id),part=simulatedClimbPart(id);
 const entry=spec??index.routes.find(r=>r.id===(part?.parentId??id));
 if(!entry)throw Error('Onbekende simulatieroute');
 const region=await json(entry.region+'.json',fetcher);
 if(region.schema!=='vride.simulated-terrain.v1'||region.step!==60||region.terrainScale!==1
  ||!Number.isInteger(region.cells)||region.cells<2||region.cells>1000)throw Error('Ongeldig simulatieterrein');
 const heights=unpack(region.terrain,2,1);
 if(heights.length!==(region.cells+1)**2)throw Error('Onvolledig simulatieterrein');
 // Terrain is encoded in whole metres. Profile and axis values use decimetres.
 let road,simulation={...entry,name:cleanName(entry.name)};
 if(spec){
  const extra=extraEntry(spec,index);
  road=joinSimulatedRoads(extra.legs.map(({entry,reverse})=>{const r=roadFromRegion(region,entry.id);return reverse?r.reverse():r;}));
  simulation={...spec,name:cleanName(spec.name),distanceMeters:extra.distanceMeters,ascentMeters:extra.ascentMeters};
 }else {
  road=roadFromRegion(region,entry.id);if(road.length!==entry.count)throw Error('Onvolledige simulatieroute');
  if(part){
   road=cropRouteParts([road],part.from,part.to,(a,b)=>Math.hypot(b[0]-a[0],b[2]-a[2]))[0];
   const {distanceMeters,ascentMeters}=partProfile(entry,part);
   simulation={...entry,id:part.id,name:partName(entry,part),distanceMeters,ascentMeters,count:road.length};
  }
 }
 const real={name:simulation.name,simulation,size:region.cells*region.step,cells:region.cells,road,h:heights,
  osm:emptyOSM(),credit:'Virtuele route · Copernicus DEM · kaartbronnen in routebibliotheek'};
 real.wood=()=>false;
 return real;
}
export async function loadSimulatedRouteRows(sourceRows,{fetcher=globalThis.fetch}={}){
 const index=validateSimulatedIndex(await json('index.json',fetcher));
 const sources=new Map(sourceRows.map(r=>[r.id,r]));
 if(index.routes.some(r=>sources.get(r.sourceId)?.betaPackage!==r.region))throw Error('Bronkaart voor simulatie ontbreekt');
 const rows=[];
 for(const regionId of REGIONS){
  for(const entry of index.routes.filter(r=>r.region===regionId)){
   const source=sources.get(entry.sourceId),profile=unpack(entry.displayProfile,2);
   if(profile.length<2||profile.length>900)throw Error('Onvolledig hoogteprofiel');
   const type=source.direction==='up'?'climb':source.direction==='down'?'descent':source.betaKind==='segment'?'segment':source.betaKind==='combination'?'collection':'standalone';
   const name=cleanName(source.name).replace(/\s+-\s+/g,' · ')+(source.direction==='down'?' · afdaling':'');
   const parts=SIMULATED_CLIMB_PARTS.filter(p=>p.parentId===entry.id);
   const climbs=parts.map(p=>({name:(p.index+1)+'e stuk',start:entry.distanceMeters*p.from,end:entry.distanceMeters*p.to}));
   rows.push({...entry,name,region:source.region,terrain:source.terrain,
    originKey:'simulated-route',availability:'simulated',startable:true,type,direction:source.direction,catalogueKind:type==='climb'?'climb':type==='descent'?'descent':type==='collection'?'combination':type==='segment'?'point-to-point':'full',surface:'road',
    source:'Virtuele route',description:'',
    mapParts:source.mapParts,betaPackage:source.betaPackage,betaSources:source.betaSources,betaSourceOffer:source.betaSourceOffer,
    profile:inclineSeries(entry.distanceMeters,d=>sampleProfile(profile,d,entry.distanceMeters)),climbs,
    rideOptions:{canSetRoundGoal:false,connectionIds:[]}});
   for(const part of parts){
    const stats=partProfile(entry,part);
    rows.push({...rows.at(-1),...stats,id:part.id,name:name+' · '+(part.index+1)+'e stuk',
     mapParts:cropRouteParts(source.mapParts,part.from,part.to,(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])),
     climbs:[],parentRouteId:entry.id});
   }
  }
 }
 for(const spec of SIMULATED_EXTRA_ROUTES){
  const extra=extraEntry(spec,index),sourceRows=extra.legs.map(({entry})=>sources.get(entry.sourceId));
  const mapParts=sourceRows.flatMap((source,i)=>extra.legs[i].reverse?[...source.mapParts].reverse().map(p=>[...p].reverse()):source.mapParts);
  const type=spec.legs.length>1?'collection':'standalone';
  rows.push({id:spec.id,name:cleanName(spec.name),region:sourceRows[0].region,terrain:sourceRows[0].terrain,
   originKey:'simulated-route',availability:'simulated',startable:true,type,
   catalogueKind:type==='collection'?'combination':'full',surface:'road',source:'Gesimuleerde rijroute',description:spec.description,
   distanceMeters:extra.distanceMeters,ascentMeters:extra.ascentMeters,mapParts,sourceId:sourceRows[0].id,
   sourceIds:sourceRows.map(r=>r.id),betaPackage:spec.region,betaSources:sourceRows[0].betaSources,betaSourceOffer:sourceRows[0].betaSourceOffer,
   profile:inclineSeries(extra.distanceMeters,extra.sample),climbs:[],rideOptions:{canSetRoundGoal:false,connectionIds:[]}});
 }
 return rows.map(row=>({...row,maxGrade:Math.max(0,...row.profile.map(p=>p.grade).filter(Number.isFinite))}));
}
