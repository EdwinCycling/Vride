import {LEGACY_EXPLORER_RULES,connectedLegacyTiles} from './analytics-explorer.mjs';
import {localDateKey,nextDay} from './analytics-summary.mjs';
import {decodeStravaPolyline} from './strava-map-geometry.mjs';
import {legacyTile} from './explore-owner-geometry.mjs';

const tilePattern=/^T:(0|-?[1-9]\d{0,3}):(0|-?[1-9]\d{0,3})$/;
function validTile(id){const m=typeof id==='string'&&tilePattern.exec(id);return !!m&&+m[1]>=-1702&&+m[1]<=1701&&+m[2]>=-3600&&+m[2]<3600;}

/** Merge the owner-authorized, session-only Strava map feed with original GPS.
 * Only returned polyline vertices count. Original indexed routes take priority. */
export function mergeStravaIndianaHistory(base,feed,summaries,{untilDay,timezone='Europe/Amsterdam',cache=new Map()}={}){
 nextDay(untilDay,0);
 const byId=new Map(summaries.filter(r=>r.type==='outdoor'&&['strava-api','strava-export'].includes(r.source)).map(r=>[r.id,r]));
 const rides=base.rides.slice(),seen=new Set(rides.map(r=>r.id));let stravaIndexed=0;
 for(const item of feed){
  const row=byId.get(item?.id),time=Date.parse(item?.startedAt),expected=Date.parse(row?.startedAt);
  if(!row||seen.has(row.id)||!Number.isFinite(time)||!Number.isFinite(expected)||Math.abs(time-expected)>120000||typeof item.polyline!=='string')continue;
  const day=localDateKey(row.startedAt,timezone);if(!day||day>=untilDay)continue;
  let entry=cache.get(row.id);
  if(!entry||entry.line!==item.polyline){
   const points=decodeStravaPolyline(item.polyline);let tileIds=[];
   try{tileIds=[...new Set(points.map(([lat,lon])=>legacyTile(lat,lon)))];}catch{continue;}
   entry={line:item.polyline,tileIds};if(cache.size>=20000&&!cache.has(row.id))cache.delete(cache.keys().next().value);cache.set(row.id,entry);
  }
  if(!entry.tileIds.length)continue;
  rides.push({id:row.id,startEpochMs:expected,day,tileIds:entry.tileIds,source:'strava-summary-polyline',groupSize:item.groupSize});
  seen.add(row.id);stravaIndexed++;
 }
 return {...base,rides,coverage:{...base.coverage,indexed:rides.length,stravaIndexed}};
}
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
export function analyzeIndiana(rides,{start,end,selectedIds=null,metadata=new Map(),overrides=new Map(),defaultGroup=null,variant='script',countryForTile=null}={}){
 if(!Array.isArray(rides)||!start||!end||start>=end||!['script','sheet'].includes(variant))throw RangeError('Invalid Indiana selection');
 const ids=new Set(),sorted=rides.slice().sort((a,b)=>a.startEpochMs-b.startEpochMs||a.id.localeCompare(b.id));
 for(const r of sorted){if(ids.has(r.id)||!Number.isSafeInteger(r.startEpochMs)||!Array.isArray(r.tileIds)||r.tileIds.some(id=>!validTile(id)))throw Error('Invalid Indiana ride');ids.add(r.id);}
 const allVisits=new Map(),periodVisits=new Map(),newTiles=new Set(),results=[];
 const countryTenths=countryForTile?new Map():null;let unassignedTenths=0;
 let knownTenths=0,scored=0;
 for(let i=0;i<sorted.length;){
  let j=i+1;while(j<sorted.length&&sorted[j].startEpochMs===sorted[i].startEpochMs)j++;
  const group=sorted.slice(i,j).map(r=>({...r,tiles:new Set(r.tileIds)})),shared=new Map();
  for(const r of group)for(const id of r.tiles)shared.set(id,(shared.get(id)??0)+1);
  for(const r of group){
   const selected=r.day>=start&&r.day<end&&(!selectedIds||selectedIds.has(r.id));
   const meta=metadata.get(r.id),group=meta?.groupSize??r.groupSize,recorded=Number.isSafeInteger(group)&&group>0?group:null;
   const groupSize=overrides.has(r.id)?overrides.get(r.id):recorded??defaultGroup;
   let tenths=0,fresh=0,ambiguous=false,freshAmbiguous=false;
   for(const id of r.tiles){const prior=allVisits.get(id)??0;if(!prior)fresh++;if(shared.get(id)>1){ambiguous=true;if(!prior)freshAmbiguous=true;}if(groupSize!=null)tenths+=indianaPointsTenths(prior,groupSize,variant);
    if(selected){periodVisits.set(id,(periodVisits.get(id)??0)+1);if(!prior)newTiles.add(id);}
   }
   if(selected){const points=groupSize==null||ambiguous?null:tenths/10;if(points!==null){knownTenths+=tenths;scored++;
     if(countryTenths)for(const id of r.tiles){
      const score=indianaPointsTenths(allVisits.get(id)??0,groupSize,variant),code=countryForTile(id);
      if(code)countryTenths.set(code,(countryTenths.get(code)??0)+score);else unassignedTenths+=score;
     }
    }
    results.push({id:r.id,day:r.day,startEpochMs:r.startEpochMs,name:meta?.routeName??'',groupSize:groupSize??null,recordedGroup:recorded,
     tileCount:r.tiles.size,newTiles:freshAmbiguous?null:fresh,points,ambiguous});}
  }
  for(const [id,count] of shared)allVisits.set(id,(allVisits.get(id)??0)+count);
  i=j;
 }
 const snake=connectedLegacyTiles([...periodVisits.keys()],{wrapLongitude:true});
 return {rides:results,visits:periodVisits,newTiles,snake:new Set(snake.largestTileIds),components:snake.componentCount,
  uniqueTiles:periodVisits.size,scored,unscored:results.length-scored,knownPoints:scored?knownTenths/10:null,
  totalPoints:scored&&scored===results.length?knownTenths/10:null,
  countryPoints:countryTenths?new Map([...countryTenths].map(([code,score])=>[code,score/10])):null,
  unassignedCountryPoints:countryTenths?unassignedTenths/10:null};
}

