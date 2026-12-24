import test from 'node:test';
import assert from 'node:assert/strict';
import {planApiRide} from '../netlify/functions/strava/sync.mjs';
import {buildSummaryIndex} from '../assets/analytics-summary.mjs';

const activity={id:'123',athlete:{id:'42'},sport_type:'Ride',start_date:'2025-05-01T10:00:00Z',distance:25000,moving_time:3600,elapsed_time:3700,name:'Test ride'};

test('a Strava-provided suffer score survives sync and appears in record rankings',()=>{
 const summary=JSON.parse(planApiRide({...activity,suffer_score:153},'42').header.summaryJson);
 const [row]=buildSummaryIndex([summary]).rows;
 assert.equal(row.sufferScore,153);
 const missing=JSON.parse(planApiRide(activity,'42').header.summaryJson);
 assert.equal(buildSummaryIndex([missing]).rows[0].sufferScore,null);
});

test('record sorting works over the entire result set and leaves missing values last',async()=>{
 const {sortRecordRows}=await import('../assets/analysis-table-sort.mjs');
 const rows=[{id:'a',score:4},{id:'b',score:null},{id:'c',score:9},{id:'d',score:4}];
 assert.deepEqual(sortRecordRows(rows,'score','descending').map(r=>r.id),['c','a','d','b']);
 assert.deepEqual(sortRecordRows(rows,'score','ascending').map(r=>r.id),['a','d','c','b']);
 assert.deepEqual(rows.map(r=>r.id),['a','b','c','d']);
});

test('Strava export retains relative effort when a column is provided',async()=>{
 const {planStravaExportImport,toStoredStravaActivity}=await import('../assets/strava-export-import.mjs');
 const plan=planStravaExportImport({sourceKind:'user-supplied-strava-bulk-export',ownDataConfirmed:true,
  sourceTimeZone:'UTC',yearTimeZone:'Europe/Amsterdam',selection:'both',now:new Date('2026-12-24T12:00:00Z'),units:{},
  csv:'Activity ID,Activity Date,Activity Name,Activity Type,Distance (m),Moving Time (s),Relative Effort\n123,2025-05-01T10:00:00Z,Test,Ride,25000,3600,153'});
 assert.equal(plan.imports.length,1);
 assert.equal(buildSummaryIndex([toStoredStravaActivity(plan.imports[0])]).rows[0].sufferScore,153);
});

test('Indiana history merges only matching owner Strava routes and prefers original GPS',async()=>{
 const {mergeStravaIndianaHistory}=await import('../assets/analysis-indiana-model.mjs');
 const base={rides:[{id:'strava-export-1',day:'2025-01-01',startEpochMs:Date.parse('2025-01-01T10:00:00Z'),tileIds:['T:1000:10']}],coverage:{gpsRides:1,indexed:1,missing:0,unavailable:0}};
 const summaries=[1,2,3].map(id=>({id:'strava-export-'+id,source:'strava-api',type:'outdoor',day:'2025-01-01',startedAt:'2025-01-01T10:00:00Z'}));
 const line='_p~iF~ps|U_ulLnnqC_mqNvxq`@';
 const feed=[{id:'strava-export-1',startedAt:summaries[0].startedAt,polyline:line},{id:'strava-export-2',startedAt:summaries[1].startedAt,polyline:line},{id:'strava-export-99',startedAt:summaries[0].startedAt,polyline:line}];
 const result=mergeStravaIndianaHistory(base,feed,summaries,{untilDay:'2026-01-01',timezone:'Europe/Amsterdam'});
 assert.deepEqual(result.rides.map(r=>r.id),['strava-export-1','strava-export-2']);
 assert.deepEqual(result.rides[0].tileIds,['T:1000:10']);
 assert.equal(result.rides[1].tileIds.length,3);
 assert.equal(result.coverage.stravaIndexed,1);
});

test('all ride table columns sort in both directions before pagination',async()=>{
 const {findRideRows,paginateAnalysisRows,RIDE_TABLE_SORTS}=await import('../assets/analysis-workspace-model.mjs');
 const rows=Array.from({length:42},(_,i)=>({id:String(i),startedAt:new Date(Date.UTC(2025,0,i+1)).toISOString(),
  routeName:'Route '+(i+1),type:i%2?'indoor':'outdoor',gearId:i===3?null:'Bike '+(i+1),
  distanceMeters:i,movingSeconds:i+1,ascentMeters:i,averageSpeedKmh:i,averagePower:i,averageHeartRate:i}));
 for(const [key,[first,reverse]] of Object.entries(RIDE_TABLE_SORTS)){
  const a=findRideRows(rows,{sort:first}),b=findRideRows(rows,{sort:reverse});
  assert.notDeepEqual(a.map(r=>r.id),b.map(r=>r.id),key);
  assert.equal(paginateAnalysisRows(a,1,30).rows.length,30);
  if(key==='gearId'){assert.equal(a.at(-1).gearId,null);assert.equal(b.at(-1).gearId,null);}
 }
 assert.equal(findRideRows(rows,{sort:'distance'})[0].id,'41');
 assert.equal(findRideRows(rows,{sort:'route'})[0].routeName,'Route 1');
});

