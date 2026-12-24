import {LEGACY_EXPLORER_RULES,connectedLegacyTiles} from './analytics-explorer.mjs';
import {localDateKey,nextDay} from './analytics-summary.mjs';

const tilePattern=/^T:(0|-?[1-9]\d{0,3}):(0|-?[1-9]\d{0,3})$/;
function validTile(id){const m=typeof id==='string'&&tilePattern.exec(id);return !!m&&+m[1]>=-1702&&+m[1]<=1701&&+m[2]>=-3600&&+m[2]<3600;}
/** Bound the number of Leaflet rectangles while preserving the full analysis. */
export function indianaMapCells(visits,newTiles,limit=12000){
 if(!(visits instanceof Map)||!(newTiles instanceof Set)||!Number.isSafeInteger(limit)||limit<1||limit>12000)throw RangeError('Invalid map selection');
 const limitLat=85.05112878;
 const cells=[...visits].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,limit).map(([id,count])=>{
  if(!validTile(id)||!Number.isSafeInteger(count)||count<1)throw Error('Invalid map cell');
  const [,r,c]=id.split(':').map(Number);
  return {id,count,bounds:[[Math.max(-limitLat,r/20),c/20],[Math.min(limitLat,(r+1)/20),(c+1)/20]]};
 });
 return {cells,newCells:cells.filter(c=>newTiles.has(c.id)),heatCells:cells,total:visits.size};
}
export function indianaPointsTenths(previous,groupSize,variant='script'){
 if(!Number.isSafeInteger(previous)||previous<0||!['script','sheet'].includes(variant))throw RangeError('Invalid tile score');
 if(groupSize==null)return null;
 if(!Number.isSafeInteger(groupSize)||groupSize<1)throw RangeError('Invalid group size');
 const i=Math.min(previous,7),rule=LEGACY_EXPLORER_RULES[i];
 if(variant==='sheet'&&groupSize===1&&previous>=7&&previous<=8)return 10;
 return Math.round(10*(groupSize===1?rule.soloPoints:rule.groupPoints));
}

/** Read only owner-verified, source-matched derived indices. No GPS is uploaded.
 * A missing index is counted as missing; it never becomes a synthetic route. */
export async function loadIndianaHistory({service,years,owner,getOwner,untilDay,timezone='Europe/Amsterdam',onProgress=()=>{},alive=()=>true}={}){
 if(!owner||typeof getOwner!=='function'||typeof service?.listPage!=='function'||typeof service?.readDerivedIndex!=='function'||
   !Array.isArray(years)||!years.length||years.length>30||new Set(years).size!==years.length||years.some(y=>!Number.isInteger(y)||y<1900||y>9999))throw Error('Owner GPS archive unavailable');
 nextDay(untilDay,0);
 const guard=()=>{if(getOwner()!==owner||!alive())throw Error('Owner or view changed');};
 const rides=[],seenRides=new Set(),coverage={gpsRides:0,indexed:0,missing:0,unavailable:0};let totalTiles=0;
 for(const year of [...years].sort((a,b)=>a-b)){
  let cursor=null;const seenCursors=new Set();
  do{
   guard();const page=await service.listPage(year,{pageSize:100,cursor});guard();
   for(const row of page.rides){
    guard();if(!row?.id||seenRides.has(row.id))throw Error('Duplicate or invalid GPS ride');seenRides.add(row.id);
    const instant=new Date(row.startEpochMs);if(!Number.isFinite(+instant)){coverage.unavailable++;continue;}
    const day=localDateKey(instant.toISOString(),timezone);
    if(!day||day>=untilDay)continue;
    coverage.gpsRides++;
    if(!row.ready){coverage.missing++;continue;}
    try{
     const index=await service.readDerivedIndex(row.id);guard();
     if(!index||index.id!==row.id||index.ownerId!==owner||index.source!=='owner-original-gps-derived-v1'||index.sourceGpsHash!==row.sourceGpsHash||!Array.isArray(index.entries)){coverage.unavailable++;continue;}
     const tileIds=index.entries.filter(e=>e[0]==='l').map(e=>e[1]);
     if(!tileIds.length||tileIds.some(id=>!validTile(id))){coverage.unavailable++;continue;}
     totalTiles+=tileIds.length;if(totalTiles>5000000||rides.length>=20000)throw RangeError('Indiana history capacity exceeded');
     rides.push({id:row.id,startEpochMs:row.startEpochMs,day,tileIds});coverage.indexed++;
    }catch(error){guard();if(error instanceof RangeError)throw error;coverage.unavailable++;}
    onProgress({...coverage});
   }
   cursor=page.cursor;if(cursor){const key=JSON.stringify(cursor);if(seenCursors.has(key))throw Error('Repeated archive cursor');seenCursors.add(key);}
  }while(cursor);
 }
 guard();return {rides,coverage,untilDay};
}