/** Calendar summaries use the same scored rides and first-ever tiles as the
 * main analysis. A tile is counted once per year, and only once as new. */
export function summarizeIndiana(data,historyRides){
 const history=new Map(historyRides.map(r=>[r.id,r])),years=new Map(),months=new Map();
 const weekdays=Array.from({length:7},(_,i)=>({key:i,rides:0,scored:0,knownTenths:0}));
 const assignedNew=new Set();
 const bucket=(map,key)=>{
  if(!map.has(key))map.set(key,{key,rides:0,scored:0,knownTenths:0,newTiles:0,best:null,bestTies:0,tiles:new Set()});
  return map.get(key);
 };
 function add(b,r){
  b.rides++;
  if(r.points==null)return;
  b.scored++;b.knownTenths+=Math.round(r.points*10);
  if('best' in b){
   if(!b.best||r.points>b.best.points){b.best=r;b.bestTies=1;}
   else if(r.points===b.best.points)b.bestTies++;
  }
 }
 for(const r of data.rides){
  const original=history.get(r.id);if(!original)throw Error('Missing Indiana ride');
  const year=bucket(years,r.day.slice(0,4)),month=bucket(months,r.day.slice(0,7));
  add(year,r);add(month,r);
  const day=(new Date(r.day+'T12:00:00Z').getUTCDay()+6)%7;add(weekdays[day],r);
  for(const id of new Set(original.tileIds)){
   year.tiles.add(id);
   if(data.newTiles.has(id)&&!assignedNew.has(id)){assignedNew.add(id);year.newTiles++;month.newTiles++;}
  }
 }
 const orderedYears=[...years.values()].sort((a,b)=>a.key.localeCompare(b.key)),cumulative=new Set();
 for(const year of orderedYears){for(const id of year.tiles)cumulative.add(id);year.uniqueTiles=year.tiles.size;year.cumulativeTiles=cumulative.size;delete year.tiles;}
 const orderedMonths=[...months.values()].sort((a,b)=>a.key.localeCompare(b.key));
 for(const month of orderedMonths)delete month.tiles;
 const rankedMonths=orderedMonths.filter(m=>m.scored>0).slice().sort((a,b)=>b.knownTenths-a.knownTenths||a.key.localeCompare(b.key));
 const mostAdventurous=rankedMonths.length?rankedMonths.filter(m=>m.knownTenths===rankedMonths[0].knownTenths):[];
 return {years:orderedYears.reverse(),months:orderedMonths.reverse(),weekdays,mostAdventurous};
}