test('summary enrichment reads pages, matches owner records and never overwrites recorded scores',async()=>{
 const {createStravaSummaryEnrichment,mergeStravaSummaryMetrics}=await import('../assets/strava-summary-enrichment.mjs');
 let owner='one';const calls=[];
 const raw=JSON.parse(planApiRide({...activity,suffer_score:153},'42').header.summaryJson);
 const manager=createStravaSummaryEnrichment({getOwner:()=>owner,request:async(page,uid)=>{
  calls.push([page,uid]);return {ok:true,status:200,data:{activities:page===1?[raw]:[],hasMore:page===1}};
 }});
 await manager.start();assert.deepEqual(calls,[[1,'one'],[2,'one']]);
 const row={id:raw.id,source:'strava-export',startedAt:raw.startedAt,distanceMeters:raw.distanceMeters,sufferScore:null};
 assert.equal(manager.merge([row])[0].sufferScore,153);
 assert.equal(manager.merge([{...row,sufferScore:99}])[0].sufferScore,99);
 assert.equal(manager.merge([{...row,distanceMeters:10}])[0].sufferScore,null);
 owner='two';assert.equal(manager.merge([row])[0].sufferScore,null);
 assert.equal(mergeStravaSummaryMetrics([row],new Map())[0],row);
 manager.reset();
});

test('summary enrichment resumes after a rate limit and discards results after account changes',async()=>{
 const {createStravaSummaryEnrichment}=await import('../assets/strava-summary-enrichment.mjs');
 let owner='one',time=1000,timer,requests=0;
 const manager=createStravaSummaryEnrichment({getOwner:()=>owner,now:()=>time,
  setTimer:fn=>(timer=fn,1),clearTimer:()=>{},request:async()=>{
   requests++;return requests===1?{status:429,retryAt:5000}:{ok:true,status:200,data:{activities:[],hasMore:false}};
  }});
 await manager.start();assert.equal(manager.state.phase,'waiting');
 time=5000;timer();await new Promise(r=>setTimeout(r,0));assert.equal(manager.state.phase,'complete');
 owner='two';manager.reset();assert.equal(manager.state.phase,'idle');
});

test('Indiana background builds scores automatically, guards owners and rejects stale tile caches',async()=>{
 const {createIndianaBackground}=await import('../assets/indiana-background.mjs');
 const {buildStravaIndianaBackground}=await import('../assets/indiana-background-model.mjs');
 const line='_p~iF~ps|U_ulLnnqC_mqNvxq`@';let owner='one',listener,revision=1;
 let routes=[{id:'strava-export-1',startedAt:'2025-01-01T10:00:00Z',polyline:line,groupSize:1}];
 const rows=[{id:routes[0].id,source:'strava-api',rideType:'outdoor',startedAt:routes[0].startedAt}];
 const snapshot=()=>({enabled:true,phase:'ready',revision});
 const feed={subscribe(fn){listener=fn;fn(snapshot());return ()=>{};},snapshot,getRidesForOwner:uid=>uid===owner?routes:[]};
 const background=createIndianaBackground({feed,getOwner:()=>owner,getRows:()=>rows,getTimezone:()=> 'UTC',
  now:()=>new Date('2026-01-01T00:00:00Z'),compute:async p=>buildStravaIndianaBackground(p)});
 await new Promise(r=>setTimeout(r,0));assert.equal(background.state.phase,'ready');
 assert.equal(background.state.indexed,1);assert.equal(background.state.scored,1);
 const cache=new Map();background.seedCache('one',cache,routes);assert.equal(cache.get(routes[0].id).tileIds.length,3);
 const changed=[{...routes[0],polyline:'different'}],stale=new Map();background.seedCache('one',stale,changed);assert.equal(stale.size,0);
 owner='two';assert.equal(background.getIndexForOwner('one'),null);listener(snapshot());
 assert.equal(background.getIndexForOwner('one'),null);background.destroy();
});

test('individual Strava score lookup resumes after limits and keeps unavailable scores empty',async()=>{
 const {createStravaSummaryEnrichment}=await import('../assets/strava-summary-enrichment.mjs');
 let owner='one',time=1000,timer,calls=[];
 const rows=[1,2,3].map(id=>({id:'strava-export-'+id,source:'strava-api',startedAt:activity.start_date,distanceMeters:25000,sufferScore:null}));
 const manager=createStravaSummaryEnrichment({getOwner:()=>owner,now:()=>time,pause:async()=>{},setTimer:fn=>(timer=fn,1),clearTimer:()=>{},
  requestDetail:async id=>{calls.push(id);if(calls.length===1)return {ok:false,status:429,retryAt:5000};
   if(id==='2')return {ok:false,status:404};
   return {ok:true,status:200,data:{activity:{...rows[Number(id)-1],summaryMetrics:{sufferScore:155}}}};
  }});
 await manager.startDetails(rows);assert.equal(manager.detailState.phase,'waiting');
 time=5000;timer();await new Promise(r=>setTimeout(r,0));
 assert.deepEqual(calls,['1','1','2','3']);assert.equal(manager.detailState.phase,'complete');
 assert.deepEqual(manager.merge(rows).map(r=>r.sufferScore),[155,null,155]);
 assert.deepEqual(manager.detailCandidates(manager.merge(rows)),[]);
 owner='two';assert.deepEqual(manager.merge(rows).map(r=>r.sufferScore),[null,null,null]);manager.reset();
});

test('individual Strava score lookup rejects mismatched activity summaries',async()=>{
 const {createStravaSummaryEnrichment}=await import('../assets/strava-summary-enrichment.mjs');
 const row={id:'strava-export-1',source:'strava-api',startedAt:activity.start_date,distanceMeters:25000,sufferScore:null};
 const manager=createStravaSummaryEnrichment({getOwner:()=> 'one',requestDetail:async()=>({ok:true,status:200,
  data:{activity:{...row,distanceMeters:100,summaryMetrics:{sufferScore:155}}}})});
 await manager.startDetails([row]);assert.equal(manager.merge([row])[0].sufferScore,null);manager.reset();
});
