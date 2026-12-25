import {inclineSeries} from './route-library-data.mjs';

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
export async function loadSimulatedRoute(id,{fetcher=globalThis.fetch}={}){
 if(!ID.test(id))throw Error('Onbekende simulatieroute');
 const index=validateSimulatedIndex(await json('index.json',fetcher)), entry=index.routes.find(r=>r.id===id);
 if(!entry)throw Error('Onbekende simulatieroute');
 const region=await json(entry.region+'.json',fetcher);
 if(region.schema!=='vride.simulated-terrain.v1'||region.step!==60||region.terrainScale!==1
  ||!Number.isInteger(region.cells)||region.cells<2||region.cells>1000)throw Error('Ongeldig simulatieterrein');
 const heights=unpack(region.terrain,2,1);
 if(heights.length!==(region.cells+1)**2)throw Error('Onvolledig simulatieterrein');
 // Terrain is encoded in whole metres. Profile and axis values use decimetres.
 const profile=unpack(region.profiles?.[id],2),axis=unpack(region.axes?.[id],4);
 if(profile.length!==entry.count||axis.length!==entry.count*2)throw Error('Onvolledige simulatieroute');
 const road=Array.from(profile,(y,i)=>[axis[i*2],y,axis[i*2+1]]);
 const real={name:entry.name,simulation:entry,size:region.cells*region.step,cells:region.cells,road,h:heights,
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
   rows.push({...entry,name:source.name+' · virtueel',region:source.region,terrain:source.terrain,
    originKey:'simulated-route',availability:'simulated',startable:true,type:'standalone',surface:'road',
    source:'Gesimuleerde rijroute',description:'Berijdbare simulatie op de bronkaart. Het wegdek, hoogteprofiel en de aankleding zijn virtueel aangevuld. Controleer echte wegen en bruggen afzonderlijk.',
    mapParts:source.mapParts,betaPackage:source.betaPackage,betaSources:source.betaSources,betaSourceOffer:source.betaSourceOffer,
    profile:inclineSeries(entry.distanceMeters,d=>sampleProfile(profile,d,entry.distanceMeters)),climbs:[],
    rideOptions:{canSetRoundGoal:false,connectionIds:[]}});
  }
 }
 return rows;
}