/** Scores follow chronological visits across all supplied history. Equal-time
 * rides sharing a tile have an ambiguous order and receive no point score. */
export function analyzeIndiana(rides,{start,end,selectedIds=null,metadata=new Map(),overrides=new Map(),defaultGroup=null,variant='script'}={}){
 if(!Array.isArray(rides)||!start||!end||start>=end||!['script','sheet'].includes(variant))throw RangeError('Invalid Indiana selection');
 const ids=new Set(),sorted=rides.slice().sort((a,b)=>a.startEpochMs-b.startEpochMs||a.id.localeCompare(b.id));
 for(const r of sorted){if(ids.has(r.id)||!Number.isSafeInteger(r.startEpochMs)||!Array.isArray(r.tileIds)||r.tileIds.some(id=>!validTile(id)))throw Error('Invalid Indiana ride');ids.add(r.id);}
 const allVisits=new Map(),periodVisits=new Map(),newTiles=new Set(),results=[];
 let knownTenths=0,scored=0;
 for(let i=0;i<sorted.length;){
  let j=i+1;while(j<sorted.length&&sorted[j].startEpochMs===sorted[i].startEpochMs)j++;
  const group=sorted.slice(i,j).map(r=>({...r,tiles:new Set(r.tileIds)})),shared=new Map();
  for(const r of group)for(const id of r.tiles)shared.set(id,(shared.get(id)??0)+1);
  for(const r of group){
   const selected=r.day>=start&&r.day<end&&(!selectedIds||selectedIds.has(r.id));
   const meta=metadata.get(r.id),recorded=Number.isSafeInteger(meta?.groupSize)&&meta.groupSize>0?meta.groupSize:null;
   const groupSize=overrides.has(r.id)?overrides.get(r.id):recorded??defaultGroup;
   let tenths=0,fresh=0,ambiguous=false,freshAmbiguous=false;
   for(const id of r.tiles){const prior=allVisits.get(id)??0;if(!prior)fresh++;if(shared.get(id)>1){ambiguous=true;if(!prior)freshAmbiguous=true;}if(groupSize!=null)tenths+=indianaPointsTenths(prior,groupSize,variant);
    if(selected){periodVisits.set(id,(periodVisits.get(id)??0)+1);if(!prior)newTiles.add(id);}
   }
   if(selected){const points=groupSize==null||ambiguous?null:tenths/10;if(points!==null){knownTenths+=tenths;scored++;}
    results.push({id:r.id,day:r.day,startEpochMs:r.startEpochMs,name:meta?.routeName??'',groupSize:groupSize??null,recordedGroup:recorded,
     tileCount:r.tiles.size,newTiles:freshAmbiguous?null:fresh,points,ambiguous});}
  }
  for(const [id,count] of shared)allVisits.set(id,(allVisits.get(id)??0)+count);
  i=j;
 }
 const snake=connectedLegacyTiles([...periodVisits.keys()],{wrapLongitude:true});
 return {rides:results,visits:periodVisits,newTiles,snake:new Set(snake.largestTileIds),components:snake.componentCount,
  uniqueTiles:periodVisits.size,scored,unscored:results.length-scored,knownPoints:scored?knownTenths/10:null,
  totalPoints:scored&&scored===results.length?knownTenths/10:null};
}
